package es.appbitacora.app.datos

import java.time.LocalDate

// construirConexiones, portado de LecturaConexiones.swift: centros por tipo con lo que se relaciona con cada uno. Como en el
// iPhone, las personas salen solo de los acompañantes de los viajes.

data class EntradaSuelta(val id: String, val tipo: String, val titulo: String, val fecha: String, val fin: String, val notas: String, val lugar: String, val gente: String, val tipoEvento: String, val asignatura: String, val etiquetas: List<String>)

data class CentroConexion(val id: String, val tipo: String, val nombre: String, val sub: String, val entradaTipo: String?, val cosas: List<EntradaSuelta>)

object LecturaConexiones {
    /// CONEXION_TIPOS, en su orden: título y con cuántas cosas cuenta el centro.
    val tipos = listOf(Triple("viaje", "viajes.", 1), Triple("equipo", "equipos.", 2), Triple("persona", "personas.", 2), Triple("etiqueta", "etiquetas.", 1), Triple("asignatura", "asignaturas.", 1), Triple("lugar", "lugares.", 2), Triple("enlace", "enlaces en notas.", 1))

    fun titulo(tipo: String) = tipos.first { it.first == tipo }.second

    private val noLetra = Regex("[^\\p{L}\\p{Nd}]+")
    fun normalizar(s: String) = LecturaOcio.normal(s).replace(noLetra, " ").trim()

    private val separador = Regex("\\s+(?:vs\\.?|v|–|-)\\s+", RegexOption.IGNORE_CASE)
    private val versus = Regex("\\s(vs\\.?|v)\\s", RegexOption.IGNORE_CASE)
    private val deportes = setOf("futbol", "baloncesto", "deportes", "deporte", "f1", "motogp")

    /// equiposDelPartido: «Atlético vs M. United», «Real Murcia - Real Zaragoza».
    fun equipos(e: EntradaSuelta): List<String> {
        if (e.tipo != "event") return emptyList()
        val partes = e.titulo.dropWhile { !it.isLetterOrDigit() }.split(separador)
        if (partes.size != 2 || (e.tipoEvento !in deportes && !versus.containsMatchIn(e.titulo))) return emptyList()
        return partes.map { it.trim() }.filter { it.length in 2..40 }
    }

    private val corchetes = Regex("\\[\\[(.+?)]]")
    private val barra = Regex("(?:^|[\\s(])/([a-zA-Z0-9áéíóúñÁÉÍÓÚÑ_-]{2,})")

    /// parseWikiLinks, solo hacia entradas: [[título exacto]] y /palabra (la primera entrada cuyo título la contiene).
    fun enlaces(texto: String, todas: List<EntradaSuelta>): List<EntradaSuelta> {
        if (texto.isEmpty()) return emptyList()
        val conTitulo = todas.filter { it.titulo.isNotEmpty() }
        val exactas = corchetes.findAll(texto).mapNotNull { m -> m.groupValues[1].trim().lowercase().let { t -> conTitulo.firstOrNull { it.titulo.lowercase() == t } } }
        val sueltas = barra.findAll(texto).mapNotNull { m -> m.groupValues[1].lowercase().let { t -> conTitulo.firstOrNull { t in it.titulo.lowercase() } } }
        return (exactas + sueltas).distinctBy { it.id }.toList()
    }

    fun entradas(doc: DocumentoBitacora): List<EntradaSuelta> = doc.valor("entries").lista.orEmpty().mapNotNull { x ->
        val o = x.objeto ?: return@mapNotNull null
        val id = o["id"].comoId ?: return@mapNotNull null
        if (LecturaCalendario.esMarca(o, id)) return@mapNotNull null
        fun t(k: String) = o[k].texto ?: ""
        EntradaSuelta(id, t("type"), t("title"), t("date").ifEmpty { t("startDate") }, t("endDate"), t("notes"), t("place"), t("companions"), t("eventType"), o["linkedSubjectId"].comoId ?: "", o["tags"].lista.orEmpty().mapNotNull { it.comoId }.filter { it.isNotEmpty() })
    }

