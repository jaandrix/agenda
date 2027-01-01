package es.appbitacora.app.datos

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import java.time.LocalDate
import java.time.temporal.ChronoUnit

// LecturaEstudios (EstudiosView.swift) y LecturaHorario (HorarioEstudios.swift).

data class ItemEstudio(
    val id: String, val lista: String, val titulo: String, val fecha: String, val hora: String, val estado: String, val hecho: Boolean,
    val nota: String, val peso: String, val asignaturaId: String, val asignatura: String,
) {
    val esTrabajo get() = lista == "assignments"
    val pendiente get() = estado == "pendiente." || estado == "vencido."
    val orden get() = fecha.ifEmpty { "9" } + hora
    fun dias(hoy: LocalDate): Int? = Fechas.desdeIso(fecha)?.let { ChronoUnit.DAYS.between(hoy, it).toInt() }
}

data class AsignaturaVista(val id: String, val nombre: String, val pendientes: List<ItemEstudio>, val pasados: List<ItemEstudio>) {
    val media: String? get() = LecturaEstudios.media(pasados + pendientes)
}

data class ClaseHorario(val dia: String, val indice: Int, val hora: String, val fin: String, val asignatura: String)

object LecturaEstudios {
    /// estadoItemAsignatura de la web.
    fun vista(doc: DocumentoBitacora, hoy: LocalDate): List<AsignaturaVista> = doc.valor("studies")["subjects"].lista.orEmpty().mapNotNull { s ->
        val aid = s["id"].comoId ?: return@mapNotNull null
        val nombre = s["name"].texto ?: "asignatura"
        val todos = listOf("exams", "assignments").flatMap { k ->
            s[k].lista.orEmpty().mapNotNull { x ->
                val id = x["id"].comoId ?: return@mapNotNull null
                val fecha = x["date"].texto ?: ""
                val hecho = x["done"].booleano == true
                val nota = cifra(x["grade"])
                val estado = when {
                    nota.isNotEmpty() -> "calificado, $nota."
                    k == "assignments" && hecho -> "entregado."
                    fecha.isNotEmpty() && fecha < hoy.toString() -> if (k == "assignments") "vencido." else "hecho, sin nota."
                    else -> "pendiente."
                }
                ItemEstudio(id, k, x["title"].textoLleno ?: "sin título", fecha, x["time"].texto ?: "", estado, hecho, nota, cifra(x["weight"]), aid, nombre)
            }
        }.sortedBy { it.orden }
        AsignaturaVista(aid, nombre, todos.filter { it.pendiente }, todos.filterNot { it.pendiente }.reversed())
    }

    fun proximos(l: List<AsignaturaVista>): List<ItemEstudio> = l.flatMap { it.pendientes }.sortedBy { it.orden }

    /// La nota o el peso, vengan como número o como texto; lo que no es una cifra no cuenta.
    private fun cifra(v: JsonElement?): String = (v as? JsonPrimitive)?.content?.takeIf { numero(it) != null } ?: ""

    private fun numero(t: String): Double? = t.replace(',', '.').toDoubleOrNull()

    /// Ponderada si todas llevan peso; si no, simple.
    fun media(items: List<ItemEstudio>): String? {
        val con = items.mapNotNull { i -> numero(i.nota)?.let { it to (numero(i.peso) ?: 0.0) } }
        if (con.isEmpty()) return null
        val m = if (con.all { it.second > 0 }) con.sumOf { it.first * it.second } / con.sumOf { it.second } else con.sumOf { it.first } / con.size
        return "%.1f".format(java.util.Locale.ROOT, m).replace('.', ',')
    }
}

object LecturaHorario {
    val dias = listOf("lun" to "lunes", "mar" to "martes", "mie" to "miércoles", "jue" to "jueves", "vie" to "viernes", "sab" to "sábado", "dom" to "domingo")
    val letras = listOf("L", "M", "X", "J", "V", "S", "D")

    fun clave(d: LocalDate) = dias[d.dayOfWeek.value - 1].first
    fun nombre(clave: String) = dias.firstOrNull { it.first == clave }?.second ?: clave

    fun vista(doc: DocumentoBitacora): Map<String, List<ClaseHorario>> {
        val sch = doc.valor("studies")["schedule"]
        return dias.associate { (d, _) ->
            d to sch[d].lista.orEmpty().mapIndexedNotNull { n, b -> b.objeto?.let { ClaseHorario(d, n, b["time"].texto ?: "", b["endTime"].texto ?: "", b["subject"].texto ?: "") } }
                .sortedWith(compareBy({ it.hora.ifEmpty { "99" } }, { it.indice }))
        }
    }

