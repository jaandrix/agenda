package es.appbitacora.app.pantallas.proyectos

import androidx.activity.compose.BackHandler
import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.FaseProyecto
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.Ids
import es.appbitacora.app.datos.LecturaProyectos
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionProyecto
import es.appbitacora.app.datos.Proyecto
import es.appbitacora.app.datos.TareaProyecto
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.CabeceraPagina
import es.appbitacora.app.diseno.CampoTexto
import es.appbitacora.app.diseno.CasillaMarcar
import es.appbitacora.app.diseno.Chip
import es.appbitacora.app.diseno.Chips
import es.appbitacora.app.diseno.ElegirFecha
import es.appbitacora.app.diseno.Enlace
import es.appbitacora.app.diseno.EstadoVacio
import es.appbitacora.app.diseno.EtiquetaSeccion
import es.appbitacora.app.diseno.FilaValor
import es.appbitacora.app.diseno.IconoCuadrado
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.Segmento
import es.appbitacora.app.diseno.Separador
import es.appbitacora.app.diseno.TarjetaPlegable
import es.appbitacora.app.diseno.TonoCapsula
import es.appbitacora.app.diseno.TonoChip
import es.appbitacora.app.diseno.TonoIcono
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.diseno.tarjetaOscura
import es.appbitacora.app.pantallas.HojaEditor
import es.appbitacora.app.pantallas.finanzas.BarraFina
import es.appbitacora.app.pantallas.recordarAhora
import java.time.LocalDate

private fun titulo(t: String) = t.lowercase().removeSuffix(".") + "."

private fun fecha(iso: String, hoy: LocalDate): String {
    val d = Fechas.desdeIso(iso) ?: return iso
    return "${d.dayOfMonth} ${Fechas.meses[d.monthValue - 1].take(3)}" + (if (d.year == hoy.year) "" else " ${d.year}") + "."
}

private val margenes: PaddingValues @Composable get() = PaddingValues(start = Medida.margen, end = Medida.margen, top = Medida.xs, bottom = Medida.reservaBarra + Medida.xl)

// ProyectosView.swift: los que están en marcha, con su siguiente paso y la barra de lo hecho; los acabados, en «hechos.».
@Composable
fun ProyectosPantalla(doc: DocumentoBitacora, hacer: (Operacion) -> Unit, guardar: suspend (List<Operacion>) -> Boolean, volver: () -> Unit) {
    val ahora = recordarAhora()
    val hoy = ahora.toLocalDate()
    val logico = Fechas.diaLogico(ahora.toInstant())
    val todos = remember(doc, logico) { LecturaProyectos.proyectos(doc, "$logico") }
    var abierto by rememberSaveable { mutableStateOf<String?>(null) }
    var pestana by rememberSaveable { mutableStateOf("curso") }
    val p = todos.firstOrNull { it.id == abierto }
    if (p != null) {
        BackHandler { abierto = null }
        Gestor(p, hoy, logico, hacer, guardar) { abierto = null }
        return
    }
    val hechos = todos.filter { it.hecho }
    val vivos = todos.filter { !it.hecho }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = margenes, verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
        item { CabeceraPagina("proyectos.", if (todos.isEmpty()) "ninguno todavía." else "${vivos.size} en marcha.", volver) }
        if (hechos.isNotEmpty()) item { Segmento(listOf("curso" to "en curso.", "hechos" to "hechos."), pestana) { pestana = it } }
        if (pestana == "hechos" && hechos.isNotEmpty()) {
            items(hechos, key = { it.id }) { Tarjeta(it) { abierto = it.id } }
            return@LazyColumn
        }
        item(key = "nuevo") { Column(Modifier.tarjeta(relleno = Medida.s)) {
            CampoAlta("nuevo proyecto.", "crear.") { hacer(OperacionProyecto.Crear(Ids.nuevo("proy"), it, "$hoy")) }
        } }
        if (vivos.isEmpty()) item { Column(Modifier.tarjeta()) { EstadoVacio(if (todos.isEmpty()) "ningún proyecto todavía. ponle nombre al primero." else "nada en marcha ahora. ponle nombre al siguiente.", "proyectos") } }
        items(vivos, key = { it.id }) { Tarjeta(it) { abierto = it.id } }
    }
}

