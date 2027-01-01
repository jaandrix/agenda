package es.appbitacora.app.pantallas.finanzas

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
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
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import es.appbitacora.app.datos.ActivoCotizado
import es.appbitacora.app.datos.CifraFin
import es.appbitacora.app.datos.DatosFondo
import es.appbitacora.app.datos.DatosInversion
import es.appbitacora.app.datos.DatosObjetivoFin
import es.appbitacora.app.datos.DatosPosiciones
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.NumeroEscrito
import es.appbitacora.app.datos.Posicion
import es.appbitacora.app.datos.comoId
import es.appbitacora.app.datos.js
import es.appbitacora.app.datos.objeto
import es.appbitacora.app.diseno.CabeceraPagina
import es.appbitacora.app.diseno.CampoTexto
import es.appbitacora.app.diseno.Chips
import es.appbitacora.app.diseno.Confirmar
import es.appbitacora.app.diseno.ElegirFecha
import es.appbitacora.app.diseno.Enlace
import es.appbitacora.app.diseno.EstadoVacio
import es.appbitacora.app.diseno.EtiquetaSeccion
import es.appbitacora.app.diseno.FilaValor
import es.appbitacora.app.diseno.Interruptor
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.Segmento
import es.appbitacora.app.diseno.Separador
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.diseno.tarjetaOscura
import es.appbitacora.app.nucleo.MotorFinanzas.Companion.llamada
import es.appbitacora.app.pantallas.HojaGuardar
import es.appbitacora.app.pantallas.OpcionMenu
import es.appbitacora.app.pantallas.guardados.MenuPuntos
import es.appbitacora.app.pantallas.guardados.conPunto
import es.appbitacora.app.pantallas.guardados.margenes
import kotlin.math.abs
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private val horizontes = listOf("" to "sin poner.", "corto" to "corto plazo.", "medio" to "medio plazo.", "largo" to "largo plazo.")
private val riesgos = listOf("" to "sin poner.", "bajo" to "bajo.", "medio" to "medio.", "alto" to "alto.")
private val numeros = KeyboardOptions(keyboardType = KeyboardType.Decimal)
private val siglas = KeyboardOptions(capitalization = KeyboardCapitalization.Characters, autoCorrectEnabled = false)

private fun json(vararg pares: Pair<String, String>) = objeto(*pares.map { (k, v) -> k to js(v) }.toTypedArray()).toString()
/// El número como lo espera el motor: con punto y sin millares; lo que no sea un número va tal cual y lo dice él.
private fun crudo(t: String) = NumeroEscrito.leer(t)?.toPlainString() ?: t.trim()

private sealed interface HojaInversion {
    data class Mes(val mes: String) : HojaInversion
    data object Nombre : HojaInversion
    data object Fondo : HojaInversion
    data object Tasa : HojaInversion
    data class Operacion(val p: Posicion?) : HojaInversion
    data class Plan(val p: Posicion) : HojaInversion
}

// FichaInversionView: cómo va la cuenta, sus posiciones, el mes, la proyección (solo un fondo) y el histórico.
@Composable
fun InversionPantalla(id: String, doc: DocumentoBitacora, s: ServicioFinanzas, cifras: Cifras, volver: () -> Unit) {
    var posicion by rememberSaveable { mutableStateOf<String?>(null) }
    var hoja by remember { mutableStateOf<HojaInversion?>(null) }
    val vuelta by s.precios.vuelta.collectAsStateWithLifecycle(context = Dispatchers.Main)
    // openFichaInversion: las aportaciones que salen de los movimientos, al día antes de enseñar nada.
    LaunchedEffect(id) { s.cambiar(llamada("inversionAbrir", id)) }
    val leido = leerFinanzas(s.motor, doc, llamada("inversionDatos", id, ""), DatosInversion.serializer(), vuelta = vuelta)
    val posiciones = leerFinanzas(s.motor, doc, llamada("inversionPosiciones", id), DatosPosiciones.serializer(), vuelta = vuelta).valor
    val abierta = posiciones?.posiciones?.firstOrNull { it.id == posicion }
    BackHandler { if (posicion != null) posicion = null else volver() }
    if (posicion != null && posiciones != null && abierta != null) PosicionPagina(id, abierta, s, cifras, { posicion = null }) { hoja = it }
    else FichaCuenta(id, leido.valor, leido.error, posiciones, s, cifras, volver, { posicion = it }) { hoja = it }
    val cerrar = { hoja = null }
    when (val h = hoja) {
        is HojaInversion.Mes -> MesHoja(id, h.mes, doc, s, cerrar)
        HojaInversion.Nombre -> NombreHoja(id, leido.valor?.nombre.orEmpty(), s, cerrar)
        HojaInversion.Fondo -> FondoHoja(id, doc, s, cerrar)
        HojaInversion.Tasa -> TasaHoja(id, leido.valor?.tasa, s, cerrar)
        is HojaInversion.Operacion -> OperacionHoja(id, h.p, doc, s, cerrar)
        is HojaInversion.Plan -> PlanHoja(id, h.p, s, cerrar)
        null -> Unit
    }
}

