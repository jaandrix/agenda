package es.appbitacora.app.pantallas.profesorado

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import es.appbitacora.app.pantallas.guardados.margenes
import es.appbitacora.app.datos.ClaseProfe
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.LecturaEmpleo
import es.appbitacora.app.datos.LecturaProfesorado
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionProfesorado
import es.appbitacora.app.datos.SesionProfe
import es.appbitacora.app.datos.VistaProfesorado
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.BotonRedondo
import es.appbitacora.app.diseno.CabeceraPagina
import es.appbitacora.app.diseno.CampoTexto
import es.appbitacora.app.diseno.CasillaMarcar
import es.appbitacora.app.diseno.Chip
import es.appbitacora.app.diseno.Enlace
import es.appbitacora.app.diseno.EstadoVacio
import es.appbitacora.app.diseno.EtiquetaSeccion
import es.appbitacora.app.diseno.Hoja
import es.appbitacora.app.diseno.Icono
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.Puntito
import es.appbitacora.app.diseno.Separador
import es.appbitacora.app.diseno.TarjetaPlegable
import es.appbitacora.app.diseno.TonoChip
import es.appbitacora.app.diseno.TonoRedondo
import es.appbitacora.app.diseno.colorWeb
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.diseno.tarjetaOscura
import es.appbitacora.app.pantallas.HojaEditor
import es.appbitacora.app.pantallas.finanzas.BarraFina
import es.appbitacora.app.pantallas.finanzas.Bloque
import es.appbitacora.app.pantallas.finanzas.FilaDato
import es.appbitacora.app.pantallas.guardados.conPunto
import es.appbitacora.app.pantallas.recordarAhora
import java.time.LocalDate

private sealed class HojaProfe {
    class Clase(val id: String) : HojaProfe()
    class Nota(val claseId: String, val fecha: String) : HojaProfe()
}

private fun largo(iso: String) = Fechas.desdeIso(iso)?.let { Fechas.corta(it) } ?: iso
private fun corto(iso: String) = Fechas.desdeIso(iso)?.let { "${Fechas.corta(it).take(3)} ${it.dayOfMonth} ${Fechas.meses[it.monthValue - 1].take(3)}" } ?: iso

