package es.appbitacora.app.datos

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import java.math.BigDecimal
import java.text.Collator
import java.time.LocalDate
import java.time.temporal.ChronoUnit
import java.util.Locale
import kotlin.math.floor
import kotlin.math.roundToInt

// LecturaOcio.swift, BibliotecaOcio.swift y OperacionesOcio.swift: libros, series, películas y videojuegos en `entries`, y sus
// listas en `cultureLists`.

data class EntradaOcio(
    val id: String, val tipo: String, val titulo: String, val autor: String = "", val estado: String = "", val inicio: String = "", val fin: String = "", val anio: String = "",
    /// De 0 a 5 en medios puntos: la web guarda el entero en `rating` y el medio en `ratingMedia`.
    val nota: Double = 0.0, val notas: String = "", val enlace: String = "", val portada: String = "", val isbn: String = "", val plataforma: String = "", val formato: String = "",
    val creada: String = "", val vistas: Int = 0, val temporadas: Int = 0,
) {
    val buscable = LecturaOcio.normal("$titulo $autor $plataforma")
    val nombre get() = LecturaOcio.mayuscula(titulo)
    val enCurso get() = fin.isEmpty() && estado in listOf("Leyendo", "Viendo", "Jugando")
    val terminada get() = if (tipo == "movie") inicio.isNotEmpty() || fin.isNotEmpty() else fin.isNotEmpty() || estado.startsWith("Complet")

    /// Lo de debajo del título: el autor, las temporadas, la plataforma y el formato o el año.
    val meta: String get() {
        val temp = if (temporadas == 0) (if (vistas == 0) "" else "$vistas temp. vistas") else if (vistas in 1 until temporadas) "$vistas de $temporadas temp." else "$temporadas temp."
        val juego = listOf(plataforma, LecturaOcio.formato(formato)).filter { it.isNotEmpty() }.joinToString(", ")
        return (if (tipo == "book") autor else if (tipo == "series") temp else if (tipo == "game") juego else "").ifEmpty { anio }
    }

    fun cuando(hoy: LocalDate): String {
        val f = fin.ifEmpty { inicio }
        if (Fechas.desdeIso(f) == null) return ""
        return (if (tipo == "movie") "vista el " else if (fin.isEmpty()) "desde el " else if (tipo == "series") "terminada el " else "terminado el ") + LecturaViajes.corta(f, hoy)
    }

    fun dias(hoy: LocalDate) = Fechas.desdeIso(inicio)?.let { maxOf(0L, ChronoUnit.DAYS.between(it, hoy)) }
}

data class ListaOcio(val id: String, val nombre: String, val ids: List<String>)
data class RecomendacionOcio(val id: String, val tipo: String, val titulo: String, val autor: String, val portada: String, val anio: String, val nota: String, val de: String)

object LecturaOcio {
    val tipos = listOf("book" to "libros.", "series" to "series.", "movie" to "pelis.", "game" to "juegos.")
    val ordenes = listOf("recientes" to "lo último.", "anadidos" to "añadidos hace poco.", "alfabetico" to "de la a a la z.", "autor" to "por autor.", "publicacion" to "por año.", "nota" to "por nota.")
    val formatos = listOf("" to "sin indicar.", "fisico" to "físico.", "digital" to "digital.", "otro" to "otro.")
    val plataformas = listOf("PS5", "PS4", "PS3", "PS2", "PS1", "Switch 2", "Switch", "3DS", "NDS", "Xbox Series", "Xbox One", "Xbox 360", "PC", "Steam Deck", "Móvil")

    fun nombre(tipo: String) = when (tipo) { "book" -> "libro"; "series" -> "serie"; "movie" -> "película"; else -> "videojuego" }
    fun estadoInicial(tipo: String) = when (tipo) { "book" -> "Leyendo"; "series" -> "Viendo"; "game" -> "Jugando"; else -> "" }
    fun formato(f: String) = when (f) { "fisico" -> "físico"; "digital", "otro" -> f; else -> "" }
    fun normal(t: String) = CrearApunte.norm(t).trim()

    fun estados(tipo: String, actual: String): List<String> {
        val base = when (tipo) {
            "book" -> listOf("Leyendo", "Por leer", "Completado", "Abandonado")
            "series" -> listOf("Viendo", "Por ver", "Completada", "Abandonada")
            "game" -> listOf("Jugando", "Por jugar", "Completado", "Abandonado")
            else -> emptyList()
        }
        return if (base.isEmpty() || actual.isEmpty() || actual in base) base else base + actual
    }

