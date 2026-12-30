package es.appbitacora.app.pantallas.plan

import es.appbitacora.app.datos.AvisosDeseados
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.texto
import es.appbitacora.app.pantallas.ajustes.SIN_PERMISO
import es.appbitacora.app.pantallas.ajustes.recordarPermisoAvisos
import java.time.LocalDateTime
import kotlinx.serialization.json.JsonObject
import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardActions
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
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.Ids
import es.appbitacora.app.datos.LecturaPlan
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionPlan
import es.appbitacora.app.datos.Planificador
import es.appbitacora.app.datos.TareaPlan
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.CampoTexto
import es.appbitacora.app.diseno.CasillaMarcar
import es.appbitacora.app.diseno.Chips
import es.appbitacora.app.diseno.Confirmar
import es.appbitacora.app.diseno.ElegirFecha
import es.appbitacora.app.diseno.ElegirHora
import es.appbitacora.app.diseno.Enlace
import es.appbitacora.app.diseno.EtiquetaSeccion
import es.appbitacora.app.diseno.FilaValor
import es.appbitacora.app.diseno.Hoja
import es.appbitacora.app.diseno.Icono
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.Separador
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.time.LocalDate

/// Una tarea que ya está (`tarea`) o una nueva para `dia` (null, sin día). El id va decidido desde que se abre: si
/// «guardar.» llega dos veces, la tarea sale una.
class TareaAbierta(val tarea: TareaPlan?, val dia: LocalDate?) {
    val id: String = tarea?.id ?: Ids.nuevo(if (dia == null) "backlog" else "planner")
}

private data class CamposTarea(val titulo: String, val notas: String, val dia: LocalDate?, val hora: String?, val prioridad: String, val limite: LocalDate?, val horaLimite: String?,
                               val recordar: String = "", val cuando: LocalDateTime? = null)

