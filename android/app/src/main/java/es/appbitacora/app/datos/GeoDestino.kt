package es.appbitacora.app.datos

import kotlinx.serialization.json.JsonElement
import java.math.BigDecimal
import java.time.DateTimeException
import java.time.Instant
import java.time.ZoneId
import kotlin.math.abs

/// `destinoGeo`: el destino ya localizado por la web (js/servicios.js).
data class GeoDestino(val nombre: String, val pais: String, val paisNombre: String, val zona: String, val lat: BigDecimal, val lon: BigDecimal) {
    /// La moneda y los enchufes de allí, si se conocen.
    val info get() = paises[pais]

    val urgencias get() = when (pais) {
        "US", "CA", "MX" -> "911"
        "GB" -> "999 o 112"
        "JP" -> "110 policía, 119 ambulancia"
        "AU" -> "000"
        else -> "112"
    }

    /// La hora allí y la diferencia con Madrid.
    fun hora(ahora: Instant): String? {
        val z = try { ZoneId.of(zona) } catch (e: DateTimeException) { return null }
        val alli = ahora.atZone(z)
        val minutos = (alli.offset.totalSeconds - ahora.atZone(Fechas.madrid).offset.totalSeconds) / 60
        val h = abs(minutos) / 60
        val m = abs(minutos) % 60
        val cuanto = listOf(if (h == 0) "" else if (h == 1) "1 hora" else "$h horas", if (m == 0) "" else "$m minutos").filter { it.isNotEmpty() }.joinToString(" y ")
        return "%02d:%02d".format(alli.hour, alli.minute) + if (minutos == 0) ", la misma hora que en españa." else ", $cuanto ${if (minutos > 0) "más" else "menos"} que en españa."
    }

    companion object {
        fun desde(v: JsonElement?): GeoDestino? {
            if (v.objeto == null || v["noEncontrado"].booleano == true) return null
            return GeoDestino(v["nombre"].texto ?: "", v["pais"].texto ?: "", v["paisNombre"].texto ?: "", v["zona"].texto ?: "", v["lat"].decimal ?: return null, v["lon"].decimal ?: return null)
        }

        fun enchufe(tipos: String) = "enchufe tipo $tipos" + if (tipos.startsWith("C/")) ", el mismo que en españa." else ", lleva adaptador."

        // PAISES_VIAJE: país, moneda y enchufes.
        val paises: Map<String, Pair<String, String>> = """
            ES EUR C/F,PT EUR C/F,FR EUR C/E,IT EUR C/F/L,DE EUR C/F,AT EUR C/F,NL EUR C/F,BE EUR C/E,LU EUR C/F,IE EUR G,GR EUR C/F,HR EUR C/F,
            SI EUR C/F,SK EUR C/E,FI EUR C/F,EE EUR C/F,LV EUR C/F,LT EUR C/F,MT EUR G,CY EUR G,GB GBP G,CH CHF C/J,HU HUF C/F,CZ CZK C/E,
            PL PLN C/E,DK DKK C/F/K,SE SEK C/F,NO NOK C/F,IS ISK C/F,RO RON C/F,BG BGN C/F,TR TRY C/F,MA MAD C/E,US USD A/B,CA CAD A/B,MX MXN A/B,
            BR BRL C/N,AR ARS C/I,CL CLP C/L,CO COP A/B,PE PEN A/C,JP JPY A/B,CN CNY A/C/I,KR KRW C/F,TH THB A/B/C/O,IN INR C/D/M,ID IDR C/F,AU AUD I,
            NZ NZD I,ZA ZAR C/M/N,EG EGP C/F,AE AED G,IL ILS C/H,SG SGD G,HK HKD G,PH PHP A/B/C,MY MYR G,VN VND A/C
        """.split(',').associate { val (p, m, e) = it.trim().split(' '); p to (m to e) }

        // TIEMPO_TEXTO y tiempoTipo de js/calendario.js.
        fun tiempo(codigo: Int) = when (codigo) {
            0 -> "despejado"; 1, 2 -> "claros"; 3 -> "nubes"; 45, 48 -> "niebla"; in 71..77, 85, 86 -> "nieve"; in 95..99 -> "tormenta"; else -> "lluvia"
        }
    }
}
