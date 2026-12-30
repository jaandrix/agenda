package es.appbitacora.app.datos

import java.math.BigDecimal

data class CosaCompra(val texto: String, val cantidad: String, val precio: BigDecimal?)

// compraInterpretar (js/compra.js): cantidad delante o «x 3» detrás, y precio con €.
object Compra {
    private val conPrecio = Regex("""(\d+(?:[.,]\d{1,2})?)\s*€""")
    private val escrito = Regex("""^(un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)\s+(.+)$""", RegexOption.IGNORE_CASE)
    private val delante = Regex("""^(\d+(?:[.,]\d+)?\s*(?:kg|g|l|ml|uds?|paquetes?|botes?|latas?|docenas?)?)\s+(.+)$""", RegexOption.IGNORE_CASE)
    private val detras = Regex("""^(.+?)\s+x\s*(\d+)$""", RegexOption.IGNORE_CASE)
    private val numeros = mapOf("un" to 1, "una" to 1, "uno" to 1, "dos" to 2, "tres" to 3, "cuatro" to 4, "cinco" to 5, "seis" to 6,
        "siete" to 7, "ocho" to 8, "nueve" to 9, "diez" to 10, "once" to 11, "doce" to 12)

    fun interpretar(texto: String): CosaCompra {
        var t = texto.trim().replace(Regex("\\s+"), " ")
        var precio: BigDecimal? = null
        conPrecio.find(t)?.let { m ->
            precio = m.groupValues[1].replace(',', '.').toBigDecimalOrNull()
            t = t.replace(m.value, "").trim()
        }
        escrito.find(t)?.let { m ->
            if (!m.groupValues[2].lowercase().startsWith("poco")) t = "${numeros[m.groupValues[1].lowercase()]} ${m.groupValues[2]}"
        }
        var cantidad = ""
        val d = delante.find(t)
        val x = detras.find(t)
        if (d != null) {
            cantidad = d.groupValues[1]; t = d.groupValues[2]
        } else if (x != null) {
            cantidad = x.groupValues[2]; t = x.groupValues[1]
        }
        return CosaCompra(t.replaceFirstChar { it.uppercase() }, cantidad, precio)
    }
}
