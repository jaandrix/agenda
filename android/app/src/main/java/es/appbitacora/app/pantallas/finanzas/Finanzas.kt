package es.appbitacora.app.pantallas.finanzas

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.FilaMov
import es.appbitacora.app.datos.FotoImportacion
import es.appbitacora.app.datos.Ids
import es.appbitacora.app.datos.ModeloBusqueda
import es.appbitacora.app.datos.ModeloCuentas
import es.appbitacora.app.datos.ModeloPlanificacion
import es.appbitacora.app.datos.ModeloResumen
import es.appbitacora.app.datos.js
import es.appbitacora.app.datos.objeto
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.BotonRedondo
import es.appbitacora.app.diseno.CabeceraPagina
import es.appbitacora.app.diseno.CampoTexto
import es.appbitacora.app.diseno.Chips
import es.appbitacora.app.diseno.EstadoVacio
import es.appbitacora.app.diseno.Icono
import es.appbitacora.app.diseno.IconoCategoria
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.Puntito
import es.appbitacora.app.diseno.Segmento
import es.appbitacora.app.diseno.Separador
import es.appbitacora.app.diseno.TonoCapsula
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.nucleo.MotorFinanzas
import es.appbitacora.app.nucleo.PreciosInversion
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.repeatOnLifecycle
import es.appbitacora.app.nucleo.MotorFinanzas.Companion.llamada
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonElement
import kotlin.math.abs

/// Lo que la pantalla y sus hojas necesitan de la app.
class ServicioFinanzas(
    val motor: MotorFinanzas,
    val cambiar: suspend (String) -> JsonElement?,
    val preparar: () -> Unit,
    val web: () -> Unit,
    val fotos: FotosFinanzas,
    val avisar: (String) -> Unit,
    val alSalir: () -> Unit,
    val precios: PreciosInversion,
    val actualizarPrecios: suspend (forzar: Boolean) -> Unit,
) {
    suspend fun pedirPrecios() = actualizarPrecios(true)
}

/// La foto de antes de la última importación.
class FotosFinanzas(val leer: suspend () -> FotoImportacion?, val guardar: suspend (FotoImportacion?) -> Unit)

