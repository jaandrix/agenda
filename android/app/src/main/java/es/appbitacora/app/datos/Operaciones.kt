package es.appbitacora.app.datos

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import java.time.Instant

// DataContract/Operaciones.swift: cambios pequeños y con significado, no documentos. Se guardan en la cola antes de
// enseñarse y, al subir, se vuelven a aplicar sobre lo último de la nube (no sobre la copia vieja): así respetan lo que la
// web o el conector cambiaron entretanto. Todas son idempotentes: aplicarlas dos veces da lo mismo que una.
@Serializable
sealed class Operacion {
    /// Las claves de primer nivel que puede cambiar: solo estas viajan en el parche.
    abstract val claves: List<String>

    @Serializable
    @SerialName("marcarTarea")
    data class MarcarTarea(val id: String, val hecha: Boolean, val momentoMs: Long) : Operacion() {
        override val claves get() = listOf("dayPlanner", "entries", "studies", "listasPanorama")
    }
}

@Serializable
data class OperacionPendiente(val id: String, val operacion: Operacion)

object AplicarOperaciones {
    /// Aplica las operaciones en orden sobre `doc`: devuelve el documento resultante y el parche (solo lo que cambió).
    fun sobre(doc: DocumentoBitacora, ops: List<Operacion>): Pair<DocumentoBitacora, Map<String, JsonElement>> {
        var actual = doc
        val parche = linkedMapOf<String, JsonElement>()
        for (op in ops) {
            val valores = op.claves.associateWith { actual.valor(it) }
            val cambios = aplicar(op, valores).filter { (k, v) -> v != valores[k] && k !in ContratoDatos.especiales }
            if (cambios.isEmpty()) continue
            actual = actual.conCambios(cambios)
            parche.putAll(cambios)
        }
        return actual to parche.filterKeys { doc.valor(it) != actual.valor(it) }
    }

    fun aplicar(op: Operacion, valores: Map<String, JsonElement?>): Map<String, JsonElement> = when (op) {
        is Operacion.MarcarTarea -> Planificador.marcar(op, valores)
        is OperacionPlan -> op.aplicar(valores)
        is OperacionApunte -> op.aplicar(valores)
        is OperacionRutina -> op.aplicar(valores)
        is OperacionNota -> op.aplicar(valores)
        is OperacionFinanzas -> op.aplicar(valores)
        is OperacionEvento -> op.aplicar(valores)
        is OperacionAjuste -> op.aplicar(valores)
        is OperacionEstudio -> op.aplicar(valores)
        is OperacionDespensa -> op.aplicar(valores)
        is OperacionObjetivo -> op.aplicar(valores)
        is OperacionDocumento -> op.aplicar(valores)
        is OperacionProyecto -> op.aplicar(valores)
        is OperacionViaje -> op.aplicar(valores)
        is OperacionOcio -> op.aplicar(valores)
        is OperacionGuardados -> op.aplicar(valores)
        is OperacionEmpleo -> op.aplicar(valores)
        is OperacionEtiqueta -> op.aplicar(valores)
        is OperacionLista -> op.aplicar(valores)
        is OperacionProfesorado -> op.aplicar(valores)
        is OperacionBandeja -> op.aplicar(valores)
    }
}

// Operaciones del planificador sobre `dayPlanner` = { days: { "AAAA-MM-DD": [tarea] }, backlog: [tarea] }.
object Planificador {
    sealed class Sitio {
        data class Dia(val dia: String, val n: Int) : Sitio()
        data class Pendiente(val n: Int) : Sitio()
    }

    fun planificador(v: JsonElement?): JsonObject = v.objeto ?: JsonObject(mapOf("days" to JsonObject(emptyMap()), "backlog" to JsonArray(emptyList())))

    fun buscar(id: String, p: JsonObject): Sitio? {
        for ((dia, lista) in p["days"].objeto ?: emptyMap()) {
            val n = lista.lista?.indexOfFirst { it["id"].comoId == id } ?: -1
            if (n >= 0) return Sitio.Dia(dia, n)
        }
        val n = p["backlog"].lista?.indexOfFirst { it["id"].comoId == id } ?: -1
        return if (n >= 0) Sitio.Pendiente(n) else null
    }

    fun tareaEn(s: Sitio, p: JsonObject): JsonObject? = when (s) {
        is Sitio.Dia -> p["days"][s.dia].lista?.getOrNull(s.n).objeto
        is Sitio.Pendiente -> p["backlog"].lista?.getOrNull(s.n).objeto
    }

    private fun conLista(p: JsonObject, s: Sitio, f: (MutableList<JsonElement>) -> Unit): JsonObject = when (s) {
        is Sitio.Dia -> {
            val dias = (p["days"].objeto ?: JsonObject(emptyMap())).toMutableMap()
            val lista = (dias[s.dia].lista ?: JsonArray(emptyList())).toMutableList()
            f(lista)
            dias[s.dia] = JsonArray(lista)
            p.con("days" to JsonObject(dias))
        }
        is Sitio.Pendiente -> {
            val lista = (p["backlog"].lista ?: JsonArray(emptyList())).toMutableList()
            f(lista)
            p.con("backlog" to JsonArray(lista))
        }
    }

    fun poner(t: JsonObject, dia: String, p: JsonObject): Pair<JsonObject, Sitio> {
        var n = 0
        val nuevo = conLista(p, Sitio.Dia(dia, 0)) { it.add(t); n = it.size - 1 }
        return nuevo to Sitio.Dia(dia, n)
    }

    fun alPrincipioDePendientes(t: JsonObject, p: JsonObject): JsonObject = conLista(p, Sitio.Pendiente(0)) { it.add(0, t) }