    fun filtros(tipo: String): List<Pair<String, String>> {
        val (a, b, c) = when (tipo) {
            "book" -> Triple("todos.", "leídos.", "sin leer.")
            "movie" -> Triple("todas.", "vistas.", "sin ver.")
            "series" -> Triple("todas.", "terminadas.", "sin terminar.")
            else -> Triple("todos.", "completados.", "sin terminar.")
        }
        return listOf("todos" to a, "terminados" to b, "pendientes" to c, "cinco" to "5 estrellas.")
    }

    fun textoNota(n: Double) = (if (n == floor(n)) "${n.toInt()}" else "$n".replace('.', ',')) + " de 5."

    /// «la invitación» pasa a «La invitación»; «iPhone» se queda como está.
    fun mayuscula(texto: String): String {
        val t = texto.trim()
        val i = t.indexOfFirst { it.isLetter() }
        if (i < 0 || !t[i].isLowerCase() || t.substring(i + 1).takeWhile { !it.isWhitespace() }.any { it.isUpperCase() }) return t
        return t.substring(0, i) + t[i].uppercase() + t.substring(i + 1)
    }

    /// Solo con 10 o 13 caracteres válidos.
    fun isbn(texto: String): String {
        val s = texto.uppercase().filter { it in '0'..'9' || it == 'X' }
        return if ((s.length == 10 || s.length == 13) && 'X' !in s.dropLast(1)) s else ""
    }

    fun entradas(doc: DocumentoBitacora): List<EntradaOcio> = doc.valor("entries").lista.orEmpty().mapNotNull { v ->
        val id = v["id"].comoId ?: return@mapNotNull null
        val tipo = v["type"].texto?.takeIf { t -> tipos.any { it.first == t } } ?: return@mapNotNull null
        fun s(k: String) = v[k].texto ?: ""
        val entera = v["rating"].decimal?.toDouble() ?: 0.0
        val media = v["ratingMedia"].decimal?.toDouble()
        EntradaOcio(id, tipo, s("title").ifEmpty { "sin título" }, s("author"), v["status"].texto ?: estadoInicial(tipo), v["startDate"].texto ?: s("date"), s("endDate"),
            v["year"].let { it.texto ?: it.decimal?.toPlainString() } ?: "", if (media != null && floor(media) == floor(entera)) media else entera, s("notes"), s("url"), s("portada"),
            s("isbn"), s("platform"), s("format"), s("createdAt"), entero(v["seasonsSeen"]), entero(v["seasonsTotal"]))
    }.distinctBy { it.id }.sortedWith(compareByDescending<EntradaOcio> { it.fin.ifEmpty { it.inicio } }.thenByDescending { it.titulo.lowercase() })

    private fun entero(v: JsonElement?) = maxOf(0, v.entero ?: v.texto?.toIntOrNull() ?: 0)

    fun listas(doc: DocumentoBitacora) = doc.valor("cultureLists").lista.orEmpty().mapNotNull { v ->
        ListaOcio(v["id"].comoId ?: return@mapNotNull null, v["name"].texto ?: v["nombre"].texto ?: "lista", v["entryIds"].lista.orEmpty().mapNotNull { it.comoId })
    }.distinctBy { it.id }

    fun filtrar(l: List<EntradaOcio>, filtro: String, plataforma: String = "") = l.filter {
        (filtro != "terminados" || it.terminada) && (filtro != "pendientes" || !it.terminada) && (filtro != "cinco" || it.nota >= 5) && (plataforma.isEmpty() || normal(it.plataforma) == plataforma)
    }

