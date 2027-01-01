package es.appbitacora.app.pantallas.documentos

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardOptions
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import es.appbitacora.app.datos.ArchivoDocumento
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.FichaDocumento
import es.appbitacora.app.datos.LecturaDocumentos
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionDocumento
import es.appbitacora.app.datos.OperacionEvento
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.BotonRedondo
import es.appbitacora.app.diseno.CabeceraPagina
import es.appbitacora.app.diseno.CampoTexto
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
import es.appbitacora.app.diseno.IconoCuadrado
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.Separador
import es.appbitacora.app.diseno.TonoCapsula
import es.appbitacora.app.diseno.TonoChip
import es.appbitacora.app.diseno.TonoRedondo
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.nucleo.EstadoDocumentos
import es.appbitacora.app.pantallas.HojaEditor
import es.appbitacora.app.pantallas.recordarAhora

class DocumentoAbierto(val id: String, val ficha: FichaDocumento?)

private val rotulos = mapOf("pdf" to "pdf", "docx" to "word", "xlsx" to "excel", "pptx" to "powerpoint", "csv" to "tabla", "txt" to "texto", "md" to "texto")

// DocumentosView.swift: las fichas con su caducidad y los archivos, por carpetas. Presentar, las páginas html y mover de
// carpeta, en la web.
@Composable
fun DocumentosPantalla(doc: DocumentoBitacora, estado: EstadoDocumentos, abrirFicha: (DocumentoAbierto) -> Unit, nueva: () -> Unit, alSalirUnMomento: () -> Unit, avisar: (String) -> Unit, web: () -> Unit, volver: () -> Unit) {
    val contexto = LocalContext.current
    val hoy = recordarAhora().toLocalDate()
    val fichas = remember(doc) { LecturaDocumentos.fichas(doc) }
    val carpetas = remember(fichas) { LecturaDocumentos.carpetas(fichas) }
    var buscado by rememberSaveable { mutableStateOf("") }
    var carpeta by rememberSaveable { mutableStateOf("") }
    var acciones by remember { mutableStateOf<ArchivoDocumento?>(null) }
    LaunchedEffect(Unit) { estado.cargar() }
    // El sistema enseña los archivos del móvil y de Drive; no hace falta ningún permiso.
    val elegir = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri -> if (uri != null) estado.subir(uri) }
    val subir = { alSalirUnMomento(); try { elegir.launch(arrayOf("*/*")) } catch (e: ActivityNotFoundException) { avisar("no hay con qué elegir un archivo.") } }

    val enCarpeta = carpeta.takeIf { c -> carpetas.any { LecturaDocumentos.clave(it) == c } }
    val q = LecturaDocumentos.clave(buscado)
    fun vale(f: FichaDocumento?, nombre: String = "") = (enCarpeta == null || LecturaDocumentos.clave(f?.carpeta.orEmpty()) == enCarpeta) &&
        (q.isEmpty() || q in LecturaDocumentos.clave(listOf(nombre, f?.titulo.orEmpty(), f?.tipo.orEmpty(), f?.notas.orEmpty(), f?.resumen.orEmpty(), f?.datos.orEmpty().joinToString(" ")).joinToString(" ")))
    val visibles = fichas.filter { it.aparte && vale(it) }
    val archivos = estado.archivos?.filter { a -> vale(fichas.firstOrNull { it.archivo == a.nombre }, a.titulo) }
    val pronto = fichas.count { it.estado(hoy).second }

    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = Medida.margen, end = Medida.margen, top = Medida.xs, bottom = Medida.reservaBarra + Medida.xl),
        verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas),
    ) {
        item {
            CabeceraPagina("documentos.", (if (fichas.size == 1) "1 ficha" else "${fichas.size} fichas") + if (pronto == 0) "." else ", $pronto por revisar.", volver) {
                BotonRedondo("nueva ficha", TonoRedondo.OSCURO, alTocar = nueva) { Icono("mas", it, tamano = 18.dp) }
            }
        }
        item(key = "buscar") {
            Row(Modifier.tarjeta(relleno = Medida.xs).padding(horizontal = Medida.xs), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
                Icono("buscar", Lienzo.tintaTerciaria, tamano = 16.dp)
                CampoTexto(buscado, { buscado = it }, "buscar en tus papeles.", Modifier.weight(1f), teclado = KeyboardOptions(imeAction = ImeAction.Search))
            }
        }
        if (carpetas.isNotEmpty()) item(key = "carpetas") { Chips(listOf("" to "todo.") + carpetas.map { LecturaDocumentos.clave(it) to it.lowercase() + "." }, enCarpeta ?: "") { carpeta = it } }
        item { EtiquetaSeccion("fichas.") }
        if (fichas.none { it.aparte }) item {
            Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
                EstadoVacio("garantías, contratos, seguros, el dni: con su caducidad, para que no se te pasen.", "documentos")
                BotonCapsula("nueva ficha.", alTocar = nueva)
            }
        } else if (visibles.isEmpty()) item { Nada("ninguna ficha coincide.") }
        items(visibles, key = { it.id }) { f -> Ficha(f, f.estado(hoy), { abrirFicha(DocumentoAbierto(f.id, f)) }) {
            alSalirUnMomento()
            try { contexto.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(f.url))) } catch (e: ActivityNotFoundException) { avisar("no se pudo abrir el enlace.") }
        } }
        item { EtiquetaSeccion("archivos.", "+ subir." to { subir() }) }
        estado.ocupado?.let { item(key = "ocupado") { Nada(it) } }
        estado.error?.let { e ->
            item(key = "error") { Row(verticalAlignment = Alignment.CenterVertically) { Box(Modifier.weight(1f)) { Nada(e) }; Enlace("reintentar.") { estado.cargar() } } }
        }
        if (archivos == null) { if (estado.error == null) item { Nada("cargando los archivos…") } }
        else if (estado.archivos.isNullOrEmpty()) item { Column(Modifier.tarjeta()) { EstadoVacio("no hay archivos subidos. el pdf del seguro, la garantía…", "documentos") } }
        else if (archivos.isEmpty()) item { Nada("ningún archivo coincide.") }
        else item(key = "archivos") {
            Column(Modifier.tarjeta(relleno = Medida.s)) {
                archivos.forEachIndexed { n, a ->
                    if (n > 0) Separador()
                    val f = fichas.firstOrNull { it.archivo == a.nombre }
                    val detalle = f?.datos?.take(2)?.takeIf { it.isNotEmpty() } ?: listOfNotNull(f?.carpeta?.lowercase()?.takeIf { it.isNotEmpty() }, rotulos[a.tipo] ?: "imagen".takeIf { a.tipo in listOf("png", "jpg", "jpeg", "webp", "svg") }, a.bytes?.let(LecturaDocumentos::peso))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Row(Modifier.weight(1f).pulsable(0.98f) { estado.abrir(contexto, a, alSalirUnMomento) }.padding(vertical = Medida.xs), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
                            IconoCuadrado("documentos")
                            Column(Modifier.weight(1f)) {
                                Text(f?.titulo?.ifEmpty { null } ?: a.titulo, style = Letra.cuerpoFuerte, color = Lienzo.tinta, maxLines = 2, overflow = TextOverflow.Ellipsis)
                                if (detalle.isNotEmpty()) Text(detalle.joinToString(", "), style = Letra.pie, color = Lienzo.tintaSecundaria, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            }
                        }
                        Box(Modifier.size(Medida.toque).pulsable(0.85f) { acciones = a }.semantics { contentDescription = "opciones de ${a.titulo}" }, contentAlignment = Alignment.Center) { Icono("puntos", Lienzo.tintaSecundaria, tamano = 18.dp) }
                    }
                }
            }
        }
        item { Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) { Enlace("carpetas, presentaciones y copias, en la web.", Lienzo.tintaSecundaria, web) } }
    }
    acciones?.let { a -> androidx.compose.runtime.key(a) { AccionesArchivo(a, estado) { acciones = null } } }
}

