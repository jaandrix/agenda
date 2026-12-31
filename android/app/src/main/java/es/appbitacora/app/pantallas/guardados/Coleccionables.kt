package es.appbitacora.app.pantallas.guardados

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
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import es.appbitacora.app.datos.CategoriaPiezas
import es.appbitacora.app.datos.Dinero
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.Ids
import es.appbitacora.app.datos.LecturaColecciones
import es.appbitacora.app.datos.LecturaOcio
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionGuardados
import es.appbitacora.app.datos.PiezaColeccion
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.CabeceraPagina
import es.appbitacora.app.diseno.CampoTexto
import es.appbitacora.app.diseno.Chip
import es.appbitacora.app.diseno.Chips
import es.appbitacora.app.diseno.Enlace
import es.appbitacora.app.diseno.EstadoVacio
import es.appbitacora.app.diseno.EtiquetaSeccion
import es.appbitacora.app.diseno.IconoCuadrado
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.Segmento
import es.appbitacora.app.diseno.Separador
import es.appbitacora.app.diseno.TonoIcono
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.diseno.tarjetaOscura
import es.appbitacora.app.pantallas.HojaEditor
import es.appbitacora.app.pantallas.finanzas.BarraFina
import java.math.BigDecimal


private sealed class HojaColeccion {
    class Pieza(val p: PiezaColeccion, val nueva: Boolean) : HojaColeccion()
    class Categoria(val c: CategoriaPiezas) : HojaColeccion()
}

private fun suma(l: List<PiezaColeccion>) = l.fold(BigDecimal.ZERO) { a, p -> a + p.valor }

// ColeccionablesView.swift: el valor total y una tarjeta por colección; dentro, sus piezas con buscador y orden.
@Composable
fun ColeccionablesPantalla(doc: DocumentoBitacora, guardar: suspend (List<Operacion>) -> Boolean, volver: () -> Unit) {
    val piezas = remember(doc) { LecturaColecciones.piezas(doc) }
    val cats = remember(doc) { LecturaColecciones.categorias(doc) }
    var abierta by rememberSaveable { mutableStateOf<String?>(null) }
    var hoja by remember { mutableStateOf<HojaColeccion?>(null) }
    val nueva = { cat: String -> hoja = HojaColeccion.Pieza(PiezaColeccion(Ids.nuevo("coll"), "", cat, "", BigDecimal.ZERO, "", "", "", ""), true) }
    val cat = cats.firstOrNull { it.id == abierta }
    if (cat != null) {
        BackHandler { abierta = null }
        Coleccion(cat, piezas.filter { it.categoria == cat.id }, { hoja = HojaColeccion.Pieza(it, false) }, { nueva(cat.id) }, { hoja = HojaColeccion.Categoria(cat) }) { abierta = null }
    } else LazyColumn(Modifier.fillMaxSize(), contentPadding = margenes, verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
        item { CabeceraPagina("coleccionables.", if (piezas.isEmpty()) "ninguno todavía." else if (piezas.size == 1) "1 pieza." else "${piezas.size} piezas.", volver) { Mas("nuevo coleccionable") { nueva(cats.first().id) } } }
        val total = suma(piezas)
        if (piezas.isEmpty()) item(key = "vacio") { Column(Modifier.tarjeta()) { EstadoVacio("aún no has añadido nada a tu colección.", "coleccionables") } }
        else item(key = "total") {
            Column(Modifier.tarjetaOscura()) {
                Text("valor de tu colección.", style = Letra.pie, color = Lienzo.sobreOscuroSuave)
                Text(Dinero.formato(total), style = Letra.titulo, color = Lienzo.sobreOscuro)
            }
        }
        item(key = "r-colecciones") { EtiquetaSeccion("colecciones.", "+ categoría." to { hoja = HojaColeccion.Categoria(CategoriaPiezas(Ids.nuevo("cat"), "")) }) }
        items(cats, key = { it.id }) { c ->
            val suyas = piezas.filter { it.categoria == c.id }
            val valor = suma(suyas)
            Column(Modifier.tarjeta().pulsable(0.98f) { abierta = c.id }, verticalArrangement = Arrangement.spacedBy(Medida.s)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
                    IconoCuadrado("coleccionables", if (suyas.isEmpty()) TonoIcono.CLARO else TonoIcono.OSCURO)
                    Column(Modifier.weight(1f)) {
                        Text(conPunto(c.nombre), style = Letra.tituloTarjeta, color = Lienzo.tinta, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(if (suyas.isEmpty()) "vacía." else if (suyas.size == 1) "1 pieza." else "${suyas.size} piezas.", style = Letra.pie, color = Lienzo.tintaSecundaria)
                    }
                    if (suyas.isNotEmpty()) Text(Dinero.formato(valor), style = Letra.numero, color = Lienzo.tinta)
                }
                if (total.signum() > 0 && suyas.isNotEmpty()) BarraFina(valor.toDouble() / total.toDouble(), Lienzo.naranja)
            }
        }
        val sueltas = piezas.filter { p -> cats.none { it.id == p.categoria } }
        if (sueltas.isNotEmpty()) {
            item(key = "r-sueltas") { EtiquetaSeccion("sin categoría, dales una.") }
            items(sueltas, key = { "s-${it.id}" }) { FilaPieza(it, false, false) { hoja = HojaColeccion.Pieza(it, false) } }
        }
    }
    when (val h = hoja) {
        is HojaColeccion.Pieza -> EditorPieza(h.p, h.nueva, cats, guardar) { hoja = null }
        is HojaColeccion.Categoria -> EditorCategoriaPiezas(h.c, cats, guardar) { hoja = null }
        null -> Unit
    }
}

