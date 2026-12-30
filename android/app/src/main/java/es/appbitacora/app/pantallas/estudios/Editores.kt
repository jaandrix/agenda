package es.appbitacora.app.pantallas.estudios

import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.LecturaHorario
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionApunte
import es.appbitacora.app.datos.OperacionEstudio
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.CampoTexto
import es.appbitacora.app.diseno.Chips
import es.appbitacora.app.diseno.Confirmar
import es.appbitacora.app.diseno.ElegirFecha
import es.appbitacora.app.diseno.ElegirHora
import es.appbitacora.app.diseno.Enlace
import es.appbitacora.app.diseno.EtiquetaSeccion
import es.appbitacora.app.diseno.FilaValor
import es.appbitacora.app.diseno.Hoja
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.Separador
import es.appbitacora.app.diseno.tarjeta
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.time.LocalDate

/// Lo común de los dos editores: título, campos, guardar abajo, y preguntar antes de borrar o de perder cambios.
@Composable
private fun HojaEditor(titulo: String, cambiado: Boolean, vale: Boolean, borrar: Pair<String, Operacion>?, op: () -> Operacion, guardar: suspend (List<Operacion>) -> Boolean,
                       cerrarHoja: () -> Unit, campos: @Composable ColumnScope.() -> Unit) {
    var pide by remember { mutableStateOf<String?>(null) }
    var guardando by remember { mutableStateOf(false) }
    val alcance = rememberCoroutineScope()
    Hoja(cerrarHoja, intentarCerrar = { if (cambiado) { pide = "descartar"; false } else true }) { cerrar ->
        fun enviar(o: Operacion) {
            if (guardando) return
            guardando = true
            alcance.launch { if (guardar(listOf(o))) cerrar() else guardando = false }
        }
        Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(horizontal = Medida.margen), verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
            Text(titulo, style = Letra.titulo, color = Lienzo.tinta, modifier = Modifier.semantics { heading() })
            campos()
            if (borrar != null) Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) { Enlace("borrar.", Lienzo.negativo) { pide = "borrar" } }
        }
        Box(Modifier.padding(horizontal = Medida.margen, vertical = Medida.s)) {
            BotonCapsula(if (guardando) "guardando…" else "guardar.", ancho = true, activo = vale && !guardando) { if (cambiado) enviar(op()) else cerrar() }
        }
        when (pide) {
            "borrar" -> Confirmar(borrar!!.first, si = "borrar.", alCancelar = { pide = null }) { pide = null; enviar(borrar.second) }
            "descartar" -> Confirmar("¿descartar los cambios?", si = "descartar.", no = "seguir.", alCancelar = { pide = null }) { pide = null; cerrar() }
        }
    }
}

private data class CamposEntrega(val titulo: String, val fecha: LocalDate?, val hora: String?, val nota: String, val peso: String)

@Composable
fun EditorEntrega(a: EntregaAbierta, guardar: suspend (List<Operacion>) -> Boolean, cerrarHoja: () -> Unit) {
    val i = a.item
    val inicial = remember {
        if (i == null) CamposEntrega("", Fechas.dia(), null, "", "")
        else CamposEntrega(i.titulo, Fechas.desdeIso(i.fecha), i.hora.ifEmpty { null }, i.nota.replace('.', ','), i.peso.replace('.', ','))
    }
    var c by remember { mutableStateOf(inicial) }
    var pide by remember { mutableStateOf<String?>(null) }
    val foco = remember { FocusRequester() }
    val examen = a.lista == "exams"
    val hora = if (c.fecha == null) null else c.hora
    HojaEditor(
        if (i != null) (if (examen) "examen." else "trabajo.") else if (examen) "nuevo examen." else "nuevo trabajo.",
        c != inicial, c.titulo.isNotBlank(),
        i?.let { "¿borrar este ${if (examen) "examen" else "trabajo"}?" to OperacionEstudio.Borrar(a.asignaturaId, a.lista, a.id) },
        {
            val t = c.titulo.trim().take(300)
            if (i == null) OperacionApunte.CrearEntrega(a.asignaturaId, a.lista, a.id, t, c.fecha?.toString() ?: "", hora)
            else OperacionEstudio.Editar(a.asignaturaId, a.lista, a.id, t, c.fecha?.toString() ?: "", hora ?: "", c.nota, c.peso)
        },
        guardar, cerrarHoja,
    ) {
        Column(Modifier.tarjeta(relleno = Medida.s).animateContentSize()) {
            CampoTexto(c.titulo, { c = c.copy(titulo = it) }, if (examen) "de qué es el examen." else "qué hay que entregar.", Modifier.focusRequester(foco), Letra.tituloTarjeta, lineas = 3)
            Separador()
            FilaValor("fecha.", c.fecha?.let { Fechas.relativa(it, Fechas.dia()) } ?: "sin fecha", c.fecha?.let { { c = c.copy(fecha = null) } }) { pide = "fecha" }
            if (c.fecha != null) {
                Separador()
                FilaValor("hora.", c.hora ?: "sin hora", c.hora?.let { { c = c.copy(hora = null) } }) { pide = "hora" }
            }
        }
        if (i != null) Column(Modifier.tarjeta(relleno = Medida.s)) {
            val cifras = KeyboardOptions(keyboardType = KeyboardType.Decimal)
            CampoTexto(c.nota, { c = c.copy(nota = it) }, "nota.", teclado = cifras)
            Separador()
            CampoTexto(c.peso, { c = c.copy(peso = it) }, "peso en la media (%).", teclado = cifras)
        }
        when (pide) {
            "fecha" -> ElegirFecha(c.fecha ?: Fechas.dia(), { pide = null }) { c = c.copy(fecha = it); pide = null }
            "hora" -> ElegirHora(c.hora, { pide = null }) { c = c.copy(hora = it); pide = null }
        }
    }
    if (i == null) LaunchedEffect(Unit) { delay(250); runCatching { foco.requestFocus() } }
}

