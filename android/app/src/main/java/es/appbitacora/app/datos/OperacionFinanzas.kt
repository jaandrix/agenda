package es.appbitacora.app.datos

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import java.math.BigDecimal

// CambioFinanzas.swift: lo que el motor de Finanzas dice que ha cambiado, como una operación. Movimientos y entradas se
// añaden, cambian (campo a campo) y quitan por id; de financePro y financeProfile viajan solo las claves que cambian. Así
// se vuelve a aplicar sobre lo último de la nube sin pisar lo que otro dispositivo haya apuntado entretanto.
@Serializable
@SerialName("finanzas")
data class OperacionFinanzas(val cambios: JsonObject) : Operacion() {
    override val claves: List<String> get() = listOf("financePro", "financeProfile", "entries")

    fun aplicar(valores: Valores): Cambios {
        val r = linkedMapOf<String, JsonElement>()
        val mov = cambios["movimientos"]
        val pro = cambios["pro"].objeto.orEmpty()
        if (tieneAlgo(mov) || pro.isNotEmpty()) {
            val antes = valores["financePro"].objeto ?: JsonObject(emptyMap())
            val lista = cambiarLista(antes["transactions"].lista.orEmpty(), mov, conClave = true)
            r["financePro"] = conClaves(antes, pro - "transactions").con("transactions" to JsonArray(lista))
        }
        val perfil = cambios["perfil"].objeto.orEmpty()
        if (perfil.isNotEmpty()) r["financeProfile"] = conClaves(valores["financeProfile"].objeto ?: JsonObject(emptyMap()), perfil)
        val ent = cambios["entradas"]
        if (tieneAlgo(ent)) r["entries"] = JsonArray(cambiarLista(valores["entries"].lista.orEmpty(), ent, conClave = false))
        return r
    }

    private fun tieneAlgo(c: JsonElement?) = listOf("anadir", "cambiar", "quitar").any { c[it].lista.orEmpty().isNotEmpty() }

    private fun conClaves(o: JsonObject, c: Map<String, JsonElement>) = JsonObject((o + c) - c.filterValues { it is JsonNull }.keys)

    private fun cambiarLista(entrada: List<JsonElement>, c: JsonElement?, conClave: Boolean): List<JsonElement> {
        val quitar = c["quitar"].lista.orEmpty().mapNotNull { it.comoId }.toSet()
        val lista = entrada.filterTo(ArrayList()) { it["id"].comoId !in quitar }
        val faltan = ArrayList<JsonElement>()
        for (x in c["cambiar"].lista.orEmpty()) {
            val id = x["id"].comoId ?: continue
            val n = lista.indexOfFirst { it["id"].comoId == id }
            val o = lista.getOrNull(n).objeto
            if (o == null) {
                // Lo que la importación unió a un movimiento que ya no está entra como movimiento del banco.
                if (conClave) x["siFalta"].objeto?.let { faltan.add(it) }
                continue
            }
            val fuera = x["quitar"].lista.orEmpty().mapNotNull { it.texto }.toSet()
            lista[n] = JsonObject((o + x["poner"].objeto.orEmpty()) - fuera)
        }
        val ids = lista.mapNotNullTo(HashSet()) { it["id"].comoId }
        val veces = HashMap<String, Int>()
        fun contar(t: JsonElement) = clavesDe(t).forEach { veces[it] = (veces[it] ?: 0) + 1 }
        if (conClave) lista.forEach { contar(it) }
        for (t in faltan) {
            val id = t["id"].comoId ?: continue
            if (id in ids || clavesDe(t).any { (veces[it] ?: 0) > 0 }) continue
            contar(t)
            lista.add(t)
            ids.add(id)
        }
        for (x in c["anadir"].lista.orEmpty()) {
            val t = if (conClave) x["t"] ?: x else x
            val id = t["id"].comoId ?: continue
            if (id in ids || conClave && yaEnLaNube(x, veces)) continue
            if (conClave) contar(t)
            lista.add(t)
            ids.add(id)
        }
        return lista
    }

    /// Otro dispositivo ya añadió esta fila: alguna de sus claves está más veces de las que había cuando se apuntó aquí.
    private fun yaEnLaNube(x: JsonElement, veces: Map<String, Int>): Boolean {
        val ks = x["claves"].lista.orEmpty()
        val vs = x["veces"].lista.orEmpty()
        return ks.size == vs.size && ks.zip(vs).any { (k, v) -> (veces[k.texto] ?: 0) > (v.entero ?: Int.MAX_VALUE) }
    }

    companion object {
        /// Las claves con las que la web reconoce un movimiento ya importado (clavesTx, finanzas-puente.js).
        fun clavesDe(t: JsonElement): List<String> {
            val fecha = t["date"].texto ?: return emptyList()
            val cifra = importe(t["amount"])?.let { if (it.signum() == 0) "0" else it.stripTrailingZeros().toPlainString() } ?: return emptyList()
            val nota = t["bankNote"].texto ?: t["note"].texto ?: ""
            return listOfNotNull(t["account"].texto, t["transferTo"].textoLleno).map { "$it|$fecha|$cifra|$nota" } +
                listOfNotNull(t["claveImport"].textoLleno, t["claveImport2"].textoLleno)
        }

        private fun importe(v: JsonElement?): BigDecimal? {
            val s = v.texto?.trim() ?: return v.decimal
            return (if (',' in s) s.replace(".", "").replace(',', '.') else s).toBigDecimalOrNull()
        }
    }
}
