package es.appbitacora.app.pantallas.despensa

import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.DropdownMenu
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
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import es.appbitacora.app.datos.CifraFin
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.Ids
import es.appbitacora.app.datos.ItemDespensa
import es.appbitacora.app.datos.LecturaDespensa
import es.appbitacora.app.datos.ListaDespensa
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionApunte
import es.appbitacora.app.datos.OperacionDespensa
import es.appbitacora.app.datos.Plato
import es.appbitacora.app.datos.Receta
import es.appbitacora.app.datos.SeccionesCompra
import es.appbitacora.app.datos.VistaDespensa
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.BotonRedondo
import es.appbitacora.app.diseno.CabeceraPagina
import es.appbitacora.app.diseno.CampoTexto
import es.appbitacora.app.diseno.CasillaMarcar
import es.appbitacora.app.diseno.Chip
import es.appbitacora.app.diseno.Chips
import es.appbitacora.app.diseno.Confirmar
import es.appbitacora.app.diseno.Enlace
import es.appbitacora.app.diseno.EstadoVacio
import es.appbitacora.app.diseno.EtiquetaSeccion
import es.appbitacora.app.diseno.Icono
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.Segmento
import es.appbitacora.app.diseno.Separador
import es.appbitacora.app.diseno.TarjetaPlegable
import es.appbitacora.app.diseno.TonoCapsula
import es.appbitacora.app.diseno.TonoChip
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.diseno.tarjetaOscura
import es.appbitacora.app.pantallas.OpcionMenu
import es.appbitacora.app.pantallas.recordarAhora
import kotlinx.coroutines.delay
import java.math.BigDecimal
import java.time.LocalDate

/// Lo que se abre encima de la despensa.
sealed class DespensaAbierta {
    class Cosa(val listaId: String, val item: ItemDespensa?) : DespensaAbierta() { val id = item?.id ?: Ids.nuevo("cmp", letras = 4) }
    class Lista(val lista: ListaDespensa?) : DespensaAbierta() { val id = lista?.id ?: Ids.nuevo("lista", letras = 4) }
    class Terminar(val lista: ListaDespensa) : DespensaAbierta() { val id = Ids.nuevo("cmpr", letras = 4) }
    class VerReceta(val id: String) : DespensaAbierta()
    class EditarReceta(val receta: Receta?) : DespensaAbierta() { val id = receta?.id ?: Ids.nuevo("rec", letras = 4) }
    class Pasar(val receta: Receta) : DespensaAbierta()
    class EditarPlato(val dia: String, val plato: Plato?) : DespensaAbierta() { val id = plato?.id ?: Ids.nuevo("plato", letras = 4) }
}

internal fun euros(n: BigDecimal) = CifraFin.texto(n.toDouble())
private fun fechaCorta(iso: String) = Fechas.desdeIso(iso)?.let { "${it.dayOfMonth} ${Fechas.meses[it.monthValue - 1].take(3)}" } ?: iso
private fun listaDe(v: VistaDespensa) = v.lista?.id ?: Ids.nuevo("lista", letras = 4)