    fun minutos(h: String): Int? = Fechas.minutosCiviles(h).takeIf { it in 0 until 1440 }
    fun hhmm(m: Int): String = m.coerceIn(0, 23 * 60 + 55).let { "%02d:%02d".format(java.util.Locale.ROOT, it / 60, it % 60) }

    /// La duración que más se repite entre las que tienen fin, o 55 minutos.
    fun duracionTipica(h: Map<String, List<ClaseHorario>>): Int =
        h.values.flatten().mapNotNull { c -> val a = minutos(c.hora); val b = minutos(c.fin); if (a != null && b != null && b > a) b - a else null }
            .groupingBy { it }.eachCount().maxByOrNull { it.value }?.key ?: 55

    /// La hora que propone el hueco de después de una clase; con otra detrás, solo si caben 15 minutos.
    fun hueco(c: ClaseHorario, siguiente: ClaseHorario?, tipica: Int): String? {
        val fin = minutos(c.fin) ?: (minutos(c.hora) ?: return null) + tipica
        if (fin >= 23 * 60 + 55) return null
        if (siguiente != null && (c.fin.isEmpty() || (minutos(siguiente.hora) ?: return null) - fin < 15)) return null
        return hhmm(fin)
    }

    fun enCurso(c: ClaseHorario, ahora: Int): Boolean {
        val a = minutos(c.hora) ?: return false
        return ahora >= a && ahora < (minutos(c.fin) ?: (a + 1))
    }

    fun asignaturas(doc: DocumentoBitacora): List<String> =
        (doc.valor("studies")["subjects"].lista.orEmpty().mapNotNull { it["name"].texto } + vista(doc).values.flatten().map { it.asignatura })
            .map { it.trim() }.filter { it.isNotEmpty() }.distinctBy { it.lowercase() }
}

// marcarTrabajo, editarItemEstudio y borrarItemEstudio (Operaciones.swift) y HorarioOp. Crear es OperacionApunte.CrearEntrega.
@Serializable
sealed class OperacionEstudio : Operacion() {
    abstract fun aplicar(valores: Valores): Cambios

    @Serializable
    @SerialName("marcarTrabajo")
    data class MarcarTrabajo(val asignaturaId: String, val id: String, val hecho: Boolean, val momentoMs: Long) : OperacionEstudio() {
        override val claves get() = listOf("studies", "dayPlanner")
        override fun aplicar(valores: Valores): Cambios {
            val (st, w, nombre) = cambiarItem(valores, asignaturaId, "assignments", id) { it.con("done" to js(hecho)) } ?: return emptyMap()
            var p = Planificador.planificador(valores["dayPlanner"])
            val sitio = Planificador.buscar("planner_assign_$id", p)
            val fecha = w["date"].texto ?: ""
            if (sitio != null) {
                p = Planificador.cambiar(sitio, p) { t ->
                    if (t["done"].booleano == hecho) t
                    else t.con("done" to js(hecho)).let { if (hecho) it.con("hechaEn" to JsonPrimitive(momentoMs)) else it.sin("hechaEn") }
                }
            } else if (Fechas.desdeIso(fecha) != null && w["fueraDelPlanificador"].booleano != true) {
                p = Planificador.poner(tarea(w, nombre, ""), fecha, p).first
            }
            return mapOf("studies" to st, "dayPlanner" to p)
        }
    }

