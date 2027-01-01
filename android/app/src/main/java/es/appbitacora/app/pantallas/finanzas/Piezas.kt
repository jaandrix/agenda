package es.appbitacora.app.pantallas.finanzas

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import es.appbitacora.app.datos.CifraFin
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.FilaMov
import es.appbitacora.app.diseno.EtiquetaSeccion
import es.appbitacora.app.diseno.IconoCategoria
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.nucleo.ErrorFinanzas
import es.appbitacora.app.nucleo.MotorFinanzas
import es.appbitacora.app.nucleo.MotorParado
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.KSerializer
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlin.math.abs

/// Los modelos del motor: lo que falte o venga vacío toma su valor por defecto.
val JsonFinanzas = Json { ignoreUnknownKeys = true; coerceInputValues = true; encodeDefaults = true }

class Leido<T>(val valor: T?, val error: String?)

/// Pregunta al motor cada vez que cambian los datos o la llamada. Mientras calcula, se ve lo último que respondió.
@Composable
fun <T> leerFinanzas(motor: MotorFinanzas, doc: DocumentoBitacora, llamada: String, forma: KSerializer<T>, conUltima: Boolean = true, vuelta: Int = 0): Leido<T> {
    fun modelo(j: JsonElement?) = j?.let { runCatching { JsonFinanzas.decodeFromJsonElement(forma, it) }.getOrNull() }
    var r by remember(forma) { mutableStateOf(Leido(if (conUltima) modelo(motor.ultima(llamada)) else null, null)) }
    LaunchedEffect(doc, llamada, vuelta) {
        r = try {
            val j = motor.leer(doc, llamada)
            val m = withContext(Dispatchers.Default) { modelo(j) }
            Leido(m ?: r.valor, if (m == null) "no se pudo calcular finanzas." else null)
        } catch (e: MotorParado) {
            Leido(r.valor, e.message)
        } catch (e: ErrorFinanzas) {
            Leido(r.valor, "no se pudo calcular finanzas.")
        }
    }
    return r
}

/// Las cifras, a la vista o tapadas.
@Immutable
data class Cifras(val ocultas: Boolean) {
    operator fun invoke(v: Double, signo: Boolean = false) = if (ocultas) "•••" else CifraFin.texto(v, signo)
    fun pct(v: Double, signo: Boolean = false) = if (ocultas) "•••" else CifraFin.porcentaje(v, signo)
}

@Composable
fun BarraFina(parte: Double, color: Color, modifier: Modifier = Modifier, falta: Double = 0.0) {
    val a = parte.coerceIn(0.0, 1.0).toFloat()
    val b = falta.coerceIn(0.0, 1.0 - a).toFloat()
    Row(modifier.fillMaxWidth().height(Medida.barra).clip(CircleShape).background(Lienzo.sutil)) {
        if (a > 0f) Box(Modifier.weight(a).fillMaxHeight().clip(CircleShape).background(color))
        if (b > 0f) Box(Modifier.weight(b).fillMaxHeight().background(color.copy(alpha = 0.25f)))
        if (a + b < 1f) Box(Modifier.weight(1f - a - b))
    }
}

@Composable
fun Bloque(titulo: String, accion: Pair<String, () -> Unit>? = null, contenido: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
        EtiquetaSeccion(titulo, accion)
        contenido()
    }
}

@Composable
fun FilaDato(rotulo: String, valor: String, color: Color = Lienzo.tinta) {
    Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
        Text(rotulo, style = Letra.detalle, color = Lienzo.tintaSecundaria, modifier = Modifier.weight(1f))
        Text(valor, style = Letra.numero, color = color, maxLines = 1)
    }
}

/// El importe con su signo: verde lo que entra; un traspaso, sin signo.
@Composable
fun FilaMovimiento(f: FilaMov, cifras: Cifras, conDia: Boolean = true, abrir: () -> Unit) {
    Row(Modifier.fillMaxWidth().defaultMinSize(minHeight = 56.dp).pulsable(0.98f, alTocar = abrir).padding(vertical = Medida.xs),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
        IconoCategoria(if (f.tipo == "transfer") "repeat" else f.icono, f.color)
        Column(Modifier.weight(1f)) {
            Text(f.titulo, style = Letra.cuerpoFuerte, color = Lienzo.tinta, maxLines = 1, overflow = TextOverflow.Ellipsis)
            val detalle = listOf(if (conDia) f.dia else "", f.meta, if (f.pendiente) "pendiente" else if (f.futuro) "previsto" else "").filter { it.isNotEmpty() }
            Text(detalle.joinToString(", "), style = Letra.pie, color = Lienzo.tintaSecundaria, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        val v = when (f.tipo) { "income" -> abs(f.importe); "expense" -> -abs(f.importe); else -> abs(f.importe) }
        Text(cifras(v, signo = f.tipo != "transfer"), style = Letra.numero, maxLines = 1,
            color = if (f.tipo == "income" && !f.neutro) Lienzo.positivo else if (f.neutro || f.tipo == "transfer") Lienzo.tintaSecundaria else Lienzo.tinta)
    }
}
