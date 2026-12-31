package es.appbitacora.app.pantallas.guardados

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import es.appbitacora.app.datos.CategoriaEnlace
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.EnlaceWeb
import es.appbitacora.app.datos.Ids
import es.appbitacora.app.datos.LecturaEnlaces
import es.appbitacora.app.datos.LecturaOcio
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionGuardados
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.CabeceraPagina
import es.appbitacora.app.diseno.CampoTexto
import es.appbitacora.app.diseno.Chips
import es.appbitacora.app.diseno.Confirmar
import es.appbitacora.app.diseno.Enlace
import es.appbitacora.app.diseno.EstadoVacio
import es.appbitacora.app.diseno.EtiquetaSeccion
import es.appbitacora.app.diseno.Icono
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.Separador
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.pantallas.HojaEditor
import es.appbitacora.app.pantallas.OpcionMenu



private val tintaColor = Color(0xFF111213)
private fun color(hex: String): Color? = Regex("^#[0-9a-fA-F]{6}$").matchEntire(hex)?.let { Color(0xFF000000 or hex.drop(1).toLong(16)) }

private sealed class HojaEnlace {
    class De(val e: EnlaceWeb, val nuevo: Boolean) : HojaEnlace()
    class Categoria(val c: CategoriaEnlace, val nueva: Boolean) : HojaEnlace()
}

