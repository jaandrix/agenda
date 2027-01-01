package es.appbitacora.app.nucleo

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import org.xml.sax.Attributes
import org.xml.sax.InputSource
import org.xml.sax.SAXException
import org.xml.sax.helpers.DefaultHandler
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.nio.ByteBuffer
import java.nio.charset.CharacterCodingException
import java.nio.charset.Charset
import java.time.Instant
import java.time.ZoneOffset
import java.util.zip.ZipInputStream
import javax.xml.parsers.SAXParserFactory

class ErrorExtracto(mensaje: String) : Exception(mensaje)

// LectorExtracto.swift: el archivo del banco, leído como en la web antes de dárselo a financeProPrepararImport. De un texto,
// el texto (UTF-16, UTF-8 o Windows-1252); de un Excel, las filas en JSON.
object LectorExtracto {
    const val MAX_TEXTO = 15 shl 20
    const val MAX_EXCEL = 25 shl 20
    private const val MAX_XML = 20 shl 20
    private const val MAX_TOTAL = 60 shl 20
    private const val MAX_FILAS = 100_000
    private const val MAX_COLUMNAS = 200

    private fun grande() = ErrorExtracto("el archivo es demasiado grande: exporta solo unos meses.")
    private fun demasiado() = ErrorExtracto("el extracto tiene demasiadas filas o columnas: exporta solo unos meses.")
    private fun roto() = ErrorExtracto("no se pudo leer el Excel.")

    private fun ByteArray.empieza(vararg b: Int) = size >= b.size && b.indices.all { this[it] == b[it].toByte() }

    fun leer(datos: ByteArray): String {
        // Se mira lo que es y no cómo se llama: hay bancos que dan un texto con nombre de Excel.
        if (datos.empieza(0xD0, 0xCF, 0x11, 0xE0)) throw ErrorExtracto("ese Excel es del formato antiguo (.xls): ábrelo y guárdalo como .xlsx o CSV.")
        if (datos.empieza(0x50, 0x4B, 0x03, 0x04)) {
            if (datos.size > MAX_EXCEL) throw grande()
            return JsonArray(excel(datos).map { f -> JsonArray(f.map { JsonPrimitive(it) }) }).toString()
        }
        if (datos.size > MAX_TEXTO) throw grande()
        return texto(datos)
    }

