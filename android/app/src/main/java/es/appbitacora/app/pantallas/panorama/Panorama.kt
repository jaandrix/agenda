package es.appbitacora.app.pantallas.panorama

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.ui.semantics.stateDescription
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.CabeceraPagina
import es.appbitacora.app.diseno.Chip
import es.appbitacora.app.diseno.Enlace
import es.appbitacora.app.diseno.EstadoVacio
import es.appbitacora.app.diseno.Icono
import es.appbitacora.app.diseno.IconoCuadrado
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.TonoCapsula
import es.appbitacora.app.diseno.TonoIcono
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.diseno.tarjetaOscura
import es.appbitacora.app.datos.CajaLista
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.Ids
import es.appbitacora.app.datos.LecturaPanorama
import es.appbitacora.app.datos.MesPuntual
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.VistaInicio
import es.appbitacora.app.datos.VistaListas
import es.appbitacora.app.datos.VistaPanorama
import es.appbitacora.app.datos.lista
import es.appbitacora.app.datos.texto
import es.appbitacora.app.pantallas.guardados.margenes
import es.appbitacora.app.pantallas.recordarAhora
import kotlinx.coroutines.delay
import java.time.YearMonth

import es.appbitacora.app.diseno.TituloSeccion



/// Lo que se puede deshacer durante siete segundos, como en la web.
internal class Deshacer(val texto: String, val op: Operacion)

private fun nombreMes(m: YearMonth) = "${Fechas.meses[m.monthValue - 1]} ${m.year}"

// PanoramaView.swift: lo que queda hoy, unas cifras que abren su apartado, la puntualidad de cada mes y las listas. Las
// tarjetas elegibles de la web siguen en la web.
@Composable
fun PanoramaPantalla(doc: DocumentoBitacora, hacer: (Operacion) -> Unit, guardar: suspend (List<Operacion>) -> Boolean, avisar: (String) -> Unit,
                     abrirVista: (String) -> Unit, abrirWeb: () -> Unit, volver: () -> Unit) {
    val ahora = recordarAhora()
    val hoy = Fechas.diaLogico(ahora.toInstant())
    val inicio = remember(doc, hoy) { VistaInicio.desde(doc, ahora) }
    val v = remember(doc, hoy) { LecturaPanorama.vista(doc, hoy) }
    val listas = remember(doc, hoy) { VistaListas.desde(doc, "$hoy") }
    var mes by rememberSaveable { mutableStateOf("") }
    val elegido = v.meses.firstOrNull { "${it.mes}" == mes } ?: v.meses.last()
    var editor by remember { mutableStateOf<CajaLista?>(null) }
    var deshacer by remember { mutableStateOf<Deshacer?>(null) }
    val sinDia = inicio.sinDia.count { !it.hecha }

    Box(Modifier.fillMaxSize()) {
        LazyColumn(Modifier.fillMaxSize(), contentPadding = margenes, verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
            item(key = "cabecera") { CabeceraPagina("panorama.", nombreMes(YearMonth.from(hoy)) + ".", volver) }
            item(key = "hoy") { ATenerEnCuenta(inicio) { abrirVista("planner") } }
            item(key = "macro") { Macro(v) }
            item(key = "cifras") {
                Column(verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
                    Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
                        val h = inicio.hechas
                        Cifra("plan", "hoy.", "${inicio.pendientes}", "por hacer, $h ${if (h == 1) "hecha" else "hechas"}.", Modifier.weight(1f)) { abrirVista("planner") }
                        Cifra("plan", "sin día.", "$sinDia", if (sinDia == 1) "tarea esperando día." else "tareas esperando día.", Modifier.weight(1f)) { abrirVista("planner") }
                    }
                    Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
                        Cifra("etiquetas", "listas.", "${listas.pendientes}", "por hacer en ${listas.cajas.size} ${if (listas.cajas.size == 1) "lista" else "listas"}.", Modifier.weight(1f), null)
                        Cifra("panorama", "a su día.", elegido.porcentaje?.let { "$it %" } ?: "sin datos", if (elegido.total == 0) "todavía no hay tareas que contar." else "${elegido.puntuales} de ${elegido.total} en ${Fechas.meses[elegido.mes.monthValue - 1]}.", Modifier.weight(1f), null)
                    }
                }
            }
            item(key = "puntualidad") { Puntualidad(v, elegido) { mes = "${it.mes}" } }
            item(key = "r-listas") {
                Row(Modifier.fillMaxWidth().padding(top = Medida.s), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) { TituloSeccion("listas.") }
                    BotonCapsula("+ nueva lista.", TonoCapsula.BLANCO) { editor = CajaLista(Ids.nuevo("lst"), "", null, false, emptyList(), 0, 0, false) }
                }
            }
            if (listas.cajas.isEmpty()) item(key = "sin-listas") { Column(Modifier.tarjeta()) { EstadoVacio("cajas de tareas con subtareas, para organizarte. se ven igual en el ordenador.", "etiquetas") } }
            items(listas.cajas, key = { it.id }) { c -> CajaListaTarjeta(c, listas, doc, hacer, guardar, avisar, { editor = c }) { deshacer = it } }
            item(key = "web") { Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) { Enlace("las tarjetas elegibles, en la web.") { abrirWeb() } } }
        }
        deshacer?.let { d ->
            LaunchedEffect(d) { delay(7000); if (deshacer === d) deshacer = null }
            Row(Modifier.align(Alignment.BottomCenter).padding(start = Medida.margen, end = Medida.margen, bottom = Medida.reservaBarra + Medida.s).fillMaxWidth()
                .clip(RoundedCornerShape(Medida.radioControl)).background(Lienzo.oscuro).padding(horizontal = Medida.m), verticalAlignment = Alignment.CenterVertically) {
                Text(d.texto, style = Letra.pie, color = Lienzo.sobreOscuro, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                Enlace("deshacer.", Lienzo.sobreOscuro) { deshacer = null; hacer(d.op) }
            }
        }
    }
    editor?.let { c -> EditorCaja(c, listas.cajas.none { it.id == c.id }, guardar) { editor = null } }
}