@Composable
private fun FichaCuenta(id: String, d: DatosInversion?, error: String?, p: DatosPosiciones?, s: ServicioFinanzas, cifras: Cifras, volver: () -> Unit, abrir: (String) -> Unit, hoja: (HojaInversion) -> Unit) {
    val alcance = rememberCoroutineScope()
    fun cambiar(funcion: String, vararg textos: String) { alcance.launch { s.cambiar(llamada(funcion, id, *textos)) } }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = margenes, verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
        item(key = "cabecera") { CabeceraPagina(conPunto(d?.nombre ?: "inversión"), "cuenta de inversión.", volver) }
        if (d == null) { item(key = "espera") { Column(Modifier.tarjeta()) { EstadoVacio(error ?: "haciendo cuentas…", "finanzas") } }; return@LazyColumn }
        item(key = "ahora") {
            Column(Modifier.tarjetaOscura(), verticalArrangement = Arrangement.spacedBy(Medida.xxs)) {
                Text("vale hoy.", style = Letra.pie, color = Lienzo.sobreOscuroSuave)
                Text(cifras(d.valor), style = Letra.numeroGrande, color = Lienzo.sobreOscuro)
                Text("has puesto ${cifras(d.aportado)} y ${if (d.ganancia < 0) "pierdes" else "ganas"} ${cifras(abs(d.ganancia))}" + (d.acumulada?.let { ", " + cifras.pct(it, signo = true) } ?: "") + ".", style = Letra.detalle, color = Lienzo.sobreOscuro)
                d.media?.let { m -> Text("de media, ${cifras.pct(m, signo = true)} al mes" + (d.anual?.let { ", ${cifras.pct(it, signo = true)} al año" } ?: "") + ".", style = Letra.pie, color = Lienzo.sobreOscuroSuave) }
            }
        }
        if (p != null) item(key = "posiciones") { Posiciones(p, cifras, abrir) { hoja(HojaInversion.Operacion(null)) } }
        item(key = "mes") {
            Bloque(d.mesTitulo + ".", "apuntar." to { hoja(HojaInversion.Mes(d.mes)) }) {
                FilaDato("aportación.", d.aportacion?.let { cifras(it) } ?: "sin poner")
                FilaDato("valor de la cuenta.", d.valorMes?.let { cifras(it) } ?: "sin poner")
                Text(d.estado, style = Letra.pie, color = Lienzo.tintaSecundaria)
                if (d.distinto) {
                    Text("guardaste ${cifras(d.guardadoAportacion)} de aportación, pero tus movimientos de este mes suman ${cifras(d.sumaMovimientos)}.", style = Letra.pie, color = Lienzo.negativo)
                    Enlace("usar lo de los movimientos.") { cambiar("inversionUsarMovimientos", d.mes) }
                }
            }
        }
        if (d.caracter == "volatil") item(key = "volatil") {
            Bloque("sube y baja.") { Text("con criptomonedas o acciones nadie sabe a dónde irá el precio, así que aquí no hay proyección: lo que cuenta es lo que has puesto y lo que vale hoy.", style = Letra.detalle, color = Lienzo.tintaSecundaria) }
        }
        if (d.proyeccion.isNotEmpty()) item(key = "ritmo") {
            Bloque("si mantienes el ritmo.", "cambiar." to { hoja(HojaInversion.Tasa) }) {
                Text("poniendo ${cifras(d.ultimaAportacion)} al mes y con un ${CifraFin.porcentaje(d.tasa)} al año, que es una suposición.", style = Letra.pie, color = Lienzo.tintaSecundaria)
                d.proyeccion.forEach { x ->
                    FilaDato("en ${x.anios} ${if (x.anios == 1) "año" else "años"}.", cifras(x.base))
                    Text("pones tú ${cifras(x.puesto)}; con ${d.extra.toInt()} € más al mes, ${cifras(x.mas)}.", style = Letra.pie, color = Lienzo.tintaSecundaria)
                }
            }
        }
        if (p != null) item(key = "cuenta") {
            Bloque("la cuenta.", "cambiar nombre." to { hoja(HojaInversion.Nombre) }) {
                EtiquetaSeccion("horizonte.")
                Chips(horizontes, p.horizonte) { cambiar("inversionAjuste", "horizonte", it) }
                EtiquetaSeccion("riesgo.")
                Chips(riesgos, p.riesgo) { cambiar("inversionAjuste", "riesgo", it) }
                Interruptor("cuenta en tu patrimonio.", "fuera, suma en todo tu dinero pero no en el patrimonio ni en su objetivo.", p.enPatrimonio) { cambiar("inversionAjuste", "enPatrimonio", "$it") }
                Separador()
                Enlace("datos del fondo.") { hoja(HojaInversion.Fondo) }
            }
        }
        item(key = "historico") {
            Bloque("histórico.") {
                if (d.historico.isEmpty()) Text("todavía no hay meses.", style = Letra.pie, color = Lienzo.tintaSecundaria)
                d.historico.forEachIndexed { i, h ->
                    if (i > 0) Separador()
                    Column(Modifier.fillMaxWidth().pulsable(0.98f) { hoja(HojaInversion.Mes(h.mes)) }.padding(vertical = Medida.xs)) {
                        Row {
                            Text(conPunto(h.titulo), style = Letra.cuerpoFuerte, color = Lienzo.tinta, modifier = Modifier.weight(1f))
                            Text(h.valor?.let { cifras(it) } ?: "sin valor", style = Letra.numero, color = Lienzo.tinta)
                        }
                        Text(listOfNotNull("aportación ${cifras(h.aportacion)}", h.ganancia?.let { "ganancia ${cifras(it, signo = true)}" }, h.rent?.let { cifras.pct(it, signo = true) }, h.origen).joinToString(", "),
                            style = Letra.pie, color = Lienzo.tintaSecundaria)
                    }
                }
            }
        }
    }
}

