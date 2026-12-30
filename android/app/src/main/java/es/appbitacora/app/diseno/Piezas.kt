package es.appbitacora.app.diseno

import androidx.annotation.DrawableRes
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.toggleableState
import androidx.compose.ui.state.ToggleableState
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import es.appbitacora.app.R

// Piezas base de DesignSystem/V2/Piezas.swift y Lienzo.swift.

/// Todo lo pulsable usa esto: se hunde con muelle, baja un punto de brillo y da un toque ligero al apoyar (Pulsable).
fun Modifier.pulsable(escala: Float = 0.96f, haptica: Boolean = true, rol: Role = Role.Button, alTocar: () -> Unit): Modifier = composed {
    val interaccion = remember { MutableInteractionSource() }
    val pulsado by interaccion.collectIsPressedAsState()
    val vibrar = LocalHapticFeedback.current
    val k by animateFloatAsState(if (pulsado) escala else 1f, spring(dampingRatio = 0.7f, stiffness = 900f), label = "pulsar")
    this
        .graphicsLayer { scaleX = k; scaleY = k; alpha = if (pulsado) 0.94f else 1f }
        .clickable(interaccion, indication = null, role = rol) {
            if (haptica) vibrar.performHapticFeedback(HapticFeedbackType.TextHandleMove)
            alTocar()
        }
}

/// Tarjeta blanca estándar (STOIC): sin filete ni sombra, la tarjeta se separa sola del gris.
fun Modifier.tarjeta(relleno: Dp = Medida.rellenoTarjeta, radio: Dp = Medida.radioTarjeta): Modifier = composed {
    this.fillMaxWidth().clip(RoundedCornerShape(radio)).background(Lienzo.tarjeta).padding(relleno)
}

/// Tarjeta de un tipo: rellena de su pastel; sin pastel, la tarjeta blanca de siempre.
fun Modifier.tarjetaTipo(tipo: TipoPunto, relleno: Dp = Medida.rellenoTarjeta, radio: Dp = Medida.radioTarjeta): Modifier = composed {
    val color = tipo.relleno ?: Lienzo.tarjeta
    this.fillMaxWidth().clip(RoundedCornerShape(radio)).background(color).padding(relleno)
}

fun Modifier.tarjetaOscura(relleno: Dp = Medida.rellenoTarjeta, radio: Dp = Medida.radioTarjeta): Modifier = composed {
    this.fillMaxWidth().clip(RoundedCornerShape(radio)).background(Lienzo.oscuro).padding(relleno)
}

enum class TonoIcono { CLARO, BLANCO, OSCURO, NARANJA, SUAVE, TRANSLUCIDO }

/// Icono «cuadrangulado»: cuadrado de esquinas suaves con el dibujo del catálogo (`id`) o un símbolo (`imagen`).
@Composable
fun IconoCuadrado(id: String, tono: TonoIcono = TonoIcono.CLARO, tamano: Dp = Medida.icono, @DrawableRes imagen: Int? = null) {
    val fondo = when (tono) {
        TonoIcono.CLARO -> Lienzo.sutil
        TonoIcono.BLANCO -> Lienzo.tarjeta
        TonoIcono.OSCURO -> Lienzo.oscuro
        TonoIcono.NARANJA -> Lienzo.naranja
        TonoIcono.SUAVE -> Lienzo.naranjaSuave
        TonoIcono.TRANSLUCIDO -> Color.White.copy(alpha = 0.1f)
    }
    val tinta = when (tono) {
        TonoIcono.OSCURO, TonoIcono.TRANSLUCIDO -> Lienzo.sobreOscuro
        TonoIcono.NARANJA -> Lienzo.sobreNaranja
        TonoIcono.SUAVE -> Lienzo.naranjaProfundo
        TonoIcono.CLARO, TonoIcono.BLANCO -> Lienzo.tinta
    }
    val forma = RoundedCornerShape(tamano * 0.3f)
    Box(
        Modifier.size(tamano).clip(forma).background(fondo)
            .then(if (tono == TonoIcono.BLANCO) Modifier.border(1.dp, Lienzo.filo, forma) else Modifier),
        contentAlignment = Alignment.Center,
    ) {
        if (imagen != null) {
            Icon(painterResource(imagen), null, tint = tinta, modifier = Modifier.size(tamano * 0.52f))
        } else {
            Icono(id, tinta, tamano = tamano * 0.5f)
        }
    }
}

/// El símbolo «b.»: la b en un cuadrado carbón con el punto de acento (el icono de la app).
@Composable
fun LogoB(tamano: Dp = 26.dp) {
    Box(Modifier.size(tamano).clip(RoundedCornerShape(tamano * 0.2237f)).background(Color(0xFF111213))) {
        Icon(painterResource(R.drawable.ic_launcher_foreground), null, tint = Color.Unspecified,
            modifier = Modifier.size(tamano * 1.6f).align(Alignment.Center))
    }
}