    fun texto(d: ByteArray): String = when {
        d.empieza(0xFF, 0xFE) -> String(d, 2, d.size - 2, Charsets.UTF_16LE)
        d.empieza(0xFE, 0xFF) -> String(d, 2, d.size - 2, Charsets.UTF_16BE)
        d.size >= 4 && d[1] == 0.toByte() && d[3] == 0.toByte() && d[0] != 0.toByte() && d[2] != 0.toByte() -> String(d, Charsets.UTF_16LE)
        else -> try { Charsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(d)).toString() } catch (e: CharacterCodingException) { String(d, Charset.forName("windows-1252")) }
    }

    fun excel(datos: ByteArray): List<List<String>> {
        val partes = try { zip(datos) } catch (e: IOException) { throw roto() } catch (e: IllegalArgumentException) { throw roto() }
        try {
            val compartidas = partes["xl/sharedStrings.xml"]?.let(::compartidas).orEmpty()
            val fechas = partes["xl/styles.xml"]?.let(::estilosDeFecha).orEmpty()
            val (hojas, de1904) = libro(partes)
            // Las hojas en el orden del libro, primero las visibles, y la primera con una cabecera de movimientos.
            var elegida: List<List<String>>? = null
            for (h in hojas.take(12)) {
                val filas = filas(partes[h] ?: continue, compartidas, fechas, de1904)
                if (elegida == null) elegida = filas
                if (filas.take(40).any(::esCabecera)) { elegida = filas; break }
            }
            val r = elegida ?: throw roto()
            val ancho = r.maxOfOrNull { it.size } ?: 0
            return r.map { it + List(ancho - it.size) { "" } }
        } catch (e: SAXException) {
            throw e.exception as? ErrorExtracto ?: roto()
        }
    }

    private val FECHA = Regex("^(fecha|date|started date|completed date|booking date|value date|f\\. ?(operaci|operat|valor|contable))")
    private val IMPORTE = Regex("^(importe|amount|cantidad|cargo|abono|debe|haber|neto)")

    /// financeProEsCabecera: una columna de fecha y otra de importe.
    private fun esCabecera(f: List<String>) = f.map { it.trim().lowercase() }.let { c -> c.any(FECHA::containsMatchIn) && c.any(IMPORTE::containsMatchIn) }

    /// Con techo para cada parte y para el total: lo que un zip dice que ocupa no es de fiar.
    private fun zip(datos: ByteArray): Map<String, ByteArray> {
        val r = HashMap<String, ByteArray>()
        var total = 0
        val trozo = ByteArray(1 shl 16)
        ZipInputStream(ByteArrayInputStream(datos)).use { z ->
            while (true) {
                val e = z.nextEntry ?: break
                val nos = e.name.startsWith("xl/") && e.name.endsWith(".xml") || e.name == "xl/_rels/workbook.xml.rels"
                val sale = ByteArrayOutputStream()
                while (true) {
                    val n = z.read(trozo)
                    if (n < 0) break
                    total += n
                    if (total > MAX_TOTAL) throw grande()
                    if (!nos) continue
                    sale.write(trozo, 0, n)
                    if (sale.size() > MAX_XML) throw grande()
                }
                if (nos) r[e.name] = sale.toByteArray()
            }
        }
        return r
    }

    private abstract class Lector : DefaultHandler() {
        open fun abre(n: String, a: Attributes) {}
        open fun cierra(n: String) {}
        open fun letras(s: String) {}
        final override fun startElement(uri: String?, localName: String?, qName: String, a: Attributes) = abre(qName.substringAfterLast(':'), a)
        final override fun endElement(uri: String?, localName: String?, qName: String) = cierra(qName.substringAfterLast(':'))
        final override fun characters(c: CharArray, desde: Int, n: Int) = letras(String(c, desde, n))
        // Nada de fuera del archivo.
        final override fun resolveEntity(publicId: String?, systemId: String?) = InputSource(ByteArrayInputStream(ByteArray(0)))
    }

    private fun <L : Lector> L.de(d: ByteArray): L { SAXParserFactory.newInstance().newSAXParser().parse(ByteArrayInputStream(d), this); return this }

    /// `si` con sus `t`, sin los de `rPh` (la lectura fonética).
    private fun compartidas(d: ByteArray): List<String> = object : Lector() {
        val r = ArrayList<String>()
        val actual = StringBuilder()
        var enT = false
        var enRPh = false
        override fun abre(n: String, a: Attributes) { when (n) { "si" -> actual.setLength(0); "t" -> enT = true; "rPh" -> enRPh = true } }
        override fun cierra(n: String) { when (n) { "si" -> r.add(actual.toString()); "t" -> enT = false; "rPh" -> enRPh = false } }
        override fun letras(s: String) { if (enT && !enRPh) actual.append(s) }
    }.de(d).r

    /// Por cada estilo de celda, si es una fecha.
    private fun estilosDeFecha(d: ByteArray): List<Boolean> {
        val l = object : Lector() {
            val formatos = HashMap<String, String>()
            val xfs = ArrayList<String>()
            var dentro = false
            var visto = false
            override fun abre(n: String, a: Attributes) {
                if (n == "numFmt") a.getValue("numFmtId")?.let { formatos[it] = a.getValue("formatCode").orEmpty() }
                if (n == "cellXfs" && !visto) { dentro = true; visto = true }
                if (n == "xf" && dentro) xfs.add(a.getValue("numFmtId") ?: "0")
            }
            override fun cierra(n: String) { if (n == "cellXfs") dentro = false }
        }.de(d)
        return l.xfs.map { id ->
            val n = id.toIntOrNull() ?: 0
            n in 14..22 || n in 45..47 || l.formatos[id].orEmpty().replace(Regex("\"[^\"]*\"|\\[[^\\]]*\\]"), "").contains(Regex("[dmy]", RegexOption.IGNORE_CASE))
        }
    }

    private fun libro(partes: Map<String, ByteArray>): Pair<List<String>, Boolean> {
        val porNombre = partes.keys.filter { Regex("^xl/worksheets/[^/]+\\.xml$").matches(it) }.sortedWith(compareBy({ it.length }, { it }))
        val destino = HashMap<String, String>()
        partes["xl/_rels/workbook.xml.rels"]?.let { d ->
            object : Lector() {
                override fun abre(n: String, a: Attributes) {
                    if (n != "Relationship") return
                    val t = a.getValue("Target") ?: return
                    destino[a.getValue("Id") ?: return] = if (t.startsWith("/")) t.drop(1) else "xl/" + t.removePrefix("./")
                }
            }.de(d)
        }
        val visibles = ArrayList<String>()
        val ocultas = ArrayList<String>()
        var de1904 = false
        partes["xl/workbook.xml"]?.let { d ->
            object : Lector() {
                override fun abre(n: String, a: Attributes) {
                    if (n == "workbookPr") de1904 = a.getValue("date1904") in listOf("1", "true")
                    if (n != "sheet") return
                    val id = (0 until a.length).firstOrNull { a.getQName(it).endsWith(":id") }?.let { a.getValue(it) } ?: return
                    val ruta = destino[id]?.takeIf { it in partes } ?: return
                    (if (a.getValue("state") in listOf("hidden", "veryHidden")) ocultas else visibles).add(ruta)
                }
            }.de(d)
        }
        return (visibles + ocultas).ifEmpty { porNombre } to de1904
    }

    private fun filas(d: ByteArray, compartidas: List<String>, fechas: List<Boolean>, de1904: Boolean): List<List<String>> {
        val base = if (de1904) 24107 else 25569
        return object : Lector() {
            val r = ArrayList<List<String>>()
            var fila = ArrayList<String>()
            var tipo: String? = null
            var columna = 0
            var estilo = 0
            val v = StringBuilder()
            val dentroT = StringBuilder()
            var enV = false
            var visto = false
            var enT = false
            var enRPh = false

            override fun abre(n: String, a: Attributes) {
                when (n) {
                    "row" -> fila = ArrayList()
                    "c" -> {
                        tipo = a.getValue("t")
                        estilo = a.getValue("s")?.toIntOrNull() ?: 0
                        columna = a.getValue("r")?.takeWhile { it.isLetter() }?.takeIf { it.isNotEmpty() }?.fold(0) { x, c -> if (x > MAX_COLUMNAS) x else x * 26 + (c.uppercaseChar() - 'A' + 1) }?.minus(1) ?: fila.size
                        v.setLength(0)
                        dentroT.setLength(0)
                        visto = false
                    }
                    "v" -> enV = !visto
                    "t" -> enT = true
                    "rPh" -> enRPh = true
                }
            }

            override fun letras(s: String) {
                if (enV) v.append(s)
                if (enT && !enRPh) dentroT.append(s)
            }

            override fun cierra(n: String) {
                when (n) {
                    "v" -> { enV = false; visto = true }
                    "t" -> enT = false
                    "rPh" -> enRPh = false
                    "c" -> {
                        if (columna >= MAX_COLUMNAS) throw SAXException(demasiado())
                        while (fila.size <= columna) fila.add("")
                        fila[columna] = valor().trim()
                    }
                    "row" -> {
                        if (fila.any { it.isNotEmpty() }) r.add(fila)
                        if (r.size > MAX_FILAS) throw SAXException(demasiado())
                    }
                }
            }

            private fun valor(): String {
                val s = v.toString()
                return when (tipo) {
                    "s" -> s.toIntOrNull()?.let(compartidas::getOrNull).orEmpty()
                    "inlineStr" -> dentroT.toString()
                    null, "n" -> {
                        val n = if (fechas.getOrElse(estilo) { false }) s.toDoubleOrNull() else null
                        if (n == null) s else Instant.ofEpochMilli(Math.round((n - base) * 86_400_000)).atOffset(ZoneOffset.UTC).toLocalDate().toString()
                    }
                    else -> s
                }
            }
        }.de(d).r
    }
}