// DespensaView.swift: la lista por secciones del súper, las recetas y lo que se come cada día.
@Composable
fun DespensaPantalla(doc: DocumentoBitacora, hacer: (Operacion) -> Unit, avisar: (String) -> Unit, abrir: (DespensaAbierta) -> Unit, volver: () -> Unit) {
    val v = remember(doc) { LecturaDespensa.vista(doc) }
    val hoy = recordarAhora().toLocalDate()
    var pestana by rememberSaveable { mutableStateOf("lista") }
    var plegadas by rememberSaveable { mutableStateOf(listOf("historial")) }
    var semana by rememberSaveable { mutableStateOf(0L) }
    var nuevo by rememberSaveable { mutableStateOf("") }
    var quitado by remember { mutableStateOf<OperacionDespensa.Reponer?>(null) }
    var borrarLista by remember { mutableStateOf<ListaDespensa?>(null) }
    LaunchedEffect(quitado) { if (quitado != null) { delay(6_000); quitado = null } }
    val plegar = { k: String -> plegadas = if (k in plegadas) plegadas - k else plegadas + k }
    val anadir = { t: String -> if (t.isNotBlank()) hacer(OperacionApunte.AnadirCompra(listaDe(v), listOf(t.trim()), listOf(Ids.nuevo("cmp", letras = 4)))) }

    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = Medida.margen, end = Medida.margen, top = Medida.xs, bottom = Medida.reservaBarra + Medida.xl),
        verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas),
    ) {
        item { CabeceraPagina("despensa.", subtitulo(v), volver) { MenuListas(v, abrir) { borrarLista = it } } }
        item { Segmento(listOf("lista" to "lista.", "recetas" to "recetas.", "plan" to "comidas."), pestana) { pestana = it } }
        quitado?.let { q ->
            item(key = "quitado") {
                Row(Modifier.tarjetaOscura(relleno = Medida.xs), verticalAlignment = Alignment.CenterVertically) {
                    Text("quitado de la lista.", style = Letra.detalle, color = Lienzo.sobreOscuro, modifier = Modifier.weight(1f).padding(start = Medida.xs))
                    Enlace("deshacer.", Lienzo.sobreOscuro) { hacer(q); quitado = null }
                }
            }
        }
        when (pestana) {
            "lista" -> lista(v, plegadas, plegar, nuevo, { nuevo = it }, anadir, hacer, abrir) { l, i ->
                quitado = OperacionDespensa.Reponer(l.id, i.crudo, l.items.indexOf(i)); hacer(OperacionDespensa.Quitar(l.id, i.id))
            }
            "recetas" -> recetas(v, abrir)
            else -> plan(v, hoy, semana, { semana = it }, hacer, avisar, abrir)
        }
    }
    borrarLista?.let { l ->
        Confirmar("¿eliminar la lista «${l.nombre.lowercase()}» con lo que tiene?", si = "eliminar.", alCancelar = { borrarLista = null }) { borrarLista = null; hacer(OperacionDespensa.BorrarLista(l.id)) }
    }
}

private fun subtitulo(v: VistaDespensa): String {
    val l = v.lista
    if (l == null || l.items.isEmpty()) return "la lista está vacía."
    val n = l.porComprar.size
    val t = (if (n == 1) "1 cosa" else "$n cosas") + ", ${l.cesta.size} en la cesta." + if (l.estimado.signum() > 0) " unos ${euros(l.estimado)}." else ""
    return if (v.listas.size > 1) "${l.nombre.lowercase()}. $t" else t
}

@Composable
private fun MenuListas(v: VistaDespensa, abrir: (DespensaAbierta) -> Unit, borrar: (ListaDespensa) -> Unit) {
    var menu by remember { mutableStateOf(false) }
    Box {
        BotonRedondo("listas y acciones", alTocar = { menu = true }) { Icono("puntos", it, tamano = 18.dp) }
        DropdownMenu(menu, { menu = false }, containerColor = Lienzo.tarjeta, shape = RoundedCornerShape(Medida.radioFila)) {
            OpcionMenu("añadir con detalles.") { menu = false; abrir(DespensaAbierta.Cosa(listaDe(v), null)) }
            OpcionMenu("nueva receta.") { menu = false; abrir(DespensaAbierta.EditarReceta(null)) }
            OpcionMenu("nueva lista.") { menu = false; abrir(DespensaAbierta.Lista(null)) }
            val l = v.lista
            if (l != null) OpcionMenu("renombrar «${l.nombre.lowercase()}».") { menu = false; abrir(DespensaAbierta.Lista(l)) }
            if (l != null && v.listas.size > 1) OpcionMenu("eliminar lista.", Lienzo.negativo) { menu = false; borrar(l) }
        }
    }
}