// ProfesoradoView.swift: el día y la semana de cada clase, lo que quedó sin dar y el avance. El cuadrante entero, arrastrar,
// correr el temario y exportar siguen en la web.
@Composable
fun ProfesoradoPantalla(doc: DocumentoBitacora, hacer: (Operacion) -> Unit, guardar: suspend (List<Operacion>) -> Boolean, abrirWeb: () -> Unit, volver: () -> Unit) {
    val hoy = recordarAhora().toLocalDate()
    val v = remember(doc) { LecturaProfesorado.vista(doc) }
    var elegido by rememberSaveable { mutableStateOf("$hoy") }
    var verPendientes by rememberSaveable { mutableStateOf(false) }
    var hoja by remember { mutableStateOf<HojaProfe?>(null) }
    val dia = Fechas.desdeIso(elegido) ?: hoy
    LazyColumn(Modifier.fillMaxSize(), contentPadding = margenes, verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
        item(key = "cabecera") {
            val n = v.clases.sumOf { v.sesiones(it.id, "$hoy").size }
            CabeceraPagina("profesorado.", if (v.clases.isEmpty()) null else if ("$hoy" in v.festivos) "hoy no hay clase." else if (n == 0) "hoy no tienes nada planificado." else if (n == 1) "una cosa para hoy." else "$n cosas para hoy.", volver)
        }
        if (v.clases.isEmpty()) {
            item(key = "vacio") { Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.s)) { EstadoVacio("todavía no tienes clases. el cuadrante del curso se monta en la web.", "profesorado"); BotonCapsula("abrir en la web.") { abrirWeb() } } }
            return@LazyColumn
        }
        item(key = "semana") { SemanaProfe(v, hoy, dia) { elegido = "$it" } }
        val sinDar = v.pendientes("$hoy")
        if (sinDar.isNotEmpty()) item(key = "sinDar") {
            Column(Modifier.tarjetaOscura(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
                Row(Modifier.fillMaxWidth().pulsable(0.98f) { verPendientes = !verPendientes }, verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("sin dar.", style = Letra.pieFuerte, color = Lienzo.sobreOscuroSuave)
                        Text(if (sinDar.size == 1) "una tarea no se pudo dar." else "${sinDar.size} tareas no se pudieron dar.", style = Letra.tituloTarjeta, color = Lienzo.sobreOscuro)
                    }
                    Icono(if (verPendientes) "abajo" else "derecha", Lienzo.sobreOscuroSuave, tamano = 14.dp)
                }
                if (verPendientes) {
                    sinDar.take(30).forEach { s ->
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
                            CuadroClase(v.clase(s.claseId), Medida.iconoPequeno)
                            Column(Modifier.weight(1f)) {
                                Text(s.titulo, style = Letra.cuerpoFuerte, color = Lienzo.sobreOscuro, maxLines = 2, overflow = TextOverflow.Ellipsis)
                                Text("era para el ${largo(s.fecha)}.", style = Letra.pie, color = Lienzo.sobreOscuroSuave)
                            }
                            Enlace("ya está.", Lienzo.sobreOscuro) { hacer(OperacionProfesorado.Hecha(s.id, true)) }
                        }
                    }
                    Text((if (sinDar.size > 30) "y ${sinDar.size - 30} más. " else "") + "para ponerlas en otro día o correr el temario, abre la web.", style = Letra.pie, color = Lienzo.sobreOscuroSuave)
                }
            }
        }
        item(key = "r-dia") { EtiquetaSeccion(Fechas.relativa(dia, hoy) + ".") }
        val suyas = v.clases.filter { v.esLectivo(it, dia) || v.sesiones(it.id, "$dia").isNotEmpty() || it.deberes.any { d -> d.entrega == "$dia" } }
        if ("$dia" in v.festivos) item(key = "festivo") { Column(Modifier.tarjeta()) { EstadoVacio("no lectivo" + (v.nombresFestivos["$dia"]?.let { ", " + conPunto(it) } ?: "."), "profesorado") } }
        else if (suyas.isEmpty()) item(key = "libre") { Column(Modifier.tarjeta()) { EstadoVacio("ese día no tienes clase.", "profesorado") } }
        items(suyas, key = { "d-" + it.id }) { c -> DiaClase(c, v, dia, "$hoy", hacer, { hoja = HojaProfe.Nota(c.id, "$dia") }) { hoja = HojaProfe.Clase(c.id) } }
        item(key = "r-clases") { EtiquetaSeccion("mis clases.") }
        items(v.clases, key = { it.id }) { c ->
            val a = remember(v, hoy) { v.avance(c, hoy) }
            Row(Modifier.tarjeta(relleno = Medida.s, radio = Medida.radioFila).pulsable(0.98f) { hoja = HojaProfe.Clase(c.id) }, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
                CuadroClase(c)
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Medida.xxs)) {
                    Text(conPunto(c.nombre), style = Letra.cuerpoFuerte, color = Lienzo.tinta, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(listOf(c.materia.lowercase(), a.estado).filter { it.isNotEmpty() }.joinToString(", "), style = Letra.pie, color = if (a.atrasadas > 0) Lienzo.naranjaProfundo else Lienzo.tintaSecundaria, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    BarraFina(a.parte, colorWeb(c.color) ?: Lienzo.tinta)
                }
                Text("${a.porcentaje} %", style = Letra.numero, color = Lienzo.tinta)
            }
        }
        item(key = "web") { Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) { Enlace("el cuadrante entero, en la web.") { abrirWeb() } } }
    }
    when (val h = hoja) {
        is HojaProfe.Clase -> v.clase(h.id)?.let { c -> FichaClase(c, v, hoy, hacer, { hoja = HojaProfe.Nota(c.id, it) }) { if (hoja === h) hoja = null } }
        is HojaProfe.Nota -> {
            val antes = remember(h) { v.nota(h.claseId, h.fecha) ?: "" }
            var texto by remember(h) { mutableStateOf(antes) }
            HojaEditor("nota.", texto.trim() != antes, true, null, { OperacionProfesorado.Nota(h.claseId, h.fecha, texto) }, guardar, { if (hoja === h) hoja = null }) {
                Text("${v.clase(h.claseId)?.nombre?.lowercase() ?: ""}, ${largo(h.fecha)}.", style = Letra.detalle, color = Lienzo.tintaSecundaria)
                Column(Modifier.tarjeta(relleno = Medida.s)) { CampoTexto(texto, { texto = it }, "cómo fue, qué repetir, quién faltó.", lineas = 12) }
                if (antes.isNotEmpty()) Text("déjala vacía para borrarla.", style = Letra.pie, color = Lienzo.tintaSecundaria)
            }
        }
        null -> Unit
    }
}

