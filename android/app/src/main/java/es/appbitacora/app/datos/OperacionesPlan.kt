package es.appbitacora.app.datos

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

typealias Valores = Map<String, JsonElement?>
typealias Cambios = Map<String, JsonElement>

// Bloque A (planificador): Operaciones.swift, OperacionesExtra.swift (subtareas), LimiteTareaOp.swift y
// RutinasRecurrentesOp.swift. Llevan valores absolutos: reaplicarlas da lo mismo, y lo que ya no está no se resucita.
@Serializable
sealed class OperacionPlan : Operacion() {
    abstract fun aplicar(valores: Valores): Cambios
    override val claves: List<String> get() = listOf("dayPlanner")

    /// `dia` null: a «pendientes sin día.».
    @Serializable
    @SerialName("crearTarea")
    data class CrearTarea(val id: String, val dia: String?, val titulo: String, val hora: String? = null) : OperacionPlan() {
        override fun aplicar(valores: Valores): Cambios {
            val p = Planificador.planificador(valores["dayPlanner"])
            if (Planificador.buscar(id, p) != null) return emptyMap()
            val nuevo = if (dia != null) {
                Planificador.poner(objeto("id" to js(id), "time" to js(hora ?: ""), "title" to js(titulo), "notes" to js(""), "done" to js(false)), dia, p).first
            } else {
                Planificador.alPrincipioDePendientes(objeto("id" to js(id), "title" to js(titulo), "notes" to js(""), "done" to js(false)), p)
            }
            return mapOf("dayPlanner" to nuevo)
        }
    }

    /// Solo los campos que cambian: `title`, `notes`, `time` y `prioridad` (vacía la quita).
    @Serializable
    @SerialName("parcharTarea")
    data class ParcharTarea(val id: String, val campos: Map<String, String>) : OperacionPlan() {
        override fun aplicar(valores: Valores): Cambios = cambiarTarea(valores, id) { t, sitio ->
            var r = t
            for ((k, v) in campos) when (k) {
                "title", "notes" -> r = r.con(k to js(v))
                "time" -> if (sitio is Planificador.Sitio.Dia) r = r.con(k to js(v))
                // Sin prioridad la web no guarda la clave.
                "prioridad" -> r = if (v in PRIORIDADES) r.con(k to js(v)) else r.sin(k)
            }
            r
        }
    }

    @Serializable
    @SerialName("moverTarea")
    data class MoverTarea(val id: String, val dia: String?) : OperacionPlan() {
        override fun aplicar(valores: Valores): Cambios {
            val p = Planificador.planificador(valores["dayPlanner"])
            val sitio = Planificador.buscar(id, p) ?: return emptyMap()
            if (sitio is Planificador.Sitio.Dia && sitio.dia == dia) return emptyMap()
            if (sitio is Planificador.Sitio.Pendiente && dia == null) return emptyMap()
            val (sin, quitada) = Planificador.quitar(sitio, p)
            val t = (quitada ?: return emptyMap()).sin("arrastrado").sin("fechaPrevista")
            val nuevo = if (dia != null) Planificador.poner(if (t["time"] == null) t.con("time" to js("")) else t, dia, sin).first
            else Planificador.alPrincipioDePendientes(t.sin("time"), sin)
            return mapOf("dayPlanner" to nuevo)
        }
    }

    @Serializable
    @SerialName("borrarTarea")
    data class BorrarTarea(val id: String) : OperacionPlan() {
        override fun aplicar(valores: Valores): Cambios {
            val p = Planificador.planificador(valores["dayPlanner"])
            val sitio = Planificador.buscar(id, p) ?: return emptyMap()
            return mapOf("dayPlanner" to Planificador.quitar(sitio, p).first)
        }
    }

    /// Fecha límite (`fechaLimite`, `horaLimite`), aparte del día en que se hace. `fecha` null la quita.
    @Serializable
    @SerialName("limiteTarea")
    data class LimiteTarea(val id: String, val fecha: String?, val hora: String? = null) : OperacionPlan() {
        override fun aplicar(valores: Valores): Cambios = cambiarTarea(valores, id) { t, _ -> Limite.poner(t, fecha, hora) }
    }