private fun LazyListScope.lista(v: VistaDespensa, plegadas: List<String>, plegar: (String) -> Unit, nuevo: String, escribir: (String) -> Unit, anadir: (String) -> Unit,
                                hacer: (Operacion) -> Unit, abrir: (DespensaAbierta) -> Unit, quitar: (ListaDespensa, ItemDespensa) -> Unit) {
    if (v.listas.size > 1) item(key = "listas") { Chips(v.listas.map { it.id to it.nombre.lowercase() + "." }, v.lista?.id) { id -> if (id != null) hacer(OperacionDespensa.ElegirLista(id)) } }
    item(key = "nuevo") {
        val foco = LocalFocusManager.current
        val meter = { anadir(nuevo); escribir("") }
        Row(Modifier.tarjeta(relleno = Medida.xs), verticalAlignment = Alignment.CenterVertically) {
            CampoTexto(nuevo, escribir, "añadir: leche, 2 tomates…", Modifier.weight(1f).padding(start = Medida.xs),
                teclado = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences, imeAction = ImeAction.Done),
                acciones = KeyboardActions(onDone = { if (nuevo.isBlank()) foco.clearFocus() else meter() }))
            if (nuevo.isNotBlank()) Enlace("añadir.", Lienzo.naranjaProfundo) { meter() }
        }
    }
    val ya = LecturaDespensa.yaEstan(v.lista)
    val siempre = v.frecuentes.filter { SeccionesCompra.clave(it) !in ya }
    if (siempre.isNotEmpty()) {
        item(key = "siempre") {
            Column(verticalArrangement = Arrangement.spacedBy(Medida.xxs)) {
                EtiquetaSeccion("lo de siempre.")
                Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
                    siempre.forEach { f ->
                        Box(Modifier.defaultMinSize(minHeight = Medida.toque).pulsable(0.94f) { anadir(f) }.semantics(mergeDescendants = true) { contentDescription = "añadir $f" }, contentAlignment = Alignment.Center) { Chip("+ $f", TonoChip.BLANCO) }
                    }
                }
            }
        }
    }
    val l = v.lista
    if (l == null || l.items.isEmpty()) item(key = "vacia") { Column(Modifier.tarjeta()) { EstadoVacio("la lista está vacía. apunta lo que falta.", "despensa") } }
    if (l != null) {
        items(LecturaDespensa.secciones(l), key = { "s_" + it.first }) { (k, nombre, cosas) ->
            TarjetaPlegable(nombre, "${cosas.size}", k !in plegadas, { plegar(k) }) { Filas(l, cosas, hacer, abrir, quitar) }
        }
        if (l.cesta.isNotEmpty()) item(key = "cesta") {
            TarjetaPlegable("en la cesta.", "${l.cesta.size}", "cesta" !in plegadas, { plegar("cesta") }) {
                Filas(l, l.cesta, hacer, abrir, quitar)
                Box(Modifier.padding(Medida.xs)) { BotonCapsula("terminar la compra.", ancho = true) { abrir(DespensaAbierta.Terminar(l)) } }
            }
        }
    }
    if (v.historial.isNotEmpty()) item(key = "historial") {
        TarjetaPlegable("compras pasadas.", "${v.historial.size}", "historial" !in plegadas, { plegar("historial") }) {
            v.historial.take(30).forEachIndexed { n, c ->
                if (n > 0) Separador()
                Row(Modifier.fillMaxWidth().padding(Medida.xs), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(c.tienda.ifEmpty { "compra" }.lowercase() + ".", style = Letra.cuerpoFuerte, color = Lienzo.tinta)
                        Text("${fechaCorta(c.fecha)}, ${c.productos} productos, ${if (c.conTicket) "con ticket" else "a mano"}${if (c.faltaron > 0) ", ${c.faltaron} sin comprar" else ""}.", style = Letra.pie, color = Lienzo.tintaSecundaria)
                    }
                    if (c.total.signum() > 0) Text(euros(c.total), style = Letra.numero, color = Lienzo.tinta)
                }
            }
        }
    }
}

