package es.appbitacora.app.pantallas.objetivos

import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import es.appbitacora.app.datos.DatosObjetivos
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.HitoObjetivo
import es.appbitacora.app.datos.LecturaObjetivos
import es.appbitacora.app.datos.Objetivo
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionObjetivo
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.BotonRedondo
import es.appbitacora.app.diseno.CabeceraPagina
import es.appbitacora.app.diseno.CampoTexto
import es.appbitacora.app.diseno.CasillaMarcar
import es.appbitacora.app.diseno.Enlace
import es.appbitacora.app.diseno.EstadoVacio
import es.appbitacora.app.diseno.EtiquetaSeccion
import es.appbitacora.app.diseno.Hoja
import es.appbitacora.app.diseno.Icono
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.LocalLienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.Segmento
import es.appbitacora.app.diseno.Separador
import es.appbitacora.app.diseno.TonoCapsula
import es.appbitacora.app.diseno.TonoRedondo
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.diseno.tarjetaOscura
import es.appbitacora.app.pantallas.recordarAhora
import kotlinx.serialization.json.JsonElement
import java.time.LocalDate

/// Lo que Objetivos pide fuera: medir y cambiar con js/objetivos.js, y guardar.
class ServicioObjetivos(
    private val medirEn: suspend (DocumentoBitacora) -> DatosObjetivos?, val vista: suspend (String) -> JsonElement?,
    val cambiar: suspend (String, String, List<String>, Boolean) -> String?, val tocar: (String, String) -> Unit, val hacer: (Operacion) -> Unit, val web: () -> Unit,
) {
    /// Lo último medido: al volver, las cifras no parten de cero.
    var datos: DatosObjetivos? = null
        private set

    suspend fun medir(doc: DocumentoBitacora): DatosObjetivos? = medirEn(doc)?.also { datos = it } ?: datos
}

@Composable
internal fun medidos(doc: DocumentoBitacora, s: ServicioObjetivos): Pair<List<Objetivo>, DatosObjetivos?> {
    var datos by remember { mutableStateOf(s.datos) }
    val hoy = recordarAhora().toLocalDate()
    LaunchedEffect(doc, hoy) { datos = s.medir(doc) }
    return remember(doc, datos) { LecturaObjetivos.objetivos(doc, datos?.objetivos.orEmpty()) } to datos
}

// ColorObjetivo: los colores suaves de la web (--obj-*).
@Composable
private fun colorDe(g: Objetivo): Color {
    val oscuro = LocalLienzo.current.esOscuro
    return when (g.medida?.grupo) {
        "ocio" -> if (oscuro) Color(0xFF937EAB) else Color(0xFFB7A2CE)
        "dinero" -> if (oscuro) Color(0xFF6F9C81) else Color(0xFF8DBB9F)
        "constancia" -> if (oscuro) Color(0xFFB8975A) else Color(0xFFDDBB78)
        "aprender" -> if (oscuro) Color(0xFFA9806F) else Color(0xFFCFA396)
        else -> Lienzo.naranja
    }
}

private fun titulo(g: Objetivo) = g.titulo.lowercase().removeSuffix(".") + "."
private fun plazo(g: Objetivo) = LecturaObjetivos.plazos.firstOrNull { it.first == g.plazo }?.second ?: ""

@Composable
private fun Avance(g: Objetivo, sobreOscuro: Boolean = false) {
    val a = g.avance ?: return
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
        Box(Modifier.weight(1f).height(6.dp).clip(CircleShape).background(if (sobreOscuro) Lienzo.sobreOscuro.copy(alpha = 0.18f) else Lienzo.sutil).semantics { contentDescription = "avance, $a por ciento" }) {
            Box(Modifier.fillMaxWidth(a / 100f).height(6.dp).clip(CircleShape).background(colorDe(g)))
        }
        Text("$a %", style = Letra.hora, color = if (sobreOscuro) Lienzo.sobreOscuro else Lienzo.tinta)
    }
}

