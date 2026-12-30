package es.appbitacora.app.nucleo

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

/// Lo que no cabe en un texto: los archivos de Storage. Devuelve el código del servidor.
interface TransporteArchivos {
    suspend fun bajar(url: String, cabeceras: Map<String, String>, destino: File, maximo: Long): Int
    suspend fun subir(url: String, cabeceras: Map<String, String>, origen: File): Int
}

object ArchivosPorHttp : TransporteArchivos {
    override suspend fun bajar(url: String, cabeceras: Map<String, String>, destino: File, maximo: Long): Int = conexion(url, "GET", cabeceras) { c ->
        val codigo = c.responseCode
        if (codigo == 200) c.inputStream.use { de ->
            destino.outputStream().use { a ->
                val trozo = ByteArray(64 * 1024)
                var total = 0L
                while (true) {
                    val n = de.read(trozo)
                    if (n < 0) break
                    total += n
                    if (total > maximo) return@conexion 413
                    a.write(trozo, 0, n)
                }
            }
        }
        codigo
    }

    override suspend fun subir(url: String, cabeceras: Map<String, String>, origen: File): Int = conexion(url, "POST", cabeceras) { c ->
        c.doOutput = true
        c.setFixedLengthStreamingMode(origen.length())
        c.outputStream.use { a -> origen.inputStream().use { it.copyTo(a) } }
        c.responseCode
    }

    private suspend fun conexion(url: String, metodo: String, cabeceras: Map<String, String>, f: (HttpURLConnection) -> Int): Int = withContext(Dispatchers.IO) {
        val c = URL(url).openConnection() as HttpURLConnection
        try {
            c.requestMethod = metodo
            c.connectTimeout = 15_000
            c.readTimeout = 60_000
            c.useCaches = false
            cabeceras.forEach { (k, v) -> c.setRequestProperty(k, v) }
            f(c)
        } catch (e: IOException) {
            throw ErrorRed.SinConexion
        } finally {
            c.disconnect()
        }
    }
}

/// Peticiones con la sesión puesta. Si el servidor la da por caducada, se renueva y se repite una vez.
class Servidor(private val cliente: ClienteSupabase, private val auth: AuthRepositorio, private val archivos: TransporteArchivos) {
    suspend fun <T> conSesion(caducada: (T) -> Boolean, f: suspend (Sesion) -> T): T {
        val r = f(auth.sesionValida())
        return if (caducada(r)) f(auth.sesionValida(forzar = true)) else r
    }

    suspend fun pedir(ruta: String, metodo: String = "GET", consulta: Map<String, String> = emptyMap(), representacion: Boolean = false, tiempoMs: Int = 20_000, cuerpo: (String) -> String? = { null }): Respuesta =
        conSesion({ it.codigo == 401 }) { s ->
            cliente.enviar(ruta, metodo, consulta, s.accessToken, cuerpo(s.userId), tiempoMs, if (representacion) mapOf("Prefer" to "return=representation") else emptyMap())
        }

    // Storage contesta 400 (y no 401) con la sesión caducada; sesionValida ya la renueva antes, así que aquí basta con el 401.
    suspend fun bajar(ruta: (String) -> String, destino: File, maximo: Long): Int =
        conSesion({ it == 401 }) { s -> archivos.bajar(cliente.direccion(ruta(s.userId)), cliente.cabeceras(s.accessToken), destino, maximo) }

    suspend fun subir(ruta: (String) -> String, origen: File, tipo: String): Int =
        conSesion({ it == 401 }) { s -> archivos.subir(cliente.direccion(ruta(s.userId)), cliente.cabeceras(s.accessToken) + mapOf("Content-Type" to tipo, "x-upsert" to "false"), origen) }

    suspend fun yo(): String = auth.sesionValida().userId
}