// FinanzasView.swift: cuentas, plan, movimientos y resumen. Las categorías se cambian en la web.
@Composable
fun FinanzasPantalla(doc: DocumentoBitacora, s: ServicioFinanzas, tapadas: Boolean, tapar: (Boolean) -> Unit, volver: () -> Unit, editar: (id: String?, tipo: String) -> Unit, revisar: () -> Unit, repartir: () -> Unit, suscripciones: () -> Unit, importar: () -> Unit) {
    var pestana by rememberSaveable { mutableStateOf("cuentas") }
    var rango by rememberSaveable { mutableStateOf("6m") }
    var vista by rememberSaveable { mutableStateOf("patrimonio") }
    var buscado by rememberSaveable { mutableStateOf("") }
    var filtro by rememberSaveable { mutableStateOf("") }
    var cuenta by rememberSaveable { mutableStateOf("") }
    val cifras = Cifras(tapadas)
    val alcance = rememberCoroutineScope()
    fun cambiar(l: String) { alcance.launch { s.cambiar(l) } }

    var inversion by rememberSaveable { mutableStateOf<String?>(null) }
    var nuevaInversion by remember { mutableStateOf(false) }
    var objetivo by remember { mutableStateOf(false) }
    val vuelta by s.precios.vuelta.collectAsStateWithLifecycle(context = Dispatchers.Main)

    LaunchedEffect(doc) { delay(300); s.preparar() }
    val ciclo = LocalLifecycleOwner.current
    LaunchedEffect(ciclo) { ciclo.repeatOnLifecycle(Lifecycle.State.STARTED) { while (true) { s.actualizarPrecios(false); delay(60_000) } } }
    inversion?.let { id -> InversionPantalla(id, doc, s, cifras) { inversion = null }; return }
    if (nuevaInversion) NuevaInversionHoja(s, { inversion = it }) { nuevaInversion = false }
    if (objetivo) ObjetivoHoja(doc, s) { objetivo = false }
    LaunchedEffect(buscado) { if (buscado.isNotBlank()) delay(200); filtro = buscado.trim() }

    val cuentas = if (pestana == "cuentas" || pestana == "plan")
        leerFinanzas(s.motor, doc, llamada("pestana", "cuentas", objeto("rango" to js(rango), "ver" to js(vista)).toString()), ModeloCuentas.serializer(), vuelta = vuelta) else null
    val plan = if (pestana == "plan") leerFinanzas(s.motor, doc, llamada("pestana", "planificacion", "{}"), ModeloPlanificacion.serializer()) else null
    val movimientos = if (pestana == "movimientos")
        leerFinanzas(s.motor, doc, llamada("buscar", objeto("search" to js(filtro), "account" to js(cuenta)).toString()), ModeloBusqueda.serializer()) else null
    val resumen = if (pestana == "resumen") leerFinanzas(s.motor, doc, llamada("pestana", "resumen", "{}"), ModeloResumen.serializer(), vuelta = vuelta) else null
    val leido = movimientos ?: resumen ?: plan ?: cuentas

    LazyColumn(
        Modifier.fillMaxSize().imePadding(),
        contentPadding = PaddingValues(start = Medida.margen, end = Medida.margen, top = Medida.xs, bottom = Medida.reservaBarra + Medida.xl),
        verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas),
    ) {
        item(key = "cabecera") {
            CabeceraPagina("finanzas.", Fechas.meses[Fechas.dia().monthValue - 1] + ".", volver) {
                BotonRedondo(if (tapadas) "enseñar las cifras" else "tapar las cifras", alTocar = { tapar(!tapadas) }) { Icono(if (cifras.ocultas) "tapar" else "ver", it, tamano = 20.dp) }
            }
        }
        item(key = "pestanas") { Segmento(listOf("cuentas" to "cuentas.", "plan" to "plan.", "movimientos" to "movimientos.", "resumen" to "resumen."), pestana) { pestana = it } }
        if (leido?.error != null) item(key = "error") { Box(Modifier.tarjeta()) { EstadoVacio(leido.error, "finanzas") } }
        else if (leido?.valor == null) item(key = "calculando") { Box(Modifier.tarjeta()) { EstadoVacio("haciendo cuentas…", "finanzas") } }
        when (pestana) {
            "cuentas" -> cuentas?.valor?.let { m ->
                pestanaCuentas(m, cifras, { rango = it }, { vista = it }, { editar(null, it) }, revisar, { cuenta = it; buscado = ""; pestana = "movimientos" }, { inversion = it }, { nuevaInversion = true }) { cambiar(it) }
            }
            "plan" -> plan?.valor?.let { pestanaPlan(it, cuentas?.valor, cifras, repartir) }
            "movimientos" -> movimientos?.valor?.let { pestanaMovimientos(it, cifras, buscado, { buscado = it }, cuenta, { cuenta = it }, { editar(null, "expense") }, importar) { f -> editar(f.id, f.tipo) } }
            "resumen" -> resumen?.valor?.let { pestanaResumen(it, cifras, suscripciones) { objetivo = true } }
        }
    }
}