// invPosicionesHtml: la que más pesa primero, y cuánto es cada una de la cuenta (lo que está sin invertir también cuenta).
@Composable
private fun Posiciones(p: DatosPosiciones, cifras: Cifras, abrir: (String) -> Unit, nueva: () -> Unit) {
    val orden = p.posiciones.sortedByDescending { it.vale }
    val total = orden.sumOf { it.vale } + maxOf(0.0, p.efectivo)
    Bloque("posiciones.", "+ compra o venta." to nueva) {
        if (orden.isEmpty()) Text("si en esta cuenta compras activos concretos (bitcoin, una acción, un etf), apúntalos y su valor irá al día solo.", style = Letra.detalle, color = Lienzo.tintaSecundaria)
        orden.forEachIndexed { i, x ->
            if (i > 0) Separador()
            Column(Modifier.fillMaxWidth().pulsable(0.98f) { abrir(x.id) }.padding(vertical = Medida.xs), verticalArrangement = Arrangement.spacedBy(Medida.xxs)) {
                Row(horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
                    Column(Modifier.weight(1f)) {
                        Text(x.nombre, style = Letra.cuerpoFuerte, color = Lienzo.tinta)
                        Text(listOf(x.simbolo, x.tipo, "${if (cifras.ocultas) "•••" else NumeroEscrito.cantidad(x.cantidad)} a ${cifras(x.medio)} de media").filter { it.isNotEmpty() }.joinToString(", "), style = Letra.pie, color = Lienzo.tintaSecundaria)
                        Text(x.precio?.let { "precio ${CifraFin.texto(it)}" + (x.cambio24h?.let { c -> ", hoy ${CifraFin.porcentaje(c, signo = true)}" } ?: "") } ?: "sin precio.", style = Letra.pie, color = Lienzo.tintaSecundaria)
                    }
                    Column(horizontalAlignment = Alignment.End) {
                        Text(cifras(x.valor ?: x.coste), style = Letra.numero, color = Lienzo.tinta)
                        x.ganancia?.let { g -> Text(cifras(g, signo = true), style = Letra.pie, color = if (cifras.ocultas) Lienzo.tintaSecundaria else if (g < 0) Lienzo.negativo else Lienzo.positivo) }
                    }
                }
                if (orden.size > 1 && total > 0) BarraFina(x.vale / total, Lienzo.naranja)
            }
        }
        if (orden.isNotEmpty()) Text((if (p.efectivo > 0) "más ${cifras(p.efectivo)} sin invertir en la cuenta. " else "") + if (p.sinPrecio) "lo que no tiene precio cuenta a lo que costó." else "precios de CoinGecko y Yahoo Finance, al día cada minuto con finanzas abierta.",
            style = Letra.pie, color = Lienzo.tintaSecundaria)
    }
}