private data class CamposClase(val asignatura: String, val dia: String, val hora: String, val fin: String?)

@Composable
fun EditorClase(a: ClaseAbierta, asignaturas: List<String>, guardar: suspend (List<Operacion>) -> Boolean, cerrarHoja: () -> Unit) {
    val k = a.clase
    val inicial = remember { CamposClase(k?.asignatura ?: "", a.dia, a.hora.ifEmpty { if (k == null) "09:00" else "" }, k?.fin?.ifEmpty { null }) }
    var c by remember { mutableStateOf(inicial) }
    var pide by remember { mutableStateOf<String?>(null) }
    val sitio = k?.let { OperacionEstudio.SitioClase(it.dia, it.hora, it.asignatura) }
    val fin = c.fin
    val valeFin = fin == null || (c.hora.isNotEmpty() && fin > c.hora)
    HojaEditor(
        if (k == null) "clase nueva." else "la clase.", c != inicial, c.asignatura.isNotBlank() && valeFin,
        sitio?.let { "¿borrar esta clase?" to OperacionEstudio.QuitarClase(it) },
        { OperacionEstudio.GuardarClase(sitio, c.dia, c.hora, c.fin ?: "", c.asignatura.trim()) }, guardar, cerrarHoja,
    ) {
        Column(Modifier.tarjeta(relleno = Medida.s), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
            CampoTexto(c.asignatura, { c = c.copy(asignatura = it) }, "asignatura o clase.", estilo = Letra.tituloTarjeta)
            val t = c.asignatura.trim().lowercase()
            val propone = asignaturas.filter { t.isEmpty() || (t in it.lowercase() && it.lowercase() != t) }.take(8)
            if (propone.isNotEmpty()) Chips(propone.map { it to it }, c.asignatura) { c = c.copy(asignatura = it) }
        }
        Column(Modifier.tarjeta(relleno = Medida.s).animateContentSize(), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
            EtiquetaSeccion("cuándo.")
            Chips(LecturaHorario.dias.map { (d, n) -> d to "$n." }, c.dia) { c = c.copy(dia = it) }
            FilaValor("empieza.", c.hora.ifEmpty { "sin hora" }) { pide = "hora" }
            Separador()
            FilaValor("termina.", fin ?: "sin hora", fin?.let { { c = c.copy(fin = null) } }) { pide = "fin" }
            if (!valeFin) Text("tiene que terminar después de empezar.", style = Letra.pie, color = Lienzo.negativo)
        }
        when (pide) {
            "hora" -> ElegirHora(c.hora.ifEmpty { null }, { pide = null }) { c = c.copy(hora = it); pide = null }
            "fin" -> ElegirHora(fin ?: LecturaHorario.minutos(c.hora)?.let { LecturaHorario.hhmm(it + 55) }, { pide = null }) { c = c.copy(fin = it); pide = null }
        }
    }
}