    private class Centro(val tipo: String, val nombre: String, val sub: String, val entradaTipo: String?) { val cosas = linkedMapOf<String, EntradaSuelta>() }

    fun centros(doc: DocumentoBitacora): List<CentroConexion> {
        val todas = entradas(doc)
        val eventos = todas.filter { it.tipo == "event" }
        val viajes = todas.filter { it.tipo == "travel" }
        val r = linkedMapOf<String, Centro>()
        fun centro(tipo: String, clave: String, nombre: String, sub: String = "", entradaTipo: String? = null) = r.getOrPut("$tipo:$clave") { Centro(tipo, nombre, sub, entradaTipo) }
        fun Centro.con(e: EntradaSuelta) { cosas.putIfAbsent(e.id, e) }

        for (v in viajes) {
            val c = centro("viaje", v.id, v.titulo.ifEmpty { "viaje" }, rango(v.fecha, v.fin), "travel")
            if (v.fecha.isNotEmpty()) eventos.filter { it.fecha.isNotEmpty() && it.fecha in v.fecha..v.fin.ifEmpty { v.fecha } }.forEach { c.con(it) }
        }
        for (e in eventos) for (n in equipos(e)) centro("equipo", normalizar(n), n).con(e)

        val personas = linkedMapOf<String, String>()
        for (v in viajes) v.gente.replace(" y ", ",").split(',', '&', '/').map { it.trim() }.filter { it.length in 3..30 }.forEach { personas[normalizar(it)] = it }
        personas.remove("")
        if (personas.isNotEmpty()) for (e in todas) {
            val texto = " " + normalizar(listOf(e.titulo, e.notas, e.gente, e.etiquetas.joinToString(" ")).joinToString(" ")) + " "
            for ((k, n) in personas) if (" $k " in texto) centro("persona", k, n).con(e)
        }
        for (e in todas) for (t in e.etiquetas) centro("etiqueta", t, "#$t").con(e)

        for (s in doc.valor("studies")["subjects"].lista.orEmpty()) {
            val id = s["id"].comoId ?: continue
            val nombre = s["name"].texto ?: ""
            val clave = normalizar(nombre).ifEmpty { null } ?: continue
            val ex = s["exams"].lista.orEmpty().size
            val tr = s["assignments"].lista.orEmpty().size
            val c = centro("asignatura", id, nombre.removeSuffix("."), "$ex ${if (ex == 1) "examen" else "exámenes"}, $tr ${if (tr == 1) "trabajo" else "trabajos"}")
            eventos.filter { it.asignatura == id || clave in normalizar(it.titulo) }.forEach { c.con(it) }
        }
        for (e in eventos) if (e.lugar.isNotEmpty()) centro("lugar", normalizar(e.lugar), e.lugar).con(e)
        for (e in todas) for (otra in enlaces(e.notas, todas)) if (otra.id != e.id) centro("enlace", e.id, e.titulo, entradaTipo = e.tipo).con(otra)

        return r.mapNotNull { (id, c) ->
            if (c.cosas.size < tipos.first { it.first == c.tipo }.third) null else CentroConexion(id, c.tipo, c.nombre, c.sub, c.entradaTipo, c.cosas.values.sortedBy { it.fecha })
        }
    }

    fun rango(ini: String, fin: String): String {
        val a = Fechas.desdeIso(ini) ?: return ""
        val b = Fechas.desdeIso(fin) ?: a
        fun mes(d: LocalDate) = Fechas.meses[d.monthValue - 1].take(3)
        return if (a == b) fecha(ini) else (if (a.withDayOfMonth(1) == b.withDayOfMonth(1)) "${a.dayOfMonth}" else "${a.dayOfMonth} ${mes(a)}") + " a ${b.dayOfMonth} ${mes(b)} ${b.year}"
    }

    fun fecha(iso: String) = Fechas.desdeIso(iso)?.let { "${it.dayOfMonth} ${Fechas.meses[it.monthValue - 1].take(3)} ${it.year}" } ?: ""
}