@Composable
private fun Tarjeta(p: Proyecto, abrir: () -> Unit) {
    Column(Modifier.tarjeta().pulsable(0.98f, alTocar = abrir), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
            IconoCuadrado("proyectos", if (p.hecho) TonoIcono.CLARO else TonoIcono.OSCURO)
            Text(titulo(p.titulo), style = Letra.tituloTarjeta, color = if (p.hecho) Lienzo.tintaSecundaria else Lienzo.tinta, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
            Chip(p.estado.lowercase() + ".", when (p.estado) { "Completado" -> TonoChip.VERDE; "En progreso" -> TonoChip.OSCURO; else -> TonoChip.SUTIL })
        }
        val s = p.siguiente
        if (!p.hecho && s != null) Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(Medida.radioFila)).background(Lienzo.sutil).padding(Medida.s)) {
            Text("siguiente paso.", style = Letra.pie, color = Lienzo.tintaSecundaria)
            Text(s.texto, style = Letra.cuerpoFuerte, color = Lienzo.tinta, maxLines = 2, overflow = TextOverflow.Ellipsis)
        }
        if (p.tareas.isNotEmpty()) Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
            BarraFina(p.hechas.toDouble() / p.tareas.size, Lienzo.naranja, Modifier.weight(1f))
            Text("${p.hechas}/${p.tareas.size}", style = Letra.hora, color = Lienzo.tintaSecundaria)
        }
        val paso = LecturaProyectos.paso(p.colina)
        if (paso != null && !p.hecho) Text("en la colina, ${paso.second}", style = Letra.pie, color = Lienzo.tintaSecundaria)
    }
}

@Composable
private fun CampoAlta(pista: String, boton: String = "añadir.", lineas: Int = 1, enviar: (String) -> Unit) {
    var t by rememberSaveable(pista) { mutableStateOf("") }
    val mandar = { if (t.isNotBlank()) { enviar(t.trim()); t = "" } }
    Row(verticalAlignment = Alignment.CenterVertically) {
        CampoTexto(t, { t = it }, pista, Modifier.weight(1f), lineas = lineas, acciones = KeyboardActions(onDone = { mandar() }),
            teclado = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences, imeAction = if (lineas == 1) ImeAction.Done else ImeAction.Default))
        if (t.isNotBlank()) Enlace(boton, Lienzo.naranjaProfundo) { mandar() }
    }
}

private sealed class Editando {
    object Ficha : Editando()
    class Tarea(val id: String) : Editando()
    class Fase(val id: String) : Editando()
}

