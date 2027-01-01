package es.appbitacora.app.pantallas.eventos

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.compose.ui.window.DialogWindowProvider
import com.google.zxing.BarcodeFormat
import com.google.zxing.BinaryBitmap
import com.google.zxing.DecodeHintType
import com.google.zxing.LuminanceSource
import com.google.zxing.RGBLuminanceSource
import com.google.zxing.common.GlobalHistogramBinarizer
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.oned.EAN13Reader
import com.google.zxing.qrcode.QRCodeReader
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel
import com.google.zxing.qrcode.encoder.Encoder
import com.google.zxing.qrcode.encoder.ByteMatrix
import es.appbitacora.app.datos.EntradaQR
import es.appbitacora.app.diseno.BotonRedondo
import es.appbitacora.app.diseno.Icono
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.TonoRedondo
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

object LectorQR {
    /// Los bytes tal cual, sin la marca de codificación que algunos lectores de puerta no entienden.
    fun matriz(datos: ByteArray): ByteMatrix? {
        val texto = String(datos, Charsets.ISO_8859_1)
        // Corrección alta, como la web; un código muy largo solo cabe con menos.
        for (nivel in listOf(ErrorCorrectionLevel.H, ErrorCorrectionLevel.L)) runCatching { return Encoder.encode(texto, nivel).matrix }
        return null
    }

    fun leer(ancho: Int, alto: Int, puntos: IntArray): String? {
        val fuente = RGBLuminanceSource(ancho, alto, puntos)
        val pistas = mapOf(DecodeHintType.TRY_HARDER to true, DecodeHintType.POSSIBLE_FORMATS to listOf(BarcodeFormat.QR_CODE))
        // Las capturas en modo oscuro llevan a veces el código en negativo.
        for (f in listOf<LuminanceSource>(fuente, fuente.invert())) for (b in listOf(HybridBinarizer(f), GlobalHistogramBinarizer(f))) {
            runCatching { QRCodeReader().decode(BinaryBitmap(b), pistas).text }.getOrNull()?.takeIf { it.isNotEmpty() }?.let { return it }
        }
        return null
    }

    /// El ISBN del código de barras de un libro: trece cifras que empiezan por 978 o 979.
    fun isbn(ancho: Int, alto: Int, puntos: IntArray): String? {
        val pistas = mapOf(DecodeHintType.TRY_HARDER to true)
        val fuente = RGBLuminanceSource(ancho, alto, puntos)
        for (b in listOf(HybridBinarizer(fuente), GlobalHistogramBinarizer(fuente))) {
            runCatching { EAN13Reader().decode(BinaryBitmap(b), pistas).text }.getOrNull()?.takeIf { it.startsWith("978") || it.startsWith("979") }?.let { return it }
        }
        return null
    }

    // En vertical el código queda de lado: se prueba también girado.
    suspend fun isbn(contexto: Context, imagen: Uri): String? = conFoto(contexto, imagen) { w, h, p ->
        isbn(w, h, p) ?: isbn(h, w, IntArray(p.size) { i -> p[(i % h) * w + (w - 1 - i / h)] })
    }

    suspend fun leer(contexto: Context, imagen: Uri): String? = conFoto(contexto, imagen, ::leer)

    private suspend fun conFoto(contexto: Context, imagen: Uri, f: (Int, Int, IntArray) -> String?): String? = withContext(Dispatchers.IO) {
        runCatching {
            val medidas = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            contexto.contentResolver.openInputStream(imagen)?.use { BitmapFactory.decodeStream(it, null, medidas) }
            var paso = 1
            while (maxOf(medidas.outWidth, medidas.outHeight) / paso > 2400) paso *= 2
            val o = BitmapFactory.Options().apply { inSampleSize = paso; inPreferredConfig = Bitmap.Config.ARGB_8888 }
            val b = contexto.contentResolver.openInputStream(imagen)?.use { BitmapFactory.decodeStream(it, null, o) } ?: return@runCatching null
            val puntos = IntArray(b.width * b.height)
            b.getPixels(puntos, 0, b.width, 0, 0, b.width, b.height)
            f(b.width, b.height, puntos).also { b.recycle() }
        }.getOrNull()
    }
}

/// Siempre negro sobre blanco y con su margen, también en oscuro: es para que lo lean.
@Composable
fun CodigoQR(datos: ByteArray, modifier: Modifier = Modifier) {
    val m = remember(datos) { LectorQR.matriz(datos) }
    if (m == null) {
        Text("este código no se puede dibujar.", style = Letra.pie, color = Color.Black, modifier = modifier)
        return
    }
    Canvas(modifier.aspectRatio(1f).semantics { contentDescription = "código qr de la entrada" }) {
        drawRect(Color.White)
        // Módulos de píxeles enteros: con medios píxeles aparecen rayas entre ellos.
        val lado = kotlin.math.floor(size.width / (m.width + 6)).coerceAtLeast(1f)
        val borde = kotlin.math.floor((size.width - lado * m.width) / 2)
        for (y in 0 until m.height) for (x in 0 until m.width) {
            if (m.get(x, y).toInt() == 1) drawRect(Color.Black, Offset(borde + x * lado, borde + y * lado), Size(lado, lado))
        }
    }
}

/// La entrada a pantalla completa, en blanco y con el brillo al máximo mientras se enseña.
@Composable
fun EntradaPantallaCompleta(titulo: String, detalle: String, entradas: List<EntradaQR>, cerrar: () -> Unit) {
    var n by remember { mutableIntStateOf(0) }
    Dialog(cerrar, DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)) {
        val ventana = (LocalView.current.parent as? DialogWindowProvider)?.window
        DisposableEffect(ventana) {
            ventana?.let { v -> v.attributes = v.attributes.apply { screenBrightness = 1f } }
            onDispose { }
        }
        val e = entradas[n.coerceIn(0, entradas.lastIndex)]
        Column(Modifier.fillMaxSize().background(Color.White).safeDrawingPadding().padding(Medida.l), horizontalAlignment = Alignment.CenterHorizontally) {
            Row(Modifier.fillMaxWidth()) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(titulo, style = Letra.titulo, color = Color.Black, maxLines = 2)
                    if (detalle.isNotEmpty()) Text(detalle, style = Letra.pie, color = Color.DarkGray)
                }
                BotonRedondo("cerrar", TonoRedondo.SUTIL, alTocar = cerrar) { Icono("cerrar", it, tamano = 16.dp) }
            }
            Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                CodigoQR(e.datos, Modifier.widthIn(max = 420.dp).fillMaxWidth())
                if (e.etiqueta.isNotEmpty()) Text(e.etiqueta, style = Letra.cuerpoFuerte, color = Color.Black, textAlign = TextAlign.Center)
            }
            if (entradas.size > 1) Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
                BotonRedondo("entrada anterior", TonoRedondo.SUTIL, alTocar = { n = (n + entradas.size - 1) % entradas.size }) { Icono("izquierda", it, tamano = 16.dp) }
                Text("${n + 1} de ${entradas.size}", style = Letra.numero, color = Color.Black)
                BotonRedondo("entrada siguiente", TonoRedondo.SUTIL, alTocar = { n = (n + 1) % entradas.size }) { Icono("derecha", it, tamano = 16.dp) }
            }
        }
    }
}
