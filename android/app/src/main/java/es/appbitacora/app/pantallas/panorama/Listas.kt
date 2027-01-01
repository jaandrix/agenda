package es.appbitacora.app.pantallas.panorama

import es.appbitacora.app.datos.get
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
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
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import es.appbitacora.app.diseno.CampoTexto
import es.appbitacora.app.diseno.Chip
import es.appbitacora.app.diseno.Chips
import es.appbitacora.app.diseno.Confirmar
import es.appbitacora.app.diseno.Enlace
import es.appbitacora.app.diseno.EtiquetaSeccion
import es.appbitacora.app.diseno.Icono
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.TonoChip
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.diseno.colorWeb
import es.appbitacora.app.diseno.CasillaMarcar
import es.appbitacora.app.datos.ArbolListas
import es.appbitacora.app.datos.CajaLista
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.FilaLista
import es.appbitacora.app.datos.Ids
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionLista
import es.appbitacora.app.datos.VistaListas
import es.appbitacora.app.datos.comoId
import es.appbitacora.app.datos.lista
import es.appbitacora.app.datos.texto
import es.appbitacora.app.pantallas.HojaEditor
import es.appbitacora.app.pantallas.OpcionMenu
import es.appbitacora.app.pantallas.guardados.MenuPuntos
import es.appbitacora.app.pantallas.guardados.conPunto
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray

import es.appbitacora.app.diseno.LocalLienzo



private val marca = Regex("""^(?:[-*•]|\d+[.)]|\[[ xX]])\s*""")
private fun limpia(s: String) = s.trim().replace(marca, "").split(Regex("\\s+")).filter { it.isNotEmpty() }.joinToString(" ")

/// Dónde entra lo que se escribe abajo: sin destino, al final de la caja.
private class DestinoLista(val padre: String?, val indice: Int?, val nivel: Int, val texto: String)