/// openInvPosicion: sus operaciones y su plan.
@Composable
private fun PosicionPagina(id: String, p: Posicion, s: ServicioFinanzas, cifras: Cifras, volver: () -> Unit, hoja: (HojaInversion) -> Unit) {
    val alcance = rememberCoroutineScope()
    var borrar by remember { mutableStateOf<Posicion.Op?>(null) }
    var eliminar by remember { mutableStateOf(false) }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = margenes, verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
        item(key = "cabecera") { CabeceraPagina(conPunto(p.nombre), cifras(p.valor ?: p.coste) + ".", volver) }
        item(key = "operaciones") {
            Bloque("operaciones.", "+ compra o venta." to { hoja(HojaInversion.Operacion(p)) }) {
                Text("tienes ${if (cifras.ocultas) "•••" else NumeroEscrito.cantidad(p.cantidad)} a ${cifras(p.medio)} de media" + (if (p.realizado == 0.0) "." else ", y ${if (p.realizado > 0) "ganaste" else "perdiste"} ${cifras(abs(p.realizado))} en lo que vendiste."),
                    style = Letra.detalle, color = Lienzo.tintaSecundaria)
                p.operaciones.forEach { o ->
                    Separador()
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("${o.tipo}, ${o.dia}.", style = Letra.cuerpoFuerte, color = Lienzo.tinta)
                            Text(if (cifras.ocultas) "•••" else "${NumeroEscrito.cantidad(o.cantidad)} a ${CifraFin.texto(o.precio)}" + (if (o.comision > 0) ", ${CifraFin.texto(o.comision)} de comisión" else ""), style = Letra.pie, color = Lienzo.tintaSecundaria)
                        }
                        MenuPuntos("opciones de la ${o.tipo} de ${o.dia}") { cerrar -> OpcionMenu("borrar.", Lienzo.negativo) { cerrar(); borrar = o } }
                    }
                }
            }
        }
        item(key = "plan") {
            Bloque("el plan.", "cambiar." to { hoja(HojaInversion.Plan(p)) }) {
                val x = p.plan
                if (x.motivo.isEmpty() && x.salida.isEmpty() && x.objetivo == null && x.aportacion == null) Text("por qué la tienes y cuándo la venderías.", style = Letra.detalle, color = Lienzo.tintaSecundaria)
                if (x.motivo.isNotEmpty()) Text(x.motivo, style = Letra.cuerpo, color = Lienzo.tinta)
                x.objetivo?.let { FilaDato("precio objetivo.", CifraFin.texto(it)) }
                x.aportacion?.let { FilaDato("cada ${x.cada}.", cifras(it)) }
                if (x.salida.isNotEmpty()) FilaDato("vendería.", x.salida)
            }
        }
        item(key = "eliminar") { Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) { Enlace("eliminar posición.", Lienzo.negativo) { eliminar = true } } }
    }
    borrar?.let { o -> Confirmar("¿borrar esta ${o.tipo}?", si = "borrar.", alCancelar = { borrar = null }) { borrar = null; alcance.launch { s.cambiar(llamada("inversionBorrarOperacion", id, p.id, o.id)) } } }
    if (eliminar) Confirmar("¿eliminar esta posición con todas sus operaciones?", "no borra nada de tus movimientos.", si = "eliminar.", alCancelar = { eliminar = false }) {
        eliminar = false
        alcance.launch { if (s.cambiar(llamada("inversionBorrarPosicion", id, p.id)) != null) volver() }
    }
}

