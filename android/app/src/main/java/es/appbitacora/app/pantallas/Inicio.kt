package es.appbitacora.app.pantallas

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import es.appbitacora.app.datos.Cosa
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.EventoDia
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.TareaPlan
import es.appbitacora.app.datos.VistaInicio
import es.appbitacora.app.diseno.BotonRedondo
import es.appbitacora.app.diseno.CabeceraMarca
import es.appbitacora.app.diseno.EstadoVacio
import es.appbitacora.app.diseno.Icono
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.Puntito
import es.appbitacora.app.diseno.TipoPunto
import es.appbitacora.app.diseno.TituloSeccion
import es.appbitacora.app.diseno.TonoRedondo
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.diseno.tarjetaOscura
import es.appbitacora.app.nucleo.EstadoSync
import java.time.LocalDate
import java.time.ZonedDateTime

// InicioView.swift: el saludo con la cuenta del día, la semana con sus puntitos, «lo siguiente.» en la tarjeta oscura y el
// día en filas (eventos y tareas por hora), con «pendientes sin día.» debajo.
@Composable
fun InicioPantalla(doc: DocumentoBitacora, estado: EstadoSync, correo: String?, abrir: (TareaPlan) -> Unit, abrirEvento: (EventoDia, LocalDate) -> Unit,
                   verMenu: () -> Unit, verPlan: () -> Unit, marcar: (TareaPlan) -> Unit) {
    var elegido by rememberSaveable { mutableStateOf<String?>(null) }
    val ahora = recordarAhora()
    val v = remember(doc, elegido, ahora.toLocalDate(), ahora.hour) { VistaInicio.desde(doc, ahora, elegido?.let { LocalDate.parse(it) }) }
    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = Medida.margen, end = Medida.margen, top = Medida.xs, bottom = Medida.reservaBarra + Medida.xl),
        verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas),
    ) {
        item {
            CabeceraMarca {
                EstadoNube(estado)
                Avatar(correo, verMenu)
            }
        }
        item {
            Column(Modifier.fillMaxWidth().padding(vertical = Medida.m), horizontalAlignment = Alignment.CenterHorizontally) {
                Text(v.saludo, style = Letra.titulo, color = Lienzo.tinta, textAlign = TextAlign.Center)
                Text(v.contexto, style = Letra.cuerpo, color = Lienzo.tintaSecundaria, textAlign = TextAlign.Center)
            }
        }
        item { TarjetaSemana(v.semana, v.dia, v.hoy, v.tipos, { n -> elegido = v.dia.plusDays(7L * n).toString() }) { d -> elegido = if (d == v.hoy) null else d.toString() } }
        item { Siguiente(v, ahora) }
        item { TituloSeccion(v.nombreDia + ".", accion = "ver el plan." to verPlan) }
        if (v.agenda.isEmpty()) {
            item { Box(Modifier.tarjeta()) { EstadoVacio(if (v.dia == v.hoy) "nada para hoy." else "nada este día.") } }
        } else {
            items(v.agenda) { FilaCosa(it, v.hoy, abrir, { e -> abrirEvento(e, v.dia) }, marcar) }
        }
        if (v.sinDia.isNotEmpty()) {
            item { TituloSeccion("pendientes sin día.", detalle = "${v.sinDia.size}") }
            items(v.sinDia.take(5)) { t ->
                FilaTareaTarjeta(t, v.hoy, abrir, marcar)
            }
        }
    }
}

@Composable
private fun FilaCosa(c: Cosa, hoy: LocalDate, abrir: (TareaPlan) -> Unit, abrirEvento: (EventoDia) -> Unit, marcar: (TareaPlan) -> Unit) {
    val t = c.tarea
    val e = c.evento
    if (t != null) FilaTareaTarjeta(t, hoy, abrir, marcar)
    else if (e != null) FilaEvento(e) { abrirEvento(e) }
}

@Composable
fun EstadoNube(estado: EstadoSync) {
    val texto = when {
        estado.sincronizando && estado.pendientes > 0 -> "guardando…"
        estado.pendientes > 0 && !estado.sinRed && estado.error == null -> "${estado.pendientes} sin subir"
        estado.sinRed -> "sin conexión"
        estado.error != null -> "sin sincronizar"
        else -> null
    } ?: return
    Text(texto, style = Letra.pie, color = Lienzo.tintaSecundaria, modifier = Modifier.padding(end = Medida.xs))
}

@Composable
private fun Avatar(correo: String?, tocar: () -> Unit) {
    Box(Modifier.size(32.dp).pulsable(0.9f, alTocar = tocar).semantics { contentDescription = "menú y cuenta" }.clip(CircleShape).background(Lienzo.oscuro), contentAlignment = Alignment.Center) {
        Text((correo?.firstOrNull() ?: 'b').lowercase(), style = Letra.pieFuerte, color = Lienzo.sobreOscuro)
    }
}

