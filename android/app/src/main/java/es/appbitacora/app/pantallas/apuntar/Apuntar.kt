package es.appbitacora.app.pantallas.apuntar

import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import es.appbitacora.app.datos.ApunteInterpretado
import es.appbitacora.app.datos.ApunteReciente
import es.appbitacora.app.datos.ContextoApuntar
import es.appbitacora.app.datos.CrearApunte
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.NoSePuedeApuntar
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionApunte
import es.appbitacora.app.datos.TipoApunte
import es.appbitacora.app.diseno.CampoTexto
import es.appbitacora.app.diseno.Enlace
import es.appbitacora.app.diseno.EstadoVacio
import es.appbitacora.app.diseno.Hoja
import es.appbitacora.app.diseno.Icono
import es.appbitacora.app.diseno.IconoCuadrado
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.Separador
import es.appbitacora.app.diseno.TonoIcono
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.nucleo.InterpreteApuntar
import es.appbitacora.app.pantallas.OpcionMenu
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.time.LocalDate

class ApuntarAbierto(val texto: String = "", val dia: LocalDate? = null)

private val pistas = listOf("un evento." to "cena con marta el viernes a las 21", "un gasto." to "gasté 12 en gasolina",
    "dos cosas." to "dentista mañana a las 5 y comprar pan", "una nota." to "nota: idea para el viaje")

