package es.appbitacora.app.datos

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import java.math.BigDecimal
import java.math.RoundingMode

/// Una casilla del reparto; `auto` son los compromisos (suscripciones y gastos fijos) que pone la web sola.
data class CasillaPlan(val id: String, val nombre: String = "", val importe: String = "", val categoria: String = "", val auto: String? = null, val limiteManual: Boolean = false)

// BorradorPresupuesto (PresupuestoView.swift): solo lo que se edita. El motor rehace con él el plan de la web y conserva lo
// demás de cada casilla. Los importes son lo escrito, para no pasar por números con coma flotante al teclear.
data class BorradorPlan(val sueldo: String, val aportaciones: String, val casillas: List<CasillaPlan>, val heredado: Boolean = false, val autoQuitadas: JsonObject = JsonObject(emptyMap())) {
    val vale get() = (listOf(sueldo, aportaciones) + casillas.map { it.importe }).all { it.isBlank() || importe(it) != null }

    fun con(c: CasillaPlan) = copy(casillas = casillas.map { if (it.id == c.id) c else it })
    fun sin(id: String) = copy(casillas = casillas.filter { it.id != id })

    fun json() = objeto(
        "salary" to cifra(sueldo), "contributions" to cifra(aportaciones), "heredado" to js(heredado), "autoQuitadas" to autoQuitadas,
        "allocations" to JsonArray(casillas.map { c ->
            var o = objeto("id" to js(c.id), "label" to js(c.nombre), "amount" to cifra(c.importe), "categoryId" to js(c.categoria))
            if (c.auto != null) o = o.con("auto" to js(c.auto))
            if (c.limiteManual) o = o.con("limiteManual" to js(true))
            o
        }),
    ).toString()

    companion object {
        fun de(j: JsonElement?) = BorradorPlan(
            texto(j["salary"]), texto(j["contributions"]),
            j["allocations"].lista.orEmpty().mapNotNull { a ->
                CasillaPlan(a["id"].comoId ?: return@mapNotNull null, a["label"].texto ?: "", texto(a["amount"]), a["categoryId"].texto ?: "", a["auto"].textoLleno, a["limiteManual"].booleano == true)
            },
            j["heredado"].booleano == true, j["autoQuitadas"].objeto ?: JsonObject(emptyMap()),
        )

        /// «1.200», «1200,5» y «12.50»: un punto separa millares si deja grupos de tres.
        fun importe(t: String): BigDecimal? {
            val s = t.trim()
            val limpio = if (',' in s || Regex("\\d{1,3}(\\.\\d{3})+").matches(s)) s.replace(".", "").replace(',', '.') else s
            return limpio.toBigDecimalOrNull()?.takeIf { it.signum() >= 0 }?.setScale(2, RoundingMode.HALF_UP)
        }

        private fun cifra(t: String) = js(importe(t) ?: BigDecimal.ZERO)
        private fun texto(v: JsonElement?): String {
            val n = v.decimal?.setScale(2, RoundingMode.HALF_UP)?.takeIf { it.signum() > 0 } ?: return ""
            return n.stripTrailingZeros().let { if (it.scale() <= 0) it.toBigInteger().toString() else n.toPlainString() }.replace('.', ',')
        }
    }
}

@Serializable
data class VistaReparto(
    val mes: String = "", val titulo: String = "", val cerrado: Boolean = false, val ingresos: Double = 0.0, val aportacionesReales: Double = 0.0,
    val presupuestos: Double = 0.0, val compromisos: Double = 0.0, val sinAsignar: Double = 0.0,
    val categorias: Map<String, Cat> = emptyMap(), val comprometido: Map<String, Comp> = emptyMap(), val opciones: List<OpcionFin> = emptyList(),
) {
    @Serializable data class Cat(val nombre: String = "", val estado: String = "", val gastado: Double = 0.0, val devuelto: Double = 0.0, val mesPasado: Double = 0.0)
    @Serializable data class Comp(val nombre: String = "", val n: Int = 0, val alMes: Double = 0.0, val cargado: Double = 0.0)
}