/// Los días lectivos de la semana del día elegido, con un punto si hay algo.
@Composable
private fun SemanaProfe(v: VistaProfesorado, hoy: LocalDate, dia: LocalDate, elegir: (LocalDate) -> Unit) {
    val lunes = Fechas.lunes(dia)
    val conAlgo = remember(v) { v.sesiones.filter { !it.descartada }.map { it.fecha }.toSet() }
    Column(Modifier.tarjeta(relleno = Medida.s), verticalArrangement = Arrangement.spacedBy(Medida.xs), horizontalAlignment = Alignment.CenterHorizontally) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            BotonRedondo("semana anterior", TonoRedondo.SUTIL, alTocar = { elegir(lunes.minusDays(7)) }) { Icono("izquierda", it, tamano = 14.dp) }
            Text("${corto("$lunes")} a ${corto("${lunes.plusDays(6)}")}", style = Letra.pieFuerte, color = Lienzo.tintaSecundaria, textAlign = TextAlign.Center, modifier = Modifier.weight(1f))
            BotonRedondo("semana siguiente", TonoRedondo.SUTIL, alTocar = { elegir(lunes.plusDays(7)) }) { Icono("derecha", it, tamano = 14.dp) }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(Medida.xxs)) {
            Fechas.semana(dia).filterIndexed { i, d -> i < 5 || "$d" in conAlgo || d == dia }.forEach { d ->
                val on = d == dia
                val libre = "$d" in v.festivos
                val algo = "$d" in conAlgo
                Column(Modifier.weight(1f).clip(RoundedCornerShape(Medida.radioControl)).background(if (on) Lienzo.oscuro else Color.Transparent).pulsable(0.92f) { elegir(d) }
                    .semantics(mergeDescendants = true) { contentDescription = Fechas.corta(d) + (if (libre) ", no lectivo" else "") + if (algo) ", con clases" else ""; selected = on }.padding(vertical = Medida.xs),
                    horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    Text(listOf("L", "M", "X", "J", "V", "S", "D")[d.dayOfWeek.value - 1], style = Letra.etiqueta, color = if (on) Lienzo.sobreOscuroSuave else Lienzo.tintaTerciaria)
                    Text("${d.dayOfMonth}", style = Letra.dia, textDecoration = if (libre) TextDecoration.LineThrough else null, color = if (on) Lienzo.sobreOscuro else if (d == hoy) Lienzo.naranjaProfundo else if (libre) Lienzo.tintaTerciaria else Lienzo.tinta)
                    Puntito(if (!algo) Color.Transparent else if (on) Lienzo.sobreOscuro else Lienzo.tintaSecundaria)
                }
            }
        }
        if (dia != hoy) Enlace("volver a hoy.") { elegir(hoy) }
    }
}

@Composable
private fun CuadroClase(c: ClaseProfe?, tamano: Dp = Medida.icono) {
    Box(Modifier.size(tamano).clip(RoundedCornerShape(tamano * 0.3f)).background(c?.let { colorWeb(it.color) } ?: Lienzo.oscuro).clearAndSetSemantics {}, contentAlignment = Alignment.Center) {
        Text(LecturaProfesorado.curso(c?.nombre ?: "").take(3), style = if (tamano < Medida.icono) Letra.etiqueta else Letra.pieFuerte, color = Color.White, maxLines = 1)
    }
}