@Composable
private fun Campo(rotulo: String, valor: String, pista: String, cambiar: (String) -> Unit) {
    Row(Modifier.fillMaxWidth().defaultMinSize(minHeight = Medida.toque), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
        Text(rotulo, style = Letra.cuerpo, color = Lienzo.tinta, modifier = Modifier.weight(1f))
        CampoTexto(valor, { v -> if (v.length <= 20) cambiar(v) }, pista, Modifier.weight(1f), Letra.numero.copy(textAlign = TextAlign.End), teclado = numeros, etiqueta = rotulo)
    }
}

/// invGuardarMes. Un valor muy lejos de lo esperable suele ser un error al teclear: se avisa y se guarda si se insiste.
@Composable
private fun MesHoja(id: String, mes: String, doc: DocumentoBitacora, s: ServicioFinanzas, cerrar: () -> Unit) {
    val inicio = remember { doc }
    val d = leerFinanzas(s.motor, inicio, llamada("inversionDatos", id, mes), DatosInversion.serializer(), conUltima = false).valor
    var aportacion by remember(d == null) { mutableStateOf(NumeroEscrito.editable(d?.aportacion)) }
    var valor by remember(d == null) { mutableStateOf(NumeroEscrito.editable(d?.valorMes)) }
    var aviso by remember { mutableStateOf<String?>(null) }
    val cambiado = d != null && (aportacion != NumeroEscrito.editable(d.aportacion) || valor != NumeroEscrito.editable(d.valorMes))
    HojaGuardar(d?.mesTitulo?.let { "$it." } ?: "el mes.", cambiado, d != null && aportacion.isNotBlank() && valor.isNotBlank(), null, {
        val v = NumeroEscrito.leer(valor)
        val r = d?.referencia
        if (aviso == null && r != null && r.valor > 0 && v != null && abs(v.toDouble() - r.valor) / r.valor > 0.1) {
            aviso = "lo esperable este mes es unos ${CifraFin.texto(r.valor)} y has puesto ${CifraFin.texto(v.toDouble())}. si está bien, guárdalo así."
            false
        } else (s.cambiar(llamada("inversionGuardarMes", id, mes, crudo(aportacion), crudo(valor))) != null).also { if (it) s.avisar("${d?.mesTitulo} guardado.") }
    }, cerrar, if (aviso == null) "guardar." else "guardar así.", siempre = true) {
        if (d == null) Column(Modifier.tarjeta()) { EstadoVacio("un momento…", "finanzas") }
        else {
            Column(Modifier.tarjeta(relleno = Medida.s)) {
                if (d.deMovimientos) FilaDato("aportación.", CifraFin.texto(d.aportacion ?: 0.0)) else Campo("aportación del mes.", aportacion, "0,00") { aportacion = it }
                if (d.deMovimientos) Text("de tus movimientos: " + d.movimientos.joinToString(", ") { "${it.dia} ${CifraFin.texto(it.importe)}" } + ".", style = Letra.pie, color = Lienzo.tintaSecundaria)
                Separador()
                Campo("valor de la cuenta.", valor, "tu saldo total") { valor = it; aviso = null }
            }
            Column(verticalArrangement = Arrangement.spacedBy(Medida.xxs)) {
                d.referencia?.let { r ->
                    Text(r.texto, style = Letra.pie, color = Lienzo.tintaSecundaria)
                    if (abs(r.valor - (NumeroEscrito.leer(valor)?.toDouble() ?: 0.0)) > 0.5) Enlace("usar ${CifraFin.texto(r.valor)}.") { valor = NumeroEscrito.editable(r.valor); aviso = null }
                }
                Text(d.estado + (d.correo?.let { " según el correo, la cartera valía ${CifraFin.texto(it)}." } ?: ""), style = Letra.pie, color = Lienzo.tintaSecundaria)
                aviso?.let { Text(it, style = Letra.detalle, color = Lienzo.negativo) }
            }
        }
    }
}

