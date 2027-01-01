package es.appbitacora.app.datos

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import java.math.BigDecimal

// ProyectosView.swift y js/proyecto.js: entradas `type: project` con sus tareas, fases, diario y colina.

data class TareaProyecto(val id: String, val texto: String, val estado: String, val fecha: String = "", val faseId: String? = null, val notas: String = "", val enHoy: Boolean = false) {
    val hecha get() = estado == "hecha"
}
data class FaseProyecto(val id: String, val nombre: String, val fecha: String, val hecha: Boolean)
data class ApunteProyecto(val id: String, val fecha: String, val texto: String)

data class Proyecto(
    val id: String, val titulo: String, val estado: String, val descripcion: String, val fin: String, val colina: Double?, val siguienteId: String?,
    val tareas: List<TareaProyecto>, val fases: List<FaseProyecto>, val diario: List<ApunteProyecto>,
) {
    val hecho get() = estado == "Completado"
    val hechas get() = tareas.count { it.hecha }
    val siguiente get() = tareas.firstOrNull { it.id == siguienteId }

    /// Las de una fase; con null, las sueltas y las de una fase que ya no está.
    fun de(fase: String?) = tareas.filter { t -> if (fase != null) t.faseId == fase else fases.none { it.id == t.faseId } }
}

object LecturaProyectos {
    /// PROYECTO_COLINA.
    val colina = listOf("0.08" to "pensando.", "0.28" to "probando.", "0.5" to "decidido.", "0.72" to "haciendo.", "0.93" to "rematando.")
    val estados = listOf("pendiente" to "pendiente.", "curso" to "en marcha.", "hecha" to "hecha.")

    fun paso(v: Double?): Pair<String, String>? = v?.let { x -> colina.minBy { kotlin.math.abs(it.first.toDouble() - x) } }

    // projectStatusBucket: los estados antiguos caen en uno de los tres.
    fun estado(v: String?) = when (v) { "Completado" -> "Completado"; "En progreso", "En desarrollo" -> "En progreso"; else -> "Pendiente" }

    fun proyectos(doc: DocumentoBitacora, hoy: String): List<Proyecto> {
        // La pareja proyecto y tarea: las heredadas de `tasks` se llaman pt_c0, pt_c1... en todos los proyectos.
        val enHoy = doc.valor("dayPlanner")["days"][hoy].lista.orEmpty().mapNotNull { t -> t["proyectoId"].comoId?.let { it to t["proyectoTareaId"].comoId } }.toSet()
        return doc.valor("entries").lista.orEmpty().filter { it["type"].texto == "project" }.mapNotNull { x ->
            val id = x["id"].comoId ?: return@mapNotNull null
            val p = Proyectos.normalizado(x.objeto ?: return@mapNotNull null)
            val tareas = p["tareas"].lista.orEmpty().mapNotNull { t ->
                val tid = t["id"].comoId ?: return@mapNotNull null
                TareaProyecto(tid, t["texto"].texto ?: "", t["estado"].texto ?: "pendiente", t["fecha"].texto ?: "", t["faseId"].comoId, t["notas"].texto ?: "", id to tid in enHoy)
            }.distinctBy { it.id }
            val vivas = tareas.filter { !it.hecha }
            val siguiente = vivas.firstOrNull { it.id == p["siguienteId"].comoId } ?: vivas.firstOrNull { it.estado == "curso" } ?: vivas.firstOrNull()
            Proyecto(id, p["title"].textoLleno ?: "proyecto", estado(p["status"].texto), p["description"].texto ?: "", p["endDate"].texto ?: "", p["colina"].decimal?.toDouble(), siguiente?.id, tareas,
                p["fases"].lista.orEmpty().mapNotNull { f -> f["id"].comoId?.let { FaseProyecto(it, f["nombre"].texto ?: "", f["fecha"].texto ?: "", f["hecha"].booleano == true) } }.distinctBy { it.id },
                p["diario"].lista.orEmpty().mapNotNull { d -> d["id"].comoId?.let { ApunteProyecto(it, d["fecha"].texto ?: "", d["texto"].texto ?: "") } }.distinctBy { it.id })
        }.distinctBy { it.id }.sortedWith(compareBy({ it.hecho }, { it.titulo.lowercase() }))
    }
}

@Serializable
sealed class OperacionProyecto : Operacion() {
    override val claves get() = listOf("entries")
    abstract fun aplicar(valores: Valores): Cambios

    @Serializable
    @SerialName("crearProyecto")
    data class Crear(val id: String, val titulo: String, val fecha: String) : OperacionProyecto() {
        override fun aplicar(valores: Valores): Cambios {
            val lista = valores["entries"].lista.orEmpty()
            if (titulo.isBlank() || lista.any { it["id"].comoId == id }) return emptyMap()
            val vacia = JsonArray(emptyList())
            var p = objeto("id" to js(id), "type" to js("project"), "title" to js(titulo.trim().take(200)), "tags" to vacia, "date" to js(fecha), "notes" to js(""),
                "status" to js("Pendiente"), "tareas" to vacia, "fases" to vacia, "diario" to vacia, "tasks" to vacia)
            // getCategoryIdForType: la categoría que ya usan los demás proyectos.
            lista.firstOrNull { it["type"].texto == "project" && it["categoryId"] != null }?.let { p = p.con("categoryId" to it["categoryId"]!!) }
            return mapOf("entries" to JsonArray(lista + p))
        }
    }