@Composable
private fun Nada(t: String) = Text(t, style = Letra.detalle, color = Lienzo.tintaSecundaria, modifier = Modifier.padding(horizontal = Medida.xxs))

@Composable
private fun Ficha(f: FichaDocumento, estado: Pair<String, Boolean>, abrir: () -> Unit, enlace: () -> Unit) {
    Column(Modifier.tarjeta()) {
        Row(Modifier.fillMaxWidth().pulsable(0.98f, alTocar = abrir), horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
            IconoCuadrado("documentos")
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
                Text(f.titulo, style = Letra.tituloTarjeta, color = Lienzo.tinta, maxLines = 2, overflow = TextOverflow.Ellipsis)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    if (f.tipo.isNotBlank()) Chip(f.tipo.lowercase() + ".")
                    Chip(estado.first, if (estado.second) TonoChip.NARANJA else TonoChip.SUTIL)
                }
                if (f.notas.isNotBlank()) Text(f.notas.trim(), style = Letra.pie, color = Lienzo.tintaSecundaria, maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
        }
        if (f.url.startsWith("https://") || f.url.startsWith("http://")) Enlace("abrir el enlace.", Lienzo.naranjaProfundo, enlace)
    }
}

@Composable
private fun AccionesArchivo(a: ArchivoDocumento, estado: EstadoDocumentos, cerrarHoja: () -> Unit) {
    val base = a.titulo
    var nombre by remember { mutableStateOf(base) }
    var borrar by remember { mutableStateOf(false) }
    Hoja(cerrarHoja) { cerrar ->
        Column(Modifier.padding(horizontal = Medida.margen).padding(bottom = Medida.s), verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
            Text(a.titulo, style = Letra.tituloTarjeta, color = Lienzo.tinta, modifier = Modifier.semantics { heading() })
            Column(Modifier.tarjeta(relleno = Medida.s)) { CampoTexto(nombre, { nombre = it }, "nombre del archivo.") }
            Row(horizontalArrangement = Arrangement.spacedBy(Medida.xs), verticalAlignment = Alignment.CenterVertically) {
                BotonCapsula("cambiar el nombre.", activo = nombre.isNotBlank() && nombre != base) { estado.renombrar(a, nombre); cerrar() }
                Enlace("borrar.", Lienzo.negativo) { borrar = true }
            }
        }
        if (borrar) Confirmar("¿borrar «${a.titulo}»?", "el archivo no se puede recuperar.", si = "borrar.", alCancelar = { borrar = false }) { borrar = false; estado.borrar(a); cerrar() }
    }
}

