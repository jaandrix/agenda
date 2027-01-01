package es.appbitacora.app.pantallas.estudios

import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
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
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import es.appbitacora.app.datos.AsignaturaVista
import es.appbitacora.app.datos.ClaseHorario
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.Ids
import es.appbitacora.app.datos.ItemEstudio
import es.appbitacora.app.datos.LecturaEstudios
import es.appbitacora.app.datos.LecturaHorario
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionEstudio
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.CabeceraPagina
import es.appbitacora.app.diseno.CasillaMarcar
import es.appbitacora.app.diseno.Chip
import es.appbitacora.app.diseno.EstadoVacio
import es.appbitacora.app.diseno.EtiquetaSeccion
import es.appbitacora.app.diseno.Icono
import es.appbitacora.app.diseno.IconoCuadrado
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.Segmento
import es.appbitacora.app.diseno.Separador
import es.appbitacora.app.diseno.TonoCapsula
import es.appbitacora.app.diseno.TonoChip
import es.appbitacora.app.diseno.TonoIcono
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.diseno.tarjetaOscura
import es.appbitacora.app.pantallas.eventos.CuentaAtras
import es.appbitacora.app.pantallas.recordarAhora
import java.time.LocalDate

/// Un examen (`exams`) o un trabajo (`assignments`); `item` null es uno nuevo, con su id ya decidido.
class EntregaAbierta(val asignaturaId: String, val lista: String, val item: ItemEstudio?) { val id: String = item?.id ?: Ids.nuevo("item", letras = 4) }
class ClaseAbierta(val clase: ClaseHorario?, val dia: String, val hora: String)

// EstudiosView.swift: el horario, lo próximo y las asignaturas. Repaso y carrera siguen en la web, como en el iPhone.
@Composable
fun EstudiosPantalla(doc: DocumentoBitacora, plegadas: Set<String>, plegar: (String, Boolean) -> Unit, hacer: (Operacion) -> Unit,
                     abrirEntrega: (EntregaAbierta) -> Unit, abrirClase: (ClaseAbierta) -> Unit, web: (String) -> Unit, volver: () -> Unit) {
    val ahora = recordarAhora()
    val hoy = ahora.toLocalDate()
    val asignaturas = remember(doc, hoy) { LecturaEstudios.vista(doc, hoy) }
    val horario = remember(doc) { LecturaHorario.vista(doc) }
    val proximos = remember(asignaturas) { LecturaEstudios.proximos(asignaturas) }
    var pestana by rememberSaveable { mutableStateOf("proximo") }
    // Hoy, o el siguiente día con clases si hoy no hay.
    var dia by rememberSaveable { mutableStateOf((0L..6).map { LecturaHorario.clave(hoy.plusDays(it)) }.firstOrNull { horario[it].orEmpty().isNotEmpty() } ?: LecturaHorario.clave(hoy)) }
    var hechas by rememberSaveable { mutableStateOf(listOf<String>()) }
    val marcar = { i: ItemEstudio -> hacer(OperacionEstudio.MarcarTrabajo(i.asignaturaId, i.id, !i.hecho, System.currentTimeMillis())) }
    val abrir = { i: ItemEstudio -> abrirEntrega(EntregaAbierta(i.asignaturaId, i.lista, i)) }
    val hayHorario = horario.values.any { it.isNotEmpty() }

    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = Medida.margen, end = Medida.margen, top = Medida.xs, bottom = Medida.reservaBarra + Medida.xl),
        verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas),
    ) {
        item { CabeceraPagina("estudios.", subtitulo(proximos, hoy), volver) }
        item { EtiquetaSeccion("horario.", if (hayHorario) "+ clase." to { abrirClase(ClaseAbierta(null, dia, "")) } else null) }
        item {
            if (hayHorario) TarjetaHorario(horario, dia, { dia = it }, LecturaHorario.clave(hoy), ahora.hour * 60 + ahora.minute, abrirClase)
            else HorarioVacio { abrirClase(ClaseAbierta(null, if (dia == "sab" || dia == "dom") "lun" else dia, "")) }
        }
        if (asignaturas.isEmpty()) {
            item {
                Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
                    EstadoVacio("aún no hay asignaturas. se crean en la web.", "estudios")
                    BotonCapsula("abrir la web.", TonoCapsula.CLARO) { web("studies") }
                }
            }
        } else {
            item { Segmento(listOf("proximo" to "próximo.", "asignaturas" to "asignaturas."), pestana) { pestana = it } }
            if (pestana == "proximo") {
                val futuros = proximos.filter { (it.dias(hoy) ?: -1) >= 0 }
                val primero = futuros.firstOrNull()
                if (primero != null) item(key = "primero") { Destacado(primero, CuentaAtras.texto(LocalDate.parse(primero.fecha), primero.hora, ahora), marcar, abrir) }
                else if (proximos.isEmpty()) item { Column(Modifier.tarjeta()) { EstadoVacio("nada pendiente. todo al día.", "estudios") } }
                for ((titulo, l) in listOf("después." to futuros.drop(1), "vencido." to proximos.filter { (it.dias(hoy) ?: 0) < 0 }, "sin fecha." to proximos.filter { it.dias(hoy) == null })) {
                    if (l.isEmpty()) continue
                    item(key = titulo) { EtiquetaSeccion(titulo) }
                    items(l, key = { it.asignaturaId + it.lista + it.id }) { i -> Box(Modifier.tarjeta(relleno = Medida.s)) { FilaEntrega(i, hoy, true, marcar, abrir) } }
                }
            } else {
                items(asignaturas, key = { it.id }) { s ->
                    TarjetaAsignatura(s, hoy, s.id in plegadas, { plegar(s.id, s.id !in plegadas) }, s.id in hechas,
                        { hechas = if (s.id in hechas) hechas - s.id else hechas + s.id }, marcar, abrir) { lista -> abrirEntrega(EntregaAbierta(s.id, lista, null)) }
                }
            }
        }
        item { EtiquetaSeccion("en la web.") }
        item {
            Column(Modifier.tarjeta(relleno = Medida.s)) {
                FilaWeb("repaso.", "tarjetas, tests y pomodoro.") { web("estudiar") }
                Separador()
                FilaWeb("carrera.", "cuatrimestres, créditos y notas.") { web("universidad") }
            }
        }
    }
}