// EditorTareaView.swift. Solo se mandan los campos que cambian.
@Composable
fun EditorTarea(a: TareaAbierta, doc: DocumentoBitacora, guardar: suspend (List<Operacion>) -> Boolean, avisar: (String) -> Unit, cerrarHoja: () -> Unit) {
    val hoy = remember { Fechas.diaLogico() }
    val t = a.tarea
    val inicial = remember {
        val r = t?.let { guardada(it.id, doc)["recordatorio"] }
        CamposTarea(t?.titulo ?: "", t?.notas ?: "", a.dia, t?.hora, t?.prioridad ?: "", t?.limite, t?.horaLimite,
            // Uno que ya no se puede cumplir (sin hora, o mal escrito) cuenta como ninguno.
            if (AvisosDeseados.cuando(r, a.dia?.toString(), t?.hora) == null) "" else r["tipo"].texto ?: "", if (r["tipo"].texto == "fecha") AvisosDeseados.cuando(r, null, null) else null)
    }
    val permiso = recordarPermisoAvisos { if (!it) avisar(SIN_PERMISO) }
    var c by remember { mutableStateOf(inicial) }
    var pide by remember { mutableStateOf<String?>(null) }
    var guardando by remember { mutableStateOf(false) }
    var diaAviso by remember { mutableStateOf(hoy) }
    val alcance = rememberCoroutineScope()
    val foco = remember { FocusRequester() }
    val soloMarcar = t?.deTrabajo == true
    val titulo = c.titulo.trim().take(500)
    val limpios = c.copy(titulo = titulo, notas = c.notas.trim().take(2000), hora = if (c.dia == null) null else c.hora, horaLimite = if (c.limite == null) null else c.horaLimite,
        // Sin hora no hay «a su hora»; y «otro momento.» sin elegir es ninguno.
        recordar = if (c.recordar == "hora" && (c.dia == null || c.hora == null) || c.recordar == "fecha" && c.cuando == null) "" else c.recordar,
        cuando = if (c.recordar == "fecha") c.cuando else null)
    val cambiado = !soloMarcar && limpios != inicial

    Hoja(cerrarHoja, intentarCerrar = { if (cambiado) { pide = "descartar"; false } else true }) { cerrar ->
        fun enviar(ops: List<Operacion>) {
            if (guardando) return
            guardando = true
            alcance.launch { if (guardar(ops)) cerrar() else guardando = false }
        }
        Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(horizontal = Medida.margen),
            verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
            Text(if (t == null) "nueva tarea." else "tarea.", style = Letra.titulo, color = Lienzo.tinta, modifier = Modifier.semantics { heading() })
            if (soloMarcar) {
                Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
                    Text(c.titulo, style = Letra.tituloTarjeta, color = Lienzo.tinta)
                    if (c.notas.isNotEmpty()) Text(c.notas, style = Letra.cuerpo, color = Lienzo.tintaSecundaria)
                    Text("viene de estudios o de un proyecto: se cambia allí, en la web. aquí solo se marca.", style = Letra.pie, color = Lienzo.tintaSecundaria)
                }
            } else {
                Column(Modifier.tarjeta(relleno = Medida.s)) {
                    CampoTexto(c.titulo, { c = c.copy(titulo = it) }, "qué hay que hacer.", Modifier.focusRequester(foco), Letra.tituloTarjeta, lineas = 4)
                    Separador()
                    CampoTexto(c.notas, { c = c.copy(notas = it) }, "notas.", lineas = 6)
                }
                Column(Modifier.tarjeta(relleno = Medida.s).animateContentSize(), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
                    EtiquetaSeccion("cuándo.")
                    val dias = listOf<LocalDate?>(hoy, hoy.plusDays(1), hoy.plusDays(2), null)
                    val opciones = (if (c.dia in dias) dias else listOf(c.dia) + dias).map { d ->
                        d to when (d) { null -> "sin día."; hoy.plusDays(2) -> "pasado mañana."; else -> Fechas.relativa(d, hoy) + "." }
                    }
                    Chips(opciones, c.dia) { c = c.copy(dia = it) }
                    FilaValor("fecha.", c.dia?.let { Fechas.corta(it) } ?: "elegir") { pide = "fecha" }
                    if (c.dia != null) {
                        Separador()
                        FilaValor("hora.", c.hora ?: "sin hora", c.hora?.let { { c = c.copy(hora = null) } }) { pide = "hora" }
                    }
                }
                Column(Modifier.tarjeta(relleno = Medida.s).animateContentSize(), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
                    EtiquetaSeccion("recordarme.")
                    Chips(listOfNotNull("" to "no.", if (c.dia != null && c.hora != null) "hora" to "a su hora." else null, "fecha" to "otro momento."), limpios.recordar) { k ->
                        if (k.isNotEmpty()) permiso()
                        if (k == "fecha") pide = "avisoDia" else c = c.copy(recordar = k)
                    }
                    if (limpios.recordar == "fecha") c.cuando?.let { FilaValor("cuándo.", Fechas.relativa(it.toLocalDate(), Fechas.dia()) + ", %02d:%02d".format(it.hour, it.minute)) { pide = "avisoDia" } }
                }
                Column(Modifier.tarjeta(relleno = Medida.s).animateContentSize(), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
                    EtiquetaSeccion("prioridad.")
                    Chips(listOf("" to "ninguna.", "alta" to "alta.", "media" to "media.", "baja" to "baja."), c.prioridad) { c = c.copy(prioridad = it) }
                    Separador()
                    FilaValor("fecha límite.", c.limite?.let { Fechas.corta(it) } ?: "no", c.limite?.let { { c = c.copy(limite = null, horaLimite = null) } }) { pide = "limite" }
                    if (c.limite != null) FilaValor("hora límite.", c.horaLimite ?: "sin hora", c.horaLimite?.let { { c = c.copy(horaLimite = null) } }) { pide = "horaLimite" }
                }
            }
            if (t != null) Subtareas(t.id, doc) { op -> alcance.launch { guardar(listOf(op)) } }
            if (t != null && !soloMarcar) {
                Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) { Enlace("borrar tarea.", Lienzo.negativo) { pide = "borrar" } }
            }
        }
        if (!soloMarcar) {
            Box(Modifier.padding(horizontal = Medida.margen, vertical = Medida.s)) {
                BotonCapsula(if (guardando) "guardando…" else "guardar.", ancho = true, activo = titulo.isNotEmpty() && !guardando) {
                    enviar(operaciones(a, inicial, limpios))
                }
            }
        }
        when (pide) {
            "fecha" -> ElegirFecha(c.dia ?: hoy, { pide = null }) { c = c.copy(dia = it); pide = null }
            "hora" -> ElegirHora(c.hora, { pide = null }) { c = c.copy(hora = it); pide = null }
            "limite" -> ElegirFecha(c.limite ?: c.dia ?: hoy, { pide = null }) { c = c.copy(limite = it); pide = null }
            "horaLimite" -> ElegirHora(c.horaLimite, { pide = null }) { c = c.copy(horaLimite = it); pide = null }
            "avisoDia" -> ElegirFecha(c.cuando?.toLocalDate() ?: c.dia ?: hoy, { pide = null }) { diaAviso = it; pide = "avisoHora" }
            "avisoHora" -> ElegirHora(c.cuando?.let { "%02d:%02d".format(it.hour, it.minute) } ?: c.hora, { pide = null }) { h ->
                val m = LocalDateTime.of(diaAviso, java.time.LocalTime.parse(h))
                if (m.atZone(Fechas.madrid) <= Fechas.ahora()) avisar("ese momento ya ha pasado.") else c = c.copy(recordar = "fecha", cuando = m)
                pide = null
            }
            "borrar" -> Confirmar("¿borrar esta tarea?", si = "borrar.", alCancelar = { pide = null }) { pide = null; enviar(listOf(OperacionPlan.BorrarTarea(a.id))) }
            "descartar" -> Confirmar("¿descartar los cambios?", si = "descartar.", no = "seguir.", alCancelar = { pide = null }) { pide = null; cerrar() }
        }
    }
    if (t == null) LaunchedEffect(Unit) { delay(250); runCatching { foco.requestFocus() } }
}

