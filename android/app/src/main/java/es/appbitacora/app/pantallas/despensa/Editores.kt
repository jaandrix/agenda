package es.appbitacora.app.pantallas.despensa

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.Ids
import es.appbitacora.app.datos.Ingrediente
import es.appbitacora.app.datos.LecturaDespensa
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionDespensa
import es.appbitacora.app.datos.Receta
import es.appbitacora.app.datos.SeccionesCompra
import es.appbitacora.app.datos.VistaDespensa
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.CampoTexto
import es.appbitacora.app.diseno.CasillaMarcar
import es.appbitacora.app.diseno.Chips
import es.appbitacora.app.diseno.ElegirFecha
import es.appbitacora.app.diseno.EtiquetaSeccion
import es.appbitacora.app.diseno.FilaValor
import es.appbitacora.app.diseno.Hoja
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.Separador
import es.appbitacora.app.diseno.TonoCapsula
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.pantallas.HojaEditor
import java.math.BigDecimal

private val cifras = KeyboardOptions(keyboardType = KeyboardType.Decimal)
private fun BigDecimal?.escrito() = this?.stripTrailingZeros()?.toPlainString()?.replace('.', ',') ?: ""
private fun texto(l: List<Ingrediente>) = l.joinToString("\n") { it.linea }

@Composable
fun HojaDespensa(a: DespensaAbierta, doc: DocumentoBitacora, guardar: suspend (List<Operacion>) -> Boolean, hacer: (Operacion) -> Unit, avisar: (String) -> Unit, abrir: (DespensaAbierta) -> Unit, cerrarHoja: () -> Unit) {
    val v = remember(doc) { LecturaDespensa.vista(doc) }
    when (a) {
        is DespensaAbierta.Cosa -> EditorCosa(a, guardar, cerrarHoja)
        is DespensaAbierta.Lista -> {
            var nombre by remember { mutableStateOf(a.lista?.nombre ?: "") }
            HojaEditor(if (a.lista == null) "nueva lista." else "la lista.", nombre != (a.lista?.nombre ?: ""), nombre.isNotBlank(), null, { OperacionDespensa.Lista(a.id, nombre) }, guardar, cerrarHoja) {
                Column(Modifier.tarjeta(relleno = Medida.s)) { CampoTexto(nombre, { nombre = it }, "nombre de la lista.", estilo = Letra.tituloTarjeta) }
            }
        }
        is DespensaAbierta.Terminar -> TerminarCompra(a, guardar, cerrarHoja)
        // Se busca por id: al editarla desde aquí, enseña lo nuevo.
        is DespensaAbierta.VerReceta -> v.recetas.firstOrNull { it.id == a.id }?.let { FichaReceta(it, abrir, cerrarHoja) }
        is DespensaAbierta.EditarReceta -> EditorReceta(a, guardar, cerrarHoja)
        is DespensaAbierta.Pasar -> PasarReceta(a.receta, v, hacer, avisar, cerrarHoja)
        is DespensaAbierta.EditarPlato -> EditorPlato(a, v.recetas, guardar, cerrarHoja)
    }
}

private data class CamposCosa(val texto: String, val cantidad: String, val seccion: String?, val precio: String)

