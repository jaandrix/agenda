package es.appbitacora.app.datos

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import java.text.Normalizer
import java.time.LocalDate
import java.time.temporal.ChronoUnit

// LecturaDocumentos (DocumentosView.swift) y las reglas de js/documentos.js: las fichas (`entries` type document, con la
// caducidad en `date`) y los archivos de Storage, que se juntan por el nombre que la ficha guarda en `archivo`.

data class FichaDocumento(val id: String, val titulo: String, val tipo: String, val caduca: String, val url: String, val notas: String, val carpeta: String, val archivo: String,
                          val resumen: String, val datos: List<String>, val aparte: Boolean) {
    /// El estado y si hay que mirarla ya: caducada, hoy o en los próximos treinta días.
    fun estado(hoy: LocalDate): Pair<String, Boolean> {
        val d = Fechas.desdeIso(caduca) ?: return "sin caducidad." to false
        val n = ChronoUnit.DAYS.between(hoy, d)
        val dia = "${d.dayOfMonth} ${Fechas.meses[d.monthValue - 1].take(3)} ${d.year}"
        return when {
            n < 0 -> "caducó el $dia." to true
            n == 0L -> "caduca hoy." to true
            n == 1L -> "caduca mañana." to true
            n <= 60 -> "caduca en $n días." to (n <= 30)
            else -> "caduca el $dia." to false
        }
    }
}

data class ArchivoDocumento(val nombre: String, val bytes: Long?) {
    val titulo get() = LecturaDocumentos.titulo(nombre)
    val tipo get() = nombre.substringAfterLast('.', "").lowercase()
}

object LecturaDocumentos {
    val tipos = listOf("DNI", "pasaporte", "carné de conducir", "seguro", "garantía", "contrato", "ITV", "tarjeta sanitaria")
    const val MAXIMO = 50L shl 20
    private val admitidos = mapOf("pdf" to "application/pdf", "png" to "image/png", "jpg" to "image/jpeg", "jpeg" to "image/jpeg", "webp" to "image/webp", "svg" to "image/svg+xml",
        "docx" to "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "xlsx" to "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "pptx" to "application/vnd.openxmlformats-officedocument.presentationml.presentation", "csv" to "text/csv", "txt" to "text/plain", "md" to "text/markdown")

    /// El tipo de un archivo que se puede subir desde aquí. Las páginas html, solo desde la web.
    fun mime(nombre: String): String? = admitidos[nombre.substringAfterLast('.', "").lowercase()]

    fun titulo(nombre: String) = nombre.replace(Regex("^\\d{10,}_"), "").replace(Regex("\\.\\w{1,5}$"), "").replace('_', ' ')

    fun fichas(doc: DocumentoBitacora): List<FichaDocumento> = doc.valor("entries").lista.orEmpty().filter { it["type"].texto == "document" }.mapNotNull { o ->
        val id = o["id"].comoId ?: return@mapNotNull null
        fun s(k: String) = o[k].texto ?: ""
        FichaDocumento(id, s("title"), s("docTipo"), s("date"), s("url"), s("notes"), s("carpeta"), s("archivo"), s("resumen"),
            o["datos"].lista.orEmpty().mapNotNull { d -> d["dato"].texto?.let { a -> d["valor"].texto?.let { b -> "$a: $b" } } }, aparte(o))
    }.distinctBy { it.id }.sortedBy { it.caduca.ifEmpty { "9999" } }

    /// docsFichaAparte: la que solo dice dónde está su archivo ya se ve en el archivo.
    internal fun aparte(o: kotlinx.serialization.json.JsonElement) =
        listOf("date", "url").any { !o[it].texto.isNullOrEmpty() } || o["archivo"].texto.isNullOrEmpty() || o["plazos"].lista.orEmpty().isNotEmpty()

    fun carpetas(l: List<FichaDocumento>): List<String> = l.map { it.carpeta }.filter { it.isNotBlank() }.distinctBy { clave(it) }.sortedBy { clave(it) }

    fun clave(t: String) = LecturaNotas.normalizar(t).trim()