// El gestor del proyecto: siguiente paso, la colina, tareas por fases, fases y diario.
@Composable
private fun Gestor(p: Proyecto, hoy: LocalDate, logico: LocalDate, hacer: (Operacion) -> Unit, guardar: suspend (List<Operacion>) -> Boolean, volver: () -> Unit) {
    var plegadas by rememberSaveable { mutableStateOf(emptyList<String>()) }
    var editando by remember { mutableStateOf<Editando?>(null) }
    val poner = { t: TareaProyecto, e: String -> hacer(OperacionProyecto.Tarea(p.id, t.id, System.currentTimeMillis(), estado = e)) }
    val aHoy = { t: TareaProyecto -> hacer(OperacionProyecto.AHoy(p.id, t.id, Ids.nuevo("planner"), "$logico")) }

    LazyColumn(Modifier.fillMaxSize(), contentPadding = margenes, verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
        item { CabeceraPagina(titulo(p.titulo), if (p.tareas.isEmpty()) "sin tareas todavía." else "${p.hechas} de ${p.tareas.size} hechas.", volver) { Enlace("editar.") { editando = Editando.Ficha } } }
        if (p.descripcion.isNotBlank() || p.fin.isNotEmpty()) item(key = "ficha") {
            Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.xxs)) {
                if (p.descripcion.isNotBlank()) Text(p.descripcion.trim(), style = Letra.cuerpo, color = Lienzo.tinta)
                if (p.fin.isNotEmpty()) Text("para el ${fecha(p.fin, hoy)}", style = Letra.pie, color = if (!p.hecho && p.fin < "$hoy") Lienzo.negativo else Lienzo.tintaSecundaria)
            }
        }
        val s = p.siguiente
        if (s != null) item(key = "siguiente") {
            Column(Modifier.tarjetaOscura(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
                Row {
                    Text("siguiente paso.", style = Letra.pieFuerte, color = Lienzo.sobreOscuroSuave, modifier = Modifier.weight(1f))
                    Text(if (s.enHoy) "en el plan de hoy." else if (s.estado == "curso") "en marcha." else "", style = Letra.pie, color = Lienzo.sobreOscuroSuave)
                }
                Text(s.texto, style = Letra.tituloTarjeta, color = Lienzo.sobreOscuro)
                Row(horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
                    BotonCapsula("hecho.", TonoCapsula.NARANJA) { poner(s, "hecha") }
                    if (!s.enHoy) BotonCapsula("al plan de hoy.", TonoCapsula.CLARO) { aHoy(s) }
                }
            }
        }
        item(key = "colina") { Colina(p) { hacer(OperacionProyecto.Colina(p.id, it)) } }
        item(key = "r-tareas") { EtiquetaSeccion("tareas.") }
        item(key = "sueltas") {
            Column(Modifier.tarjeta(relleno = Medida.s).animateContentSize()) {
                // Varios renglones, varias tareas, como en la web.
                CampoAlta("nueva tarea.", lineas = 6) { t -> t.lines().filter { it.isNotBlank() }.forEach { hacer(OperacionProyecto.AnadirTarea(p.id, Ids.nuevo("pt"), it)) } }
                p.de(null).forEach { t -> Separador(); FilaTarea(t, p, hoy, poner) { editando = Editando.Tarea(t.id) } }
            }
        }
        items(p.fases, key = { "f-${it.id}" }) { f ->
            val suyas = p.de(f.id)
            if (suyas.isNotEmpty()) TarjetaPlegable(titulo(f.nombre), "${suyas.count { it.hecha }}/${suyas.size}", f.id !in plegadas, { plegadas = if (f.id in plegadas) plegadas - f.id else plegadas + f.id }) {
                suyas.forEach { t -> Separador(); FilaTarea(t, p, hoy, poner) { editando = Editando.Tarea(t.id) } }
            }
        }
        item(key = "r-fases") { EtiquetaSeccion("fases.") }
        item(key = "fases") {
            Column(Modifier.tarjeta(relleno = Medida.s).animateContentSize()) {
                p.fases.forEach { f ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CasillaMarcar(f.hecha, "fase ${f.nombre}") { hacer(OperacionProyecto.Fase(p.id, f.id, hecha = !f.hecha)) }
                        Text(f.nombre, style = Letra.cuerpo, color = if (f.hecha) Lienzo.tintaTerciaria else Lienzo.tinta, textDecoration = if (f.hecha) TextDecoration.LineThrough else null,
                            modifier = Modifier.weight(1f).pulsable(0.98f) { editando = Editando.Fase(f.id) }.padding(vertical = Medida.s))
                        if (f.fecha.isNotEmpty()) Text(fecha(f.fecha, hoy), style = Letra.pie, color = Lienzo.tintaSecundaria)
                    }
                    Separador()
                }
                CampoAlta("nueva fase.") { hacer(OperacionProyecto.AnadirFase(p.id, Ids.nuevo("pf"), it)) }
            }
        }
        item(key = "r-diario") { EtiquetaSeccion("diario.") }
        item(key = "diario") { Column(Modifier.tarjeta(relleno = Medida.s)) {
            CampoAlta("una decisión o un avance.", "apuntar.", lineas = 8) { hacer(OperacionProyecto.Apuntar(p.id, Ids.nuevo("pd"), "$hoy", it)) }
        } }
        items(p.diario, key = { "d-${it.id}" }) { d ->
            Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.xxs)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(if (d.fecha.isEmpty()) "" else fecha(d.fecha, hoy), style = Letra.pie, color = Lienzo.tintaSecundaria, modifier = Modifier.weight(1f))
                    Enlace("quitar.", Lienzo.tintaSecundaria) { hacer(OperacionProyecto.QuitarApunte(p.id, d.id)) }
                }
                Text(d.texto, style = Letra.cuerpo, color = Lienzo.tinta)
            }
        }
    }

    val cerrar = { editando = null }
    when (val e = editando) {
        Editando.Ficha -> EditorProyecto(p, hoy, guardar, cerrar)
        is Editando.Tarea -> p.tareas.firstOrNull { it.id == e.id }.let { t -> if (t == null) LaunchedEffect(e) { cerrar() } else EditorTareaProyecto(t, p, hoy, aHoy, guardar, cerrar) }
        is Editando.Fase -> p.fases.firstOrNull { it.id == e.id }.let { f -> if (f == null) LaunchedEffect(e) { cerrar() } else EditorFase(f, p.id, hoy, guardar, cerrar) }
        null -> Unit
    }
}

