package es.appbitacora.app.datos

import java.time.DayOfWeek
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.temporal.TemporalAdjusters

// Fechas.swift (CalendarioBitacora.madrid): días civiles AAAA-MM-DD en hora de Madrid; el día del planificador cambia a
// las 4:00 (currentPlannerDayKey). Nunca un día sacado en UTC.
object Fechas {
    val madrid: ZoneId = ZoneId.of("Europe/Madrid")
    const val HORA_CAMBIO = 4L

    fun ahora(): ZonedDateTime = ZonedDateTime.now(madrid)

    fun dia(instante: Instant = Instant.now()): LocalDate = instante.atZone(madrid).toLocalDate()

    fun diaLogico(instante: Instant = Instant.now()): LocalDate = instante.atZone(madrid).minusHours(HORA_CAMBIO).toLocalDate()

    fun desdeIso(s: String?): LocalDate? = try {
        if (s == null || s.length < 10) null else LocalDate.parse(s.substring(0, 10))
    } catch (_: Exception) {
        null
    }

    fun lunes(d: LocalDate): LocalDate = d.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))

    fun semana(d: LocalDate): List<LocalDate> = (0L until 7L).map { lunes(d).plusDays(it) }

    val diasCortos = listOf("lun", "mar", "mié", "jue", "vie", "sáb", "dom")
    val meses = listOf("enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre")
    val diasLargos = listOf("lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo")

    fun corta(d: LocalDate) = "${diasLargos[d.dayOfWeek.value - 1]} ${d.dayOfMonth} de ${meses[d.monthValue - 1]}"

    /// «HH:MM» a minutos del día lógico (antes de las 4:00 cuenta como el final del día anterior).
    fun minutos(h: String?): Int? {
        if (h == null || h.length < 4) return null
        val p = h.split(":").mapNotNull { it.trim().toIntOrNull() }
        if (p.size < 2) return null
        return (if (p[0] < HORA_CAMBIO) 24 + p[0] else p[0]) * 60 + p[1]
    }
}
