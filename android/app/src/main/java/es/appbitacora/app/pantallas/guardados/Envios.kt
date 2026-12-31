package es.appbitacora.app.pantallas.guardados

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardOptions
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import es.appbitacora.app.datos.Dinero
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.Ids
import es.appbitacora.app.datos.LecturaEnvios
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionGuardados
import es.appbitacora.app.datos.PedidoWeb
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.CabeceraPagina
import es.appbitacora.app.diseno.CampoTexto
import es.appbitacora.app.diseno.Chips
import es.appbitacora.app.diseno.Confirmar
import es.appbitacora.app.diseno.ElegirFecha
import es.appbitacora.app.diseno.Enlace
import es.appbitacora.app.diseno.EstadoVacio
import es.appbitacora.app.diseno.EtiquetaSeccion
import es.appbitacora.app.diseno.FilaValor
import es.appbitacora.app.diseno.IconoCuadrado
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.Separador
import es.appbitacora.app.diseno.TarjetaPlegable
import es.appbitacora.app.diseno.TonoCapsula
import es.appbitacora.app.diseno.TonoIcono
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.diseno.tarjetaOscura
import es.appbitacora.app.pantallas.HojaEditor
import es.appbitacora.app.pantallas.OpcionMenu
import es.appbitacora.app.pantallas.recordarAhora
import kotlinx.coroutines.launch
import java.time.LocalDate


private class HojaPedido(val p: PedidoWeb, val nuevo: Boolean)

// EnviosView.swift: el pedido más cerca de llegar en la tarjeta oscura, luego los demás y, plegados, los entregados.
@Composable
fun EnviosPantalla(doc: DocumentoBitacora, hacer: (Operacion) -> Unit, guardar: suspend (List<Operacion>) -> Boolean, consultar: suspend (String) -> String, avisar: (String) -> Unit, abrir: (String) -> Unit, volver: () -> Unit) {
    val hoy = recordarAhora().toLocalDate()
    val todos = remember(doc) { LecturaEnvios.pedidos(doc) }
    val vivos = LecturaEnvios.porLlegar(todos)
    val entregados = todos.filter { it.entregado }.reversed()
    var verEntregados by rememberSaveable { mutableStateOf(false) }
    var hoja by remember { mutableStateOf<HojaPedido?>(null) }
    var borrar by remember { mutableStateOf<PedidoWeb?>(null) }
    var consultando by remember { mutableStateOf<String?>(null) }
    val alcance = rememberCoroutineScope()
    val nuevo = { hoja = HojaPedido(PedidoWeb(Ids.nuevo("ped"), "", "", "", "", "$hoy", "", "pedido", "", "", null, emptyList()), true) }
    val acciones = Acciones(hacer, avisar, abrir, { hoja = HojaPedido(it, false) }, { borrar = it }, consultando) { p ->
        if (consultando == null) alcance.launch { consultando = p.id; try { avisar(consultar(p.id)) } finally { consultando = null } }
    }

    LazyColumn(Modifier.fillMaxSize(), contentPadding = margenes, verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
        item { CabeceraPagina("envíos.", if (vivos.isEmpty()) "nada en camino." else "${vivos.size} en camino.", volver) { Mas("nuevo pedido", nuevo) } }
        val primero = vivos.firstOrNull()
        if (primero == null) item(key = "vacio") {
            Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.s)) { EstadoVacio("no esperas nada ahora mismo.", "envios"); BotonCapsula("nuevo pedido.") { nuevo() } }
        } else {
            item(key = "r-proximo") { EtiquetaSeccion("lo próximo.") }
            item(key = primero.id) { TarjetaPedido(primero, hoy, true, acciones) }
        }
        if (vivos.size > 1) {
            item(key = "r-camino") { EtiquetaSeccion("en camino.") }
            items(vivos.drop(1), key = { it.id }) { TarjetaPedido(it, hoy, false, acciones) }
        }
        if (entregados.isNotEmpty()) {
            item(key = "entregados") { TarjetaPlegable("entregados.", "${entregados.size}", verEntregados, { verEntregados = !verEntregados }) {} }
            if (verEntregados) items(entregados, key = { it.id }) { TarjetaPedido(it, hoy, false, acciones) }
        }
    }
    borrar?.let { p -> Confirmar("¿borrar el pedido «${p.titulo}»?", si = "borrar.", alCancelar = { borrar = null }) { borrar = null; hacer(OperacionGuardados.BorrarPedido(p.id)) } }
    hoja?.let { h -> EditorPedido(h.p, h.nuevo, hoy, guardar) { hoja = null } }
}