    @Serializable
    @SerialName("editarProyecto")
    data class Editar(val id: String, val titulo: String? = null, val descripcion: String? = null, val estado: String? = null, val fin: String? = null) : OperacionProyecto() {
        override fun aplicar(valores: Valores) = cambiar(valores, id) { p ->
            var r = p
            if (!titulo.isNullOrBlank()) r = r.con("title" to js(titulo.trim()))
            if (descripcion != null) r = r.con("description" to js(descripcion.trim()))
            if (estado != null) r = r.con("status" to js(estado))
            // Como la web: la fecha de la entrada es la de inicio o, sin ella, la de fin.
            if (fin != null) { r = r.con("endDate" to js(fin)); if (r["startDate"].textoLleno == null) r = r.con("date" to js(fin)) }
            r
        }
    }

    @Serializable
    @SerialName("anadirTareaProyecto")
    data class AnadirTarea(val id: String, val tareaId: String, val texto: String, val faseId: String? = null) : OperacionProyecto() {
        override fun aplicar(valores: Valores) = cambiar(valores, id) { p ->
            p.anadir("tareas", tareaId, objeto("id" to js(tareaId), "texto" to js(texto.trim().take(300)), "estado" to js("pendiente"), "faseId" to (faseId?.let { js(it) } ?: JsonNull)))
        }
    }

    /// guardarProyectoTarea y proyectoCambiarEstado, solo con lo que cambia. Hecha o por hacer, su tarea del plan va igual.
    @Serializable
    @SerialName("tareaProyecto")
    data class Tarea(val id: String, val tareaId: String, val momentoMs: Long, val texto: String? = null, val estado: String? = null, val fecha: String? = null, val faseId: String? = null, val notas: String? = null) : OperacionProyecto() {
        override val claves get() = listOf("entries", "dayPlanner")
        override fun aplicar(valores: Valores): Cambios {
            if (estado != null && LecturaProyectos.estados.none { it.first == estado }) return emptyMap()
            var esta = false
            val r = cambiar(valores, id) { p ->
                val q = p.en("tareas", tareaId) { t ->
                    esta = true
                    var n = t
                    if (!texto.isNullOrBlank()) n = n.con("texto" to js(texto.trim()))
                    if (estado != null) n = n.con("estado" to js(estado))
                    if (fecha != null) n = n.con("fecha" to js(fecha))
                    // Vacía, sin fase.
                    if (faseId != null) n = n.con("faseId" to (if (faseId.isEmpty()) JsonNull else js(faseId)))
                    if (notas != null) n = n.con("notas" to js(notas.trim()))
                    n
                }
                if (esta && estado == "hecha" && p["siguienteId"].comoId == tareaId) q.sin("siguienteId") else q
            }
            if (!esta || estado == null) return if (esta) r else emptyMap()
            val plan = valores["dayPlanner"].objeto ?: return r
            val hecha = estado == "hecha"
            val dias = plan["days"].objeto ?: return r
            val nuevos = dias.mapValues { (_, l) ->
                val lista = l.lista ?: return@mapValues l
                JsonArray(lista.map { x ->
                    val t = x.objeto
                    if (t == null || t["proyectoId"].comoId != id || t["proyectoTareaId"].comoId != tareaId || (t["done"].booleano == true) == hecha) x
                    else if (hecha) t.con("done" to js(true), "hechaEn" to js(momentoMs)) else t.con("done" to js(false)).sin("hechaEn")
                })
            }
            return r + ("dayPlanner" to plan.con("days" to JsonObject(nuevos)))
        }
    }

    @Serializable
    @SerialName("borrarTareaProyecto")
    data class BorrarTarea(val id: String, val tareaId: String) : OperacionProyecto() {
        override fun aplicar(valores: Valores) = cambiar(valores, id) { p ->
            val r = p.quitar("tareas", tareaId)
            if (r["siguienteId"].comoId == tareaId) r.sin("siguienteId") else r
        }
    }

    /// Sin tarea, vuelve a decidirse solo.
    @Serializable
    @SerialName("siguienteProyecto")
    data class Siguiente(val id: String, val tareaId: String?) : OperacionProyecto() {
        override fun aplicar(valores: Valores) = cambiar(valores, id) { it.con("siguienteId" to (tareaId?.let { t -> js(t) } ?: JsonNull)) }
    }

    @Serializable
    @SerialName("colinaProyecto")
    data class Colina(val id: String, val valor: String) : OperacionProyecto() {
        override fun aplicar(valores: Valores): Cambios {
            val v = valor.toBigDecimalOrNull() ?: return emptyMap()
            return cambiar(valores, id) { p ->
                val r = p.con("colina" to js(v))
                if (v > BigDecimal.ZERO && LecturaProyectos.estado(p["status"].texto) == "Pendiente") r.con("status" to js("En progreso")) else r
            }
        }
    }

