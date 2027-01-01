package es.appbitacora.app

import kotlinx.coroutines.delay
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.platform.LocalWindowInfo
import es.appbitacora.app.diseno.CamposConFoco
import android.view.inputmethod.InputMethodManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.platform.LocalFocusManager
import kotlinx.coroutines.Dispatchers
import es.appbitacora.app.datos.LecturaHorario
import es.appbitacora.app.pantallas.despensa.DespensaAbierta
import es.appbitacora.app.pantallas.despensa.DespensaPantalla
import es.appbitacora.app.pantallas.despensa.HojaDespensa
import es.appbitacora.app.pantallas.documentos.DocumentosPantalla
import es.appbitacora.app.pantallas.documentos.EditorFicha
import es.appbitacora.app.pantallas.documentos.DocumentoAbierto
import es.appbitacora.app.pantallas.objetivos.EditorObjetivo
import es.appbitacora.app.pantallas.social.SocialPantalla
import es.appbitacora.app.pantallas.objetivos.FichaObjetivo
import es.appbitacora.app.pantallas.objetivos.ObjetivosPantalla
import es.appbitacora.app.pantallas.objetivos.ServicioObjetivos
import es.appbitacora.app.pantallas.ocio.OcioPantalla
import es.appbitacora.app.pantallas.ocio.ServicioOcio
import es.appbitacora.app.pantallas.guardados.ColeccionablesPantalla
import es.appbitacora.app.pantallas.guardados.EnlacesPantalla
import es.appbitacora.app.pantallas.conexiones.ConexionesPantalla
import es.appbitacora.app.pantallas.empleo.EmpleoPantalla
import es.appbitacora.app.pantallas.profesorado.ProfesoradoPantalla
import es.appbitacora.app.pantallas.propuestas.PropuestasPantalla
import es.appbitacora.app.pantallas.panorama.PanoramaPantalla
import es.appbitacora.app.pantallas.guardados.EnviosPantalla
import es.appbitacora.app.pantallas.guardados.EtiquetasPantalla
import es.appbitacora.app.pantallas.proyectos.ProyectosPantalla
import es.appbitacora.app.pantallas.viajes.ServicioViajes
import es.appbitacora.app.pantallas.viajes.ViajesPantalla
import es.appbitacora.app.pantallas.estudios.ClaseAbierta
import es.appbitacora.app.pantallas.estudios.EditorClase
import es.appbitacora.app.pantallas.estudios.EditorEntrega
import es.appbitacora.app.pantallas.estudios.EntregaAbierta
import es.appbitacora.app.pantallas.estudios.EstudiosPantalla
import android.os.Build
import android.view.WindowManager
import es.appbitacora.app.nucleo.Huella
import es.appbitacora.app.nucleo.recordarHuella
import es.appbitacora.app.pantallas.ajustes.AjustesPantalla
import es.appbitacora.app.pantallas.ajustes.AvisosPantalla
import es.appbitacora.app.pantallas.ajustes.BloqueoPantalla
import es.appbitacora.app.pantallas.ajustes.CumpleAbierto
import es.appbitacora.app.pantallas.ajustes.EditorCumple
import android.content.Intent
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
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.style.TextAlign
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import es.appbitacora.app.datos.Apartados
import es.appbitacora.app.datos.EventoDia
import es.appbitacora.app.datos.FichaNota
import es.appbitacora.app.datos.Ids
import es.appbitacora.app.pantallas.eventos.EditorEvento
import es.appbitacora.app.pantallas.eventos.EventoAbierto
import es.appbitacora.app.pantallas.eventos.EventosPantalla
import es.appbitacora.app.pantallas.eventos.FichaAbierta
import es.appbitacora.app.pantallas.eventos.FichaEvento
import es.appbitacora.app.datos.booleano
import es.appbitacora.app.pantallas.finanzas.Cifras
import es.appbitacora.app.pantallas.finanzas.EditorMovimiento
import es.appbitacora.app.pantallas.finanzas.FinanzasPantalla
import es.appbitacora.app.pantallas.finanzas.FotosFinanzas
import es.appbitacora.app.pantallas.finanzas.ImportarHoja
import es.appbitacora.app.pantallas.finanzas.MovimientoAbierto
import es.appbitacora.app.pantallas.finanzas.RepartoHoja
import es.appbitacora.app.pantallas.finanzas.RevisarHoja
import es.appbitacora.app.pantallas.finanzas.ServicioFinanzas
import es.appbitacora.app.pantallas.finanzas.SuscripcionesHoja
import es.appbitacora.app.datos.RecurrenteHoy
import es.appbitacora.app.datos.RutinaHoy
import es.appbitacora.app.datos.TareaPlan
import es.appbitacora.app.diseno.BarraBitacora
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.Confirmar
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.Pestana
import es.appbitacora.app.diseno.TemaBitacora
import es.appbitacora.app.diseno.TonoCapsula
import es.appbitacora.app.pantallas.AccesoPantalla
import es.appbitacora.app.pantallas.CalendarioPantalla
import es.appbitacora.app.pantallas.CodigoPantalla
import es.appbitacora.app.pantallas.InicioPantalla
import es.appbitacora.app.pantallas.apuntar.ApuntarAbierto
import es.appbitacora.app.pantallas.apuntar.ApuntarHoja
import es.appbitacora.app.pantallas.apuntar.RecientesHoja
import es.appbitacora.app.pantallas.menu.MasUsadosHoja
import es.appbitacora.app.pantallas.menu.MenuPantalla
import es.appbitacora.app.pantallas.notas.CerrarCartaHoja
import es.appbitacora.app.pantallas.notas.NotasPantalla
import es.appbitacora.app.pantallas.plan.EditorRecurrente
import es.appbitacora.app.pantallas.plan.EditorTarea
import es.appbitacora.app.pantallas.plan.PlanPantalla
import es.appbitacora.app.pantallas.plan.RecurrenteAbierta
import es.appbitacora.app.pantallas.plan.TareaAbierta
import es.appbitacora.app.pantallas.rutinas.CuentaRutinaHoja
import es.appbitacora.app.pantallas.rutinas.EditorRutina
import es.appbitacora.app.pantallas.rutinas.RutinaAbierta
import es.appbitacora.app.pantallas.rutinas.RutinasPantalla
import java.time.LocalDate
import kotlinx.coroutines.flow.MutableStateFlow