// ObjetivosView.swift: el principal en oscuro, el resto por plazo y los cumplidos aparte.
@Composable
fun ObjetivosPantalla(doc: DocumentoBitacora, s: ServicioObjetivos, oculto: Boolean, abrir: (String) -> Unit, editar: (String?) -> Unit, volver: () -> Unit) {
    val (todos, _) = medidos(doc, s)
    val hoy = recordarAhora().toLocalDate()
    var pestana by rememberSaveable { mutableStateOf("curso") }
    val hechos = LecturaObjetivos.cumplidos(todos)
    val marcar = { g: Objetivo, h: HitoObjetivo -> s.hacer(OperacionObjetivo.Hito(g.id, h.texto, !h.hecho, "$hoy")) }

    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = Medida.margen, end = Medida.margen, top = Medida.xs, bottom = Medida.reservaBarra + Medida.xl),
        verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas),
    ) {
        item {
            CabeceraPagina("objetivos.", if (todos.isEmpty()) "lo que persigues." else "${hechos.size} de ${todos.size} cumplidos.", volver) {
                BotonRedondo("nuevo objetivo", TonoRedondo.OSCURO, alTocar = { editar(null) }) { Icono("mas", it, tamano = 18.dp) }
            }
        }
        if (todos.isEmpty()) {
            item { Vacio("aún no persigues nada aquí. empieza por uno pequeño.") { editar(null) } }
            return@LazyColumn
        }
        item { Segmento(listOf("curso" to "en curso.", "cumplidos" to "cumplidos."), pestana) { pestana = it } }
        if (pestana == "cumplidos") {
            if (hechos.isEmpty()) item { Column(Modifier.tarjeta()) { EstadoVacio("aún ninguno cumplido. el primero llegará.", "objetivos") } }
            items(hechos, key = { it.id }) { g ->
                Row(Modifier.tarjeta(relleno = Medida.s).pulsable(0.98f) { abrir(g.id) }, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
                    Column(Modifier.weight(1f)) {
                        Text(titulo(g), style = Letra.cuerpoFuerte, color = Lienzo.tintaSecundaria)
                        Text(g.tiempo(hoy).ifEmpty { plazo(g) }, style = Letra.pie, color = Lienzo.tintaSecundaria)
                    }
                    Box(Modifier.size(26.dp).clip(CircleShape).background(colorDe(g).copy(alpha = 0.45f)), contentAlignment = Alignment.Center) { Icono("hecho", Lienzo.tinta, tamano = 15.dp) }
                }
            }
            return@LazyColumn
        }
        val p = LecturaObjetivos.principal(todos)
        if (p == null) { item { Vacio("todo lo que perseguías, cumplido. ¿a por el siguiente?") { editar(null) } }; return@LazyColumn }
        item(key = "principal") { Principal(p, hoy, oculto, { abrir(p.id) }) { marcar(p, it) } }
        for ((clave, nombre) in LecturaObjetivos.plazos) {
            val l = todos.filter { !it.cumplido && it.id != p.id && (it.plazo == clave || clave == "short" && LecturaObjetivos.plazos.none { x -> x.first == it.plazo }) }
            if (l.isEmpty()) continue
            item(key = clave) { EtiquetaSeccion(nombre) }
            items(l, key = { it.id }) { g ->
                Column(Modifier.tarjeta().animateContentSize(), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
                    Column(Modifier.fillMaxWidth().pulsable(0.98f) { abrir(g.id) }, verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(titulo(g), style = Letra.tituloTarjeta, color = Lienzo.tinta)
                        Avance(g)
                        Text(detalle(g, hoy, oculto), style = Letra.pie, color = if (g.medida?.vencido == true) Lienzo.negativo else Lienzo.tintaSecundaria)
                    }
                    g.hitos.filter { !it.hecho }.take(3).forEach { FilaHito(it) { marcar(g, it) } }
                }
            }
        }
    }
}