@Composable
private fun Coleccion(cat: CategoriaPiezas, todas: List<PiezaColeccion>, abrir: (PiezaColeccion) -> Unit, nueva: () -> Unit, renombrar: () -> Unit, volver: () -> Unit) {
    var q by rememberSaveable(cat.id) { mutableStateOf("") }
    var orden by rememberSaveable { mutableStateOf("valor") }
    val n = LecturaOcio.normal(q)
    val visibles = remember(todas, n, orden) { LecturaColecciones.ordenar(todas.filter { n.isEmpty() || n in it.buscable }, orden) }
    val mejor = todas.maxByOrNull { it.valor }?.valor ?: BigDecimal.ZERO
    LazyColumn(Modifier.fillMaxSize(), contentPadding = margenes, verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
        item { CabeceraPagina(conPunto(cat.nombre), if (todas.isEmpty()) "vacía." else "${todas.size} ${if (todas.size == 1) "pieza" else "piezas"}, ${Dinero.formato(suma(todas))}.", volver) { Mas("nuevo coleccionable", nueva) } }
        if (todas.isEmpty()) item(key = "vacio") { Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.s)) { EstadoVacio("esta colección está vacía.", "coleccionables"); BotonCapsula("nuevo coleccionable.") { nueva() } } }
        else {
            item(key = "buscar") { Buscador(q, if (cat.cartas) "buscar por nombre, set o número." else "buscar en la colección.") { q = it } }
            item(key = "orden") { Segmento(listOf("valor" to "valor.", "nombre" to "nombre.", "recientes" to "recientes."), orden) { orden = it } }
            if (visibles.isEmpty()) item(key = "nada") { Column(Modifier.tarjeta()) { EstadoVacio("ninguna pieza dice «${q.trim()}».", "coleccionables") } }
            items(visibles, key = { it.id }) { p -> FilaPieza(p, cat.cartas, mejor.signum() > 0 && p.valor.compareTo(mejor) == 0) { abrir(p) } }
        }
        item(key = "renombrar") { Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) { Enlace("cambiar el nombre de la categoría.") { renombrar() } } }
    }
}

