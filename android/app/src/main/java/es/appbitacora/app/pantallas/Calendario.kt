package es.appbitacora.app.pantallas

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.EventoDia
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.LecturaCalendario
import es.appbitacora.app.datos.LecturaPlan
import es.appbitacora.app.datos.TareaPlan
import es.appbitacora.app.diseno.BotonRedondo
import es.appbitacora.app.diseno.CabeceraPagina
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
import java.time.LocalDate
import java.time.YearMonth

// CalendarioView.swift, en lectura: el mes en rejilla con puntitos por tipo y, debajo, el día elegido (eventos con el
// símbolo de su categoría y las tareas del plan de ese día).
@Composable
fun CalendarioPantalla(doc: DocumentoBitacora, abrir: (TareaPlan) -> Unit, abrirEvento: (EventoDia, LocalDate) -> Unit, apuntar: (LocalDate) -> Unit, marcar: (TareaPlan) -> Unit) {
    val hoy = Fechas.diaLogico(recordarAhora().toInstant())
    var mesTexto by rememberSaveable { mutableStateOf(YearMonth.from(hoy).toString()) }
    var diaTexto by rememberSaveable { mutableStateOf(hoy.toString()) }
    val mes = YearMonth.parse(mesTexto)
    val dia = LocalDate.parse(diaTexto)
    val porDia = remember(doc, mes) { LecturaCalendario.mes(doc, mes) }
    val conTareas = remember(doc, hoy) { LecturaPlan.diasConTareas(doc, hoy) }
    val eventos = remember(doc, dia) { LecturaCalendario.mes(doc, YearMonth.from(dia))[dia].orEmpty() }
    val tareas = remember(doc, dia, hoy) { LecturaPlan.vista(doc, dia, hoy).tareas }

    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = Medida.margen, end = Medida.margen, top = Medida.xs, bottom = Medida.reservaBarra + Medida.xl),
        verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas),
    ) {
        item { CabeceraPagina("calendario.", subtitulo = "${Fechas.meses[mes.monthValue - 1]} de ${mes.year}.") }
        item {
            Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    BotonRedondo("mes anterior", TonoRedondo.SUTIL, 32.dp, alTocar = { mesTexto = mes.minusMonths(1).toString() }) {
                        Icono("izquierda", it, tamano = 14.dp)
                    }
                    Text(Fechas.meses[mes.monthValue - 1] + ".", style = Letra.seccion, color = Lienzo.tinta, modifier = Modifier.weight(1f).padding(start = Medida.xs))
                    if (mes != YearMonth.from(hoy) || dia != hoy) {
                        Text("hoy.", style = Letra.enlace, color = Lienzo.tinta, modifier = Modifier.pulsable(0.94f) {
                            mesTexto = YearMonth.from(hoy).toString(); diaTexto = hoy.toString()
                        }.padding(horizontal = Medida.xs))
                    }
                    BotonRedondo("mes siguiente", TonoRedondo.SUTIL, 32.dp, alTocar = { mesTexto = mes.plusMonths(1).toString() }) {
                        Icono("derecha", it, tamano = 14.dp)
                    }
                }
                Row(Modifier.fillMaxWidth()) {
                    Fechas.diasCortos.forEach {
                        Text(it, style = Letra.pie, color = Lienzo.tintaTerciaria, modifier = Modifier.weight(1f),
                            textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                    }
                }
                val primero = mes.atDay(1)
                val hueco = primero.dayOfWeek.value - 1
                val celdas = hueco + mes.lengthOfMonth()
                for (fila in 0 until (celdas + 6) / 7) {
                    Row(Modifier.fillMaxWidth()) {
                        for (col in 0 until 7) {
                            val n = fila * 7 + col - hueco + 1
                            Box(Modifier.weight(1f)) {
                                if (n in 1..mes.lengthOfMonth()) {
                                    val d = mes.atDay(n)
                                    val tipos = (porDia[d].orEmpty().map { TipoPunto.de(it.tipo) } + if (d in conTareas) listOf(TipoPunto.TAREA) else emptyList())
                                        .distinct().sortedBy { it.ordinal }
                                    CeldaDia(d, d == dia, d == hoy, tipos) { diaTexto = d.toString() }
                                }
                            }
                        }
                    }
                }
            }
        }
        item { TituloSeccion((if (dia == hoy) "hoy" else Fechas.corta(dia)) + ".", accion = "+ apuntar." to { apuntar(dia) }) }
        if (eventos.isEmpty() && tareas.isEmpty()) {
            item { Box(Modifier.tarjeta()) { EstadoVacio("nada este día.", "calendario") } }
        }
        items(eventos) { e -> FilaEvento(e) { abrirEvento(e, dia) } }
        items(tareas) { t -> FilaTareaTarjeta(t, hoy, abrir, marcar) }
    }
}

@Composable
private fun CeldaDia(d: LocalDate, elegido: Boolean, hoy: Boolean, tipos: List<TipoPunto>, tocar: () -> Unit) {
    Column(
        Modifier.fillMaxWidth().aspectRatio(0.9f).padding(2.dp).clip(RoundedCornerShape(12.dp))
            .background(if (elegido) Lienzo.placaElegido else Color.Transparent)
            .pulsable(0.92f, alTocar = tocar)
            .semantics(mergeDescendants = true) { contentDescription = Fechas.corta(d) + if (tipos.isEmpty()) "" else ", con cosas"; selected = elegido },
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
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
        Spacer(Modifier.height(3.dp))
        Row(Modifier.height(5.dp), horizontalArrangement = Arrangement.spacedBy(2.dp)) {
            tipos.take(3).forEach { Puntito(it.color, 4.5.dp) }
        }
    }
}