// EnlacesView.swift: las webs guardadas por categorías, con cinco favoritas arriba. Tocar una la abre en el navegador.
@Composable
fun EnlacesPantalla(doc: DocumentoBitacora, hacer: (Operacion) -> Unit, guardar: suspend (List<Operacion>) -> Boolean, avisar: (String) -> Unit, abrir: (String) -> Unit, volver: () -> Unit) {
    val contexto = LocalContext.current
    val todos = remember(doc) { LecturaEnlaces.enlaces(doc) }
    val cats = remember(doc) { LecturaEnlaces.categorias(doc) }
    var q by rememberSaveable { mutableStateOf("") }
    var filtro by rememberSaveable { mutableStateOf<String?>(null) }
    var hoja by remember { mutableStateOf<HojaEnlace?>(null) }
    var borrar by remember { mutableStateOf<EnlaceWeb?>(null) }
    val deQue = { e: EnlaceWeb -> cats.firstOrNull { it.id == e.categoria } }
    val elegida = filtro.takeIf { f -> f == "" || f == "fav" || cats.any { it.id == f } }
    val n = LecturaOcio.normal(q)
    val visibles = todos.filter { e -> (elegida == null || (if (elegida == "fav") e.favorito else (deQue(e)?.id ?: "") == elegida)) && (n.isEmpty() || n in e.buscable) }
    val nuevo = { hoja = HojaEnlace.De(EnlaceWeb(Ids.nuevo("link"), "", "", "", elegida.takeIf { it != "fav" } ?: "", false), true) }

    LazyColumn(Modifier.fillMaxSize(), contentPadding = margenes, verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
        item { CabeceraPagina("enlaces.", if (todos.isEmpty()) "ninguno todavía." else if (todos.size == 1) "1 guardado." else "${todos.size} guardados.", volver) { Mas("nuevo enlace", nuevo) } }
        if (todos.isNotEmpty()) item(key = "buscar") { Buscador(q, "buscar en tus enlaces.") { q = it } }
        item(key = "filtros") {
            val opciones = buildList<Pair<String?, String>> {
                add(null to "todos.")
                if (todos.any { it.favorito }) add("fav" to "favoritos.")
                cats.forEach { add(it.id to conPunto(it.nombre)) }
                if (cats.isNotEmpty() && todos.any { deQue(it) == null }) add("" to "sin categoría.")
            }
            Column {
                if (opciones.size > 1) Chips(opciones, elegida) { filtro = it }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Enlace("nueva categoría.") { hoja = HojaEnlace.Categoria(CategoriaEnlace(Ids.nuevo("lcat"), "", LecturaEnlaces.colores[cats.size % LecturaEnlaces.colores.size].first), true) }
                    val c = cats.firstOrNull { it.id == elegida }
                    if (c != null) Enlace("editar categoría.") { hoja = HojaEnlace.Categoria(c, false) }
                }
            }
        }
        if (visibles.isEmpty()) item(key = "vacio") {
            Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
                EstadoVacio(if (todos.isEmpty()) "guarda las webs a las que siempre vuelves." else "nada por aquí.", "enlaces")
                if (todos.isEmpty()) BotonCapsula("nuevo enlace.") { nuevo() }
            }
        }
        // Las favoritas van delante; dentro, el orden de la web.
        items(visibles.sortedByDescending { it.favorito }, key = { it.id }) { e ->
            val c = deQue(e)
            Row(Modifier.tarjeta(relleno = Medida.xs, radio = Medida.radioFila), verticalAlignment = Alignment.CenterVertically) {
                Row(Modifier.weight(1f).pulsable(0.98f) { abrir(e.url) }.padding(Medida.xxs), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
                    val fondo = c?.let { color(it.color) }
                    Inicial(e.titulo, fondo ?: Lienzo.sutil, if (fondo == null) Lienzo.tinta else tintaColor)
                    Column(Modifier.weight(1f)) {
                        Text(e.titulo, style = Letra.cuerpoFuerte, color = Lienzo.tinta, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        Text(listOf(e.dominio, if (e.favorito) "favorito" else "").filter { it.isNotEmpty() }.joinToString(", "), style = Letra.pie, color = Lienzo.tintaSecundaria, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        if (e.descripcion.isNotEmpty()) Text(e.descripcion, style = Letra.pie, color = Lienzo.tintaSecundaria, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    }
                }
                MenuPuntos("opciones de ${e.titulo}") { cerrar ->
                    OpcionMenu(if (e.favorito) "quitar de favoritos." else "a favoritos.") {
                        cerrar()
                        if (!e.favorito && todos.count { it.favorito } >= LecturaEnlaces.MAX_FAVORITOS) avisar("caben ${LecturaEnlaces.MAX_FAVORITOS} favoritos. quita antes uno.") else hacer(OperacionGuardados.Favorito(e.id, !e.favorito))
                    }
                    OpcionMenu("copiar la dirección.") { cerrar(); contexto.copiar("enlace", e.url); avisar("dirección copiada.") }
                    OpcionMenu("editar.") { cerrar(); hoja = HojaEnlace.De(e, false) }
                    OpcionMenu("duplicar.") {
                        cerrar()
                        hacer(OperacionGuardados.Enlace(Ids.nuevo("link"), true, Fechas.isoUtc(System.currentTimeMillis()), mapOf("title" to e.titulo + " (copia)", "url" to e.url, "categoryId" to e.categoria, "descripcion" to e.descripcion)))
                    }
                    OpcionMenu("eliminar.", Lienzo.negativo) { cerrar(); borrar = e }
                }
            }
        }
    }
    borrar?.let { e -> Confirmar("¿eliminar «${e.titulo}»?", si = "eliminar.", alCancelar = { borrar = null }) { borrar = null; hacer(OperacionGuardados.BorrarEnlace(e.id)) } }
    when (val h = hoja) {
        is HojaEnlace.De -> EditorEnlace(h.e, h.nuevo, cats, guardar) { hoja = null }
        is HojaEnlace.Categoria -> EditorCategoria(h.c, h.nueva, cats, todos.count { it.categoria == h.c.id }, guardar) { hoja = null }
        null -> Unit
    }
}

@Composable
private fun EditorEnlace(e: EnlaceWeb, nuevo: Boolean, cats: List<CategoriaEnlace>, guardar: suspend (List<Operacion>) -> Boolean, cerrar: () -> Unit) {
    var c by remember { mutableStateOf(e) }
    val campos = { x: EnlaceWeb -> mapOf("title" to x.titulo, "url" to x.url, "categoryId" to x.categoria, "descripcion" to x.descripcion) }
    // Solo direcciones web: nada de «javascript:» ni otros esquemas.
    val otro = Regex("^[a-z][a-z0-9+.-]*:(?!\\d)", RegexOption.IGNORE_CASE).containsMatchIn(c.url.trim()) && !Regex("^https?://", RegexOption.IGNORE_CASE).containsMatchIn(c.url.trim())
    HojaEditor(if (nuevo) "nuevo enlace." else "enlace.", c != e, c.titulo.isNotBlank() && c.url.isNotBlank() && !otro, if (nuevo) null else "¿eliminar «${e.titulo}»?" to OperacionGuardados.BorrarEnlace(e.id), {
        val antes = campos(e)
        OperacionGuardados.Enlace(e.id, nuevo, Fechas.isoUtc(System.currentTimeMillis()), if (nuevo) campos(c) else campos(c).filter { (k, v) -> antes[k] != v })
    }, guardar, cerrar) {
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            CampoTexto(c.titulo, { c = c.copy(titulo = it) }, "nombre del enlace.", estilo = Letra.tituloTarjeta)
            Separador()
            CampoTexto(c.url, { c = c.copy(url = it) }, "dirección.", teclado = direccion)
            if (otro) Text("solo se guardan direcciones web.", style = Letra.pie, color = Lienzo.negativo)
            Separador()
            CampoTexto(c.descripcion, { c = c.copy(descripcion = it) }, "para qué es.", lineas = 4)
        }
        if (cats.isNotEmpty()) Column(Modifier.tarjeta(relleno = Medida.s), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
            EtiquetaSeccion("categoría.")
            Chips(listOf("" to "sin categoría.") + cats.map { it.id to conPunto(it.nombre) }, c.categoria) { c = c.copy(categoria = it) }
        }
    }
}

