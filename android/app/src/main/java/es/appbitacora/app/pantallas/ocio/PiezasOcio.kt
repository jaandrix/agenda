package es.appbitacora.app.pantallas.ocio

import android.content.ActivityNotFoundException
import android.content.Context
import android.graphics.Bitmap
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import es.appbitacora.app.datos.LecturaOcio
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.nucleo.Imagenes
import es.appbitacora.app.pantallas.eventos.LectorQR
import kotlinx.coroutines.launch
import java.io.File
import kotlin.math.PI
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.sin

/// La portada guardada o, sin ella, el título sobre gris. Con `ancho` nulo ocupa el que le den, en proporción 2:3.
@Composable
fun Portada(imagenes: Imagenes, url: String, titulo: String, ancho: Dp? = null, cinco: Boolean = false, elegida: Boolean = false) {
    val b by produceState<Bitmap?>(imagenes.enMemoria(url), url) { value = if (url.isEmpty()) null else imagenes.cargar(url) }
    val forma = RoundedCornerShape(8.dp)
    Box((if (ancho == null) Modifier.fillMaxWidth() else Modifier.width(ancho)).aspectRatio(2f / 3f)) {
        val imagen = b
        if (imagen != null) Image(remember(imagen) { imagen.asImageBitmap() }, null, Modifier.fillMaxSize().clip(forma), contentScale = ContentScale.Crop)
        else Box(Modifier.fillMaxSize().clip(forma).background(Lienzo.sutil).padding(5.dp), contentAlignment = Alignment.Center) {
            Text(LecturaOcio.mayuscula(titulo).take(1), style = Letra.tituloTarjeta, color = Lienzo.tintaTerciaria)
        }
        if (elegida) Box(Modifier.fillMaxSize().border(2.5.dp, Lienzo.naranja, forma))
        if (cinco) Box(Modifier.align(Alignment.TopEnd).padding(4.dp).size(20.dp).clip(CircleShape).background(Lienzo.oscuro), contentAlignment = Alignment.Center) { Estrella(1f, 11.dp) }
    }
}

private fun trazo(lado: Float) = Path().apply {
    for (i in 0 until 10) {
        val r = lado / 2 * if (i % 2 == 0) 1f else 0.44f
        val a = -PI / 2 + i * PI / 5
        val x = lado / 2 + (r * cos(a)).toFloat()
        val y = lado / 2 * 1.05f + (r * sin(a)).toFloat()
        if (i == 0) moveTo(x, y) else lineTo(x, y)
    }
    close()
}

private fun DrawScope.estrella(llena: Float, color: Color, vacia: Color) {
    val p = trazo(size.width)
    drawPath(p, vacia)
    if (llena > 0) clipRect(right = size.width * llena) { drawPath(p, color) }
}

@Composable
fun Estrella(llena: Float, tamano: Dp) {
    val color = Lienzo.naranja
    val vacia = Lienzo.filoFuerte
    Canvas(Modifier.size(tamano)) { estrella(llena, color, vacia) }
}

/// Cinco estrellas de medio en medio punto: la mitad izquierda pone el medio y repetir la misma nota la quita.
@Composable
fun Estrellas(nota: Double, poner: (Double) -> Unit) {
    val ahora by rememberUpdatedState(nota)
    val cambiar by rememberUpdatedState(poner)
    Row(
        Modifier.semantics {
            contentDescription = "tu nota"
            stateDescription = if (nota == 0.0) "sin valorar" else LecturaOcio.textoNota(nota)
            progressBarRangeInfo = ProgressBarRangeInfo(nota.toFloat(), 0f..5f, 9)
            setProgress { v -> cambiar(Math.round(v * 2) / 2.0); true }
        }.pointerInput(Unit) {
            detectTapGestures { p ->
                val n = (ceil(p.x / size.width * 10) / 2.0).coerceIn(0.5, 5.0)
                cambiar(if (n == ahora) 0.0 else n)
            }
        },
    ) { for (i in 0 until 5) Box(Modifier.padding(horizontal = 4.dp, vertical = 6.dp)) { Estrella((nota - i).coerceIn(0.0, 1.0).toFloat(), 32.dp) } }
}

/// El código de barras de un libro con la cámara del móvil: la foto la hace su aplicación, así que no hace falta permiso, y se
/// borra al leerla.
@Composable
fun rememberFotoISBN(alSalir: () -> Unit, avisar: (String) -> Unit, leido: (String) -> Unit): () -> Unit {
    val contexto = LocalContext.current
    val alcance = rememberCoroutineScope()
    val foto = remember { File(contexto.cacheDir, "documentos/codigo.jpg") }
    val hacer = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { bien ->
        if (!bien) foto.delete() else alcance.launch {
            val isbn = LectorQR.isbn(contexto, Uri.fromFile(foto))
            foto.delete()
            if (isbn == null) avisar("no se lee el código. acércate un poco y que no haga brillos.") else leido(isbn)
        }
    }
    return {
        foto.parentFile?.mkdirs()
        alSalir()
        try { hacer.launch(uriDe(contexto, foto)) } catch (e: ActivityNotFoundException) { avisar("no hay cámara en este móvil.") } catch (e: SecurityException) { avisar("la cámara no se ha podido abrir.") }
    }
}

private fun uriDe(contexto: Context, f: File): Uri = FileProvider.getUriForFile(contexto, "${contexto.packageName}.archivos", f)