class MainActivity : ComponentActivity() {
    private val estado: AppEstado by viewModels()
    // Lo compartido desde otra app espera aquí hasta que se está dentro de la cuenta.
    private val recibido = MutableStateFlow<String?>(null)
    // El apartado que pide un aviso o un widget.
    private val pedida = MutableStateFlow<String?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        if (savedInstanceState == null) recibir(intent)
        setContent {
            val apariencia by estado.apariencia.collectAsStateWithLifecycle()
            val oscuro = if (apariencia == "sistema") isSystemInDarkTheme() else apariencia == "oscuro"
            // Los iconos de la barra de estado van con la apariencia elegida, no con la del sistema.
            DisposableEffect(oscuro) {
                val barra = SystemBarStyle.auto(android.graphics.Color.TRANSPARENT, android.graphics.Color.TRANSPARENT) { oscuro }
                enableEdgeToEdge(barra, barra)
                onDispose { }
            }
            TemaBitacora(apariencia) {
                val fase by estado.fase.collectAsStateWithLifecycle()
                val error by estado.error.collectAsStateWithLifecycle()
                val entrando by estado.entrando.collectAsStateWithLifecycle()
                val contexto = LocalContext.current
                LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { estado.sincronizar() }
                val bloqueo by estado.bloqueo.collectAsStateWithLifecycle()
                val bloqueada by estado.bloqueada.collectAsStateWithLifecycle()
                // Con bloqueo, tampoco se ve en la lista de apps recientes.
                LaunchedEffect(bloqueo) { ocultarEnRecientes(bloqueo) }
                LaunchedEffect(Unit) { estado.avisos.collect { runOnUiThread { Toast.makeText(contexto, it, Toast.LENGTH_SHORT).show() } } }
                Box(Modifier.fillMaxSize().background(Lienzo.fondo)) {
                    when (val f = fase) {
                        is Fase.Cargando -> Unit
                        is Fase.Acceso -> AccesoPantalla(entrando, error, estado::entrar)
                        is Fase.Codigo -> CodigoPantalla(entrando, error, estado::verificar, estado::volverAlAcceso)
                        is Fase.Dentro -> Armazon(f, estado, recibido, pedida)
                    }
                    if (bloqueada && fase is Fase.Dentro) {
                        Box(Modifier.fillMaxSize().background(Lienzo.fondo))
                        BloqueoPantalla(estado::tocaPedirHuella, estado::desbloquear, estado::salir)
                    }
                }
            }
        }
    }

    override fun onStart() {
        super.onStart()
        estado.alVolver()
    }

    override fun onStop() {
        super.onStop()
        // Girar el móvil o cambiar de tema también para la pantalla, pero nadie se ha ido.
        if (!isChangingConfigurations) estado.alPausar()
    }

    private fun ocultarEnRecientes(si: Boolean) {
        if (Build.VERSION.SDK_INT >= 33) setRecentsScreenshotEnabled(!si)
        else if (si) window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        else window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
    }

    companion object { const val ABRIR = "es.appbitacora.app.abrir." }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        recibir(intent)
    }

    private fun recibir(i: Intent?) {
        i?.action?.takeIf { it.startsWith(ABRIR) }?.let { pedida.value = it.removePrefix(ABRIR) }
        if (i?.action != Intent.ACTION_SEND) return
        val titulo = i.getStringExtra(Intent.EXTRA_SUBJECT)?.trim().orEmpty()
        val texto = i.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()?.trim().orEmpty()
        // Muchas apps repiten el título al principio del texto.
        recibido.value = (if (titulo.isNotEmpty() && titulo !in texto) "$titulo $texto" else texto).trim().take(4000).ifEmpty { null }
    }
}

