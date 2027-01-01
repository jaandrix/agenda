package es.appbitacora.app.pantallas.ajustes

import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.LogoB
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.TonoCapsula
import es.appbitacora.app.nucleo.recordarHuella

// BloqueoView.swift. Va en su propia ventana: las hojas y las preguntas abiertas también son ventanas y quedarían encima.
@Composable
fun BloqueoPantalla(pedirSola: () -> Boolean, abrir: () -> Unit, salir: () -> Unit) {
    val actividad = LocalActivity.current
    val huella = recordarHuella()
    val pedir = { huella("abrir tu bitácora.") { if (it) abrir() } }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { if (pedirSola()) pedir() }
    Dialog({ actividad?.moveTaskToBack(true) }, DialogProperties(dismissOnClickOutside = false, usePlatformDefaultWidth = false, decorFitsSystemWindows = false)) {
        Column(Modifier.fillMaxSize().background(Lienzo.fondo).safeDrawingPadding().padding(horizontal = Medida.xl).padding(bottom = Medida.l),
            horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
            Spacer(Modifier.weight(1f))
            LogoB(72.dp)
            Text("bitácora.", style = Letra.titulo, color = Lienzo.tinta, modifier = Modifier.padding(top = Medida.s).semantics { heading() })
            Text("bloqueada.", style = Letra.detalle, color = Lienzo.tintaSecundaria)
            Spacer(Modifier.weight(1f))
            BotonCapsula("abrir.", ancho = true, alTocar = pedir)
            // Si la huella deja de valer, se sale y se vuelve a entrar con la contraseña.
            BotonCapsula("cerrar sesión.", TonoCapsula.BLANCO, ancho = true, alTocar = salir)
        }
    }
}