// ApuntarView.swift: una línea que entiende varias cosas, lo que va a salir de cada una y «apuntar.». Lo escrito queda como
// borrador hasta que se apunta o se descarta.
@Composable
fun ApuntarHoja(a: ApuntarAbierto, doc: DocumentoBitacora, uid: String, interprete: InterpreteApuntar, borrador: String, guardarBorrador: (String) -> Unit,
                guardar: suspend (List<Operacion>) -> Boolean, avisar: (String) -> Unit, recientes: () -> Unit, cerrarHoja: () -> Unit) {
    val hoy = remember { Fechas.dia() }
    val base = a.dia?.takeIf { it != hoy }?.toString()
    var texto by remember { mutableStateOf(a.texto.ifEmpty { borrador }) }
    var deBorrador by remember { mutableStateOf(a.texto.isEmpty() && borrador.isNotEmpty()) }
    val cosas = remember { mutableStateListOf<ApunteInterpretado>() }
    val elegidos = remember { mutableStateMapOf<Int, String>() }
    val ctx = remember(doc) { ContextoApuntar.desde(doc, uid) }
    var guardando by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val alcance = rememberCoroutineScope()
    val foco = remember { FocusRequester() }
    val vacio = texto.isBlank()

    suspend fun interpretar(t: String): List<ApunteInterpretado> = try {
        interprete.interpretar(t, base, ctx)
    } catch (e: CancellationException) {
        if (e is kotlinx.coroutines.TimeoutCancellationException) listOf(ApunteInterpretado.soloTarea(t, a.dia ?: hoy)) else throw e
    } catch (e: Exception) {
        listOf(ApunteInterpretado.soloTarea(t, a.dia ?: hoy))
    }

    LaunchedEffect(texto, ctx) {
        // Espera breve: al escribir rápido no se interpreta ni se guarda el borrador en cada letra.
        delay(150)
        guardarBorrador(texto)
        if (vacio) { cosas.clear(); elegidos.clear(); return@LaunchedEffect }
        val r = interpretar(texto)
        if (r.map { it.texto } != cosas.map { it.texto }) elegidos.clear()
        if (r != cosas.toList()) { cosas.clear(); cosas.addAll(r) }
    }

    Hoja({ guardarBorrador(texto); cerrarHoja() }, color = Lienzo.modal, tirador = Lienzo.sobreModalTenue) { cerrar ->
        fun apuntar() {
            if (guardando || vacio) return
            guardando = true
            error = null
            alcance.launch {
                // Siempre sobre lo que hay escrito ahora, no sobre la última vista previa.
                val actuales = interpretar(texto)
                val mismos = actuales.map { it.texto } == cosas.map { it.texto }
                val ops = mutableListOf<Operacion>()
                val avisos = mutableListOf<String>()
                val fallos = mutableListOf<Pair<String, String>>()
                val ahora = System.currentTimeMillis()
                actuales.forEachIndexed { k, it ->
                    val tipo = (if (mismos) elegidos[k] else null) ?: it.tipo
                    try {
                        val r = CrearApunte.crear(it, tipo, doc, ahora + k)
                        ops += r.ops
                        avisos += r.aviso
                    } catch (e: NoSePuedeApuntar) {
                        fallos += it.texto to e.motivo
                    }
                }
                when {
                    ops.isEmpty() -> error = fallos.firstOrNull()?.let { "«${it.first}»: ${it.second}." } ?: "no he podido apuntarlo."
                    !guardar(ops) -> error = "no se pudo guardar en este móvil. lo escrito sigue aquí."
                    fallos.isEmpty() -> {
                        texto = ""
                        guardarBorrador("")
                        avisar(if (avisos.size == 1) avisos[0] else "${avisos.size} cosas apuntadas.")
                        cerrar()
                    }
                    else -> {
                        texto = fallos.joinToString("\n") { it.first }
                        error = "apuntado: ${avisos.size}. sin apuntar: " + fallos.joinToString("; ") { "«${it.first}», ${it.second}" } + "."
                    }
                }
                guardando = false
            }
        }

        Column(Modifier.fillMaxWidth().padding(horizontal = Medida.m).padding(bottom = Medida.m).animateContentSize(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(if (base == null) "apuntar." else "apuntar para el ${Fechas.corta(a.dia!!)}.", style = Letra.seccion, color = Lienzo.sobreModal,
                    modifier = Modifier.weight(1f).semantics { heading() })
                val estado = when { guardando -> "apuntando"; cosas.size == 1 -> "1 cosa"; cosas.isNotEmpty() -> "${cosas.size} cosas"; else -> "" }
                Text(estado, style = Letra.pie, color = Lienzo.sobreModalSuave)
            }
            CampoTexto(texto, { texto = it; error = null }, "¿qué quieres apuntar?", Modifier.focusRequester(foco), Letra.cuerpo.copy(fontSize = Letra.numero.fontSize), lineas = 5,
                tinta = Lienzo.sobreModal, tintaPista = Lienzo.sobreModalTenue)
            if (deBorrador && !vacio) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("lo que dejaste a medias.", style = Letra.pie, color = Lienzo.sobreModalSuave)
                    Enlace("descartar.", Lienzo.sobreModal) { texto = ""; deBorrador = false }
                }
            }
            if (vacio) {
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
                    pistas.forEach { (que, ejemplo) ->
                        Column(Modifier.clip(RoundedCornerShape(Medida.radioControl)).background(Lienzo.modalElevado).pulsable(0.95f) { texto = ejemplo }
                            .padding(horizontal = 14.dp, vertical = 9.dp)) {
                            Text(que, style = Letra.etiqueta, color = Lienzo.sobreModalSuave)
                            Text(ejemplo, style = Letra.pie, color = Lienzo.sobreModal, maxLines = 1)
                        }
                    }
                }
            } else {
                Column(Modifier.fillMaxWidth().heightIn(min = 58.dp, max = 300.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    cosas.forEachIndexed { k, it -> FilaApunte(it, elegidos[k], ctx) { tipo -> elegidos[k] = tipo } }
                }
            }
            error?.let { Text(it, style = Letra.pie, color = Lienzo.rojoModal) }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Enlace("lo último.", Lienzo.sobreModalSuave) { guardarBorrador(texto); recientes() }
                Spacer(Modifier.weight(1f))
                Row(
                    Modifier.height(46.dp).clip(RoundedCornerShape(15.dp)).background(if (vacio) Lienzo.pulsableModal else Lienzo.botonModal)
                        .pulsable(0.94f) { apuntar() }.padding(horizontal = 20.dp),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.xs),
                ) {
                    val tinta = if (vacio) Lienzo.sobreModalTenue else Lienzo.sobreModal
                    Text(if (guardando) "apuntando…" else "apuntar.", style = Letra.boton, color = tinta)
                    Icono("arriba", tinta, tamano = 15.dp)
                }
            }
        }
        LaunchedEffect(Unit) { delay(120); runCatching { foco.requestFocus() } }
    }
}

