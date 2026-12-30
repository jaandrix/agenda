package es.appbitacora.app.pantallas.eventos

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import es.appbitacora.app.datos.CategoriaEvento
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.EntradaQR
import es.appbitacora.app.datos.EventoDia
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.Ids
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionEvento
import es.appbitacora.app.datos.Repeticion
import es.appbitacora.app.datos.VistaEventos
import es.appbitacora.app.datos.comoId
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.lista
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.BotonRedondo
import es.appbitacora.app.diseno.CabeceraPagina
import es.appbitacora.app.diseno.Chip
import es.appbitacora.app.diseno.Confirmar
import es.appbitacora.app.diseno.Enlace
import es.appbitacora.app.diseno.EstadoVacio
import es.appbitacora.app.diseno.Hoja
import es.appbitacora.app.diseno.Icono
import es.appbitacora.app.diseno.IconoCuadrado
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.LocalLienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.Segmento
import es.appbitacora.app.diseno.Separador
import es.appbitacora.app.diseno.TonoCapsula
import es.appbitacora.app.diseno.TonoChip
import es.appbitacora.app.diseno.TonoRedondo
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.pantallas.notas.compartir
import es.appbitacora.app.pantallas.recordarAhora
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.ZonedDateTime
import java.time.temporal.ChronoUnit

/// Una ficha abierta: qué evento y de qué día (una serie tiene muchos).
class FichaAbierta(val evento: EventoDia, val dia: LocalDate)

object CuentaAtras {
    /// Hoy con hora dice lo que falta («en 40 min.», «ya ha empezado.»).
    fun texto(dia: LocalDate, hora: String?, ahora: ZonedDateTime): String {
        val n = ChronoUnit.DAYS.between(ahora.toLocalDate(), dia).toInt()
        val m = Fechas.minutosCiviles(hora)
        return when {
            n == -1 -> "ayer."
            n < 0 -> "hace ${-n} días."
            n == 1 -> "mañana."
            n > 1 -> "en $n días."
            m < 0 -> "hoy."
            else -> {
                val falta = m - (ahora.hour * 60 + ahora.minute)
                if (falta <= 0) "ya ha empezado." else if (falta < 60) "en $falta min." else if (falta % 60 == 0) "en ${falta / 60} h." else "en ${falta / 60} h ${falta % 60} min."
            }
        }
    }
}

// TonoEventos: los pasteles del calendario del escritorio (CAL_PASTEL), con su pareja en oscuro. «otro», en blanco.
private val pasteles: Map<String, List<Long>> = mapOf(
    "social" to listOf(0xFFF6D3DE, 0xFF8A2E4C, 0xFF33212A, 0xFFF2B8CB), "teatro" to listOf(0xFFE9D9F6, 0xFF643A8C, 0xFF2A2233, 0xFFD6BFF0),
    "cine" to listOf(0xFFE2DAF7, 0xFF56408F, 0xFF262336, 0xFFC9BCF2), "concierto" to listOf(0xFFDCD5F5, 0xFF4B3F8A, 0xFF232236, 0xFFBFB6F0),
    "deportes" to listOf(0xFFD3EDDC, 0xFF2D6A44, 0xFF1C2B22, 0xFFA9DDBA), "estudios" to listOf(0xFFD4E3F8, 0xFF34558A, 0xFF1D2634, 0xFFB4CCEF),
    "trabajo" to listOf(0xFFF8E2C4, 0xFF7A4E12, 0xFF33291B, 0xFFF0C88F), "salud" to listOf(0xFFF7D7D2, 0xFF8A3A2E, 0xFF33221F, 0xFFF0B4A9),
    "hogar" to listOf(0xFFF1E8CF, 0xFF6B5528, 0xFF2E2A1E, 0xFFE2D3A6), "viajes" to listOf(0xFFCBEAE8, 0xFF1F6461, 0xFF1A2D2C, 0xFFA2DCD8),
)

/// Relleno y tinta de la segunda línea.
@Composable
private fun tonoDe(tipo: String): Pair<Color, Color> {
    val t = tipo.lowercase().let { if (it in CategoriaEvento.deportes) "deportes" else it }
    val p = pasteles[t] ?: return Lienzo.tarjeta to Lienzo.tintaSecundaria
    val i = if (LocalLienzo.current.esOscuro) 2 else 0
    return Color(p[i]) to Color(p[i + 1])
}

enum class TonoFecha { ACENTO, CLARO, APAGADO }

