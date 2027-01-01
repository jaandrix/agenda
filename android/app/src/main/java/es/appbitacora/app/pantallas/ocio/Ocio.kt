package es.appbitacora.app.pantallas.ocio

import android.content.ActivityNotFoundException
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import es.appbitacora.app.datos.AmigoSocial
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.EntradaOcio
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.Ids
import es.appbitacora.app.datos.ImportarOcio
import es.appbitacora.app.datos.LecturaOcio
import es.appbitacora.app.datos.LecturaViajes
import es.appbitacora.app.datos.ListaOcio
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionEvento
import es.appbitacora.app.datos.OperacionOcio
import es.appbitacora.app.datos.RecomendacionOcio
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.BotonRedondo
import es.appbitacora.app.diseno.CabeceraPagina
import es.appbitacora.app.diseno.CampoTexto
import es.appbitacora.app.diseno.CasillaMarcar
import es.appbitacora.app.diseno.Chip
import es.appbitacora.app.diseno.Chips
import es.appbitacora.app.diseno.Confirmar
import es.appbitacora.app.diseno.ElegirFecha
import es.appbitacora.app.diseno.Enlace
import es.appbitacora.app.diseno.EstadoVacio
import es.appbitacora.app.diseno.EtiquetaSeccion
import es.appbitacora.app.diseno.FilaValor
import es.appbitacora.app.diseno.Hoja
import es.appbitacora.app.diseno.Icono
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.Separador
import es.appbitacora.app.diseno.TonoCapsula
import es.appbitacora.app.diseno.TonoChip
import es.appbitacora.app.diseno.TonoRedondo
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.diseno.tarjetaOscura
import es.appbitacora.app.nucleo.Candidata
import es.appbitacora.app.nucleo.EstadoOcio
import es.appbitacora.app.nucleo.EstadoSocial
import es.appbitacora.app.nucleo.Preferencias
import es.appbitacora.app.pantallas.HojaEditor
import es.appbitacora.app.pantallas.HojaGuardar
import es.appbitacora.app.pantallas.recordarAhora
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.IOException
import java.time.LocalDate

/// Lo que Ocio pide fuera.
class ServicioOcio(val estado: EstadoOcio, val social: EstadoSocial, val preferencias: Preferencias, val hacer: (Operacion) -> Unit, val guardar: suspend (List<Operacion>) -> Boolean,
                   val avisar: (String) -> Unit, val alSalir: () -> Unit, val enlace: (String) -> Unit)

private sealed class HojaOcio {
    class Ficha(val id: String) : HojaOcio()
    class Editor(val e: EntradaOcio?, val tipo: String) : HojaOcio()
    class Lista(val l: ListaOcio?) : HojaOcio()
    class Portadas(val e: EntradaOcio) : HojaOcio()
    class Recomendar(val e: EntradaOcio) : HojaOcio()
}

