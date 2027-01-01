package es.appbitacora.app.datos

import kotlinx.serialization.Serializable
import java.math.BigDecimal
import java.math.RoundingMode

// InversionView.swift y PosicionesView.swift: lo que finanzas-puente.js cuenta de una cuenta de inversión.

@Serializable
data class DatosInversion(
    val nombre: String = "", val mes: String = "", val mesTitulo: String = "", val estado: String = "", val valor: Double = 0.0, val aportado: Double = 0.0, val ganancia: Double = 0.0,
    val acumulada: Double? = null, val media: Double? = null, val anual: Double? = null, val aportacion: Double? = null, val deMovimientos: Boolean = false, val distinto: Boolean = false,
    val movimientos: List<Mov> = emptyList(), val guardadoAportacion: Double = 0.0, val sumaMovimientos: Double = 0.0, val valorMes: Double? = null, val referencia: Ref? = null, val correo: Double? = null,
    val tasa: Double = 0.0, val extra: Double = 0.0, val ultimaAportacion: Double = 0.0, val caracter: String = "", val proyeccion: List<Proy> = emptyList(), val historico: List<Hist> = emptyList(),
) {
    @Serializable data class Mov(val dia: String = "", val importe: Double = 0.0)
    @Serializable data class Ref(val valor: Double = 0.0, val texto: String = "")
    @Serializable data class Proy(val anios: Int = 0, val puesto: Double = 0.0, val base: Double = 0.0, val mas: Double = 0.0)
    @Serializable data class Hist(val mes: String = "", val titulo: String = "", val origen: String = "", val aportacion: Double = 0.0, val aportado: Double = 0.0, val valor: Double? = null,
                                  val ganancia: Double? = null, val rent: Double? = null)
}

@Serializable
data class DatosPosiciones(val horizonte: String = "", val riesgo: String = "", val enPatrimonio: Boolean = true, val efectivo: Double = 0.0, val sinPrecio: Boolean = false, val posiciones: List<Posicion> = emptyList())

@Serializable
data class Posicion(val id: String, val nombre: String = "", val simbolo: String = "", val tipo: String = "", val fuente: String = "", val idPrecio: String = "", val cantidad: Double = 0.0, val coste: Double = 0.0,
                    val medio: Double = 0.0, val realizado: Double = 0.0, val precio: Double? = null, val cambio24h: Double? = null, val valor: Double? = null, val ganancia: Double? = null, val pct: Double? = null,
                    val operaciones: List<Op> = emptyList(), val plan: Plan = Plan()) {
    @Serializable data class Op(val id: String, val dia: String = "", val tipo: String = "", val cantidad: Double = 0.0, val precio: Double = 0.0, val comision: Double = 0.0)
    @Serializable data class Plan(val motivo: String = "", val salida: String = "", val cada: String = "", val objetivo: Double? = null, val aportacion: Double? = null)

    val vale get() = maxOf(0.0, valor ?: coste)
}

@Serializable
data class ActivoCotizado(val fuente: String, val id: String, val nombre: String = "", val simbolo: String? = null, val tipo: String? = null, val mercado: String? = null) {
    val detalle get() = listOf(simbolo, when (tipo) { "accion" -> "acción"; else -> tipo }, mercado).filterNot { it.isNullOrEmpty() }.joinToString(", ")
}

@Serializable data class DatosFondo(val isin: String = "", val indice: String = "", val riesgo: Int = 0, val ter: String = "", val comisiones: String = "", val notas: String = "")
@Serializable data class DatosObjetivoFin(val cuentas: Double = 0.0, val emergencia: Double = 0.0, val inversion: Double = 0.0)

/// Lo que se escribe a mano: «1.234,50» son mil doscientos.
object NumeroEscrito {
    fun leer(t: String): BigDecimal? = t.replace("\\s|€|%".toRegex(), "").let { if (',' in it || Regex("\\d{1,3}(\\.\\d{3})+").matches(it)) it.replace(".", "").replace(',', '.') else it }.toBigDecimalOrNull()
    fun editable(v: Double?): String = if (v == null || !v.isFinite()) "" else BigDecimal.valueOf(v).stripTrailingZeros().toPlainString().replace('.', ',')
    fun cantidad(v: Double): String = editable(BigDecimal.valueOf(v).setScale(8, RoundingMode.HALF_UP).toDouble())
}
