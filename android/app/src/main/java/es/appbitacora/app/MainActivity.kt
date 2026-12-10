package es.appbitacora.app

import android.os.Bundle
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import es.appbitacora.app.diseno.BarraBitacora
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.CabeceraPagina
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.Pestana
import es.appbitacora.app.diseno.TemaBitacora
import es.appbitacora.app.diseno.TonoCapsula
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.pantallas.AccesoPantalla
import es.appbitacora.app.pantallas.CalendarioPantalla
import es.appbitacora.app.pantallas.InicioPantalla

class MainActivity : ComponentActivity() {
    private val estado: AppEstado by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.auto(android.graphics.Color.TRANSPARENT, android.graphics.Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.auto(android.graphics.Color.TRANSPARENT, android.graphics.Color.TRANSPARENT),
        )
        super.onCreate(savedInstanceState)
        setContent {
            TemaBitacora {
                val fase by estado.fase.collectAsStateWithLifecycle()
                val error by estado.error.collectAsStateWithLifecycle()
                val entrando by estado.entrando.collectAsStateWithLifecycle()
                LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { estado.sincronizar() }
                Box(Modifier.fillMaxSize().background(Lienzo.fondo)) {
                    when (val f = fase) {
                        is Fase.Acceso -> AccesoPantalla(entrando, error, estado::entrar)
                        is Fase.Dentro -> Armazon(f, estado)
                    }
                }
            }
        }
    }
}

// La barra es fija, como en iOS 3.3: inicio, plan y calendario, y el menú con el resto.
private val pestanas = listOf(
    Pestana("inicio", "inicio", "inicio"),
    Pestana("plan", "plan", "plan"),
    Pestana("calendario", "calendario", "calendario"),
    Pestana("mas", "menú", "menu"),
)

@Composable
private fun Armazon(f: Fase.Dentro, estado: AppEstado) {
    val doc by f.motor.documento.collectAsStateWithLifecycle()
    val sync by f.motor.estado.collectAsStateWithLifecycle()
    var activa by rememberSaveable { mutableStateOf("inicio") }
    val contexto = LocalContext.current
    BackHandler(activa != "inicio") { activa = "inicio" }
    Box(Modifier.fillMaxSize()) {
        Box(Modifier.fillMaxSize().statusBarsPadding()) {
            val d = doc
            if (d == null) {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Text(if (sync.error != null) sync.error!! else "trayendo tu bitácora…", style = Letra.cuerpo, color = Lienzo.tintaSecundaria)
                }
            } else {
                Crossfade(activa, animationSpec = tween(180), label = "pestana") { p ->
                    when (p) {
                        "inicio" -> InicioPantalla(d, sync, f.correo, estado::marcar) { activa = "plan" }
                        "calendario" -> CalendarioPantalla(d, estado::marcar)
                        "plan" -> Pronto("plan.", "el planificador llega en la siguiente fase.")
                        else -> Menu(f.correo, estado::salir)
                    }
                }
            }
        }
        BarraBitacora(
            pestanas = pestanas,
            activa = activa,
            elegir = { activa = it },
            apuntar = { Toast.makeText(contexto, "apuntar llega en la siguiente fase.", Toast.LENGTH_SHORT).show() },
            modifier = Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(bottom = Medida.separacionInferior),
        )
    }
}

@Composable
private fun Pronto(titulo: String, texto: String) {
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(Medida.margen)) {
        item { CabeceraPagina(titulo) }
        item {
            Box(Modifier.padding(top = Medida.m).tarjeta()) { Text(texto, style = Letra.cuerpo, color = Lienzo.tintaSecundaria) }
        }
    }
}

@Composable
private fun Menu(correo: String?, salir: () -> Unit) {
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(Medida.margen)) {
        item { CabeceraPagina("menú.", subtitulo = correo) }
        item {
            Column(Modifier.padding(top = Medida.m).tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
                Text("finanzas, rutinas, notas, eventos y ajustes llegan en las siguientes fases.", style = Letra.cuerpo, color = Lienzo.tintaSecundaria)
                BotonCapsula("salir.", TonoCapsula.CLARO, ancho = true, alTocar = salir)
            }
        }
    }
}
