package es.appbitacora.app.pantallas.finanzas

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import es.appbitacora.app.datos.CifraFin
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.GraficaFin
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import kotlin.math.abs
import kotlin.math.roundToInt

// GraficaPatrimonio.swift: cuánto hay, cuánto ha cambiado en el periodo y una sola línea con la raya de donde empezó.
// Al pasar el dedo, la cifra es la de ese día.
@Composable
fun GraficaPatrimonio(g: GraficaFin, cifras: Cifras, ponerRango: (String) -> Unit, ponerVista: (String) -> Unit) {
    var tocado by remember(g) { mutableStateOf<Int?>(null) }
    val valores = remember(g) { g.serie.indices.map { g.valor(it) } }
    val i = tocado?.coerceIn(0, maxOf(valores.lastIndex, 0))
    Column(Modifier.tarjeta(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
        Palabras(g.vistas.map { it.id to it.nombre }, g.ver, ponerVista)
        Text(cifras(i?.let { valores[it] } ?: g.total), style = Letra.cifraCentro, color = Lienzo.tinta, maxLines = 1)
        if (valores.size > 1) {
            val c = if (i == null) g.cambio else valores[i] - valores[0]
            Text("${cifras(c, signo = true)} ${if (i == null) g.periodo else "desde el principio"}.", style = Letra.pieFuerte, textAlign = TextAlign.Center,
                color = if (cifras.ocultas || abs(c) < 0.005) Lienzo.tintaSecundaria else if (c > 0) Lienzo.naranjaProfundo else Lienzo.negativo)
            Text(if (i == null) g.sub else fechaCorta(g.fecha(i)) + ".", style = Letra.pie, color = Lienzo.tintaSecundaria, textAlign = TextAlign.Center)
            if (!cifras.ocultas) {
                Linea(valores, i, "evolución ${g.periodo}: de ${CifraFin.texto(valores[0])} a ${CifraFin.texto(g.total)}.") { tocado = it }
                Row(Modifier.fillMaxWidth()) {
                    Text(fechaCorta(g.fecha(0)) + ".", style = Letra.pie, color = Lienzo.tintaTerciaria, modifier = Modifier.weight(1f))
                    Text(fechaCorta(g.fecha(valores.lastIndex)) + ".", style = Letra.pie, color = Lienzo.tintaTerciaria)
                }
            }
        } else {
            Text("la gráfica empieza en cuanto apuntes tu primer movimiento.", style = Letra.pie, color = Lienzo.tintaSecundaria, textAlign = TextAlign.Center)
        }
        Palabras(g.rangos.map { it.key to it.corto }, g.rango, ponerRango)
    }
}

private fun fechaCorta(iso: String): String {
    val d = Fechas.desdeIso(iso) ?: return iso
    return "${d.dayOfMonth} ${Fechas.meses[d.monthValue - 1].take(3)}" + if (d.year == Fechas.dia().year) "" else " ${d.year}"
}

@Composable
private fun Palabras(opciones: List<Pair<String, String>>, elegida: String, elegir: (String) -> Unit) {
    if (opciones.size < 2) return
    Row(horizontalArrangement = Arrangement.spacedBy(2.dp)) {
        opciones.forEach { (v, texto) ->
            val on = v == elegida
            Box(Modifier.defaultMinSize(minHeight = Medida.toque).pulsable(0.94f) { elegir(v) }.semantics { selected = on }, contentAlignment = Alignment.Center) {
                Text(texto, style = if (on) Letra.pieFuerte else Letra.pie, color = if (on) Lienzo.tinta else Lienzo.tintaSecundaria, maxLines = 1,
                    modifier = Modifier.clip(RoundedCornerShape(Medida.radioPastilla)).background(if (on) Lienzo.sutil else Color.Transparent).padding(horizontal = 10.dp, vertical = 5.dp))
            }
        }
    }
}

@Composable
private fun Linea(v: List<Double>, tocado: Int?, descripcion: String, tocar: (Int?) -> Unit) {
    val trazo = remember { Animatable(0f) }
    LaunchedEffect(v) { trazo.snapTo(0f); trazo.animateTo(1f, tween(450)) }
    val color = Lienzo.naranja
    val raya = Lienzo.filoFuerte
    val aro = Lienzo.tarjeta
    Canvas(
        Modifier.fillMaxWidth().height(140.dp).clearAndSetSemantics { contentDescription = descripcion }.pointerInput(v) {
            fun n(x: Float) = (x / size.width * v.lastIndex).roundToInt().coerceIn(0, v.lastIndex)
            detectHorizontalDragGestures(onDragStart = { tocar(n(it.x)) }, onDragEnd = { tocar(null) }, onDragCancel = { tocar(null) }) { c, _ -> c.consume(); tocar(n(c.position.x)) }
        },
    ) {
        val lo = v.min()
        val hi = v.max()
        val aire = ((hi - lo) * 0.14).takeIf { it > 0 } ?: (abs(hi) * 0.05).takeIf { it > 0 } ?: 1.0
        val m = 6.dp.toPx()
        fun p(i: Int) = Offset(m + i / v.lastIndex.toFloat() * (size.width - 2 * m), (size.height * (1 - (v[i] - lo + aire) / (hi - lo + 2 * aire))).toFloat())
        val inicio = p(0)
        drawLine(raya, Offset(0f, inicio.y), Offset(size.width, inicio.y), 1.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 4.dp.toPx())))
        val linea = Path().apply { moveTo(inicio.x, inicio.y); for (i in 1..v.lastIndex) p(i).let { lineTo(it.x, it.y) } }
        clipRect(right = size.width * trazo.value) { drawPath(linea, color, style = Stroke(2.5.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round)) }
        if (trazo.value == 1f || tocado != null) {
            val q = p(tocado ?: v.lastIndex)
            if (tocado != null) drawLine(raya, Offset(q.x, 0f), Offset(q.x, size.height), 1.dp.toPx())
            drawCircle(aro, 6.dp.toPx(), q)
            drawCircle(color, 4.dp.toPx(), q)
        }
    }
}
