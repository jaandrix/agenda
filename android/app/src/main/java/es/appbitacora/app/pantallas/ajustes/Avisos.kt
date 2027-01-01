package es.appbitacora.app.pantallas.ajustes

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import es.appbitacora.app.datos.AvisosAutomaticos
import es.appbitacora.app.datos.Cumple
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.Ids
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionAjuste
import es.appbitacora.app.datos.OperacionEvento
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.BotonRedondo
import es.appbitacora.app.diseno.CabeceraPagina
import es.appbitacora.app.diseno.CampoTexto
import es.appbitacora.app.diseno.Confirmar
import es.appbitacora.app.diseno.ElegirFecha
import es.appbitacora.app.diseno.Enlace
import es.appbitacora.app.diseno.EtiquetaSeccion
import es.appbitacora.app.diseno.FilaValor
import es.appbitacora.app.diseno.Hoja
import es.appbitacora.app.diseno.Icono
import es.appbitacora.app.diseno.Interruptor
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.Separador
import es.appbitacora.app.diseno.TonoRedondo
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.nucleo.ProgramadorAvisos
import es.appbitacora.app.pantallas.recordarAhora
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.temporal.ChronoUnit

/// Pide el permiso de avisos (Android 13 lo exige) y dice si se puede avisar.
@Composable
fun recordarPermisoAvisos(alFinal: (Boolean) -> Unit): () -> Unit {
    val contexto = LocalContext.current
    val fin by rememberUpdatedState(alFinal)
    val lanzador = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { fin(it) }
    return {
        if (Build.VERSION.SDK_INT >= 33 && contexto.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) lanzador.launch(Manifest.permission.POST_NOTIFICATIONS)
        else fin(ProgramadorAvisos.permitidos(contexto))
    }
}

const val SIN_PERMISO = "los avisos de bitácora están apagados en los ajustes de android."

/// `cumple` null: uno nuevo, con su id ya decidido.
class CumpleAbierto(val cumple: Cumple?) { val id: String = cumple?.id ?: Ids.nuevo("entry", letras = 6) }

// AvisosView.swift: lo que avisa y cuándo.
@Composable
fun AvisosPantalla(doc: DocumentoBitacora, eventosAqui: Boolean, ponerEventosAqui: (Boolean) -> Unit, hacer: (Operacion) -> Unit, avisar: (String) -> Unit,
                   abrir: (CumpleAbierto) -> Unit, volver: () -> Unit) {
    val hoy = recordarAhora().toLocalDate()
    val cumples = remember(doc, hoy) { Cumple.leer(doc, hoy) }
    val apagados = remember(doc) { AvisosAutomaticos.apagados(doc) }
    var todos by rememberSaveable { mutableStateOf(false) }
    val permiso = recordarPermisoAvisos { if (it) ponerEventosAqui(true) else avisar(SIN_PERMISO) }
    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = Medida.margen, end = Medida.margen, top = Medida.xs, bottom = Medida.reservaBarra + Medida.xl),
        verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas),
    ) {
        item {
            CabeceraPagina("avisos.", if (cumples.size == 1) "1 cumpleaños." else "${cumples.size} cumpleaños.", volver) {
                BotonRedondo("nuevo cumpleaños", TonoRedondo.OSCURO, alTocar = { abrir(CumpleAbierto(null)) }) { Icono("mas", it, tamano = Medida.m) }
            }
        }
        item { EtiquetaSeccion("en este móvil.") }
        item {
            Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
                Interruptor("avisar de los eventos.", "una hora antes, o cuando diga cada evento.", eventosAqui) { if (it) permiso() else ponerEventosAqui(false) }
                Text("si ya te llegan los de la web en este móvil, saldrían dos veces. los «recordarme» de las tareas suenan siempre.", style = Letra.pie, color = Lienzo.tintaSecundaria)
            }
        }
        item { EtiquetaSeccion("cumpleaños.") }
        item {
            Column(Modifier.tarjeta(relleno = Medida.s)) {
                if (cumples.isEmpty()) Text("aún no hay ninguno. con el + los apuntas, también sin saber el año.", style = Letra.cuerpo, color = Lienzo.tintaSecundaria, modifier = Modifier.padding(Medida.xs))
                (if (todos) cumples else cumples.take(8)).forEachIndexed { i, k ->
                    if (i > 0) Separador()
                    FilaCumple(k, hoy) { abrir(CumpleAbierto(k)) }
                }
                if (cumples.size > 8) {
                    Separador()
                    Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) { Enlace(if (todos) "ver menos." else "ver los ${cumples.size}.", Lienzo.naranjaProfundo) { todos = !todos } }
                }
            }
        }
        item { EtiquetaSeccion("automáticos.") }
        item {
            Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
                AvisosAutomaticos.lista.forEachIndexed { i, (tipo, titulo, texto) ->
                    if (i > 0) Separador()
                    Interruptor(titulo, texto, tipo !in apagados) { hacer(OperacionAjuste.AvisoAutomatico(tipo, it)) }
                }
            }
        }
        item {
            Text("los manda bitácora a donde hayas activado los avisos de la web, como mucho 3 al día. a esta app todavía no llegan: aquí suenan los eventos y las tareas.",
                style = Letra.pie, color = Lienzo.tintaSecundaria, modifier = Modifier.padding(horizontal = Medida.xs))
        }
    }
}