private fun operaciones(a: TareaAbierta, antes: CamposTarea, c: CamposTarea): List<Operacion> = buildList {
    if (a.tarea == null) {
        add(OperacionPlan.CrearTarea(a.id, c.dia?.toString(), c.titulo, c.hora))
        val resto = buildMap { if (c.notas.isNotEmpty()) put("notes", c.notas); if (c.prioridad.isNotEmpty()) put("prioridad", c.prioridad) }
        if (resto.isNotEmpty()) add(OperacionPlan.ParcharTarea(a.id, resto))
    } else {
        // Primero el día: la hora solo se guarda en una tarea que está en un día.
        if (c.dia != antes.dia) add(OperacionPlan.MoverTarea(a.id, c.dia?.toString()))
        val campos = buildMap {
            if (c.titulo != antes.titulo) put("title", c.titulo)
            if (c.notas != antes.notas) put("notes", c.notas)
            if (c.hora != antes.hora) put("time", c.hora ?: "")
            if (c.prioridad != antes.prioridad) put("prioridad", c.prioridad)
        }
        if (campos.isNotEmpty()) add(OperacionPlan.ParcharTarea(a.id, campos))
    }
    if (c.limite != antes.limite || c.horaLimite != antes.horaLimite) add(OperacionPlan.LimiteTarea(a.id, c.limite?.toString(), c.horaLimite))
    if (c.recordar != antes.recordar || c.cuando != antes.cuando) add(OperacionPlan.Recordatorio(a.id, c.recordar.ifEmpty { null }, c.cuando?.let { "%sT%02d:%02d".format(it.toLocalDate(), it.hour, it.minute) }))
}

private fun guardada(id: String, doc: DocumentoBitacora): JsonObject? {
    val p = Planificador.planificador(doc.valor("dayPlanner"))
    return Planificador.buscar(id, p)?.let { Planificador.tareaEn(it, p) }
}

/// Se guardan al momento, sin esperar a «guardar.».
@Composable
private fun ColumnScope.Subtareas(id: String, doc: DocumentoBitacora, hacer: (Operacion) -> Unit) {
    var nueva by remember { mutableStateOf("") }
    val subs = remember(doc) { guardada(id, doc)?.let { LecturaPlan.tarea(it) }?.subtareas.orEmpty() }
    fun anadir() {
        val texto = nueva.trim()
        if (texto.isEmpty()) return
        nueva = ""
        hacer(OperacionPlan.CrearSubtarea(id, Ids.nuevo("sub"), texto))
    }
    Column(Modifier.tarjeta(relleno = Medida.s).animateContentSize()) {
        EtiquetaSeccion(if (subs.isEmpty()) "subtareas." else "subtareas, ${subs.count { it.hecha }} de ${subs.size}.")
        subs.forEach { s ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                CasillaMarcar(s.hecha, s.texto) { hacer(OperacionPlan.MarcarSubtarea(id, s.id, !s.hecha)) }
                Text(s.texto, style = Letra.cuerpo, color = if (s.hecha) Lienzo.tintaTerciaria else Lienzo.tinta,
                    textDecoration = if (s.hecha) TextDecoration.LineThrough else null, modifier = Modifier.weight(1f))
                Box(Modifier.size(Medida.toque).pulsable(0.85f) { hacer(OperacionPlan.QuitarSubtarea(id, s.id)) }.semantics { contentDescription = "quitar ${s.texto}" },
                    contentAlignment = Alignment.Center) { Icono("cerrar", Lienzo.tintaTerciaria, tamano = 14.dp) }
            }
        }
        CampoTexto(nueva, { nueva = it }, "+ subtarea.", Modifier.padding(start = Medida.xs),
            teclado = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences, imeAction = ImeAction.Next), acciones = KeyboardActions(onNext = { anadir() }))
    }
}