@Composable
private fun FilaApunte(it: ApunteInterpretado, elegido: String?, ctx: ContextoApuntar, cambiar: (String) -> Unit) {
    val tipo = elegido ?: it.tipo
    val d = it.describir[tipo]
    val falta = it.r.error?.ifEmpty { null } ?: d?.falta.orEmpty()
    val nota = if (falta.isNotEmpty()) "$falta." else if (elegido == null && it.nada) "sin fecha ni hora: irá como tarea para hoy." else ""
    var abierto by remember { mutableStateOf(false) }
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(Medida.radioFila)).background(Lienzo.modalElevado).padding(horizontal = 10.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
        Box(Modifier.size(32.dp).clip(RoundedCornerShape(10.dp)).background(Lienzo.pulsableModal), contentAlignment = Alignment.Center) {
            Icono(TipoApunte.icono(tipo), Lienzo.sobreModal, tamano = 16.dp)
        }
        Column(Modifier.weight(1f)) {
            Text(d?.texto?.ifEmpty { null } ?: it.texto, style = Letra.cuerpoFuerte, color = Lienzo.sobreModal)
            Text(TipoApunte.nombre(tipo) + "." + if (nota.isEmpty()) "" else " $nota", style = if (falta.isEmpty()) Letra.pie else Letra.pieFuerte,
                color = if (falta.isEmpty()) Lienzo.sobreModalSuave else Lienzo.sobreModal)
        }
        Box {
            Box(Modifier.defaultMinSize(minHeight = Medida.toque).pulsable(0.93f) { abierto = true }.semantics { contentDescription = "cambiar el tipo, ${TipoApunte.nombre(tipo)}" },
                contentAlignment = Alignment.Center) {
                Text("cambiar", style = Letra.pieFuerte, color = Lienzo.sobreModal,
                    modifier = Modifier.clip(RoundedCornerShape(10.dp)).background(Lienzo.pulsableModal).padding(horizontal = 12.dp, vertical = 6.dp))
            }
            DropdownMenu(abierto, { abierto = false }, containerColor = Lienzo.tarjeta, shape = RoundedCornerShape(Medida.radioFila)) {
                TipoApunte.disponibles(ctx).forEach { (k, nombre) -> OpcionMenu("$nombre.", icono = if (k == tipo) "hecho" else null) { abierto = false; cambiar(k) } }
            }
        }
    }
}

// «lo que has apuntado.»: deshacer quita solo lo que creó ese apunte; cambiar, además, lo devuelve a la hoja.
@Composable
fun RecientesHoja(doc: DocumentoBitacora, hacer: (Operacion) -> Unit, cambiar: (String) -> Unit, cerrarHoja: () -> Unit) {
    val lista = remember(doc) { ApunteReciente.lista(doc) }
    Hoja(cerrarHoja) { cerrar ->
        Column(Modifier.verticalScroll(rememberScrollState()).padding(horizontal = Medida.margen).padding(bottom = Medida.xl), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
            Text("lo que has apuntado.", style = Letra.titulo, color = Lienzo.tinta, modifier = Modifier.semantics { heading() })
            Text("en cualquier dispositivo. «deshacer.» lo borra de donde se guardó; «cambiar.», además, te lo deja escrito.", style = Letra.cuerpo, color = Lienzo.tintaSecundaria)
            Column(Modifier.tarjeta(relleno = Medida.s)) {
                if (lista.isEmpty()) EstadoVacio("nada todavía.")
                lista.forEachIndexed { i, r ->
                    if (i > 0) Separador()
                    Column(Modifier.padding(vertical = Medida.xs)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
                            IconoCuadrado(TipoApunte.icono(r.tipo), TonoIcono.CLARO, 30.dp)
                            Column(Modifier.weight(1f)) {
                                Text(r.texto, style = Letra.cuerpoFuerte, color = if (r.deshecho) Lienzo.tintaTerciaria else Lienzo.tinta, maxLines = 3)
                                Text(listOf(TipoApunte.nombre(r.tipo), r.cuando, if (r.deshecho) "deshecho" else "").filter { it.isNotEmpty() }.joinToString(", "),
                                    style = Letra.pie, color = Lienzo.tintaSecundaria)
                            }
                        }
                        if (!r.deshecho) {
                            if (r.desdeLaWeb) Text("se deshace desde la web.", style = Letra.pie, color = Lienzo.tintaTerciaria, modifier = Modifier.padding(start = 42.dp, top = 4.dp))
                            else Row(Modifier.padding(start = 34.dp)) {
                                Enlace("deshacer.") { hacer(OperacionApunte.DeshacerApunte(r.id)) }
                                Enlace("cambiar.") { hacer(OperacionApunte.DeshacerApunte(r.id)); cerrar(); cambiar(r.texto) }
                            }
                        }
                    }
                }
            }
        }
    }
}
