package es.appbitacora.app.pantallas.finanzas

import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import es.appbitacora.app.datos.BorradorMovimiento
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.Ids
import es.appbitacora.app.datos.OpcionFin
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.CampoTexto
import es.appbitacora.app.diseno.Chips
import es.appbitacora.app.diseno.Confirmar
import es.appbitacora.app.diseno.ElegirFecha
import es.appbitacora.app.diseno.Enlace
import es.appbitacora.app.diseno.EstadoVacio
import es.appbitacora.app.diseno.EtiquetaSeccion
import es.appbitacora.app.diseno.FilaValor
import es.appbitacora.app.diseno.Hoja
import es.appbitacora.app.diseno.IconoCategoria
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.Segmento
import es.appbitacora.app.diseno.Separador
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.nucleo.MotorFinanzas.Companion.llamada
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

class MovimientoAbierto(val id: String?, val tipo: String)

// EditorMovimientoView.swift. El borrador lo da el motor y vuelve a él: las reglas al guardar son las de la web.
@Composable
fun EditorMovimiento(a: MovimientoAbierto, doc: DocumentoBitacora, s: ServicioFinanzas, cerrarHoja: () -> Unit) {
    val inicio = remember { doc }
    val nuevoId = remember { Ids.nuevo("ptx") }
    val leido = leerFinanzas(s.motor, inicio, llamada("movimientoDatos", a.id ?: "", a.tipo), BorradorMovimiento.serializer(), conUltima = false)
    var inicial by remember { mutableStateOf<BorradorMovimiento?>(null) }
    var b by remember { mutableStateOf<BorradorMovimiento?>(null) }
    LaunchedEffect(leido.valor) {
        val v = leido.valor
        if (b == null && v != null) v.copy(id = a.id ?: nuevoId).let { inicial = it; b = it }
    }
    var descartar by remember { mutableStateOf(false) }
    var borrando by remember { mutableStateOf(false) }
    var ocupado by remember { mutableStateOf(false) }
    val alcance = rememberCoroutineScope()
    val foco = remember { FocusRequester() }

    Hoja(cerrarHoja, intentarCerrar = { if (b != inicial) { descartar = true; false } else true }) { cerrar ->
        fun hacer(l: String) {
            if (ocupado) return
            ocupado = true
            alcance.launch { if (s.cambiar(l) != null) cerrar() else ocupado = false }
        }
        val m = b
        Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(horizontal = Medida.margen), verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
            Text(if (a.id == null) "nuevo movimiento." else "movimiento.", style = Letra.titulo, color = Lienzo.tinta, modifier = Modifier.semantics { heading() })
            if (m == null) Box(Modifier.tarjeta()) { EstadoVacio(leido.error ?: "un momento…", "finanzas") }
            else {
                Formulario(m, foco) { b = it }
                if (m.existe) Enlace("borrar movimiento.", Lienzo.negativo) { borrando = true }
            }
        }
        if (m != null) Box(Modifier.padding(horizontal = Medida.margen, vertical = Medida.s)) {
            BotonCapsula("guardar.", ancho = true, activo = !ocupado && m.importe.isNotBlank()) {
                hacer(llamada("guardarMovimiento", JsonFinanzas.encodeToString(BorradorMovimiento.serializer(),
                    m.copy(cuentas = emptyList(), categorias = emptyList(), viajes = emptyList(), inversiones = emptyList()))))
            }
        }
        if (descartar) Confirmar("¿descartar los cambios?", si = "descartar.", no = "seguir.", alCancelar = { descartar = false }) { descartar = false; cerrar() }
        if (borrando) Confirmar("¿borrar este movimiento?", "el saldo de la cuenta cambia al momento.", si = "borrar.", alCancelar = { borrando = false }) {
            borrando = false
            hacer(llamada("borrarMovimiento", a.id ?: ""))
        }
    }
    if (a.id == null && b != null) LaunchedEffect(Unit) { delay(250); runCatching { foco.requestFocus() } }
}