private fun detalle(g: Objetivo, hoy: LocalDate, oculto: Boolean) = listOf(g.frase(oculto), g.tiempo(hoy), if (g.auto != null) "se cuenta solo." else "").filter { it.isNotEmpty() }.joinToString(" ")

@Composable
private fun Vacio(texto: String, nuevo: () -> Unit) = Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
    EstadoVacio(texto, "objetivos")
    BotonCapsula("nuevo objetivo.", alTocar = nuevo)
}

@Composable
private fun Principal(g: Objetivo, hoy: LocalDate, oculto: Boolean, abrir: () -> Unit, marcar: (HitoObjetivo) -> Unit) {
    Column(Modifier.tarjetaOscura(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
        Column(Modifier.fillMaxWidth().pulsable(0.98f, alTocar = abrir), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
            Row {
                Text(if (g.fijado) "lo primero." else "el principal.", style = Letra.pieFuerte, color = Lienzo.sobreOscuroSuave, modifier = Modifier.weight(1f))
                Text(plazo(g), style = Letra.pie, color = Lienzo.sobreOscuroSuave)
            }
            Text(titulo(g), style = Letra.tituloTarjeta, color = Lienzo.sobreOscuro)
            Avance(g, sobreOscuro = true)
            Text(detalle(g, hoy, oculto), style = Letra.pie, color = Lienzo.sobreOscuroSuave)
            if (g.proposito.isNotEmpty()) Text("para qué. ${g.proposito}", style = Letra.pie, color = Lienzo.sobreOscuroSuave, maxLines = 3, overflow = TextOverflow.Ellipsis)
        }
        val h = g.hitos.firstOrNull { !it.hecho }
        if (h != null) Row(Modifier.fillMaxWidth().defaultMinSize(minHeight = Medida.toque), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("siguiente hito.", style = Letra.pie, color = Lienzo.sobreOscuroSuave)
                Text(h.texto, style = Letra.cuerpoFuerte, color = Lienzo.sobreOscuro, maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
            Enlace("hecho.", Lienzo.sobreOscuro) { marcar(h) }
        }
    }
}

@Composable
private fun FilaHito(h: HitoObjetivo, quitar: (() -> Unit)? = null, marcar: () -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        CasillaMarcar(h.hecho, h.texto, marcar)
        Text(h.texto, style = Letra.cuerpo, color = if (h.hecho) Lienzo.tintaTerciaria else Lienzo.tinta, textDecoration = if (h.hecho) TextDecoration.LineThrough else null, modifier = Modifier.weight(1f))
        if (quitar != null) Box(Modifier.size(Medida.toque).pulsable(0.85f, alTocar = quitar).semantics { contentDescription = "quitar ${h.texto}" }, contentAlignment = Alignment.Center) { Icono("cerrar", Lienzo.tintaTerciaria, tamano = 14.dp) }
    }
}

@Composable
private fun CampoConBoton(pista: String, boton: String, teclado: KeyboardOptions, enviar: (String) -> Unit) {
    var t by remember { mutableStateOf("") }
    val mandar = { if (t.isNotBlank()) { enviar(t.trim()); t = "" } }
    Row(verticalAlignment = Alignment.CenterVertically) {
        CampoTexto(t, { t = it }, pista, Modifier.weight(1f), teclado = teclado.copy(imeAction = ImeAction.Done), acciones = KeyboardActions(onDone = { mandar() }))
        if (t.isNotBlank()) Enlace(boton, Lienzo.naranjaProfundo) { mandar() }
    }
}

@Composable
fun FichaObjetivo(id: String, doc: DocumentoBitacora, s: ServicioObjetivos, oculto: Boolean, editar: (String) -> Unit, cerrarHoja: () -> Unit) {
    val (todos, _) = medidos(doc, s)
    val hoy = recordarAhora().toLocalDate()
    val g = todos.firstOrNull { it.id == id }
    // Borrado desde aquí o desde otro dispositivo.
    if (g == null) { LaunchedEffect(Unit) { cerrarHoja() }; return }
    Hoja(cerrarHoja) { _ ->
        Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(horizontal = Medida.margen), verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
            Column(Modifier.tarjetaOscura(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
                Row {
                    Text(g.estado.lowercase() + ".", style = Letra.pieFuerte, color = Lienzo.sobreOscuroSuave, modifier = Modifier.weight(1f))
                    Text(plazo(g), style = Letra.pie, color = Lienzo.sobreOscuroSuave)
                }
                Text(titulo(g), style = Letra.titulo, color = Lienzo.sobreOscuro, modifier = Modifier.semantics { heading() })
                Avance(g, sobreOscuro = true)
                Text(listOf(g.frase(oculto), g.tiempo(hoy)).filter { it.isNotEmpty() }.joinToString(" "), style = Letra.pie, color = Lienzo.sobreOscuroSuave)
            }
            for ((rotulo, t) in listOf("para qué." to g.proposito, "notas." to g.notas)) if (t.isNotBlank()) Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.xxs)) {
                EtiquetaSeccion(rotulo)
                Text(t.trim(), style = Letra.cuerpo, color = Lienzo.tinta)
            }
            val m = g.medida
            if (g.auto != null) Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
                EtiquetaSeccion("se cuenta solo.")
                Text(if (m == null) "midiendo…" else if (m.perdido) "ya no encuentra lo que contaba." else "lo cuenta bitácora: ${m.cuenta}.", style = Letra.detalle, color = Lienzo.tintaSecundaria)
                if (m != null && m.sinFecha > 0) Text("${m.sinFecha} sin fecha no ${if (m.sinFecha == 1) "cuenta" else "cuentan"}.", style = Letra.pie, color = Lienzo.tintaSecundaria)
                m?.contado.orEmpty().forEach { c ->
                    Separador()
                    Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
                        Text(c.titulo, style = Letra.detalle, color = Lienzo.tinta, modifier = Modifier.weight(1f))
                        Text(c.dia, style = Letra.pie, color = Lienzo.tintaSecundaria)
                    }
                }
            }
            if (g.numerico && g.auto == null && !g.cumplido) Column(Modifier.tarjeta(relleno = Medida.s)) {
                CampoConBoton("cuánto llevas ahora.", "apuntar.", KeyboardOptions(keyboardType = KeyboardType.Decimal)) { s.hacer(OperacionObjetivo.Progreso(g.id, it, "$hoy")) }
            }
            Column(Modifier.tarjeta(relleno = Medida.s).animateContentSize()) {
                EtiquetaSeccion("hitos.")
                g.hitos.forEach { h -> FilaHito(h, { s.hacer(OperacionObjetivo.QuitarHito(g.id, h.texto)) }) { s.hacer(OperacionObjetivo.Hito(g.id, h.texto, !h.hecho, "$hoy")) } }
                CampoConBoton("+ hito.", "añadir.", KeyboardOptions(capitalization = KeyboardCapitalization.Sentences)) { s.hacer(OperacionObjetivo.Hito(g.id, it, false, "$hoy", nuevo = true)) }
            }
            if (!g.cumplido) Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) { Enlace(if (g.fijado) "quitar de lo primero." else "poner en lo primero.") { s.tocar(g.id, "fijar") } }
            Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) { Enlace("el mandala y el paso kaizen, en la web.", Lienzo.tintaSecundaria) { s.web() } }
        }
        Row(Modifier.padding(horizontal = Medida.margen, vertical = Medida.s), horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
            BotonCapsula(if (g.cumplido) "volver a abrir." else "conseguido.") { s.tocar(g.id, if (g.cumplido) "abrir" else "conseguir") }
            BotonCapsula("editar.", TonoCapsula.CLARO) { editar(g.id) }
        }
    }
}