@Composable
private fun EditorCosa(a: DespensaAbierta.Cosa, guardar: suspend (List<Operacion>) -> Boolean, cerrarHoja: () -> Unit) {
    val i = a.item
    val inicial = remember { CamposCosa(i?.texto ?: "", i?.cantidad ?: "", i?.seccion, i?.precio.escrito()) }
    var c by remember { mutableStateOf(inicial) }
    // Sin elegirla, la sección es la que se deduce del nombre.
    val seccion = c.seccion ?: SeccionesCompra.deducir(c.texto)
    HojaEditor(if (i == null) "a la lista." else "el producto.", c != inicial, c.texto.isNotBlank(), i?.let { "¿quitar «${it.texto}» de la lista?" to OperacionDespensa.Quitar(a.listaId, a.id) },
        { OperacionDespensa.Editar(a.listaId, a.id, c.texto, c.cantidad, seccion, c.precio) }, guardar, cerrarHoja) {
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            CampoTexto(c.texto, { c = c.copy(texto = it) }, "producto.", estilo = Letra.tituloTarjeta)
            Separador()
            CampoTexto(c.cantidad, { c = c.copy(cantidad = it) }, "cantidad.")
            Separador()
            CampoTexto(c.precio, { c = c.copy(precio = it) }, "precio aproximado.", teclado = cifras)
        }
        EtiquetaSeccion("sección.")
        Chips(SeccionesCompra.todas, seccion) { c = c.copy(seccion = it) }
    }
}

@Composable
private fun TerminarCompra(a: DespensaAbierta.Terminar, guardar: suspend (List<Operacion>) -> Boolean, cerrarHoja: () -> Unit) {
    var tienda by remember { mutableStateOf("") }
    var total by remember { mutableStateOf("") }
    val suma = a.lista.cesta.fold(BigDecimal.ZERO) { s, i -> s + (i.precio ?: BigDecimal.ZERO) }
    HojaEditor("terminar la compra.", false, true, null, { OperacionDespensa.Terminar(a.lista.id, a.id, Fechas.dia().toString(), tienda, total) }, guardar, cerrarHoja, boton = "terminar.", siempre = true) {
        Text("lo de la cesta sale de la lista y queda en compras pasadas. no apunta ningún gasto: el cargo llega con el extracto del banco.", style = Letra.detalle, color = Lienzo.tintaSecundaria)
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            CampoTexto(tienda, { tienda = it }, "tienda.")
            Separador()
            CampoTexto(total, { total = it }, if (suma.signum() > 0) "total, unos ${euros(suma)}." else "total.", teclado = cifras)
        }
    }
}

@Composable
private fun FichaReceta(r: Receta, abrir: (DespensaAbierta) -> Unit, cerrarHoja: () -> Unit) = Hoja(cerrarHoja) { _ ->
    Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(horizontal = Medida.margen), verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
        Text(r.nombre.lowercase().removeSuffix(".") + ".", style = Letra.titulo, color = Lienzo.tinta, modifier = Modifier.semantics { heading() })
        r.raciones?.let { Text(if (it == 1) "1 ración." else "$it raciones.", style = Letra.detalle, color = Lienzo.tintaSecundaria) }
        if (r.ingredientes.isNotEmpty()) {
            EtiquetaSeccion("ingredientes.")
            Column(Modifier.tarjeta(relleno = Medida.s)) {
                r.ingredientes.forEachIndexed { n, i ->
                    if (n > 0) Separador()
                    Row(Modifier.fillMaxWidth().padding(vertical = Medida.xs), horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
                        Text(i.texto, style = Letra.cuerpo, color = Lienzo.tinta, modifier = Modifier.weight(1f))
                        if (i.cantidad.isNotEmpty()) Text(i.cantidad, style = Letra.cuerpoFuerte, color = Lienzo.naranjaProfundo)
                    }
                }
            }
        }
        for ((rotulo, t) in listOf("cómo se hace." to r.pasos, "notas." to r.notas)) if (t.isNotBlank()) {
            EtiquetaSeccion(rotulo)
            Text(t.trim(), style = Letra.cuerpo, color = Lienzo.tinta, modifier = Modifier.tarjeta())
        }
    }
    Row(Modifier.padding(horizontal = Medida.margen, vertical = Medida.s), horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
        if (r.ingredientes.isNotEmpty()) BotonCapsula("a la lista.") { abrir(DespensaAbierta.Pasar(r)) }
        BotonCapsula("editar.", TonoCapsula.CLARO) { abrir(DespensaAbierta.EditarReceta(r)) }
    }
}

