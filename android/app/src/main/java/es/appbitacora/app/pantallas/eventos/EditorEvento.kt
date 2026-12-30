package es.appbitacora.app.pantallas.eventos

import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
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
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import es.appbitacora.app.datos.CategoriaEvento
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.EventoAEditar
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.Repeticion
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.CampoTexto
import es.appbitacora.app.diseno.Chips
import es.appbitacora.app.diseno.ChipsVarios
import es.appbitacora.app.diseno.Confirmar
import es.appbitacora.app.diseno.ElegirFecha
import es.appbitacora.app.diseno.ElegirHora
import es.appbitacora.app.diseno.EtiquetaSeccion
import es.appbitacora.app.diseno.FilaValor
import es.appbitacora.app.diseno.Hoja
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.Separador
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.time.LocalDate

/// `sueltoDe`: «solo ese día» de una serie; `id` es el del evento suelto que se va a crear.
class EventoAbierto(val id: String, val dia: LocalDate, val nuevo: Boolean = false, val sueltoDe: String? = null)

// EditorEventoView.swift.
@Composable
fun EditorEvento(a: EventoAbierto, doc: DocumentoBitacora, avisosAqui: Boolean, guardar: suspend (List<Operacion>) -> Boolean, avisar: (String) -> Unit, cerrarHoja: () -> Unit) {
    val e = remember { EventoAEditar(a.id, a.nuevo, a.dia, a.sueltoDe, doc) }
    val inicial = e.inicial
    var c by remember { mutableStateOf(inicial) }
    var pide by remember { mutableStateOf<String?>(null) }
    var guardando by remember { mutableStateOf(false) }
    val alcance = rememberCoroutineScope()
    val foco = remember { FocusRequester() }

    Hoja(cerrarHoja, intentarCerrar = { if (c.limpio() != inicial.limpio()) { pide = "descartar"; false } else true }) { cerrar ->
        fun enviar(ops: List<Operacion>) {
            if (guardando) return
            if (ops.isEmpty()) { cerrar(); return }
            guardando = true
            alcance.launch { if (guardar(ops)) cerrar() else guardando = false }
        }
        Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(horizontal = Medida.margen), verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
            Text(if (a.nuevo) "nuevo evento." else "evento.", style = Letra.titulo, color = Lienzo.tinta, modifier = Modifier.semantics { heading() })
            Column(Modifier.tarjeta(relleno = Medida.s)) {
                CampoTexto(c.titulo, { c = c.copy(titulo = it) }, "qué es.", Modifier.focusRequester(foco), Letra.tituloTarjeta, lineas = 3)
                Separador()
                CampoTexto(c.lugar, { c = c.copy(lugar = it) }, "dónde.")
                Separador()
                CampoTexto(c.notas, { c = c.copy(notas = it) }, "notas.", lineas = 4)
            }
            Column(Modifier.tarjeta(relleno = Medida.s).animateContentSize()) {
                EtiquetaSeccion("cuándo.")
                FilaValor("día.", Fechas.corta(c.dia) + if (c.dia.year == Fechas.dia().year) "" else " de ${c.dia.year}") { pide = "dia" }
                Separador()
                FilaValor("empieza.", c.hora ?: "todo el día", c.hora?.let { { c = c.copy(hora = null, fin = null) } }) { pide = "hora" }
                if (c.hora != null) {
                    Separador()
                    FilaValor("acaba.", c.fin ?: "sin hora", c.fin?.let { { c = c.copy(fin = null) } }) { pide = "fin" }
                }
            }
            if (a.sueltoDe == null) Column(Modifier.tarjeta(relleno = Medida.s).animateContentSize(), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
                EtiquetaSeccion("se repite.")
                Chips(listOf("" to "no.", "dia" to "cada día.", "semana" to "cada semana.", "mes" to "cada mes.", "anio" to "cada año."), c.cada) { k ->
                    c = c.copy(cada = k, dias = if (k == "semana" && c.dias.isEmpty()) setOf(Fechas.diaJs(c.dia)) else c.dias)
                }
                if (c.cada == "semana") ChipsVarios(listOf(1, 2, 3, 4, 5, 6, 0).map { it to Repeticion.nombresDias[it].take(3) + "." }, c.dias) { n ->
                    // Al menos un día: sin ninguno no habría serie.
                    if (n !in c.dias) c = c.copy(dias = c.dias + n) else if (c.dias.size > 1) c = c.copy(dias = c.dias - n)
                }
                if (c.cada.isNotEmpty()) FilaValor("último día.", c.hasta?.let { Fechas.corta(it) + " de ${it.year}" } ?: "sin final", c.hasta?.let { { c = c.copy(hasta = null) } }) { pide = "hasta" }
                if (c.cada in listOf("mes", "anio") && c.dia.dayOfMonth > 28) Text("si un mes no tiene ese día, cae en el último.", style = Letra.pie, color = Lienzo.tintaSecundaria)
            }
            if (c.hora != null) Column(Modifier.tarjeta(relleno = Medida.s), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
                EtiquetaSeccion("avisos.")
                // Los minutos que no están en la lista (los puede poner la web o el conector) también se ven, para poder quitarlos.
                val minutos = (Repeticion.opcionesAviso.map { it.first } + inicial.avisos).distinct().sorted()
                ChipsVarios(minutos.map { it to Repeticion.textoAvisos(listOf(it)) + "." }, c.avisos) { n -> c = c.copy(avisos = if (n in c.avisos) c.avisos - n else c.avisos + n) }
                if (!avisosAqui) Text("en este móvil están apagados: se encienden en avisos, en el menú.", style = Letra.pie, color = Lienzo.tintaSecundaria)
            }
            Column(Modifier.tarjeta(relleno = Medida.s).animateContentSize(), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
                EtiquetaSeccion("categoría.")
                val deporte = c.categoria == "deportes" || c.categoria in CategoriaEvento.deportes
                Categorias(CategoriaEvento.lista, if (deporte) "deportes" else c.categoria) { c = c.copy(categoria = it) }
                if (deporte) Categorias(listOf("deportes") + CategoriaEvento.deportes, c.categoria) { c = c.copy(categoria = it) }
            }
        }
        Box(Modifier.padding(horizontal = Medida.margen, vertical = Medida.s)) {
            BotonCapsula(if (guardando) "guardando…" else "guardar.", ancho = true, activo = c.titulo.isNotBlank() && !guardando) {
                val h = c.hasta
                if (c.cada.isNotEmpty() && h != null && h < c.dia) avisar("la repetición acaba antes de empezar.") else enviar(e.operaciones(c))
            }
        }
        when (pide) {
            "dia" -> ElegirFecha(c.dia, { pide = null }) { d ->
                // Una semanal de un solo día, el de su fecha, sigue a la fecha.
                c = c.copy(dia = d, dias = if (c.dias == setOf(Fechas.diaJs(c.dia))) setOf(Fechas.diaJs(d)) else c.dias); pide = null
            }
            "hora" -> ElegirHora(c.hora ?: "10:00", { pide = null }) { c = c.copy(hora = it); pide = null }
            "fin" -> ElegirHora(c.fin ?: c.hora, { pide = null }) { c = c.copy(fin = it); pide = null }
            "hasta" -> ElegirFecha(c.hasta ?: c.dia.plusMonths(3), { pide = null }) { c = c.copy(hasta = it); pide = null }
            "descartar" -> Confirmar("¿descartar los cambios?", si = "descartar.", no = "seguir.", alCancelar = { pide = null }) { pide = null; cerrar() }
        }
    }
    if (a.nuevo) LaunchedEffect(Unit) { delay(250); runCatching { foco.requestFocus() } }
}

@Composable
private fun Categorias(tipos: List<String>, elegida: String, elegir: (String) -> Unit) {
    Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
        tipos.forEach { t ->
            val on = t == elegida
            val tinta = if (on) Lienzo.sobreOscuro else Lienzo.tinta
            Row(Modifier.defaultMinSize(minHeight = Medida.alturaPastilla).clip(RoundedCornerShape(Medida.radioIcono)).background(if (on) Lienzo.oscuro else Lienzo.sutil)
                .pulsable(0.95f) { elegir(t) }.semantics { selected = on }.padding(horizontal = Medida.s),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Icon(painterResource(CategoriaEvento.imagen(t)), null, tint = tinta, modifier = Modifier.size(13.dp))
                Text(CategoriaEvento.nombre(t) + ".", style = Letra.pieFuerte, color = tinta, maxLines = 1)
            }
        }
    }
}
