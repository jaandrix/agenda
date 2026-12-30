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

    /// «hoy», «mañana», «ayer» o la fecha corta.
    fun relativa(d: LocalDate, hoy: LocalDate) = when (d) {
        hoy -> "hoy"
        hoy.plusDays(1) -> "mañana"
        hoy.minusDays(1) -> "ayer"
        else -> corta(d)
    }

    /// «HH:MM» de verdad (00:00 a 23:59).
    fun horaValida(h: String?): Boolean = h != null && Regex("([01]\\d|2[0-3]):[0-5]\\d").matches(h)

    /// Minutos desde las 0:00, para ordenar un día del calendario; sin hora, -1 (va delante).
    fun minutosCiviles(h: String?): Int {
        val p = h?.split(":")?.mapNotNull { it.trim().toIntOrNull() } ?: return -1
        return if (p.size < 2) -1 else p[0] * 60 + p[1]
    }

    /// getDay() de JavaScript: 0 domingo, 6 sábado.
    fun diaJs(d: LocalDate): Int = d.dayOfWeek.value % 7

    /// Como toISOString() de JavaScript.
    fun isoUtc(ms: Long): String =
        java.time.format.DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'").withZone(java.time.ZoneOffset.UTC).format(Instant.ofEpochMilli(ms))

    /// «HH:MM» a minutos del día lógico (antes de las 4:00 cuenta como el final del día anterior).
    fun minutos(h: String?): Int? {
        if (h == null || h.length < 4) return null
        val p = h.split(":").mapNotNull { it.trim().toIntOrNull() }
        if (p.size < 2) return null
        return (if (p[0] < HORA_CAMBIO) 24 + p[0] else p[0]) * 60 + p[1]
    }
}