@Composable
private fun ATenerEnCuenta(v: VistaInicio, abrir: () -> Unit) {
    val quedan = v.agenda.filter { !it.hecha }
    Column(Modifier.tarjetaOscura().pulsable(0.98f, alTocar = abrir), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
            IconoCuadrado("plan", TonoIcono.TRANSLUCIDO, Medida.iconoPequeno)
            Text("a tener en cuenta.", style = Letra.pieFuerte, color = Lienzo.sobreOscuroSuave, modifier = Modifier.weight(1f))
            Icono("derecha", Lienzo.sobreOscuroTenue, tamano = 14.dp)
        }
        if (quedan.isEmpty()) Text(if (v.hechas > 0) "hoy ya está todo hecho." else "nada pendiente para hoy.", style = Letra.tituloTarjeta, color = Lienzo.sobreOscuro)
        quedan.take(3).forEach { c ->
            Row(horizontalArrangement = Arrangement.spacedBy(Medida.s), verticalAlignment = Alignment.CenterVertically) {
                Text(c.hora ?: "hoy", style = Letra.hora, color = if (c.hora == null) Lienzo.sobreOscuroTenue else Lienzo.hoySobreOscuro, modifier = Modifier.width(44.dp))
                Text(c.titulo, style = Letra.cuerpoFuerte, color = Lienzo.sobreOscuro, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
        if (quedan.size > 3) Text("y ${quedan.size - 3} más.", style = Letra.pie, color = Lienzo.sobreOscuroSuave)
    }
}

@Composable
private fun Macro(v: VistaPanorama) {
    Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
        Text(if (v.dias == 0) "tu bitácora." else "tu bitácora, ${v.dias} ${if (v.dias == 1) "día" else "días"}.", style = Letra.pieFuerte, color = Lienzo.tintaSecundaria)
        Row(horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
            listOf(v.hechasSemana to if (v.hechasSemana == 1) "tarea hecha esta semana." else "tareas hechas esta semana.", v.eventosMes to if (v.eventosMes == 1) "evento este mes." else "eventos este mes.",
                v.viajes to if (v.viajes == 1) "viaje este año." else "viajes este año.", v.rutinas to if (v.rutinas == 1) "rutina activa." else "rutinas activas.").forEach { (n, t) ->
                Column(Modifier.weight(1f)) {
                    Text("$n", style = Letra.cuentaAtras, color = Lienzo.tinta)
                    Text(t, style = Letra.pie, color = Lienzo.tintaSecundaria)
                }
            }
        }
    }
}

@Composable
private fun Cifra(icono: String, rotulo: String, cifra: String, pie: String, modifier: Modifier, abrir: (() -> Unit)?) {
    Column(modifier.fillMaxHeight().tarjeta().then(if (abrir == null) Modifier else Modifier.pulsable(0.97f, alTocar = abrir)), verticalArrangement = Arrangement.spacedBy(Medida.xxs)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconoCuadrado(icono, TonoIcono.CLARO, Medida.iconoPequeno)
            Spacer(Modifier.weight(1f))
            if (abrir != null) Icono("derecha", Lienzo.tintaTerciaria, tamano = 14.dp)
        }
        Text(cifra, style = if (cifra.length > 5) Letra.cuentaAtras else Letra.numeroGrande, color = Lienzo.tinta)
        Text(rotulo, style = Letra.pieFuerte, color = Lienzo.tintaSecundaria)
        Text(pie, style = Letra.pie, color = Lienzo.tintaSecundaria)
    }
}