@Composable
private fun NombreHoja(id: String, nombre: String, s: ServicioFinanzas, cerrar: () -> Unit) {
    var t by remember { mutableStateOf(nombre) }
    HojaGuardar("nombre.", t != nombre, t.isNotBlank(), null, { s.cambiar(llamada("inversionAjuste", id, "nombre", t.trim())) != null }, cerrar) {
        Column(Modifier.tarjeta(relleno = Medida.s)) { CampoTexto(t, { t = it.take(60) }, "nombre de la cuenta.") }
    }
}

@Composable
private fun TasaHoja(id: String, tasa: Double?, s: ServicioFinanzas, cerrar: () -> Unit) {
    val antes = remember { NumeroEscrito.editable(tasa) }
    var t by remember { mutableStateOf(antes) }
    HojaGuardar("rentabilidad.", t != antes, NumeroEscrito.leer(t) != null, null, { s.cambiar(llamada("inversionTasa", crudo(t), id)) != null }, cerrar) {
        Column(Modifier.tarjeta(relleno = Medida.s)) { Campo("al año, en %.", t, "6") { t = it } }
        Text("es una suposición tuya para calcular la proyección de esta cuenta.", style = Letra.pie, color = Lienzo.tintaSecundaria)
    }
}

/// FichaFondoSeccion: solo lo que escribe la persona.
@Composable
private fun FondoHoja(id: String, doc: DocumentoBitacora, s: ServicioFinanzas, cerrar: () -> Unit) {
    val inicio = remember { doc }
    val leido = leerFinanzas(s.motor, inicio, llamada("fondoDatos", id), DatosFondo.serializer(), conUltima = false).valor
    var d by remember(leido == null) { mutableStateOf(leido ?: DatosFondo()) }
    HojaGuardar("datos del fondo.", leido != null && d != leido, leido != null, null, {
        s.cambiar(llamada("saludAccion", "fichaFondo", json("id" to id, "isin" to d.isin, "indice" to d.indice, "riesgo" to if (d.riesgo == 0) "" else "${d.riesgo}", "ter" to d.ter, "comisiones" to d.comisiones, "notas" to d.notas))) != null
    }, cerrar) {
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            CampoTexto(d.isin, { d = d.copy(isin = it.take(20)) }, "isin.", teclado = siglas)
            Separador()
            CampoTexto(d.indice, { d = d.copy(indice = it.take(120)) }, "índice que sigue.")
            Separador()
            Campo("ter, en %.", d.ter, "0,20") { d = d.copy(ter = it) }
            Separador()
            CampoTexto(d.comisiones, { d = d.copy(comisiones = it.take(200)) }, "otras comisiones.")
            Separador()
            CampoTexto(d.notas, { d = d.copy(notas = it.take(1000)) }, "notas.", lineas = 4)
        }
        Column(Modifier.tarjeta(relleno = Medida.s), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
            EtiquetaSeccion("riesgo, de 1 a 7.")
            Chips(listOf(0 to "sin poner.") + (1..7).map { it to "$it" }, d.riesgo) { d = d.copy(riesgo = it) }
        }
        Text("cópialo del documento de datos fundamentales del fondo. bitácora no lo busca ni lo comprueba.", style = Letra.pie, color = Lienzo.tintaSecundaria)
    }
}

