package es.appbitacora.app.pantallas

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleResumeEffect
import es.appbitacora.app.datos.CategoriaEvento
import es.appbitacora.app.datos.EventoDia
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.TareaPlan
import es.appbitacora.app.diseno.CasillaMarcar
import es.appbitacora.app.diseno.Icono
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.Puntito
import es.appbitacora.app.diseno.TipoPunto
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.diseno.tarjetaTipo
import kotlinx.coroutines.delay
import java.time.LocalDate
import java.time.ZonedDateTime

// PiezasInicio.swift: FilaTareaInicio y FilaEventoInicio. Las usan Inicio y Calendario.

/// Una tarea: la casilla solo marca; tocar el resto la abre y mantener pulsado enseña `menu`.
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun FilaTarea(titulo: String, hecha: Boolean, modifier: Modifier = Modifier, hora: String? = null, notas: String = "", arrastrada: Boolean = false,
              prioridad: String? = null, plazo: Pair<String, Boolean>? = null, subtareas: String? = null,
              abrir: (() -> Unit)? = null, menu: (@Composable (cerrar: () -> Unit) -> Unit)? = null, marcar: () -> Unit) {
    var conMenu by remember { mutableStateOf(false) }
    val vibrar = LocalHapticFeedback.current
    Box(modifier) {
        Row(Modifier.fillMaxWidth().padding(end = Medida.xs), verticalAlignment = Alignment.CenterVertically) {
            CasillaMarcar(hecha, titulo, marcar)
            Row(
                Modifier.weight(1f).then(if (abrir == null) Modifier else Modifier.combinedClickable(
                    remember { MutableInteractionSource() }, indication = null,
                    onLongClickLabel = if (menu == null) null else "acciones",
                    onLongClick = if (menu == null) null else ({ vibrar.performHapticFeedback(HapticFeedbackType.LongPress); conMenu = true }),
                    onClick = abrir,
                )),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(Modifier.weight(1f).defaultMinSize(minHeight = Medida.toque).padding(vertical = 4.dp), verticalArrangement = Arrangement.Center) {
                    val texto = buildAnnotatedString {
                        // La prioridad va por peso, sin color: alta en negrita, media en seminegrita y baja en gris.
                        if (prioridad != null && !hecha) {
                            withStyle(SpanStyle(fontWeight = if (prioridad == "alta") FontWeight.Bold else if (prioridad == "media") FontWeight.SemiBold else FontWeight.Normal,
                                color = if (prioridad == "alta") Lienzo.tinta else Lienzo.tintaSecundaria)) { append("$prioridad. ") }
                        }
                        append(titulo)
                    }
                    Text(texto, style = Letra.cuerpoFuerte, color = if (hecha) Lienzo.tintaTerciaria else Lienzo.tinta, maxLines = 3,
                        overflow = TextOverflow.Ellipsis, textDecoration = if (hecha) TextDecoration.LineThrough else null)
                    val detalle = listOfNotNull(if (arrastrada && !hecha) "de antes" else null, plazo?.first, subtareas, notas.ifEmpty { null }).joinToString(", ")
                    if (detalle.isNotEmpty()) {
                        Text(detalle, style = Letra.pie, maxLines = 1, overflow = TextOverflow.Ellipsis,
                            color = if (plazo?.second == true) Lienzo.negativo else if (arrastrada && !hecha) Lienzo.naranjaProfundo else Lienzo.tintaSecundaria)
                    }
                }
                Spacer(Modifier.width(Medida.xs))
                if (hora != null) Text(hora, style = Letra.hora, color = Lienzo.tintaSecundaria)
            }
        }
        if (menu != null) {
            DropdownMenu(conMenu, { conMenu = false }, containerColor = Lienzo.tarjeta, shape = RoundedCornerShape(Medida.radioFila)) { menu { conMenu = false } }
        }
    }
}

/// Suelta, en su propia tarjeta blanca (Inicio y Calendario).
@Composable
fun FilaTareaTarjeta(t: TareaPlan, hoy: LocalDate, abrir: (TareaPlan) -> Unit, marcar: (TareaPlan) -> Unit) {
    FilaTarea(t.titulo, t.hecha, Modifier.tarjeta(relleno = Medida.xxs, radio = Medida.radioFila), t.hora, t.notas, t.arrastrada, t.prioridad,
        t.plazo(hoy), cuentaSub(t), { abrir(t) }) { marcar(t) }
}

fun cuentaSub(t: TareaPlan): String? = if (t.subtareas.isEmpty()) null else "${t.subHechas}/${t.subtareas.size}"

@Composable
fun OpcionMenu(texto: String, color: Color = Lienzo.tinta, icono: String? = null, alTocar: () -> Unit) {
    DropdownMenuItem(text = { Text(texto, style = Letra.cuerpo, color = color) }, onClick = alTocar,
        trailingIcon = icono?.let { { Icono(it, color, tamano = 16.dp) } })
}

/// La hora de Madrid, al día mientras la pantalla está puesta.
@Composable
fun recordarAhora(): ZonedDateTime {
    var ahora by remember { mutableStateOf(Fechas.ahora()) }
    LifecycleResumeEffect(Unit) { ahora = Fechas.ahora(); onPauseOrDispose { } }
    LaunchedEffect(Unit) { while (true) { delay(30_000); ahora = Fechas.ahora() } }
    return ahora
}

/// Un evento: con categoría, su símbolo en el color del tipo; sin ella, el puntito. Tarjeta rellena del pastel del tipo.
@Composable
fun FilaEvento(evento: EventoDia, suave: Boolean = false, abrir: () -> Unit) {
    val tipo = if (suave) TipoPunto.OTRO else TipoPunto.de(evento.tipo)
    val tinta = tipo.tintaRelleno
    val simbolo = CategoriaEvento.imagenFila(evento.tipoEvento)
    Row(
        Modifier.pulsable(0.98f, alTocar = abrir).tarjetaTipo(tipo, relleno = Medida.xxs, radio = Medida.radioFila).padding(end = Medida.s - Medida.xxs),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(Medida.toque), contentAlignment = Alignment.Center) {
            Box(
                Modifier.size(Medida.iconoPequeno)
                    .clip(RoundedCornerShape(Medida.concentrico(16f, 8f)))
                    .background(if (tipo.relleno == null) Color.Transparent else Lienzo.sobreRelleno),
                contentAlignment = Alignment.Center,
            ) {
                val color = if (suave) Lienzo.tintaTerciaria else TipoPunto.de(evento.tipo).color
                if (simbolo != null) {
                    Icon(painterResource(simbolo), contentDescription = CategoriaEvento.nombre(evento.tipoEvento), tint = color,
                        modifier = Modifier.size(14.dp))
                } else {
                    Puntito(color, 8.dp)
                }
            }
        }
        Column(Modifier.weight(1f).defaultMinSize(minHeight = Medida.toque).padding(vertical = 4.dp), verticalArrangement = Arrangement.Center) {
            Text(evento.titulo, style = Letra.cuerpoFuerte, color = if (suave) Lienzo.tintaSecundaria else Lienzo.tinta, maxLines = 2,
                overflow = TextOverflow.Ellipsis)
            if (evento.meta.isNotEmpty()) Text(evento.meta, style = Letra.pie, color = tinta, maxLines = 2, overflow = TextOverflow.Ellipsis)
        }
        Spacer(Modifier.width(Medida.xs))
        if (evento.hora != null) Text(evento.hora, style = Letra.hora, color = tinta)
    }
}