// OcioView.swift: por tipo, lo que tienes entre manos arriba y toda la biblioteca debajo con su filtro y su orden.
@Composable
fun OcioPantalla(doc: DocumentoBitacora, s: ServicioOcio, volver: () -> Unit) {
    val hoy = recordarAhora().toLocalDate()
    val todas = remember(doc) { LecturaOcio.entradas(doc) }
    val listas = remember(doc) { LecturaOcio.listas(doc) }
    var tipo by rememberSaveable { mutableStateOf("book") }
    var buscado by rememberSaveable { mutableStateOf("") }
    var vista by remember(tipo) { mutableStateOf(s.preferencias.ocio(tipo)) }
    var hoja by remember { mutableStateOf<HojaOcio?>(null) }
    val contexto = LocalContext.current
    val alcance = rememberCoroutineScope()
    LaunchedEffect(Unit) { s.estado.rellenar(todas); s.social.cargarRecomendaciones() }

    val importar = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) alcance.launch {
            val r = withContext(Dispatchers.IO) {
                val t = try { contexto.contentResolver.openInputStream(uri)?.use { it.readBytes().toString(Charsets.UTF_8) } } catch (e: IOException) { null } catch (e: SecurityException) { null }
                t?.let { ImportarOcio.leer(it, tipo, todas, System.currentTimeMillis()) }
            }
            if (r == null) s.avisar("ese archivo no es de ${ImportarOcio.fuentes[tipo]}.")
            else if (r.ops.isEmpty() || s.guardar(r.ops)) s.avisar("${r.ops.size} importados, ${r.omitidas} omitidos.")
        }
    }
    val delTipo = todas.filter { it.tipo == tipo }
    val q = LecturaOcio.normal(buscado)
    val buscadas = if (q.isEmpty()) delTipo else delTipo.filter { q in it.buscable }
    val plataformas = remember(delTipo) { if (tipo == "game") LecturaOcio.porPlataforma(delTipo).filter { it.first.isNotEmpty() }.map { LecturaOcio.normal(it.first) to it.first.lowercase() + "." } else emptyList() }
    val plataforma = vista.plataforma.takeIf { p -> plataformas.any { it.first == p } } ?: ""
    val filtradas = remember(buscadas, vista) { LecturaOcio.ordenar(LecturaOcio.filtrar(buscadas, vista.filtro, plataforma), vista.orden) }
    fun ver(v: Preferencias.VistaOcio) { vista = v; s.preferencias.guardarOcio(tipo, v) }
    val abrir = { e: EntradaOcio -> hoja = HojaOcio.Ficha(e.id) }

    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(start = Medida.margen, end = Medida.margen, top = Medida.xs, bottom = Medida.reservaBarra + Medida.xl),
        verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
        item {
            val curso = delTipo.count { it.enCurso }
            CabeceraPagina("ocio.", if (tipo == "listas") (if (listas.size == 1) "1 lista." else "${listas.size} listas.") else if (delTipo.isEmpty()) "nada todavía." else
                (if (delTipo.size == 1) "1 ${LecturaOcio.nombre(tipo)}." else "${delTipo.size} ${NOMBRES[tipo]}.") + if (curso == 0) "" else " $curso en curso.", volver) {
                BotonRedondo(if (tipo == "listas") "nueva lista" else "añadir ${LecturaOcio.nombre(tipo)}", TonoRedondo.OSCURO, alTocar = { hoja = if (tipo == "listas") HojaOcio.Lista(null) else HojaOcio.Editor(null, tipo) }) { Icono("mas", it, tamano = 18.dp) }
            }
        }
        item(key = "tipos") { Chips(LecturaOcio.tipos + ("listas" to "listas."), tipo) { tipo = it; buscado = "" } }
        if (tipo == "listas") {
            listas(listas, todas, s) { hoja = HojaOcio.Lista(it) }
            return@LazyColumn
        }
        val mias = s.social.recomendaciones.filter { it.tipo == tipo }
        if (mias.isNotEmpty()) item(key = "recomendadas") { Recomendadas(mias, s) }
        if (delTipo.isEmpty()) {
            item(key = "vacio") {
                Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
                    EstadoVacio("aún no hay ${NOMBRES[tipo]} aquí.", "ocio")
                    BotonCapsula("añadir.") { hoja = HojaOcio.Editor(null, tipo) }
                }
            }
        } else {
            item(key = "buscar") {
                Row(Modifier.tarjeta(relleno = Medida.xs).padding(horizontal = Medida.xs), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
                    Icono("buscar", Lienzo.tintaTerciaria, tamano = 16.dp)
                    CampoTexto(buscado, { buscado = it }, "buscar ${NOMBRES[tipo]}.", Modifier.weight(1f), teclado = KeyboardOptions(imeAction = ImeAction.Search))
                }
            }
            val ahora = if (q.isEmpty()) delTipo.filter { it.enCurso } else emptyList()
            if (ahora.isNotEmpty()) {
                item(key = "ahora") { EtiquetaSeccion("ahora mismo.") }
                items(ahora, key = { "ahora-${it.id}" }) { EnCurso(it, hoy, s) { abrir(it) } }
            }
            item(key = "filtros") {
                Column(verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
                    Chips(LecturaOcio.filtros(tipo), vista.filtro) { ver(vista.copy(filtro = it)) }
                    if (plataformas.size > 1) Chips(listOf("" to "todas las plataformas.") + plataformas, plataforma) { ver(vista.copy(plataforma = it)) }
                    Chips(LecturaOcio.ordenes.filter { tipo == "book" || it.first != "autor" }, vista.orden) { ver(vista.copy(orden = it)) }
                }
            }
            if (filtradas.isEmpty()) item(key = "nada") { Text(if (buscadas.isEmpty()) "nada coincide con la búsqueda." else "nada con este filtro.", style = Letra.detalle, color = Lienzo.tintaSecundaria, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(Medida.l)) }
            else if (tipo == "game" && plataforma.isEmpty() && plataformas.isNotEmpty()) LecturaOcio.porPlataforma(filtradas).forEach { (p, l) -> rejilla((p.ifEmpty { "sin plataforma" }).lowercase() + ", ${l.size}.", l, s, abrir) }
            else rejilla("tu biblioteca, ${filtradas.size}.", filtradas, s, abrir)
        }
        ImportarOcio.fuentes[tipo]?.let { f ->
            item(key = "importar") { Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) { Enlace("importar de $f.", Lienzo.tintaSecundaria) {
                s.alSalir()
                try { importar.launch(arrayOf("text/*", "application/csv", "application/vnd.ms-excel", "application/octet-stream")) } catch (e: ActivityNotFoundException) { s.avisar("no hay con qué elegir un archivo.") }
            } } }
        }
    }

    val cerrar = { hoja = null }
    when (val h = hoja) {
        // Si se borra en otro sitio mientras está abierta, la ficha se va con ella.
        is HojaOcio.Ficha -> todas.firstOrNull { it.id == h.id }?.let { e -> Ficha(e, hoy, s, { hoja = it }, cerrar) }
        is HojaOcio.Editor -> Editor(h.e, h.tipo, hoy, s, cerrar)
        is HojaOcio.Lista -> EditorLista(h.l, todas, s, cerrar)
        is HojaOcio.Portadas -> CambiarPortada(h.e, s, cerrar)
        is HojaOcio.Recomendar -> Recomendar(h.e, s, cerrar)
        null -> Unit
    }
}

