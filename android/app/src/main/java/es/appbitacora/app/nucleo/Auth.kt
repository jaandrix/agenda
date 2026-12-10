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

// AuthRepository.swift: correo y contraseña contra GoTrue, renovación con el refresh token y salida.
class AuthRepositorio(private val cliente: ClienteSupabase, private val almacen: AlmacenSesion) {
    private val cerrojo = Mutex()

    fun sesionGuardada(): Sesion? = almacen.leer()

    suspend fun entrar(correo: String, clave: String): Sesion {
        val cuerpo = JsonObject(mapOf("email" to JsonPrimitive(correo.trim()), "password" to JsonPrimitive(clave))).toString()
        val r = cliente.enviar("auth/v1/token", "POST", mapOf("grant_type" to "password"), cuerpo = cuerpo, tiempoMs = 15_000)
        if (r.codigo == 400 || r.codigo == 401) throw ErrorAcceso("correo o contraseña incorrectos.")
        if (!r.ok) throw ErrorRed.Servidor(r.codigo, r.cuerpo)
        return leerSesion(r.cuerpo).also { almacen.guardar(it) }
    }

    /// La sesión con un token vigente; la renueva si caduca pronto (o si se fuerza tras un 401).
    suspend fun sesionValida(forzar: Boolean = false): Sesion = cerrojo.withLock {
        val s = almacen.leer() ?: throw ErrorRed.NoAutorizado
        if (!forzar && !s.caducaPronto()) return@withLock s
        val cuerpo = JsonObject(mapOf("refresh_token" to JsonPrimitive(s.refreshToken))).toString()
        val r = cliente.enviar("auth/v1/token", "POST", mapOf("grant_type" to "refresh_token"), cuerpo = cuerpo, tiempoMs = 8_000)
        if (r.codigo == 400 || r.codigo == 401) {
            almacen.borrar()
            throw ErrorRed.NoAutorizado
        }
        if (!r.ok) throw ErrorRed.Servidor(r.codigo, r.cuerpo)
        leerSesion(r.cuerpo).also { almacen.guardar(it) }
    }

    suspend fun salir() {
        val s = almacen.leer()
        almacen.borrar()
        if (s != null) runCatching { cliente.enviar("auth/v1/logout", "POST", token = s.accessToken, tiempoMs = 6_000) }
    }

    companion object {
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