    /// «Recordarme»: `tipo` «hora» (a la de la tarea) o «fecha» con `cuando` (AAAA-MM-DDTHH:MM, de Madrid). Null lo quita.
    @Serializable
    @SerialName("recordatorio")
    data class Recordatorio(val id: String, val tipo: String?, val cuando: String? = null) : OperacionPlan() {
        override fun aplicar(valores: Valores): Cambios = cambiarTarea(valores, id) { t, _ ->
            when (tipo) {
                "hora" -> t.con("recordatorio" to objeto("tipo" to js("hora")))
                "fecha" -> if (cuando == null) t else t.con("recordatorio" to objeto("tipo" to js("fecha"), "cuando" to js(cuando)))
                else -> t.sin("recordatorio")
            }
        }
    }

    @Serializable
    @SerialName("subtarea")
    data class CrearSubtarea(val id: String, val subId: String, val texto: String) : OperacionPlan() {
        override fun aplicar(valores: Valores): Cambios = cambiarTarea(valores, id) { t, _ ->
            val subs = t["subtasks"].lista.orEmpty()
            if (texto.isBlank() || subs.any { it["id"].comoId == subId }) t
            else t.con("subtasks" to JsonArray(subs + objeto("id" to js(subId), "text" to js(texto.trim()), "done" to js(false))))
        }
    }

    @Serializable
    @SerialName("marcarSubtarea")
    data class MarcarSubtarea(val id: String, val subId: String, val hecha: Boolean) : OperacionPlan() {
        override fun aplicar(valores: Valores): Cambios = cambiarTarea(valores, id) { t, _ ->
            val subs = t["subtasks"].lista ?: return@cambiarTarea t
            t.con("subtasks" to JsonArray(subs.map { s -> if (s["id"].comoId == subId) s.objeto?.con("done" to js(hecha)) ?: s else s }))
        }
    }

    @Serializable
    @SerialName("quitarSubtarea")
    data class QuitarSubtarea(val id: String, val subId: String) : OperacionPlan() {
        override fun aplicar(valores: Valores): Cambios = cambiarTarea(valores, id) { t, _ ->
            val subs = t["subtasks"].lista ?: return@cambiarTarea t
            t.con("subtasks" to JsonArray(subs.filter { it["id"].comoId != subId }))
        }
    }

    /// toggleRecurringTaskToday: `dia` es el del plan (de 4:00 a 4:00). Deja la marca «Completado: …» en el calendario.
    @Serializable
    @SerialName("marcarRecurrente")
    data class MarcarRecurrente(val id: String, val dia: String, val hecha: Boolean, val momentoMs: Long) : OperacionPlan() {
        override val claves get() = listOf("recurringTasks", "entries")
        override fun aplicar(valores: Valores): Cambios {
            val lista = valores["recurringTasks"].lista?.toMutableList() ?: return emptyMap()
            val n = lista.indexOfFirst { it["id"].comoId == id }
            if (n < 0) return emptyMap()
            var t = lista[n].objeto ?: return emptyMap()
            t = t.con("completadas" to (t["completadas"].objeto ?: JsonObject(emptyMap())).con(dia to js(hecha)))
            t = if (hecha) t.con("hechaEn" to objeto("dia" to js(dia), "cuando" to js(momentoMs))) else t.sin("hechaEn")
            lista[n] = t
            val marca = "recurring_done_${id}_$dia"
            val entradas = valores["entries"].lista.orEmpty().filter { it["id"].comoId != marca }.toMutableList()
            if (hecha) entradas.add(objeto(
                "id" to js(marca), "type" to js("event"), "eventType" to js("otro"), "title" to js("Completado: " + (t["texto"].texto ?: "")),
                "date" to js(dia), "time" to js(""), "place" to js(""), "notes" to js("Tarea recurrente"),
                "category" to js("Tareas recurrentes"), "calendarLog" to js(true),
            ))
            return mapOf("recurringTasks" to JsonArray(lista), "entries" to JsonArray(entradas))
        }
    }

