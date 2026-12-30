package es.appbitacora.app.diseno

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.spring
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp

data class Pestana(val id: String, val titulo: String, val icono: String)

// BarraFlotante.swift + BotonApuntar.swift: una cápsula separada del borde, con una píldora que marca la pestaña activa
// (la activa enseña su nombre; las demás, solo el icono) y, a su derecha, el botón de apuntar en óvalo. Barra fija desde
// iOS 3.3: inicio, plan, calendario y menú; mantener «menú.» abre «más usados.».
@Composable
fun BarraBitacora(
    pestanas: List<Pestana>,
    activa: String,
    elegir: (String) -> Unit,
    apuntar: () -> Unit,
    mantener: ((String) -> Unit)? = null,
    modifier: Modifier = Modifier,
) {
    Row(modifier.fillMaxWidth().padding(horizontal = Medida.margen), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
        Row(
            Modifier.weight(1f).height(Medida.alturaBarra)
                .shadow(22.dp, CircleShape, ambientColor = Color.Black.copy(alpha = 0.09f), spotColor = Color.Black.copy(alpha = 0.09f))
                .clip(CircleShape)
                .background(Lienzo.tarjeta)
                .background(Lienzo.sutil.copy(alpha = 0.72f))
                .border(0.5.dp, Lienzo.filo, CircleShape)
                .padding(5.dp),
            horizontalArrangement = Arrangement.spacedBy(2.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            pestanas.forEach { boton(it, it.id == activa, elegir, mantener) }
        }
        BotonApuntar(apuntar)
    }
}

@Composable
private fun RowScope.boton(p: Pestana, on: Boolean, elegir: (String) -> Unit, mantener: ((String) -> Unit)?) {
    val vibrar = LocalHapticFeedback.current
    val alElegir by rememberUpdatedState(elegir)
    val alMantener by rememberUpdatedState(mantener)
    val tinta = if (on) Lienzo.tintaPildora else Lienzo.tintaSecundaria
    Row(
        (if (on) Modifier else Modifier.weight(1f))
            .fillMaxHeight()
            .defaultMinSize(minWidth = 44.dp)
            .clip(CircleShape)
            .background(if (on) Lienzo.pildoraActiva else Color.Transparent)
            .pointerInput(p.id) {
                detectTapGestures(
                    onTap = { vibrar.performHapticFeedback(HapticFeedbackType.TextHandleMove); alElegir(p.id) },
                    onLongPress = { _: Offset ->
                        val f = alMantener
                        if (f != null) {
                            vibrar.performHapticFeedback(HapticFeedbackType.LongPress)
                            f(p.id)
                        }
                    },
                )
            }
            .semantics(mergeDescendants = true) {
                contentDescription = p.titulo
                role = Role.Tab
                selected = on
                onClick { elegir(p.id); true }
            }
            .padding(horizontal = if (on) 13.dp else 0.dp)
            .animateContentSize(spring(dampingRatio = 0.86f, stiffness = 700f)),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(5.dp, Alignment.CenterHorizontally),
    ) {
        Icono(p.icono, tinta, tamano = 19.dp)
        AnimatedVisibility(on, enter = fadeIn() + scaleIn(initialScale = 0.6f), exit = fadeOut()) {
            Text(p.titulo, style = Letra.pestana, color = tinta, maxLines = 1)
        }
    }
}

/// El botón de apuntar: un óvalo tumbado oscuro con un «+» gordo de puntas redondas.
@Composable
fun BotonApuntar(accion: () -> Unit) {
    Box(
        Modifier.width(Medida.anchoApuntar).height(Medida.alturaBarra)
            .shadow(18.dp, CircleShape, ambientColor = Color.Black.copy(alpha = 0.26f), spotColor = Color.Black.copy(alpha = 0.26f))
            .clip(CircleShape)
            .background(Lienzo.oscuro)
            .pulsable(0.92f, alTocar = accion)
            .semantics { contentDescription = "apuntar" },
        contentAlignment = Alignment.Center,
    ) {
        Icono("mas", Lienzo.sobreOscuro, tamano = 28.dp)
    }
}