@Composable
private fun FilaPieza(p: PiezaColeccion, cartas: Boolean, mejor: Boolean, abrir: () -> Unit) {
    Row(Modifier.tarjeta(relleno = Medida.s, radio = Medida.radioFila).pulsable(0.98f, alTocar = abrir), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
        Inicial(p.nombre, if (mejor) Lienzo.oscuro else Lienzo.sutil, if (mejor) Lienzo.sobreOscuro else Lienzo.tinta)
        Column(Modifier.weight(1f)) {
            Text(p.nombre, style = Letra.cuerpoFuerte, color = Lienzo.tinta, maxLines = 2, overflow = TextOverflow.Ellipsis)
            val pie = listOf(if (cartas) p.carta else "", if (mejor) "la más valiosa" else "").filter { it.isNotEmpty() }.joinToString(", ")
            if (pie.isNotEmpty()) Text(pie, style = Letra.pie, color = Lienzo.tintaSecundaria, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        if (cartas && p.estado.isNotEmpty()) Chip(LecturaColecciones.estados.firstOrNull { it.first == p.estado }?.second ?: p.estado)
        Text(Dinero.formato(p.valor), style = Letra.numero, color = Lienzo.tinta)
    }
}

@Composable
private fun EditorPieza(p: PiezaColeccion, nueva: Boolean, cats: List<CategoriaPiezas>, guardar: suspend (List<Operacion>) -> Boolean, cerrar: () -> Unit) {
    val valorAntes = remember { if (nueva) "" else p.valor.stripTrailingZeros().toPlainString().replace('.', ',') }
    var c by remember { mutableStateOf(p) }
    var valor by remember { mutableStateOf(valorAntes) }
    val cat = cats.firstOrNull { it.id == c.categoria }
    val campos = { x: PiezaColeccion -> mapOf("name" to x.nombre, "category" to x.categoria) + if (cat?.cartas == true) mapOf("set" to x.set, "numero" to x.numero, "anio" to x.anio, "estado" to x.estado) else emptyMap() }
    HojaEditor(if (nueva) "nuevo coleccionable." else "coleccionable.", c != p || valor != valorAntes, c.nombre.isNotBlank() && cat != null && (valor.isBlank() || LecturaColecciones.importe(valor)?.let { it.signum() >= 0 } == true),
        if (nueva) null else "¿eliminar «${p.nombre}»?" to OperacionGuardados.BorrarPieza(p.id), {
            val antes = campos(p)
            OperacionGuardados.Pieza(p.id, nueva, Fechas.isoUtc(System.currentTimeMillis()), (if (nueva) campos(c) else campos(c).filter { (k, v) -> antes[k] != v }) + (if (valor != valorAntes) mapOf("value" to valor) else emptyMap()))
        }, guardar, cerrar) {
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            CampoTexto(c.nombre, { c = c.copy(nombre = it) }, "nombre de la pieza.", estilo = Letra.tituloTarjeta)
            Separador()
            CampoTexto(valor, { valor = it }, "valor de mercado, en euros.", teclado = cifras)
        }
        Column(Modifier.tarjeta(relleno = Medida.s), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
            EtiquetaSeccion("categoría.")
            Chips(cats.map { it.id to conPunto(it.nombre) }, c.categoria) { c = c.copy(categoria = it) }
        }
        if (cat?.cartas == true) Column(Modifier.tarjeta(relleno = Medida.s), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
            CampoTexto(c.set, { c = c.copy(set = it) }, "set.")
            Separador()
            CampoTexto(c.numero, { c = c.copy(numero = it) }, "número.")
            Separador()
            CampoTexto(c.anio, { t -> c = c.copy(anio = t.filter { it.isDigit() }.take(4)) }, "año.", teclado = KeyboardOptions(keyboardType = KeyboardType.Number))
            EtiquetaSeccion("estado.")
            Chips(LecturaColecciones.estados.map { it.first to conPunto(it.first) }, c.estado) { c = c.copy(estado = if (c.estado == it) "" else it) }
        }
    }
}

@Composable
private fun EditorCategoriaPiezas(c: CategoriaPiezas, cats: List<CategoriaPiezas>, guardar: suspend (List<Operacion>) -> Boolean, cerrar: () -> Unit) {
    var nombre by remember { mutableStateOf(c.nombre) }
    val repetida = cats.any { it.id != c.id && it.nombre.equals(nombre.trim(), ignoreCase = true) }
    HojaEditor(if (c.nombre.isEmpty()) "nueva categoría." else "categoría.", nombre != c.nombre, nombre.isNotBlank() && !repetida, null, { OperacionGuardados.CategoriaPieza(c.id, nombre) }, guardar, cerrar) {
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            CampoTexto(nombre, { nombre = it }, "figuras, vinilos, cómics.", estilo = Letra.tituloTarjeta)
            if (repetida) Text("ya tienes una con ese nombre.", style = Letra.pie, color = Lienzo.negativo)
        }
    }
}