    fun quitar(s: Sitio, p: JsonObject): Pair<JsonObject, JsonObject?> {
        var t: JsonObject? = null
        val nuevo = conLista(p, s) { l ->
            val n = when (s) { is Sitio.Dia -> s.n; is Sitio.Pendiente -> s.n }
            if (n in l.indices) t = l.removeAt(n).objeto ?: JsonObject(emptyMap())
        }
        return if (t == null) p to null else nuevo to t
    }

    fun cambiar(s: Sitio, p: JsonObject, f: (JsonObject) -> JsonObject): JsonObject = conLista(p, s) { l ->
        val n = when (s) { is Sitio.Dia -> s.n; is Sitio.Pendiente -> s.n }
        if (n in l.indices) l[n] = f(l[n].objeto ?: JsonObject(emptyMap()))
    }

    // togglePlannerItemDone (js/planificador.js). Como en iOS: si sigue en un día pasado, primero se trae a hoy (como
    // arrastrarPlanner al abrir la web); deja la marca «Completado: …» en el calendario y el «hecho» del trabajo de Estudios.
    // También la tarea del proyecto y la de las listas de Panorama de las que venga.
    fun marcar(op: Operacion.MarcarTarea, valores: Map<String, JsonElement?>): Map<String, JsonElement> {
        val r = linkedMapOf<String, JsonElement>()
        val instante = Instant.ofEpochMilli(op.momentoMs)
        val hoyLogico = Fechas.diaLogico(instante).toString()
        val hoyCivil = Fechas.dia(instante).toString()
        val antes = planificador(valores["dayPlanner"])
        val sitioAntes = buscar(op.id, antes) ?: return r
        val previo: Pair<String?, Boolean>? = (sitioAntes as? Sitio.Dia)?.let { s ->
            tareaEn(s, antes)?.let { t ->
                when {
                    t["fechaPrevista"].texto != null -> t["fechaPrevista"].texto to true
                    t["arrastrado"].booleano == true -> null to true
                    else -> s.dia to (s.dia < hoyLogico)
                }
            }
        }

        var p = antes
        var sitio: Sitio = sitioAntes
        if (sitio is Sitio.Dia && sitio.dia < hoyLogico) {
            val (sinElla, quitada) = quitar(sitio, p)
            if (quitada != null) {
                // Lo que estaba apartado ese día (semana de mínimos) no llega como atrasado.
                val enMinimos = Pausas.cubre(quitada, sitio.dia)
                var t = if (enMinimos) quitada else quitada.con("arrastrado" to js(true))
                if (!enMinimos && t["fechaPrevista"] == null && quitada["arrastrado"].booleano != true) t = t.con("fechaPrevista" to js(sitio.dia))
                val (conElla, nuevo) = poner(t, hoyLogico, sinElla)
                p = conElla
                sitio = nuevo
            }
        }
        p = cambiar(sitio, p) { t ->
            val c = t.con("done" to js(op.hecha))
            if (op.hecha) c.con("hechaEn" to JsonPrimitive(op.momentoMs)) else c.sin("hechaEn")
        }
        r["dayPlanner"] = p
        val t = tareaEn(sitio, p) ?: return r

        val marca = "planner_done_${op.id}"
        val entradas = (valores["entries"].lista ?: JsonArray(emptyList())).filter { it["id"].comoId != marca }.toMutableList()
        if (op.hecha) {
            entradas.add(JsonObject(linkedMapOf(
                "id" to js(marca), "type" to js("event"), "eventType" to js("otro"),
                "title" to js("Completado: " + (t["title"].texto ?: "")), "date" to js(hoyCivil),
                "time" to js(t["time"].texto ?: ""), "place" to js(""), "notes" to js(t["notes"].texto ?: ""),
                "category" to js("Planificador"), "calendarLog" to js(true),
                "taskId" to js(op.id), "plannedDate" to (previo?.first?.let { js(it) } ?: JsonNull),
                "completedDate" to js(hoyLogico), "automaticCarry" to js(previo?.second ?: false),
                "source" to js("android"), "completionSchema" to JsonPrimitive(1),
            )))
        }
        r["entries"] = JsonArray(entradas)

        val pid = t["proyectoId"].comoId
        val ptid = t["proyectoTareaId"].comoId
        if (pid != null && ptid != null) {
            Proyectos.cambiarTarea(entradas, pid, ptid) { it.con("estado" to js(if (op.hecha) "hecha" else "curso")) }?.let { r["entries"] = JsonArray(it) }
        }
        val lid = t["listaId"].comoId
        val ltid = t["listaTareaId"].comoId
        if (lid != null && ltid != null) {
            Listas.marcarDesdePlan(valores["listasPanorama"], lid, ltid, op.hecha, Fechas.isoUtc(op.momentoMs))?.let { r["listasPanorama"] = it }
        }

        val aid = t["linkedAssignmentId"].comoId
        val estudios = valores["studies"].objeto
        if (aid != null && estudios != null) {
            val asignaturas = estudios["subjects"].lista?.toMutableList()
            if (asignaturas != null) {
                for (i in asignaturas.indices) {
                    val s = asignaturas[i].objeto ?: continue
                    val trabajos = s["assignments"].lista?.toMutableList() ?: continue
                    val j = trabajos.indexOfFirst { it["id"].comoId == aid }
                    if (j < 0) continue
                    trabajos[j] = (trabajos[j].objeto ?: continue).con("done" to js(op.hecha))
                    asignaturas[i] = s.con("assignments" to JsonArray(trabajos))
                    r["studies"] = estudios.con("subjects" to JsonArray(asignaturas))
                    break
                }
            }
        }
        return r
    }
}