private val NOMBRES = mapOf("book" to "libros", "series" to "series", "movie" to "películas", "game" to "videojuegos")

private fun LazyListScope.rejilla(titulo: String, l: List<EntradaOcio>, s: ServicioOcio, abrir: (EntradaOcio) -> Unit) {
    item(key = "t-$titulo") { EtiquetaSeccion(titulo) }
    items(l.chunked(4), key = { "f-${it[0].id}" }) { fila ->
        Row(horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
            fila.forEach { e -> Celda(e, s) { abrir(e) } }
            repeat(4 - fila.size) { Box(Modifier.weight(1f)) }
        }
    }
}

@Composable
private fun RowScope.Celda(e: EntradaOcio, s: ServicioOcio, abrir: () -> Unit) {
    Column(Modifier.weight(1f).pulsable(0.96f, alTocar = abrir), verticalArrangement = Arrangement.spacedBy(3.dp)) {
        Portada(s.estado.imagenes, e.portada, e.titulo, cinco = e.nota >= 5)
        Text(e.nombre, style = Letra.pieFuerte, color = Lienzo.tinta, maxLines = 2, minLines = 2, overflow = TextOverflow.Ellipsis)
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(e.meta, style = Letra.pie, color = Lienzo.tintaSecundaria, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
            if (e.nota > 0 && e.nota < 5) Text(LecturaOcio.textoNota(e.nota).substringBefore(' '), style = Letra.pieFuerte, color = Lienzo.tinta, modifier = Modifier.semantics { contentDescription = LecturaOcio.textoNota(e.nota) })
        }
    }
}

@Composable
private fun EnCurso(e: EntradaOcio, hoy: LocalDate, s: ServicioOcio, abrir: () -> Unit) {
    Row(Modifier.tarjetaOscura().pulsable(0.98f, alTocar = abrir), horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
        Portada(s.estado.imagenes, e.portada, e.titulo, 62.dp)
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(e.estado.lowercase() + ".", style = Letra.pieFuerte, color = Lienzo.sobreOscuroSuave)
            Text(e.nombre, style = Letra.tituloTarjeta, color = Lienzo.sobreOscuro, maxLines = 2, overflow = TextOverflow.Ellipsis)
            if (e.meta.isNotEmpty()) Text(e.meta, style = Letra.pie, color = Lienzo.sobreOscuroSuave, maxLines = 1, overflow = TextOverflow.Ellipsis)
            e.dias(hoy)?.let { Text(if (it == 0L) "empezado hoy." else if (it == 1L) "desde ayer." else "$it días.", style = Letra.pie, color = Lienzo.sobreOscuroSuave) }
        }
    }
}