@Composable
private fun ColumnScope.Filas(l: ListaDespensa, cosas: List<ItemDespensa>, hacer: (Operacion) -> Unit, abrir: (DespensaAbierta) -> Unit, quitar: (ListaDespensa, ItemDespensa) -> Unit) {
    cosas.forEachIndexed { n, i ->
        androidx.compose.runtime.key(i.id) {
            if (n > 0) Separador()
            FilaCosa(i, { hacer(OperacionDespensa.Marcar(l.id, i.id, !i.hecho)) }, { abrir(DespensaAbierta.Cosa(l.id, i)) }) { quitar(l, i) }
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun FilaCosa(i: ItemDespensa, marcar: () -> Unit, editar: () -> Unit, quitar: () -> Unit) {
    var menu by remember { mutableStateOf(false) }
    Box {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            CasillaMarcar(i.hecho, i.texto, marcar)
            Row(Modifier.weight(1f).defaultMinSize(minHeight = Medida.toque).combinedClickable(remember { MutableInteractionSource() }, indication = null, onLongClickLabel = "acciones", onLongClick = { menu = true }, onClick = editar).padding(vertical = 4.dp, horizontal = Medida.xxs),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
                if (i.cantidad.isNotEmpty()) Text(i.cantidad, style = Letra.pieFuerte, color = if (i.hecho) Lienzo.tintaTerciaria else Lienzo.naranjaProfundo, maxLines = 1,
                    modifier = Modifier.clip(RoundedCornerShape(7.dp)).background(if (i.hecho) Lienzo.sutil else Lienzo.naranjaSuave).padding(horizontal = 7.dp, vertical = 2.dp))
                Column(Modifier.weight(1f)) {
                    Text(i.texto, style = Letra.cuerpo, color = if (i.hecho) Lienzo.tintaTerciaria else Lienzo.tinta, textDecoration = if (i.hecho) TextDecoration.LineThrough else null)
                    if (i.recetas.isNotEmpty()) Text("para ${i.recetas.joinToString(", ")}", style = Letra.pie, color = Lienzo.tintaSecundaria, maxLines = 2, overflow = TextOverflow.Ellipsis)
                }
                if (i.precio != null) Text("≈ ${euros(i.precio)}", style = Letra.pie, color = Lienzo.tintaSecundaria)
            }
        }
        DropdownMenu(menu, { menu = false }, containerColor = Lienzo.tarjeta, shape = RoundedCornerShape(Medida.radioFila)) {
            OpcionMenu(if (i.hecho) "sacar de la cesta." else "a la cesta.") { menu = false; marcar() }
            OpcionMenu("editar.") { menu = false; editar() }
            OpcionMenu("eliminar.", Lienzo.negativo) { menu = false; quitar() }
        }
    }
}

private fun LazyListScope.recetas(v: VistaDespensa, abrir: (DespensaAbierta) -> Unit) {
    if (v.recetas.isEmpty()) {
        item(key = "sinRecetas") {
            Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
                EstadoVacio("aún no hay recetas. guárdalas y pasa sus ingredientes a la lista de un toque.", "despensa")
                BotonCapsula("nueva receta.") { abrir(DespensaAbierta.EditarReceta(null)) }
            }
        }
        return
    }
    item(key = "rotuloRecetas") { EtiquetaSeccion(if (v.recetas.size == 1) "1 receta." else "${v.recetas.size} recetas.", "+ receta." to { abrir(DespensaAbierta.EditarReceta(null)) }) }
    items(v.recetas, key = { "r_" + it.id }) { r ->
        val coste = remember(v, r) { LecturaDespensa.coste(r, v.listas) }
        val ya = remember(v, r) { LecturaDespensa.yaEstan(v.lista).let { y -> r.ingredientes.count { SeccionesCompra.clave(it.texto) in y } } }
        Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
            Column(Modifier.fillMaxWidth().defaultMinSize(minHeight = Medida.toque).pulsable(0.98f) { abrir(DespensaAbierta.VerReceta(r.id)) }) {
                Text(r.nombre.lowercase().removeSuffix(".") + ".", style = Letra.tituloTarjeta, color = Lienzo.tinta)
                Text(listOfNotNull(r.raciones?.let { if (it == 1) "1 ración" else "$it raciones" }, "${r.ingredientes.size} ingredientes", if (ya > 0) "$ya ya en la lista" else null,
                    coste?.let { "≈ ${euros(it.total)}" + if (it.conPrecio < it.distintos) " con ${it.conPrecio} ${if (it.conPrecio == 1) "precio" else "precios"}" else "" }).joinToString(", ") + ".", style = Letra.pie, color = Lienzo.tintaSecundaria)
                if (r.ingredientes.isNotEmpty()) Text(r.ingredientes.joinToString(", ") { it.linea.lowercase() } + ".", style = Letra.detalle, color = Lienzo.tintaSecundaria, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = Medida.xs))
            }
            if (r.ingredientes.isNotEmpty()) BotonCapsula("a la lista.", TonoCapsula.CLARO) { abrir(DespensaAbierta.Pasar(r)) }
        }
    }
}

