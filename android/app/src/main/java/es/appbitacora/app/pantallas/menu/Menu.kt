package es.appbitacora.app.pantallas.menu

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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardOptions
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
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import es.appbitacora.app.datos.Apartado
import es.appbitacora.app.datos.Apartados
import es.appbitacora.app.datos.CrearApunte
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.LecturaPlan
import es.appbitacora.app.datos.booleano
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.lista
import es.appbitacora.app.datos.objeto
import es.appbitacora.app.datos.Pausas
import es.appbitacora.app.datos.texto
import es.appbitacora.app.diseno.CampoTexto
import es.appbitacora.app.diseno.Chips
import es.appbitacora.app.diseno.EstadoVacio
import es.appbitacora.app.diseno.EtiquetaSeccion
import es.appbitacora.app.diseno.Hoja
import es.appbitacora.app.diseno.Icono
import es.appbitacora.app.diseno.IconoCuadrado
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.Separador
import es.appbitacora.app.diseno.TonoIcono
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.nucleo.EstadoSync
import java.time.Instant

// Las vistas de la web → el icono del catálogo.
fun iconoDeVista(vista: String): String = when (vista) {
    "calendar" -> "calendario"; "home" -> "panorama"; "planner" -> "plan"; "compra" -> "despensa"; "habits" -> "rutinas"; "notes" -> "notas"
    "events" -> "eventos"; "finances" -> "finanzas"; "work" -> "empleo"; "studies", "estudiar", "universidad" -> "estudios"; "documents" -> "documentos"
    "goals" -> "objetivos"; "projects" -> "proyectos"; "links" -> "enlaces"; "culture" -> "ocio"; "friends" -> "social"; "travels" -> "viajes"
    "actualizaciones" -> "envios"; "collectibles" -> "coleccionables"; "tags" -> "etiquetas"; "graph" -> "conexiones"; "bandeja" -> "propuestas"
    "suggestions" -> "sugerencias"; "settings" -> "ajustes"; else -> vista
}

/// Lo que queda por hacer en cada apartado (mobileCuentaMenu).
private fun cuentas(doc: DocumentoBitacora): Map<String, Int> {
    val hoy = Fechas.diaLogico()
    val plan = LecturaPlan.vista(doc, hoy, hoy)
    return mapOf(
        "planner" to plan.tareas.count { !it.hecha } + plan.recurrentes.count { !it.hecha },
        "habits" to doc.valor("habits").lista.orEmpty().count { h ->
            val o = h.objeto ?: return@count false
            o["activo"].booleano != false && !Pausas.enPausa(o, hoy.toString()) && o["completadas"][hoy.toString()].booleano != true
        },
        "actualizaciones" to doc.valor("pedidos").lista.orEmpty().count { it["estado"].texto != "entregado" },
    )
}

// MenuView.swift: buscador, «más usados.», los apartados en sus cuatro grupos (los que no son nativos abren la web) y lo de
// este móvil: apariencia, sincronización y salir.
@Composable
fun MenuPantalla(doc: DocumentoBitacora, sync: EstadoSync, correo: String?, usados: List<String>, apariencia: String, ponerApariencia: (String) -> Unit,
                 abrir: (String) -> Unit, sincronizar: () -> Unit, salir: () -> Unit) {
    var filtro by rememberSaveable { mutableStateOf("") }
    val grupos = remember(doc) { Apartados.visibles(doc) }
    val cuenta = remember(doc) { cuentas(doc) }
    val abrirVista: (Apartado) -> Unit = { abrir(Apartados.destino(it.vista, doc)) }
    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = Medida.margen, end = Medida.margen, top = Medida.m, bottom = Medida.reservaBarra + Medida.xl),
        verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas),
    ) {
        item { Text("menú.", style = Letra.titulo, color = Lienzo.tinta, modifier = Modifier.semantics { heading() }) }
        item {
            Row(Modifier.fillMaxWidth().clip(CircleShape).background(Lienzo.tarjeta).padding(horizontal = Medida.m), verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
                Icono("buscar", Lienzo.tintaTerciaria, tamano = 16.dp)
                CampoTexto(filtro, { filtro = it }, "buscar un apartado.", Modifier.weight(1f), teclado = KeyboardOptions(imeAction = ImeAction.Search))
            }
        }
        val q = CrearApunte.norm(filtro.trim())
        if (q.isNotEmpty()) {
            val lista = grupos.flatMap { it.second }.filter { CrearApunte.norm(it.nombre).contains(q) }
            item { if (lista.isEmpty()) Box(Modifier.tarjeta()) { EstadoVacio("ningún apartado con «${filtro.trim()}».", "menu") } else Filas(lista, cuenta, abrirVista) }
            return@LazyColumn
        }
        val rapidos = usados.mapNotNull { v -> grupos.flatMap { it.second }.firstOrNull { Apartados.destino(it.vista, doc) == v } }.distinct().take(4)
        if (rapidos.isNotEmpty()) {
            item { EtiquetaSeccion("más usados.") }
            item { Rejilla(rapidos, abrirVista) }
        }
        grupos.forEach { (nombre, lista) ->
            item { EtiquetaSeccion("$nombre.") }
            item { Filas(lista, cuenta, abrirVista) }
        }
        item { EtiquetaSeccion("este móvil.") }
        item {
            Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
                    IconoCuadrado("tema", TonoIcono.CLARO)
                    Text("apariencia", style = Letra.cuerpoFuerte, color = Lienzo.tinta)
                }
                Chips(listOf("sistema" to "sistema.", "claro" to "claro.", "oscuro" to "oscuro."), apariencia, elegir = ponerApariencia)
                Separador()
                Fila("nube", "sincronizar ahora", estadoLargo(sync), alTocar = sincronizar)
                Separador()
                Fila("web", "bitácora web", "appbitacora.es", web = true) { abrir("") }
                Separador()
                Fila("salir", "salir", correo ?: "", alTocar = salir)
            }
        }
    }
}

