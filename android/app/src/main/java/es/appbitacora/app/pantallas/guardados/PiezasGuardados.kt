package es.appbitacora.app.pantallas.guardados

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import es.appbitacora.app.diseno.BotonRedondo
import es.appbitacora.app.diseno.CampoTexto
import es.appbitacora.app.diseno.Enlace
import es.appbitacora.app.diseno.Icono
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.TonoRedondo
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta


internal val margenes: PaddingValues @Composable get() = PaddingValues(start = Medida.margen, end = Medida.margen, top = Medida.xs, bottom = Medida.reservaBarra + Medida.xl)
internal val direccion = KeyboardOptions(capitalization = KeyboardCapitalization.None, autoCorrectEnabled = false, keyboardType = KeyboardType.Uri)
internal val cifras = KeyboardOptions(keyboardType = KeyboardType.Decimal)

internal fun conPunto(t: String) = t.lowercase().removeSuffix(".") + "."

internal fun Context.copiar(que: String, texto: String) { getSystemService(ClipboardManager::class.java)?.setPrimaryClip(ClipData.newPlainText(que, texto)) }

/// «···» con sus acciones; `opciones` recibe cómo cerrarlo.
@Composable
internal fun MenuPuntos(etiqueta: String, tinta: Color = Lienzo.tintaSecundaria, opciones: @Composable (cerrar: () -> Unit) -> Unit) {
    var abierto by remember { mutableStateOf(false) }
    Box {
        Box(Modifier.size(Medida.toque).pulsable(0.85f) { abierto = true }.semantics { contentDescription = etiqueta }, contentAlignment = Alignment.Center) { Icono("puntos", tinta, tamano = 18.dp) }
        DropdownMenu(abierto, { abierto = false }, containerColor = Lienzo.tarjeta, shape = RoundedCornerShape(Medida.radioFila)) { opciones { abierto = false } }
    }
}

@Composable
internal fun Mas(etiqueta: String, alTocar: () -> Unit) = BotonRedondo(etiqueta, TonoRedondo.OSCURO, alTocar = alTocar) { Icono("mas", it, tamano = 18.dp) }

@Composable
internal fun Inicial(nombre: String, fondo: Color, tinta: Color) {
    Box(Modifier.size(Medida.icono).clip(RoundedCornerShape(12.dp)).background(fondo), contentAlignment = Alignment.Center) {
        Text(nombre.trim().firstOrNull { it.isLetterOrDigit() }?.uppercase() ?: "?", style = Letra.tituloTarjeta, color = tinta)
    }
}

@Composable
internal fun Buscador(q: String, pista: String, cambiar: (String) -> Unit) {
    Row(Modifier.tarjeta(relleno = Medida.xs, radio = Medida.radioFila).padding(horizontal = Medida.xs), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
        Icono("buscar", Lienzo.tintaTerciaria, tamano = 18.dp)
        CampoTexto(q, cambiar, pista, Modifier.weight(1f), teclado = KeyboardOptions(capitalization = KeyboardCapitalization.None))
        if (q.isNotEmpty()) Enlace("quitar.") { cambiar("") }
    }
}