/// Cabecera de marca: la b. y «bitácora» en pequeño; a la derecha, lo que la pantalla necesite.
@Composable
fun CabeceraMarca(derecha: @Composable () -> Unit = {}) {
    Row(Modifier.fillMaxWidth().defaultMinSize(minHeight = Medida.toque), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
        LogoB(26.dp)
        Text("bitácora", style = Letra.marca, color = Lienzo.tinta)
        Spacer(Modifier.weight(1f))
        derecha()
    }
}

/// Cabecera de una página de apartado (STOIC): título grande y centrado; volver y acciones arriba si hay pila.
@Composable
fun CabeceraPagina(titulo: String, subtitulo: String? = null, volver: (() -> Unit)? = null, derecha: (@Composable () -> Unit)? = null) {
    Column(Modifier.fillMaxWidth().padding(bottom = Medida.xxs), horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
        if (volver != null) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                BotonRedondo("volver", tono = TonoRedondo.OSCURO, alTocar = volver) { t ->
                    Icono("izquierda", t, tamano = 18.dp)
                }
                Spacer(Modifier.weight(1f))
                derecha?.invoke()
            }
        }
        Column(Modifier.padding(top = if (volver == null) Medida.xs else 0.dp), horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(titulo, style = Letra.titulo, color = Lienzo.tinta, textAlign = TextAlign.Center, maxLines = 2,
                overflow = TextOverflow.Ellipsis, modifier = Modifier.semantics { heading() })
            if (!subtitulo.isNullOrEmpty()) {
                Text(subtitulo, style = Letra.cuerpo, color = Lienzo.tintaSecundaria, textAlign = TextAlign.Center, maxLines = 2)
            }
        }
        if (volver == null && derecha != null) {
            Row(Modifier.padding(top = Medida.xxs), horizontalArrangement = Arrangement.spacedBy(Medida.xs)) { derecha() }
        }
    }
}

/// Título de sección en minúscula con punto («hoy.»), con acción de texto opcional a la derecha.
@Composable
fun TituloSeccion(texto: String, detalle: String? = null, accion: Pair<String, () -> Unit>? = null) {
    Row(Modifier.fillMaxWidth().padding(horizontal = Medida.xxs).defaultMinSize(minHeight = 28.dp),
        verticalAlignment = Alignment.CenterVertically) {
        Text(texto, style = Letra.seccion, color = Lienzo.tinta, modifier = Modifier.semantics { heading() })
        Spacer(Modifier.weight(1f))
        if (accion != null) {
            Text(accion.first, style = Letra.enlace, color = Lienzo.tinta,
                modifier = Modifier.pulsable(0.94f) { accion.second() }.padding(vertical = Medida.xs))
        } else if (detalle != null) {
            Text(detalle, style = Letra.pie, color = Lienzo.tintaSecundaria, maxLines = 1)
        }
    }
}

/// Título de sección que precede a una tarjeta: «este mes.» en tinta secundaria.
@Composable
fun EtiquetaSeccion(texto: String, accion: Pair<String, () -> Unit>? = null) {
    Row(Modifier.fillMaxWidth().padding(horizontal = Medida.xxs), verticalAlignment = Alignment.CenterVertically) {
        Text(texto, style = Letra.rotulo, color = Lienzo.tintaSecundaria, modifier = Modifier.semantics { heading() })
        Spacer(Modifier.weight(1f))
        if (accion != null) {
            Text(accion.first, style = Letra.enlace, color = Lienzo.tinta, modifier = Modifier.pulsable(0.94f) { accion.second() })
        }
    }
}

enum class TonoChip { SUTIL, NARANJA, OSCURO, BLANCO, VERDE }