// CajaListaView (ListasView.swift). Lo de cada tarea está en su «···» y al tocarla; se añade siempre desde el campo de
// abajo, que dice dónde entra, y así el teclado no se cierra entre tarea y tarea.
@Composable
internal fun CajaListaTarjeta(caja: CajaLista, v: VistaListas, doc: DocumentoBitacora, hacer: (Operacion) -> Unit, guardar: suspend (List<Operacion>) -> Boolean, avisar: (String) -> Unit,
                              editarCaja: () -> Unit, ofrecer: (Deshacer) -> Unit) {
    val alcance = rememberCoroutineScope()
    var editando by remember { mutableStateOf<FilaLista?>(null) }
    var preguntar by remember { mutableStateOf<FilaLista?>(null) }
    var borrarCaja by remember { mutableStateOf(false) }
    var destino by remember { mutableStateOf<DestinoLista?>(null) }
    val posicion = v.cajas.indexOfFirst { it.id == caja.id }
    val crudas = { doc.valor("listasPanorama").lista.orEmpty().firstOrNull { it["id"].comoId == caja.id }["tareas"].lista.orEmpty() }

    // listaAplicarMarca: la tarea, sus subtareas si se pide y, si alguna está en el plan de hoy, también allí.
    fun marcar(f: FilaLista, hecha: Boolean, conSubtareas: Boolean) {
        val ahora = System.currentTimeMillis()
        val enPlan = (listOf(f.id) + if (conSubtareas) f.debajo else emptyList()).mapNotNull { v.enHoy[it] }.filter { it.second != hecha }.map { Operacion.MarcarTarea(it.first, hecha, ahora) }
        alcance.launch { guardar(listOf(OperacionLista.Editar(caja.id, f.id, hecha = hecha, conSubtareas = conSubtareas, cuando = Fechas.isoUtc(ahora))) + enPlan) }
    }

    fun borrar(f: FilaLista) {
        val nodo = crudas().let { l -> ArbolListas.ruta(f.id, l)?.let { ArbolListas.en(l, it) } } ?: return
        if (destino?.padre == f.id || destino?.padre in f.debajo) destino = null
        alcance.launch {
            if (guardar(listOf(OperacionLista.Borrar(caja.id, f.id)))) ofrecer(Deshacer("borrada «${f.texto.ifEmpty { "sin texto" }.take(40)}»" + (if (f.debajo.isEmpty()) "." else if (f.debajo.size == 1) " y su subtarea." else " y sus ${f.debajo.size} subtareas."),
                OperacionLista.Anadir(caja.id, JsonArray(listOf(nodo)), f.padre, f.indice)))
        }
    }

    Column(Modifier.tarjeta(relleno = Medida.s)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
            Box(Modifier.weight(1f).defaultMinSize(minHeight = Medida.toque).pulsable(0.98f, alTocar = editarCaja), contentAlignment = Alignment.CenterStart) {
                val color = ArbolListas.colores.firstOrNull { it.first == caja.color }?.let { colorWeb(it.second) }?.copy(alpha = if (LocalLienzo.current.esOscuro) 0.3f else 0.6f)
                Text(conPunto(caja.nombre), style = Letra.tituloTarjeta, color = if (caja.titulo.isEmpty()) Lienzo.tintaTerciaria else Lienzo.tinta, maxLines = 2, overflow = TextOverflow.Ellipsis,
                    modifier = if (color == null) Modifier else Modifier.drawBehind { drawRect(color, Offset(0f, size.height * 0.6f), Size(size.width, size.height * 0.3f)) })
            }
            if (caja.total > 0) Chip("${caja.hechas}/${caja.total}", if (caja.hechas == caja.total) TonoChip.OSCURO else TonoChip.SUTIL)
            MenuPuntos("opciones de la lista ${caja.nombre}") { cerrar ->
                @Composable fun op(texto: String, f: () -> Unit) = OpcionMenu(texto) { cerrar(); f() }
                op("nombre y color.", editarCaja)
                op(if (caja.ocultarHechas) "mostrar las hechas." else "ocultar las hechas.") { hacer(OperacionLista.Caja(caja.id, ocultarHechas = !caja.ocultarHechas)) }
                if (caja.hayHijas) {
                    op("plegar todo.") { hacer(OperacionLista.Plegar(caja.id, true)) }
                    op("desplegar todo.") { hacer(OperacionLista.Plegar(caja.id, false)) }
                }
                if (caja.hechas > 0) op("quitar las hechas.") {
                    val antes = JsonArray(crudas())
                    alcance.launch { if (guardar(listOf(OperacionLista.QuitarHechas(caja.id)))) ofrecer(Deshacer("quitadas las hechas de «${caja.nombre}».", OperacionLista.Reponer(caja.id, antes))) }
                }
                if (posicion > 0) op("mover antes.") { hacer(OperacionLista.MoverCaja(caja.id, posicion - 1)) }
                if (posicion < v.cajas.size - 1) op("mover después.") { hacer(OperacionLista.MoverCaja(caja.id, posicion + 1)) }
                OpcionMenu("eliminar lista.", Lienzo.negativo) { cerrar(); borrarCaja = true }
            }
        }
        caja.filas.forEach { f ->
            Row(Modifier.fillMaxWidth().padding(start = (f.nivel * 20).dp), verticalAlignment = Alignment.CenterVertically) {
                if (caja.hayHijas) Box(Modifier.width(24.dp).height(Medida.toque).then(if (f.hijas == 0) Modifier else Modifier.pulsable(0.85f) { hacer(OperacionLista.Editar(caja.id, f.id, plegada = !f.plegada)) }
                    .semantics { contentDescription = (if (f.plegada) "desplegar " else "plegar ") + f.texto }), contentAlignment = Alignment.Center) {
                    if (f.hijas > 0) Icono(if (f.plegada) "derecha" else "abajo", Lienzo.tintaTerciaria, tamano = 12.dp)
                }
                CasillaMarcar(f.hecha, f.texto) { if (!f.hecha && f.pendientesDebajo > 0) preguntar = f else marcar(f, !f.hecha, false) }
                Box(Modifier.weight(1f).defaultMinSize(minHeight = Medida.toque).pulsable(0.98f) { editando = f }, contentAlignment = Alignment.CenterStart) {
                    Text(f.texto.ifEmpty { "sin texto." }, style = Letra.cuerpo, color = if (f.hecha || f.texto.isEmpty()) Lienzo.tintaTerciaria else Lienzo.tinta, textDecoration = if (f.hecha) TextDecoration.LineThrough else null)
                }
                if (f.hijas > 0) Text("${f.hijasHechas}/${f.hijas}", style = Letra.hora, color = Lienzo.tintaSecundaria, modifier = Modifier.padding(horizontal = Medida.xxs))
                if (!f.hecha && f.id in v.enHoy) Chip("en hoy", TonoChip.NARANJA)
                MenuPuntos("opciones de ${f.texto}", Lienzo.tintaTerciaria) { cerrar ->
                    @Composable fun op(texto: String, g: () -> Unit) = OpcionMenu(texto) { cerrar(); g() }
                    if (f.nivel < ArbolListas.NIVELES - 1) op("+ subtarea.") { destino = DestinoLista(f.id, null, f.nivel + 1, "dentro de «${f.texto}».") }
                    if (!f.hecha && f.id !in v.enHoy) op("a hoy.") {
                        val t = f.texto.ifEmpty { "tarea" }
                        alcance.launch { if (guardar(listOf(OperacionLista.AHoy(caja.id, f.id, Ids.nuevo("task"), v.hoy, if (caja.titulo.isEmpty()) t else "${caja.titulo}: $t")))) avisar("añadida a hoy en el plan.") }
                    }
                    if (f.previa != null) op("meter dentro de la anterior.") {
                        if (f.nivel + 1 + f.altura > ArbolListas.NIVELES) avisar("como mucho, ${ArbolListas.NIVELES} niveles.") else hacer(OperacionLista.Mover(caja.id, f.id, f.previa))
                    }
                    caja.filas.firstOrNull { it.id == f.padre }?.let { p -> op("sacar un nivel.") { hacer(OperacionLista.Mover(caja.id, f.id, p.padre, p.indice + 1)) } }
                    if (f.indice > 0) op("subir.") { hacer(OperacionLista.Mover(caja.id, f.id, f.padre, f.indice - 1)) }
                    if (f.indice < f.hermanas - 1) op("bajar.") { hacer(OperacionLista.Mover(caja.id, f.id, f.padre, f.indice + 1)) }
                    OpcionMenu("borrar.", Lienzo.negativo) { cerrar(); borrar(f) }
                }
            }
        }
        if (caja.ocultarHechas && caja.hechas > 0) Enlace("${caja.hechas} ${if (caja.hechas == 1) "hecha oculta" else "hechas ocultas"}. ver.", Lienzo.tintaSecundaria) { hacer(OperacionLista.Caja(caja.id, ocultarHechas = false)) }
        CampoAnadir(caja, destino, { destino = it }) { nodos, d ->
            hacer(OperacionLista.Anadir(caja.id, JsonArray(nodos.map { ArbolListas.nodo(it) }), d?.padre, d?.indice))
        }
    }

    editando?.let { f -> EditorFila(f, caja, v, guardar, { borrar(f) }) { editando = null } }
    preguntar?.let { f ->
        val n = f.pendientesDebajo
        AlertDialog(onDismissRequest = { preguntar = null }, containerColor = Lienzo.tarjeta,
            title = { Text("«${f.texto}» tiene ${if (n == 1) "una subtarea" else "$n subtareas"} sin hacer.", style = Letra.tituloTarjeta, color = Lienzo.tinta) },
            confirmButton = {
                Column(horizontalAlignment = Alignment.End) {
                    Enlace(if (n == 1) "marcar también su subtarea." else "marcar también sus subtareas.") { preguntar = null; marcar(f, true, true) }
                    Enlace("marcar solo esta.") { preguntar = null; marcar(f, true, false) }
                    Enlace("cancelar.", Lienzo.tintaSecundaria) { preguntar = null }
                }
            })
    }
    if (borrarCaja) Confirmar("¿eliminar «${caja.nombre}»?", if (caja.total == 0) null else if (caja.total == 1) "con su tarea." else "con sus ${caja.total} tareas.", "eliminar.", alCancelar = { borrarCaja = false }) {
        borrarCaja = false
        val antes = doc.valor("listasPanorama").lista.orEmpty()
        val n = antes.indexOfFirst { it["id"].comoId == caja.id }
        if (n >= 0) alcance.launch { if (guardar(listOf(OperacionLista.BorrarCaja(caja.id)))) ofrecer(Deshacer("lista «${caja.nombre}» eliminada.", OperacionLista.RestaurarCaja(antes[n], n))) }
    }
}

