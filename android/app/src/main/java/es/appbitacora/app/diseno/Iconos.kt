package es.appbitacora.app.diseno

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathFillType
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

private val trazados = HashMap<String, List<Pair<Path, Float>>>()

private fun trazado(id: String): List<Pair<Path, Float>>? = trazados[id] ?: TRAZOS_ICONOS[id]?.map { t ->
    PathParser().parsePathString(t.d).toPath().apply { fillType = PathFillType.EvenOdd } to t.ancho
}?.also { trazados[id] = it }

// Los apartados, con su icono macizo (TrazosIconos.kt). Los pequeños de la interfaz (volver, cerrar, flechas…) se dibujan
// aquí en una rejilla de 24: nunca con letras ni símbolos de la tipografía.
@Composable
fun Icono(id: String, tinta: Color, modifier: Modifier = Modifier, tamano: Dp = 24.dp) {
    Canvas(modifier.size(tamano)) {
        val macizo = trazado(id)
        if (macizo != null) {
            scale(size.width / 100f, pivot = Offset.Zero) {
                macizo.forEach { (p, ancho) ->
                    drawPath(p, tinta)
                    if (ancho > 0) drawPath(p, tinta, style = Stroke(ancho, cap = StrokeCap.Round, join = StrokeJoin.Round))
                }
            }
        } else {
            pequeno(id, size.width / 24f, tinta)
        }
    }
}

private fun DrawScope.pequeno(id: String, k: Float, tinta: Color) {
    fun linea(vararg xy: Float, ancho: Float = 2.6f) {
        val p = Path().apply {
            moveTo(xy[0] * k, xy[1] * k)
            for (i in 2 until xy.size step 2) lineTo(xy[i] * k, xy[i + 1] * k)
        }
        drawPath(p, tinta, style = Stroke(ancho * k, cap = StrokeCap.Round, join = StrokeJoin.Round))
    }
    fun punto(x: Float, y: Float, d: Float) = drawCircle(tinta, d / 2 * k, Offset(x * k, y * k))
    when (id) {
        "mas" -> { linea(12f, 5f, 12f, 19f); linea(5f, 12f, 19f, 12f) }
        "menos" -> linea(5f, 12f, 19f, 12f)
        "cerrar" -> { linea(6.5f, 6.5f, 17.5f, 17.5f); linea(17.5f, 6.5f, 6.5f, 17.5f) }
        "izquierda" -> linea(14.5f, 5.5f, 8f, 12f, 14.5f, 18.5f)
        "derecha" -> linea(9.5f, 5.5f, 16f, 12f, 9.5f, 18.5f)
        "abajo" -> linea(5.5f, 9.5f, 12f, 16f, 18.5f, 9.5f)
        "arriba" -> { linea(12f, 19f, 12f, 5.5f); linea(6f, 11f, 12f, 5f, 18f, 11f) }
        "hecho" -> linea(5f, 12.6f, 10f, 17.4f, 19f, 7f)
        "puntos" -> { punto(5.5f, 12f, 3.4f); punto(12f, 12f, 3.4f); punto(18.5f, 12f, 3.4f) }
        "buscar" -> { drawCircle(tinta, 5.8f * k, Offset(10.5f * k, 10.5f * k), style = Stroke(2.6f * k)); linea(15f, 15f, 19.5f, 19.5f) }
        "web" -> { linea(8f, 6f, 18f, 6f, 18f, 16f); linea(18f, 6f, 6.5f, 17.5f) }
        "ver", "tapar" -> {
            val p = Path().apply {
                moveTo(3f * k, 12f * k)
                quadraticTo(12f * k, 2.5f * k, 21f * k, 12f * k)
                quadraticTo(12f * k, 21.5f * k, 3f * k, 12f * k)
                close()
            }
            drawPath(p, tinta, style = Stroke(2.4f * k, join = StrokeJoin.Round))
            punto(12f, 12f, 5.4f)
            if (id == "tapar") linea(5f, 19.5f, 19f, 4.5f)
        }
        "salir" -> { linea(12f, 4.5f, 5.5f, 4.5f, 5.5f, 19.5f, 12f, 19.5f); linea(10.5f, 12f, 19.5f, 12f); linea(16f, 8.5f, 19.5f, 12f, 16f, 15.5f) }
        "tema" -> {
            drawCircle(tinta, 8f * k, Offset(12f * k, 12f * k), style = Stroke(2.6f * k))
            drawArc(tinta, -90f, 180f, true, Offset(4f * k, 4f * k), Size(16f * k, 16f * k))
        }
        "nube" -> {
            drawCircle(tinta, 4.5f * k, Offset(9f * k, 13f * k))
            drawCircle(tinta, 5.5f * k, Offset(14f * k, 11f * k))
            drawRoundRect(tinta, Offset(4.5f * k, 12f * k), Size(16f * k, 6f * k), CornerRadius(3f * k))
        }
        else -> punto(12f, 12f, 8f)
    }
}