    /// `l` llega ya por «lo último»; en lo demás, el título desempata.
    fun ordenar(l: List<EntradaOcio>, orden: String): List<EntradaOcio> {
        val alfabeto = Collator.getInstance(Locale.forLanguageTag("es")).apply { strength = Collator.PRIMARY }
        val titulo = Comparator<EntradaOcio> { a, b -> alfabeto.compare(a.titulo.trim(), b.titulo.trim()) }
        fun anio(e: EntradaOcio) = e.anio.take(4).toIntOrNull() ?: 0
        return when (orden) {
            "anadidos" -> l.sortedByDescending { it.creada }
            "alfabetico" -> l.sortedWith(titulo)
            // Por apellidos, como en una librería; lo que no tiene autor, al final.
            "autor" -> l.sortedWith(compareBy<EntradaOcio> { it.autor.isBlank() }.thenComparator { a, b -> alfabeto.compare(apellido(a.autor), apellido(b.autor)) }.then(titulo))
            "publicacion" -> l.sortedWith(compareByDescending<EntradaOcio> { anio(it) }.then(titulo))
            "nota" -> l.sortedWith(compareByDescending<EntradaOcio> { it.nota }.then(titulo))
            else -> l
        }
    }

    fun apellido(autor: String): String { val p = normal(autor).split(Regex("\\s+")); return (p.drop(1) + p.take(1)).joinToString(" ") }

    /// Los juegos por plataforma: la que más tiene primero y lo que no la lleva, al final.
    fun porPlataforma(l: List<EntradaOcio>): List<Pair<String, List<EntradaOcio>>> =
        l.groupBy { normal(it.plataforma) }.entries.sortedWith(compareBy({ it.key.isEmpty() }, { -it.value.size }, { it.key })).map { mayuscula(it.value[0].plataforma) to it.value }
}

@Serializable
sealed class OperacionOcio : Operacion() {
    override val claves get() = listOf("entries")
    abstract fun aplicar(valores: Valores): Cambios

    /// Solo los campos que llegan (title, author, status, startDate, endDate, year, rating, notes, url, portada, isbn, platform,
    /// format, seasonsSeen y seasonsTotal, todos como texto): lo demás de la entrada y lo cambiado en otro sitio se quedan.
    @Serializable
    @SerialName("guardarOcio")
    data class Guardar(val id: String, val tipo: String, val nueva: Boolean, val ahora: String, val campos: Map<String, String>) : OperacionOcio() {
        override fun aplicar(valores: Valores): Cambios {
            val lista = valores["entries"].lista.orEmpty()
            val antes = lista.firstOrNull { it["id"].comoId == id }
            if (CATEGORIAS[tipo] == null || antes == null && (!nueva || campos["title"].isNullOrBlank()) || antes != null && antes["type"].texto != tipo) return emptyMap()
            var o = antes.objeto ?: objeto("id" to js(id), "type" to js(tipo), "categoryId" to js(CATEGORIAS[tipo]!!), "createdAt" to js(ahora), "tags" to JsonArray(emptyList()), "rating" to js(0), "notes" to js(""))
            for ((k, bruto) in campos) {
                val v = bruto.trim()
                o = when (k) {
                    "title" -> if (v.isEmpty()) o else o.con(k to js(v.take(200)))
                    "author", "status", "startDate", "endDate", "notes", "url" -> o.con(k to js(v.take(TOPES[k] ?: 200)))
                    "year" -> o.con(k to (v.toBigDecimalOrNull()?.let(::js) ?: JsonNull))
                    "rating" -> {
                        val n = (((v.toDoubleOrNull() ?: 0.0) * 2).roundToInt() / 2.0).coerceIn(0.0, 5.0)
                        val x = o.con("rating" to js(n.toInt()))
                        if (n == floor(n)) x.sin("ratingMedia") else x.con("ratingMedia" to js(BigDecimal(n.toString())))
                    }
                    "portada" -> if (v.isEmpty()) o.con(k to js("")) else if (v.startsWith("https://")) o.con(k to js(v.take(2000))).sin("portadaPendiente") else o
                    "isbn" -> LecturaOcio.isbn(v).let { if (it.isEmpty()) o.sin(k) else o.con(k to js(it)) }
                    "platform" -> if (v.isEmpty()) o.sin(k) else o.con(k to js(v.take(60)))
                    "format" -> if (v.isEmpty() || LecturaOcio.formato(v).isEmpty()) o.sin(k) else o.con(k to js(v))
                    "seasonsSeen", "seasonsTotal" -> { val n = (v.toIntOrNull() ?: 0).coerceIn(0, 99); if (n == 0) o.sin(k) else o.con(k to js(n)) }
                    else -> o
                }
            }
            if (antes == null || "startDate" in campos || "endDate" in campos) o = o.con("date" to js(o["startDate"].textoLleno ?: o["endDate"].texto ?: ""))
            return mapOf("entries" to JsonArray(if (antes == null) lista + o else lista.map { if (it["id"].comoId == id) o else it }))
        }
    }