private fun LazyListScope.listas(listas: List<ListaOcio>, todas: List<EntradaOcio>, s: ServicioOcio, abrir: (ListaOcio?) -> Unit) {
    if (listas.isEmpty()) item(key = "sin-listas") {
        Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
            EstadoVacio("agrupa favoritos, pendientes o lo que quieras.", "ocio")
            BotonCapsula("crear lista.") { abrir(null) }
        }
    }
    val porId = todas.associateBy { it.id }
    items(listas, key = { it.id }) { l ->
        val suyas = l.ids.mapNotNull { porId[it] }
        Row(Modifier.tarjeta(relleno = Medida.s).pulsable(0.98f) { abrir(l) }, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
            Column(Modifier.weight(1f)) {
                Text(LecturaOcio.mayuscula(l.nombre), style = Letra.cuerpoFuerte, color = Lienzo.tinta, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(if (suyas.size == 1) "1 elemento." else "${suyas.size} elementos.", style = Letra.pie, color = Lienzo.tintaSecundaria)
            }
            suyas.take(3).forEach { Portada(s.estado.imagenes, it.portada, it.titulo, 30.dp) }
        }
    }
}

@Composable
private fun Recomendadas(l: List<RecomendacionOcio>, s: ServicioOcio) {
    val alcance = rememberCoroutineScope()
    Column(verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
        EtiquetaSeccion(if (l.size == 1) "te han recomendado." else "te han recomendado ${l.size}.")
        l.forEach { r ->
            Row(Modifier.tarjeta(relleno = Medida.s), horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
                Portada(s.estado.imagenes, r.portada, r.titulo, 54.dp)
                Column(Modifier.weight(1f)) {
                    Text(LecturaOcio.mayuscula(r.titulo), style = Letra.cuerpoFuerte, color = Lienzo.tinta, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    Text("de ${r.de}." + if (r.nota.isEmpty()) "" else " «${r.nota}»", style = Letra.pie, color = Lienzo.tintaSecundaria)
                    Row {
                        // Como anadirRecomendacionABiblioteca: sin empezar y con quién la recomendó en las notas.
                        Enlace("añadir.") { alcance.launch {
                            val estado = if (r.tipo == "book") "Por leer" else if (r.tipo == "game") "Por jugar" else if (r.tipo == "series") "Por ver" else ""
                            val campos = mapOf("title" to LecturaOcio.mayuscula(r.titulo), "author" to r.autor, "status" to estado, "year" to r.anio, "portada" to r.portada, "notes" to "Recomendado por ${r.de}" + if (r.nota.isEmpty()) "" else ": ${r.nota}")
                            if (s.guardar(listOf(OperacionOcio.Guardar(Ids.nuevo("ocio"), r.tipo, true, Fechas.isoUtc(System.currentTimeMillis()), campos)))) s.social.quitarRecomendacion(r.id)
                        } }
                        Enlace("no me interesa.", Lienzo.tintaSecundaria) { s.social.quitarRecomendacion(r.id) }
                    }
                }
            }
        }
    }
}

@Composable
private fun Ficha(e: EntradaOcio, hoy: LocalDate, s: ServicioOcio, ir: (HojaOcio) -> Unit, cerrarHoja: () -> Unit) {
    var nota by remember(e.nota) { mutableStateOf(e.nota) }
    var borrar by remember { mutableStateOf(false) }
    Hoja(cerrarHoja) { cerrar ->
        LazyColumn(Modifier.weight(1f, fill = false), contentPadding = PaddingValues(Medida.margen), verticalArrangement = Arrangement.spacedBy(Medida.m), horizontalAlignment = Alignment.CenterHorizontally) {
            item { Portada(s.estado.imagenes, e.portada, e.titulo, 150.dp, cinco = e.nota >= 5) }
            item {
                Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
                    Text(e.nombre, style = Letra.titulo, color = Lienzo.tinta, textAlign = TextAlign.Center)
                    val meta = listOf(e.autor, e.plataforma, LecturaOcio.formato(e.formato), e.anio, if (e.isbn.isEmpty()) "" else "isbn ${e.isbn}").filter { it.isNotEmpty() }.joinToString(", ")
                    if (meta.isNotEmpty()) Text(meta, style = Letra.detalle, color = Lienzo.tintaSecundaria, textAlign = TextAlign.Center)
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        if (e.estado.isNotEmpty()) Chip(e.estado.lowercase(), if (e.enCurso) TonoChip.NARANJA else TonoChip.SUTIL)
                        e.cuando(hoy).takeIf { it.isNotEmpty() }?.let { Chip(it, TonoChip.BLANCO) }
                    }
                }
            }
            item {
                Column(Modifier.tarjeta(), horizontalAlignment = Alignment.CenterHorizontally) {
                    Estrellas(nota) { nota = it }
                    Text(if (nota == 0.0) "sin valorar. toca una estrella, o su mitad para media." else LecturaOcio.textoNota(nota), style = Letra.pie, color = Lienzo.tintaSecundaria)
                    if (nota != e.nota) Box(Modifier.padding(top = Medida.s)) {
                        BotonCapsula("guardar nota.", TonoCapsula.NARANJA) {
                            s.hacer(OperacionOcio.Guardar(e.id, e.tipo, false, "", mapOf("rating" to "$nota")))
                            if (nota > 0) s.hacer(OperacionOcio.Valorada(e.id, System.currentTimeMillis()))
                            cerrar()
                        }
                    }
                }
            }
            if (e.notas.isNotBlank()) item { Column(Modifier.tarjeta()) { Text(e.notas.trim(), style = Letra.cuerpo, color = Lienzo.tinta) } }
            item {
                Column(verticalArrangement = Arrangement.spacedBy(Medida.xs), horizontalAlignment = Alignment.CenterHorizontally) {
                    BotonCapsula("editar.", ancho = true) { ir(HojaOcio.Editor(e, e.tipo)) }
                    Row(horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
                        BotonCapsula(if (e.portada.isEmpty()) "añadir portada." else "cambiar portada.", TonoCapsula.BLANCO) { ir(HojaOcio.Portadas(e)) }
                        BotonCapsula("recomendar.", TonoCapsula.BLANCO) { ir(HojaOcio.Recomendar(e)) }
                    }
                    if (e.enlace.startsWith("http")) Enlace("abrir enlace.") { s.enlace(e.enlace) }
                    Enlace("eliminar.", Lienzo.negativo) { borrar = true }
                }
            }
        }
        if (borrar) Confirmar("¿eliminar «${e.nombre}»?", si = "eliminar.", alCancelar = { borrar = false }) { borrar = false; s.hacer(OperacionEvento.Borrar(e.id)); cerrar() }
    }
}

