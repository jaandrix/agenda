package es.appbitacora.app.pantallas.notas

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import es.appbitacora.app.datos.Carta
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.FichaNota
import es.appbitacora.app.datos.Ids
import es.appbitacora.app.datos.LecturaNotas
import es.appbitacora.app.datos.MotivoCarta
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionNota
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.CabeceraPagina
import es.appbitacora.app.diseno.CampoTexto
import es.appbitacora.app.diseno.Chip
import es.appbitacora.app.diseno.Chips
import es.appbitacora.app.diseno.Confirmar
import es.appbitacora.app.diseno.ElegirFecha
import es.appbitacora.app.diseno.Enlace
import es.appbitacora.app.diseno.EstadoVacio
import es.appbitacora.app.diseno.EtiquetaSeccion
import es.appbitacora.app.diseno.FilaValor
import es.appbitacora.app.diseno.Hoja
import es.appbitacora.app.diseno.Icono
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.Separador
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.pantallas.recordarAhora
import kotlinx.coroutines.launch
import java.time.LocalDate

private const val MAX_NOTA = 5000

// NotasView.swift: escribir una, buscar y leerlas en el sitio. Cambiarlas y borrarlas, en la web.
@Composable
fun NotasPantalla(doc: DocumentoBitacora, volver: () -> Unit, avisar: (String) -> Unit, cerrarCarta: (FichaNota) -> Unit, guardar: suspend (List<Operacion>) -> Boolean) {
    val hoy = Fechas.dia(recordarAhora().toInstant())
    val todas = remember(doc, hoy) { LecturaNotas.fichas(doc, hoy) }
    var filtro by rememberSaveable { mutableStateOf("") }
    var abierta by rememberSaveable { mutableStateOf<String?>(null) }
    var abriendo by remember { mutableStateOf<FichaNota?>(null) }
    val alcance = rememberCoroutineScope()
    val lista = remember(todas, filtro) { LecturaNotas.buscar(todas, filtro) }
    val conMeses = todas.size > 8 || todas.any { it.suelta }
    fun abrir(n: FichaNota) { alcance.launch { if (guardar(listOf(OperacionNota.Abrir(n.id, Fechas.isoUtc(System.currentTimeMillis()))))) abierta = n.id } }

    LazyColumn(
        Modifier.fillMaxSize().imePadding(),
        contentPadding = PaddingValues(start = Medida.margen, end = Medida.margen, top = Medida.xs, bottom = Medida.reservaBarra + Medida.xl),
        verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas),
    ) {
        item(key = "cabecera") { CabeceraPagina("notas.", when (todas.size) { 0 -> "ninguna todavía."; 1 -> "1 nota."; else -> "${todas.size} notas." }, volver) }
        item(key = "nueva") { NotaNueva(guardar) }
        if (todas.size > 1) item(key = "buscar") {
            Row(Modifier.fillMaxWidth().clip(CircleShape).background(Lienzo.tarjeta).padding(horizontal = Medida.m), verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
                Icono("buscar", Lienzo.tintaTerciaria, tamano = 16.dp)
                CampoTexto(filtro, { filtro = it }, "buscar en tus notas.", Modifier.weight(1f), teclado = KeyboardOptions(imeAction = ImeAction.Search))
            }
        }
        if (todas.isEmpty()) item(key = "vacio") { Box(Modifier.tarjeta()) { EstadoVacio("lo que escribas aquí se ve también en la web.", "notas") } }
        else if (lista.isEmpty()) item(key = "nada") { Box(Modifier.tarjeta()) { EstadoVacio("ninguna nota con «${filtro.trim()}».", "notas") } }
        lista.groupBy { if (it.suelta) "sueltas" else LecturaNotas.mes(it.dia) }.forEach { (grupo, notas) ->
            if (conMeses) item(key = "g_$grupo") { EtiquetaSeccion("$grupo.") }
            items(notas, key = { "n_" + it.id }) { n ->
                FilaNota(n, hoy, abierta == n.id, { abierta = if (abierta == n.id) null else n.id }, avisar, { cerrarCarta(n) }) { if (n.yaSePuede) abrir(n) else abriendo = n }
            }
        }
    }
    abriendo?.let { n ->
        Confirmar("aún no es el momento.", n.cuerpo + " puedes abrirla antes, pero ya no volverá a cerrarse sola.", si = "abrirla ya.", no = "esperar.", alCancelar = { abriendo = null }) {
            abriendo = null; abrir(n)
        }
    }
}

