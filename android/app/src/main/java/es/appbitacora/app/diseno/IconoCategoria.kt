package es.appbitacora.app.diseno

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathFillType
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.unit.Dp

private val trazados = HashMap<String, List<Pair<Path, TrazoCategoria>>>()

private fun trazado(clave: String) = trazados.getOrPut(clave) {
    TRAZOS_CATEGORIAS.getValue(clave).map { PathParser().parsePathString(it.d).toPath().apply { fillType = PathFillType.EvenOdd } to it }
}

/// El color que la web guarda en una categoría («#ef4444»); null si no se entiende.
fun colorWeb(hex: String): Color? = hex.removePrefix("#").takeIf { it.length == 6 }?.toLongOrNull(16)?.let { Color(0xFF000000 or it) }

/// CategoriasFinanzas.swift: cuadrado con un tinte suave de su color y el dibujo en su color.
@Composable
fun IconoCategoria(icono: String, color: String = "", tamano: Dp = Medida.icono) {
    val propio = colorWeb(color)
    val tinta = propio ?: Lienzo.tinta
    val clave = if (icono in TRAZOS_CATEGORIAS) icono else "other"
    Box(Modifier.size(tamano).clip(RoundedCornerShape(tamano * 0.3f)).background(propio?.copy(alpha = 0.14f) ?: Lienzo.sutil), contentAlignment = Alignment.Center) {
        Canvas(Modifier.size(tamano * 0.52f)) {
            scale(size.width / 48f, pivot = Offset.Zero) {
                trazado(clave).forEach { (p, t) ->
                    if (t.relleno) drawPath(p, tinta)
                    if (t.ancho > 0) drawPath(p, tinta, style = Stroke(t.ancho, cap = StrokeCap.Butt, join = StrokeJoin.Round))
                }
            }
        }
    }
}
