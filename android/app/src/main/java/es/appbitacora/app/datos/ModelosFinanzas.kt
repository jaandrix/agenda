package es.appbitacora.app.datos

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonPrimitive
import java.math.BigDecimal
import java.math.RoundingMode
import java.text.DecimalFormat
import java.text.DecimalFormatSymbols
import java.util.Locale
import kotlin.math.abs

// ModelosFinanzas.swift: lo que devuelve finanzas-puente.js para pintar. Son cifras ya calculadas, solo para enseñarlas.

@Serializable
data class FilaMov(val id: String, val fecha: String = "", val dia: String = "", val tipo: String = "", val titulo: String = "", val pendiente: Boolean = false,
                   val meta: String = "", val importe: Double = 0.0, val futuro: Boolean = false, val neutro: Boolean = false, val revisar: Boolean = false,
                   val icono: String = "", val color: String = "")

@Serializable data class Incidencia(val nota: String = "", val motivo: String = "")
@Serializable data class PorAjustar(val n: Int = 0, val incidencias: List<Incidencia> = emptyList())

@Serializable
data class GraficaFin(val rango: String = "6m", val rangos: List<Rango> = emptyList(), val ver: String = "patrimonio", val vistas: List<Vista> = emptyList(), val sub: String = "",
                      val total: Double = 0.0, val cambio: Double = 0.0, val periodo: String = "", val serie: List<List<JsonPrimitive>> = emptyList()) {
    @Serializable data class Rango(val key: String, val corto: String)
    @Serializable data class Vista(val id: String, val nombre: String)

    fun fecha(i: Int) = serie[i][0].content
    fun valor(i: Int) = serie[i][1].content.toDoubleOrNull() ?: 0.0
}

@Serializable
data class ModeloCuentas(val grafica: GraficaFin = GraficaFin(), val porAjustar: PorAjustar = PorAjustar(), val avisosPresupuesto: List<AvisoPresupuesto> = emptyList(),
                         val detectadas: Detectadas = Detectadas(), val ritmo: Ritmo? = null, val cuentas: List<Cuenta> = emptyList(), val cargos: Cargos = Cargos(),
                         val patrimonio: Patrimonio? = null) {
    @Serializable data class AvisoPresupuesto(val nombre: String, val pct: Int = 0, val queda: Double = 0.0, val dias: Int = 0)
    @Serializable data class Detectadas(val siguenCobrando: List<Sigue> = emptyList(), val propuestas: List<Propuesta> = emptyList())
    @Serializable data class Sigue(val id: String, val titulo: String = "", val desde: String = "", val n: Int = 0, val importe: Double = 0.0, val fecha: String = "")
    @Serializable data class Propuesta(val clave: String, val nombre: String = "", val importe: Double = 0.0, val dia: Int = 0, val meses: Int = 0)
    @Serializable data class Ritmo(val gasto: Double = 0.0, val antes: Double = 0.0, val dif: Double = 0.0, val dia: Int = 0, val mesPasado: String = "", val previsto: Double? = null)
    @Serializable data class Cuenta(val id: String, val nombre: String = "", val saldo: Double = 0.0, val cambio60: Double = 0.0)
    @Serializable data class Cargos(val total: Double = 0.0, val lista: List<Cargo> = emptyList())
    @Serializable data class Cargo(val id: String, val titulo: String = "", val importe: Double = 0.0, val cuando: String = "")
    @Serializable data class Patrimonio(val total: Double = 0.0, val liquido: Double = 0.0, val apartado: Double = 0.0, val dentro: Double = 0.0, val fuera: Double = 0.0,
                                        val ahorro: List<Ahorro> = emptyList(), val inversiones: List<Inversion> = emptyList())
    @Serializable data class Ahorro(val nombre: String = "", val valor: Double = 0.0)
    @Serializable data class Inversion(val id: String, val nombre: String = "", val valor: Double = 0.0, val ganancia: Double = 0.0, val pct: Double? = null, val etiquetas: String = "")
}

