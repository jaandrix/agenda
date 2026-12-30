package es.appbitacora.app.datos

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import java.time.LocalDate
import java.time.YearMonth
import java.time.temporal.ChronoUnit

/// Lo que el editor de recurrentes necesita de cada una (AjustesRecurrente en RutinasRecurrentesOp.swift).
@Serializable
data class AjustesRecurrente(
    val frecuencia: String = "diaria",
    val diasSemana: List<Int> = listOf(1),
    val diaMes: Int = 1,
    val intervaloDias: Int = 2,
    val intervaloInicio: String? = null,
    val desdeCompletada: Boolean = false,
    val sinAmontonar: Boolean = false,
) {
    companion object {
        val frecuencias = listOf("diaria", "semanal", "mensual", "intervalo")

        fun de(t: JsonObject): AjustesRecurrente {
            val dias = t["diasSemana"].lista.orEmpty().mapNotNull { it.entero }
            return AjustesRecurrente(
                frecuencia = t["frecuencia"].texto?.takeIf { it in frecuencias } ?: "diaria",
                diasSemana = dias.ifEmpty { listOf(t["diaSemana"].entero ?: 1) },
                diaMes = t["diaMes"].entero ?: 1,
                intervaloDias = t["intervaloDias"].entero ?: 2,
                intervaloInicio = t["intervaloInicio"].texto,
                desdeCompletada = t["desdeCompletada"].booleano == true,
                sinAmontonar = t["sinAmontonar"].booleano == true,
            )
        }
    }
}

// isRecurringTaskDueToday, recurrenteTocaFecha y recurrenteAtrasadaDesde (js/planificador.js).
object Recurrentes {
    /// El calendario fijo, sin las opciones «desde que la completo» y «sin amontonar».
    fun tocaFecha(t: JsonObject, dia: LocalDate): Boolean = when (t["frecuencia"].texto) {
        "diaria" -> true
        "semanal" -> t["diasSemana"].lista.orEmpty().mapNotNull { it.entero }.ifEmpty { listOfNotNull(t["diaSemana"].entero) }.contains(Fechas.diaJs(dia))
        // Un mes sin ese día (29, 30 o 31) la pone en el último.
        "mensual" -> t["diaMes"].entero?.let { minOf(it, YearMonth.from(dia).lengthOfMonth()) } == dia.dayOfMonth
        "intervalo" -> {
            val inicio = Fechas.desdeIso(t["intervaloInicio"].texto)
            val cada = t["intervaloDias"].entero ?: 0
            val n = if (inicio == null) -1 else ChronoUnit.DAYS.between(inicio, dia)
            cada > 0 && n >= 0 && n % cada == 0L
        }
        else -> false
    }

    fun tocaHoy(t: JsonObject, dia: LocalDate): Boolean {
        if (t["activo"].booleano != true) return false
        val hecha = t["completadas"][dia.toString()].booleano == true
        if (Pausas.enPausa(t, dia.toString())) return hecha
        val desdeHecha = desdeCompletada(t)
        val sinAmontonar = t["sinAmontonar"].booleano == true
        if (hecha && (desdeHecha || sinAmontonar)) return true
        if (desdeHecha) return dia.toString() >= siguiente(t, dia)
        return tocaFecha(t, dia) || (sinAmontonar && atrasadaDesde(t, dia) != null)
    }

    /// El último día que tocaba antes de `dia` si se quedó sin hacer, o null.
    fun atrasadaDesde(t: JsonObject, dia: LocalDate): String? {
        val iso = dia.toString()
        if (desdeCompletada(t)) return siguiente(t, dia).takeIf { it < iso && t["completadas"][iso].booleano != true }
        if (t["sinAmontonar"].booleano != true || tocaFecha(t, dia)) return null
        val ultima = ultimaHecha(t, dia) ?: ""
        val creada = t["creada"].texto ?: ""
        var d = dia
        repeat(366) {
            d = d.minusDays(1)
            val s = d.toString()
            if (s <= ultima || (creada.isNotEmpty() && s < creada)) return null
            if (tocaFecha(t, d)) return s
        }
        return null
    }

    private fun desdeCompletada(t: JsonObject) =
        t["desdeCompletada"].booleano == true && t["frecuencia"].texto == "intervalo" && (t["intervaloDias"].entero ?: 0) > 0

    private fun ultimaHecha(t: JsonObject, antesDe: LocalDate): String? =
        t["completadas"].objeto.orEmpty().filter { (k, v) -> k < antesDe.toString() && v.booleano == true }.keys.maxOrNull()

    private fun siguiente(t: JsonObject, dia: LocalDate): String {
        val d = Fechas.desdeIso(ultimaHecha(t, dia))
            ?: return listOf(t["intervaloInicio"].texto, t["creada"].texto).firstOrNull { !it.isNullOrEmpty() } ?: dia.toString()
        return d.plusDays((t["intervaloDias"].entero ?: 1).toLong()).toString()
    }
}

// Repeticion.swift: eventos con `repite` = { cada: dia|semana|mes|anio, dias?, hasta?, salvo?, ancla? }.
object Repeticion {
    fun regla(e: JsonObject): JsonObject? = if (e["type"].texto == "event") e["repite"].objeto else null

    fun primerDia(e: JsonObject): LocalDate? = Fechas.desdeIso(e["date"].texto)

    private fun diasSemana(e: JsonObject, r: JsonObject, base: LocalDate): List<Int> =
        r["dias"].lista.orEmpty().takeIf { it.isNotEmpty() }?.mapNotNull { it.entero } ?: listOf(Fechas.diaJs(base))

    fun toca(e: JsonObject, d: LocalDate): Boolean {
        val r = regla(e) ?: return false
        val base = primerDia(e) ?: return false
        if (d < base) return false
        if (d == base) return true
        r["hasta"].textoLleno?.let { if (d.toString() > it) return false }
        if (r["salvo"].lista.orEmpty().any { it.texto == d.toString() }) return false
        val ancla = Fechas.desdeIso(r["ancla"].texto) ?: base
        val ultimo = YearMonth.from(d).lengthOfMonth()
        return when (r["cada"].texto) {
            "dia" -> true
            "semana" -> Fechas.diaJs(d) in diasSemana(e, r, base)
            "mes" -> d.dayOfMonth == minOf(ancla.dayOfMonth, ultimo)
            // El 29 de febrero, el 28 los años que no lo tienen.
            "anio" -> d.monthValue == ancla.monthValue && d.dayOfMonth == minOf(ancla.dayOfMonth, ultimo)
            else -> false
        }
    }

    fun enMes(e: JsonObject, mes: YearMonth): List<LocalDate> = (1..mes.lengthOfMonth()).map { mes.atDay(it) }.filter { toca(e, it) }
}
