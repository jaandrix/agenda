package es.appbitacora.app.datos

import java.time.Instant
import java.time.LocalDate
import java.time.YearMonth
import java.time.temporal.ChronoUnit
import kotlin.math.roundToInt

/// Puntualidad.swift: de lo completado con fecha prevista, cuánto se hizo ese mismo día. Lo marcado antes del registro no cuenta.
data class MesPuntual(val mes: YearMonth, val puntuales: Int, val total: Int) {
    val porcentaje: Int? get() = if (total == 0) null else (puntuales * 100f / total).roundToInt()
}

/// MacroPanorama: recuentos de la cuenta, sin nada privado.
data class VistaPanorama(val meses: List<MesPuntual>, val desde: String?, val dias: Int, val hechasSemana: Int, val eventosMes: Int, val viajes: Int, val rutinas: Int)

object LecturaPanorama {
    /// Los ids de la web llevan la hora de creación en milisegundos; fuera lo anterior a 2020 y lo futuro.
    private fun marcaTiempo(id: String, ahora: Long) = id.split("_").firstNotNullOfOrNull { t -> if (t.length == 13) t.toLongOrNull()?.takeIf { it in 1_577_836_800_000..ahora } else null }

    fun vista(doc: DocumentoBitacora, hoy: LocalDate, ahora: Long = System.currentTimeMillis()): VistaPanorama {
        val entradas = doc.valor("entries").lista.orEmpty()
        val mes = YearMonth.from(hoy)
        val lunes = "${Fechas.lunes(hoy)}"
        val cuenta = mutableMapOf<String, IntArray>()
        var desde: String? = null
        var semana = 0
        var eventos = 0
        var viajes = 0
        for (e in entradas) {
            val o = e.objeto ?: continue
            val id = o["id"].comoId ?: continue
            if (id.startsWith("planner_done_")) {
                val hecha = o["completedDate"].texto ?: continue
                if (hecha in lunes.."$hoy") semana++
                if ((o["completionSchema"].entero ?: 0) < 1) continue
                desde = minOf(desde ?: hecha, hecha)
                val prevista = o["plannedDate"].texto?.takeIf { it.length >= 7 } ?: continue
                val c = cuenta.getOrPut(prevista.take(7)) { IntArray(2) }
                c[1]++
                if (hecha == prevista) c[0]++
                continue
            }
            when (o["type"].texto) {
                "event" -> if (!LecturaCalendario.esMarca(o, id)) eventos +=
                    if (Repeticion.regla(o) != null) (1..mes.lengthOfMonth()).count { Repeticion.toca(o, mes.atDay(it)) } else if (o["date"].texto.orEmpty().startsWith("$mes")) 1 else 0
                "travel" -> if ((o["startDate"].textoLleno ?: o["date"].texto.orEmpty()).startsWith("${hoy.year}")) viajes++
            }
        }
        val primero = (entradas + doc.valor("notes").lista.orEmpty() + doc.valor("financePro")["transactions"].lista.orEmpty()).mapNotNull { x -> x["id"].comoId?.let { marcaTiempo(it, ahora) } }.minOrNull()
        val dias = if (primero == null) 0 else (ChronoUnit.DAYS.between(Fechas.dia(Instant.ofEpochMilli(primero)), hoy).toInt() + 1).coerceAtLeast(1)
        val meses = (11L downTo 0L).map { mes.minusMonths(it) }.map { m -> cuenta["$m"].let { MesPuntual(m, it?.get(0) ?: 0, it?.get(1) ?: 0) } }
        return VistaPanorama(meses, desde, dias, semana, eventos, viajes, doc.valor("habits").lista.orEmpty().count { it["activo"].booleano != false })
    }
}