// SemanaFlotante / CarruselDias: tarjeta blanca con el mes arriba, la semana lunes-domingo y, en el día elegido, la placa
// carbón; puntitos por tipo debajo de cada número.
@Composable
fun TarjetaSemana(semana: List<LocalDate>, dia: LocalDate, hoy: LocalDate, tipos: Map<LocalDate, List<TipoPunto>>, pasar: (Int) -> Unit, elegir: (LocalDate) -> Unit) {
    Column(Modifier.tarjeta(relleno = Medida.s), verticalArrangement = Arrangement.spacedBy(Medida.xxs)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(Fechas.meses[dia.monthValue - 1] + ".", style = Letra.seccion, color = Lienzo.tinta, modifier = Modifier.weight(1f).padding(start = Medida.xs))
            if (dia != hoy) Text("hoy.", style = Letra.enlace, color = Lienzo.tinta, modifier = Modifier.pulsable(0.94f) { elegir(hoy) }.padding(Medida.xs))
            BotonRedondo("semana anterior", TonoRedondo.SUTIL, 30.dp, { pasar(-1) }) { Icono("izquierda", it, tamano = 13.dp) }
            BotonRedondo("semana siguiente", TonoRedondo.SUTIL, 30.dp, { pasar(1) }) { Icono("derecha", it, tamano = 13.dp) }
        }
        Row(Modifier.fillMaxWidth()) {
            semana.forEachIndexed { i, d -> DiaSemana(Fechas.diasCortos[i], d, d == dia, d == hoy, tipos[d].orEmpty(), Modifier.weight(1f)) { elegir(d) } }
        }
    }
}

@Composable
private fun DiaSemana(letra: String, d: LocalDate, elegido: Boolean, hoy: Boolean, tipos: List<TipoPunto>,
                      modifier: Modifier, tocar: () -> Unit) {
    Column(modifier.pulsable(0.92f, alTocar = tocar).semantics(mergeDescendants = true) { contentDescription = Fechas.corta(d) }, horizontalAlignment = Alignment.CenterHorizontally) {
        Column(
            Modifier.fillMaxWidth().padding(horizontal = 2.dp).clip(RoundedCornerShape(16.dp)).background(if (elegido) Lienzo.placaElegido else androidx.compose.ui.graphics.Color.Transparent)
                .padding(vertical = Medida.xs),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Text(letra, style = Letra.pie, color = if (elegido) Lienzo.sobreOscuroSuave else Lienzo.tintaTerciaria)
            Text(
                "${d.dayOfMonth}",
                style = if (elegido || hoy) Letra.numero else Letra.dia,
                color = when {
                    elegido && hoy -> Lienzo.hoySobreOscuro
                    elegido -> Lienzo.sobreOscuro
                    hoy -> Lienzo.naranjaProfundo
                    else -> Lienzo.tinta
                },
            )
            Row(Modifier.height(5.dp), horizontalArrangement = Arrangement.spacedBy(2.dp)) {
                tipos.take(3).forEach { Puntito(it.color, 4.5.dp) }
            }
        }
    }
}

// BloqueSiguiente: lo siguiente con hora (o la siguiente tarea útil; si no hay nada, «día despejado.»).
@Composable
private fun Siguiente(v: VistaInicio, ahora: ZonedDateTime) {
    val esHoy = v.dia == v.hoy
    val ahoraMin = (if (ahora.hour < Fechas.HORA_CAMBIO) 24 + ahora.hour else ahora.hour) * 60 + ahora.minute
    val conHora = v.agenda.firstOrNull { !it.hecha && (Fechas.minutos(it.hora) ?: -1) >= (if (esHoy) ahoraMin else 0) }
    val tarea = v.agenda.firstOrNull { !it.hecha && it.tarea != null }
    Column(Modifier.tarjetaOscura(), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
        val m = Fechas.minutos(conHora?.hora)
        if (conHora != null && m != null) {
            Etiqueta(if (esHoy) "siguiente, ${falta(m - ahoraMin)}." else if (v.dia > v.hoy) "lo primero." else "a esa hora.")
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
                Text(conHora.hora ?: "", style = Letra.numeroGrande, color = Lienzo.sobreOscuro)
                Column {
                    Text(conHora.titulo, style = Letra.tituloTarjeta, color = Lienzo.sobreOscuro, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    if (conHora.notas.isNotEmpty()) Text(conHora.notas, style = Letra.detalle, color = Lienzo.sobreOscuroSuave, maxLines = 1)
                }
            }
        } else if (tarea != null) {
            Etiqueta("lo siguiente.")
            Text(tarea.titulo, style = Letra.tituloTarjeta, color = Lienzo.sobreOscuro, maxLines = 2, overflow = TextOverflow.Ellipsis)
        } else {
            Etiqueta("ahora.")
            Text("día despejado.", style = Letra.titulo, color = Lienzo.sobreOscuro)
        }
    }
}

@Composable
private fun Etiqueta(s: String) = Text(s, style = Letra.pieFuerte, color = Lienzo.sobreOscuroSuave)

fun falta(m: Int): String = when {
    m <= 0 -> "ya"
    m < 60 -> "en $m min"
    m % 60 == 0 -> "en ${m / 60} h"
    else -> "en ${m / 60} h ${m % 60} min"
}