@Serializable
data class ModeloPlanificacion(val ingresos: Double = 0.0, val categorias: List<Categoria> = emptyList(), val otros: List<Otro> = emptyList()) {
    @Serializable data class Categoria(val id: String, val nombre: String = "", val planned: Double = 0.0, val spent: Double = 0.0, val available: Double = 0.0, val refunded: Double = 0.0,
                                       val lastMonth: Double = 0.0, val percentage: Double = 0.0, val status: String = "", val estado: String = "", val color: String = "", val icono: String = "")
    @Serializable data class Otro(val label: String = "", val amount: Double = 0.0)
}

@Serializable
data class ModeloBusqueda(val total: Int = 0, val vacio: String = "", val cuentas: List<OpcionFin> = emptyList(), val categorias: List<OpcionFin> = emptyList(), val grupos: List<Grupo> = emptyList()) {
    @Serializable data class Grupo(val mes: String, val titulo: String = "", val neto: Double = 0.0, val filas: List<FilaMov> = emptyList(), val mas: Int = 0)
}

@Serializable
data class OpcionFin(val id: String, val nombre: String = "", val tipo: String = "", val icono: String = "other", val color: String = "")

@Serializable
data class ModeloResumen(val esteMes: Mes = Mes(), val mesAnterior: Mes = Mes(), val ahorro: Ahorro = Ahorro(), val objetivo: Objetivo = Objetivo(),
                         val suscripciones: List<Suscripcion> = emptyList(), val prevision: Prevision = Prevision()) {
    @Serializable data class Mes(val nombre: String = "", val entra: Double = 0.0, val sale: Double = 0.0, val sueldo: Double = 0.0, val falta: Double = 0.0)
    @Serializable data class Ahorro(val meses: List<MesAhorro> = emptyList(), val media: Double? = null, val enCurso: MesAhorro = MesAhorro())
    @Serializable data class MesAhorro(val nombre: String = "", val anio: Int = 0, val tasa: Double? = null)
    @Serializable data class Objetivo(val actual: Double = 0.0, val ritmo: Double = 0.0, val objetivo: Double = 0.0, val mesesHasta: Int? = null, val conseguido: Boolean = false)
    @Serializable data class Suscripcion(val id: String, val titulo: String = "", val importe: Double = 0.0, val alMes: Double? = null, val dia: Int = 0, val faltan: Int = 0, val cuando: String = "")
    @Serializable data class Prevision(val fin: Double = 0.0, val ultimoDia: Int = 0, val fijos: Double = 0.0, val programados: Double = 0.0, val planes: Double = 0.0, val variable: Double = 0.0,
                                       val porEntrar: Double = 0.0, val colchon: Double? = null, val top: String = "")
}

@Serializable
data class ModeloGestor(val activas: List<ModeloResumen.Suscripcion> = emptyList(), val deBaja: List<Baja> = emptyList()) {
    @Serializable data class Baja(val id: String, val titulo: String = "", val importe: Double = 0.0, val desde: String = "")
}

/// Un movimiento a medio escribir: lo da `movimientoDatos` y vuelve en `guardarMovimiento`.
@Serializable
data class BorradorMovimiento(val id: String = "", val existe: Boolean = false, val tipo: String = "expense", val fecha: String = "", val importe: String = "", val cuenta: String = "",
                              val destino: String = "", val categoria: String = "", val nota: String = "", val viaje: Boolean = false, val viajeId: String = "", val ahorro: Boolean = false,
                              val inversion: String = "", val hora: String = "", val ajuste: Boolean = false, val categoriaAuto: Boolean = false, val pendiente: Boolean = false, val banco: String = "",
                              val cuentas: List<OpcionFin> = emptyList(), val categorias: List<OpcionFin> = emptyList(), val viajes: List<OpcionFin> = emptyList(),
                              val inversiones: List<OpcionFin> = emptyList()) {
    /// financeProEsInversion: la categoría de inversión, o una que se llame «Inversiones».
    val esInversion: Boolean get() = tipo != "transfer" && (categoria == "cat_inversion_gasto" || categoria == "cat_inversion_ing" ||
        categorias.firstOrNull { it.id == categoria }?.nombre.orEmpty().trim().lowercase() == "inversiones")
}

