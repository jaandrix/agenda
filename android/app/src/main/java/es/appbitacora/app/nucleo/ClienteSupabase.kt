package es.appbitacora.app.nucleo

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

object Config {
    const val SUPABASE_URL = "https://avdqtnukgbejorieuunj.supabase.co"
    const val SUPABASE_ANON_KEY =
        "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImF2ZHF0bnVrZ2Jlam9yaWV1dW5qIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODUzMjcyOTUsImV4cCI6MjEwMDkwMzI5NX0.sq1cepXuBaNT6qygyxKEAhVHJh7G9LZyzaeJBhc7s7s"
}

sealed class ErrorRed(mensaje: String) : Exception(mensaje) {
    object SinConexion : ErrorRed("sin conexión.")
    object NoAutorizado : ErrorRed("la sesión ha caducado.")
    class Servidor(val codigo: Int, val cuerpo: String) : ErrorRed("el servidor respondió $codigo.")
}

data class Respuesta(val codigo: Int, val cuerpo: String) {
    val ok get() = codigo in 200..299
}

typealias Transporte = suspend (metodo: String, url: String, cabeceras: Map<String, String>, cuerpo: String?, tiempoMs: Int) -> Respuesta

// ClienteSupabase.swift: un único cliente que habla con Auth (GoTrue) y REST (PostgREST) por HTTP, sin el SDK. El
// transporte se puede sustituir en las pruebas.
class ClienteSupabase(
    private val base: String = Config.SUPABASE_URL,
    private val clave: String = Config.SUPABASE_ANON_KEY,
    private val transporte: Transporte = ::porHttp,
) {
    fun direccion(ruta: String) = "$base/$ruta"

    fun cabeceras(token: String?): Map<String, String> = mapOf("apikey" to clave) + if (token == null) emptyMap() else mapOf("Authorization" to "Bearer $token")

    suspend fun enviar(
        ruta: String,
        metodo: String = "GET",
        consulta: Map<String, String> = emptyMap(),
        token: String? = null,
        cuerpo: String? = null,
        tiempoMs: Int = 12_000,
        extra: Map<String, String> = emptyMap(),
    ): Respuesta {
        val q = if (consulta.isEmpty()) "" else "?" + consulta.entries.joinToString("&") { (k, v) -> "$k=" + URLEncoder.encode(v, "UTF-8") }
        val cab = buildMap {
            put("Accept", "application/json")
            putAll(cabeceras(token))
            if (cuerpo != null) put("Content-Type", "application/json")
            putAll(extra)
        }
        return transporte(metodo, "$base/$ruta$q", cab, cuerpo, tiempoMs)
    }
}

suspend fun porHttp(metodo: String, url: String, cabeceras: Map<String, String>, cuerpo: String?, tiempoMs: Int): Respuesta =
    withContext(Dispatchers.IO) {
        val c = URL(url).openConnection() as HttpURLConnection
        try {
            c.requestMethod = metodo
            c.connectTimeout = tiempoMs
            c.readTimeout = tiempoMs
            c.useCaches = false
            cabeceras.forEach { (k, v) -> c.setRequestProperty(k, v) }
            if (cuerpo != null) {
                c.doOutput = true
                c.outputStream.use { it.write(cuerpo.toByteArray(Charsets.UTF_8)) }
            }
            val codigo = c.responseCode
            val flujo = if (codigo in 200..399) c.inputStream else c.errorStream
            Respuesta(codigo, flujo?.use { it.readBytes().toString(Charsets.UTF_8) } ?: "")
        } catch (e: IOException) {
            throw ErrorRed.SinConexion
        } finally {
            c.disconnect()
        }
    }