private fun LazyListScope.pestanaCuentas(m: ModeloCuentas, cifras: Cifras, ponerRango: (String) -> Unit, ponerVista: (String) -> Unit, nuevo: (String) -> Unit, revisar: () -> Unit,
                                         verCuenta: (String) -> Unit, verInversion: (String) -> Unit, nuevaInversion: () -> Unit, cambiar: (String) -> Unit) {
    item(key = "grafica") { GraficaPatrimonio(m.grafica, cifras, ponerRango, ponerVista) }
    item(key = "nuevos") {
        Row(horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
            Acceso("gasto.", "bag", true, Modifier.weight(1f)) { nuevo("expense") }
            Acceso("ingreso.", "coin", false, Modifier.weight(1f)) { nuevo("income") }
            Acceso("traspaso.", "repeat", false, Modifier.weight(1f)) { nuevo("transfer") }
        }
    }
    if (m.porAjustar.n > 0) item(key = "ajustar") {
        Row(Modifier.tarjeta().pulsable(0.98f, alTocar = revisar), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("${m.porAjustar.n} ${if (m.porAjustar.n == 1) "movimiento" else "movimientos"} por ajustar.", style = Letra.cuerpoFuerte, color = Lienzo.tinta)
                Text("ponles categoría y revisa la cuenta.", style = Letra.pie, color = Lienzo.tintaSecundaria)
            }
            Icono("derecha", Lienzo.tintaTerciaria, tamano = 14.dp)
        }
    }
    if (m.porAjustar.incidencias.isNotEmpty()) item(key = "incidencias") {
        Bloque("${m.porAjustar.incidencias.size} con la fecha o el importe mal.") {
            Text("no cuentan en los saldos hasta que se arreglen en la web.", style = Letra.pie, color = Lienzo.tintaSecundaria)
            m.porAjustar.incidencias.take(5).forEach { Text("${it.nota}: ${it.motivo}.", style = Letra.pie, color = Lienzo.tintaSecundaria) }
        }
    }
    if (m.avisosPresupuesto.isNotEmpty()) item(key = "avisos") {
        Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
            m.avisosPresupuesto.forEach { a ->
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
                    Puntito(if (a.queda >= 0) Lienzo.aviso else Lienzo.negativo, 6.dp)
                    Text(if (a.queda >= 0) "vas al ${a.pct} % en ${a.nombre}: quedan ${cifras(a.queda)} para ${a.dias} ${if (a.dias == 1) "día" else "días"}."
                        else "${a.nombre} se ha pasado ${cifras(-a.queda)} del presupuesto este mes.", style = Letra.detalle, color = Lienzo.tinta)
                }
            }
        }
    }
    items(m.detectadas.siguenCobrando, key = { "sigue_" + it.id }) { x ->
        Sugerencia("${x.titulo} sigue cobrando.", "la diste de baja el ${x.desde} y hay ${if (x.n == 1) "un cargo" else "${x.n} cargos"}: ${cifras(x.importe)} el ${x.fecha}.",
            "dar de alta." to { cambiar(llamada("suscripcion", x.id, "alta")) }, "ya lo sé." to { cambiar(llamada("suscripcion", x.id, "visto")) })
    }
    items(m.detectadas.propuestas, key = { "det_" + it.clave }) { x ->
        Sugerencia("¿${x.nombre} es una suscripción?", "unos ${cifras(x.importe)} cada mes, hacia el día ${x.dia} (${x.meses} meses seguidos).",
            "añadir." to { cambiar(llamada("detectada", x.clave, "anadir", Ids.nuevo("sub"))) }, "no es." to { cambiar(llamada("detectada", x.clave, "ignorar", "")) })
    }
    if (m.cuentas.isNotEmpty()) item(key = "cuentas") {
        Bloque("cuentas.") {
            m.cuentas.forEachIndexed { i, c ->
                if (i > 0) Separador()
                Row(Modifier.fillMaxWidth().defaultMinSize(minHeight = 56.dp).pulsable(0.98f) { verCuenta(c.id) }, verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
                    IconoCategoria(when (c.id) { "efectivo" -> "coin"; "online" -> "phone"; else -> "bank" })
                    Column(Modifier.weight(1f)) {
                        Text("${c.nombre}.", style = Letra.cuerpoFuerte, color = Lienzo.tinta, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(if (abs(c.cambio60) < 0.005) "igual que hace 60 días." else "${cifras(c.cambio60, signo = true)} en 60 días.", style = Letra.pie, color = Lienzo.tintaSecundaria)
                    }
                    Text(cifras(c.saldo), style = Letra.numero, color = if (c.saldo < 0) Lienzo.negativo else Lienzo.tinta)
                }
            }
        }
    }
    val p = m.patrimonio
    if (p != null) item(key = "todo") {
        Bloque("todo tu dinero.", "+ inversión." to nuevaInversion) {
            FilaDato("en total.", cifras(p.total))
            p.ahorro.forEach { FilaDato("${it.nombre.lowercase()}.", cifras(it.valor)) }
            p.inversiones.forEach { x ->
                Separador()
                Row(Modifier.fillMaxWidth().pulsable(0.98f) { verInversion(x.id) }.padding(vertical = Medida.xs), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("${x.nombre}.", style = Letra.cuerpoFuerte, color = Lienzo.tinta, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        if (x.etiquetas.isNotEmpty()) Text(x.etiquetas, style = Letra.pie, color = Lienzo.tintaSecundaria)
                    }
                    Column(horizontalAlignment = Alignment.End) {
                        Text(cifras(x.valor), style = Letra.numero, color = Lienzo.tinta)
                        x.pct?.let { Text(cifras.pct(it, signo = true), style = Letra.pie, color = if (cifras.ocultas || abs(it) < 0.05) Lienzo.tintaSecundaria else if (it > 0) Lienzo.positivo else Lienzo.negativo) }
                    }
                }
            }
        }
    }
}