// La barra es fija, como en iOS 3.3: inicio, plan y calendario, y el menú con el resto.
private val pestanas = listOf(
    Pestana("inicio", "inicio", "inicio"),
    Pestana("plan", "plan", "plan"),
    Pestana("calendario", "calendario", "calendario"),
    Pestana("menu", "menú", "menu"),
)

private sealed class HojaAbierta {
    class Tarea(val a: TareaAbierta) : HojaAbierta()
    class Recurrente(val a: RecurrenteAbierta) : HojaAbierta()
    class Apuntar(val a: ApuntarAbierto) : HojaAbierta()
    object Recientes : HojaAbierta()
    class Rutina(val a: RutinaAbierta) : HojaAbierta()
    class CuentaRutina(val r: RutinaHoy) : HojaAbierta()
    class CerrarCarta(val n: FichaNota) : HojaAbierta()
    object MasUsados : HojaAbierta()
    class Movimiento(val a: MovimientoAbierto) : HojaAbierta()
    object Revisar : HojaAbierta()
    object Suscripciones : HojaAbierta()
    object Importar : HojaAbierta()
    object Reparto : HojaAbierta()
    class Ficha(val a: FichaAbierta) : HojaAbierta()
    class Evento(val a: EventoAbierto) : HojaAbierta()
    class Entrega(val a: EntregaAbierta) : HojaAbierta()
    class Clase(val a: ClaseAbierta) : HojaAbierta()
    class Despensa(val a: DespensaAbierta) : HojaAbierta()
    class Documento(val a: DocumentoAbierto) : HojaAbierta()
    class VerObjetivo(val id: String) : HojaAbierta()
    class EditarObjetivo(val id: String?) : HojaAbierta()
    class EditarCumple(val a: CumpleAbierto) : HojaAbierta()
}