    @Serializable
    @SerialName("editarItemEstudio")
    data class Editar(val asignaturaId: String, val lista: String, val id: String, val titulo: String, val fecha: String, val hora: String, val nota: String, val peso: String) : OperacionEstudio() {
        override val claves get() = listOf("studies", "entries", "dayPlanner")
        override fun aplicar(valores: Valores): Cambios {
            val (st, x, nombre) = cambiarItem(valores, asignaturaId, lista, id) { antes ->
                var o = antes
                for ((k, v) in listOf("title" to js(titulo), "date" to js(fecha), "time" to js(hora), "grade" to cifra(nota), "weight" to cifra(peso))) {
                    // Sin hora y sin la clave en la nube, no se añade una vacía.
                    if (o[k] != v && !(k == "time" && hora.isEmpty() && o[k] == null)) o = o.con(k to v)
                }
                o
            } ?: return emptyMap()
            val r = linkedMapOf<String, JsonElement>("studies" to st)

            val entradas = valores["entries"].lista.orEmpty().toMutableList()
            val n = entradas.indexOfFirst { it["linkedItemId"].comoId == id }
            if (fecha.isNotEmpty()) {
                val campos = arrayOf<Pair<String, JsonElement>>("title" to js("${if (lista == "exams") "Examen" else "Entrega"}: ${titulo.ifEmpty { "Sin título" }} ($nombre)"),
                    "date" to js(fecha), "time" to js(hora))
                val e = entradas.getOrNull(n).objeto
                if (e != null) entradas[n] = e.con(*campos).let { if (it["eventType"].texto == "otro") it.con("eventType" to js("estudios")) else it }
                else entradas.add(objeto("id" to js("evt_$id"), "type" to js("event"), "eventType" to js("estudios"), "notes" to js(""), "linkedItemId" to js(id),
                    "linkedSubjectId" to js(asignaturaId), "linkedKind" to js(lista)).con(*campos))
            } else if (n >= 0) entradas.removeAt(n)
            r["entries"] = JsonArray(entradas)

            if (lista == "assignments") {
                val pid = "planner_assign_$id"
                val p = Planificador.planificador(valores["dayPlanner"])
                val sitio = Planificador.buscar(pid, p)
                val existente = sitio?.let { Planificador.tareaEn(it, p) }
                // Todas las copias: una fusión vieja pudo dejar dos y la que sobraba se arrastraba cada día.
                val copias = p["days"].objeto.orEmpty().values.sumOf { l -> l.lista.orEmpty().count { it["id"].comoId == pid } }
                if (fecha.isEmpty() || x["fueraDelPlanificador"].booleano == true) r["dayPlanner"] = sinCopias(p, pid)
                else {
                    val deseada = tarea(x, nombre, horaPropia(existente, x["time"].texto))
                    val igual = (sitio as? Planificador.Sitio.Dia)?.dia == fecha && existente == deseada && copias == 1
                    if (!igual) r["dayPlanner"] = Planificador.poner(deseada, fecha, sinCopias(p, pid)).first
                }
            }
            return r
        }
    }

    @Serializable
    @SerialName("borrarItemEstudio")
    data class Borrar(val asignaturaId: String, val lista: String, val id: String) : OperacionEstudio() {
        override val claves get() = listOf("studies", "entries", "dayPlanner")
        override fun aplicar(valores: Valores): Cambios {
            val (st) = cambiarItem(valores, asignaturaId, lista, id) { null } ?: return emptyMap()
            val r = linkedMapOf<String, JsonElement>("studies" to st, "entries" to JsonArray(valores["entries"].lista.orEmpty().filter { it["linkedItemId"].comoId != id }))
            if (lista == "assignments") r["dayPlanner"] = sinCopias(Planificador.planificador(valores["dayPlanner"]), "planner_assign_$id")
            return r
        }
    }

    /// Las clases no llevan id: se reconocen por día, hora y asignatura.
    @Serializable
    data class SitioClase(val dia: String, val hora: String, val asignatura: String)

    @Serializable
    @SerialName("horarioGuardarClase")
    data class GuardarClase(val antes: SitioClase?, val dia: String, val hora: String, val fin: String, val asignatura: String) : OperacionEstudio() {
        override val claves get() = listOf("studies")
        override fun aplicar(valores: Valores): Cambios {
            val asig = asignatura.trim().take(80)
            val valeFin = fin.isEmpty() || (Fechas.horaValida(fin) && hora.isNotEmpty() && fin > hora)
            if (LecturaHorario.dias.none { it.first == dia } || asig.isEmpty() || !(hora.isEmpty() || Fechas.horaValida(hora)) || !valeFin) return emptyMap()
            return cambiarHorario(valores) { sch ->
                fun conFin(b: JsonObject) = if (fin.isEmpty()) b.sin("endTime") else b.con("endTime" to js(fin))
                val a = antes?.let { sitio(sch, it.dia, it.hora, it.asignatura) } ?: -1
                val ya = sitio(sch, dia, hora, asig)
                if (a < 0 && ya >= 0) {
                    sch[dia] = JsonArray(sch[dia].lista.orEmpty().toMutableList().also { it[ya] = conFin(it[ya].objeto!!) })
                } else {
                    val vieja = if (a < 0) JsonObject(emptyMap()) else {
                        val l = sch[antes!!.dia].lista.orEmpty().toMutableList()
                        val o = l.removeAt(a).objeto ?: JsonObject(emptyMap())
                        sch[antes.dia] = JsonArray(l)
                        o
                    }
                    val l = sch[dia].lista.orEmpty().toMutableList()
                    val pos = l.indexOfFirst { (it["time"].texto ?: "") > hora }.let { if (it < 0) l.size else it }
                    l.add(pos, conFin(vieja.con("time" to js(hora), "subject" to js(asig))))
                    sch[dia] = JsonArray(l)
                }
            }
        }
    }

