package es.appbitacora.app.pantallas.guardados

import androidx.compose.foundation.layout.defaultMinSize
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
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
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import es.appbitacora.app.diseno.CabeceraPagina
import es.appbitacora.app.diseno.CampoTexto
import es.appbitacora.app.diseno.Chip
import es.appbitacora.app.diseno.Chips
import es.appbitacora.app.diseno.Confirmar
import es.appbitacora.app.diseno.EstadoVacio
import es.appbitacora.app.diseno.EtiquetaSeccion
import es.appbitacora.app.diseno.Icono
import es.appbitacora.app.diseno.IconoCuadrado
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.TonoIcono
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.LecturaEtiquetas
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionEtiqueta
import es.appbitacora.app.datos.EntradaEtiquetada
import es.appbitacora.app.pantallas.HojaEditor
import es.appbitacora.app.pantallas.OpcionMenu


// EtiquetasView.swift: las etiquetas de todo lo apuntado, con cuántas cosas lleva cada una, y dentro, esas cosas por tipo.
@Composable
fun EtiquetasPantalla(doc: DocumentoBitacora, hacer: (Operacion) -> Unit, guardar: suspend (List<Operacion>) -> Boolean, abrirVista: (String) -> Unit, volver: () -> Unit) {
    val todas = remember(doc) { LecturaEtiquetas.entradas(doc) }
    var q by rememberSaveable { mutableStateOf("") }
    var elegida by rememberSaveable { mutableStateOf<String?>(null) }
    val ruta = elegida
    if (ruta != null) {
        BackHandler { elegida = null }
        UnaEtiqueta(ruta, LecturaEtiquetas.con(ruta, todas), { hacer(it) }, guardar, abrirVista, { elegida = it })
        return
    }
    val grupos = remember(todas, q) { LecturaEtiquetas.grupos(todas, q) }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = margenes, verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
        item {
            val n = todas.flatMap { it.etiquetas }.distinct().size
            CabeceraPagina("etiquetas.", if (n == 0) "ninguna todavía." else "$n ${if (n == 1) "etiqueta" else "etiquetas"} en ${todas.size} ${if (todas.size == 1) "cosa" else "cosas"}.", volver)
        }
        if (todas.isEmpty()) item(key = "vacio") { Column(Modifier.tarjeta()) { EstadoVacio("al escribir etiquetas en un libro, un viaje o un evento, aquí verás juntas las cosas que comparten una. con viaje/japón se agrupan.", "etiquetas") } }
        else item(key = "buscar") { Buscador(q, "buscar etiqueta.") { q = it } }
        if (todas.isNotEmpty() && grupos.isEmpty()) item(key = "nada") { Column(Modifier.tarjeta()) { EstadoVacio("ninguna etiqueta dice «${q.trim()}».", "etiquetas") } }
        items(grupos, key = { it.ruta }) { g ->
            Column(Modifier.tarjeta(relleno = Medida.s, radio = Medida.radioFila)) {
                Row(Modifier.fillMaxWidth().defaultMinSize(minHeight = Medida.toque).pulsable(0.98f) { elegida = g.ruta }, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
                    Column(Modifier.weight(1f)) {
                        Text("#${g.ruta}", style = Letra.cuerpoFuerte, color = Lienzo.tinta, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(LecturaEtiquetas.desglose(g.entradas), style = Letra.pie, color = Lienzo.tintaSecundaria, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                    Chip("${g.entradas.size}")
                    Icono("derecha", Lienzo.tintaTerciaria, tamano = 16.dp)
                }
                if (g.hijas.isNotEmpty()) Chips(g.hijas.map { it to "/" + it.substringAfter('/') }, "") { elegida = it }
            }
        }
    }
}

@Composable
private fun UnaEtiqueta(ruta: String, suyas: List<EntradaEtiquetada>, hacer: (Operacion) -> Unit, guardar: suspend (List<Operacion>) -> Boolean, abrirVista: (String) -> Unit, ir: (String?) -> Unit) {
    var renombrar by remember { mutableStateOf(false) }
    var borrar by remember { mutableStateOf(false) }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = margenes, verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
        item {
            CabeceraPagina("#$ruta", if (suyas.isEmpty()) "ya no queda nada con ella." else LecturaEtiquetas.desglose(suyas) + ".", { ir(null) }) {
                MenuPuntos("opciones de la etiqueta") { cerrar ->
                    OpcionMenu("renombrar.") { cerrar(); renombrar = true }
                    OpcionMenu("eliminar.", Lienzo.negativo) { cerrar(); borrar = true }
                }
            }
        }
        suyas.groupBy { it.tipo }.forEach { (tipo, l) ->
            item(key = "r-$tipo") { EtiquetaSeccion(LecturaEtiquetas.plural(tipo) + ".") }
            items(l, key = { it.id }) { e ->
                Row(Modifier.tarjeta(relleno = Medida.xs, radio = Medida.radioFila), verticalAlignment = Alignment.CenterVertically) {
                    Row(Modifier.weight(1f).defaultMinSize(minHeight = Medida.toque).pulsable(0.98f) { abrirVista(LecturaEtiquetas.vista(tipo)) }, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
                        IconoCuadrado(LecturaEtiquetas.icono(tipo), TonoIcono.CLARO)
                        Column(Modifier.weight(1f)) {
                            Text(e.titulo.ifEmpty { "sin título." }, style = Letra.cuerpoFuerte, color = Lienzo.tinta, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            val otras = e.etiquetas.filter { it != ruta }.take(3).joinToString(" ") { "#$it" }
                            if (otras.isNotEmpty()) Text(otras, style = Letra.pie, color = Lienzo.tintaSecundaria, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    }
                    if (ruta in e.etiquetas) MenuPuntos("opciones de ${e.titulo}") { cerrar -> OpcionMenu("quitarle la etiqueta.", Lienzo.negativo) { cerrar(); hacer(OperacionEtiqueta(ruta, entrada = e.id)) } }
                }
            }
        }
    }
    if (renombrar) {
        var nombre by remember { mutableStateOf(ruta) }
        HojaEditor("renombrar etiqueta.", nombre.trim() != ruta, nombre.isNotBlank(), null, { OperacionEtiqueta(ruta, nombre.trim()) }, { ops -> guardar(ops).also { if (it) ir(nombre.trim()) } }, { renombrar = false }) {
            Column(Modifier.tarjeta(relleno = Medida.s)) { CampoTexto(nombre, { nombre = it }, "nuevo nombre.", estilo = Letra.tituloTarjeta, teclado = KeyboardOptions(capitalization = KeyboardCapitalization.None)) }
        }
    }
    if (borrar) {
        val n = suyas.count { ruta in it.etiquetas }
        Confirmar("¿quitar #$ruta de $n ${if (n == 1) "cosa" else "cosas"}?", "lo que la lleva no se borra.", "quitar.", alCancelar = { borrar = false }) { borrar = false; ir(null); hacer(OperacionEtiqueta(ruta)) }
    }
}
