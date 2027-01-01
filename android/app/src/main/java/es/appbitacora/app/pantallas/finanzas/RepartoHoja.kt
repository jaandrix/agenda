package es.appbitacora.app.pantallas.finanzas

import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import es.appbitacora.app.datos.BorradorPlan
import es.appbitacora.app.datos.CasillaPlan
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Ids
import es.appbitacora.app.datos.VistaReparto
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.texto
import es.appbitacora.app.diseno.BotonRedondo
import es.appbitacora.app.diseno.CampoTexto
import es.appbitacora.app.diseno.Enlace
import es.appbitacora.app.diseno.EstadoVacio
import es.appbitacora.app.diseno.EtiquetaSeccion
import es.appbitacora.app.diseno.Icono
import es.appbitacora.app.diseno.IconoCategoria
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.TonoRedondo
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.nucleo.ErrorFinanzas
import es.appbitacora.app.nucleo.MotorFinanzas.Companion.llamada
import es.appbitacora.app.nucleo.MotorParado
import es.appbitacora.app.pantallas.HojaGuardar
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonElement

// PresupuestoView.swift: el reparto del sueldo del mes. Un borrador que no cambia nada hasta guardar; las cifras de arriba y
// cómo va cada categoría las calcula el motor con lo que se va escribiendo.
@Composable
fun RepartoHoja(doc: DocumentoBitacora, s: ServicioFinanzas, cerrarHoja: () -> Unit) {
    var anterior by remember { mutableStateOf("") }
    var siguiente by remember { mutableStateOf("") }
    var original by remember { mutableStateOf<BorradorPlan?>(null) }
    var b by remember { mutableStateOf<BorradorPlan?>(null) }
    var v by remember { mutableStateOf<VistaReparto?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    val alcance = rememberCoroutineScope()

    suspend fun pedir(l: String, siFalla: String): JsonElement? = try {
        s.motor.leer(doc, l).also { error = null }
    } catch (e: ErrorFinanzas) {
        error = e.message?.replaceFirstChar { it.lowercase() }?.trimEnd('.')?.plus(".") ?: siFalla
        null
    } catch (e: MotorParado) {
        error = siFalla
        null
    }
    fun vista(j: JsonElement?) = j?.let { runCatching { JsonFinanzas.decodeFromJsonElement(VistaReparto.serializer(), it) }.getOrNull() }
    suspend fun abrir(mes: String) {
        val j = pedir(llamada("presupuestoDatos", mes), "no se pudo abrir la planificación.") ?: return
        val plan = BorradorPlan.de(j["borrador"])
        v = vista(j["vista"]) ?: return
        anterior = j["mesAnterior"].texto ?: ""
        siguiente = j["mesSiguiente"].texto ?: ""
        original = plan
        b = plan
    }
    fun cambiarMes(mes: String) {
        if (b != original) error = "guarda o descarta los cambios de este mes antes de cambiar."
        else alcance.launch { abrir(mes) }
    }
    LaunchedEffect(Unit) { abrir("") }
    LaunchedEffect(b) {
        val plan = b ?: return@LaunchedEffect
        if (plan == original) return@LaunchedEffect
        delay(200)
        val mes = v?.mes ?: return@LaunchedEffect
        vista(pedir(llamada("presupuestoModelo", mes, plan.json()), "no se pudo calcular el reparto."))?.let { v = it }
    }

    val plan = b
    val r = v
    val cerrado = r == null || r.cerrado
    HojaGuardar("reparto del mes.", b != original, cerrado || plan?.vale == true, null,
        { s.cambiar(llamada("guardarPresupuesto", r!!.mes, plan!!.json())) != null }, cerrarHoja, if (cerrado) "cerrar." else "guardar planificación.") {
        if (plan == null || r == null) { Box(Modifier.tarjeta()) { EstadoVacio(error ?: "un momento…", "finanzas") }; return@HojaGuardar }
        Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                BotonRedondo("mes anterior", TonoRedondo.SUTIL, 36.dp, { cambiarMes(anterior) }) { Icono("izquierda", it, tamano = 14.dp) }
                Text(r.titulo.lowercase() + ".", style = Letra.cuerpoFuerte, color = Lienzo.tinta, textAlign = TextAlign.Center, modifier = Modifier.weight(1f))
                BotonRedondo("mes siguiente", TonoRedondo.SUTIL, 36.dp, { cambiarMes(siguiente) }) { Icono("derecha", it, tamano = 14.dp) }
            }
            error?.let { Text(it, style = Letra.pie, color = Lienzo.negativo) }
            if (r.cerrado) Text("este mes ya está cerrado en el historial. se reabre desde el ordenador.", style = Letra.pie, color = Lienzo.tintaSecundaria)
            val cifras = Cifras(false)
            FilaDato("ingresos.", cifras(r.ingresos))
            FilaDato("presupuestos.", cifras(r.presupuestos))
            FilaDato("compromisos.", cifras(r.compromisos))
            FilaDato("sin asignar.", cifras(r.sinAsignar), if (r.sinAsignar < 0) Lienzo.negativo else Lienzo.tinta)
            if (r.ingresos > 0) BarraFina(r.presupuestos / r.ingresos, Lienzo.naranja, falta = r.compromisos / r.ingresos)
        }
        if (r.cerrado) return@HojaGuardar
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            EtiquetaSeccion("ingresos.")
            CampoCifra("sueldo.", plan.sueldo) { b = plan.copy(sueldo = it) }
            CampoCifra("aportaciones.", plan.aportaciones) { b = plan.copy(aportaciones = it) }
            if (r.aportacionesReales > (BorradorPlan.importe(plan.aportaciones)?.toDouble() ?: 0.0))
                Text("este mes ya han entrado ${Cifras(false)(r.aportacionesReales)} en aportaciones: cuenta eso.", style = Letra.pie, color = Lienzo.tintaSecundaria)
        }
        EtiquetaSeccion("presupuestos.", "+ casilla." to { b = plan.copy(casillas = plan.casillas + CasillaPlan(Ids.nuevo("ba"))) })
        plan.casillas.filter { it.auto == null }.forEach { c -> key(c.id) { Casilla(c, r, { b = plan.con(it) }) { b = plan.sin(c.id) } } }
        val fijas = plan.casillas.filter { it.auto != null }
        if (fijas.isNotEmpty()) EtiquetaSeccion("compromisos.")
        fijas.forEach { c ->
            key(c.id) {
                val info = r.comprometido[c.id]
                val nombre = info?.nombre ?: c.nombre
                Column(Modifier.tarjeta(relleno = Medida.s)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(nombre.trimEnd('.') + ".", style = Letra.cuerpoFuerte, color = Lienzo.tinta, modifier = Modifier.weight(1f))
                        BotonRedondo("quitar $nombre de este mes", TonoRedondo.SUTIL, 32.dp, { b = plan.sin(c.id) }) { Icono("cerrar", it, tamano = 12.dp) }
                    }
                    if (info != null) Text("${info.n} activos, ${Cifras(false)(info.alMes)} al mes, ${Cifras(false)(info.cargado)} cargados.", style = Letra.pie, color = Lienzo.tintaSecundaria)
                    CampoCifra("límite.", c.importe, nombre) { b = plan.con(c.copy(importe = it, limiteManual = true)) }
                }
            }
        }
        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
            Enlace("copiar el mes anterior.") {
                alcance.launch { pedir(llamada("presupuestoHeredar", r.mes), "no se pudo copiar el mes anterior.")?.let { b = BorradorPlan.de(it) } }
            }
        }
    }
}