    @Serializable
    @SerialName("horarioQuitarClase")
    data class QuitarClase(val clase: SitioClase) : OperacionEstudio() {
        override val claves get() = listOf("studies")
        override fun aplicar(valores: Valores): Cambios = cambiarHorario(valores) { sch ->
            val n = sitio(sch, clase.dia, clase.hora, clase.asignatura)
            if (n >= 0) sch[clase.dia] = JsonArray(sch[clase.dia].lista.orEmpty().toMutableList().also { it.removeAt(n) })
        }
    }

    companion object {
        private fun cifra(t: String): JsonElement = t.trim().replace(',', '.').toBigDecimalOrNull()?.let { JsonPrimitive(it) } ?: js("")

        /// `studies` con el examen o trabajo cambiado (null lo quita), cómo queda y el nombre de su asignatura. Primero se busca en
        /// la suya y, si ya no está ahí, en cualquiera.
        private fun cambiarItem(valores: Valores, aid: String, lista: String, id: String, f: (JsonObject) -> JsonObject?): Triple<JsonObject, JsonObject, String>? {
            if (lista != "exams" && lista != "assignments") return null
            val st = valores["studies"].objeto ?: return null
            val asig = st["subjects"].lista.orEmpty().toMutableList()
            for (i in asig.indices.sortedBy { asig[it]["id"].comoId != aid }) {
                val s = asig[i].objeto ?: continue
                val items = s[lista].lista.orEmpty().toMutableList()
                val j = items.indexOfFirst { it["id"].comoId == id }
                val antes = items.getOrNull(j).objeto ?: continue
                val nuevo = f(antes)
                if (nuevo == null) items.removeAt(j) else items[j] = nuevo
                asig[i] = s.con(lista to JsonArray(items))
                return Triple(st.con("subjects" to JsonArray(asig)), nuevo ?: antes, s["name"].texto ?: "")
            }
            return null
        }

        /// La tarea «trabajo pendiente.» del día de entrega: sin hora propia, con la entrega en la fecha límite.
        private fun tarea(w: JsonObject, asignatura: String, hora: String): JsonObject = Limite.poner(
            objeto("id" to js("planner_assign_${w["id"].comoId}"), "time" to js(hora), "title" to js("trabajo pendiente. " + (w["title"].textoLleno ?: "Sin título")),
                "notes" to js(if (asignatura.isEmpty()) "" else "Asignatura: $asignatura"), "done" to js(w["done"].booleano == true), "arrastrado" to js(false),
                "linkedAssignmentId" to js(w["id"].comoId ?: "")), w["date"].texto, w["time"].texto)

        /// Solo la hora puesta a mano en el plan: ni la de entrega, ni la de su plazo, ni el «23:59» de antes.
        private fun horaPropia(t: JsonObject?, horaTrabajo: String?): String =
            t?.get("time").textoLleno?.takeIf { it != "23:59" && it != horaTrabajo && it != t?.get("horaLimite").texto } ?: ""

        private fun sinCopias(p: JsonObject, id: String): JsonObject {
            var r = p
            while (true) r = Planificador.quitar(Planificador.buscar(id, r) ?: return r, r).first
        }

        private fun sitio(sch: Map<String, JsonElement>, dia: String, hora: String, asig: String): Int =
            sch[dia].lista.orEmpty().indexOfFirst { it.objeto != null && (it["time"].texto ?: "") == hora && (it["subject"].texto ?: "") == asig }

        private fun cambiarHorario(valores: Valores, f: (MutableMap<String, JsonElement>) -> Unit): Cambios {
            val st = valores["studies"].objeto ?: JsonObject(emptyMap())
            val antes = st["schedule"].objeto ?: JsonObject(emptyMap())
            val sch = antes.toMutableMap()
            f(sch)
            return if (sch == antes.toMap()) emptyMap() else mapOf("studies" to st.con("schedule" to JsonObject(sch)))
        }
    }
}
