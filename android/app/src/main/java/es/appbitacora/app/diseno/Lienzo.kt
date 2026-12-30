package es.appbitacora.app.diseno

import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color

// Traducción de DesignSystem/V2/Lienzo.swift (iOS 3.7, STOIC + cobalto). Fuente única de colores: ninguna pantalla usa
// hex sueltos; si falta algo, se añade aquí y en las dos paletas. Los nombres «naranja…» se conservan de iOS: hoy son el
// acento cobalto, y así una pantalla portada de Swift se lee igual.

private fun c(hex: Long, alfa: Float = 1f) = Color(0xFF000000 or hex).copy(alpha = alfa)

@Immutable
data class Paleta(
    val fondo: Color,
    val tarjeta: Color,
    val oscuro: Color,
    val oscuroElevado: Color,
    val sutil: Color,
    val sutilSuave: Color,
    val velo: Color,
    val naranja: Color,
    val naranjaProfundo: Color,
    val naranjaSuave: Color,
    val naranjaBrillo: Color,
    val hoySobreOscuro: Color,
    val pildoraActiva: Color,
    val tintaPildora: Color,
    val sobreRelleno: Color,
    val tinta: Color,
    val tintaSecundaria: Color,
    val tintaTerciaria: Color,
    val sobreOscuro: Color,
    val sobreOscuroSuave: Color,
    val sobreOscuroTenue: Color,
    val sobreNaranja: Color,
    val filo: Color,
    val filoFuerte: Color,
    val filoOscuro: Color,
    val positivo: Color,
    val negativo: Color,
    val aviso: Color,
    val estudio: Color,
    val violeta: Color,
    val rellenos: Map<TipoPunto, Pair<Color, Color>>,
    val esOscuro: Boolean,
)

val PaletaClara = Paleta(
    fondo = c(0xEFF0F2),
    tarjeta = c(0xFFFFFF),
    oscuro = c(0x111213),
    oscuroElevado = c(0x26262A),
    sutil = c(0xE9EAED),
    sutilSuave = c(0xE9EAED, 0.55f),
    velo = c(0x000000, 0.28f),
    naranja = c(0x2B5CE6),
    naranjaProfundo = c(0x1F4BC4),
    naranjaSuave = c(0x2B5CE6, 0.12f),
    naranjaBrillo = c(0x2B5CE6, 0.35f),
    hoySobreOscuro = c(0x9DB6FF),
    pildoraActiva = c(0xE3EAFD),
    tintaPildora = c(0x1F4BC4),
    sobreRelleno = c(0xFFFFFF, 0.72f),
    tinta = c(0x111213),
    tintaSecundaria = c(0x5F6267),
    tintaTerciaria = c(0x9A9DA2),
    sobreOscuro = c(0xF2F2F0),
    sobreOscuroSuave = c(0xF2F2F0, 0.56f),
    sobreOscuroTenue = c(0xF2F2F0, 0.32f),
    sobreNaranja = c(0xFFFFFF),
    filo = c(0x111213, 0.06f),
    filoFuerte = c(0x111213, 0.13f),
    filoOscuro = c(0xF2F2F0, 0.08f),
    positivo = c(0x2F8A57),
    negativo = c(0xC8372D),
    aviso = c(0xD3920A),
    estudio = c(0x0E8574),
    violeta = c(0xB8467C),
    rellenos = mapOf(
        TipoPunto.EVENTO to (c(0xE4EBFD) to c(0x1E46B8)),
        TipoPunto.ESTUDIO to (c(0xDDF2EE) to c(0x0B6458)),
        TipoPunto.CUMPLE to (c(0xFBF0D6) to c(0x7A5508)),
        TipoPunto.VIAJE to (c(0xF7E3EC) to c(0x8C2F5B)),
        TipoPunto.DINERO to (c(0xE0F1E6) to c(0x1F6B41)),
    ),
    esOscuro = false,
)

// En oscuro, las piezas «oscuras» (botón de apuntar, placa del día, modal) se invierten: claras con tinta oscura.
val PaletaOscura = Paleta(
    fondo = c(0x000000),
    tarjeta = c(0x1C1C1E),
    oscuro = c(0xF2F2F0),
    oscuroElevado = c(0xDEDEDB),
    sutil = c(0x2A2A2D),
    sutilSuave = c(0x2A2A2D, 0.7f),
    velo = c(0x000000, 0.55f),
    naranja = c(0x6E93FF),
    naranjaProfundo = c(0x9DB6FF),
    naranjaSuave = c(0x6E93FF, 0.18f),
    naranjaBrillo = c(0x6E93FF, 0.3f),
    hoySobreOscuro = c(0x1F4BC4),
    pildoraActiva = c(0x1E2A4A),
    tintaPildora = c(0xA9C0FF),
    sobreRelleno = c(0x000000, 0.28f),
    tinta = c(0xF2F2F0),
    tintaSecundaria = c(0xA9A9A4),
    tintaTerciaria = c(0x7A7A76),
    sobreOscuro = c(0x0E0E0F),
    sobreOscuroSuave = c(0x0E0E0F, 0.62f),
    sobreOscuroTenue = c(0x0E0E0F, 0.38f),
    sobreNaranja = c(0x0E0E0F),
    filo = c(0xFFFFFF, 0.07f),
    filoFuerte = c(0xFFFFFF, 0.14f),
    filoOscuro = c(0x0E0E0F, 0.1f),
    positivo = c(0x57C285),
    negativo = c(0xF07A6A),
    aviso = c(0xE9B23A),
    estudio = c(0x3CC2AE),
    violeta = c(0xE07AAA),
    rellenos = mapOf(
        TipoPunto.EVENTO to (c(0x18223A) to c(0xA9C0FF)),
        TipoPunto.ESTUDIO to (c(0x11292A) to c(0x7FD9CB)),
        TipoPunto.CUMPLE to (c(0x2A2414) to c(0xF0CB78)),
        TipoPunto.VIAJE to (c(0x2D1A24) to c(0xEFA6C8)),
        TipoPunto.DINERO to (c(0x142619) to c(0x8FDBAE)),
    ),
    esOscuro = true,
)