/// openInvOperacion / guardarInvOperacion.
@Composable
private fun OperacionHoja(id: String, p: Posicion?, doc: DocumentoBitacora, s: ServicioFinanzas, cerrar: () -> Unit) {
    var activo by remember { mutableStateOf(p?.let { ActivoCotizado(it.fuente, it.idPrecio, it.nombre, it.simbolo) }) }
    var buscar by remember { mutableStateOf("") }
    var resultados by remember { mutableStateOf<List<ActivoCotizado>?>(null) }
    var estado by remember { mutableStateOf("") }
    var tipo by remember { mutableStateOf("compra") }
    var cantidad by remember { mutableStateOf("") }
    var precio by remember { mutableStateOf("") }
    var comision by remember { mutableStateOf("") }
    var fecha by remember { mutableStateOf(Fechas.dia()) }
    var eligeFecha by remember { mutableStateOf(false) }
    LaunchedEffect(buscar, activo) {
        val q = buscar.trim()
        resultados = null
        estado = ""
        if (activo != null || q.length < 2) return@LaunchedEffect
        delay(350)
        estado = "buscando."
        val r = s.precios.buscar(q)
        resultados = r
        estado = if (r == null) "no se ha podido buscar." else if (r.isEmpty()) "no aparece nada." else ""
    }
    HojaGuardar("compra o venta.", buscar.isNotEmpty() || cantidad.isNotEmpty() || precio.isNotEmpty() || comision.isNotEmpty(), activo != null && cantidad.isNotBlank() && precio.isNotBlank(), null, {
        val a = activo!!
        val act = json(*listOfNotNull("fuente" to a.fuente, "id" to a.id, "simbolo" to a.simbolo.orEmpty(), "nombre" to a.nombre, "tipo" to (a.tipo ?: if (a.fuente == "coingecko") "cripto" else "accion"), p?.let { "posId" to it.id }).toTypedArray())
        (s.cambiar(llamada("inversionOperacion", id, act, json("tipo" to tipo, "cantidad" to cantidad, "precio" to precio, "comision" to comision, "fecha" to "$fecha"))) != null).also { if (it) s.pedirPrecios() }
    }, cerrar) {
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            val a = activo
            if (a != null) Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(a.nombre, style = Letra.cuerpoFuerte, color = Lienzo.tinta)
                    if (a.detalle.isNotEmpty()) Text(a.detalle, style = Letra.pie, color = Lienzo.tintaSecundaria)
                }
                if (p == null) Enlace("cambiar.") { activo = null }
            } else {
                CampoTexto(buscar, { buscar = it.take(60) }, "bitcoin, VWCE, un isin.", teclado = KeyboardOptions(capitalization = KeyboardCapitalization.None, autoCorrectEnabled = false))
                if (estado.isNotEmpty()) Text(estado, style = Letra.pie, color = Lienzo.tintaSecundaria)
                resultados.orEmpty().take(8).forEach { x ->
                    Separador()
                    Column(Modifier.fillMaxWidth().defaultMinSize(minHeight = Medida.toque).pulsable(0.98f) { activo = x }.padding(vertical = Medida.xs)) {
                        Text(x.nombre, style = Letra.cuerpoFuerte, color = Lienzo.tinta)
                        if (x.detalle.isNotEmpty()) Text(x.detalle, style = Letra.pie, color = Lienzo.tintaSecundaria)
                    }
                }
            }
        }
        Segmento(listOf("compra" to "compra.", "venta" to "venta."), tipo) { tipo = it }
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            Campo("cantidad.", cantidad, "0,006827") { cantidad = it }
            Separador()
            Campo("precio por unidad.", precio, p?.precio?.let { NumeroEscrito.editable(it) } ?: "43.787,72") { precio = it }
            Separador()
            Campo("comisión.", comision, "0,00") { comision = it }
            Separador()
            FilaValor("fecha.", if (fecha == Fechas.dia()) "hoy" else Fechas.corta(fecha)) { eligeFecha = true }
        }
        Text("precio y comisión en euros. la comisión cuenta en el coste medio.", style = Letra.pie, color = Lienzo.tintaSecundaria)
        if (eligeFecha) ElegirFecha(fecha, { eligeFecha = false }) { eligeFecha = false; fecha = it }
    }
}

