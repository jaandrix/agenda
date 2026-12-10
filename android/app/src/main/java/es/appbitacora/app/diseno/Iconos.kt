package es.appbitacora.app.diseno

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

// El catálogo de iconos de DesignSystem/Iconos.swift, dibujado igual: rejilla de 24, trazo de 1,9 y puntas redondas;
// el «detalle» (punto de acento) se enciende en la pestaña activa. Solo los de la barra y los básicos de esta fase.
@Composable
fun Icono(id: String, tinta: Color, detalle: Color, activo: Boolean = false, tamano: Dp = 24.dp, modifier: Modifier = Modifier) {
    Canvas(modifier.size(tamano)) {
        val k = size.width / 24f
        val trazo = Stroke(width = 1.9f * k, cap = StrokeCap.Round, join = StrokeJoin.Round)
        fun caja(x: Float, y: Float, w: Float, h: Float, r: Float) =
            drawRoundRect(tinta, Offset(x * k, y * k), Size(w * k, h * k), CornerRadius(r * k), style = trazo)
        fun linea(x1: Float, y1: Float, x2: Float, y2: Float, ancho: Float = 1.9f) =
            drawLine(tinta, Offset(x1 * k, y1 * k), Offset(x2 * k, y2 * k), ancho * k, StrokeCap.Round)
        fun punto(x: Float, y: Float, d: Float, color: Color) = drawCircle(color, d / 2 * k, Offset(x * k, y * k))
        val acento = if (activo) detalle else tinta
        when (id) {
            "inicio" -> {
                caja(3f, 3.5f, 18f, 17f, 6f)
                punto(8f, 14.5f, 3.4f, tinta)
                punto(12f, 11.5f, 3.4f, tinta)
                punto(16f, 8.5f, 3.4f, acento)
            }
            "plan" -> {
                caja(3f, 3.5f, 18f, 17f, 6f)
                linea(7.5f, 12f, 10.8f, 15.2f)
                linea(10.8f, 15.2f, 17f, 8.4f)
                if (activo) punto(17f, 8.4f, 3f, detalle)
            }
            "calendario" -> {
                caja(3f, 4.5f, 18f, 16f, 5f)
                linea(3.5f, 9.5f, 20.5f, 9.5f)
                linea(8f, 3f, 8f, 6.5f)
                linea(16f, 3f, 16f, 6.5f)
                punto(15.5f, 15f, if (activo) 4.6f else 3.6f, acento)
            }
            "menu", "mas" -> {
                caja(3f, 3.5f, 18f, 17f, 6f)
                for (y in listOf(8f, 12f, 16f)) linea(7.5f, y, 16.5f, y)
                if (activo) punto(7.5f, 12f, 3.4f, detalle)
            }
            "apuntar" -> {
                linea(12f, 4.5f, 12f, 19.5f, 2.8f)
                linea(4.5f, 12f, 19.5f, 12f, 2.8f)
                punto(19f, 19f, 4f, detalle)
            }
            "nube" -> nube(k, tinta)
            else -> punto(12f, 12f, 8f, tinta)
        }
    }
}

private fun DrawScope.nube(k: Float, tinta: Color) {
    drawCircle(tinta, 4.5f * k, Offset(9f * k, 13f * k))
    drawCircle(tinta, 5.5f * k, Offset(14f * k, 11f * k))
    drawRoundRect(tinta, Offset(4.5f * k, 12f * k), Size(16f * k, 6f * k), CornerRadius(3f * k))
}
