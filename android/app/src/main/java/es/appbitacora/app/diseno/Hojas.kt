package es.appbitacora.app.diseno

import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.systemBars
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.DatePickerDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.ModalBottomSheetProperties
import androidx.compose.material3.SheetValue
import androidx.compose.material3.Text
import androidx.compose.material3.TimePicker
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset

/// La hoja que sube desde abajo. `intentarCerrar` puede negarse (cambios sin guardar); el `cerrar` que recibe el contenido
/// cierra siempre, bajando antes la hoja.
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun Hoja(alCerrar: () -> Unit, intentarCerrar: () -> Boolean = { true }, color: Color = Lienzo.fondo, tirador: Color = Lienzo.filoFuerte,
         contenido: @Composable ColumnScope.(cerrar: () -> Unit) -> Unit) {
    val puede by rememberUpdatedState(intentarCerrar)
    val forzado = remember { booleanArrayOf(false) }
    // Si lo de debajo se queda con el foco, el teclado vuelve a salir al cerrar la hoja.
    val focoDebajo = LocalFocusManager.current
    LaunchedEffect(Unit) { focoDebajo.clearFocus() }
    val alcance = rememberCoroutineScope()
    val estado = rememberModalBottomSheetState(skipPartiallyExpanded = true, confirmValueChange = { it != SheetValue.Hidden || forzado[0] || puede() })
    val cerrar: () -> Unit = {
        forzado[0] = true
        alcance.launch { estado.hide() }.invokeOnCompletion { alCerrar() }
    }
    // Alta como mucho hasta la barra de estado: con el teclado fuera, el título quedaba debajo de la hora.
    val densidad = LocalDensity.current
    val barras = WindowInsets.systemBars
    val alto = LocalWindowInfo.current.containerSize.height - barras.getTop(densidad) - with(densidad) { (4.dp + Medida.s * 3).roundToPx() }
    ModalBottomSheet(
        onDismissRequest = alCerrar,
        sheetState = estado,
        shape = RoundedCornerShape(topStart = Medida.radioModal, topEnd = Medida.radioModal),
        containerColor = color,
        scrimColor = Lienzo.velo,
        // El hueco de la barra va dentro del alto máximo; el del teclado ya lo descuenta Material del sitio de la hoja.
        contentWindowInsets = { WindowInsets(0, 0, 0, 0) },
        // Material, con «atrás», cierra aunque se le diga que no: se atiende aquí abajo.
        properties = ModalBottomSheetProperties(shouldDismissOnBackPress = false),
        dragHandle = { Box(Modifier.padding(vertical = Medida.s).width(36.dp).height(4.dp).clip(CircleShape).background(tirador)) },
    ) {
        // Se lee aquí dentro: la hoja es otra ventana y el teclado solo cuenta en ella.
        val teclado = WindowInsets.ime
        BackHandler { if (puede()) cerrar() }
        Column(
            Modifier.fillMaxWidth().layout { medible, c ->
                val p = medible.measure(c.copy(minHeight = 0, maxHeight = minOf(c.maxHeight, (alto - teclado.getBottom(this)).coerceAtLeast(0))))
                layout(p.width, p.height) { p.place(0, 0) }
            }.navigationBarsPadding().imePadding(),
        ) { contenido(cerrar) }
    }
}

/// Fila de chips elegibles: el elegido en negro, los demás en gris.
@Composable
fun <T> Chips(opciones: List<Pair<T, String>>, elegido: T, modifier: Modifier = Modifier, elegir: (T) -> Unit) {
    Row(modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
        opciones.forEach { (v, texto) ->
            val on = v == elegido
            Box(
                Modifier.defaultMinSize(minHeight = Medida.alturaPastilla).clip(RoundedCornerShape(Medida.radioIcono))
                    .background(if (on) Lienzo.oscuro else Lienzo.sutil)
                    .pulsable(0.95f) { elegir(v) }.semantics { selected = on }.padding(horizontal = 14.dp),
                contentAlignment = Alignment.Center,
            ) { Text(texto, style = Letra.pieFuerte, color = if (on) Lienzo.sobreOscuro else Lienzo.tinta, maxLines = 1) }
        }
    }
}

/// Como `Chips`, con varios elegidos a la vez.
@Composable
fun <T> ChipsVarios(opciones: List<Pair<T, String>>, elegidos: Set<T>, tocar: (T) -> Unit) {
    Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
        opciones.forEach { (v, texto) ->
            val on = v in elegidos
            Box(
                Modifier.defaultMinSize(minHeight = Medida.alturaPastilla).clip(RoundedCornerShape(Medida.radioIcono))
                    .background(if (on) Lienzo.oscuro else Lienzo.sutil)
                    .pulsable(0.95f) { tocar(v) }.semantics { selected = on }.padding(horizontal = 14.dp),
                contentAlignment = Alignment.Center,
            ) { Text(texto, style = Letra.pieFuerte, color = if (on) Lienzo.sobreOscuro else Lienzo.tinta, maxLines = 1) }
        }
    }
}

/// Un carril con la elegida encima («por hacer / hechas / sin día»).
@Composable
fun <T> Segmento(opciones: List<Pair<T, String>>, elegido: T, elegir: (T) -> Unit) {
    // En oscuro la tarjeta es más oscura que el carril: la elegida se aclara para que destaque.
    val elegida = if (LocalLienzo.current.esOscuro) Lienzo.filoFuerte else Lienzo.tarjeta
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Lienzo.sutil).padding(3.dp)) {
        opciones.forEach { (v, texto) ->
            val on = v == elegido
            Box(
                Modifier.weight(1f).height(36.dp).clip(RoundedCornerShape(9.dp)).background(if (on) elegida else Color.Transparent)
                    .pulsable(0.97f) { elegir(v) }.semantics { selected = on },
                contentAlignment = Alignment.Center,
            ) { Text(texto, style = Letra.pieFuerte, color = if (on) Lienzo.tinta else Lienzo.tintaSecundaria, maxLines = 1) }
        }
    }
}