@Composable
private fun Formulario(m: BorradorMovimiento, foco: FocusRequester, poner: (BorradorMovimiento) -> Unit) {
    var fecha by remember { mutableStateOf(false) }
    val traspaso = m.tipo == "transfer"
    // Una categoría de gasto no vale para un ingreso.
    Segmento(listOf("expense" to "gasto.", "income" to "ingreso.", "transfer" to "traspaso."), m.tipo) { if (it != m.tipo) poner(m.copy(tipo = it, categoria = "", inversion = "")) }
    Row(Modifier.tarjeta(relleno = Medida.l), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
        val tinta = if (m.tipo == "income") Lienzo.positivo else Lienzo.tinta
        CampoTexto(m.importe, { v -> if (v.length <= 14 && v.all { it.isDigit() || it in ".,-" }) poner(m.copy(importe = v)) }, "0,00",
            Modifier.width(IntrinsicSize.Min).focusRequester(foco), Letra.cifraCentro, tinta = tinta, teclado = KeyboardOptions(keyboardType = KeyboardType.Decimal))
        Text(" €", style = Letra.cifraCentro, color = Lienzo.tintaTerciaria)
    }
    Column(Modifier.tarjeta(relleno = Medida.s).animateContentSize(), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
        val d = Fechas.desdeIso(m.fecha) ?: Fechas.dia()
        FilaValor("fecha.", if (d == Fechas.dia()) "hoy" else "${d.dayOfMonth} ${Fechas.meses[d.monthValue - 1].take(3)} ${d.year}") { fecha = true }
        Separador()
        EtiquetaSeccion(if (traspaso) "de qué cuenta." else "cuenta.")
        Chips(m.cuentas.map { it.id to it.nombre.lowercase() + "." }, m.cuenta) { poner(m.copy(cuenta = it, destino = if (m.destino == it) "" else m.destino)) }
        if (traspaso) {
            EtiquetaSeccion("a qué cuenta.")
            Chips(m.cuentas.filter { it.id != m.cuenta }.map { it.id to it.nombre.lowercase() + "." }, m.destino) { poner(m.copy(destino = it)) }
        } else if (!m.ahorro && !m.ajuste && m.esInversion && m.inversiones.size > 1) {
            EtiquetaSeccion("a qué inversión.")
            Chips(listOf("" to "sin elegir.") + m.inversiones.map { it.id to it.nombre.lowercase() + "." }, m.inversion) { poner(m.copy(inversion = it)) }
        }
    }
    Column(Modifier.tarjeta(relleno = Medida.s)) {
        CampoTexto(m.nota, { poner(m.copy(nota = it.take(300))) }, "nota, si quieres.", lineas = 4)
        if (m.banco.isNotEmpty() && m.banco != m.nota) Text("en el banco: ${m.banco}.", style = Letra.pie, color = Lienzo.tintaSecundaria)
        if (m.pendiente) Text("pendiente: el banco todavía no lo ha completado.", style = Letra.pie, color = Lienzo.tintaSecundaria)
    }
    if (!traspaso && !m.ahorro && !m.ajuste) Column(Modifier.tarjeta(relleno = Medida.s), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
        EtiquetaSeccion("categoría.")
        Categorias(m.categorias.filter { it.tipo == m.tipo }, m.categoria) { poner(m.copy(categoria = it, categoriaAuto = false)) }
        if (m.categoriaAuto) Text("puesta por bitácora, porque la llevan tus movimientos parecidos. al guardar queda confirmada.", style = Letra.pie, color = Lienzo.tintaSecundaria)
    }
    if (!traspaso) Column(Modifier.tarjeta(relleno = Medida.s).animateContentSize(), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
        if (m.tipo == "expense") {
            Interruptor("gasto de viaje.", "cuenta como gasto, pero no entra en los presupuestos ni en el ritmo del mes.", m.viaje) { poner(m.copy(viaje = it)) }
            if (m.viaje && m.viajes.isNotEmpty()) Chips(listOf("" to "sin uno concreto.") + m.viajes.map { it.id to it.nombre }, m.viajeId) { poner(m.copy(viajeId = it)) }
            Separador()
        }
        if (m.tipo == "income") Interruptor("viene de mis ahorros.", "sube el saldo, pero no cuenta como ingreso.", m.ahorro) { poner(m.copy(ahorro = it)) }
        else Interruptor("va a mis ahorros.", "baja el saldo, pero no cuenta como gasto.", m.ahorro) { poner(m.copy(ahorro = it)) }
    }
    if (fecha) ElegirFecha(Fechas.desdeIso(m.fecha) ?: Fechas.dia(), { fecha = false }) { fecha = false; poner(m.copy(fecha = it.toString())) }
}

/// Todas a la vista, cada una con su icono (SelectorCategoria).
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Categorias(opciones: List<OpcionFin>, elegida: String, elegir: (String) -> Unit) {
    FlowRow(Modifier.fillMaxWidth(), maxItemsInEachRow = 3, horizontalArrangement = Arrangement.spacedBy(Medida.xs), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
        val todas = listOf(OpcionFin("", "sin categoría.")) + opciones
        todas.forEach { o ->
            val on = o.id == elegida
            Column(Modifier.weight(1f).clip(RoundedCornerShape(Medida.radioControl)).background(if (on) Lienzo.oscuro else Lienzo.sutil).pulsable(0.95f) { elegir(o.id) }
                .semantics { selected = on }.defaultMinSize(minHeight = 72.dp).padding(horizontal = 6.dp, vertical = Medida.xs),
                horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Box(Modifier.clip(RoundedCornerShape(9.dp)).background(if (on) Lienzo.sobreOscuro else Lienzo.tarjeta)) { IconoCategoria(if (o.id.isEmpty()) "other" else o.icono, o.color, 30.dp) }
                Text(o.nombre.lowercase(), style = Letra.etiqueta, color = if (on) Lienzo.sobreOscuro else Lienzo.tinta, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
        // La última fila, con el mismo ancho por casilla que las demás.
        repeat((3 - todas.size % 3) % 3) { Box(Modifier.weight(1f)) }
    }
}

@Composable
fun Interruptor(titulo: String, detalle: String?, puesto: Boolean, poner: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth().defaultMinSize(minHeight = Medida.toque), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
        Column(Modifier.weight(1f)) {
            Text(titulo, style = Letra.cuerpoFuerte, color = Lienzo.tinta)
            if (detalle != null) Text(detalle, style = Letra.pie, color = Lienzo.tintaSecundaria)
        }
        Switch(puesto, poner, Modifier.semantics { contentDescription = titulo }, colors = SwitchDefaults.colors(checkedTrackColor = Lienzo.naranja, checkedThumbColor = Lienzo.sobreNaranja,
            uncheckedTrackColor = Lienzo.sutil, uncheckedThumbColor = Lienzo.tintaTerciaria, uncheckedBorderColor = Lienzo.filoFuerte))
    }
}