@Composable
private fun Acceso(texto: String, icono: String, principal: Boolean, modifier: Modifier, alTocar: () -> Unit) {
    Column(modifier.clip(RoundedCornerShape(Medida.radioTesela)).background(if (principal) Lienzo.oscuro else Lienzo.tarjeta).pulsable(alTocar = alTocar).padding(vertical = Medida.s),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        IconoCategoria(icono, tamano = Medida.icono)
        Text(texto, style = Letra.pieFuerte, color = if (principal) Lienzo.sobreOscuro else Lienzo.tinta, maxLines = 1)
    }
}

@Composable
private fun Sugerencia(titulo: String, texto: String, si: Pair<String, () -> Unit>, no: Pair<String, () -> Unit>) {
    Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
        Text(titulo, style = Letra.tituloTarjeta, color = Lienzo.tinta)
        Text(texto, style = Letra.detalle, color = Lienzo.tintaSecundaria)
        Row(horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
            BotonCapsula(si.first, alTocar = si.second)
            BotonCapsula(no.first, TonoCapsula.CLARO, alTocar = no.second)
        }
    }
}

private fun LazyListScope.pestanaPlan(m: ModeloPlanificacion, c: ModeloCuentas?, cifras: Cifras, repartir: () -> Unit) {
    if (m.categorias.isEmpty()) item(key = "sinplan") {
        Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
            EstadoVacio("este mes no tiene presupuesto.", "finanzas")
            BotonCapsula("repartir el sueldo.", ancho = true, alTocar = repartir)
        }
    } else item(key = "presupuestos") {
        Bloque("presupuestos.", "cambiar." to repartir) {
            m.categorias.forEachIndexed { i, x ->
                if (i > 0) Separador()
                Column(Modifier.padding(vertical = Medida.xs), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
                        IconoCategoria(x.icono, x.color)
                        Column(Modifier.weight(1f)) {
                            Text(x.nombre, style = Letra.cuerpoFuerte, color = Lienzo.tinta, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text("plan. ${cifras(x.planned)}", style = Letra.pie, color = Lienzo.tintaSecundaria)
                        }
                        Column(horizontalAlignment = Alignment.End) {
                            Text(cifras(x.spent), style = Letra.numero, color = Lienzo.tinta)
                            Text("de ${cifras(x.available)}", style = Letra.pie, color = Lienzo.tintaSecundaria)
                        }
                    }
                    BarraFina(maxOf(x.percentage, 2.0) / 100, when (x.status) { "superado" -> Lienzo.negativo; "aviso" -> Lienzo.aviso; else -> Lienzo.naranja })
                    Row {
                        Text((if (x.refunded > 0) "${cifras(x.refunded)} devueltos, " else "") + "el mes pasado ${cifras(x.lastMonth)}.", style = Letra.pie, color = Lienzo.tintaSecundaria, modifier = Modifier.weight(1f))
                        Text(if (cifras.ocultas) "•••" else x.estado.replace("&nbsp;", "\u00a0"), style = Letra.pieFuerte, color = if (x.status == "superado") Lienzo.negativo else Lienzo.tinta)
                    }
                }
            }
        }
    }
    if (m.otros.isNotEmpty()) item(key = "otros") {
        Bloque("otros destinos.") { m.otros.forEach { FilaDato("${it.label.lowercase()}.", cifras(it.amount)) } }
    }
    c?.ritmo?.let { r ->
        item(key = "ritmo") {
            Bloque("ritmo.") {
                Text("${cifras(r.gasto)} gastados hasta hoy" + (if (r.antes != 0.0) ", ${cifras(abs(r.dif))} ${if (r.dif > 0) "más" else "menos"} que a día ${r.dia} de ${r.mesPasado}" else "") + ".",
                    style = Letra.cuerpo, color = Lienzo.tinta)
                r.previsto?.takeIf { it != 0.0 }?.let { Text("a este ritmo, unos ${cifras(it)} a final de mes.", style = Letra.pie, color = Lienzo.tintaSecundaria) }
            }
        }
    }
    if (c != null && c.cargos.lista.isNotEmpty()) item(key = "cargos") {
        Bloque("próximos cargos.") {
            c.cargos.lista.forEach { FilaDato("${it.titulo}, ${it.cuando}.", cifras(it.importe)) }
            Text("${cifras(c.cargos.total)} en las próximas dos semanas.", style = Letra.pie, color = Lienzo.tintaSecundaria)
        }
    }
}