@Composable
private fun DiaClase(c: ClaseProfe, v: VistaProfesorado, dia: LocalDate, hoy: String, hacer: (Operacion) -> Unit, nota: () -> Unit, abrir: () -> Unit) {
    val sesiones = v.sesiones(c.id, "$dia")
    Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
        Row(Modifier.pulsable(0.98f, alTocar = abrir), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
            CuadroClase(c)
            Column(Modifier.weight(1f)) {
                Text(conPunto(c.nombre), style = Letra.tituloTarjeta, color = Lienzo.tinta, maxLines = 1, overflow = TextOverflow.Ellipsis)
                val detalle = (listOf(c.materia.lowercase()) + c.horario.filter { it.dia == Fechas.diaJs(dia) }.flatMap { listOf(it.inicio, it.aula) }).filter { it.isNotEmpty() }.joinToString(", ")
                if (detalle.isNotEmpty()) Text(detalle, style = Letra.pie, color = Lienzo.tintaSecundaria, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            Icono("derecha", Lienzo.tintaTerciaria, tamano = 14.dp)
        }
        c.deberes.filter { it.entrega == "$dia" }.forEach { Chip("entrega: " + it.titulo.lowercase(), TonoChip.NARANJA) }
        if (sesiones.isEmpty()) Text(if (v.esLectivo(c, dia)) "nada planificado." else "no hay clase.", style = Letra.detalle, color = Lienzo.tintaSecundaria)
        sesiones.forEach { s ->
            Separador()
            val pendiente = s.pendiente(hoy)
            val apagada = s.descartada || s.hecha == true
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (s.hecha != null && !s.descartada) CasillaMarcar(s.hecha, s.titulo) { hacer(OperacionProfesorado.Hecha(s.id, !s.hecha)) }
                else Box(Modifier.size(Medida.toque), contentAlignment = Alignment.Center) { Puntito(colorWeb(c.color) ?: Lienzo.tinta, 6.dp) }
                Column(Modifier.weight(1f)) {
                    Text(s.titulo, style = Letra.cuerpo, color = if (apagada) Lienzo.tintaSecundaria else Lienzo.tinta, textDecoration = if (apagada) TextDecoration.LineThrough else null)
                    if (s.descartada || pendiente) Text(if (pendiente) "sin dar." else "descartada.", style = Letra.pie, color = if (pendiente) Lienzo.naranjaProfundo else Lienzo.tintaTerciaria)
                }
            }
        }
        Separador()
        val texto = v.nota(c.id, "$dia")
        Row(Modifier.fillMaxWidth().defaultMinSize(minHeight = Medida.toque).pulsable(0.98f, alTocar = nota), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
            if (texto == null) Icono("mas", Lienzo.tintaTerciaria, tamano = 12.dp)
            Text(texto ?: "nota de la clase.", style = Letra.detalle, color = if (texto == null) Lienzo.tintaSecundaria else Lienzo.tinta, maxLines = 3, overflow = TextOverflow.Ellipsis)
        }
    }
}