@Composable
private fun FilaCumple(k: Cumple, hoy: LocalDate, abrir: () -> Unit) {
    val p = k.proximo(hoy)
    val dias = ChronoUnit.DAYS.between(hoy, p)
    Row(Modifier.fillMaxWidth().pulsable(0.98f, alTocar = abrir).padding(horizontal = Medida.xs, vertical = Medida.s), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(k.nombre, style = Letra.cuerpoFuerte, color = Lienzo.tinta)
            Text("${k.dia} de ${Fechas.meses[k.mes - 1]}" + (k.anio?.let { ", cumple ${p.year - it}" } ?: ""), style = Letra.pie, color = Lienzo.tintaSecundaria)
        }
        Text(when (dias) { 0L -> "hoy"; 1L -> "mañana"; else -> "en $dias días" }, style = Letra.pieFuerte, color = if (dias <= 7) Lienzo.naranjaProfundo else Lienzo.tintaSecundaria)
    }
}

private data class CamposCumple(val nombre: String, val fecha: LocalDate, val conAnio: Boolean, val notas: String)

@Composable
fun EditorCumple(a: CumpleAbierto, guardar: suspend (List<Operacion>) -> Boolean, cerrarHoja: () -> Unit) {
    val inicial = remember {
        val k = a.cumple
        // Sin año, uno bisiesto: el 29 de febrero también vale.
        CamposCumple(k?.nombre ?: "", if (k == null) Fechas.dia() else LocalDate.of(k.anio ?: 2000, k.mes, k.dia), k?.anio != null, k?.notas ?: "")
    }
    var c by remember { mutableStateOf(inicial) }
    var pide by remember { mutableStateOf<String?>(null) }
    var guardando by remember { mutableStateOf(false) }
    val alcance = rememberCoroutineScope()
    val foco = remember { FocusRequester() }
    Hoja(cerrarHoja, intentarCerrar = { if (c != inicial) { pide = "descartar"; false } else true }) { cerrar ->
        fun enviar(op: Operacion) {
            if (guardando) return
            guardando = true
            alcance.launch { if (guardar(listOf(op))) cerrar() else guardando = false }
        }
        Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(horizontal = Medida.margen), verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
            Text(if (a.cumple == null) "nuevo cumpleaños." else "cumpleaños.", style = Letra.titulo, color = Lienzo.tinta, modifier = Modifier.semantics { heading() })
            Column(Modifier.tarjeta(relleno = Medida.s)) {
                CampoTexto(c.nombre, { c = c.copy(nombre = it) }, "de quién es.", Modifier.focusRequester(foco), Letra.tituloTarjeta)
                Separador()
                FilaValor("el día.", "${c.fecha.dayOfMonth} de ${Fechas.meses[c.fecha.monthValue - 1]}" + if (c.conAnio) " de ${c.fecha.year}" else "") { pide = "fecha" }
                Separador()
                Interruptor("sé el año.", if (c.conAnio) "bitácora te dice cuántos cumple." else "sin el año no se cuenta la edad.", c.conAnio) { c = c.copy(conAnio = it) }
            }
            Column(Modifier.tarjeta(relleno = Medida.s)) { CampoTexto(c.notas, { c = c.copy(notas = it) }, "notas: ideas de regalo, qué le gusta…", lineas = 6) }
            if (a.cumple != null) Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) { Enlace("borrar el cumpleaños.", Lienzo.negativo) { pide = "borrar" } }
        }
        Box(Modifier.padding(horizontal = Medida.margen, vertical = Medida.s)) {
            BotonCapsula(if (guardando) "guardando…" else "guardar.", ancho = true, activo = c.nombre.isNotBlank() && !guardando) {
                enviar(OperacionAjuste.FichaCumple(a.id, c.nombre.trim(), c.fecha.toString(), !c.conAnio, c.notas.trim()))
            }
        }
        when (pide) {
            "fecha" -> ElegirFecha(c.fecha, { pide = null }) { c = c.copy(fecha = it); pide = null }
            "borrar" -> Confirmar("¿borrar este cumpleaños?", si = "borrar.", alCancelar = { pide = null }) { pide = null; enviar(OperacionEvento.Borrar(a.id)) }
            "descartar" -> Confirmar("¿descartar los cambios?", si = "descartar.", no = "seguir.", alCancelar = { pide = null }) { pide = null; cerrar() }
        }
    }
    if (a.cumple == null) LaunchedEffect(Unit) { delay(250); runCatching { foco.requestFocus() } }
}
