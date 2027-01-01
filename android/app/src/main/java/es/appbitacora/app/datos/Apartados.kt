package es.appbitacora.app.datos

data class Apartado(val vista: String, val nombre: String)

// Apartados.swift (NAV_SECTIONS, APARTADOS_OPCIONALES, apartadoVisible y enMenu en js/nucleo.js): la misma lista y la misma
// visibilidad que el menú de la web y del iPhone. Lo que aún no es nativo abre su página en appbitacora.es.
object Apartados {
    val secciones: List<Pair<String, List<Apartado>>> = listOf(
        "general" to listOf(a("calendar", "calendario"), a("home", "panorama"), a("planner", "planificador"), a("compra", "despensa"),
            a("habits", "rutinas"), a("notes", "notas")),
        "desarrollo" to listOf(a("events", "eventos"), a("finances", "finanzas"), a("work", "empleo"), a("studies", "estudios"),
            a("profesorado", "profesorado"), a("documents", "documentos"), a("goals", "objetivos"), a("projects", "proyectos"), a("links", "enlaces")),
        "otros" to listOf(a("culture", "ocio"), a("friends", "social"), a("travels", "viajes"), a("actualizaciones", "envíos"),
            a("transporte", "transporte"), a("collectibles", "coleccionables"), a("tags", "etiquetas"), a("graph", "conexiones")),
        "sistema" to listOf(a("avisos", "avisos"), a("bandeja", "propuestas"), a("suggestions", "sugerencias"), a("settings", "ajustes")),
    )

    private fun a(vista: String, nombre: String) = Apartado(vista, nombre)

    /// Los que ya tienen pantalla propia en Android, con la pestaña o la pantalla que los abre.
    val nativos = mapOf("calendar" to "calendario", "planner" to "plan", "habits" to "rutinas", "notes" to "notas", "finances" to "finanzas", "events" to "eventos",
        "avisos" to "avisos", "settings" to "ajustes", "studies" to "estudios", "compra" to "despensa", "goals" to "objetivos", "documents" to "documentos", "friends" to "social",
        "projects" to "proyectos", "travels" to "viajes", "culture" to "ocio", "links" to "enlaces", "actualizaciones" to "envios", "collectibles" to "coleccionables", "work" to "empleo", "tags" to "etiquetas", "home" to "panorama",
        "profesorado" to "profesorado", "graph" to "conexiones", "bandeja" to "propuestas")

    val perfiles = listOf("estudiante" to "estudiante.", "trabajador" to "trabajo.", "ambos" to "las dos.")

    /// APARTADOS_OPCIONALES, con los textos de AjustesPaginas.swift: vista, título y qué es.
    val opcionales = listOf(
        Triple("studies", "estudios.", "asignaturas, horario, exámenes y entregas."),
        Triple("work", "empleo.", "tu trabajo actual, el historial, la agenda laboral y tu cv."),
        Triple("estudiar", "repaso.", "pestaña de estudios: pomodoro, temario y tarjetas de repaso."),
        Triple("universidad", "carrera.", "pestaña de estudios: tu carrera por cuatrimestres."),
        Triple("profesorado", "profesorado.", "si das clase: el cuadrante del curso con todas tus clases."),
        Triple("compra", "despensa.", "la lista de la compra por secciones, tickets y recetas."),
        Triple("actualizaciones", "envíos.", "tus pedidos por internet y por dónde van."),
        Triple("transporte", "transporte.", "tus paradas de bus de zaragoza, en directo."),
        Triple("projects", "proyectos.", "proyectos con fases, lista o tablero."),
        Triple("links", "enlaces.", "webs y recursos guardados por carpetas."),
        Triple("tags", "etiquetas.", "todo lo que lleva la misma etiqueta, junto."),
        Triple("graph", "conexiones.", "cómo se relacionan tus viajes, personas, lugares y etiquetas."),
        Triple("collectibles", "coleccionables.", "tu colección con su valor de mercado."),
    )

    fun web(vista: String) = "https://appbitacora.es/app/#$vista"

    fun buscar(vista: String): Apartado? = secciones.flatMap { it.second }.firstOrNull { it.vista == vista }

    // porDefecto() de cada opcional, sin elección guardada.
    fun visible(vista: String, doc: DocumentoBitacora): Boolean {
        val cfg = doc.valor("apartadosConfig")
        cfg["opcionales"][vista].booleano?.let { return it }
        val perfil = cfg["perfil"].texto
        fun llena(clave: String) = doc.valor(clave).lista.orEmpty().isNotEmpty()
        fun entradas() = doc.valor("entries").lista.orEmpty()
        return when (vista) {
            "studies" -> perfil != "trabajador"
            "work" -> perfil != "estudiante"
            "estudiar" -> doc.valor("estudiar")["tarjetas"].lista.orEmpty().isNotEmpty()
            "universidad" -> false
            "profesorado" -> doc.valor("profesorado")["clases"].lista.orEmpty().isNotEmpty()
            "compra" -> doc.valor("listaCompra")["listas"].lista.orEmpty().any { it["items"].lista.orEmpty().isNotEmpty() }
            "actualizaciones" -> llena("pedidos")
            "transporte" -> doc.valor("servicios")["transporte"]["favoritos"].lista.orEmpty().isNotEmpty()
            "projects" -> entradas().any { it["type"].texto == "project" }
            "links" -> llena("links")
            "tags" -> entradas().any { it["tags"].lista.orEmpty().isNotEmpty() }
            "graph" -> entradas().size >= 30
            "collectibles" -> llena("collectibles")
            else -> true
        }
    }

    private val estudios = listOf("studies", "estudiar", "universidad")

    private fun enMenu(vista: String, doc: DocumentoBitacora) = if (vista == "studies") estudios.any { visible(it, doc) } else visible(vista, doc)

    /// La fila «estudios» abre la primera pestaña encendida.
    fun destino(vista: String, doc: DocumentoBitacora) = if (vista == "studies") estudios.firstOrNull { visible(it, doc) } ?: vista else vista

    fun visibles(doc: DocumentoBitacora) = secciones.map { (s, l) -> s to l.filter { enMenu(it.vista, doc) } }.filter { it.second.isNotEmpty() }
}