@Composable
private fun Colina(p: Proyecto, poner: (String) -> Unit) {
    val c = p.colina
    Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
        EtiquetaSeccion("la colina.")
        BarraFina(c ?: 0.0, Lienzo.naranja)
        Text(if (c == null) "¿dónde está? elige abajo." else if (c < 0.5) "cuesta arriba: aún decidiendo cómo." else if (c < 0.6) "en la cima: ya sabes cómo hacerlo." else "cuesta abajo: ya solo es hacer.",
            style = Letra.pie, color = Lienzo.tintaSecundaria)
        Chips(LecturaProyectos.colina, LecturaProyectos.paso(c)?.first ?: "") { poner(it) }
    }
}

@Composable
private fun FilaTarea(t: TareaProyecto, p: Proyecto, hoy: LocalDate, poner: (TareaProyecto, String) -> Unit, abrir: () -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        CasillaMarcar(t.hecha, t.texto) { poner(t, if (t.hecha) "pendiente" else "hecha") }
        Column(Modifier.weight(1f).pulsable(0.98f, alTocar = abrir).padding(vertical = Medida.xs)) {
            Text(t.texto, style = Letra.cuerpo, color = if (t.hecha) Lienzo.tintaTerciaria else Lienzo.tinta, textDecoration = if (t.hecha) TextDecoration.LineThrough else null)
            val pie = listOf(if (t.fecha.isEmpty()) "" else fecha(t.fecha, hoy), if (t.enHoy && !t.hecha) "en el plan de hoy." else "", if (t.notas.isBlank()) "" else "con notas.").filter { it.isNotEmpty() }.joinToString(" ")
            if (pie.isNotEmpty()) Text(pie, style = Letra.pie, color = if (!t.hecha && t.fecha.isNotEmpty() && t.fecha < "$hoy") Lienzo.negativo else Lienzo.tintaSecundaria)
        }
        if (t.estado == "curso") Chip("en marcha.", TonoChip.NARANJA) else if (t.id == p.siguienteId) Chip("siguiente.", TonoChip.OSCURO)
    }
}

@Composable
private fun FilaFecha(rotulo: String, valor: String, hoy: LocalDate, poner: (String) -> Unit) {
    var elige by remember { mutableStateOf(false) }
    FilaValor(rotulo, if (valor.isEmpty()) "sin fecha." else fecha(valor, hoy), if (valor.isEmpty()) null else ({ poner("") })) { elige = true }
    if (elige) ElegirFecha(Fechas.desdeIso(valor) ?: hoy, { elige = false }) { elige = false; poner("$it") }
}