@Composable
fun BloqueFecha(dia: LocalDate, tono: TonoFecha) {
    Column(Modifier.size(Medida.bloqueFecha).clip(RoundedCornerShape(Medida.radioControl)).background(if (tono == TonoFecha.ACENTO) Lienzo.naranja else Lienzo.sutil),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
        val tinta = when (tono) { TonoFecha.ACENTO -> Lienzo.sobreNaranja; TonoFecha.CLARO -> Lienzo.tinta; TonoFecha.APAGADO -> Lienzo.tintaTerciaria }
        Text(Fechas.meses[dia.monthValue - 1].take(3), style = Letra.etiqueta, color = tinta.copy(alpha = 0.8f))
        Text("${dia.dayOfMonth}", style = Letra.numero, color = tinta)
    }
}

// EventosView.swift. Los partidos de los equipos se consultan en la web.
@Composable
fun EventosPantalla(doc: DocumentoBitacora, volver: () -> Unit, nuevo: (LocalDate) -> Unit, abrir: (FichaAbierta) -> Unit) {
    val ahora = recordarAhora()
    val hoy = ahora.toLocalDate()
    val v = remember(doc, hoy) { VistaEventos.desde(doc, hoy) }
    var pasados by rememberSaveable { mutableStateOf(false) }
    val verPasados = pasados && v.pasados.isNotEmpty()
    val filas = if (verPasados) v.pasados else v.proximos.drop(1)
    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = Medida.margen, end = Medida.margen, top = Medida.xs, bottom = Medida.reservaBarra + Medida.xl),
        verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas),
    ) {
        item(key = "cabecera") {
            val n = v.proximos.size
            CabeceraPagina("eventos.", if (n == 0) "nada a la vista." else if (n == 1) "1 próximo." else "$n próximos.", volver) {
                BotonRedondo("nuevo evento", TonoRedondo.OSCURO, alTocar = { nuevo(hoy) }) { Icono("mas", it, tamano = 18.dp) }
            }
        }
        if (v.pasados.isNotEmpty()) item(key = "tramo") { Segmento(listOf(false to "próximos.", true to "pasados."), verPasados) { pasados = it } }
        if (!verPasados) item(key = "primero") {
            val p = v.proximos.firstOrNull()
            if (p == null) Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
                EstadoVacio("ningún evento por venir.", "eventos")
                BotonCapsula("nuevo evento.", TonoCapsula.CLARO, ancho = true) { nuevo(hoy) }
            } else Destacado(p, ahora) { abrir(FichaAbierta(p.evento, p.dia)) }
        }
        filas.forEachIndexed { i, f ->
            val antes = filas.getOrNull(i - 1)
            if (antes == null || antes.dia.withDayOfMonth(1) != f.dia.withDayOfMonth(1)) item(key = "mes_${f.dia.withDayOfMonth(1)}") {
                Text(Fechas.meses[f.dia.monthValue - 1] + (if (f.dia.year == hoy.year) "" else " de ${f.dia.year}") + ".", style = Letra.rotulo, color = Lienzo.tintaSecundaria,
                    modifier = Modifier.padding(start = Medida.xxs, top = Medida.xs).semantics { heading() })
            }
            item(key = f.evento.id + f.dia, contentType = "evento") { Fila(f, hoy, verPasados) { abrir(FichaAbierta(f.evento, f.dia)) } }
        }
    }
}

