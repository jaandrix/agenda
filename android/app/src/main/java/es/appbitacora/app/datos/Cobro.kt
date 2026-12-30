package es.appbitacora.app.datos

import kotlinx.serialization.json.JsonObject
import java.math.BigDecimal
import java.math.RoundingMode
import java.text.DecimalFormat
import java.text.DecimalFormatSymbols
import java.time.LocalDate
import java.time.YearMonth

object Dinero {
    /// «1.234,50 €», como FMT_EUROS de la web.
    fun formato(d: BigDecimal): String {
        val s = DecimalFormatSymbols().apply { decimalSeparator = ','; groupingSeparator = '.'; minusSign = '-' }
        return DecimalFormat("#,##0.00", s).format(d.setScale(2, RoundingMode.HALF_UP)) + "\u00a0€"
    }
}

// Cobro.swift: cada cuánto se cobra una suscripción o un gasto fijo. Lo que no es mensual va en `cobro` y deja `amount` y
// `renewalDay` a cero: aquí nunca se leen esos campos sueltos si hay `cobro`.
class Cobro private constructor(val cada: Int, val importe: BigDecimal, val dia: Int, private val mes: YearMonth?) {
    fun toca(m: YearMonth): Boolean {
        if (cada <= 1 || mes == null) return true
        return Math.floorMod((m.year * 12 + m.monthValue) - (mes.year * 12 + mes.monthValue), cada) == 0
    }

    /// El día del cargo en ese mes; en un mes corto, el último.
    fun fecha(m: YearMonth): LocalDate = m.atDay(dia.coerceIn(1, m.lengthOfMonth()))

    companion object {
        /// Null si no tiene cuándo salir: mensual sin día.
        fun de(e: JsonObject): Cobro? {
            val c = e["cobro"].objeto
            val cada = c["cada"].entero ?: 0
            val mes = c["mes"].texto?.let { runCatching { YearMonth.parse(it) }.getOrNull() }
            if (c != null && cada in 2..120 && mes != null) {
                return Cobro(cada, (c["importe"].decimal ?: BigDecimal.ZERO).abs(), (c["dia"].entero ?: 1).coerceIn(1, 31), mes)
            }
            val dia = e["renewalDay"].entero ?: 0
            return if (dia == 0) null else Cobro(1, e["amount"].decimal ?: BigDecimal.ZERO, dia, null)
        }

        /// suscripcionVigente (js/suscripciones.js).
        fun vigente(o: JsonObject, fecha: String): Boolean {
            o["altaDesde"].textoLleno?.let { if (fecha < it) return false }
            val bajas = o["bajas"].lista.orEmpty()
            if (bajas.any { b -> val d = b["desde"].texto; val h = b["hasta"].textoLleno; d != null && fecha >= d && (h == null || fecha < h) }) return false
            return !(o["active"].booleano == false && bajas.none { it["desde"] != null && it["hasta"].textoLleno == null })
        }
    }
}
