package es.appbitacora.app.datos

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import java.text.Normalizer
import java.time.Instant
import java.time.LocalDate

/// `titulo` y `extracto` para la fila plegada; `cuerpo`, lo que se lee al abrirla; `completo`, lo que se copia.
data class FichaNota(
    val id: String, val titulo: String, val extracto: String, val cuerpo: String, val completo: String, val dia: String, val creada: String,
    val hora: String?, val etiquetas: List<String>, val clave: String, val suelta: Boolean, val cambiada: String, val cerrada: Boolean, val yaSePuede: Boolean,
)

// Carta con llave (cartaCerrada, cartaLista y cartaTexto en js/bajo-demanda/carta.js).
object Carta {
    fun cerrada(n: JsonObject): Boolean = n["carta"].objeto?.let { it["abierta"].textoLleno == null } ?: false

    fun aprobado(x: JsonElement): Boolean =
        (Regex("^\\s*\\d+(?:\\.\\d+)?").find((x["grade"].comoId ?: "").replace(",", "."))?.value?.trim()?.toBigDecimalOrNull() ?: java.math.BigDecimal.ZERO) >= java.math.BigDecimal(5)

    fun lista(n: JsonObject, doc: DocumentoBitacora, hoy: LocalDate): Boolean {
        val c = n["carta"]
        c["hasta"].textoLleno?.let { return hoy.toString() >= it }
        val id = c["cuando"]["id"].comoId ?: return false
        val tipo = c["cuando"]["tipo"].texto
        if (tipo == "examen") return doc.valor("studies")["subjects"].lista.orEmpty().flatMap { it["exams"].lista.orEmpty() }.any { it["id"].comoId == id && aprobado(it) }
        val e = doc.valor("entries").lista.orEmpty().firstOrNull { it["id"].comoId == id } ?: return false
        return when (tipo) {
            "viaje" -> (e["endDate"].textoLleno ?: e["startDate"].textoLleno)?.let { it < hoy.toString() } ?: false
            "objetivo" -> e["status"].texto == "Completado"
            else -> false
        }
    }

    fun texto(n: JsonObject, doc: DocumentoBitacora, hoy: LocalDate): String {
        if (lista(n, doc, hoy)) return "ya se puede abrir."
        val c = n["carta"]
        c["hasta"].textoLleno?.let { h ->
            val d = Fechas.desdeIso(h) ?: return "cerrada hasta el $h."
            return "cerrada hasta el ${d.dayOfMonth} de ${Fechas.meses[d.monthValue - 1]} de ${d.year}."
        }
        val verbo = when (c["cuando"]["tipo"].texto) { "examen" -> "aprobar"; "viaje" -> "que acabe"; "objetivo" -> "completar"; else -> "que pase" }
        return "cerrada hasta $verbo «${c["cuando"]["nombre"].textoLleno ?: "algo"}»."
    }

    /// Exámenes sin aprobar, viajes que no han acabado y objetivos sin completar.
    fun motivos(doc: DocumentoBitacora, hoy: LocalDate): List<MotivoCarta> = buildList {
        for (a in doc.valor("studies")["subjects"].lista.orEmpty()) for (x in a["exams"].lista.orEmpty()) {
            val id = x["id"].comoId ?: continue
            if (!aprobado(x)) add(MotivoCarta("examen", id, "${x["title"].textoLleno ?: "examen"} de ${a["name"].texto ?: ""}"))
        }
        val entradas = doc.valor("entries").lista.orEmpty()
        for (e in entradas) {
            val id = e["id"].comoId ?: continue
            if (e["type"].texto == "travel" && (e["endDate"].textoLleno ?: e["startDate"].texto ?: "") >= hoy.toString())
                add(MotivoCarta("viaje", id, e["title"].textoLleno ?: e["destination"].textoLleno ?: "viaje"))
        }
        for (e in entradas) {
            val id = e["id"].comoId ?: continue
            if (e["type"].texto == "goal" && e["status"].texto != "Completado") add(MotivoCarta("objetivo", id, e["title"].texto ?: ""))
        }
    }
}