@Composable
private fun EditorCategoria(cat: CategoriaEnlace, nueva: Boolean, cats: List<CategoriaEnlace>, suyos: Int, guardar: suspend (List<Operacion>) -> Boolean, cerrar: () -> Unit) {
    var c by remember { mutableStateOf(cat) }
    var destino by remember { mutableStateOf("") }
    val otras = cats.filter { it.id != cat.id }
    val adonde = otras.firstOrNull { it.id == destino }?.let { "pasan a ${it.nombre.lowercase()}" } ?: "se quedan sin categoría"
    HojaEditor(if (nueva) "nueva categoría." else "categoría.", c != cat, c.nombre.isNotBlank(),
        if (nueva) null else (if (suyos == 0) "¿borrar esta categoría?" else "¿borrar esta categoría? sus enlaces $adonde.") to OperacionGuardados.BorrarCategoria(cat.id, destino),
        { OperacionGuardados.Categoria(cat.id, nueva, c.nombre, c.color) }, guardar, cerrar) {
        Column(Modifier.tarjeta(relleno = Medida.s), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
            CampoTexto(c.nombre, { c = c.copy(nombre = it) }, "nombre de la categoría.", estilo = Letra.tituloTarjeta)
            Separador()
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                LecturaEnlaces.colores.forEach { (hex, nombre) ->
                    Box(Modifier.size(Medida.toque).pulsable(0.85f) { c = c.copy(color = hex) }.semantics { contentDescription = "color $nombre" }, contentAlignment = Alignment.Center) {
                        Box(Modifier.size(30.dp).clip(CircleShape).background(color(hex)!!), contentAlignment = Alignment.Center) { if (c.color.equals(hex, ignoreCase = true)) Icono("hecho", tintaColor, tamano = 16.dp) }
                    }
                }
            }
        }
        if (!nueva && suyos > 0 && otras.isNotEmpty()) Column(Modifier.tarjeta(relleno = Medida.s), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
            EtiquetaSeccion("si la borras, sus enlaces van a.")
            Chips(listOf("" to "sin categoría.") + otras.map { it.id to conPunto(it.nombre) }, destino) { destino = it }
        }
    }
}