@Composable
private fun Editor(e: EntradaOcio?, tipo: String, hoy: LocalDate, s: ServicioOcio, cerrar: () -> Unit) {
    val id = remember { e?.id ?: Ids.nuevo("ocio") }
    val inicial = remember {
        if (e == null) mapOf("status" to LecturaOcio.estadoInicial(tipo), "startDate" to "$hoy") else mapOf("title" to e.titulo, "author" to e.autor, "status" to e.estado, "startDate" to e.inicio, "endDate" to e.fin, "year" to e.anio,
            "rating" to "${e.nota}", "notes" to e.notas, "url" to e.enlace, "portada" to e.portada, "isbn" to e.isbn, "platform" to e.plataforma, "format" to e.formato, "seasonsSeen" to "${e.vistas}", "seasonsTotal" to "${e.temporadas}")
    }
    var c by remember { mutableStateOf(inicial) }
    var buscando by remember { mutableStateOf(false) }
    val alcance = rememberCoroutineScope()
    fun v(k: String) = c[k] ?: ""
    fun poner(k: String, x: String) { c = c + (k to x) }
    fun porISBN(isbn: String) {
        poner("isbn", isbn)
        buscando = true
        alcance.launch {
            val l = s.estado.buscador.libro(isbn)
            buscando = false
            if (l == null) return@launch s.avisar("no encuentro ese isbn. escribe el título a mano.")
            // Solo rellena lo que está vacío: lo escrito manda.
            for ((k, x) in listOf("title" to LecturaOcio.mayuscula(l.titulo), "author" to l.autor, "year" to l.anio, "portada" to l.imagen)) if (v(k).isBlank() && x.isNotEmpty()) poner(k, x)
        }
    }
    val foto = rememberFotoISBN(s.alSalir, s.avisar, ::porISBN)
    fun estado(x: String) { poner("status", x); if (x.startsWith("Complet") && v("endDate").isEmpty()) poner("endDate", "$hoy") }

    @Composable
    fun ColumnScope.fecha(rotulo: String, k: String) {
        var elige by remember { mutableStateOf(false) }
        FilaValor(rotulo, if (v(k).isEmpty()) "sin fecha." else LecturaViajes.corta(v(k), hoy), if (v(k).isEmpty()) null else ({ poner(k, "") })) { elige = true }
        if (elige) ElegirFecha(Fechas.desdeIso(v(k)) ?: hoy, { elige = false }) { elige = false; poner(k, "$it")
            if (k == "endDate" && tipo != "movie" && !v("status").startsWith("Abandon")) poner("status", if (tipo == "series") "Completada" else "Completado")
            if (k == "startDate" && v("endDate").isNotEmpty() && v("endDate") < "$it") poner("endDate", "$it") }
    }

    HojaEditor(LecturaOcio.nombre(tipo) + ".", c != inicial, v("title").isNotBlank(), if (e == null) null else "¿eliminar «${e.nombre}»?" to OperacionEvento.Borrar(id), {
        OperacionOcio.Guardar(id, tipo, e == null, Fechas.isoUtc(System.currentTimeMillis()), campos(c, inicial, e == null))
    }, { ops ->
        val op = ops.firstOrNull() as? OperacionOcio.Guardar
        val valorada = op != null && (op.campos["rating"]?.toDoubleOrNull() ?: 0.0) > 0
        s.guardar(if (valorada) ops + OperacionOcio.Valorada(id, System.currentTimeMillis()) else ops).also { bien ->
            if (bien && op != null && v("portada").isBlank()) s.estado.buscarPara(id, tipo, v("title").trim(), v("author").trim(), v("year"), LecturaOcio.isbn(v("isbn")))
        }
    }, cerrar) {
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            CampoTexto(v("title"), { poner("title", it) }, "título.", estilo = Letra.tituloTarjeta, lineas = 3)
            if (tipo == "book") { Separador(); CampoTexto(v("author"), { poner("author", it) }, "autor.") }
            Separador()
            CampoTexto(v("year"), { x -> poner("year", x.filter { it.isDigit() }.take(4)) }, "año.", teclado = KeyboardOptions(keyboardType = KeyboardType.Number))
            if (tipo == "book") {
                Separador()
                CampoTexto(v("isbn"), { poner("isbn", it) }, "isbn.", teclado = KeyboardOptions(keyboardType = KeyboardType.Ascii))
                Row {
                    Enlace("foto del código de barras.", alTocar = foto)
                    if (LecturaOcio.isbn(v("isbn")).isNotEmpty()) Enlace(if (buscando) "buscando…" else "rellenar.", Lienzo.naranjaProfundo) { if (!buscando) porISBN(LecturaOcio.isbn(v("isbn"))) }
                }
            }
        }
        if (tipo == "game") Column(Modifier.tarjeta(relleno = Medida.s), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
            CampoTexto(v("platform"), { poner("platform", it) }, "plataforma.")
            Chips(LecturaOcio.plataformas.map { it to it.lowercase() + "." }, LecturaOcio.plataformas.firstOrNull { LecturaOcio.normal(it) == LecturaOcio.normal(v("platform")) } ?: "") { poner("platform", if (it == v("platform")) "" else it) }
            Chips(LecturaOcio.formatos, v("format")) { poner("format", it) }
        }
        if (tipo == "series") Column(Modifier.tarjeta(relleno = Medida.s)) {
            Contador("temporadas vistas.", v("seasonsSeen").toIntOrNull() ?: 0) { poner("seasonsSeen", "$it") }
            Separador()
            Contador("temporadas en total.", v("seasonsTotal").toIntOrNull() ?: 0) { poner("seasonsTotal", "$it") }
        }
        Column(Modifier.tarjeta(relleno = Medida.s), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
            if (tipo == "movie") fecha("la viste el.", "startDate")
            else {
                Chips(LecturaOcio.estados(tipo, e?.estado ?: "").map { it to it.lowercase() + "." }, v("status")) { estado(it) }
                fecha("empezaste.", "startDate")
                Separador()
                fecha("terminaste.", "endDate")
            }
        }
        Column(Modifier.tarjeta(), horizontalAlignment = Alignment.CenterHorizontally) {
            val n = v("rating").toDoubleOrNull() ?: 0.0
            Estrellas(n) { poner("rating", "$it") }
            Text(if (n == 0.0) "sin valorar." else LecturaOcio.textoNota(n), style = Letra.pie, color = Lienzo.tintaSecundaria)
        }
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            CampoTexto(v("notes"), { poner("notes", it) }, "notas.", lineas = 8)
            Separador()
            CampoTexto(v("url"), { poner("url", it) }, "enlace.", teclado = KeyboardOptions(keyboardType = KeyboardType.Uri))
            Separador()
            CampoTexto(v("portada"), { poner("portada", it) }, "portada: se busca sola, o pega la url.", teclado = KeyboardOptions(keyboardType = KeyboardType.Uri))
        }
    }
}