/// Lo de abajo de cada caja: con «siguiente» en el teclado se añade y se sigue escribiendo.
@Composable
private fun CampoAnadir(caja: CajaLista, destino: DestinoLista?, poner: (DestinoLista?) -> Unit, anadir: (List<String>, DestinoLista?) -> Unit) {
    var texto by rememberSaveable(caja.id) { mutableStateOf("") }
    val foco = LocalFocusManager.current
    fun enviar(t: String) {
        val lineas = t.lines().map(::limpia).filter { it.isNotEmpty() }
        texto = ""
        if (lineas.isEmpty()) { if (destino == null) foco.clearFocus() else poner(null) } else anadir(lineas, destino)
    }
    if (destino != null) Row(verticalAlignment = Alignment.CenterVertically) {
        Text(destino.texto, style = Letra.pie, color = Lienzo.tintaSecundaria, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false).padding(start = Medida.xs))
        Enlace("al final.") { poner(null) }
    }
    Row(Modifier.padding(top = Medida.xs, start = ((destino?.nivel ?: 0) * 20).dp).clip(RoundedCornerShape(Medida.radioControl)).background(Lienzo.sutil).padding(horizontal = Medida.s),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
        Icono("mas", Lienzo.tintaTerciaria, tamano = 14.dp)
        CampoTexto(texto, { if ('\n' in it) enviar(it) else texto = it }, "añadir a ${caja.nombre}.", Modifier.weight(1f),
            teclado = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences, imeAction = ImeAction.Next), acciones = KeyboardActions(onNext = { enviar(texto) }))
        if (texto.isNotBlank()) Enlace("añadir.") { enviar(texto) }
    }
}