private data class CamposReceta(val nombre: String, val raciones: String, val ingredientes: String, val pasos: String, val notas: String)

@Composable
private fun EditorReceta(a: DespensaAbierta.EditarReceta, guardar: suspend (List<Operacion>) -> Boolean, cerrarHoja: () -> Unit) {
    val r = a.receta
    val inicial = remember { CamposReceta(r?.nombre ?: "", r?.raciones?.toString() ?: "", texto(r?.ingredientes.orEmpty()), r?.pasos ?: "", r?.notas ?: "") }
    var c by remember { mutableStateOf(inicial) }
    HojaEditor(if (r == null) "nueva receta." else "la receta.", c != inicial, c.nombre.isNotBlank(), r?.let { "¿eliminar la receta «${it.nombre.lowercase()}»?" to OperacionDespensa.BorrarReceta(a.id) },
        { OperacionDespensa.GuardarReceta(a.id, c.nombre, c.raciones.trim().toIntOrNull(), c.ingredientes, c.pasos, c.notas, Fechas.dia().toString()) }, guardar, cerrarHoja) {
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            CampoTexto(c.nombre, { c = c.copy(nombre = it) }, "nombre de la receta.", estilo = Letra.tituloTarjeta)
            Separador()
            CampoTexto(c.raciones, { c = c.copy(raciones = it) }, "raciones.", teclado = KeyboardOptions(keyboardType = KeyboardType.Number))
        }
        Column(Modifier.tarjeta(relleno = Medida.s)) { CampoTexto(c.ingredientes, { c = c.copy(ingredientes = it) }, "ingredientes, uno por línea: 200 g arroz.", lineas = 40) }
        Column(Modifier.tarjeta(relleno = Medida.s)) { CampoTexto(c.pasos, { c = c.copy(pasos = it) }, "cómo se hace.", lineas = 60) }
        Column(Modifier.tarjeta(relleno = Medida.s)) { CampoTexto(c.notas, { c = c.copy(notas = it) }, "notas.", lineas = 20) }
    }
}

/// Marcado lo que falta; lo que ya está por comprar, si se marca, solo se anota para qué es.
@Composable
private fun PasarReceta(r: Receta, v: VistaDespensa, hacer: (Operacion) -> Unit, avisar: (String) -> Unit, cerrarHoja: () -> Unit) {
    val ya = remember { LecturaDespensa.yaEstan(v.lista) }
    fun esta(i: Ingrediente) = SeccionesCompra.clave(i.texto) in ya
    var elegidos by remember { mutableStateOf(r.ingredientes.indices.filter { !esta(r.ingredientes[it]) }.toSet()) }
    Hoja(cerrarHoja) { cerrar ->
        Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(horizontal = Medida.margen), verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
            Column {
                Text(r.nombre.lowercase().removeSuffix(".") + ".", style = Letra.titulo, color = Lienzo.tinta, modifier = Modifier.semantics { heading() })
                Text("a «${(v.lista?.nombre ?: "casa").lowercase()}».", style = Letra.detalle, color = Lienzo.tintaSecundaria)
            }
            Column(Modifier.tarjeta(relleno = Medida.xs)) {
                r.ingredientes.forEachIndexed { n, i ->
                    val alternar = { elegidos = if (n in elegidos) elegidos - n else elegidos + n }
                    if (n > 0) Separador()
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CasillaMarcar(n in elegidos, i.texto, alternar)
                        Column(Modifier.weight(1f).defaultMinSize(minHeight = Medida.toque).pulsable(0.98f, alTocar = alternar).padding(vertical = 4.dp), verticalArrangement = Arrangement.Center) {
                            Text(i.texto, style = Letra.cuerpo, color = Lienzo.tinta)
                            val meta = listOfNotNull(i.cantidad.ifEmpty { null }, if (esta(i)) "ya está en la lista" else null)
                            if (meta.isNotEmpty()) Text(meta.joinToString(", ") + ".", style = Letra.pie, color = Lienzo.tintaSecundaria)
                        }
                    }
                }
            }
        }
        val nuevos = elegidos.count { !esta(r.ingredientes[it]) }
        Box(Modifier.padding(horizontal = Medida.margen, vertical = Medida.s)) {
            BotonCapsula(if (nuevos == 0 && elegidos.isNotEmpty()) "anotar la receta." else "pasar $nuevos a la lista.", ancho = true, activo = elegidos.isNotEmpty()) {
                hacer(OperacionDespensa.ALaLista(v.lista?.id ?: Ids.nuevo("lista", letras = 4), elegidos.sorted().map { n ->
                    val i = r.ingredientes[n]
                    OperacionDespensa.ParaLista(Ids.nuevo("cmp", letras = 6), i.texto, if (i.cantidad.isEmpty()) r.nombre else "${r.nombre} (${i.cantidad})")
                }))
                avisar(when (nuevos) { 0 -> "ya tenías todo en la lista."; 1 -> "1 ingrediente a la lista."; else -> "$nuevos ingredientes a la lista." })
                cerrar()
            }
        }
    }
}

