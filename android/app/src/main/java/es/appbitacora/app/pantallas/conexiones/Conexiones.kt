package es.appbitacora.app.pantallas.conexiones

import kotlin.math.sin
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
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
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import es.appbitacora.app.pantallas.guardados.margenes
import es.appbitacora.app.datos.CentroConexion
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.LecturaConexiones
import es.appbitacora.app.datos.LecturaEtiquetas
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.CabeceraPagina
import es.appbitacora.app.diseno.EstadoVacio
import es.appbitacora.app.diseno.EtiquetaSeccion
import es.appbitacora.app.diseno.Icono
import es.appbitacora.app.diseno.IconoCuadrado
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.TarjetaPlegable
import es.appbitacora.app.diseno.TonoCapsula
import es.appbitacora.app.diseno.TonoIcono
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import kotlin.math.PI
import kotlin.math.cos
import kotlinx.coroutines.launch

private const val EN_EL_DIBUJO = 16
private fun corta(t: String, max: Int) = if (t.length > max) t.take(max - 1) + "…" else t

// ConexionesView.swift: el centro elegido con su dibujo y lo relacionado; debajo, los demás centros por tipo.
@Composable
fun ConexionesPantalla(doc: DocumentoBitacora, abrirVista: (String) -> Unit, volver: () -> Unit) {
    val centros = remember(doc) { LecturaConexiones.centros(doc) }
    var elegido by rememberSaveable { mutableStateOf("") }
    var abiertas by rememberSaveable { mutableStateOf(true) }
    val lista = rememberLazyListState()
    val alcance = rememberCoroutineScope()
    val actual = centros.firstOrNull { it.id == elegido } ?: centros.maxByOrNull { it.cosas.size }
    LazyColumn(Modifier.fillMaxSize(), state = lista, contentPadding = margenes, verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
        item(key = "cabecera") {
            val n = centros.flatMap { c -> c.cosas.map { it.id } }.distinct().size
            CabeceraPagina("conexiones.", if (centros.isEmpty()) "todavía no hay nada que conectar." else "$n ${if (n == 1) "cosa relacionada" else "cosas relacionadas"} en ${centros.size} ${if (centros.size == 1) "grupo" else "grupos"}.", volver)
        }
        if (actual == null) {
            item(key = "vacio") { Column(Modifier.tarjeta()) { EstadoVacio("en cuanto tengas viajes con fechas, partidos, etiquetas o asignaturas, aquí aparecerá lo que se relaciona entre sí.", "conexiones") } }
            return@LazyColumn
        }
        item(key = "centro") { Centro(actual, abrirVista) }
        item(key = "relacionados") { TarjetaPlegable("relacionados.", "${actual.cosas.size}", abiertas, { abiertas = !abiertas }) {} }
        if (abiertas) items(actual.cosas, key = { it.id }) { e ->
            Row(Modifier.tarjeta(relleno = Medida.xs, radio = Medida.radioFila).pulsable(0.98f) { abrirVista(LecturaEtiquetas.vista(e.tipo)) }, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
                IconoCuadrado(LecturaEtiquetas.icono(e.tipo), TonoIcono.CLARO)
                Column(Modifier.weight(1f)) {
                    Text(e.titulo.ifEmpty { "sin título." }, style = Letra.cuerpoFuerte, color = Lienzo.tinta, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    Text(listOf(LecturaEtiquetas.singular(e.tipo), LecturaConexiones.fecha(e.fecha)).filter { it.isNotEmpty() }.joinToString(", "), style = Letra.pie, color = Lienzo.tintaSecundaria)
                }
                Icono("derecha", Lienzo.tintaTerciaria, tamano = 14.dp)
            }
        }
        LecturaConexiones.tipos.forEach { (tipo, titulo, _) ->
            val grupo = centros.filter { it.tipo == tipo }.sortedByDescending { it.cosas.size }.take(24)
            if (grupo.isNotEmpty()) {
                item(key = "r-$tipo") { EtiquetaSeccion(titulo) }
                item(key = "g-$tipo") {
                    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
                        grupo.forEach { c ->
                            val on = c.id == actual.id
                            Column(Modifier.width(148.dp).height(96.dp).clip(RoundedCornerShape(Medida.radioTesela)).background(if (on) Lienzo.oscuro else Lienzo.tarjeta).pulsable(0.96f) { elegido = c.id; alcance.launch { lista.animateScrollToItem(0) } }
                                .semantics { selected = on }.padding(Medida.s), verticalArrangement = Arrangement.SpaceBetween) {
                                Text(c.nombre, style = Letra.cuerpoFuerte, color = if (on) Lienzo.sobreOscuro else Lienzo.tinta, maxLines = 2, overflow = TextOverflow.Ellipsis)
                                Text("${c.cosas.size} ${if (c.cosas.size == 1) "cosa" else "cosas"}", style = Letra.pie, color = if (on) Lienzo.sobreOscuroSuave else Lienzo.tintaSecundaria)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun Centro(c: CentroConexion, abrirVista: (String) -> Unit) {
    Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
        Row(horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
            Column(Modifier.weight(1f)) {
                Text(LecturaConexiones.titulo(c.tipo), style = Letra.pieFuerte, color = Lienzo.tintaSecundaria)
                Text(c.nombre, style = Letra.tituloTarjeta, color = Lienzo.tinta, maxLines = 2, overflow = TextOverflow.Ellipsis)
                if (c.sub.isNotEmpty()) Text(c.sub, style = Letra.pie, color = Lienzo.tintaSecundaria)
            }
            if (c.entradaTipo != null) BotonCapsula("abrir.", TonoCapsula.CLARO) { abrirVista(LecturaEtiquetas.vista(c.entradaTipo)) }
        }
        Constelacion(c)
        if (c.cosas.size > EN_EL_DIBUJO) Text("y ${c.cosas.size - EN_EL_DIBUJO} más en la lista.", style = Letra.pie, color = Lienzo.tintaSecundaria)
    }
}

/// renderConstelacion: hasta 16 cosas en una elipse, en dos anillos si son más de 10 para que no se pisen los nombres.
@Composable
private fun Constelacion(c: CentroConexion) {
    val medidor = rememberTextMeasurer()
    val linea = Lienzo.filoFuerte
    val punto = Lienzo.tinta
    val centro = Lienzo.naranja
    val rotulo = Letra.pie.copy(color = Lienzo.tintaSecundaria)
    val nombre = Letra.pieFuerte.copy(color = Lienzo.sobreNaranja)
    val cosas = c.cosas.take(EN_EL_DIBUJO)
    Canvas(Modifier.fillMaxWidth().height(280.dp).semantics { contentDescription = "${c.nombre} y ${c.cosas.size} ${if (c.cosas.size == 1) "cosa relacionada" else "cosas relacionadas"}" }) {
        val puntos = cosas.mapIndexed { i, _ ->
            val a = -PI / 2 + i * 2 * PI / cosas.size
            val k = if (cosas.size > 10 && i % 2 == 1) 0.62f else 1f
            Offset(center.x + cos(a).toFloat() * size.width * 0.36f * k, center.y + sin(a).toFloat() * size.height * 0.38f * k)
        }
        puntos.forEach { drawLine(linea, center, it, 1.dp.toPx()) }
        puntos.forEachIndexed { i, p ->
            drawCircle(punto, 5.dp.toPx(), p)
            val t = medidor.measure(corta(cosas[i].titulo, 14), rotulo, maxLines = 1)
            val x = (p.x - t.size.width / 2f).coerceIn(0f, (size.width - t.size.width).coerceAtLeast(0f))
            drawText(t, topLeft = Offset(x, if (p.y >= center.y) p.y + 7.dp.toPx() else p.y - 7.dp.toPx() - t.size.height))
        }
        drawCircle(centro, 42.dp.toPx())
        val t = medidor.measure(corta(c.nombre, 12), nombre, maxLines = 1)
        drawText(t, topLeft = Offset(center.x - t.size.width / 2f, center.y - t.size.height / 2f))
    }
}