    /// La que se busca sola: no pisa la que se haya puesto mientras tanto.
    @Serializable
    @SerialName("portadaSiFalta")
    data class PortadaSiFalta(val id: String, val portada: String) : OperacionOcio() {
        override fun aplicar(valores: Valores): Cambios {
            val lista = valores["entries"].lista.orEmpty()
            val e = lista.firstOrNull { it["id"].comoId == id }.objeto
            if (e == null || !portada.startsWith("https://") || e["type"].texto !in CATEGORIAS || e["portada"].textoLleno != null) return emptyMap()
            return mapOf("entries" to JsonArray(lista.map { if (it["id"].comoId == id) e.con("portada" to js(portada)).sin("portadaPendiente") else it }))
        }
    }

    /// completarTareaValorarPelicula: poner la nota da por hecha su tarea «valorar».
    @Serializable
    @SerialName("completarValorar")
    data class Valorada(val id: String, val ahora: Long) : OperacionOcio() {
        override val claves get() = listOf("dayPlanner")
        override fun aplicar(valores: Valores): Cambios {
            val p = valores["dayPlanner"].objeto ?: return emptyMap()
            val dias = p["days"].objeto ?: return emptyMap()
            fun toca(t: JsonElement) = (t["valorarPeliculaId"].comoId == id || t["valorarOcioId"].comoId == id) && t["done"].booleano != true
            if (dias.values.none { it.lista.orEmpty().any(::toca) }) return emptyMap()
            return mapOf("dayPlanner" to p.con("days" to JsonObject(dias.mapValues { (_, l) -> l.lista?.let { x -> JsonArray(x.map { t -> if (toca(t)) t.objeto!!.con("done" to js(true), "hechaEn" to js(ahora)) else t }) } ?: l })))
        }
    }

    @Serializable
    @SerialName("guardarListaOcio")
    data class GuardarLista(val id: String, val nueva: Boolean, val nombre: String, val poner: List<String>, val quitar: List<String>) : OperacionOcio() {
        override val claves get() = listOf("cultureLists")
        override fun aplicar(valores: Valores): Cambios {
            val listas = valores["cultureLists"].lista.orEmpty()
            val antes = listas.firstOrNull { it["id"].comoId == id }.objeto
            if (nombre.isBlank() || antes == null && !nueva) return emptyMap()
            val ids = (antes["entryIds"].lista.orEmpty().mapNotNull { it.comoId } + poner).distinct() - quitar.toSet()
            val o = (antes ?: objeto("id" to js(id))).con("name" to js(nombre.trim().take(100)), "entryIds" to JsonArray(ids.map { js(it) }))
            return mapOf("cultureLists" to JsonArray(if (antes == null) listas + o else listas.map { if (it["id"].comoId == id) o else it }))
        }
    }

    @Serializable
    @SerialName("borrarListaOcio")
    data class BorrarLista(val id: String) : OperacionOcio() {
        override val claves get() = listOf("cultureLists")
        override fun aplicar(valores: Valores): Cambios {
            val listas = valores["cultureLists"].lista.orEmpty()
            return if (listas.none { it["id"].comoId == id }) emptyMap() else mapOf("cultureLists" to JsonArray(listas.filter { it["id"].comoId != id }))
        }
    }

    companion object {
        private val CATEGORIAS = mapOf("book" to "cat_libro", "series" to "cat_serie", "movie" to "cat_pelicula", "game" to "cat_videojuego")
        private val TOPES = mapOf("status" to 40, "notes" to 4000, "url" to 1000)
    }
}

// ImportadoresOcio.swift: los CSV de Goodreads, Letterboxd e IMDb.
object ImportarOcio {
    val fuentes = mapOf("book" to "goodreads", "movie" to "letterboxd", "series" to "imdb")

    class Resultado(val ops: List<Operacion>, val omitidas: Int)