@Composable
private fun PlanHoja(id: String, p: Posicion, s: ServicioFinanzas, cerrar: () -> Unit) {
    val antes = remember { listOf(p.plan.motivo, NumeroEscrito.editable(p.plan.objetivo), NumeroEscrito.editable(p.plan.aportacion), p.plan.cada, p.plan.salida) }
    var v by remember { mutableStateOf(antes) }
    fun poner(i: Int, t: String) { v = v.mapIndexed { n, x -> if (n == i) t else x } }
    HojaGuardar("el plan.", v != antes, true, null, {
        s.cambiar(llamada("inversionPlan", id, p.id, json("motivo" to v[0], "objetivo" to v[1], "aportacion" to v[2], "cada" to v[3], "salida" to v[4]))) != null
    }, cerrar) {
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            CampoTexto(v[0], { poner(0, it.take(400)) }, "por qué la tienes.", lineas = 4)
            Separador()
            CampoTexto(v[4], { poner(4, it.take(160)) }, "cuándo la venderías.", lineas = 3)
            Separador()
            Campo("precio objetivo.", v[1], "opcional") { poner(1, it) }
            Separador()
            Campo("aportación periódica.", v[2], "sin poner") { poner(2, it) }
            Chips(listOf("" to "sin aportación.", "semana" to "cada semana.", "mes" to "cada mes.", "trimestre" to "cada trimestre."), v[3]) { poner(3, it) }
        }
    }
}

/// NuevaInversionView. `creada` recibe su id.
@Composable
fun NuevaInversionHoja(s: ServicioFinanzas, creada: (String) -> Unit, cerrar: () -> Unit) {
    var nombre by remember { mutableStateOf("") }
    var notas by remember { mutableStateOf("") }
    HojaGuardar("nueva inversión.", nombre.isNotEmpty() || notas.isNotEmpty(), nombre.isNotBlank(), null, {
        val r = s.cambiar(llamada("inversionCrear", nombre.trim(), notas.trim()))
        r.comoId?.let(creada)
        r != null
    }, cerrar, "crear la cuenta.") {
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            CampoTexto(nombre, { nombre = it.take(60) }, "Trade Republic, MyInvestor.")
            Separador()
            CampoTexto(notas, { notas = it.take(300) }, "notas, si quieres.", lineas = 3)
        }
        Text("sus traspasos «a tu inversión» se reconocen por su nombre en el concepto. si es la segunda cuenta, la primera conserva los suyos.", style = Letra.pie, color = Lienzo.tintaSecundaria)
    }
}

/// ObjetivoPatrimonioView.
@Composable
fun ObjetivoHoja(doc: DocumentoBitacora, s: ServicioFinanzas, cerrar: () -> Unit) {
    val inicio = remember { doc }
    val leido = leerFinanzas(s.motor, inicio, llamada("objetivoDatos"), DatosObjetivoFin.serializer(), conUltima = false).valor
    val antes = remember(leido == null) { listOf(leido?.cuentas, leido?.emergencia, leido?.inversion).map { if (it == 0.0) "" else NumeroEscrito.editable(it) } }
    var v by remember(leido == null) { mutableStateOf(antes) }
    fun poner(i: Int, t: String) { v = v.mapIndexed { n, x -> if (n == i) t else x } }
    HojaGuardar("objetivo.", v != antes, leido != null && v.all { it.isBlank() || NumeroEscrito.leer(it) != null }, null, {
        s.cambiar(llamada("guardarObjetivo", json("cuentas" to crudo(v[0]), "emergencia" to crudo(v[1]), "inversion" to crudo(v[2])))) != null
    }, cerrar) {
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            Campo("tus cuentas.", v[0], "0") { poner(0, it) }
            Separador()
            Campo("fondo de emergencia.", v[1], "0") { poner(1, it) }
            Separador()
            Campo("inversión.", v[2], "0") { poner(2, it) }
        }
        Text("el objetivo es la suma de los tres: «camino al objetivo.» calcula cuándo llegas al ritmo de los últimos meses.", style = Letra.pie, color = Lienzo.tintaSecundaria)
    }
}
