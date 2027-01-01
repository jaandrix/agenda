package es.appbitacora.app.datos

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

// Lo que cambia fuera del planificador al marcar una tarea que viene de otro sitio.

object Proyectos {
    // proyectoDatos (js/proyecto.js): `tareas` sale de `tasks` si no hay, y lo que el conector añadió a `tasks` entra. Los ids
    // son deterministas para que reaplicar dé lo mismo.
    internal fun normalizado(p: JsonObject): JsonObject {
        val tasks = p["tasks"].lista.orEmpty()
        fun estado(x: JsonElement) = js(if (x["done"].booleano == true) "hecha" else "pendiente")
        val guardadas = p["tareas"].lista
        val tareas = guardadas?.toMutableList() ?: tasks.mapIndexed { i, x ->
            objeto("id" to js("pt_c$i"), "texto" to js(x["text"].texto ?: ""), "estado" to estado(x)) as JsonElement
        }.toMutableList()
        if (guardadas != null) {
            tasks.forEachIndexed { i, x ->
                val texto = x["text"].texto ?: ""
                val j = tareas.indexOfFirst { it["texto"].texto == texto }
                if (j >= 0) {
                    val o = tareas[j].objeto
                    if (x["done"].booleano == true && o != null && o["estado"].texto != "hecha") tareas[j] = o.con("estado" to js("hecha"))
                } else if (texto.isNotEmpty()) {
                    tareas.add(objeto("id" to js("pt_c$i"), "texto" to js(texto), "estado" to estado(x)))
                }
            }
        }
        return p.con("tareas" to JsonArray(tareas))
    }

    /// Cambia el proyecto y rehace `tasks`, que usan la ficha, el conector y las estadísticas. Null si ya no está.
    fun cambiar(entradas: List<JsonElement>, id: String, f: (JsonObject) -> JsonObject): List<JsonElement>? {
        val n = entradas.indexOfFirst { it["id"].comoId == id && it["type"].texto == "project" }
        if (n < 0) return null
        val p = f(normalizado(entradas[n].objeto ?: return null))
        return entradas.toMutableList().also { it[n] = p.con("tasks" to tasks(p["tareas"].lista.orEmpty())) }
    }

    private fun tasks(tareas: List<JsonElement>) = JsonArray(tareas.map { objeto("text" to js(it["texto"].texto ?: ""), "done" to js(it["estado"].texto == "hecha")) })

    /// Cambia una tarea de un proyecto y rehace `tasks`. Null si el proyecto o la tarea ya no están.
    fun cambiarTarea(entradas: List<JsonElement>, proyectoId: String, tareaId: String, f: (JsonObject) -> JsonObject): List<JsonElement>? {
        val n = entradas.indexOfFirst { it["id"].comoId == proyectoId && it["type"].texto == "project" }
        if (n < 0) return null
        val p = normalizado(entradas[n].objeto ?: return null)
        val tareas = p["tareas"].lista.orEmpty().toMutableList()
        val m = tareas.indexOfFirst { it["id"].comoId == tareaId }
        if (m < 0) return null
        tareas[m] = f(tareas[m].objeto ?: return null)
        return entradas.toMutableList().also { it[n] = p.con("tareas" to JsonArray(tareas), "tasks" to tasks(tareas)) }
    }
}

object Listas {
    // ListasOp.desdePlan (listaTareaDesdePlanner en js/listas.js): marca la tarea de la lista, sola, sin sus subtareas.
    fun marcarDesdePlan(valor: JsonElement?, listaId: String, tareaId: String, hecha: Boolean, cuando: String): JsonElement? {
        val listas = valor.lista?.toMutableList() ?: return null
        val n = listas.indexOfFirst { it["id"].comoId == listaId }
        if (n < 0) return null
        val caja = listas[n].objeto ?: return null
        val tareas = marcar(caja["tareas"].lista.orEmpty(), tareaId, hecha, cuando) ?: return null
        listas[n] = caja.con("tareas" to JsonArray(tareas))
        return JsonArray(listas)
    }

    private fun marcar(arbol: List<JsonElement>, id: String, hecha: Boolean, cuando: String): List<JsonElement>? {
        for ((i, x) in arbol.withIndex()) {
            val o = x.objeto ?: continue
            if (o["id"].comoId == id) {
                if ((o["hecha"].booleano == true) == hecha) return null
                val nuevo = if (hecha) o.con("hecha" to js(true), "hechaEn" to js(cuando)) else o.con("hecha" to js(false)).sin("hechaEn")
                return arbol.toMutableList().also { it[i] = nuevo }
            }
            val hijos = marcar(o["hijos"].lista.orEmpty(), id, hecha, cuando) ?: continue
            return arbol.toMutableList().also { it[i] = o.con("hijos" to JsonArray(hijos)) }
        }
        return null
    }
}