@Composable
private fun CampoCifra(rotulo: String, valor: String, de: String = "", poner: (String) -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(rotulo, style = Letra.cuerpo, color = Lienzo.tinta, modifier = Modifier.weight(1f))
        CampoTexto(valor, { t -> if (t.length <= 12 && t.all { it.isDigit() || it in ".," }) poner(t) }, "0,00",
            Modifier.width(120.dp).semantics { contentDescription = if (de.isBlank()) rotulo else "${rotulo.trimEnd('.')} de $de" }, Letra.numero.copy(textAlign = TextAlign.End), teclado = KeyboardOptions(keyboardType = KeyboardType.Decimal))
        Text(" €", style = Letra.numero, color = Lienzo.tintaTerciaria)
    }
}

@Composable
private fun Casilla(c: CasillaPlan, r: VistaReparto, poner: (CasillaPlan) -> Unit, quitar: () -> Unit) {
    var eligiendo by remember { mutableStateOf(false) }
    val opcion = r.opciones.firstOrNull { it.id == c.categoria }
    Column(Modifier.tarjeta(relleno = Medida.s).animateContentSize()) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.weight(1f)) { CampoTexto(c.nombre, { poner(c.copy(nombre = it.take(80))) }, "alquiler, ahorro, ocio…", estilo = Letra.cuerpoFuerte) }
            BotonRedondo("quitar ${c.nombre.ifBlank { "casilla" }}", TonoRedondo.SUTIL, 32.dp, quitar) { Icono("cerrar", it, tamano = 12.dp) }
        }
        CampoCifra("importe.", c.importe, c.nombre) { poner(c.copy(importe = it)) }
        Row(Modifier.fillMaxWidth().defaultMinSize(minHeight = Medida.toque).pulsable(0.98f) { eligiendo = !eligiendo }, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
            if (opcion != null) IconoCategoria(opcion.icono, opcion.color, 28.dp)
            Text(opcion?.nombre?.lowercase() ?: "otros destinos.", style = Letra.cuerpo, color = if (opcion != null) Lienzo.tinta else Lienzo.tintaSecundaria, modifier = Modifier.weight(1f))
            Icono(if (eligiendo) "abajo" else "derecha", Lienzo.tintaTerciaria, tamano = 12.dp)
        }
        if (eligiendo) Categorias(r.opciones, c.categoria, "otros destinos.") { poner(c.copy(categoria = it)); eligiendo = false }
        // comoVa de renderFinanceBudgetEditor.
        val x = r.categorias[c.categoria]
        Text(
            if (x == null) "sin categoría: cuenta como repartido."
            else "${x.nombre}: ${Cifras(false)(x.gastado)} gastados" + (if (x.devuelto > 0) ", ${Cifras(false)(x.devuelto)} devueltos" else "") +
                ", ${x.estado.replace("&nbsp;", "\u00a0")}; el mes pasado gastaste ${Cifras(false)(x.mesPasado)}.",
            style = Letra.pie, color = Lienzo.tintaSecundaria,
        )
    }
}