/// Barras planas, una por mes; tocar una la elige.
@Composable
private fun Puntualidad(v: VistaPanorama, elegido: MesPuntual, elegir: (MesPuntual) -> Unit) {
    Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("puntualidad.", style = Letra.pieFuerte, color = Lienzo.tintaSecundaria, modifier = Modifier.weight(1f))
            Chip(nombreMes(elegido.mes))
        }
        Text(if (elegido.total == 0) "ninguna tarea con día se completó ese mes." else "${elegido.porcentaje} %, ${elegido.puntuales} de ${elegido.total} tareas hechas el día previsto.", style = Letra.cuerpoFuerte, color = Lienzo.tinta)
        Row(horizontalArrangement = Arrangement.spacedBy(Medida.xxs)) {
            v.meses.forEach { m ->
                val on = m.mes == elegido.mes
                val dice = m.porcentaje?.let { "$it por ciento, ${m.puntuales} de ${m.total}" } ?: "sin tareas que contar"
                Column(Modifier.weight(1f).pulsable(0.92f) { elegir(m) }.semantics(mergeDescendants = true) { contentDescription = nombreMes(m.mes); stateDescription = dice; selected = on },
                    horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(Medida.xxs)) {
                    Box(Modifier.fillMaxWidth().height(56.dp).clip(RoundedCornerShape(5.dp)).background(Lienzo.sutil), contentAlignment = Alignment.BottomCenter) {
                        m.porcentaje?.let { Box(Modifier.fillMaxWidth().height((56f * it / 100).coerceAtLeast(3f).dp).clip(RoundedCornerShape(5.dp)).background(if (on) Lienzo.tinta else Lienzo.tintaTerciaria)) }
                    }
                    Text(Fechas.meses[m.mes.monthValue - 1].take(1), style = Letra.pie, color = if (on) Lienzo.tinta else Lienzo.tintaTerciaria)
                }
            }
        }
        Text((if (v.desde == null) "aún sin datos." else "datos desde el ${Fechas.desdeIso(v.desde)?.let { "${it.dayOfMonth} de ${Fechas.meses[it.monthValue - 1]} de ${it.year}" } ?: v.desde}.") +
            " cuentan las tareas del plan con día; no entran las rutinas, los eventos ni las entregas.", style = Letra.pie, color = Lienzo.tintaSecundaria)
    }
}