@Composable
private fun Destacado(f: VistaEventos.Fila, ahora: ZonedDateTime, abrir: () -> Unit) {
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(Medida.radioTarjeta)).background(Lienzo.oscuro).pulsable(0.97f, alTocar = abrir).padding(Medida.rellenoTarjeta),
        verticalArrangement = Arrangement.spacedBy(Medida.s)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("el próximo.", style = Letra.pieFuerte, color = Lienzo.sobreOscuroSuave, modifier = Modifier.weight(1f))
            Text(CuentaAtras.texto(f.dia, f.evento.hora, ahora), style = Letra.cuentaAtras, color = Lienzo.sobreOscuro)
        }
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
            BloqueFecha(f.dia, TonoFecha.ACENTO)
            Column(Modifier.weight(1f)) {
                Text(f.evento.titulo, style = Letra.tituloTarjeta, color = Lienzo.sobreOscuro, maxLines = 2, overflow = TextOverflow.Ellipsis)
                Text(detalle(f), style = Letra.pie, color = Lienzo.sobreOscuroSuave, maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}

@Composable
private fun Fila(f: VistaEventos.Fila, hoy: LocalDate, pasado: Boolean, abrir: () -> Unit) {
    val (fondo, tinta) = if (pasado) Lienzo.tarjeta to Lienzo.tintaSecundaria else tonoDe(f.evento.tipoEvento)
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(Medida.radioTarjeta)).background(fondo).pulsable(0.97f, alTocar = abrir).padding(Medida.s),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
        BloqueFecha(f.dia, if (pasado) TonoFecha.APAGADO else if (f.dia == hoy) TonoFecha.ACENTO else TonoFecha.CLARO)
        Column(Modifier.weight(1f)) {
            Text(f.evento.titulo, style = Letra.tituloTarjeta, color = if (pasado) Lienzo.tintaSecundaria else Lienzo.tinta, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Text(detalle(f), style = Letra.pie, color = tinta, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        if (f.evento.entradas > 0) Chip(if (f.evento.entradas == 1) "entrada" else "${f.evento.entradas} entradas", TonoChip.BLANCO)
    }
}

private fun detalle(f: VistaEventos.Fila) =
    listOf(Fechas.diasLargos[f.dia.dayOfWeek.value - 1], f.evento.hora ?: "", f.evento.lugar.ifEmpty { f.evento.notas.lineSequence().first() }).filter { it.isNotEmpty() }.joinToString(", ")

private fun horario(e: EventoDia) = e.hora?.let { h -> e.fin?.let { "de $h a $it" } ?: h }

// FichaEventoView.swift: qué es, cuándo, dónde, notas y las entradas con su QR. Los propios se editan desde aquí.
@Composable
fun FichaEvento(a: FichaAbierta, doc: DocumentoBitacora, guardar: suspend (List<Operacion>) -> Boolean, editar: (EventoAbierto) -> Unit, avisar: (String) -> Unit, alSalirUnMomento: () -> Unit, cerrarHoja: () -> Unit) {
    val e = a.evento
    val contexto = LocalContext.current
    val ahora = recordarAhora()
    val alcance = rememberCoroutineScope()
    val entradas = remember(doc) { if (e.tipo == "event") EntradaQR.de(doc.valor("entries").lista?.firstOrNull { it["id"].comoId == e.idGuardado }) else emptyList() }
    var pide by remember { mutableStateOf<String?>(null) }
    var quitar by remember { mutableStateOf<EntradaQR?>(null) }
    var ensenar by remember { mutableStateOf(false) }
    var leyendo by remember { mutableStateOf(false) }
    val foto = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri != null) {
            leyendo = true
            alcance.launch {
                val qr = LectorQR.leer(contexto, uri)
                leyendo = false
                if (qr == null) avisar("no he encontrado ningún qr en esa imagen.")
                else if (guardar(listOf(OperacionEvento.AnadirQR(e.idGuardado, "ent_${System.currentTimeMillis()}", qr)))) avisar("entrada guardada.")
            }
        }
    }
    Hoja(cerrarHoja) { cerrar ->
        fun borrar(op: Operacion) { pide = null; alcance.launch { if (guardar(listOf(op))) cerrar() } }
        Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(horizontal = Medida.margen).padding(bottom = Medida.s),
            verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
                BloqueFecha(a.dia, if (a.dia >= ahora.toLocalDate()) TonoFecha.ACENTO else TonoFecha.APAGADO)
                Column(Modifier.weight(1f)) {
                    Text(e.titulo, style = Letra.tituloTarjeta, color = Lienzo.tinta, modifier = Modifier.semantics { heading() })
                    Text(Fechas.corta(a.dia) + ", " + CuentaAtras.texto(a.dia, e.hora, ahora), style = Letra.pie, color = Lienzo.tintaSecundaria)
                }
            }
            Column(Modifier.tarjeta(relleno = Medida.s)) {
                Dato("calendario", horario(e) ?: "todo el día.", "hora.")
                if (e.lugar.isNotEmpty()) { Separador(); Dato("viajes", e.lugar, "dónde.") }
                val categoria = CategoriaEvento.imagenFila(e.tipoEvento)
                if (categoria != null) { Separador(); Dato("eventos", CategoriaEvento.nombre(e.tipoEvento) + ".", "categoría.", categoria) }
                val resto = if (e.tipo == "event") "" else e.meta.split(", ").filter { it.isNotEmpty() && it != e.lugar }.joinToString(", ")
                if (resto.isNotEmpty()) { Separador(); Dato("eventos", resto, "más.") }
                if (e.serie != null) { Separador(); Dato("rutinas", e.repeticion, "se repite.") }
                if (e.editable && e.hora != null) { Separador(); Dato("avisos", Repeticion.textoAvisos(e.avisos), "avisos.") }
                if (e.notas.isNotEmpty()) { Separador(); SelectionContainer { Dato("notas", e.notas, "notas.") } }
            }
            if (e.tipo == "event") Column(Modifier.tarjeta(relleno = Medida.s), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
                if (entradas.isNotEmpty()) {
                    Text(if (entradas.size == 1) "entrada." else "${entradas.size} entradas.", style = Letra.rotulo, color = Lienzo.tintaSecundaria)
                    BotonCapsula("enseñar a pantalla completa.", ancho = true) { ensenar = true }
                    entradas.forEachIndexed { i, x ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            CodigoQR(x.datos, Modifier.size(Medida.bloqueFecha).clip(RoundedCornerShape(Medida.xxs)))
                            Text(x.etiqueta.ifEmpty { "entrada ${i + 1}." }, style = Letra.cuerpo, color = Lienzo.tinta, modifier = Modifier.weight(1f).padding(start = Medida.s))
                            Enlace("quitar.", Lienzo.negativo) { quitar = x }
                        }
                    }
                }
                BotonCapsula(if (leyendo) "leyendo…" else "añadir entrada desde una foto.", TonoCapsula.CLARO, ancho = true, activo = !leyendo) {
                    alSalirUnMomento()
                    foto.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                }
            }
            val origen = when (e.tipo) {
                "work", "laboral" -> "viene de empleo. se cambia en la agenda laboral de la web."
                "pago" -> "pago recurrente de finanzas."
                "estudio" -> "viene de estudios."
                "birthday" -> "los cumpleaños se cambian en avisos, en el menú."
                "event" -> if (e.editable) "" else "lo mantiene estudios: se cambia allí."
                else -> "se cambia en la web."
            }
            if (origen.isNotEmpty()) Text(origen, style = Letra.pie, color = Lienzo.tintaSecundaria, modifier = Modifier.padding(horizontal = Medida.xxs))
            Row(horizontalArrangement = Arrangement.spacedBy(Medida.xs), verticalAlignment = Alignment.CenterVertically) {
                if (e.editable) BotonCapsula("editar.") { if (e.serie != null) pide = "editar" else editar(EventoAbierto(e.id, a.dia)) }
                BotonCapsula("compartir.", TonoCapsula.BLANCO) {
                    compartir(contexto, listOf(e.titulo, listOfNotNull(Fechas.corta(a.dia), horario(e)).joinToString(", "), e.lugar).filter { it.isNotEmpty() }.joinToString("\n"))
                }
                if (e.editable) Enlace("borrar.", Lienzo.negativo) { pide = if (e.serie != null) "borrarSerie" else "borrar" }
            }
        }
        when (pide) {
            "borrar" -> Confirmar("¿borrar este evento?", si = "borrar.", alCancelar = { pide = null }) { borrar(OperacionEvento.Borrar(e.id)) }
            "editar" -> ElegirSerie(a, borrar = false, { pide = null }) { solo ->
                pide = null
                editar(if (solo) EventoAbierto(Ids.nuevo("entry", letras = 6), a.dia, sueltoDe = e.serie) else EventoAbierto(e.idGuardado, a.dia))
            }
            "borrarSerie" -> ElegirSerie(a, borrar = true, { pide = null }) { solo ->
                borrar(if (solo) OperacionEvento.Soltar(e.idGuardado, a.dia.toString()) else OperacionEvento.BorrarSerie(e.idGuardado))
            }
        }
        quitar?.let { x -> Confirmar("¿quitar esta entrada?", "el qr no se puede recuperar.", si = "quitar.", alCancelar = { quitar = null }) {
            quitar = null
            alcance.launch { guardar(listOf(OperacionEvento.QuitarQR(e.idGuardado, x.id))) }
        } }
    }
    if (ensenar && entradas.isNotEmpty()) EntradaPantallaCompleta(e.titulo, listOfNotNull(e.lugar.ifEmpty { null }, e.hora).joinToString(", "), entradas) { ensenar = false }
}