// LecturaNotas.swift. De una carta cerrada no sale nunca el texto: ni en la fila, ni al buscar.
object LecturaNotas {
    fun fichas(doc: DocumentoBitacora, hoy: LocalDate = Fechas.dia()): List<FichaNota> = doc.valor("notes").lista.orEmpty().mapNotNull { x ->
        val o = x.objeto ?: return@mapNotNull null
        val id = o["id"].comoId ?: return@mapNotNull null
        val cerrada = Carta.cerrada(o)
        val texto = if (cerrada) Carta.texto(o, doc, hoy) else (o["content"].texto ?: o["text"].texto ?: "").trim()
        val propio = (o["title"].texto ?: "").trim().ifEmpty { if (cerrada) "carta con llave." else "" }
        if (texto.isEmpty() && propio.isEmpty()) return@mapNotNull null
        val creada = o["createdAt"].texto ?: ""
        val suelta = o["suelta"].booleano == true
        val cambio = o["updatedAt"].texto ?: creada
        val cuando = if (suelta) cambio else creada
        val etiquetas = o["tags"].lista.orEmpty().mapNotNull { it.texto?.trim()?.ifEmpty { null } }
        val (titulo, extracto, cuerpo) = partir(propio, texto)
        val completo = listOf(propio, texto).filter { it.isNotEmpty() }.joinToString("\n\n")
        FichaNota(id, titulo, extracto, cuerpo, completo, if (suelta) "" else o["date"].texto ?: creada.take(10), cuando, hora(cuando), etiquetas,
            normalizar(completo + " " + etiquetas.joinToString(" ")), suelta, if (suelta) dia(cambio) else "", cerrada, cerrada && Carta.lista(o, doc, hoy))
    }.sortedWith(compareByDescending<FichaNota> { it.suelta }.thenByDescending { it.dia }.thenByDescending { it.creada })

    fun buscar(l: List<FichaNota>, q: String): List<FichaNota> {
        val palabras = normalizar(q).split(' ').filter { it.isNotEmpty() }
        return if (palabras.isEmpty()) l else l.filter { n -> palabras.all { it in n.clave } }
    }

    /// Sin título propio lo es la primera línea; si es larga se corta en una palabra y el extracto la repite entera.
    internal fun partir(titulo: String, texto: String): Triple<String, String, String> {
        if (titulo.isNotEmpty()) return Triple(titulo, plano(texto), texto)
        val primera = texto.substringBefore('\n').trim()
        val resto = texto.substringAfter('\n', "").trim()
        if (primera.length <= LIMITE) return Triple(primera, plano(resto), resto)
        var corte = primera.take(LIMITE)
        val espacio = corte.lastIndexOf(' ')
        if (espacio > LIMITE / 2) corte = corte.take(espacio) else if (corte.last().isHighSurrogate()) corte = corte.dropLast(1)
        return Triple(corte.trim(' ', ',', '.', ';', ':') + "…", plano(texto), texto)
    }

    fun normalizar(s: String): String = Normalizer.normalize(s.lowercase(), Normalizer.Form.NFD).replace(Regex("\\p{Mn}+"), "")

    /// «noviembre 2026» a partir de «2026-11-03».
    fun mes(dia: String): String {
        val m = dia.drop(5).take(2).toIntOrNull() ?: return dia.take(7)
        return if (m in 1..12) "${Fechas.meses[m - 1]} ${dia.take(4)}" else dia.take(7)
    }

    private fun plano(s: String) = s.lines().map { it.trim() }.filter { it.isNotEmpty() }.joinToString(" ")
    private fun instante(iso: String) = runCatching { Instant.parse(iso) }.getOrNull()
    private fun dia(iso: String) = instante(iso)?.let { Fechas.dia(it).toString() } ?: iso.take(10)
    private fun hora(iso: String): String? = instante(iso)?.atZone(Fechas.madrid)?.let { "%02d:%02d".format(java.util.Locale.ROOT, it.hour, it.minute) }

    private const val LIMITE = 60
}