private class Acciones(val hacer: (Operacion) -> Unit, val avisar: (String) -> Unit, val abrir: (String) -> Unit, val editar: (PedidoWeb) -> Unit, val borrar: (PedidoWeb) -> Unit, val consultando: String?, val consultar: (PedidoWeb) -> Unit)

@Composable
private fun TarjetaPedido(p: PedidoWeb, hoy: LocalDate, oscura: Boolean, a: Acciones) {
    val contexto = LocalContext.current
    val tinta = if (oscura) Lienzo.sobreOscuro else Lienzo.tinta
    val suave = if (oscura) Lienzo.sobreOscuroSuave else Lienzo.tintaSecundaria
    var movimientos by rememberSaveable(p.id) { mutableStateOf(false) }
    Column(if (oscura) Modifier.tarjetaOscura() else Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
            IconoCuadrado("envios", if (oscura) TonoIcono.TRANSLUCIDO else TonoIcono.CLARO)
            Column(Modifier.weight(1f)) {
                Text(p.titulo, style = Letra.tituloTarjeta, color = tinta, maxLines = 2, overflow = TextOverflow.Ellipsis)
                Text(listOf(conPunto(p.tienda.ifEmpty { "otra" }), p.precio?.let(Dinero::formato) ?: "").filter { it.isNotEmpty() }.joinToString(" "), style = Letra.pie, color = suave)
            }
            MenuPuntos("opciones de ${p.titulo}", suave) { cerrar ->
                OpcionMenu("editar.") { cerrar(); a.editar(p) }
                p.pagina?.let { u -> OpcionMenu("seguir envío.") { cerrar(); a.abrir(u) } }
                if (p.url.startsWith("http") && !LecturaEnvios.esDeTransportista(p.url)) OpcionMenu("ver pedido.") { cerrar(); a.abrir(p.url) }
                if (p.seguimiento.isNotEmpty()) OpcionMenu("copiar el número.") { cerrar(); contexto.copiar("número de seguimiento", p.seguimiento); a.avisar("número copiado.") }
                OpcionMenu("borrar.", Lienzo.negativo) { cerrar(); a.borrar(p) }
            }
        }
        Text(p.llegada(hoy), style = Letra.cuerpoFuerte, color = if (p.tarde(hoy)) Lienzo.negativo else if (p.entregado) suave else if (oscura) Lienzo.naranja else Lienzo.naranjaProfundo)
        Row(horizontalArrangement = Arrangement.spacedBy(4.dp), modifier = Modifier.semantics { contentDescription = "paso ${p.paso + 1} de ${LecturaEnvios.estados.size}" }) {
            LecturaEnvios.estados.indices.forEach { i -> Box(Modifier.weight(1f).height(5.dp).clip(CircleShape).background(if (i <= p.paso) Lienzo.naranja else if (oscura) Lienzo.sobreOscuroSuave.copy(alpha = 0.3f) else Lienzo.sutil)) }
        }
        Text(LecturaEnvios.estados[p.paso].second, style = Letra.pieFuerte, color = tinta)
        if (p.nota.isNotEmpty()) Text(p.nota, style = Letra.pie, color = suave)
        if (p.seguimiento.isNotEmpty()) Text(p.seguimiento, style = Letra.hora, color = suave, maxLines = 1, overflow = TextOverflow.Ellipsis)
        if (p.movimientos.isNotEmpty()) {
            Enlace(if (movimientos) "ocultar movimientos." else if (p.movimientos.size == 1) "ver 1 movimiento." else "ver ${p.movimientos.size} movimientos.", tinta) { movimientos = !movimientos }
            if (movimientos) p.movimientos.forEach { m -> Column { Text(m.texto, style = Letra.pie, color = tinta); Text(m.fecha, style = Letra.hora, color = suave) } }
        }
        if (!p.entregado) Row(horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
            val (estado, nombre) = LecturaEnvios.estados[p.paso + 1]
            BotonCapsula(nombre, if (oscura) TonoCapsula.BLANCO else TonoCapsula.OSCURO) { a.hacer(OperacionGuardados.Pedido(p.id, false, "$hoy", mapOf("estado" to estado))) }
            if (p.seguimiento.isNotEmpty()) BotonCapsula(if (a.consultando == p.id) "consultando…" else "actualizar.", if (oscura) TonoCapsula.BLANCO else TonoCapsula.CLARO, activo = a.consultando == null) { a.consultar(p) }
        }
    }
}

