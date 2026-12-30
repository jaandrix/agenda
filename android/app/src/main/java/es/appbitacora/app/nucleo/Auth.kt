package es.appbitacora.app.nucleo

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import es.appbitacora.app.datos.JsonBitacora
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.lista
import es.appbitacora.app.datos.texto
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

@Serializable
data class Sesion(
    val accessToken: String,
    val refreshToken: String,
    val caducaMs: Long,
    val userId: String,
    val email: String? = null,
) {
    fun caducaPronto(ahora: Long = System.currentTimeMillis()) = caducaMs - ahora < 60_000
}

/// Dónde vive la sesión: en el iPhone es el llavero; aquí, cifrada con una clave AES del Android Keystore.
interface AlmacenSesion {
    fun leer(): Sesion?
    fun guardar(s: Sesion)
    fun borrar()
}

class AlmacenSesionCifrado(contexto: Context) : AlmacenSesion {
    private val prefs = contexto.getSharedPreferences("sesion", Context.MODE_PRIVATE)
    private val alias = "bitacora-sesion"

    private fun clave(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getKey(alias, null) as? SecretKey)?.let { return it }
        val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        gen.init(
            KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build()
        )
        return gen.generateKey()
    }

    override fun leer(): Sesion? = try {
        val iv = prefs.getString("iv", null)?.let { Base64.decode(it, Base64.NO_WRAP) }
        val datos = prefs.getString("datos", null)?.let { Base64.decode(it, Base64.NO_WRAP) }
        if (iv == null || datos == null) null else {
            val c = Cipher.getInstance("AES/GCM/NoPadding")
            c.init(Cipher.DECRYPT_MODE, clave(), GCMParameterSpec(128, iv))
            JsonBitacora.decodeFromString(Sesion.serializer(), c.doFinal(datos).toString(Charsets.UTF_8))
        }
    } catch (_: Exception) {
        null
    }

    override fun guardar(s: Sesion) {
        val c = Cipher.getInstance("AES/GCM/NoPadding")
        c.init(Cipher.ENCRYPT_MODE, clave())
        val datos = c.doFinal(JsonBitacora.encodeToString(Sesion.serializer(), s).toByteArray(Charsets.UTF_8))
        prefs.edit()
            .putString("iv", Base64.encodeToString(c.iv, Base64.NO_WRAP))
            .putString("datos", Base64.encodeToString(datos, Base64.NO_WRAP))
            .apply()
    }

    override fun borrar() {
        prefs.edit().clear().apply()
    }
}

class ErrorAcceso(mensaje: String) : Exception(mensaje)

/// El servidor ha rechazado la renovación (o la cuenta se cerró aquí): hay que volver a entrar.
class SesionCerrada : Exception("tu sesión ha caducado. vuelve a entrar.")

sealed class Entrada {
    data class Dentro(val sesion: Sesion) : Entrada()
    /// La cuenta tiene el código de dos pasos: falta verificarlo.
    object FaltaCodigo : Entrada()
}

// AuthRepository.swift: correo y contraseña contra GoTrue, código de dos pasos si la cuenta lo tiene, renovación con el
// refresh token y salida solo de este dispositivo.
class AuthRepositorio(private val cliente: ClienteSupabase, private val almacen: AlmacenSesion) {
    private val cerrojo = Mutex()

    // Entre la contraseña y el código la sesión vive solo en memoria: aún no vale para leer los datos.
    private var aMedias: Pair<Sesion, String>? = null

    fun sesionGuardada(): Sesion? = almacen.leer()

    suspend fun entrar(correo: String, clave: String): Entrada {
        aMedias = null
        val cuerpo = JsonObject(mapOf("email" to JsonPrimitive(correo.trim()), "password" to JsonPrimitive(clave))).toString()
        val r = cliente.enviar("auth/v1/token", "POST", mapOf("grant_type" to "password"), cuerpo = cuerpo, tiempoMs = 15_000)
        if (!r.ok) throw ErrorAcceso(when {
            r.codigo == 429 -> "demasiados intentos. espera un minuto y prueba otra vez."
            r.cuerpo.contains("email_not_confirmed") || r.cuerpo.contains("Email not confirmed") -> "te falta confirmar el correo: abre el enlace que te mandamos."
            r.codigo in 400..499 -> "correo o contraseña incorrectos."
            else -> "el servidor no responde. prueba otra vez en un momento."
        })
        val s = leerSesion(r.cuerpo)
        val factor = factorVerificado(r.cuerpo)
        if (factor != null) {
            aMedias = s to factor
            return Entrada.FaltaCodigo
        }
        almacen.guardar(s)
        return Entrada.Dentro(s)
    }