@Composable
private fun EditorTareaProyecto(t: TareaProyecto, p: Proyecto, hoy: LocalDate, aHoy: (TareaProyecto) -> Unit, guardar: suspend (List<Operacion>) -> Boolean, cerrar: () -> Unit) {
    val inicial = remember { t }
    var c by remember { mutableStateOf(t) }
    fun <T> si(antes: T, ahora: T) = ahora.takeIf { it != antes }
    HojaEditor("tarea.", c != inicial, c.texto.isNotBlank(), "¿borrar esta tarea?" to OperacionProyecto.BorrarTarea(p.id, t.id), {
        OperacionProyecto.Tarea(p.id, t.id, System.currentTimeMillis(), si(inicial.texto, c.texto), si(inicial.estado, c.estado), si(inicial.fecha, c.fecha), si(inicial.faseId.orEmpty(), c.faseId.orEmpty()), si(inicial.notas, c.notas))
    }, guardar, cerrar) {
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            CampoTexto(c.texto, { c = c.copy(texto = it) }, "qué hay que hacer.", estilo = Letra.tituloTarjeta, lineas = 4)
            Separador()
            CampoTexto(c.notas, { c = c.copy(notas = it) }, "notas.", lineas = 6)
        }
        Column(Modifier.tarjeta(relleno = Medida.s), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
            Segmento(LecturaProyectos.estados, c.estado) { c = c.copy(estado = it) }
            FilaFecha("fecha.", c.fecha, hoy) { c = c.copy(fecha = it) }
            if (p.fases.isNotEmpty()) {
                EtiquetaSeccion("fase.")
                Chips(listOf<Pair<String?, String>>(null to "sin fase.") + p.fases.map { it.id to titulo(it.nombre) }, c.faseId.takeIf { f -> p.fases.any { it.id == f } }) { c = c.copy(faseId = it) }
            }
        }
        if (!t.hecha) Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) {
            if (t.enHoy) Text("ya está en el plan de hoy.", style = Letra.pie, color = Lienzo.tintaSecundaria) else Enlace("al plan de hoy.") { aHoy(t) }
        }
        if (!t.hecha && t.id != p.siguienteId) SiguientePaso(p.id, t.id, guardar)
    }
}

@Composable
private fun SiguientePaso(proyecto: String, tarea: String, guardar: suspend (List<Operacion>) -> Boolean) {
    var toques by remember { mutableStateOf(0) }
    LaunchedEffect(toques) { if (toques > 0) guardar(listOf(OperacionProyecto.Siguiente(proyecto, tarea))) }
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) { Enlace("poner como siguiente paso.") { toques++ } }
}

@Composable
private fun EditorFase(f: FaseProyecto, proyecto: String, hoy: LocalDate, guardar: suspend (List<Operacion>) -> Boolean, cerrar: () -> Unit) {
    val inicial = remember { f }
    var c by remember { mutableStateOf(f) }
    HojaEditor("fase.", c != inicial, c.nombre.isNotBlank(), "¿borrar esta fase? sus tareas se quedan, sin fase." to OperacionProyecto.QuitarFase(proyecto, f.id),
        { OperacionProyecto.Fase(proyecto, f.id, c.nombre.takeIf { it != inicial.nombre }, c.fecha.takeIf { it != inicial.fecha }) }, guardar, cerrar) {
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            CampoTexto(c.nombre, { c = c.copy(nombre = it) }, "nombre de la fase.", estilo = Letra.tituloTarjeta)
            Separador()
            FilaFecha("para cuándo.", c.fecha, hoy) { c = c.copy(fecha = it) }
        }
    }
}

@Composable
private fun EditorProyecto(p: Proyecto, hoy: LocalDate, guardar: suspend (List<Operacion>) -> Boolean, cerrar: () -> Unit) {
    val inicial = remember { p }
    var titulo by remember { mutableStateOf(p.titulo) }
    var descripcion by remember { mutableStateOf(p.descripcion) }
    var estado by remember { mutableStateOf(p.estado) }
    var fin by remember { mutableStateOf(p.fin) }
    val cambiado = titulo != inicial.titulo || descripcion != inicial.descripcion || estado != inicial.estado || fin != inicial.fin
    HojaEditor("proyecto.", cambiado, titulo.isNotBlank(), null, {
        OperacionProyecto.Editar(p.id, titulo.takeIf { it != inicial.titulo }, descripcion.takeIf { it != inicial.descripcion }, estado.takeIf { it != inicial.estado }, fin.takeIf { it != inicial.fin })
    }, guardar, cerrar) {
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            CampoTexto(titulo, { titulo = it }, "nombre del proyecto.", estilo = Letra.tituloTarjeta, lineas = 3)
            Separador()
            CampoTexto(descripcion, { descripcion = it }, "de qué va.", lineas = 6)
        }
        Column(Modifier.tarjeta(relleno = Medida.s), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
            Segmento(listOf("Pendiente" to "pendiente.", "En progreso" to "en marcha.", "Completado" to "hecho."), estado) { estado = it }
            FilaFecha("para cuándo.", fin, hoy) { fin = it }
        }
        Text("borrar un proyecto o cambiar su categoría y su prioridad se hace en la web.", style = Letra.pie, color = Lienzo.tintaSecundaria)
    }
}