private data class CamposPlato(val dia: String, val momento: String, val nombre: String, val recetaId: String?, val ingredientes: String)

@Composable
private fun EditorPlato(a: DespensaAbierta.EditarPlato, recetas: List<Receta>, guardar: suspend (List<Operacion>) -> Boolean, cerrarHoja: () -> Unit) {
    val p = a.plato
    val inicial = remember { CamposPlato(a.dia, p?.momento?.ifEmpty { null } ?: "comida", p?.nombre ?: "", p?.recetaId?.takeIf { id -> recetas.any { it.id == id } }, texto(p?.ingredientes.orEmpty())) }
    var c by remember { mutableStateOf(inicial) }
    var pideFecha by remember { mutableStateOf(false) }
    val dia = Fechas.desdeIso(c.dia) ?: Fechas.dia()
    HojaEditor(if (p == null) "nuevo plato." else "el plato.", c != inicial, c.nombre.isNotBlank(), p?.let { "¿quitar «${it.nombre}» de ese día?" to OperacionDespensa.BorrarPlato(a.id) }, {
        // Si se tocan los ingredientes de la receta, el plato se queda con los suyos y deja de seguirla.
        val r = recetas.firstOrNull { it.id == c.recetaId }?.takeIf { it.ingredientes == LecturaDespensa.leerIngredientes(c.ingredientes) || texto(it.ingredientes) == c.ingredientes }
        OperacionDespensa.GuardarPlato(c.dia, a.id, c.momento, c.nombre, r?.id, c.ingredientes)
    }, guardar, cerrarHoja) {
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            CampoTexto(c.nombre, { c = c.copy(nombre = it) }, "qué vas a comer.", estilo = Letra.tituloTarjeta)
            Separador()
            FilaValor("día.", Fechas.relativa(dia, Fechas.dia())) { pideFecha = true }
        }
        Chips(LecturaDespensa.momentos.map { it to "$it." }, c.momento) { c = c.copy(momento = it) }
        if (recetas.isNotEmpty()) {
            EtiquetaSeccion("de tus recetas.")
            Chips(recetas.map { it.id to it.nombre.lowercase() }, c.recetaId) { id -> recetas.firstOrNull { it.id == id }?.let { c = c.copy(recetaId = it.id, nombre = it.nombre, ingredientes = texto(it.ingredientes)) } }
        }
        Column(Modifier.tarjeta(relleno = Medida.s)) { CampoTexto(c.ingredientes, { c = c.copy(ingredientes = it) }, "ingredientes, uno por línea.", lineas = 30) }
        if (pideFecha) ElegirFecha(dia, { pideFecha = false }) { c = c.copy(dia = it.toString()); pideFecha = false }
    }
}
