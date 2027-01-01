package es.appbitacora.app.pantallas.plan

import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import es.appbitacora.app.datos.AjustesRecurrente
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.Ids
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionPlan
import es.appbitacora.app.datos.RecurrenteHoy
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.BotonRedondo
import es.appbitacora.app.diseno.CampoTexto
import es.appbitacora.app.diseno.CasillaMarcar
import es.appbitacora.app.diseno.Chips
import es.appbitacora.app.diseno.Confirmar
import es.appbitacora.app.diseno.Enlace
import es.appbitacora.app.diseno.EtiquetaSeccion
import es.appbitacora.app.diseno.Hoja
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.Separador
import es.appbitacora.app.diseno.TonoRedondo
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

class RecurrenteAbierta(val recurrente: RecurrenteHoy?) {
    val id: String = recurrente?.id ?: Ids.nuevo("rec")
}

// EditorRecurrenteView.swift: qué, cada cuánto y las dos opciones (desde que la completas, sin amontonar).
@Composable
fun EditorRecurrente(a: RecurrenteAbierta, guardar: suspend (List<Operacion>) -> Boolean, cerrarHoja: () -> Unit) {
    val hoy = remember { Fechas.diaLogico() }
    val inicial = remember { (a.recurrente?.texto ?: "") to (a.recurrente?.ajustes ?: AjustesRecurrente(diasSemana = listOf(Fechas.diaJs(hoy)), diaMes = hoy.dayOfMonth)) }
    var texto by remember { mutableStateOf(inicial.first) }
    var j by remember { mutableStateOf(inicial.second) }
    var guardando by remember { mutableStateOf(false) }
    var descartar by remember { mutableStateOf(false) }
    var borrar by remember { mutableStateOf(false) }
    val alcance = rememberCoroutineScope()
    val foco = remember { FocusRequester() }
    Hoja(cerrarHoja, intentarCerrar = { if (texto to j != inicial) { descartar = true; false } else true }) { cerrar ->
        // Al pausar o reanudar se guarda también lo que se haya cambiado arriba.
        fun hacer(op: Operacion) {
            guardando = true
            val ops = if (op is OperacionPlan.ActivarRecurrente && texto.isNotBlank() && texto to j != inicial) listOf(OperacionPlan.GuardarRecurrente(a.id, texto.trim(), j, hoy.toString()), op) else listOf(op)
            alcance.launch { if (guardar(ops)) cerrar() else guardando = false }
        }
        Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(horizontal = Medida.margen),
            verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
            Text(if (a.recurrente == null) "tarea que se repite." else "se repite.", style = Letra.titulo, color = Lienzo.tinta, modifier = Modifier.semantics { heading() })
            Box(Modifier.tarjeta(relleno = Medida.s)) {
                CampoTexto(texto, { texto = it }, "qué hay que hacer.", Modifier.focusRequester(foco), Letra.tituloTarjeta, lineas = 3)
            }
            Column(Modifier.tarjeta(relleno = Medida.s).animateContentSize(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
                EtiquetaSeccion("cada cuánto.")
                Chips(listOf("diaria" to "cada día.", "semanal" to "por semana.", "mensual" to "cada mes.", "intervalo" to "cada x días."), j.frecuencia) { j = j.copy(frecuencia = it) }
                when (j.frecuencia) {
                    "semanal" -> Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        Fechas.diasCortos.forEachIndexed { i, nombre ->
                            val d = (i + 1) % 7
                            val on = d in j.diasSemana
                            Box(
                                Modifier.weight(1f).height(Medida.toque).clip(RoundedCornerShape(Medida.radioIcono)).background(if (on) Lienzo.oscuro else Lienzo.sutil)
                                    .pulsable(0.93f) { if (!on) j = j.copy(diasSemana = j.diasSemana + d) else if (j.diasSemana.size > 1) j = j.copy(diasSemana = j.diasSemana - d) }
                                    .semantics { selected = on; contentDescription = Fechas.diasLargos[i] },
                                contentAlignment = Alignment.Center,
                            ) { Text(nombre, style = Letra.pieFuerte, color = if (on) Lienzo.sobreOscuro else Lienzo.tinta) }
                        }
                    }
                    "mensual" -> Cuenta("el día", j.diaMes, 1..31) { j = j.copy(diaMes = it) }
                    "intervalo" -> {
                        Cuenta("cada cuántos días", j.intervaloDias, 2..365) { j = j.copy(intervaloDias = it) }
                        Separador()
                        Opcion("contar desde que la hago.", j.desdeCompletada) { j = j.copy(desdeCompletada = it) }
                    }
                }
                if (j.frecuencia != "diaria" && !(j.frecuencia == "intervalo" && j.desdeCompletada)) {
                    Opcion("si se me pasa, que siga pendiente.", j.sinAmontonar) { j = j.copy(sinAmontonar = it) }
                }
            }
            if (a.recurrente != null) Row(horizontalArrangement = Arrangement.spacedBy(Medida.m)) {
                Enlace(if (a.recurrente.activa) "pausar." else "reanudar.") {
                    if (!guardando) hacer(OperacionPlan.ActivarRecurrente(a.id, !a.recurrente.activa))
                }
                Enlace("borrar.", Lienzo.negativo) { if (!guardando) borrar = true }
            }
        }
        Box(Modifier.padding(horizontal = Medida.margen, vertical = Medida.s)) {
            BotonCapsula(if (guardando) "guardando…" else "guardar.", ancho = true, activo = texto.isNotBlank() && !guardando) {
                guardando = true
                alcance.launch { if (guardar(listOf(OperacionPlan.GuardarRecurrente(a.id, texto.trim(), j, hoy.toString())))) cerrar() else guardando = false }
            }
        }
        if (borrar) Confirmar("¿borrar esta tarea que se repite?", si = "borrar.", no = "cancelar.", alCancelar = { borrar = false }) { borrar = false; hacer(OperacionPlan.BorrarRecurrente(a.id)) }
        if (descartar) Confirmar("¿descartar los cambios?", si = "descartar.", no = "seguir.", alCancelar = { descartar = false }) { descartar = false; cerrar() }
    }
    if (a.recurrente == null) LaunchedEffect(Unit) { delay(250); runCatching { foco.requestFocus() } }
}

@Composable
private fun Opcion(texto: String, puesta: Boolean, poner: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth().defaultMinSize(minHeight = Medida.toque), verticalAlignment = Alignment.CenterVertically) {
        Text(texto, style = Letra.cuerpo, color = Lienzo.tinta, modifier = Modifier.weight(1f))
        CasillaMarcar(puesta, texto) { poner(!puesta) }
    }
}

@Composable
private fun Cuenta(rotulo: String, n: Int, rango: IntRange, poner: (Int) -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(rotulo, style = Letra.cuerpo, color = Lienzo.tinta, modifier = Modifier.weight(1f))
        BotonRedondo("menos", TonoRedondo.SUTIL, 32.dp, { poner((n - 1).coerceIn(rango)) }) { t -> Box(Modifier.padding(horizontal = 9.dp).fillMaxWidth().height(2.dp).background(t)) }
        Text("$n", style = Letra.numero, color = Lienzo.tinta)
        BotonRedondo("más", TonoRedondo.SUTIL, 32.dp, { poner((n + 1).coerceIn(rango)) }) { t -> es.appbitacora.app.diseno.Icono("mas", t, tamano = 14.dp) }
    }
}