/// Etiqueta pequeña (categoría, estado, «hoy»).
@Composable
fun Chip(texto: String, tono: TonoChip = TonoChip.SUTIL, @DrawableRes icono: Int? = null) {
    val fondo = when (tono) {
        TonoChip.SUTIL -> Lienzo.sutil
        TonoChip.NARANJA -> Lienzo.naranjaSuave
        TonoChip.OSCURO -> Lienzo.oscuro
        TonoChip.BLANCO -> Lienzo.tarjeta
        TonoChip.VERDE -> Lienzo.positivo.copy(alpha = 0.12f)
    }
    val tinta = when (tono) {
        TonoChip.NARANJA -> Lienzo.naranjaProfundo
        TonoChip.OSCURO -> Lienzo.sobreOscuro
        TonoChip.VERDE -> Lienzo.positivo
        TonoChip.SUTIL, TonoChip.BLANCO -> Lienzo.tinta
    }
    Row(Modifier.height(24.dp).clip(RoundedCornerShape(12.dp)).background(fondo).padding(horizontal = 10.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        if (icono != null) Icon(painterResource(icono), null, tint = tinta, modifier = Modifier.size(10.dp))
        Text(texto, style = Letra.pieFuerte, color = tinta, maxLines = 1)
    }
}

@Composable
fun Puntito(color: Color, tamano: Dp = 5.dp) {
    Box(Modifier.size(tamano).clip(CircleShape).background(color))
}

enum class TonoCapsula { OSCURO, CLARO, NARANJA, BLANCO }

/// Botón cápsula («entrar.» negro, secundario gris). `ancho` ocupa toda la fila.
@Composable
fun BotonCapsula(texto: String, tono: TonoCapsula = TonoCapsula.OSCURO, ancho: Boolean = false, activo: Boolean = true, alTocar: () -> Unit) {
    val fondo = when (tono) {
        TonoCapsula.OSCURO -> Lienzo.oscuro
        TonoCapsula.CLARO -> Lienzo.sutil
        TonoCapsula.NARANJA -> Lienzo.naranja
        TonoCapsula.BLANCO -> Lienzo.tarjeta
    }
    val tinta = when (tono) {
        TonoCapsula.OSCURO -> Lienzo.sobreOscuro
        TonoCapsula.NARANJA -> Lienzo.sobreNaranja
        else -> Lienzo.tinta
    }
    Box(
        (if (ancho) Modifier.fillMaxWidth() else Modifier)
            .defaultMinSize(minHeight = Medida.alturaControl)
            .graphicsLayer { alpha = if (activo) 1f else 0.45f }
            .clip(CircleShape).background(fondo)
            .then(if (activo) Modifier.pulsable(0.95f, alTocar = alTocar) else Modifier)
            .padding(horizontal = 20.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(texto, style = Letra.boton, color = tinta, maxLines = 1)
    }
}

enum class TonoRedondo { OSCURO, BLANCO, SUTIL }

/// Botón redondo de icono (volver, cerrar, ajustes): círculo de 40.
@Composable
fun BotonRedondo(etiqueta: String, tono: TonoRedondo = TonoRedondo.BLANCO, tamano: Dp = 40.dp, alTocar: () -> Unit,
                 contenido: @Composable (Color) -> Unit) {
    val fondo = when (tono) { TonoRedondo.OSCURO -> Lienzo.oscuro; TonoRedondo.BLANCO -> Lienzo.tarjeta; TonoRedondo.SUTIL -> Lienzo.sutil }
    val tinta = if (tono == TonoRedondo.OSCURO) Lienzo.sobreOscuro else Lienzo.tinta
    Box(Modifier.size(Medida.toque).pulsable(0.9f, alTocar = alTocar).semantics { this.contentDescription = etiqueta },
        contentAlignment = Alignment.Center) {
        Box(Modifier.size(tamano).clip(CircleShape).background(fondo), contentAlignment = Alignment.Center) { contenido(tinta) }
    }
}

/// La casilla de marcar una tarea: círculo con aro; hecha, rellena de tinta con su check.
@Composable
fun CasillaMarcar(hecha: Boolean, etiqueta: String = "", marcar: () -> Unit) {
    Box(Modifier.size(Medida.toque).pulsable(0.85f, rol = Role.Checkbox, alTocar = marcar).semantics {
        toggleableState = ToggleableState(hecha)
        if (etiqueta.isNotEmpty()) contentDescription = "marcar $etiqueta"
    }, contentAlignment = Alignment.Center) {
        Box(
            Modifier.size(22.dp).clip(RoundedCornerShape(7.dp))
                .background(if (hecha) Lienzo.tinta else Color.Transparent)
                .border(1.6.dp, if (hecha) Lienzo.tinta else Lienzo.tintaTerciaria, RoundedCornerShape(7.dp)),
            contentAlignment = Alignment.Center,
        ) {
            if (hecha) {
                Icono("hecho", Lienzo.tarjeta, tamano = 15.dp)
            }
        }
    }
}

/// Una tarjeta con su rótulo y su cuenta, que se pliega al tocarlos.
@Composable
fun TarjetaPlegable(titulo: String, detalle: String, abierta: Boolean, alternar: () -> Unit, contenido: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.tarjeta(relleno = Medida.xs)) {
        Row(Modifier.fillMaxWidth().defaultMinSize(minHeight = 36.dp).pulsable(0.99f, alTocar = alternar).padding(horizontal = Medida.xs),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
            Icono(if (abierta) "abajo" else "derecha", Lienzo.tintaTerciaria, tamano = 12.dp)
            Text(titulo, style = Letra.rotulo, color = Lienzo.tintaSecundaria, modifier = Modifier.weight(1f))
            Text(detalle, style = Letra.pieFuerte, color = Lienzo.tintaTerciaria)
        }
        if (abierta) contenido()
    }
}

/// Lo que se ve cuando no hay nada: icono suave y una frase.
@Composable
fun EstadoVacio(texto: String, icono: String = "plan") {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
        IconoCuadrado(icono, TonoIcono.CLARO, Medida.iconoPequeno)
        Text(texto, style = Letra.cuerpo, color = Lienzo.tintaSecundaria)
    }
}

@Composable
fun Separador(color: Color = Lienzo.filo) {
    Box(Modifier.fillMaxWidth().height(1.dp).background(color))
}

@Composable
fun Hueco(alto: Dp) = Spacer(Modifier.height(alto))

@Composable
fun HuecoAncho(ancho: Dp) = Spacer(Modifier.width(ancho))