// FichaClaseProfe.swift: el avance, las entregas con quién las ha entregado, dos semanas, lo ya dado, alumnos, horario y notas.
@Composable
private fun FichaClase(c: ClaseProfe, v: VistaProfesorado, hoy: LocalDate, hacer: (Operacion) -> Unit, abrirNota: (String) -> Unit, cerrarHoja: () -> Unit) {
    val a = remember(v, hoy) { v.avance(c, hoy) }
    var deber by remember { mutableStateOf("") }
    var dadas by remember { mutableStateOf(false) }
    var alumnos by remember { mutableStateOf(false) }
    val nombres = LecturaEmpleo.dias.toMap()
    Hoja(cerrarHoja) {
        Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(horizontal = Medida.margen).padding(bottom = Medida.l), verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
                CuadroClase(c, Medida.iconoGrande)
                Column {
                    Text(conPunto(c.nombre), style = Letra.titulo, color = Lienzo.tinta)
                    val dias = if (c.dias.isEmpty()) "de lunes a viernes" else c.dias.sortedBy { (it + 6) % 7 }.joinToString(", ") { nombres[it]?.take(3) ?: "" }
                    Text("${c.materia.lowercase().ifEmpty { "sin materia" }}, ${c.alumnos.size} ${if (c.alumnos.size == 1) "alumno" else "alumnos"}, $dias.", style = Letra.detalle, color = Lienzo.tintaSecundaria)
                }
            }
            Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
                Row(verticalAlignment = Alignment.Bottom) {
                    Text("${a.porcentaje} %", style = Letra.numeroGrande, color = Lienzo.tinta, modifier = Modifier.weight(1f))
                    Text("${a.dadas} de ${a.total}", style = Letra.pieFuerte, color = Lienzo.tintaSecundaria)
                }
                BarraFina(a.parte, colorWeb(c.color) ?: Lienzo.tinta)
                Text("avance del temario: ${a.estado}", style = Letra.detalle, color = if (a.atrasadas > 0) Lienzo.naranjaProfundo else Lienzo.tintaSecundaria)
                FilaDato("sin dar.", "${a.atrasadas}")
                FilaDato("por dar.", "${a.porDar}")
                FilaDato("clases hasta el ${corto(a.fin)}.", "${a.clases}")
            }
            val proximos = c.deberes.filter { it.entrega >= "$hoy" }.sortedBy { it.entrega }
            if (proximos.isNotEmpty()) Bloque("próximas entregas.") {
                proximos.forEach { d ->
                    Row(Modifier.fillMaxWidth().defaultMinSize(minHeight = Medida.toque).pulsable(0.98f) { deber = if (deber == d.id) "" else d.id }, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
                        Text(corto(d.entrega), style = Letra.hora, color = Lienzo.tintaSecundaria, modifier = Modifier.width(74.dp))
                        Text(d.titulo, style = Letra.cuerpoFuerte, color = Lienzo.tinta, modifier = Modifier.weight(1f))
                        if (c.alumnos.isNotEmpty()) Text("${c.alumnos.count { it.id in d.entregados }}/${c.alumnos.size}", style = Letra.pieFuerte, color = Lienzo.tintaSecundaria)
                    }
                    if (deber == d.id) {
                        if (c.alumnos.isEmpty()) Text("añade alumnos en la web para marcar quién lo entrega.", style = Letra.pie, color = Lienzo.tintaSecundaria)
                        c.alumnos.forEach { al ->
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                val si = al.id in d.entregados
                                CasillaMarcar(si, al.nombre) { hacer(OperacionProfesorado.Entregado(c.id, d.id, al.id, !si)) }
                                Text(al.nombre, style = Letra.cuerpo, color = Lienzo.tinta)
                            }
                        }
                    }
                }
            }
            val suyas = v.sesiones.filter { it.claseId == c.id }.sortedWith(compareBy({ it.fecha }, { it.orden }))
            val lunes = Fechas.lunes(hoy)
            fun entre(desde: LocalDate) = suyas.filter { it.fecha in "$desde".."${desde.plusDays(6)}" }
            Bloque("esta semana.") { entre(lunes).let { l -> if (l.isEmpty()) Text("nada planificado esta semana.", style = Letra.detalle, color = Lienzo.tintaSecundaria) else l.forEach { FilaSesion(it, "$hoy") } } }
            entre(lunes.plusDays(7)).let { l -> if (l.isNotEmpty()) Bloque("la semana que viene.") { l.forEach { FilaSesion(it, "$hoy") } } }
            val hechas = suyas.filter { it.hecha == true }.reversed()
            if (hechas.isNotEmpty()) TarjetaPlegable("lo que ya has dado.", "${hechas.size}", dadas, { dadas = !dadas }) { Column(Modifier.padding(horizontal = Medida.xs)) { hechas.forEach { FilaSesion(it, "$hoy") } } }
            if (c.alumnos.isNotEmpty()) TarjetaPlegable("alumnos.", "${c.alumnos.size}", alumnos, { alumnos = !alumnos }) { Column(Modifier.padding(Medida.xs), verticalArrangement = Arrangement.spacedBy(Medida.xs)) { c.alumnos.forEach { Text(it.nombre, style = Letra.cuerpo, color = Lienzo.tinta) } } }
            if (c.horario.isNotEmpty()) Bloque("horario.") { c.horario.forEach { h -> FilaDato((nombres[h.dia] ?: "") + if (h.aula.isEmpty()) "." else ", ${h.aula}.", listOf(h.inicio, h.fin).filter { it.isNotEmpty() }.joinToString(" a ")) } }
            Bloque("notas.", "+ nota de hoy." to { abrirNota("$hoy") }) {
                val notas = v.notas(c.id)
                if (notas.isEmpty()) Text("sin notas todavía.", style = Letra.detalle, color = Lienzo.tintaSecundaria)
                notas.forEach { (fecha, texto) ->
                    Column(Modifier.fillMaxWidth().pulsable(0.98f) { abrirNota(fecha) }.padding(vertical = Medida.xxs)) {
                        Text(largo(fecha) + ".", style = Letra.pieFuerte, color = Lienzo.tintaSecundaria)
                        Text(texto, style = Letra.cuerpo, color = Lienzo.tinta, maxLines = 4, overflow = TextOverflow.Ellipsis)
                    }
                }
            }
        }
    }
}

@Composable
private fun FilaSesion(s: SesionProfe, hoy: String) {
    val pendiente = s.pendiente(hoy)
    Row(Modifier.fillMaxWidth().padding(vertical = Medida.xs), horizontalArrangement = Arrangement.spacedBy(Medida.s), verticalAlignment = Alignment.CenterVertically) {
        Text(corto(s.fecha), style = Letra.hora, color = Lienzo.tintaSecundaria, modifier = Modifier.width(74.dp))
        Text(s.titulo, style = Letra.cuerpo, color = if (s.hecha == true || s.descartada) Lienzo.tintaSecundaria else Lienzo.tinta, textDecoration = if (s.descartada) TextDecoration.LineThrough else null, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
        Text(if (s.descartada) "descartada" else if (s.hecha == true) "hecha" else if (s.hecha == null) "" else if (pendiente) "sin dar" else "por hacer", style = Letra.pie, color = if (pendiente) Lienzo.naranjaProfundo else Lienzo.tintaTerciaria)
    }
}