/// Los campos de texto con el cursor puesto: sin ninguno, el teclado sobra (Armazon lo esconde).
object CamposConFoco { var cuantos by mutableIntStateOf(0); internal set }

/// Un campo de texto sin caja, para dentro de una tarjeta.
@Composable
fun CampoTexto(valor: String, cambiar: (String) -> Unit, pista: String, modifier: Modifier = Modifier, estilo: TextStyle = Letra.cuerpo,
               lineas: Int = 1, tinta: Color = Lienzo.tinta, tintaPista: Color = Lienzo.tintaTerciaria,
               teclado: KeyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences), acciones: KeyboardActions = KeyboardActions.Default, etiqueta: String = pista) {
    var conFoco by remember { mutableStateOf(false) }
    if (conFoco) DisposableEffect(Unit) { CamposConFoco.cuantos++; onDispose { CamposConFoco.cuantos-- } }
    BasicTextField(
        value = valor, onValueChange = cambiar, singleLine = lineas == 1, maxLines = lineas,
        textStyle = estilo.copy(color = tinta), cursorBrush = SolidColor(if (tinta == Lienzo.tinta) Lienzo.naranja else tinta),
        keyboardOptions = teclado, keyboardActions = acciones,
        modifier = modifier.fillMaxWidth().onFocusChanged { conFoco = it.isFocused }.semantics { contentDescription = etiqueta },
        decorationBox = { interior ->
            Box(Modifier.fillMaxWidth().defaultMinSize(minHeight = Medida.toque), contentAlignment = if (estilo.textAlign == TextAlign.End) Alignment.CenterEnd else Alignment.CenterStart) {
                if (valor.isEmpty()) Text(pista, style = estilo, color = tintaPista)
                interior()
            }
        },
    )
}

@Composable
fun Confirmar(titulo: String, texto: String? = null, si: String, no: String = "cancelar.", alCancelar: () -> Unit, alConfirmar: () -> Unit) {
    AlertDialog(
        onDismissRequest = alCancelar,
        containerColor = Lienzo.tarjeta,
        title = { Text(titulo, style = Letra.tituloTarjeta, color = Lienzo.tinta) },
        text = texto?.let { { Text(it, style = Letra.cuerpo, color = Lienzo.tintaSecundaria) } },
        confirmButton = { Enlace(si, Lienzo.negativo, alConfirmar) },
        dismissButton = { Enlace(no, alTocar = alCancelar) },
    )
}

@Composable
fun Enlace(texto: String, color: Color = Lienzo.tinta, alTocar: () -> Unit) {
    Box(Modifier.defaultMinSize(minHeight = Medida.toque).pulsable(0.95f, alTocar = alTocar).padding(horizontal = Medida.xs), contentAlignment = Alignment.Center) {
        Text(texto, style = Letra.boton, color = color)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ElegirFecha(inicial: LocalDate, alCancelar: () -> Unit, elegir: (LocalDate) -> Unit) {
    val estado = rememberDatePickerState(initialSelectedDateMillis = inicial.atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli())
    val colores = DatePickerDefaults.colors(containerColor = Lienzo.tarjeta)
    DatePickerDialog(
        onDismissRequest = alCancelar,
        colors = colores,
        confirmButton = {
            Enlace("elegir.") { estado.selectedDateMillis?.let { elegir(Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate()) } ?: alCancelar() }
        },
        dismissButton = { Enlace("cancelar.", Lienzo.tintaSecundaria, alCancelar) },
    ) { DatePicker(estado, colors = colores, title = null, showModeToggle = false) }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ElegirHora(inicial: String?, alCancelar: () -> Unit, elegir: (String) -> Unit) {
    val p = inicial?.split(":")?.mapNotNull { it.toIntOrNull() }
    val estado = rememberTimePickerState(p?.getOrNull(0)?.coerceIn(0, 23) ?: 9, p?.getOrNull(1)?.coerceIn(0, 59) ?: 0, is24Hour = true)
    AlertDialog(
        onDismissRequest = alCancelar,
        containerColor = Lienzo.tarjeta,
        text = { TimePicker(estado) },
        confirmButton = { Enlace("elegir.") { elegir("%02d:%02d".format(java.util.Locale.ROOT, estado.hour, estado.minute)) } },
        dismissButton = { Enlace("cancelar.", Lienzo.tintaSecundaria, alCancelar) },
    )
}

/// Una fila de ajuste: rótulo y, a la derecha, su valor; se toca entera.
@Composable
fun FilaValor(rotulo: String, valor: String, quitar: (() -> Unit)? = null, alTocar: () -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Row(Modifier.weight(1f).defaultMinSize(minHeight = Medida.toque).pulsable(0.98f, alTocar = alTocar), verticalAlignment = Alignment.CenterVertically) {
            Text(rotulo, style = Letra.cuerpo, color = Lienzo.tinta, modifier = Modifier.weight(1f))
            Text(valor, style = Letra.cuerpoFuerte, color = Lienzo.naranjaProfundo)
        }
        if (quitar != null) {
            Box(Modifier.width(Medida.toque).height(Medida.toque).pulsable(0.85f, alTocar = quitar).semantics { contentDescription = "quitar $rotulo" },
                contentAlignment = Alignment.Center) { Icono("cerrar", Lienzo.tintaTerciaria, tamano = 14.dp) }
        }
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