private fun LazyListScope.pestanaMovimientos(m: ModeloBusqueda, cifras: Cifras, buscado: String, buscar: (String) -> Unit, cuenta: String, ponerCuenta: (String) -> Unit, nuevo: () -> Unit, importar: () -> Unit, abrir: (FilaMov) -> Unit) {
    item(key = "buscador") {
        Row(Modifier.fillMaxWidth().clip(CircleShape).background(Lienzo.tarjeta).padding(horizontal = Medida.m), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
            Icono("buscar", Lienzo.tintaTerciaria, tamano = 16.dp)
            CampoTexto(buscado, buscar, "buscar un movimiento.", Modifier.weight(1f), teclado = KeyboardOptions(imeAction = ImeAction.Search))
        }
    }
    item(key = "filtro") { Chips(listOf("" to "todas.") + m.cuentas.map { it.id to it.nombre.lowercase() + "." }, cuenta, elegir = ponerCuenta) }
    item(key = "importar") {
        Row(horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
            Acceso("nuevo.", "coin", true, Modifier.weight(1f), nuevo)
            Acceso("importar extracto.", "bank", false, Modifier.weight(1f), importar)
        }
    }
    if (m.grupos.isEmpty()) item(key = "nada") {
        Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
            EstadoVacio(if (buscado.isNotBlank() || cuenta.isNotEmpty()) "ningún movimiento coincide." else "todavía no hay movimientos.", "finanzas")
            BotonCapsula("nuevo movimiento.", TonoCapsula.CLARO, ancho = true, alTocar = nuevo)
        }
    }
    m.grupos.forEach { g ->
        item(key = "mes_" + g.mes) {
            Row(Modifier.fillMaxWidth().padding(horizontal = Medida.xxs), verticalAlignment = Alignment.CenterVertically) {
                Text(g.titulo.lowercase() + ".", style = Letra.rotulo, color = Lienzo.tintaSecundaria, modifier = Modifier.weight(1f))
                Text(cifras(g.neto, signo = true), style = Letra.pieFuerte, color = Lienzo.tintaSecundaria)
            }
        }
        items(g.filas, key = { "mov_" + it.id }, contentType = { "mov" }) { f ->
            Box(Modifier.tarjeta(relleno = 0.dp, radio = Medida.radioFila).padding(horizontal = Medida.s)) { FilaMovimiento(f, cifras) { abrir(f) } }
        }
        if (g.mas > 0) item(key = "mas_" + g.mes) { Text("y ${g.mas} más. busca para encontrarlos.", style = Letra.pie, color = Lienzo.tintaSecundaria, modifier = Modifier.padding(horizontal = Medida.xxs)) }
    }
}