@Composable
private fun NotaNueva(guardar: suspend (List<Operacion>) -> Boolean) {
    var texto by rememberSaveable { mutableStateOf("") }
    var suelta by rememberSaveable { mutableStateOf(false) }
    // El id se conserva hasta que está guardada: si «guardar.» llega dos veces, la nota sale una.
    var id by rememberSaveable { mutableStateOf(Ids.nuevo("note")) }
    var guardando by remember { mutableStateOf(false) }
    val alcance = rememberCoroutineScope()
    val foco = LocalFocusManager.current
    Column(Modifier.tarjeta(relleno = Medida.s).animateContentSize(), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
        CampoTexto(texto, { texto = it.take(MAX_NOTA) }, "escribe una nota.", lineas = 8)
        if (texto.isNotBlank()) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Chips(listOf(false to "de hoy.", true to "suelta."), suelta, Modifier.weight(1f)) { suelta = it }
                BotonCapsula("guardar.", activo = !guardando) {
                    val limpio = texto.trim()
                    guardando = true
                    foco.clearFocus()
                    alcance.launch {
                        if (guardar(listOf(OperacionNota.Crear(id, if (suelta) null else Fechas.dia().toString(), limpio, Fechas.isoUtc(System.currentTimeMillis()))))) {
                            if (texto.trim() == limpio) texto = ""
                            id = Ids.nuevo("note")
                        }
                        guardando = false
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun FilaNota(n: FichaNota, hoy: LocalDate, abierta: Boolean, tocar: () -> Unit, avisar: (String) -> Unit, cerrar: () -> Unit, abrir: () -> Unit) {
    val contexto = LocalContext.current
    Column(Modifier.tarjeta().animateContentSize(), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
        Column(Modifier.fillMaxWidth().pulsable(0.98f, alTocar = tocar), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
                Text(n.titulo, style = Letra.tituloTarjeta, color = Lienzo.tinta, modifier = Modifier.weight(1f), maxLines = if (abierta) 6 else 2, overflow = TextOverflow.Ellipsis)
                Text(cuando(n, hoy), style = Letra.pie, color = Lienzo.tintaSecundaria)
            }
            if (!abierta && n.extracto.isNotEmpty()) Text(n.extracto, style = Letra.detalle, color = Lienzo.tintaSecundaria, maxLines = 2, overflow = TextOverflow.Ellipsis)
        }
        if (abierta && n.cuerpo.isNotEmpty()) SelectionContainer { Text(n.cuerpo, style = Letra.cuerpo, color = Lienzo.tinta) }
        if (n.etiquetas.isNotEmpty()) FlowRow(horizontalArrangement = Arrangement.spacedBy(Medida.xxs), verticalArrangement = Arrangement.spacedBy(Medida.xxs)) { n.etiquetas.forEach { Chip(it) } }
        if (n.cerrada) { if (abierta || n.yaSePuede) Enlace("abrir la carta.", alTocar = abrir) }
        else if (abierta) Row(horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
            Enlace("copiar.") {
                contexto.getSystemService(ClipboardManager::class.java)?.setPrimaryClip(ClipData.newPlainText("nota", n.completo))
                // Desde Android 13 el sistema ya enseña lo copiado.
                if (android.os.Build.VERSION.SDK_INT < 33) avisar("copiada.")
            }
            Enlace("compartir.") { compartir(contexto, n.completo) }
            if (n.suelta) Enlace("cerrar con llave.", alTocar = cerrar)
        }
    }
}

private fun compartir(contexto: Context, texto: String) {
    val i = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, texto)
    runCatching { contexto.startActivity(Intent.createChooser(i, null)) }
}

private fun cuando(n: FichaNota, hoy: LocalDate): String {
    val iso = if (n.suelta) n.cambiada else n.dia
    val d = Fechas.desdeIso(iso) ?: return ""
    if (d == hoy && n.hora != null) return "hoy, ${n.hora}"
    if (d == hoy || d == hoy.minusDays(1)) return Fechas.relativa(d, hoy)
    return "${d.dayOfMonth} ${Fechas.meses[d.monthValue - 1].take(3)}" + if (d.year == hoy.year) "" else " ${d.year}"
}

/// Hasta un día o hasta que pase algo (HojaCerrarCarta.swift).
@Composable
fun CerrarCartaHoja(n: FichaNota, doc: DocumentoBitacora, guardar: suspend (List<Operacion>) -> Boolean, avisar: (String) -> Unit, cerrarHoja: () -> Unit) {
    val hoy = remember { Fechas.dia() }
    val motivos = remember { Carta.motivos(doc, hoy) }
    var dia by remember { mutableStateOf(hoy.plusDays(1)) }
    var motivo by remember { mutableStateOf<MotivoCarta?>(null) }
    var eligiendo by remember { mutableStateOf(false) }
    var guardando by remember { mutableStateOf(false) }
    val alcance = rememberCoroutineScope()
    Hoja(cerrarHoja) { cerrar ->
        Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(horizontal = Medida.margen), verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
            Text("cerrar con llave.", style = Letra.titulo, color = Lienzo.tinta, modifier = Modifier.semantics { heading() })
            Column(Modifier.tarjeta(relleno = Medida.s)) {
                EtiquetaSeccion("se abre.")
                Opcion("un día concreto.", motivo == null) { motivo = null }
                if (motivo == null) FilaValor("el día.", Fechas.corta(dia) + if (dia.year == hoy.year) "" else " de ${dia.year}") { eligiendo = true }
                motivos.forEach { m -> Separador(); Opcion(m.frase, motivo == m) { motivo = m } }
            }
            Text("no podrás leerla ni cambiarla hasta entonces, salvo que decidas abrirla antes. no es un cifrado ni lleva contraseña: el texto sigue en tus datos y sale en tu copia de seguridad.",
                style = Letra.pie, color = Lienzo.tintaSecundaria)
        }
        Box(Modifier.padding(horizontal = Medida.margen, vertical = Medida.s)) {
            BotonCapsula("cerrarla.", ancho = true, activo = !guardando) {
                guardando = true
                alcance.launch {
                    if (guardar(listOf(OperacionNota.Cerrar(n.id, if (motivo == null) dia.toString() else null, motivo, Fechas.isoUtc(System.currentTimeMillis()))))) { avisar("carta cerrada."); cerrar() }
                    else guardando = false
                }
            }
        }
        if (eligiendo) ElegirFecha(dia, { eligiendo = false }) { eligiendo = false; if (it > hoy) dia = it else avisar("tiene que ser a partir de mañana.") }
    }
}

@Composable
private fun Opcion(texto: String, elegida: Boolean, tocar: () -> Unit) {
    Row(Modifier.fillMaxWidth().pulsable(0.98f, alTocar = tocar).padding(vertical = Medida.s), verticalAlignment = Alignment.CenterVertically) {
        Text(texto, style = if (elegida) Letra.cuerpoFuerte else Letra.cuerpo, color = Lienzo.tinta, modifier = Modifier.weight(1f))
        if (elegida) Icono("hecho", Lienzo.naranjaProfundo, tamano = 16.dp)
    }
}