    @Serializable
    @SerialName("anadirFaseProyecto")
    data class AnadirFase(val id: String, val faseId: String, val nombre: String, val fecha: String = "") : OperacionProyecto() {
        override fun aplicar(valores: Valores) = cambiar(valores, id) { p ->
            p.anadir("fases", faseId, objeto("id" to js(faseId), "nombre" to js(nombre.trim().take(200)), "fecha" to js(fecha), "hecha" to js(false)))
        }
    }

    @Serializable
    @SerialName("faseProyecto")
    data class Fase(val id: String, val faseId: String, val nombre: String? = null, val fecha: String? = null, val hecha: Boolean? = null) : OperacionProyecto() {
        override fun aplicar(valores: Valores) = cambiar(valores, id) { p ->
            p.en("fases", faseId) { f ->
                var r = f
                if (!nombre.isNullOrBlank()) r = r.con("nombre" to js(nombre.trim()))
                if (fecha != null) r = r.con("fecha" to js(fecha))
                if (hecha != null) r = r.con("hecha" to js(hecha))
                r
            }
        }
    }

    /// proyectoQuitarFase: sus tareas se quedan, sin fase.
    @Serializable
    @SerialName("quitarFaseProyecto")
    data class QuitarFase(val id: String, val faseId: String) : OperacionProyecto() {
        override fun aplicar(valores: Valores) = cambiar(valores, id) { p ->
            p.quitar("fases", faseId).con("tareas" to JsonArray(p["tareas"].lista.orEmpty().map { if (it["faseId"].comoId == faseId) it.objeto!!.con("faseId" to JsonNull) else it }))
        }
    }

    @Serializable
    @SerialName("apuntarProyecto")
    data class Apuntar(val id: String, val apunteId: String, val fecha: String, val texto: String) : OperacionProyecto() {
        override fun aplicar(valores: Valores) = cambiar(valores, id) { p ->
            p.anadir("diario", apunteId, objeto("id" to js(apunteId), "fecha" to js(fecha), "texto" to js(texto.trim().take(2000))), primero = true)
        }
    }

    @Serializable
    @SerialName("quitarApunteProyecto")
    data class QuitarApunte(val id: String, val apunteId: String) : OperacionProyecto() {
        override fun aplicar(valores: Valores) = cambiar(valores, id) { it.quitar("diario", apunteId) }
    }

    /// proyectoAHoy: una sola tarea del plan ese día por tarea del proyecto; si estaba pendiente, queda en marcha.
    @Serializable
    @SerialName("proyectoAHoy")
    data class AHoy(val id: String, val tareaId: String, val idTarea: String, val dia: String) : OperacionProyecto() {
        override val claves get() = listOf("entries", "dayPlanner")
        override fun aplicar(valores: Valores): Cambios {
            val p = valores["entries"].lista.orEmpty().firstOrNull { it["id"].comoId == id && it["type"].texto == "project" }.objeto?.let(Proyectos::normalizado) ?: return emptyMap()
            val t = p["tareas"].lista.orEmpty().firstOrNull { it["id"].comoId == tareaId } ?: return emptyMap()
            val plan = Planificador.planificador(valores["dayPlanner"])
            // Si ya se creó, aunque se haya movido o ese día ya la tenga, no se repite.
            if (Planificador.buscar(idTarea, plan) != null || plan["days"][dia].lista.orEmpty().any { it["proyectoId"].comoId == id && it["proyectoTareaId"].comoId == tareaId }) return emptyMap()
            val tarea = objeto("id" to js(idTarea), "time" to js(""), "title" to js("${p["title"].texto ?: ""}: ${t["texto"].texto ?: ""}"), "notes" to js(""), "done" to js(false),
                "proyectoId" to js(id), "proyectoTareaId" to js(tareaId))
            val r = mapOf("dayPlanner" to Planificador.poner(tarea, dia, plan).first)
            return if (t["estado"].texto == "pendiente") r + cambiar(valores, id) { x -> x.en("tareas", tareaId) { it.con("estado" to js("curso")) } } else r
        }
    }

    companion object {
        private fun cambiar(valores: Valores, id: String, f: (JsonObject) -> JsonObject): Cambios =
            Proyectos.cambiar(valores["entries"].lista.orEmpty(), id, f)?.let { mapOf("entries" to JsonArray(it)) } ?: emptyMap()

        private fun JsonObject.anadir(clave: String, id: String, x: JsonElement, primero: Boolean = false): JsonObject {
            val l = this[clave].lista.orEmpty()
            return if (l.any { it["id"].comoId == id }) this else con(clave to JsonArray(if (primero) listOf(x) + l else l + x))
        }

        private fun JsonObject.quitar(clave: String, id: String) = con(clave to JsonArray(this[clave].lista.orEmpty().filter { it["id"].comoId != id }))

        private fun JsonObject.en(clave: String, id: String, f: (JsonObject) -> JsonObject) =
            con(clave to JsonArray(this[clave].lista.orEmpty().map { x -> x.objeto?.takeIf { it["id"].comoId == id }?.let(f) ?: x }))
    }
}
