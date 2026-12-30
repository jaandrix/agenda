package es.appbitacora.app.pantallas.rutinas

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import es.appbitacora.app.datos.DiaRutina
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.LecturaRutinas
import es.appbitacora.app.datos.MomentoRutina
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionRutina
import es.appbitacora.app.datos.RutinaHoy
import es.appbitacora.app.datos.VistaRutinas
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.BotonRedondo
import es.appbitacora.app.diseno.CabeceraPagina
import es.appbitacora.app.diseno.CasillaMarcar
import es.appbitacora.app.diseno.EstadoVacio
import es.appbitacora.app.diseno.EtiquetaSeccion
import es.appbitacora.app.diseno.Icono
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.Separador
import es.appbitacora.app.diseno.TarjetaPlegable
import es.appbitacora.app.diseno.TonoCapsula
import es.appbitacora.app.diseno.TonoRedondo
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.pantallas.OpcionMenu
import es.appbitacora.app.pantallas.recordarAhora

// RutinasView.swift: cuántas llevas hoy y las rutinas por momento del día, cada una con su semana en puntos y su racha.
@Composable
fun RutinasPantalla(doc: DocumentoBitacora, volver: () -> Unit, editar: (RutinaHoy?) -> Unit, cuenta: (RutinaHoy) -> Unit, hacer: (Operacion) -> Unit) {
    val hoy = Fechas.diaLogico(recordarAhora().toInstant())
    val v = remember(doc, hoy) { LecturaRutinas.vista(doc, hoy) }
    val plegados = remember { mutableStateListOf<MomentoRutina>() }
    fun poner(r: RutinaHoy, n: Int) = hacer(OperacionRutina.Contar(r.id, hoy.toString(), n.coerceAtLeast(0)))

    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = Medida.margen, end = Medida.margen, top = Medida.xs, bottom = Medida.reservaBarra + Medida.xl),
        verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas),
    ) {
        item(key = "cabecera") {
            CabeceraPagina("rutinas.", if (v.rutinas.isEmpty()) "ninguna hoy." else "${v.hechas} de ${v.rutinas.size} hoy.", volver) {
                BotonRedondo("nueva rutina", TonoRedondo.OSCURO, alTocar = { editar(null) }) { Icono("mas", it, tamano = 20.dp) }
            }
        }
        if (v.rutinas.isEmpty()) {
            item(key = "vacio") {
                Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
                    EstadoVacio(if (v.activas == 0) "aún no tienes rutinas. empieza por una pequeña." else "hoy no toca ninguna rutina. día libre.", "rutinas")
                    if (v.activas == 0) BotonCapsula("nueva rutina.", TonoCapsula.CLARO, ancho = true) { editar(null) }
                }
            }
        } else {
            item(key = "resumen") { Resumen(v) }
            MomentoRutina.entries.forEach { m ->
                val lista = v.rutinas.filter { it.momento == m }
                if (lista.isNotEmpty()) item(key = m.name) {
                    TarjetaPlegable(m.titulo, "${lista.count { it.hecha }} de ${lista.size}", m !in plegados, { if (!plegados.remove(m)) plegados.add(m) }) {
                        lista.forEachIndexed { i, r ->
                            key(r.id) {
                                if (i > 0) Box(Modifier.padding(start = Medida.toque)) { Separador() }
                                Fila(r, { editar(r) }, { cuenta(r) }, { poner(r, it) }) { hacer(OperacionRutina.Marcar(r.id, hoy.toString(), !r.hecha)) }
                            }
                        }
                    }
                }
            }
        }
        if (v.paradas.isNotEmpty()) item(key = "paradas") {
            Column(verticalArrangement = Arrangement.spacedBy(Medida.xxs)) {
                EtiquetaSeccion("paradas estos días.")
                Text(v.paradas.joinToString(", ") + ". no rompen la racha y vuelven solas.", style = Letra.pie, color = Lienzo.tintaSecundaria,
                    modifier = Modifier.padding(horizontal = Medida.xxs))
            }
        }
    }
}