private fun estadoLargo(s: EstadoSync): String {
    val cola = when (s.pendientes) { 0 -> ""; 1 -> " 1 cambio por subir."; else -> " ${s.pendientes} cambios por subir." }
    val hora = s.ultimaMs?.let { Instant.ofEpochMilli(it).atZone(Fechas.madrid) }
    return when {
        s.sincronizando -> "sincronizando…"
        s.error != null -> s.error + cola
        hora != null -> "al día, a las %02d:%02d.".format(hora.hour, hora.minute) + cola
        else -> "sin sincronizar todavía." + cola
    }
}

@Composable
private fun Filas(lista: List<Apartado>, cuenta: Map<String, Int>, abrir: (Apartado) -> Unit) {
    Column(Modifier.tarjeta(relleno = Medida.xs)) {
        lista.forEachIndexed { i, a ->
            if (i > 0) Box(Modifier.padding(start = 54.dp)) { Separador() }
            Box(Modifier.padding(horizontal = Medida.xs)) {
                Fila(iconoDeVista(a.vista), a.nombre, cuenta = cuenta[a.vista] ?: 0, web = a.vista !in Apartados.nativos) { abrir(a) }
            }
        }
    }
}

@Composable
private fun Fila(icono: String, nombre: String, detalle: String = "", cuenta: Int = 0, web: Boolean = false, alTocar: () -> Unit) {
    Row(Modifier.fillMaxWidth().defaultMinSize(minHeight = 50.dp).pulsable(0.98f, alTocar = alTocar), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
        IconoCuadrado(icono, TonoIcono.CLARO)
        Column(Modifier.weight(1f)) {
            Text(nombre, style = Letra.cuerpoFuerte, color = Lienzo.tinta)
            if (detalle.isNotEmpty()) Text(detalle, style = Letra.pie, color = Lienzo.tintaSecundaria)
        }
        if (cuenta > 0) Text("$cuenta", style = Letra.numero, color = Lienzo.tintaSecundaria)
        if (web) {
            Text("web", style = Letra.pie, color = Lienzo.tintaTerciaria)
            Icono("web", Lienzo.tintaTerciaria, tamano = 12.dp)
        }
    }
}

@Composable
private fun Rejilla(lista: List<Apartado>, abrir: (Apartado) -> Unit) {
    Row(Modifier.tarjeta(relleno = Medida.s)) {
        for (i in 0 until 4) {
            val a = lista.getOrNull(i)
            Box(Modifier.weight(1f), contentAlignment = Alignment.TopCenter) {
                if (a != null) Column(Modifier.fillMaxWidth().pulsable(0.93f) { abrir(a) }, horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    IconoCuadrado(iconoDeVista(a.vista), TonoIcono.OSCURO, 48.dp)
                    Text(a.nombre, style = Letra.pie, color = Lienzo.tinta, maxLines = 1, overflow = TextOverflow.Ellipsis, textAlign = TextAlign.Center)
                }
            }
        }
    }
}

/// Mantener pulsado «menú.»: directo a lo que más se abre en este móvil.
@Composable
fun MasUsadosHoja(doc: DocumentoBitacora, usados: List<String>, abrir: (String) -> Unit, cerrarHoja: () -> Unit) {
    val todos = remember(doc) { Apartados.visibles(doc).flatMap { it.second } }
    val lista = (usados.mapNotNull { v -> todos.firstOrNull { Apartados.destino(it.vista, doc) == v } } + todos).distinct().take(8)
    Hoja(cerrarHoja) { cerrar ->
        Column(Modifier.padding(horizontal = Medida.margen).padding(bottom = Medida.xl), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
            Text("más usados.", style = Letra.titulo, color = Lienzo.tinta, modifier = Modifier.semantics { heading() })
            lista.chunked(4).forEach { fila -> Rejilla(fila) { a -> cerrar(); abrir(Apartados.destino(a.vista, doc)) } }
        }
    }
}