    /// Null si el archivo no es de los suyos.
    fun leer(texto: String, tipo: String, hay: List<EntradaOcio>, ahoraMs: Long): Resultado? {
        val filas = csv(texto)
        val cabecera = filas.firstOrNull()?.map { it.trim() } ?: return null
        val titulo = if (tipo == "movie") "Name" else "Title"
        if (titulo !in cabecera || filas.size < 2) return null
        val ahora = Fechas.isoUtc(ahoraMs)
        val vistos = hay.filter { it.tipo == tipo }.map { LecturaOcio.normal(it.titulo) + "|" + it.anio }.toMutableSet()
        val ops = mutableListOf<Operacion>()
        for (f in filas.drop(1)) {
            fun c(vararg k: String) = k.firstNotNullOfOrNull { n -> cabecera.indexOf(n).takeIf { it >= 0 }?.let { f.getOrNull(it) }?.trim()?.ifEmpty { null } } ?: ""
            val t = c(titulo)
            val clase = c("Title Type")
            if (t.isEmpty() || tipo == "series" && clase.isNotEmpty() && clase !in SERIES) continue
            val campos = when (tipo) {
                "book" -> {
                    // «to-read» también contiene «read»: solo cuenta el estante entero.
                    val estante = c("Exclusive Shelf", "Bookshelves").lowercase().split(',').map { it.trim() }
                    val leido = "read" in estante
                    val fecha = if (leido) iso(c("Date Read", "Date Added")) else ""
                    mapOf("author" to LecturaOcio.mayuscula(c("Author")), "status" to if (leido) "Completado" else if ("to-read" in estante) "Por leer" else "Leyendo", "startDate" to fecha, "endDate" to fecha,
                        "year" to c("Original Publication Year", "Year Published"), "rating" to c("My Rating"), "isbn" to c("ISBN13", "ISBN"))
                }
                "movie" -> iso(c("Watched Date", "Date", "Rated Date")).let { mapOf("startDate" to it, "endDate" to it, "year" to c("Year"), "rating" to c("Rating"), "url" to c("Letterboxd URI", "URL"), "notes" to c("Tags")) }
                else -> iso(c("Date Rated")).let { mapOf("status" to if (it.isEmpty()) "Viendo" else "Completada", "startDate" to it, "endDate" to it, "year" to c("Year"), "rating" to "${(c("Your Rating").toDoubleOrNull() ?: 0.0) / 2}", "url" to c("URL")) }
            }
            if (!vistos.add(LecturaOcio.normal(t) + "|" + campos["year"])) continue
            ops.add(OperacionOcio.Guardar(Ids.nuevo("ocio"), tipo, true, ahora, (campos + ("title" to LecturaOcio.mayuscula(t))).filterValues { it.isNotEmpty() }))
        }
        return Resultado(ops, filas.size - 1 - ops.size)
    }

    private val SERIES = setOf("tvSeries", "tvMiniSeries", "TV Series", "TV Mini Series")

    fun iso(v: String): String {
        Regex("""^(\d{4})[-/](\d{1,2})[-/](\d{1,2})""").find(v)?.destructured?.let { (a, m, d) -> return fecha(a, m, d) }
        val (a, b, c) = Regex("""^(\d{1,2})/(\d{1,2})/(\d{4})""").find(v)?.destructured ?: return ""
        return fecha(c, a, b).ifEmpty { fecha(c, b, a) }
    }

    private fun fecha(a: String, m: String, d: String) = "$a-${m.padStart(2, '0')}-${d.padStart(2, '0')}".takeIf { Fechas.desdeIso(it) != null } ?: ""

    fun csv(texto: String): List<List<String>> {
        val filas = mutableListOf<List<String>>()
        var fila = mutableListOf<String>()
        val campo = StringBuilder()
        var dentro = false
        val t = texto.removePrefix("\uFEFF").replace("\r\n", "\n").replace('\r', '\n')
        fun cerrarFila() { fila.add(campo.toString()); campo.clear(); if (fila.any { it.isNotEmpty() }) filas.add(fila); fila = mutableListOf() }
        var i = 0
        while (i < t.length) {
            val c = t[i]
            if (c == '"') { if (dentro && t.getOrNull(i + 1) == '"') { campo.append('"'); i++ } else dentro = !dentro }
            else if (c == ',' && !dentro) { fila.add(campo.toString()); campo.clear() }
            else if (c == '\n' && !dentro) cerrarFila()
            else campo.append(c)
            i++
        }
        cerrarFila()
        return filas
    }
}