private fun campos(c: Map<String, String>, inicial: Map<String, String>, nueva: Boolean): Map<String, String> =
    c.filter { (k, x) -> if (nueva) x.isNotBlank() else inicial[k] != x }.mapValues { (k, x) -> if (k == "title" || k == "author" || k == "platform") LecturaOcio.mayuscula(x) else x }

@Composable
private fun Contador(rotulo: String, n: Int, poner: (Int) -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
        Text(rotulo, style = Letra.cuerpo, color = Lienzo.tinta, modifier = Modifier.weight(1f))
        BotonRedondo("menos ${rotulo.dropLast(1)}", TonoRedondo.SUTIL, alTocar = { poner(maxOf(0, n - 1)) }) { Icono("menos", it, tamano = 14.dp) }
        Text(if (n == 0) "?" else "$n", style = Letra.numero, color = Lienzo.tinta, textAlign = TextAlign.Center, modifier = Modifier.width(28.dp))
        BotonRedondo("más ${rotulo.dropLast(1)}", TonoRedondo.SUTIL, alTocar = { poner(minOf(99, n + 1)) }) { Icono("mas", it, tamano = 14.dp) }
    }
}

@Composable
private fun EditorLista(l: ListaOcio?, todas: List<EntradaOcio>, s: ServicioOcio, cerrar: () -> Unit) {
    val id = remember { l?.id ?: Ids.nuevo("clist") }
    val antes = remember { l?.ids.orEmpty().toSet() }
    var nombre by remember { mutableStateOf(l?.nombre ?: "") }
    var ids by remember { mutableStateOf(antes) }
    var buscado by remember { mutableStateOf("") }
    HojaEditor("lista.", nombre != (l?.nombre ?: "") || ids != antes, nombre.isNotBlank(), if (l == null) null else "¿eliminar la lista ${l.nombre.lowercase()}?" to OperacionOcio.BorrarLista(id),
        { OperacionOcio.GuardarLista(id, l == null, nombre, (ids - antes).toList(), (antes - ids).toList()) }, s.guardar, cerrar) {
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            CampoTexto(nombre, { nombre = it }, "nombre.", estilo = Letra.tituloTarjeta)
            Separador()
            CampoTexto(buscado, { buscado = it }, "buscar en la biblioteca.")
        }
        val q = LecturaOcio.normal(buscado)
        // Lo elegido primero y no más de 60 a la vez: con mil entradas, se busca.
        val ver = todas.filter { q.isEmpty() || q in it.buscable }.sortedBy { it.id !in antes }
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            Text(if (ids.size == 1) "1 elegido." else "${ids.size} elegidos.", style = Letra.pieFuerte, color = Lienzo.tintaSecundaria)
            ver.take(60).forEach { e ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    CasillaMarcar(e.id in ids, e.nombre) { ids = if (e.id in ids) ids - e.id else ids + e.id }
                    Text(e.nombre, style = Letra.cuerpo, color = Lienzo.tinta, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                    Text(LecturaOcio.nombre(e.tipo), style = Letra.pie, color = Lienzo.tintaSecundaria)
                }
            }
            if (ver.size > 60) Text("y ${ver.size - 60} más: búscalos por el título.", style = Letra.pie, color = Lienzo.tintaSecundaria)
        }
    }
}