private fun LazyListScope.plan(v: VistaDespensa, hoy: LocalDate, semana: Long, elegir: (Long) -> Unit, hacer: (Operacion) -> Unit, avisar: (String) -> Unit, abrir: (DespensaAbierta) -> Unit) {
    val dias = Fechas.semana(hoy.plusWeeks(semana))
    item(key = "semana") { Segmento(listOf(0L to "esta semana.", 1L to "la que viene."), semana, elegir) }
    items(dias, key = { "d_$it" }) { d ->
        val platos = v.plan["$d"].orEmpty()
        Column(Modifier.tarjeta(relleno = Medida.s).animateContentSize()) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
                Text("${Fechas.diasLargos[d.dayOfWeek.value - 1]} ${d.dayOfMonth}.", style = Letra.cuerpoFuerte, color = if (d < hoy) Lienzo.tintaSecundaria else Lienzo.tinta)
                if (d == hoy) Chip("hoy", TonoChip.NARANJA)
                Box(Modifier.weight(1f), contentAlignment = Alignment.CenterEnd) { Enlace("+ plato.", Lienzo.tintaSecundaria) { abrir(DespensaAbierta.EditarPlato("$d", null)) } }
            }
            platos.forEach { p ->
                Separador()
                Column(Modifier.fillMaxWidth().defaultMinSize(minHeight = Medida.toque).pulsable(0.98f) { abrir(DespensaAbierta.EditarPlato("$d", p)) }.padding(vertical = Medida.xs)) {
                    Text(p.nombre, style = Letra.cuerpo, color = Lienzo.tinta)
                    Text(listOfNotNull(p.momento.ifEmpty { null }, p.descongelar.ifEmpty { null }?.let { "del congelador: $it" }).joinToString(", ") + ".", style = Letra.pie, color = Lienzo.tintaSecundaria)
                }
            }
        }
    }
    val claves = dias.map { "$it" }
    if (claves.any { d -> v.plan[d].orEmpty().any { it.ingredientes.isNotEmpty() } }) item(key = "pasarPlan") {
        BotonCapsula("pasar lo que falta a la lista.", ancho = true) {
            val falta = LecturaDespensa.faltaDelPlan(v, claves)
            val n = falta.map { SeccionesCompra.clave(it.first.texto) }.distinct().size
            if (n == 0) avisar("ya tenías todo en la lista.")
            else {
                hacer(OperacionDespensa.ALaLista(listaDe(v), falta.map { (i, para) -> OperacionDespensa.ParaLista(Ids.nuevo("cmp", letras = 6), i.texto, para) }))
                avisar(if (n == 1) "1 cosa a la lista." else "$n cosas a la lista.")
            }
        }
    }
}