private fun subtitulo(p: List<ItemEstudio>, hoy: LocalDate): String {
    val examenes = p.count { !it.esTrabajo && (it.dias(hoy) ?: -1) in 0..6 }
    return if (examenes == 1) "1 examen esta semana." else if (examenes > 1) "$examenes exámenes esta semana." else if (p.isEmpty()) "todo al día." else "${p.size} por hacer."
}

private fun detalle(i: ItemEstudio, conAsignatura: Boolean): String {
    val f = Fechas.desdeIso(i.fecha)?.let { "${Fechas.diasCortos[it.dayOfWeek.value - 1]} ${it.dayOfMonth} ${Fechas.meses[it.monthValue - 1].take(3)}" }
    return listOfNotNull(if (i.esTrabajo) "trabajo" else "examen", if (conAsignatura) i.asignatura.lowercase() else null, f, i.hora.ifEmpty { null }).joinToString(", ") + "."
}

@Composable
private fun Destacado(i: ItemEstudio, cuenta: String, marcar: (ItemEstudio) -> Unit, abrir: (ItemEstudio) -> Unit) {
    Column(Modifier.tarjetaOscura(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
            IconoCuadrado("estudios", TonoIcono.TRANSLUCIDO, Medida.iconoPequeno)
            Text(if (i.esTrabajo) "entrega." else "examen.", style = Letra.pieFuerte, color = Lienzo.sobreOscuroSuave)
        }
        Text(cuenta, style = Letra.numeroGrande, color = Lienzo.sobreOscuro)
        Column {
            Text(i.titulo, style = Letra.tituloTarjeta, color = Lienzo.sobreOscuro, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Text(detalle(i, true), style = Letra.pie, color = Lienzo.sobreOscuroSuave)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
            if (i.esTrabajo) BotonCapsula("marcar entregado.", TonoCapsula.BLANCO) { marcar(i) }
            BotonCapsula("abrir.", TonoCapsula.CLARO) { abrir(i) }
        }
    }
}

@Composable
private fun FilaEntrega(i: ItemEstudio, hoy: LocalDate, conAsignatura: Boolean, marcar: (ItemEstudio) -> Unit, abrir: (ItemEstudio) -> Unit) {
    val dias = i.dias(hoy)
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.xxs)) {
        if (i.esTrabajo) CasillaMarcar(i.hecho, i.titulo) { marcar(i) }
        else Box(Modifier.size(Medida.toque), contentAlignment = Alignment.Center) { IconoCuadrado("estudios", TonoIcono.CLARO, Medida.iconoPequeno) }
        Row(Modifier.weight(1f).defaultMinSize(minHeight = Medida.toque).pulsable(0.98f) { abrir(i) }, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
            Column(Modifier.weight(1f)) {
                Text(i.titulo, style = Letra.cuerpoFuerte, color = if (i.pendiente) Lienzo.tinta else Lienzo.tintaSecundaria, maxLines = 2, overflow = TextOverflow.Ellipsis,
                    textDecoration = if (i.hecho) TextDecoration.LineThrough else null)
                Text(if (i.pendiente) detalle(i, conAsignatura) else i.estado, style = Letra.pie, color = Lienzo.tintaSecundaria, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            if (i.pendiente && dias != null) Chip(when (dias) { 0 -> "hoy"; 1 -> "mañana"; -1 -> "ayer"; else -> if (dias < 0) "hace ${-dias} d" else "$dias días" }, if (dias <= 3) TonoChip.NARANJA else TonoChip.SUTIL)
            if (i.nota.isNotEmpty()) Text(i.nota.replace('.', ','), style = Letra.numero, color = Lienzo.tinta)
        }
    }
}

@Composable
private fun TarjetaAsignatura(s: AsignaturaVista, hoy: LocalDate, plegada: Boolean, plegar: () -> Unit, hechas: Boolean, verHechas: () -> Unit,
                              marcar: (ItemEstudio) -> Unit, abrir: (ItemEstudio) -> Unit, crear: (String) -> Unit) {
    val media = s.media
    val total = s.pendientes.size + s.pasados.size
    Column(Modifier.tarjeta().animateContentSize(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
        Row(Modifier.fillMaxWidth().defaultMinSize(minHeight = Medida.toque).pulsable(0.98f, alTocar = plegar), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
            val oscura = s.pendientes.isNotEmpty()
            Box(Modifier.size(Medida.icono).clip(RoundedCornerShape(Medida.radioIcono)).background(if (oscura) Lienzo.oscuro else Lienzo.sutil), contentAlignment = Alignment.Center) {
                Text(s.nombre.trim().take(1).lowercase(), style = Letra.cuerpoFuerte, color = if (oscura) Lienzo.sobreOscuro else Lienzo.tinta)
            }
            Column(Modifier.weight(1f)) {
                Text(s.nombre.lowercase().removeSuffix(".") + ".", style = Letra.tituloTarjeta, color = Lienzo.tinta, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(when (s.pendientes.size) { 0 -> "al día."; 1 -> "1 pendiente."; else -> "${s.pendientes.size} pendientes." }, style = Letra.pie, color = Lienzo.tintaSecundaria)
            }
            if (media != null) Text(media, style = Letra.numero, color = Lienzo.tinta, modifier = Modifier.semantics { contentDescription = "media $media" })
            Icono(if (plegada) "derecha" else "abajo", Lienzo.tintaTerciaria, tamano = 12.dp)
        }
        if (total > 0) Box(Modifier.fillMaxWidth().height(Medida.barra).clip(RoundedCornerShape(Medida.barra)).background(Lienzo.sutil)) {
            Box(Modifier.fillMaxWidth(s.pasados.size.toFloat() / total).height(Medida.barra).clip(RoundedCornerShape(Medida.barra)).background(Lienzo.tinta))
        }
        if (plegada) return@Column
        if (s.pendientes.isNotEmpty()) Column { s.pendientes.forEachIndexed { n, i -> if (n > 0) Separador(); FilaEntrega(i, hoy, false, marcar, abrir) } }
        if (s.pasados.isNotEmpty()) Column {
            Row(Modifier.fillMaxWidth().defaultMinSize(minHeight = Medida.toque).pulsable(0.99f, alTocar = verHechas), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
                Icono(if (hechas) "abajo" else "derecha", Lienzo.tintaTerciaria, tamano = 12.dp)
                Text("hecho.", style = Letra.rotulo, color = Lienzo.tintaSecundaria, modifier = Modifier.weight(1f))
                Text("${s.pasados.size}", style = Letra.pieFuerte, color = Lienzo.tintaTerciaria)
            }
            if (hechas) s.pasados.forEach { FilaEntrega(it, hoy, false, marcar, abrir) }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
            BotonCapsula("+ trabajo.", TonoCapsula.CLARO) { crear("assignments") }
            BotonCapsula("+ examen.", TonoCapsula.CLARO) { crear("exams") }
        }
    }
}

@Composable
private fun FilaWeb(titulo: String, detalle: String, abrir: () -> Unit) {
    Row(Modifier.fillMaxWidth().defaultMinSize(minHeight = Medida.toque).pulsable(0.98f, alTocar = abrir).padding(vertical = Medida.xs), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
        IconoCuadrado("estudios", TonoIcono.CLARO)
        Column(Modifier.weight(1f)) {
            Text(titulo, style = Letra.cuerpoFuerte, color = Lienzo.tinta)
            Text(detalle, style = Letra.pie, color = Lienzo.tintaSecundaria)
        }
        Icono("derecha", Lienzo.tintaTerciaria, tamano = 12.dp)
    }
}

@Composable
private fun TarjetaHorario(horario: Map<String, List<ClaseHorario>>, dia: String, elegir: (String) -> Unit, hoy: String, ahora: Int, abrir: (ClaseAbierta) -> Unit) {
    val clases = horario[dia].orEmpty()
    val tipica = remember(horario) { LecturaHorario.duracionTipica(horario) }
    Column(Modifier.tarjeta(relleno = Medida.s).animateContentSize(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
        Row(horizontalArrangement = Arrangement.spacedBy(Medida.xxs)) {
            LecturaHorario.dias.forEachIndexed { k, (clave, nombre) ->
                val on = clave == dia
                val n = horario[clave].orEmpty().size
                Column(
                    Modifier.weight(1f).height(Medida.toque).clip(RoundedCornerShape(Medida.radioIcono)).background(if (on) Lienzo.oscuro else Color.Transparent)
                        .pulsable(0.92f) { elegir(clave) }.semantics(mergeDescendants = true) { selected = on; contentDescription = nombre + (if (clave == hoy) ", hoy" else "") + if (n == 1) ", 1 clase" else ", $n clases" },
                    horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
                ) {
                    Text(LecturaHorario.letras[k], style = Letra.pieFuerte, color = if (on) Lienzo.sobreOscuro else if (clave == hoy) Lienzo.naranjaProfundo else Lienzo.tinta)
                    Box(Modifier.padding(top = 3.dp).size(4.dp).clip(RoundedCornerShape(2.dp)).background(if (n == 0) Color.Transparent else if (on) Lienzo.sobreOscuro else Lienzo.estudio))
                }
            }
        }
        if (clases.isEmpty()) Box(Modifier.fillMaxWidth().defaultMinSize(minHeight = Medida.toque).pulsable(0.98f) { abrir(ClaseAbierta(null, dia, "")) }, contentAlignment = Alignment.CenterStart) {
            Text("sin clases el ${LecturaHorario.nombre(dia)}. toca para añadir una.", style = Letra.detalle, color = Lienzo.tintaSecundaria)
        } else Column {
            clases.forEachIndexed { n, c ->
                val curso = dia == hoy && LecturaHorario.enCurso(c, ahora)
                Row(Modifier.fillMaxWidth().defaultMinSize(minHeight = Medida.toque).pulsable(0.98f) { abrir(ClaseAbierta(c, c.dia, c.hora)) }, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
                    Column(Modifier.width(ANCHO_HORA), horizontalAlignment = Alignment.End) {
                        Text(c.hora, style = Letra.hora, color = if (curso) Lienzo.naranjaProfundo else Lienzo.tinta)
                        if (c.fin.isNotEmpty()) Text(c.fin, style = Letra.hora, color = Lienzo.tintaSecundaria)
                    }
                    Box(Modifier.size(8.dp).clip(RoundedCornerShape(4.dp)).background(if (curso) Lienzo.naranja else Lienzo.estudio))
                    Column(Modifier.weight(1f)) {
                        Text(c.asignatura.ifEmpty { "clase." }, style = Letra.cuerpoFuerte, color = Lienzo.tinta, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        if (curso) Text("ahora.", style = Letra.pieFuerte, color = Lienzo.tinta)
                    }
                    Icono("derecha", Lienzo.tintaTerciaria, tamano = 12.dp)
                }
                LecturaHorario.hueco(c, clases.getOrNull(n + 1), tipica)?.let { h ->
                    Row(Modifier.fillMaxWidth().defaultMinSize(minHeight = Medida.toque).pulsable(0.98f) { abrir(ClaseAbierta(null, dia, h)) }, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
                        Text(h, style = Letra.hora, color = Lienzo.tintaTerciaria, textAlign = TextAlign.End, modifier = Modifier.width(ANCHO_HORA))
                        Box(Modifier.weight(1f).height(30.dp).border(1.dp, Lienzo.filoFuerte, RoundedCornerShape(Medida.radioIcono)).padding(horizontal = Medida.s), contentAlignment = Alignment.CenterStart) {
                            Text("+ clase a esta hora.", style = Letra.pie, color = Lienzo.tintaSecundaria)
                        }
                    }
                }
            }
        }
    }
}

private val ANCHO_HORA = 48.dp

@Composable
private fun HorarioVacio(empezar: () -> Unit) {
    Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
        Text("aún no tienes horario.", style = Letra.tituloTarjeta, color = Lienzo.tinta)
        Text("elige el día, la hora a la que empieza y la asignatura. la hora de fin es opcional; después, toca el hueco de debajo para la siguiente.", style = Letra.detalle, color = Lienzo.tintaSecundaria)
        BotonCapsula("+ primera clase.", TonoCapsula.NARANJA, alTocar = empezar)
    }
}