@Composable
private fun EditorFila(f: FilaLista, caja: CajaLista, v: VistaListas, guardar: suspend (List<Operacion>) -> Boolean, borrar: () -> Unit, cerrar: () -> Unit) {
    var texto by remember { mutableStateOf(f.texto) }
    var lista by remember { mutableStateOf(caja.id) }
    val t = limpia(texto)
    // Vacía y sin subtareas se borra, como al salir de ella en la web.
    HojaEditor("tarea.", t != f.texto || lista != caja.id, t.isNotEmpty() || f.hijas == 0, null, { OperacionLista.Editar(caja.id, f.id, texto = t) }, { ops ->
        if (t.isEmpty()) { borrar(); true } else guardar(if (lista == caja.id) ops else ops + OperacionLista.Mover(caja.id, f.id, aLista = lista))
    }, cerrar) {
        Column(Modifier.tarjeta(relleno = Medida.s)) { CampoTexto(texto, { texto = it }, "qué hay que hacer.", estilo = Letra.tituloTarjeta, lineas = 4) }
        if (v.cajas.size > 1) {
            EtiquetaSeccion("lista.")
            Chips(v.cajas.map { it.id to conPunto(it.nombre) }, lista) { lista = it }
        }
    }
}

@Composable
internal fun EditorCaja(c: CajaLista, nueva: Boolean, guardar: suspend (List<Operacion>) -> Boolean, cerrar: () -> Unit) {
    var titulo by remember { mutableStateOf(c.titulo) }
    var color by remember { mutableStateOf(c.color ?: "") }
    HojaEditor(if (nueva) "nueva lista." else "lista.", titulo.trim() != c.titulo || color != (c.color ?: ""), !nueva || titulo.isNotBlank(), null, { OperacionLista.Caja(c.id, nueva, titulo.trim(), color) }, guardar, cerrar) {
        Column(Modifier.tarjeta(relleno = Medida.s)) { CampoTexto(titulo, { titulo = it }, "nombre de la lista.", estilo = Letra.tituloTarjeta) }
        EtiquetaSeccion("color del título.")
        Chips(listOf("" to "sin color.") + ArbolListas.colores.map { it.first to it.first + "." }, color) { color = it }
    }
}
