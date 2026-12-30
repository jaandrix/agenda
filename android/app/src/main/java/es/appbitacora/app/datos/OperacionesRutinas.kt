package es.appbitacora.app.datos

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject

// Rutinas (`habits`): RutinasRecurrentesOp.swift y marcarRutina de Operaciones.swift. Valores absolutos: repetirlas da lo
// mismo. `dia` es el de las rutinas, que cambia a las 4:00. Los pasos y la frecuencia se cambian en la web y aquí se conservan.
@Serializable
sealed class OperacionRutina : Operacion() {
    abstract fun aplicar(valores: Valores): Cambios
    override val claves: List<String> get() = listOf("habits")

    /// toggleHabitToday: con pasos, todos hechos o ninguno.
    @Serializable
    @SerialName("marcarRutina")
    data class Marcar(val id: String, val dia: String, val hecha: Boolean) : OperacionRutina() {
        override fun aplicar(valores: Valores): Cambios = cambiar(valores, id) { h ->
            val r = h.con("completadas" to conDia(h, "completadas", dia, if (hecha) js(true) else null))
            val pasos = h["pasos"].lista.orEmpty()
            if (pasos.isEmpty()) r
            else r.con("pasosHechos" to conDia(h, "pasosHechos", dia, if (hecha) JsonArray(pasos.indices.map { js(it) }) else null))
        }
    }

    /// rutinaPonerCuenta: al llegar al objetivo cuenta como hecha, que es lo que leen la racha y la semana.
    @Serializable
    @SerialName("rutinaContar")
    data class Contar(val id: String, val dia: String, val valor: Int) : OperacionRutina() {
        override fun aplicar(valores: Valores): Cambios = cambiar(valores, id) { h ->
            val objetivo = LecturaRutinas.objetivo(h)
            if (objetivo == 0 || Fechas.desdeIso(dia) == null) return@cambiar h
            val n = valor.coerceAtLeast(0)
            h.con("cuentas" to conDia(h, "cuentas", dia, if (n > 0) js(n) else null),
                "completadas" to conDia(h, "completadas", dia, if (n >= objetivo) js(true) else null))
        }
    }

    /// guardarRutina: crea o cambia. `objetivo` por debajo de 2 es «hecha o no».
    @Serializable
    @SerialName("rutinaGuardar")
    data class Guardar(val id: String, val texto: String, val momento: String, val objetivo: Int = 0, val unidad: String = "") : OperacionRutina() {
        override fun aplicar(valores: Valores): Cambios {
            if (texto.isBlank()) return emptyMap()
            val lista = valores["habits"].lista.orEmpty().toMutableList()
            val n = lista.indexOfFirst { it["id"].comoId == id }
            var h = (if (n >= 0) lista[n].objeto else null)
                ?: objeto("id" to js(id), "activo" to js(true), "completadas" to JsonObject(emptyMap()), "frecuencia" to objeto("tipo" to js("diaria")))
            h = h.con("texto" to js(texto.trim()), "momento" to js(momento))
            val u = unidad.trim().take(MAX_UNIDAD)
            h = if (objetivo >= 2) h.con("objetivoDia" to js(minOf(objetivo, MAX_OBJETIVO))) else h.sin("objetivoDia")
            h = if (objetivo >= 2 && u.isNotEmpty()) h.con("unidad" to js(u)) else h.sin("unidad")
            if (n >= 0) lista[n] = h else lista.add(h)
            return mapOf("habits" to JsonArray(lista))
        }
    }

    companion object {
        const val MAX_OBJETIVO = 9999
        const val MAX_UNIDAD = 30

        private fun cambiar(valores: Valores, id: String, f: (JsonObject) -> JsonObject): Cambios {
            val lista = valores["habits"].lista?.toMutableList() ?: return emptyMap()
            val n = lista.indexOfFirst { it["id"].comoId == id }
            lista[n.takeIf { it >= 0 } ?: return emptyMap()] = f(lista[n].objeto ?: return emptyMap())
            return mapOf("habits" to JsonArray(lista))
        }

        private fun conDia(h: JsonObject, clave: String, dia: String, valor: kotlinx.serialization.json.JsonElement?): JsonObject {
            val o = h[clave].objeto ?: JsonObject(emptyMap())
            return if (valor == null) o.sin(dia) else o.con(dia to valor)
        }
    }
}
