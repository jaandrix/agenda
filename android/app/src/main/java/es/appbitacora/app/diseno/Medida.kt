package es.appbitacora.app.diseno

import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.Dp
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import es.appbitacora.app.R

// Medidas de Lienzo.swift (enum Medida). Radios concéntricos: interior = max(exterior - relleno, 8).
object Medida {
    val radioTarjeta = 24.dp
    val radioModal = 28.dp
    val radioControl = 14.dp
    val radioFila = 16.dp
    val radioTesela = 20.dp
    val radioPastilla = 8.dp
    val radioIcono = 10.dp
    fun concentrico(exterior: Float, relleno: Float) = maxOf(exterior - relleno, 8f).dp

    val xxs = 4.dp
    val xs = 8.dp
    val s = 12.dp
    val m = 16.dp
    val l = 20.dp
    val xl = 24.dp
    val xxl = 32.dp

    val margen = 16.dp
    val rellenoTarjeta = 16.dp
    val entreTarjetas = 12.dp
    val entreSecciones = 24.dp

    val toque = 44.dp
    val alturaControl = 44.dp
    val alturaBuscador = 42.dp
    val alturaPastilla = 36.dp
    val icono = 34.dp
    val iconoGrande = 44.dp
    val iconoPequeno = 26.dp

    val alturaBarra = 60.dp
    val anchoApuntar = 70.dp
    val separacionInferior = 8.dp
    /// La barra de la app más la del sistema, que con tres botones es el doble de alta que con gestos.
    val reservaBarra: Dp @Composable get() = 74.dp + WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding()

    val bloqueFecha = 48.dp
    val barraFina = 4.dp
    val barra = 6.dp
}

val Poppins = FontFamily(
    Font(R.font.poppins_regular, FontWeight.Normal),
    Font(R.font.poppins_medium, FontWeight.Medium),
    Font(R.font.poppins_semibold, FontWeight.SemiBold),
    Font(R.font.poppins_bold, FontWeight.Bold),
)

private fun p(tamano: Int, peso: FontWeight, kerning: Float = 0f, cifras: Boolean = false) = TextStyle(
    fontFamily = Poppins,
    fontWeight = peso,
    fontSize = tamano.sp,
    letterSpacing = if (kerning == 0f) TextStyle.Default.letterSpacing else (kerning / tamano).em,
    fontFeatureSettings = if (cifras) "tnum" else null,
)

// Letra de Lienzo.swift: Poppins, esencialmente pequeña. En sp: respeta el tamaño de letra del sistema.
object Letra {
    val portada = p(26, FontWeight.Bold, -0.6f)
    val titulo = p(30, FontWeight.Bold, -0.7f)
    val marca = p(17, FontWeight.Bold, -0.3f)
    val seccion = p(15, FontWeight.SemiBold)
    val tituloTarjeta = p(15, FontWeight.SemiBold)
    val cuerpo = p(14, FontWeight.Normal)
    val cuerpoFuerte = p(14, FontWeight.Medium)
    val detalle = p(13, FontWeight.Normal)
    val pie = p(12, FontWeight.Normal)
    val pieFuerte = p(12, FontWeight.SemiBold)
    val etiqueta = p(11, FontWeight.SemiBold)
    val rotulo = p(13, FontWeight.SemiBold)
    val boton = p(14, FontWeight.SemiBold)
    val pestana = p(13, FontWeight.SemiBold)
    val cifraCentro = p(36, FontWeight.SemiBold, cifras = true)
    val numeroGrande = p(28, FontWeight.SemiBold, cifras = true)
    val numero = p(15, FontWeight.SemiBold, cifras = true)
    val hora = p(12, FontWeight.Medium, cifras = true)
    val dia = p(15, FontWeight.Normal, cifras = true)
    val diaBloque = p(19, FontWeight.Bold, cifras = true)
    val mesBloque = p(9, FontWeight.SemiBold)
    val cuentaAtras = p(20, FontWeight.SemiBold, cifras = true)
    val enlace = pieFuerte.copy(textDecoration = TextDecoration.Underline)
}

// Los calendarios, relojes y menús de Material, también en Poppins.
private val tipografia = Typography().run {
    fun TextStyle.casa() = copy(fontFamily = Poppins)
    copy(displayLarge.casa(), displayMedium.casa(), displaySmall.casa(), headlineLarge.casa(), headlineMedium.casa(), headlineSmall.casa(),
        titleLarge.casa(), titleMedium.casa(), titleSmall.casa(), bodyLarge.casa(), bodyMedium.casa(), bodySmall.casa(),
        labelLarge.casa(), labelMedium.casa(), labelSmall.casa())
}

// Apariencia: «sistema», «claro» u «oscuro» (iOS: Ajustes → apariencia).
@Composable
fun TemaBitacora(apariencia: String = "sistema", contenido: @Composable () -> Unit) {
    val oscuro = when (apariencia) {
        "claro" -> false
        "oscuro" -> true
        else -> isSystemInDarkTheme()
    }
    val paleta = if (oscuro) PaletaOscura else PaletaClara
    val esquema = if (oscuro) {
        darkColorScheme(primary = paleta.naranja, onPrimary = paleta.sobreNaranja, background = paleta.fondo,
            surface = paleta.tarjeta, onSurface = paleta.tinta, onBackground = paleta.tinta,
            onSurfaceVariant = paleta.tintaSecundaria, surfaceContainer = paleta.tarjeta, surfaceContainerLow = paleta.tarjeta,
            surfaceContainerHigh = paleta.tarjeta, surfaceContainerHighest = paleta.sutil, primaryContainer = paleta.naranjaSuave,
            onPrimaryContainer = paleta.naranjaProfundo, outline = paleta.tintaTerciaria, outlineVariant = paleta.filoFuerte)
    } else {
        lightColorScheme(primary = paleta.naranja, onPrimary = paleta.sobreNaranja, background = paleta.fondo,
            surface = paleta.tarjeta, onSurface = paleta.tinta, onBackground = paleta.tinta,
            onSurfaceVariant = paleta.tintaSecundaria, surfaceContainer = paleta.tarjeta, surfaceContainerLow = paleta.tarjeta,
            surfaceContainerHigh = paleta.tarjeta, surfaceContainerHighest = paleta.sutil, primaryContainer = paleta.naranjaSuave,
            onPrimaryContainer = paleta.naranjaProfundo, outline = paleta.tintaTerciaria, outlineVariant = paleta.filoFuerte)
    }
    CompositionLocalProvider(LocalLienzo provides paleta) {
        MaterialTheme(colorScheme = esquema, typography = tipografia, content = contenido)
    }
}