val LocalLienzo = staticCompositionLocalOf { PaletaClara }

object Lienzo {
    val actual: Paleta @Composable @ReadOnlyComposable get() = LocalLienzo.current
    val fondo @Composable @ReadOnlyComposable get() = actual.fondo
    val tarjeta @Composable @ReadOnlyComposable get() = actual.tarjeta
    val oscuro @Composable @ReadOnlyComposable get() = actual.oscuro
    val oscuroElevado @Composable @ReadOnlyComposable get() = actual.oscuroElevado
    val sutil @Composable @ReadOnlyComposable get() = actual.sutil
    val sutilSuave @Composable @ReadOnlyComposable get() = actual.sutilSuave
    val velo @Composable @ReadOnlyComposable get() = actual.velo
    val naranja @Composable @ReadOnlyComposable get() = actual.naranja
    val naranjaProfundo @Composable @ReadOnlyComposable get() = actual.naranjaProfundo
    val naranjaSuave @Composable @ReadOnlyComposable get() = actual.naranjaSuave
    val placaElegido @Composable @ReadOnlyComposable get() = actual.oscuro
    val hoySobreOscuro @Composable @ReadOnlyComposable get() = actual.hoySobreOscuro
    val pildoraActiva @Composable @ReadOnlyComposable get() = actual.pildoraActiva
    val tintaPildora @Composable @ReadOnlyComposable get() = actual.tintaPildora
    val sobreRelleno @Composable @ReadOnlyComposable get() = actual.sobreRelleno
    val tinta @Composable @ReadOnlyComposable get() = actual.tinta
    val tintaSecundaria @Composable @ReadOnlyComposable get() = actual.tintaSecundaria
    val tintaTerciaria @Composable @ReadOnlyComposable get() = actual.tintaTerciaria
    val sobreOscuro @Composable @ReadOnlyComposable get() = actual.sobreOscuro
    val sobreOscuroSuave @Composable @ReadOnlyComposable get() = actual.sobreOscuroSuave
    val sobreOscuroTenue @Composable @ReadOnlyComposable get() = actual.sobreOscuroTenue
    val sobreNaranja @Composable @ReadOnlyComposable get() = actual.sobreNaranja
    val filo @Composable @ReadOnlyComposable get() = actual.filo

    // La hoja de apuntar, grafito en claro y en oscuro (Lienzo.swift).
    val modal = c(0x2B2E35)
    val modalElevado = c(0x393D46)
    val sobreModal = c(0xF2F2F0)
    val sobreModalSuave = c(0xF2F2F0, 0.62f)
    val sobreModalTenue = c(0xF2F2F0, 0.36f)
    val pulsableModal = c(0xFFFFFF, 0.1f)
    val botonModal = c(0x111213)
    val rojoModal = c(0xF07A6A)
    val filoFuerte @Composable @ReadOnlyComposable get() = actual.filoFuerte
    val filoOscuro @Composable @ReadOnlyComposable get() = actual.filoOscuro
    val positivo @Composable @ReadOnlyComposable get() = actual.positivo
    val negativo @Composable @ReadOnlyComposable get() = actual.negativo
    val aviso @Composable @ReadOnlyComposable get() = actual.aviso
    val estudio @Composable @ReadOnlyComposable get() = actual.estudio
}

// Los puntitos de la semana y las marcas de tipo. Siempre por significado, nunca por gusto.
enum class TipoPunto {
    EVENTO, TAREA, ESTUDIO, CUMPLE, VIAJE, DINERO, OTRO;

    val color: Color
        @Composable @ReadOnlyComposable get() {
            val p = LocalLienzo.current
            return when (this) {
                EVENTO -> p.naranja
                TAREA -> p.tinta
                ESTUDIO -> p.estudio
                CUMPLE -> p.aviso
                VIAJE -> p.violeta
                DINERO -> p.positivo
                OTRO -> p.tintaTerciaria
            }
        }

    // «pastel.»: relleno de la tarjeta de este tipo; null, tarjeta blanca (tarea, otro).
    val relleno: Color?
        @Composable @ReadOnlyComposable get() = LocalLienzo.current.rellenos[this]?.first

    val tintaRelleno: Color
        @Composable @ReadOnlyComposable get() = LocalLienzo.current.rellenos[this]?.second ?: LocalLienzo.current.tintaSecundaria

    companion object {
        // El `tipo` de un EventoDia (LecturaCalendario).
        fun de(tipo: String): TipoPunto = when (tipo) {
            "birthday" -> CUMPLE
            "estudio", "exam", "assignment" -> ESTUDIO
            "travel" -> VIAJE
            "pago" -> DINERO
            "work", "laboral" -> OTRO
            else -> EVENTO
        }
    }
}
