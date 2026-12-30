package es.appbitacora.app.datos

import kotlinx.serialization.json.JsonElement
import java.time.LocalDate
import java.time.temporal.ChronoUnit

data class Subtarea(val id: String, val texto: String, val hecha: Boolean)

data class TareaPlan(
    val id: String,
    val titulo: String,
    val hora: String?,
    val notas: String,
    val hecha: Boolean,
    val arrastrada: Boolean,
    val prioridad: String?,
    /// Las que vienen de un trabajo de Estudios o de un proyecto se cambian allí: aquí solo se marcan.
    val deTrabajo: Boolean = false,
    val subtareas: List<Subtarea> = emptyList(),
    /// `fechaLimite` y `horaLimite`, aparte del día en que se hace.
    val limite: LocalDate? = null,
    val horaLimite: String? = null,
    /// Su día en el planificador; null en «pendientes sin día.».
    val dia: LocalDate? = null,
    val hechaEnMs: Long? = null,
) {
    val subHechas get() = subtareas.count { it.hecha }
    fun plazo(hoy: LocalDate): Pair<String, Boolean>? = if (limite == null || hecha) null else Limite.texto(limite, horaLimite, hoy)
}

data class RecurrenteHoy(val id: String, val texto: String, val hecha: Boolean, val atrasadaDesde: String?, val ajustes: AjustesRecurrente, val activa: Boolean = true)

data class VistaPlan(
    val dia: LocalDate,
    val tareas: List<TareaPlan>,
    val sinDia: List<TareaPlan>,
    val recurrentes: List<RecurrenteHoy> = emptyList(),
    val vencenPronto: List<TareaPlan> = emptyList(),
    val enPausa: List<RecurrenteHoy> = emptyList(),
)

// LecturaPlanificador.swift: las tareas del día lógico; hoy, también lo no hecho de días pasados (arrastrado), igual que
// arrastrarPlanner en la web pero sin moverlo en los datos.
object LecturaPlan {
    fun tarea(x: JsonElement, dia: LocalDate? = null): TareaPlan? {
        val o = x.objeto ?: return null
        val id = o["id"].comoId ?: return null
        return TareaPlan(
            id = id,
            titulo = o["title"].texto ?: o["text"].texto ?: "",
            hora = o["time"].textoLleno,
            notas = o["notes"].texto ?: "",
            hecha = o["done"].booleano == true,
            arrastrada = o["arrastrado"].booleano == true,
            prioridad = o["prioridad"].texto?.takeIf { it in OperacionPlan.PRIORIDADES },
            deTrabajo = o["linkedAssignmentId"] != null || o["proyectoTareaId"] != null,
            subtareas = o["subtasks"].lista.orEmpty().mapNotNull { s -> s["id"].comoId?.let { Subtarea(it, s["text"].texto ?: "", s["done"].booleano == true) } },
            limite = Fechas.desdeIso(o["fechaLimite"].texto),
            horaLimite = o["horaLimite"].texto?.takeIf { Fechas.horaValida(it) },
            dia = dia,
            hechaEnMs = o["hechaEn"].decimal?.toLong(),
        )
    }

    private fun orden(p: String?) = OperacionPlan.PRIORIDADES.indexOf(p).let { if (it < 0) 3 else it }

    fun vista(doc: DocumentoBitacora, dia: LocalDate, hoy: LocalDate): VistaPlan {
        val planner = doc.valor("dayPlanner")
        val tareas = mutableListOf<TareaPlan>()
        val vencen = mutableListOf<TareaPlan>()
        val dias = planner["days"].objeto.orEmpty()
        for (clave in dias.keys.sorted()) {
            val d = Fechas.desdeIso(clave) ?: continue
            for (x in dias[clave].lista.orEmpty()) {
                val o = x.objeto ?: continue
                val t = tarea(x, d) ?: continue
                if (d == dia) {
                    if (!Pausas.apartada(o, dia.toString())) tareas.add(t)
                } else if (dia == hoy && d < hoy && !t.hecha) {
                    if (Pausas.apartada(o, hoy.toString())) continue
                    // Lo que estaba apartado ese día vuelve sin la marca de atrasado.
                    tareas.add(t.copy(arrastrada = t.arrastrada || !Pausas.cubre(o, clave)))
                } else if (dia == hoy && d > hoy && !t.hecha && t.limite != null && ChronoUnit.DAYS.between(hoy, t.limite) <= Limite.PRONTO_DIAS) {
                    vencen.add(t)
                }
            }
        }
        // Como la línea del día de la web: lo que no tiene hora al principio, por prioridad; lo demás por hora. Con empate,
        // el orden guardado (sortedBy es estable).
        val ordenadas = tareas.sortedBy { if (it.hora == null) orden(it.prioridad) - 10 else Fechas.minutosCiviles(it.hora) }
        val sinDia = planner["backlog"].lista.orEmpty()
            .filter { x -> x.objeto?.let { !Pausas.apartada(it, hoy.toString()) } ?: false }
            .mapNotNull { tarea(it) }.filter { !it.hecha }.sortedBy { orden(it.prioridad) }
        val recurrentes = if (dia != hoy) emptyList() else doc.valor("recurringTasks").lista.orEmpty().mapNotNull { x ->
            val o = x.objeto ?: return@mapNotNull null
            val id = o["id"].comoId ?: return@mapNotNull null
            if (!Recurrentes.tocaHoy(o, hoy)) return@mapNotNull null
            val hecha = o["completadas"][hoy.toString()].booleano == true
            RecurrenteHoy(id, o["texto"].texto ?: "", hecha, if (hecha) null else Recurrentes.atrasadaDesde(o, hoy), AjustesRecurrente.de(o))
        }
        val enPausa = if (dia != hoy) emptyList() else doc.valor("recurringTasks").lista.orEmpty().mapNotNull { x ->
            val o = x.objeto?.takeIf { it["activo"].booleano != true } ?: return@mapNotNull null
            RecurrenteHoy(o["id"].comoId ?: return@mapNotNull null, o["texto"].texto ?: "", false, null, AjustesRecurrente.de(o), activa = false)
        }
        return VistaPlan(dia, ordenadas, sinDia, recurrentes, vencen.sortedBy { it.limite.toString() + (it.horaLimite ?: "99") }, enPausa)
    }

    /// Los días con alguna tarea a la vista (para los puntitos): lo pendiente de días pasados se ve hoy, no en su día.
    fun diasConTareas(doc: DocumentoBitacora, hoy: LocalDate): Set<LocalDate> =
        doc.valor("dayPlanner")["days"].objeto.orEmpty().mapNotNull { (clave, lista) ->
            val d = Fechas.desdeIso(clave) ?: return@mapNotNull null
            d.takeIf {
                lista.lista.orEmpty().any { x ->
                    val o = x.objeto ?: return@any false
                    o["done"].booleano == true || (d >= hoy && !Pausas.apartada(o, clave))
                }
            }
        }.toSet()
}
