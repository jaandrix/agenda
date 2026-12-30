package es.appbitacora.app.datos

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import java.math.BigDecimal
import java.math.RoundingMode
import kotlin.math.floor

// RepositorioSocial.swift, la parte de cuentas (js/social.js). Nada de esto vive en la fila de `bitacora`: son tablas
// comunes con RLS por miembro. Los importes viajan en euros con dos decimales y se cuentan en céntimos.

data class MiembroSocial(val id: String, val userId: String?, val nombre: String)
data class ParteSocial(val miembro: String, val centimos: Int, val partes: Double? = null)

/// `tipo`: gasto, transferencia o ingreso. `modo`: igual, partes o importes.
data class GastoSocial(val id: String, val tipo: String, val titulo: String, val centimos: Int, val pagadoPor: String, val modo: String, val reparto: List<ParteSocial>, val fecha: String, val categoria: String?)
data class GrupoSocial(val id: String, val nombre: String, val descripcion: String, val creadorId: String, val miembros: List<MiembroSocial>, val gastos: List<GastoSocial>)
data class AmigoSocial(val id: String, val nombre: String)
data class SolicitudSocial(val id: String, val nombre: String, val recibida: Boolean)
data class EventoRecibido(val id: String, val de: String, val evento: JsonElement?, val nota: String)
data class DatosSocial(val yo: String, val miNombre: String, val grupos: List<GrupoSocial>, val eventos: List<EventoRecibido>, val amigos: List<AmigoSocial>, val solicitudes: List<SolicitudSocial>, val codigo: String?)
data class PagoSocial(val de: String, val a: String, val centimos: Int)
data class TotalesSocial(val total: Int, val mio: Int, val saldo: Int)

object CuentasSocial {
    val categorias = listOf("comida", "súper", "transporte", "alojamiento", "ocio", "compras", "otros")

    fun miMiembro(g: GrupoSocial, yo: String) = g.miembros.firstOrNull { it.userId == yo }

    fun nombre(g: GrupoSocial, id: String?, d: DatosSocial): String {
        val m = g.miembros.firstOrNull { it.id == id } ?: return "alguien"
        return if (m.userId == d.yo) "tú" else d.amigos.firstOrNull { it.id == m.userId }?.nombre ?: m.nombre
    }

    fun saldos(g: GrupoSocial): Map<String, Int> {
        val s = g.miembros.associate { it.id to 0 }.toMutableMap()
        for (x in g.gastos) {
            val signo = if (x.tipo == "ingreso") -1 else 1
            s.computeIfPresent(x.pagadoPor) { _, v -> v + signo * x.centimos }
            for (r in x.reparto) s.computeIfPresent(r.miembro) { _, v -> v - signo * r.centimos }
        }
        return s
    }

    /// El que más debe paga al que más le deben: el mínimo de pagos. A igualdad, el orden de los miembros.
    fun comoSaldar(g: GrupoSocial): List<PagoSocial> {
        val s = saldos(g)
        val deben = g.miembros.map { it.id to -s.getValue(it.id) }.filter { it.second > 0 }.sortedByDescending { it.second }.toMutableList()
        val esperan = g.miembros.map { it.id to s.getValue(it.id) }.filter { it.second > 0 }.sortedByDescending { it.second }.toMutableList()
        val pagos = mutableListOf<PagoSocial>()
        var i = 0
        var j = 0
        while (i < deben.size && j < esperan.size) {
            val c = minOf(deben[i].second, esperan[j].second)
            pagos.add(PagoSocial(deben[i].first, esperan[j].first, c))
            deben[i] = deben[i].copy(second = deben[i].second - c)
            esperan[j] = esperan[j].copy(second = esperan[j].second - c)
            if (deben[i].second == 0) i++
            if (esperan[j].second == 0) j++
        }
        return pagos
    }

    fun totales(g: GrupoSocial, yo: String): TotalesSocial {
        val mi = miMiembro(g, yo)?.id
        var total = 0
        var mio = 0
        for (x in g.gastos) if (x.tipo != "transferencia") {
            val signo = if (x.tipo == "ingreso") -1 else 1
            total += signo * x.centimos
            mio += signo * (x.reparto.firstOrNull { it.miembro == mi }?.centimos ?: 0)
        }
        return TotalesSocial(total, mio, saldos(g)[mi] ?: 0)
    }

    /// calcularReparto: el sobrante del redondeo va a los primeros para que la suma sea exacta.
    fun reparto(miembros: List<MiembroSocial>, modo: String, valores: Map<String, BigDecimal>, centimos: Int): List<ParteSocial> {
        fun v(m: MiembroSocial) = valores[m.id]?.takeIf { it.signum() > 0 }
        if (modo == "importes") return miembros.mapNotNull { m -> v(m)?.let { enCentimos(it) }?.takeIf { it > 0 }?.let { ParteSocial(m.id, it) } }
        val pesos = miembros.mapNotNull { m -> v(m)?.let { m.id to if (modo == "igual") 1.0 else it.toDouble() } }
        val total = pesos.sumOf { it.second }
        if (total <= 0) return emptyList()
        val base = pesos.map { floor(centimos * it.second / total).toInt() }.toMutableList()
        var resto = centimos - base.sum()
        var k = 0
        while (resto > 0) { base[k]++; resto--; k = (k + 1) % base.size }
        return pesos.mapIndexed { n, (id, p) -> ParteSocial(id, base[n], if (modo == "partes") p else null) }
    }