object CifraFin {
    private val simbolos = DecimalFormatSymbols(Locale.ROOT).apply { groupingSeparator = '.'; decimalSeparator = ',' }

    /// 1234.5 → «1.234,50 €». Con `signo`, el más o el menos siempre delante.
    fun texto(v: Double, signo: Boolean = false): String {
        val n = BigDecimal.valueOf(v).setScale(2, RoundingMode.HALF_UP)
        // En español, el punto de los millares va desde 10.000 (como la web).
        val patron = if (n.abs() >= BigDecimal(10_000)) "#,##0.00" else "0.00"
        val cifra = DecimalFormat(patron, simbolos).format(n.abs())
        return (if (n.signum() < 0) "−" else if (signo && n.signum() > 0) "+" else "") + cifra + "\u00a0€"
    }

    fun porcentaje(v: Double, signo: Boolean = false): String =
        (if (v <= -0.05) "−" else if (signo && v >= 0.05) "+" else "") + DecimalFormat("0.#", simbolos).format(BigDecimal.valueOf(abs(v)).setScale(1, RoundingMode.HALF_UP)) + "\u00a0%"
}

/// Lo que se ve antes de importar un extracto (vistaImport, finanzas-puente.js).
@Serializable
data class VistaImportacion(val cuenta: String = "", val cuentaDetectada: Boolean = false, val confirmada: Boolean = false, val cuentas: List<Cuenta> = emptyList(), val nuevas: Int = 0, val ya: Int = 0, val fuera: Int = 0,
                            val total: Int = 0, val filas: List<Fila> = emptyList(), val conSaldo: Boolean = false, val formato: Formato = Formato(), val repetido: String = "") {
    @Serializable data class Cuenta(val id: String, val nombre: String = "")
    @Serializable data class Fila(val fila: Int, val dia: String = "", val concepto: String = "", val importe: Double? = null, val fuera: String = "", val ya: Boolean = false, val marcada: Boolean = false, val posible: String = "", val bloqueada: Boolean = false)
    @Serializable data class Formato(val fechas: String = "", val decimal: String = "", val dudaFechas: Boolean = false, val dudaDecimal: Boolean = false, val preguntaFechas: Boolean = false, val preguntaDecimal: Boolean = false)

    val nombreCuenta: String get() = cuentas.firstOrNull { it.id == cuenta }?.nombre ?: cuenta
    val lista: Boolean get() = confirmada && !formato.dudaFechas && !formato.dudaDecimal
    val boton: String get() = when {
        !confirmada -> "elige la cuenta primero."
        !lista -> "elige el formato primero."
        nuevas == 0 -> "comprobar el saldo con el extracto."
        else -> "importar $nuevas ${if (nuevas == 1) "movimiento" else "movimientos"}."
    }
}

@Serializable
data class ResultadoImportacion(val nuevos: Int = 0, val texto: String = "", val quitados: Int = 0, val cuadre: Cuadre? = null) {
    @Serializable data class Sobra(val id: String, val dia: String = "", val concepto: String = "", val tipo: String = "", val importe: Double = 0.0, val marcado: Boolean = false)
    @Serializable data class Falta(val dia: String = "", val concepto: String = "", val importe: Double = 0.0)
    @Serializable data class Detalle(val desde: String = "", val hasta: String = "", val sobran: List<Sobra> = emptyList(), val faltan: List<Falta> = emptyList())
    @Serializable data class Cuadre(val cuadra: Boolean = false, val esperado: Double = 0.0, val actual: Double = 0.0, val diff: Double = 0.0, val retenido: Double = 0.0, val saldoBanco: Double? = null, val cuenta: String = "", val detalle: Detalle? = null)
}

/// Cómo estaba Finanzas antes de la última importación, para poder deshacerla.
@Serializable
data class FotoImportacion(val cuando: Long, val texto: String, val foto: String)