    /// saveRecurringTask: crea o cambia; conserva los campos de otra frecuencia y los que no conoce.
    @Serializable
    @SerialName("guardarRecurrente")
    data class GuardarRecurrente(val id: String, val texto: String, val ajustes: AjustesRecurrente, val hoy: String) : OperacionPlan() {
        override val claves get() = listOf("recurringTasks")
        override fun aplicar(valores: Valores): Cambios {
            if (texto.isBlank() || ajustes.frecuencia !in AjustesRecurrente.frecuencias) return emptyMap()
            val lista = valores["recurringTasks"].lista.orEmpty().toMutableList()
            val n = lista.indexOfFirst { it["id"].comoId == id }
            var t = (if (n >= 0) lista[n].objeto else null)
                ?: objeto("id" to js(id), "activo" to js(true), "completadas" to JsonObject(emptyMap()), "creada" to js(hoy))
            t = t.con("texto" to js(texto.trim()), "frecuencia" to js(ajustes.frecuencia))
            when (ajustes.frecuencia) {
                "semanal" -> t = t.con("diasSemana" to JsonArray(ajustes.diasSemana.ifEmpty { listOf(1) }.sorted().map { js(it) }))
                "mensual" -> t = t.con("diaMes" to js(ajustes.diaMes.coerceIn(1, 31)))
                "intervalo" -> t = t.con("intervaloDias" to js(ajustes.intervaloDias.coerceIn(2, 365)), "intervaloInicio" to js(ajustes.intervaloInicio ?: hoy))
            }
            t = if (ajustes.frecuencia == "intervalo" && ajustes.desdeCompletada) t.con("desdeCompletada" to js(true)) else t.sin("desdeCompletada")
            t = if (ajustes.sinAmontonar) t.con("sinAmontonar" to js(true)) else t.sin("sinAmontonar")
            if (n >= 0) lista[n] = t else lista.add(t)
            return mapOf("recurringTasks" to JsonArray(lista))
        }
    }

    /// toggleRecurringTaskActiveState, con el valor puesto y no alternando.
    @Serializable
    @SerialName("activarRecurrente")
    data class ActivarRecurrente(val id: String, val activa: Boolean) : OperacionPlan() {
        override val claves get() = listOf("recurringTasks")
        override fun aplicar(valores: Valores): Cambios {
            val lista = valores["recurringTasks"].lista ?: return emptyMap()
            if (lista.none { it["id"].comoId == id }) return emptyMap()
            return mapOf("recurringTasks" to JsonArray(lista.map { x -> if (x["id"].comoId == id) x.objeto?.con("activo" to js(activa)) ?: x else x }))
        }
    }

    /// deleteRecurringTask: las marcas de días ya hechos se quedan en el calendario.
    @Serializable
    @SerialName("borrarRecurrente")
    data class BorrarRecurrente(val id: String) : OperacionPlan() {
        override val claves get() = listOf("recurringTasks")
        override fun aplicar(valores: Valores): Cambios {
            val lista = valores["recurringTasks"].lista ?: return emptyMap()
            if (lista.none { it["id"].comoId == id }) return emptyMap()
            return mapOf("recurringTasks" to JsonArray(lista.filter { it["id"].comoId != id }))
        }
    }

    companion object {
        val PRIORIDADES = listOf("alta", "media", "baja")

        internal fun cambiarTarea(valores: Valores, id: String, f: (JsonObject, Planificador.Sitio) -> JsonObject): Cambios {
            val p = Planificador.planificador(valores["dayPlanner"])
            val sitio = Planificador.buscar(id, p) ?: return emptyMap()
            return mapOf("dayPlanner" to Planificador.cambiar(sitio, p) { f(it, sitio) })
        }
    }
}

object Limite {
    /// PLAZO_PRONTO_DIAS: «vence pronto.» enseña lo que vence en estos días o ya venció.
    const val PRONTO_DIAS = 3L
    private val dias = listOf("dom", "lun", "mar", "mié", "jue", "vie", "sáb")

    fun poner(t: JsonObject, fecha: String?, hora: String?): JsonObject {
        if (Fechas.desdeIso(fecha) == null) return t.sin("fechaLimite").sin("horaLimite")
        val r = t.con("fechaLimite" to js(fecha!!))
        return if (Fechas.horaValida(hora)) r.con("horaLimite" to js(hora!!)) else r.sin("horaLimite")
    }

    /// plazoTexto (js/planificador.js) y si urge (vence hoy o ya venció).
    fun texto(fecha: java.time.LocalDate, hora: String?, hoy: java.time.LocalDate): Pair<String, Boolean> {
        val n = java.time.temporal.ChronoUnit.DAYS.between(hoy, fecha)
        val h = if (hora == null) "" else " $hora"
        return when {
            n < -1 -> "venció hace ${-n} días" to true
            n == -1L -> "venció ayer" to true
            n == 0L -> "vence hoy$h" to true
            n == 1L -> "vence mañana$h" to false
            else -> "entrega ${dias[Fechas.diaJs(fecha)]} ${fecha.dayOfMonth}$h" to false
        }
    }
}

object Ids {
    private const val LETRAS = "abcdefghijklmnopqrstuvwxyz0123456789"
    fun nuevo(prefijo: String, ahoraMs: Long = System.currentTimeMillis(), letras: Int = 5): String =
        "${prefijo}_${ahoraMs}_" + (1..letras).map { LETRAS.random() }.joinToString("")
}