private fun LazyListScope.pestanaResumen(m: ModeloResumen, cifras: Cifras, suscripciones: () -> Unit, objetivo: () -> Unit) {
    listOf("este mes." to m.esteMes, "mes anterior." to m.mesAnterior).forEach { (titulo, x) ->
        item(key = titulo) {
            val neto = x.entra - x.sale
            val tope = maxOf(x.entra + x.falta, x.sale, 1.0)
            Bloque(titulo) {
                Text(cifras(neto, signo = true), style = Letra.numeroGrande, color = if (neto < 0) Lienzo.negativo else Lienzo.tinta)
                Text((if (neto >= 0) "te queda en ${x.nombre}" else "has gastado más de lo que ha entrado en ${x.nombre}") +
                    (if (x.falta > 0) ", y aún falta por entrar ${cifras(x.falta)} del sueldo previsto" else "") + ".", style = Letra.pie, color = Lienzo.tintaSecundaria)
                BarraMes("entra.", cifras(x.entra), x.entra / tope, x.falta / tope, Lienzo.positivo)
                BarraMes("sale.", cifras(x.sale), x.sale / tope, 0.0, Lienzo.naranja)
            }
        }
    }
    item(key = "fin") {
        val p = m.prevision
        Bloque("fin de mes.") {
            Text(cifras(p.fin), style = Letra.numeroGrande, color = if (p.fin < 0) Lienzo.negativo else Lienzo.tinta)
            Text("en tus cuentas el día ${p.ultimoDia}, contando lo ya comprometido${if (p.variable != 0.0) ", tu gasto normal" else ""}${if (p.porEntrar != 0.0) " y el sueldo por entrar" else ""}.",
                style = Letra.pie, color = Lienzo.tintaSecundaria)
            FilaDato("fijos que quedan.", cifras(p.fijos))
            if (p.programados != 0.0) FilaDato("gastos programados.", cifras(p.programados))
            if (p.planes != 0.0) FilaDato("planes por pagar.", cifras(p.planes))
            if (p.variable != 0.0) FilaDato("gasto normal hasta fin de mes.", cifras(p.variable))
            if (p.porEntrar != 0.0) FilaDato("sueldo por entrar.", cifras(p.porEntrar))
            p.colchon?.let { FilaDato("colchón.", if (cifras.ocultas) "•••" else "%.1f meses".format(java.util.Locale.ROOT, it).replace('.', ',')) }
            if (p.top.isNotEmpty()) FilaDato("donde más gastas.", p.top)
        }
    }
    item(key = "ahorro") {
        val a = m.ahorro
        Bloque("tasa de ahorro.") {
            if (a.meses.isEmpty()) Text("aparece al cerrar el primer mes con movimientos.", style = Letra.pie, color = Lienzo.tintaSecundaria)
            else a.media?.let { Text("de media, ${cifras.pct(it)} de lo que entra.", style = Letra.pie, color = Lienzo.tintaSecundaria) }
            (a.meses.takeLast(6).reversed() + a.enCurso).forEachIndexed { i, x ->
                val enCurso = i == minOf(a.meses.size, 6)
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
                    Text(x.nombre + if (enCurso) ", en curso." else ".", style = Letra.pie, color = if (enCurso) Lienzo.tintaSecundaria else Lienzo.tinta, modifier = Modifier.width(128.dp), maxLines = 1)
                    val t = x.tasa
                    BarraFina(if (t == null) 0.0 else maxOf(abs(t), 2.0) / 100, if ((t ?: 0.0) < 0) Lienzo.negativo else if (enCurso) Lienzo.tintaTerciaria else Lienzo.positivo, Modifier.weight(1f))
                    Text(if (t == null) "sin ingresos" else cifras.pct(t), style = Letra.pieFuerte, color = if ((t ?: 0.0) < 0) Lienzo.negativo else Lienzo.tinta)
                }
            }
        }
    }
    item(key = "objetivo") {
        val o = m.objetivo
        Bloque("camino al objetivo.", (if (o.objetivo > 0) "cambiar." else "poner uno.") to objetivo) {
            if (o.objetivo > 0) BarraFina(o.actual / o.objetivo, Lienzo.naranja)
            Text(when {
                o.objetivo == 0.0 -> "tu patrimonio es de ${cifras(o.actual)}. ponte un objetivo para ver cuándo llegas."
                o.conseguido -> "objetivo conseguido: tienes ${cifras(o.actual)} de ${cifras(o.objetivo)}."
                o.ritmo <= 0 || o.mesesHasta == null -> "a este ritmo no llegas: en los últimos meses tu patrimonio ${if (o.ritmo < 0) "baja" else "no crece"}. te faltan ${cifras(o.objetivo - o.actual)}."
                else -> "al ritmo de los últimos meses (${cifras(o.ritmo)} al mes) llegarías en ${o.mesesHasta} ${if (o.mesesHasta == 1) "mes" else "meses"}. te faltan ${cifras(o.objetivo - o.actual)}."
            }, style = Letra.detalle, color = Lienzo.tintaSecundaria)
        }
    }
    item(key = "suscripciones") {
        val mes = m.suscripciones.sumOf { it.alMes ?: it.importe }
        Bloque("suscripciones y fijos.", "gestionar." to suscripciones) {
            if (m.suscripciones.isEmpty()) Text("no tienes suscripciones ni gastos fijos activos.", style = Letra.pie, color = Lienzo.tintaSecundaria)
            else Text("${cifras(mes)} al mes, ${cifras(mes * 12)} al año.", style = Letra.detalle, color = Lienzo.tintaSecundaria)
            m.suscripciones.forEach { FilaDato("${it.titulo}, ${cuandoCobra(it)}.", cifras(it.importe)) }
        }
    }
}

fun cuandoCobra(x: ModeloResumen.Suscripcion) = when {
    x.faltan == 0 -> "hoy"
    x.faltan == 1 -> "mañana"
    x.cuando.isNotEmpty() -> x.cuando
    else -> "día ${x.dia}"
}

@Composable
private fun BarraMes(rotulo: String, cifra: String, parte: Double, falta: Double, color: androidx.compose.ui.graphics.Color) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
        Text(rotulo, style = Letra.pie, color = Lienzo.tintaSecundaria, modifier = Modifier.width(44.dp))
        BarraFina(parte, color, Modifier.weight(1f), falta)
        Text(cifra, style = Letra.pieFuerte, color = Lienzo.tinta)
    }
}