@Composable
private fun Armazon(f: Fase.Dentro, estado: AppEstado, recibido: MutableStateFlow<String?>, pedida: MutableStateFlow<String?>) {
    // Cambian desde el hilo de la sincronización: se recogen ya en el principal.
    val doc by f.motor.documento.collectAsStateWithLifecycle(context = Dispatchers.Main)
    val sync by f.motor.estado.collectAsStateWithLifecycle(context = Dispatchers.Main)
    val compartido by recibido.collectAsStateWithLifecycle()
    val vistaPedida by pedida.collectAsStateWithLifecycle()
    val avisosEventos by estado.avisosEventos.collectAsStateWithLifecycle()
    var activa by rememberSaveable { mutableStateOf("inicio") }
    var hoja by remember { mutableStateOf<HojaAbierta?>(null) }
    var saliendo by remember { mutableStateOf(false) }
    val guardadas = rememberSaveableStateHolder()
    val contexto = LocalContext.current
    val d = doc

    fun abrirVista(vista: String) {
        if (vista.isNotEmpty()) estado.preferencias.contarVisita(vista)
        val nativa = Apartados.nativos[vista]
        if (nativa != null) { activa = nativa; return }
        estado.abrirWeb(contexto, vista)
    }
    val abrirTarea: (TareaPlan) -> Unit = { hoja = HojaAbierta.Tarea(TareaAbierta(it, it.dia)) }
    val abrirEvento: (EventoDia, LocalDate) -> Unit = { e, dia -> hoja = HojaAbierta.Ficha(FichaAbierta(e, dia)) }
    fun salir() { if (sync.pendientes > 0) saliendo = true else estado.salir() }

    val foco = LocalFocusManager.current
    val teclado = LocalSoftwareKeyboardController.current
    LaunchedEffect(activa) { foco.clearFocus(); teclado?.hide() }
    // Android 11 vuelve a sacar el teclado al cerrarse una hoja aunque no quede ningún campo, y con él se esconde la barra.
    val tecladoSuelto = WindowInsets.ime.getBottom(LocalDensity.current) > 0 && LocalWindowInfo.current.isWindowFocused && CamposConFoco.cuantos == 0
    val ventana = LocalView.current
    LaunchedEffect(tecladoSuelto) {
        if (!tecladoSuelto) return@LaunchedEffect
        val sistema = contexto.getSystemService(InputMethodManager::class.java)
        repeat(8) {
            delay(150)
            teclado?.hide()
            sistema?.hideSoftInputFromWindow(ventana.windowToken, 0)
        }
    }
    LaunchedEffect(compartido, d != null) {
        val t = compartido
        if (t != null && d != null) { hoja = HojaAbierta.Apuntar(ApuntarAbierto(t)); recibido.value = null }
    }
    LaunchedEffect(vistaPedida, d != null) {
        val v = vistaPedida
        if (v == null || d == null) return@LaunchedEffect
        when (v) {
            "apuntar" -> hoja = HojaAbierta.Apuntar(ApuntarAbierto())
            "gasto", "ingreso" -> { activa = "finanzas"; hoja = HojaAbierta.Movimiento(MovimientoAbierto(null, if (v == "gasto") "expense" else "income")) }
            else -> { hoja = null; activa = Apartados.nativos[v] ?: "inicio" }
        }
        pedida.value = null
    }
    // Los apartados sin pestaña cuelgan del menú: atrás vuelve a él, y de una pestaña, a inicio.
    val enPestana = pestanas.any { it.id == activa }
    BackHandler(activa != "inicio") { activa = if (enPestana) "inicio" else "menu" }
    val alMenu = { activa = "menu" }
    // Con las cifras ocultas en la cuenta, el ojo las enseña hasta cerrar la app; sin eso, las tapa solo en este móvil.
    val ocultasEnCuenta = d?.valor("blurFinances").booleano == true
    var tapadas by remember(ocultasEnCuenta) { mutableStateOf(ocultasEnCuenta || estado.preferencias.taparCifras) }
    val finanzas = remember(estado) {
        ServicioFinanzas(estado.finanzas, estado::cambiarFinanzas, estado::prepararFinanzas, { estado.abrirWeb(contexto, "finances") },
            FotosFinanzas(estado::fotoImportacion, estado::guardarFotoImportacion), estado::avisar, estado::saleUnMomento, estado.precios, estado::actualizarPrecios)
    }

    val ocio = remember(estado) { ServicioOcio(estado.ocio, estado.social, estado.preferencias, { estado.hacer(it) }, estado::guardar, estado::avisar, estado::saleUnMomento) { estado.abrirEnlace(contexto, it) } }
    val viajes = remember(estado) { ServicioViajes(estado.destino, { estado.hacer(it) }, estado::guardar) { estado.abrirMapa(contexto, it) } }
    val objetivos = remember(estado) { ServicioObjetivos(estado::medirObjetivos, estado::vistaObjetivo, estado::cambiarObjetivo, estado::tocarObjetivo, { estado.hacer(it) }, { estado.abrirWeb(contexto, "goals") }) }

    Box(Modifier.fillMaxSize()) {
        // Lo que se escribe en la propia página queda siempre por encima del teclado; las hojas ya lo hacen ellas.
        Box(Modifier.fillMaxSize().statusBarsPadding().then(if (hoja == null) Modifier.imePadding() else Modifier)) {
            if (d == null) {
                Trayendo(sync.error, estado::sincronizar) { salir() }
            } else {
                Crossfade(activa, animationSpec = tween(180), label = "pestana") { p ->
                    // Cada pestaña conserva su sitio y lo elegido al ir y volver.
                    guardadas.SaveableStateProvider(p) {
                        when (p) {
                            "inicio" -> InicioPantalla(d, sync, f.correo, abrirTarea, abrirEvento, { activa = "menu" }, { activa = "plan" }, estado::marcar)
                            "plan" -> PlanPantalla(d, sync, abrirTarea, { hoja = HojaAbierta.Tarea(TareaAbierta(null, it)) },
                                { r: RecurrenteHoy? -> hoja = HojaAbierta.Recurrente(RecurrenteAbierta(r)) }, { estado.hacer(it) })
                            "calendario" -> CalendarioPantalla(d, abrirTarea, abrirEvento, { hoja = HojaAbierta.Apuntar(ApuntarAbierto(dia = it)) }, estado::marcar)
                            "rutinas" -> RutinasPantalla(d, alMenu, { hoja = HojaAbierta.Rutina(RutinaAbierta(it)) }, { hoja = HojaAbierta.CuentaRutina(it) }) { estado.hacer(it) }
                            "notas" -> NotasPantalla(d, alMenu, estado::avisar, { hoja = HojaAbierta.CerrarCarta(it) }, estado::guardar)
                            "eventos" -> EventosPantalla(d, alMenu, { hoja = HojaAbierta.Evento(EventoAbierto(Ids.nuevo("entry", letras = 6), it, nuevo = true)) }) { hoja = HojaAbierta.Ficha(it) }
                            "estudios" -> {
                                var plegadas by remember { mutableStateOf(estado.preferencias.estudiosPlegadas) }
                                EstudiosPantalla(d, plegadas, { id, si -> plegadas = if (si) plegadas + id else plegadas - id; estado.preferencias.estudiosPlegadas = plegadas },
                                    { estado.hacer(it) }, { hoja = HojaAbierta.Entrega(it) }, { hoja = HojaAbierta.Clase(it) }, { estado.abrirWeb(contexto, it) }, alMenu)
                            }
                            "despensa" -> DespensaPantalla(d, { estado.hacer(it) }, estado::avisar, { hoja = HojaAbierta.Despensa(it) }, alMenu)
                            "objetivos" -> ObjetivosPantalla(d, objetivos, ocultasEnCuenta || tapadas, { hoja = HojaAbierta.VerObjetivo(it) }, { hoja = HojaAbierta.EditarObjetivo(it) }, alMenu)
                            "documentos" -> DocumentosPantalla(d, estado.documentos, { hoja = HojaAbierta.Documento(it) }, { hoja = HojaAbierta.Documento(DocumentoAbierto(es.appbitacora.app.datos.Ids.nuevo("entry", letras = 6), null)) },
                                estado::saleUnMomento, estado::avisar, { estado.abrirWeb(contexto, "documents") }, alMenu)
                            "social" -> SocialPantalla(estado.social, estado::avisar, { estado.abrirWeb(contexto, "friends") }, alMenu)
                            "proyectos" -> ProyectosPantalla(d, { estado.hacer(it) }, estado::guardar, alMenu)
                            "ocio" -> OcioPantalla(d, ocio, alMenu)
                            "enlaces" -> EnlacesPantalla(d, { estado.hacer(it) }, estado::guardar, estado::avisar, { estado.abrirEnlace(contexto, it) }, alMenu)
                            "envios" -> EnviosPantalla(d, { estado.hacer(it) }, estado::guardar, estado::consultarPedido, estado::avisar, { estado.abrirEnlace(contexto, it) }, alMenu)
                            "empleo" -> EmpleoPantalla(d, { estado.hacer(it) }, estado::guardar, { estado.abrirWeb(contexto, "work") }, alMenu)
                            "panorama" -> PanoramaPantalla(d, { estado.hacer(it) }, estado::guardar, estado::avisar, ::abrirVista, { estado.abrirWeb(contexto, "home") }, alMenu)
                            "profesorado" -> ProfesoradoPantalla(d, { estado.hacer(it) }, estado::guardar, { estado.abrirWeb(contexto, "profesorado") }, alMenu)
                            "propuestas" -> PropuestasPantalla(d, estado.bandeja, f.motor, { estado.abrirWeb(contexto, "bandeja") }, alMenu)
                            "conexiones" -> ConexionesPantalla(d, ::abrirVista, alMenu)
                            "etiquetas" -> EtiquetasPantalla(d, { estado.hacer(it) }, estado::guardar, ::abrirVista, alMenu)
                            "coleccionables" -> ColeccionablesPantalla(d, estado::guardar, alMenu)
                            "viajes" -> ViajesPantalla(d, viajes, ocultasEnCuenta || tapadas, alMenu)
                            "avisos" -> AvisosPantalla(d, avisosEventos, estado::ponerAvisosEventos, { estado.hacer(it) }, estado::avisar, { hoja = HojaAbierta.EditarCumple(it) }, alMenu)
                            "ajustes" -> {
                                val apariencia by estado.apariencia.collectAsStateWithLifecycle()
                                val bloqueo by estado.bloqueo.collectAsStateWithLifecycle()
                                val huella = recordarHuella()
                                // Se vuelve a mirar al volver: quizá se acaba de poner el pin en los ajustes de android.
                                var conPin by remember { mutableStateOf(Huella.disponible(contexto)) }
                                LifecycleResumeEffect(Unit) { conPin = Huella.disponible(contexto); onPauseOrDispose { } }
                                AjustesPantalla(d, f.correo, apariencia, estado::ponerApariencia, bloqueo, conPin, { si ->
                                    if (!si) estado.ponerBloqueo(false)
                                    else if (!conPin) estado.avisar("pon antes un pin o una huella en android.")
                                    else huella("pedirla cada vez que abras bitácora.") { if (it) estado.ponerBloqueo(true) }
                                }, { estado.hacer(it) }, { activa = "avisos" }, { estado.abrirWeb(contexto, "settings") }, { salir() }, alMenu)
                            }
                            "finanzas" -> FinanzasPantalla(d, finanzas, tapadas, { tapadas = it; if (!ocultasEnCuenta) estado.preferencias.taparCifras = it }, alMenu,
                                { id, tipo -> hoja = HojaAbierta.Movimiento(MovimientoAbierto(id, tipo)) }, { hoja = HojaAbierta.Revisar }, { hoja = HojaAbierta.Reparto }, { hoja = HojaAbierta.Suscripciones }) { hoja = HojaAbierta.Importar }
                            else -> MenuPantalla(d, sync, f.correo, estado.bandeja.pendientes.collectAsStateWithLifecycle(context = Dispatchers.Main).value.filas.size, remember { estado.preferencias.masUsados() }, ::abrirVista, estado::sincronizar) { salir() }
                        }
                    }
                }
            }
        }
        // Con el teclado fuera (el buscador del menú) la barra no tapa lo que se escribe.
        if (WindowInsets.ime.getBottom(LocalDensity.current) == 0 || hoja != null) {
            BarraBitacora(
                pestanas = pestanas,
                activa = if (enPestana) activa else "menu",
                elegir = { activa = it },
                apuntar = { if (d != null) hoja = HojaAbierta.Apuntar(ApuntarAbierto()) },
                mantener = { if (it == "menu" && d != null) hoja = HojaAbierta.MasUsados },
                modifier = Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(bottom = Medida.separacionInferior),
            )
        }
    }

    if (d != null) when (val h = hoja) {
        is HojaAbierta.Tarea -> androidx.compose.runtime.key(h) { EditorTarea(h.a, d, estado::guardar, estado::avisar) { if (hoja === h) hoja = null } }
        is HojaAbierta.Recurrente -> androidx.compose.runtime.key(h) { EditorRecurrente(h.a, estado::guardar) { if (hoja === h) hoja = null } }
        is HojaAbierta.Rutina -> androidx.compose.runtime.key(h) { EditorRutina(h.a, estado::guardar) { if (hoja === h) hoja = null } }
        is HojaAbierta.CuentaRutina -> androidx.compose.runtime.key(h) { CuentaRutinaHoja(h.r, { estado.hacer(it) }) { if (hoja === h) hoja = null } }
        is HojaAbierta.CerrarCarta -> androidx.compose.runtime.key(h) { CerrarCartaHoja(h.n, d, estado::guardar, estado::avisar) { if (hoja === h) hoja = null } }
        is HojaAbierta.Apuntar -> androidx.compose.runtime.key(h) {
            val uid = f.motor.uid
            ApuntarHoja(h.a, d, uid, estado.interprete, remember { estado.preferencias.borrador(uid) }, { estado.preferencias.guardarBorrador(uid, it) },
                estado::guardar, estado::avisar, { hoja = HojaAbierta.Recientes }) { if (hoja === h) hoja = null }
        }
        HojaAbierta.Recientes -> RecientesHoja(d, { estado.hacer(it) }, { hoja = HojaAbierta.Apuntar(ApuntarAbierto(it)) }) { if (hoja === HojaAbierta.Recientes) hoja = null }
        is HojaAbierta.Movimiento -> androidx.compose.runtime.key(h) { EditorMovimiento(h.a, d, finanzas) { if (hoja === h) hoja = null } }
        HojaAbierta.Revisar -> RevisarHoja(d, finanzas, Cifras(tapadas), { hoja = HojaAbierta.Movimiento(MovimientoAbierto(it.id, it.tipo)) }) { if (hoja === HojaAbierta.Revisar) hoja = null }
        HojaAbierta.Reparto -> RepartoHoja(d, finanzas) { if (hoja === HojaAbierta.Reparto) hoja = null }
        HojaAbierta.Suscripciones -> SuscripcionesHoja(d, finanzas, Cifras(tapadas)) { if (hoja === HojaAbierta.Suscripciones) hoja = null }
        HojaAbierta.Importar -> ImportarHoja(d, finanzas, Cifras(tapadas)) { if (hoja === HojaAbierta.Importar) hoja = null }
        is HojaAbierta.Ficha -> androidx.compose.runtime.key(h) {
            FichaEvento(h.a, d, estado::guardar, { hoja = HojaAbierta.Evento(it) }, estado::avisar, estado::saleUnMomento) { if (hoja === h) hoja = null }
        }
        is HojaAbierta.Evento -> androidx.compose.runtime.key(h) { EditorEvento(h.a, d, avisosEventos, estado::guardar, estado::avisar) { if (hoja === h) hoja = null } }
        is HojaAbierta.Entrega -> androidx.compose.runtime.key(h) { EditorEntrega(h.a, estado::guardar) { if (hoja === h) hoja = null } }
        is HojaAbierta.Clase -> androidx.compose.runtime.key(h) { EditorClase(h.a, remember(d) { LecturaHorario.asignaturas(d) }, estado::guardar) { if (hoja === h) hoja = null } }
        is HojaAbierta.Despensa -> androidx.compose.runtime.key(h) {
            HojaDespensa(h.a, d, estado::guardar, { estado.hacer(it) }, estado::avisar, { hoja = HojaAbierta.Despensa(it) }) { if (hoja === h) hoja = null }
        }
        is HojaAbierta.Documento -> androidx.compose.runtime.key(h) { EditorFicha(h.a, estado::guardar) { if (hoja === h) hoja = null } }
        is HojaAbierta.VerObjetivo -> androidx.compose.runtime.key(h) { FichaObjetivo(h.id, d, objetivos, ocultasEnCuenta || tapadas, { hoja = HojaAbierta.EditarObjetivo(it) }) { if (hoja === h) hoja = null } }
        is HojaAbierta.EditarObjetivo -> androidx.compose.runtime.key(h) { EditorObjetivo(h.id, d, objetivos, ocultasEnCuenta || tapadas, estado::guardar) { if (hoja === h) hoja = null } }
        is HojaAbierta.EditarCumple -> androidx.compose.runtime.key(h) { EditorCumple(h.a, estado::guardar) { if (hoja === h) hoja = null } }
        HojaAbierta.MasUsados -> MasUsadosHoja(d, remember { estado.preferencias.masUsados() }, ::abrirVista) { if (hoja === HojaAbierta.MasUsados) hoja = null }
        null -> Unit
    }
    if (saliendo) {
        Confirmar("hay cambios sin subir.", "si sales ahora, ${if (sync.pendientes == 1) "un cambio" else "${sync.pendientes} cambios"} de este móvil se pierden.",
            si = "salir y perderlos.", alCancelar = { saliendo = false }) { saliendo = false; estado.salir() }
    }
}

@Composable
private fun Trayendo(error: String?, reintentar: () -> Unit, salir: () -> Unit) {
    Column(Modifier.fillMaxSize().padding(Medida.xl), verticalArrangement = Arrangement.spacedBy(Medida.s, Alignment.CenterVertically), horizontalAlignment = Alignment.CenterHorizontally) {
        Text(error ?: "trayendo tu bitácora…", style = Letra.cuerpo, color = Lienzo.tintaSecundaria, textAlign = TextAlign.Center)
        if (error != null) {
            BotonCapsula("probar otra vez.", alTocar = reintentar)
            BotonCapsula("salir.", TonoCapsula.CLARO, alTocar = salir)
        }
    }
}
