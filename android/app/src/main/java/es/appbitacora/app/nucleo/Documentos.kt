package es.appbitacora.app.nucleo

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import androidx.core.content.FileProvider
import es.appbitacora.app.datos.ArchivoDocumento
import es.appbitacora.app.datos.JsonBitacora
import es.appbitacora.app.datos.LecturaDocumentos
import es.appbitacora.app.datos.entero
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.js
import es.appbitacora.app.datos.lista
import es.appbitacora.app.datos.objeto
import es.appbitacora.app.datos.texto
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonArray
import java.io.File
import java.io.IOException
import java.net.URLEncoder

/// Lo que se le dice a la persona cuando algo no sale.
class ErrorDocumento(mensaje: String) : Exception(mensaje)

// Los archivos de Documentos (bucket `documents`, carpeta del usuario). Lo que se abre se baja a la caché de la app, se
// enseña con el visor que haya en el móvil y se borra al abrir otro y al salir de la cuenta.
class RepositorioDocumentos(private val contexto: Context, private val servidor: Servidor) {
    private val carpeta get() = File(contexto.cacheDir, "documentos")

    suspend fun lista(): List<ArchivoDocumento> {
        val r = servidor.pedir("storage/v1/object/list/documents", "POST") { uid ->
            objeto("prefix" to js(uid), "limit" to js(200), "offset" to js(0), "sortBy" to objeto("column" to js("created_at"), "order" to js("desc"))).toString()
        }
        if (!r.ok) throw ErrorDocumento("no se pudieron cargar los archivos.")
        // Las carpetas (copias, visor, las de cada viaje) llegan sin id.
        return leer(r.cuerpo).lista.orEmpty().mapNotNull { o -> o["name"].texto?.takeIf { o["id"].texto != null }?.let { ArchivoDocumento(it, o["metadata"]["size"].entero?.toLong()) } }
    }

    suspend fun bajar(a: ArchivoDocumento): File = withContext(Dispatchers.IO) {
        if ((a.bytes ?: 0) > LecturaDocumentos.MAXIMO) throw ErrorDocumento("«${a.titulo}» pesa demasiado para abrirlo aquí.")
        limpiar()
        carpeta.mkdirs()
        val f = File(carpeta, LecturaDocumentos.nombreLimpio(a.nombre))
        val codigo = servidor.bajar({ uid -> "storage/v1/object/authenticated/documents/$uid/${enRuta(a.nombre)}" }, f, LecturaDocumentos.MAXIMO)
        if (codigo != 200) { f.delete(); throw ErrorDocumento("no se pudo abrir «${a.titulo}».") }
        f
    }

    /// False si en el móvil no hay con qué abrirlo.
    fun abrir(desde: Context, f: File): Boolean {
        val uri = FileProvider.getUriForFile(contexto, "${contexto.packageName}.archivos", f)
        val i = Intent(Intent.ACTION_VIEW).setDataAndType(uri, LecturaDocumentos.mime(f.name) ?: "application/octet-stream").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        return try { desde.startActivity(i); true } catch (e: ActivityNotFoundException) { false }
    }

    suspend fun subir(uri: Uri): String = withContext(Dispatchers.IO) {
        val nombre = contexto.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { if (it.moveToFirst()) it.getString(0) else null } ?: "archivo"
        val tipo = LecturaDocumentos.mime(nombre) ?: throw ErrorDocumento("se admiten pdf, imágenes, word, excel, powerpoint, csv y texto.")
        val copia = File.createTempFile("subir", null, contexto.cacheDir)
        try {
            var total = 0L
            (contexto.contentResolver.openInputStream(uri) ?: throw IOException()).use { de ->
                copia.outputStream().use { a ->
                    val trozo = ByteArray(64 * 1024)
                    while (true) {
                        val n = de.read(trozo)
                        if (n < 0) break
                        total += n
                        if (total > LecturaDocumentos.MAXIMO) throw ErrorDocumento("«$nombre» pesa demasiado, el máximo son 50 MB.")
                        a.write(trozo, 0, n)
                    }
                }
            }
            val final = "${System.currentTimeMillis()}_${LecturaDocumentos.nombreLimpio(nombre)}"
            if (servidor.subir({ uid -> "storage/v1/object/documents/$uid/$final" }, copia, tipo) !in 200..299) throw ErrorDocumento("no se pudo subir «$nombre».")
            final
        } catch (e: IOException) {
            throw ErrorDocumento("no se pudo leer «$nombre».")
        } catch (e: SecurityException) {
            throw ErrorDocumento("no se pudo leer «$nombre».")
        } finally {
            copia.delete()
        }
    }

    suspend fun renombrar(viejo: String, nuevo: String) {
        val r = servidor.pedir("storage/v1/object/move", "POST") { uid -> objeto("bucketId" to js("documents"), "sourceKey" to js("$uid/$viejo"), "destinationKey" to js("$uid/$nuevo")).toString() }
        if (!r.ok) throw ErrorDocumento("no se pudo renombrar: puede que ya haya un archivo con ese nombre.")
    }

    suspend fun borrar(nombre: String) {
        val r = servidor.pedir("storage/v1/object/documents", "DELETE") { uid -> objeto("prefixes" to JsonArray(listOf(js("$uid/$nombre")))).toString() }
        if (!r.ok) throw ErrorDocumento("no se pudo borrar.")
    }

    fun limpiar() { carpeta.deleteRecursively() }

    private fun leer(t: String) = runCatching { JsonBitacora.parseToJsonElement(t) }.getOrNull()
    private fun enRuta(n: String) = URLEncoder.encode(n, "UTF-8").replace("+", "%20")
}