private data class CamposFicha(val titulo: String, val tipo: String, val caduca: String, val notas: String)

@Composable
fun EditorFicha(a: DocumentoAbierto, guardar: suspend (List<Operacion>) -> Boolean, cerrarHoja: () -> Unit) {
    val f = a.ficha
    val inicial = remember { CamposFicha(f?.titulo ?: "", f?.tipo ?: "", f?.caduca ?: "", f?.notas ?: "") }
    var c by remember { mutableStateOf(inicial) }
    var fecha by remember { mutableStateOf(false) }
    val dia = Fechas.desdeIso(c.caduca)
    HojaEditor(if (f == null) "nueva ficha." else "la ficha.", c != inicial, c.titulo.isNotBlank(), f?.let { "¿borrar la ficha «${it.titulo}»?" to OperacionEvento.Borrar(a.id) },
        { OperacionDocumento.Ficha(a.id, f == null, c.titulo, c.tipo, c.caduca, c.notas) }, guardar, cerrarHoja) {
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            CampoTexto(c.titulo, { c = c.copy(titulo = it) }, "qué es: dni, seguro del coche…", estilo = Letra.tituloTarjeta)
            Separador()
            FilaValor("caduca.", dia?.let { "${it.dayOfMonth} de ${Fechas.meses[it.monthValue - 1]} de ${it.year}" } ?: "no caduca", dia?.let { { c = c.copy(caduca = "") } }) { fecha = true }
            Separador()
            CampoTexto(c.notas, { c = c.copy(notas = it) }, "notas.", lineas = 12)
        }
        EtiquetaSeccion("tipo.")
        Chips((LecturaDocumentos.tipos + listOf(c.tipo).filter { it.isNotBlank() && it !in LecturaDocumentos.tipos }).map { it to it.lowercase() + "." }, c.tipo) { c = c.copy(tipo = if (c.tipo == it) "" else it) }
        if (f != null && (f.resumen.isNotBlank() || f.datos.isNotEmpty())) Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
            EtiquetaSeccion("lo leído en el archivo.")
            if (f.resumen.isNotBlank()) Text(f.resumen, style = Letra.detalle, color = Lienzo.tinta)
            f.datos.forEach { Text(it, style = Letra.detalle, color = Lienzo.tintaSecundaria) }
        }
        if (fecha) ElegirFecha(dia ?: Fechas.dia(), { fecha = false }) { c = c.copy(caduca = it.toString()); fecha = false }
    }
}