@Composable
private fun CambiarPortada(e: EntradaOcio, s: ServicioOcio, cerrarHoja: () -> Unit) {
    val inicial = remember { if (e.tipo == "book" && e.autor.isNotEmpty()) "${e.titulo} ${e.autor}" else e.titulo }
    var texto by remember { mutableStateOf(inicial) }
    var pedido by remember { mutableStateOf(inicial) }
    var hay by remember { mutableStateOf<List<Candidata>?>(null) }
    val alcance = rememberCoroutineScope()
    LaunchedEffect(pedido) {
        hay = null
        val deISBN = if (pedido == inicial && e.tipo == "book" && e.isbn.isNotEmpty()) s.estado.buscador.libro(e.isbn)?.takeIf { it.imagen.isNotEmpty() } else null
        hay = (listOfNotNull(deISBN) + s.estado.buscador.buscar(e.tipo, pedido, if (pedido == inicial) e.anio else "")).distinctBy { it.imagen }
    }
    Hoja(cerrarHoja) { cerrar ->
        LazyColumn(Modifier.weight(1f, fill = false), contentPadding = PaddingValues(Medida.margen), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
            item { Text(if (e.portada.isEmpty()) "añadir portada." else "cambiar portada.", style = Letra.titulo, color = Lienzo.tinta) }
            item {
                Row(Modifier.tarjeta(relleno = Medida.xs), verticalAlignment = Alignment.CenterVertically) {
                    CampoTexto(texto, { texto = it }, "título.", Modifier.weight(1f), teclado = KeyboardOptions(imeAction = ImeAction.Search), acciones = KeyboardActions(onSearch = { pedido = texto.trim() }))
                    Enlace("buscar.") { pedido = texto.trim() }
                }
            }
            val l = hay
            if (l == null || l.isEmpty()) item { Text(if (l == null) "buscando." else "no hay portadas para esa búsqueda.", style = Letra.detalle, color = Lienzo.tintaSecundaria, modifier = Modifier.fillMaxWidth().padding(Medida.l), textAlign = TextAlign.Center) }
            else items(l.chunked(3), key = { it[0].imagen }) { fila ->
                Row(horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
                    fila.forEach { k ->
                        Column(Modifier.weight(1f).pulsable(0.95f) {
                            alcance.launch {
                                // Algunas direcciones no llevan a ninguna imagen: se guarda solo la que carga.
                                if (s.estado.imagenes.cargar(k.imagen) == null) s.avisar("esa portada no se puede cargar. prueba otra.")
                                else { s.hacer(OperacionOcio.Guardar(e.id, e.tipo, false, "", mapOf("portada" to k.imagen))); cerrar() }
                            }
                        }.semantics { contentDescription = "portada de ${k.titulo}" }) {
                            Portada(s.estado.imagenes, k.imagen, k.titulo, elegida = k.imagen == e.portada)
                            Text(LecturaOcio.mayuscula(k.titulo), style = Letra.pieFuerte, color = Lienzo.tinta, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            Text(listOf(k.autor, k.anio).filter { it.isNotEmpty() }.joinToString(", "), style = Letra.pie, color = Lienzo.tintaSecundaria, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    }
                    repeat(3 - fila.size) { Box(Modifier.weight(1f)) }
                }
            }
        }
    }
}

@Composable
private fun Recomendar(e: EntradaOcio, s: ServicioOcio, cerrar: () -> Unit) {
    LaunchedEffect(Unit) { s.social.cargar() }
    val amigos: List<AmigoSocial>? = s.social.datos?.amigos
    var elegido by remember { mutableStateOf<String?>(null) }
    var nota by remember { mutableStateOf("") }
    HojaGuardar("recomendar.", elegido != null, elegido != null, null, {
        s.social.hacer("no se pudo enviar.") { it.recomendar(elegido!!, e, nota) }.also { if (it) s.avisar("recomendado.") }
    }, cerrar, "enviar.") {
        Text("«${e.nombre}» llegará a su biblioteca, con la portada y tu nota.", style = Letra.detalle, color = Lienzo.tintaSecundaria)
        if (amigos == null) Text(s.social.error ?: "buscando a tus amigos…", style = Letra.detalle, color = Lienzo.tintaSecundaria)
        else if (amigos.isEmpty()) Column(Modifier.tarjeta()) { EstadoVacio("aún no tienes amigos en bitácora. añádelos desde social con su código.", "social") }
        else {
            Chips(amigos.map { it.id to it.nombre }, elegido ?: "") { elegido = it }
            Column(Modifier.tarjeta(relleno = Medida.s)) { CampoTexto(nota, { nota = it }, "por qué se lo recomiendas.", lineas = 4) }
        }
    }
}