@Composable
private fun Resumen(v: VistaRutinas) {
    val quedan = v.rutinas.size - v.hechas
    Row(Modifier.tarjeta(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
        Aro(v.hechas.toFloat() / v.rutinas.size, 40.dp, 5.dp, Lienzo.naranja)
        Column(Modifier.weight(1f)) {
            Text("${v.hechas} de ${v.rutinas.size}", style = Letra.numero, color = Lienzo.tinta)
            Text(if (quedan == 0) "todo hecho hoy." else if (quedan == 1) "te queda una." else "te quedan $quedan.", style = Letra.pie,
                color = if (quedan == 0) Lienzo.naranjaProfundo else Lienzo.tintaSecundaria)
        }
        v.mejorRacha?.let { r ->
            Column(horizontalAlignment = Alignment.End) {
                Text("mejor racha.", style = Letra.pieFuerte, color = Lienzo.tintaTerciaria)
                Text("${r.racha} ${if (r.veces != null) "semanas" else "días"}", style = Letra.pieFuerte, color = Lienzo.tinta)
            }
        }
    }
}

@Composable
private fun Aro(parte: Float, tamano: Dp, ancho: Dp, color: Color) {
    val k by animateFloatAsState(parte.coerceIn(0f, 1f), label = "aro")
    val pista = Lienzo.sutil
    Canvas(Modifier.size(tamano)) {
        val w = ancho.toPx()
        val lado = Size(size.width - w, size.height - w)
        drawArc(pista, 0f, 360f, false, Offset(w / 2, w / 2), lado, style = Stroke(w))
        if (k > 0) drawArc(color, -90f, 360f * k, false, Offset(w / 2, w / 2), lado, style = Stroke(w, cap = StrokeCap.Round))
    }
}

@Composable
private fun Fila(r: RutinaHoy, editar: () -> Unit, ponerValor: () -> Unit, poner: (Int) -> Unit, marcar: () -> Unit) {
    Row(Modifier.fillMaxWidth().padding(end = Medida.xs), verticalAlignment = Alignment.CenterVertically) {
        if (r.objetivo > 0) Contador(r, ponerValor, poner) else CasillaMarcar(r.hecha, r.texto, marcar)
        Column(Modifier.weight(1f).pulsable(0.98f, alTocar = editar).padding(vertical = Medida.s), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(r.texto, style = Letra.cuerpoFuerte, color = if (r.hecha) Lienzo.tintaSecundaria else Lienzo.tinta, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Row(verticalAlignment = Alignment.CenterVertically) {
                Puntos(r.semana, Modifier.weight(1f))
                r.detalle?.let { Text(it, style = Letra.pie, color = Lienzo.tintaSecundaria, maxLines = 1) }
            }
        }
    }
}

/// De lunes a domingo: hechos en verde, los que no tocan más tenues y hoy con un aro.
@Composable
private fun Puntos(dias: List<DiaRutina>, modifier: Modifier) {
    Row(modifier.clearAndSetSemantics { contentDescription = "${dias.count { it.hecho }} días hechos esta semana" }, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
        dias.forEach { d ->
            Box(Modifier.size(12.dp).then(if (d.esHoy) Modifier.border(1.2.dp, Lienzo.naranja, CircleShape) else Modifier), contentAlignment = Alignment.Center) {
                Box(Modifier.size(6.dp).clip(CircleShape).background(if (d.hecho) Lienzo.positivo else if (d.toca) Lienzo.filoFuerte else Lienzo.sutil))
            }
        }
    }
}

/// Un toque suma uno; mantener pulsado, corregir.
@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun Contador(r: RutinaHoy, ponerValor: () -> Unit, poner: (Int) -> Unit) {
    var menu by remember { mutableStateOf(false) }
    val vibrar = LocalHapticFeedback.current
    Box {
        Box(
            Modifier.size(Medida.toque).combinedClickable(remember { MutableInteractionSource() }, indication = null, onLongClickLabel = "corregir",
                onLongClick = { vibrar.performHapticFeedback(HapticFeedbackType.LongPress); menu = true }) {
                vibrar.performHapticFeedback(HapticFeedbackType.TextHandleMove); poner(r.cuenta + 1)
            }.semantics { contentDescription = "sumar uno a ${r.texto}" },
            contentAlignment = Alignment.Center,
        ) {
            if (r.hecha) Box(Modifier.size(30.dp).clip(CircleShape).background(Lienzo.positivo)) else Aro(r.cuenta.toFloat() / r.objetivo, 30.dp, 2.5.dp, Lienzo.positivo)
            Text("${r.cuenta}", style = Letra.etiqueta, color = if (r.hecha) Lienzo.tarjeta else Lienzo.tinta, maxLines = 1)
        }
        DropdownMenu(menu, { menu = false }, containerColor = Lienzo.tarjeta, shape = RoundedCornerShape(Medida.radioFila)) {
            OpcionMenu("uno menos.") { menu = false; poner(r.cuenta - 1) }
            OpcionMenu("poner el valor.") { menu = false; ponerValor() }
            OpcionMenu("a cero.") { menu = false; poner(0) }
        }
    }
}