    /// sanitizeStorageFilename: sin tildes, lo raro a «_» y la extensión en minúscula.
    fun nombreLimpio(nombre: String): String {
        val punto = nombre.lastIndexOf('.')
        val base = if (punto > 0) nombre.take(punto) else nombre
        val limpio = Normalizer.normalize(base, Normalizer.Form.NFD).replace(Regex("[\\u0300-\\u036f]"), "").replace(Regex("[^a-zA-Z0-9._-]+"), "_").replace(Regex("_+"), "_").trim('_')
        return limpio.ifEmpty { "archivo" } + if (punto > 0) nombre.drop(punto).lowercase() else ""
    }

    fun peso(bytes: Long) = if (bytes < 1 shl 20) "${maxOf(1, bytes / 1024)} KB" else "${(bytes * 10 / (1 shl 20)).let { "${it / 10},${it % 10}" }} MB"
}

@Serializable
sealed class OperacionDocumento : Operacion() {
    abstract fun aplicar(valores: Valores): Cambios

    /// saveEntry de una ficha: lo que no está en el formulario (enlace, carpeta, lo leído por la IA) se conserva.
    @Serializable
    @SerialName("fichaDocumento")
    data class Ficha(val id: String, val nueva: Boolean, val titulo: String, val tipo: String, val caduca: String, val notas: String) : OperacionDocumento() {
        override val claves get() = listOf("entries")
        override fun aplicar(valores: Valores): Cambios {
            val t = titulo.trim().take(200)
            val lista = valores["entries"].lista.orEmpty()
            val antes = lista.firstOrNull { it["id"].comoId == id }.objeto
            if (t.isEmpty() || antes == null && !nueva || antes != null && antes["type"].texto != "document") return emptyMap()
            var e = (antes ?: objeto("id" to js(id), "type" to js("document"), "categoryId" to js("cat_general"), "tags" to JsonArray(emptyList())))
                .con("title" to js(t), "date" to js(caduca), "notes" to js(notas.trim().take(2000)))
            if (tipo.isNotBlank() || e["docTipo"] != null) e = e.con("docTipo" to js(tipo.trim()))
            return mapOf("entries" to JsonArray(if (antes == null) lista + e else lista.map { if (it["id"].comoId == id) e else it }))
        }
    }

    /// documentoCambiado: al renombrar o borrar un archivo, le siguen su ficha y el recibo de su movimiento. `nuevo` vacío, borrado.
    @Serializable
    @SerialName("archivoDocumento")
    data class Archivo(val viejo: String, val nuevo: String) : OperacionDocumento() {
        override val claves get() = listOf("entries", "financePro")
        override fun aplicar(valores: Valores): Cambios = buildMap {
            val lista = valores["entries"].lista.orEmpty()
            if (lista.any { it["type"].texto == "document" && it["archivo"].texto == viejo }) put("entries", JsonArray(lista.mapNotNull { x ->
                val f = x.objeto
                if (f == null || f["type"].texto != "document" || f["archivo"].texto != viejo) x
                else if (nuevo.isNotEmpty()) f.con("archivo" to js(nuevo)).let { if (f["title"].texto == LecturaDocumentos.titulo(viejo)) it.con("title" to js(LecturaDocumentos.titulo(nuevo))) else it }
                // Sin su archivo, una ficha que solo guardaba su carpeta o lo leído de él no sirve para nada.
                else if (!LecturaDocumentos.aparte(f) && f["notes"].texto.isNullOrEmpty()) null
                else f.sin("archivo")
            }))
            val fin = valores["financePro"].objeto
            val txs = fin["transactions"].lista.orEmpty()
            if (fin != null && txs.any { it["recibo"].texto == viejo }) put("financePro", fin.con("transactions" to JsonArray(txs.map { x ->
                val t = x.objeto
                if (t == null || t["recibo"].texto != viejo) x else if (nuevo.isEmpty()) t.sin("recibo") else t.con("recibo" to js(nuevo))
            })))
        }
    }
}