    suspend fun verificar(codigo: String): Sesion {
        val (s, factor) = aMedias ?: throw ErrorAcceso("vuelve a escribir tu contraseña.")
        val reto = cliente.enviar("auth/v1/factors/$factor/challenge", "POST", token = s.accessToken, cuerpo = "{}", tiempoMs = 15_000)
        comprobarCodigo(reto)
        val id = (JsonBitacora.parseToJsonElement(reto.cuerpo) as? JsonObject)["id"].texto ?: throw ErrorAcceso("respuesta extraña del servidor.")
        val cuerpo = JsonObject(mapOf("challenge_id" to JsonPrimitive(id), "code" to JsonPrimitive(codigo.filter { it.isDigit() }))).toString()
        val r = cliente.enviar("auth/v1/factors/$factor/verify", "POST", token = s.accessToken, cuerpo = cuerpo, tiempoMs = 15_000)
        comprobarCodigo(r)
        aMedias = null
        return leerSesion(r.cuerpo).also { almacen.guardar(it) }
    }

    fun olvidarAMedias() { aMedias = null }

    private fun comprobarCodigo(r: Respuesta) {
        if (r.ok) return
        if (r.codigo == 401 || r.codigo == 403) aMedias = null
        throw ErrorAcceso(when (r.codigo) {
            429 -> "demasiados intentos. espera un minuto y prueba otra vez."
            401, 403 -> "ha pasado demasiado tiempo. vuelve a escribir tu contraseña."
            400, 422 -> "ese código no es correcto. prueba con el que sale ahora."
            else -> "el servidor no responde. prueba otra vez en un momento."
        })
    }

    /// La sesión con un token vigente; la renueva si caduca pronto (o si se fuerza tras un 401).
    suspend fun sesionValida(forzar: Boolean = false): Sesion = cerrojo.withLock {
        val s = almacen.leer() ?: throw SesionCerrada()
        if (!forzar && !s.caducaPronto()) return@withLock s
        val cuerpo = JsonObject(mapOf("refresh_token" to JsonPrimitive(s.refreshToken))).toString()
        val r = cliente.enviar("auth/v1/token", "POST", mapOf("grant_type" to "refresh_token"), cuerpo = cuerpo, tiempoMs = 8_000)
        // Si mientras tanto se salió (o se entró con otra cuenta), lo renovado ya no vale: no se guarda encima.
        if (almacen.leer()?.refreshToken != s.refreshToken) throw SesionCerrada()
        if (r.codigo == 400 || r.codigo == 401 || r.codigo == 403) {
            almacen.borrar()
            throw SesionCerrada()
        }
        if (!r.ok) throw ErrorRed.Servidor(r.codigo, r.cuerpo)
        leerSesion(r.cuerpo).also { almacen.guardar(it) }
    }

    /// Sale solo de este móvil: con el `scope` de fábrica se cerraban también la web y el iPhone.
    suspend fun salir() {
        val s = almacen.leer()
        almacen.borrar()
        aMedias = null
        if (s != null) runCatching { cliente.enviar("auth/v1/logout", "POST", mapOf("scope" to "local"), token = s.accessToken, tiempoMs = 6_000) }
    }

    companion object {
        /// El id del código de dos pasos (totp) verificado, si la cuenta lo tiene.
        fun factorVerificado(texto: String): String? =
            (JsonBitacora.parseToJsonElement(texto) as? JsonObject)["user"]["factors"].lista.orEmpty()
                .firstOrNull { it["factor_type"].texto == "totp" && it["status"].texto == "verified" }["id"].texto

        fun leerSesion(texto: String): Sesion {
            val o = JsonBitacora.parseToJsonElement(texto) as? JsonObject ?: throw ErrorAcceso("respuesta extraña del servidor.")
            val acceso = o["access_token"].texto ?: throw ErrorAcceso("respuesta extraña del servidor.")
            val renovar = o["refresh_token"].texto ?: throw ErrorAcceso("respuesta extraña del servidor.")
            val ahora = System.currentTimeMillis()
            val expiraEn = (o["expires_at"] as? JsonPrimitive)?.content?.toDoubleOrNull()?.let { (it * 1000).toLong() }
                ?: (ahora + ((o["expires_in"] as? JsonPrimitive)?.content?.toDoubleOrNull() ?: 3600.0).toLong() * 1000)
            val usuario = o["user"]
            return Sesion(acceso, renovar, expiraEn, usuario["id"].texto ?: throw ErrorAcceso("respuesta sin usuario."), usuario["email"].texto)
        }
    }
}