@Composable
private fun FilaFecha(rotulo: String, valor: String, hoy: LocalDate, poner: (String) -> Unit) {
    var elige by remember { mutableStateOf(false) }
    FilaValor(rotulo, Fechas.desdeIso(valor)?.let { Fechas.relativa(it, hoy) } ?: "sin fecha.", if (valor.isEmpty()) null else ({ poner("") })) { elige = true }
    if (elige) ElegirFecha(Fechas.desdeIso(valor) ?: hoy, { elige = false }) { elige = false; poner("$it") }
}

@Composable
private fun EditorPedido(p: PedidoWeb, nuevo: Boolean, hoy: LocalDate, guardar: suspend (List<Operacion>) -> Boolean, cerrar: () -> Unit) {
    val campos = { x: PedidoWeb -> mapOf("titulo" to x.titulo, "tienda" to x.tienda, "seguimiento" to x.seguimiento, "url" to x.url, "fechaPedido" to x.fechaPedido, "fechaEstimada" to x.fechaEstimada, "estado" to x.estado) }
    val precioAntes = remember { p.precio?.toPlainString()?.replace('.', ',') ?: "" }
    var c by remember { mutableStateOf(p) }
    var precio by remember { mutableStateOf(precioAntes) }
    var nota by remember { mutableStateOf("") }
    HojaEditor(if (nuevo) "nuevo pedido." else "pedido.", c != p || precio != precioAntes || nota.isNotBlank(), c.titulo.isNotBlank() && (precio.isBlank() || es.appbitacora.app.datos.LecturaColecciones.importe(precio) != null),
        if (nuevo) null else "¿borrar este pedido?" to OperacionGuardados.BorrarPedido(p.id), {
            val antes = campos(p)
            OperacionGuardados.Pedido(p.id, nuevo, "$hoy", (if (nuevo) campos(c) else campos(c).filter { (k, v) -> antes[k] != v }) + (if (precio != precioAntes) mapOf("precio" to precio) else emptyMap()), nota)
        }, guardar, cerrar) {
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            CampoTexto(c.titulo, { c = c.copy(titulo = it) }, "qué has pedido.", estilo = Letra.tituloTarjeta)
            Separador()
            CampoTexto(c.seguimiento, { c = c.copy(seguimiento = it) }, "número de seguimiento.", teclado = KeyboardOptions(capitalization = KeyboardCapitalization.Characters, autoCorrectEnabled = false))
            Separador()
            CampoTexto(c.url, { c = c.copy(url = it) }, "enlace del pedido.", teclado = direccion)
            Separador()
            CampoTexto(precio, { precio = it }, "precio.", teclado = cifras)
        }
        Column(Modifier.tarjeta(relleno = Medida.s), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
            EtiquetaSeccion("tienda.")
            Chips((LecturaEnvios.tiendas + listOf(p.tienda).filter { it.isNotEmpty() && it !in LecturaEnvios.tiendas }).map { it to conPunto(it) }, c.tienda) { c = c.copy(tienda = if (c.tienda == it) "" else it) }
            EtiquetaSeccion("por dónde va.")
            Chips(LecturaEnvios.estados, c.estado) { c = c.copy(estado = it) }
            FilaFecha("pedido el.", c.fechaPedido, hoy) { c = c.copy(fechaPedido = it) }
            FilaFecha("llega el.", c.fechaEstimada, hoy) { c = c.copy(fechaEstimada = it) }
        }
        Column(Modifier.tarjeta(relleno = Medida.s)) { CampoTexto(nota, { nota = it }, "nota, se apunta en el historial.", lineas = 4) }
    }
}