/// openSerieElegir: solo ese día o toda la serie.
@Composable
private fun ElegirSerie(a: FichaAbierta, borrar: Boolean, alCancelar: () -> Unit, elegir: (solo: Boolean) -> Unit) {
    androidx.compose.material3.AlertDialog(
        onDismissRequest = alCancelar,
        containerColor = Lienzo.tarjeta,
        title = { Text("se repite ${a.evento.repeticion}. ¿qué quieres ${if (borrar) "borrar" else "cambiar"}?", style = Letra.tituloTarjeta, color = Lienzo.tinta) },
        confirmButton = {
            val color = if (borrar) Lienzo.negativo else Lienzo.tinta
            Column(horizontalAlignment = Alignment.End) {
                Enlace("solo el ${Fechas.corta(a.dia)}.", color) { elegir(true) }
                Enlace(if (borrar) "toda la serie, también lo pasado." else "toda la serie.", color) { elegir(false) }
                Enlace("cancelar.", Lienzo.tintaSecundaria, alCancelar)
            }
        },
    )
}

@Composable
private fun Dato(icono: String, texto: String, rotulo: String, imagen: Int? = null) {
    Row(Modifier.fillMaxWidth().defaultMinSize(minHeight = 52.dp).padding(vertical = Medida.xs), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
        IconoCuadrado(icono, imagen = imagen)
        Column(Modifier.weight(1f)) {
            Text(texto, style = Letra.cuerpoFuerte, color = Lienzo.tinta)
            Text(rotulo, style = Letra.pie, color = Lienzo.tintaSecundaria)
        }
    }
}