    private fun enCentimos(v: BigDecimal): Int? = v.movePointRight(2).setScale(0, RoundingMode.HALF_UP).toBigInteger().takeIf { it.bitLength() < 31 }?.toInt()

    fun cifra(t: String?): BigDecimal? = t?.trim()?.replace(',', '.')?.toBigDecimalOrNull()

    /// «12,50» o «12.50» en céntimos; null si no es una cifra positiva.
    fun centimos(t: String): Int? = cifra(t)?.let(::enCentimos)?.takeIf { it > 0 }

    fun dinero(c: Int, signo: Boolean = false) = CifraFin.texto(c / 100.0, signo)
    fun escrito(c: Int): String = BigDecimal(c).movePointLeft(2).setScale(2).toPlainString().replace('.', ',')

    fun textoSaldo(c: Int) = if (c == 0) "estás en paz." else if (c > 0) "te deben ${dinero(c)}." else "debes ${dinero(-c)}."

    private val forma = mapOf("title" to (200 to null), "date" to (10 to Regex("\\d{4}-\\d{2}-\\d{2}")), "time" to (5 to Regex("\\d{2}:\\d{2}")), "endDate" to (10 to Regex("\\d{4}-\\d{2}-\\d{2}")),
        "endTime" to (5 to Regex("\\d{2}:\\d{2}")), "place" to (200 to null), "notes" to (4000 to null), "eventType" to (40 to Regex("[a-zA-Z0-9_-]+")))

    /// eventoCompartidoValido: lo manda otra persona, así que solo entra texto, con su forma y su largo.
    fun eventoValido(crudo: JsonElement?): Map<String, String>? {
        if (crudo !is JsonObject) return null
        val ev = mutableMapOf<String, String>()
        for ((k, f) in forma) {
            val v = crudo[k] ?: continue
            if (v is JsonNull) continue
            val s = v.texto ?: return null
            if (s.isEmpty()) continue
            if (f.second?.matches(s) == false) return null
            ev[k] = s.take(f.first)
        }
        return ev.takeIf { "title" in it && "date" in it }
    }

    /// aceptarEventoCompartido. El id sale del envío: añadirlo dos veces no lo repite.
    fun entrada(e: EventoRecibido, creado: String): JsonObject? {
        val ev = eventoValido(e.evento) ?: return null
        return JsonObject(mapOf("id" to js("entry_c_${e.id}"), "type" to js("event"), "categoryId" to js("cat_evento"), "tags" to JsonArray(emptyList())) + ev.mapValues { js(it.value) } +
            mapOf("compartidoPor" to js(e.de), "createdAt" to js(creado)))
    }

    /// Los errores conocidos de las funciones del servidor, como en anadirAmigoPorCodigo.
    fun error(m: String, porDefecto: String) = when {
        "Código no encontrado" in m -> "no existe ningún amigo con ese código."
        "a ti mismo" in m -> "ese es tu propio código."
        "Ya sois amigos" in m -> "ya sois amigos."
        "pendiente de que la acepte" in m -> "ya le enviaste una solicitud; está pendiente."
        else -> porDefecto
    }

    fun cuenta(n: Int, uno: String, varios: String) = "$n ${if (n == 1) uno else varios}"
}

object LecturaSocial {
    private fun centimos(v: JsonElement?) = v.decimal?.movePointRight(2)?.setScale(0, RoundingMode.HALF_UP)?.toBigInteger()?.takeIf { it.bitLength() < 31 }?.toInt() ?: 0

    fun grupos(gs: JsonArray, miembros: JsonArray, gastos: JsonArray): List<GrupoSocial> = gs.mapNotNull { g ->
        val id = g["id"].texto ?: return@mapNotNull null
        GrupoSocial(id, g["nombre"].texto ?: "", g["descripcion"].texto ?: "", g["creador_id"].texto ?: "",
            miembros.filter { it["grupo_id"].texto == id }.mapNotNull { m -> m["id"].texto?.let { MiembroSocial(it, m["user_id"].texto, m["nombre"].texto ?: "") } },
            gastos.filter { it["grupo_id"].texto == id }.mapNotNull { x ->
                GastoSocial(x["id"].texto ?: return@mapNotNull null, x["tipo"].texto ?: "gasto", x["titulo"].texto ?: "", centimos(x["importe"]), x["pagado_por"].texto ?: return@mapNotNull null,
                    x["modo"].texto ?: "igual", x["reparto"].lista.orEmpty().mapNotNull { r -> r["miembro"].texto?.let { ParteSocial(it, centimos(r["importe"]), r["partes"].decimal?.toDouble()) } },
                    x["fecha"].texto ?: "", x["categoria"].texto)
            })
    }
}
