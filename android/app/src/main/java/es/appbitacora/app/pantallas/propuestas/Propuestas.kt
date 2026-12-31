package es.appbitacora.app.pantallas.propuestas

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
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
import androidx.compose.ui.text.style.TextDecoration
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import es.appbitacora.app.pantallas.guardados.margenes
import es.appbitacora.app.datos.Bandeja
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.CabeceraPagina
import es.appbitacora.app.diseno.Enlace
import es.appbitacora.app.diseno.EstadoVacio
import es.appbitacora.app.diseno.EtiquetaSeccion
import es.appbitacora.app.diseno.IconoCuadrado
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.TonoCapsula
import es.appbitacora.app.diseno.TonoIcono
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.nucleo.EstadoBandeja
import es.appbitacora.app.nucleo.MotorSync
import es.appbitacora.app.pantallas.guardados.conPunto
import es.appbitacora.app.pantallas.recordarAhora
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

private fun icono(tipo: String) = when (tipo) {
    "movimiento", "editar_movimiento", "importar", "inversion", "posicion" -> "finanzas"
    "tarea", "editar_tarea", "tarea_recurrente" -> "plan"
    "evento", "editar_evento" -> "calendario"
    "nota" -> "notas"
    else -> "propuestas"
}

// BandejaView.swift: lo que espera el visto bueno, una tarjeta por propuesta, y lo último que se ha aplicado, con deshacer.
@Composable
fun PropuestasPantalla(doc: DocumentoBitacora, bandeja: EstadoBandeja, motor: MotorSync, abrirWeb: () -> Unit, volver: () -> Unit) {
    val p by bandeja.pendientes.collectAsStateWithLifecycle(context = Dispatchers.Main)
    val lineas = remember(doc) { Bandeja.registro(doc) }
    val hoy = "${recordarAhora().toLocalDate()}"
    val alcance = rememberCoroutineScope()
    var todo by rememberSaveable { mutableStateOf(false) }
    var trabajando by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { bandeja.revisar(motor, forzar = true) }
    fun hacer(f: suspend () -> Unit) {
        if (trabajando) return
        trabajando = true
        alcance.launch { try { f() } finally { trabajando = false } }
    }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = margenes, verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
        item(key = "cabecera") { CabeceraPagina("propuestas.", if (p.filas.isEmpty()) "nada esperando." else if (p.filas.size == 1) "una espera tu visto bueno." else "${p.filas.size} esperan tu visto bueno.", volver) }
        item(key = "r-esperan") { EtiquetaSeccion("esperan tu validación.") }
        if (p.filas.isEmpty()) item(key = "vacio") { Column(Modifier.tarjeta()) { EstadoVacio("lo que proponga tu ia con dinero, inversiones o para quitar algo aparecerá aquí.", "propuestas") } }
        if (p.filas.count { Bandeja.sabeAplicar(it.op) } > 1) item(key = "todas") {
            Row(horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
                BotonCapsula("validar todo.") { hacer { bandeja.validar(p.filas, motor) } }
                BotonCapsula("descartar todo.", TonoCapsula.CLARO) { hacer { bandeja.descartar(p.filas) } }
            }
        }
        items(p.filas, key = { it.id }) { f ->
            val d = Bandeja.describir(f.op)
            Column(Modifier.animateItem().tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.m)) {
                Row(horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
                    IconoCuadrado(icono(f.tipo), if (f.tipo == "borrar") TonoIcono.OSCURO else TonoIcono.CLARO)
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Medida.xxs)) {
                        Text(conPunto(d.tipo.lowercase()), style = Letra.pieFuerte, color = Lienzo.tintaSecundaria)
                        Text(d.texto, style = Letra.tituloTarjeta, color = Lienzo.tinta)
                        if (d.meta.isNotEmpty()) Text(d.meta, style = Letra.pie, color = Lienzo.tintaSecundaria)
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
                    if (Bandeja.sabeAplicar(f.op)) BotonCapsula("validar.") { hacer { bandeja.validar(listOf(f), motor) } } else BotonCapsula("validar en la web.") { abrirWeb() }
                    BotonCapsula("descartar.", TonoCapsula.CLARO) { hacer { bandeja.descartar(listOf(f)) } }
                }
            }
        }
        if (p.enLaWeb > 0) item(key = "web") {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text(if (p.enLaWeb == 1) "un cambio se aplicará al abrir la web." else "${p.enLaWeb} cambios se aplicarán al abrir la web.", style = Letra.pie, color = Lienzo.tintaSecundaria, modifier = Modifier.weight(1f))
                Enlace("abrirla.") { abrirWeb() }
            }
        }
        item(key = "r-ultimo") { EtiquetaSeccion("lo último.") }
        if (lineas.isEmpty()) item(key = "sin") { Column(Modifier.tarjeta()) { EstadoVacio("aún no hay nada.", "propuestas") } }
        items(if (todo) lineas else lineas.take(8), key = { "l-" + it.ref }) { l ->
            Row(Modifier.tarjeta(relleno = Medida.s, radio = Medida.radioFila), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
                Column(Modifier.weight(1f)) {
                    Text(Bandeja.conFechas(l.resumen, hoy), style = Letra.cuerpo, color = if (l.deshecho) Lienzo.tintaSecundaria else Lienzo.tinta, textDecoration = if (l.deshecho) TextDecoration.LineThrough else null)
                    val como = when (l.origen) { "auto" -> "aplicado solo"; "fallido" -> "sin aplicar"; else -> l.origen }
                    val estado = listOf(como, if (l.deshecho) "deshecho" else "", if (l.seDeshaceEnLaWeb) "se deshace en la web" else "").filter { it.isNotEmpty() }.joinToString(", ")
                    if (estado.isNotEmpty()) Text("$estado.", style = Letra.pie, color = Lienzo.tintaSecundaria)
                }
                if (l.sePuedeDeshacer) Enlace("deshacer.") { hacer { bandeja.deshacer(l.ref, motor) } }
            }
        }
        if (lineas.size > 8) item(key = "mas") { Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) { Enlace(if (todo) "ver solo lo último." else "ver todo el historial (${lineas.size}).") { todo = !todo } } }
    }
}
