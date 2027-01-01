package es.appbitacora.app.pantallas.empleo

import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.CabeceraPagina
import es.appbitacora.app.diseno.CampoTexto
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
import es.appbitacora.app.diseno.TonoIcono
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.diseno.tarjetaOscura
import es.appbitacora.app.diseno.ElegirHora
import es.appbitacora.app.diseno.Interruptor
import es.appbitacora.app.diseno.TonoChip
import es.appbitacora.app.datos.CitaLaboral
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.FichaEmpleo
import es.appbitacora.app.datos.Ids
import es.appbitacora.app.datos.LecturaColecciones
import es.appbitacora.app.datos.LecturaEmpleo
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionEmpleo
import es.appbitacora.app.datos.OperacionEvento
import es.appbitacora.app.datos.VistaEmpleo
import es.appbitacora.app.pantallas.HojaEditor
import es.appbitacora.app.pantallas.guardados.Mas
import es.appbitacora.app.pantallas.guardados.cifras
import es.appbitacora.app.pantallas.guardados.conPunto
import es.appbitacora.app.pantallas.guardados.margenes
import es.appbitacora.app.pantallas.recordarAhora
import java.time.LocalDate


private sealed class HojaEmpleo {
    class Cita(val c: CitaLaboral, val nueva: Boolean) : HojaEmpleo()
    object Horario : HojaEmpleo()
    class Ficha(val f: FichaEmpleo, val nueva: Boolean) : HojaEmpleo()
}

private fun mesAnio(iso: String) = Fechas.desdeIso(iso)?.let { "${Fechas.meses[it.monthValue - 1].take(3)} ${it.year}" } ?: ""
private fun dias(n: Int) = if (n == 1) "1 día" else "$n días"
private fun sinPunto(l: List<Pair<String, String>>, k: String) = if (k.isEmpty()) "" else l.firstOrNull { it.first == k }?.second?.removeSuffix(".") ?: ""

// EmpleoView.swift: el empleo actual con su horario de hoy, la semana, las citas del trabajo y la trayectoria.
@Composable
fun EmpleoPantalla(doc: DocumentoBitacora, hacer: (Operacion) -> Unit, guardar: suspend (List<Operacion>) -> Boolean, abrirWeb: () -> Unit, volver: () -> Unit) {
    val ahora = recordarAhora()
    val hoy = ahora.toLocalDate()
    val v = remember(doc, hoy) { LecturaEmpleo.vista(doc, "$hoy") }
    var hoja by remember { mutableStateOf<HojaEmpleo?>(null) }
    var pasadas by rememberSaveable { mutableStateOf(false) }
    val nuevaCita = { hoja = HojaEmpleo.Cita(CitaLaboral(Ids.nuevo("lab"), "$hoy", "", "", "", "reunion", "", ""), true) }
    val nuevaFicha = { hoja = HojaEmpleo.Ficha(FichaEmpleo(Ids.nuevo("entry", letras = 6), mapOf("cotizationType" to "general")), true) }
    val (viejas, proximas) = v.citas.partition { it.fecha < "$hoy" }

    LazyColumn(Modifier.fillMaxSize(), contentPadding = margenes, verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
        item { CabeceraPagina("empleo.", if (proximas.isEmpty()) "nada a la vista." else if (proximas.size == 1) "1 cita por venir." else "${proximas.size} citas por venir.", volver) { Mas("nueva cita de trabajo", nuevaCita) } }
        val actual = v.fichas.firstOrNull { it.activo("$hoy") }
        item(key = "actual") {
            if (actual != null) Actual(actual, v, hoy) { hoja = HojaEmpleo.Ficha(actual, false) }
            else Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
                EstadoVacio(if (v.fichas.isEmpty()) "¿dónde trabajas? apúntalo y verás aquí tu día." else "ahora no tienes un empleo actual.", "empleo")
                BotonCapsula("nuevo empleo.") { nuevaFicha() }
            }
        }
        item(key = "r-semana") { EtiquetaSeccion("semana.", "cambiar horario." to { hoja = HojaEmpleo.Horario }) }
        item(key = "semana") {
            Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
                if (v.horario.isEmpty()) EstadoVacio("todavía no has puesto tu horario.", "empleo") else Semana(v, Fechas.diaJs(hoy))
                Separador()
                Interruptor("en el calendario principal.", "el horario y las citas salen en tu calendario.", v.enPrincipal) { hacer(OperacionEmpleo.EnPrincipal(it)) }
            }
        }
        item(key = "r-citas") { EtiquetaSeccion("citas.") }
        if (proximas.isEmpty()) item(key = "sin-citas") { Column(Modifier.tarjeta()) { EstadoVacio("reuniones, turnos y plazos de tu trabajo.", "empleo") } }
        items(proximas, key = { it.id }) { c -> TarjetaCita(c, hoy, false) { hoja = HojaEmpleo.Cita(c, false) } }
        if (viejas.isNotEmpty()) {
            item(key = "pasadas") { TarjetaPlegable("pasadas.", "${viejas.size}", pasadas, { pasadas = !pasadas }) {} }
            if (pasadas) items(viejas.reversed(), key = { it.id }) { c -> TarjetaCita(c, hoy, true) { hoja = HojaEmpleo.Cita(c, false) } }
        }
        if (v.fichas.isNotEmpty()) {
            item(key = "r-trayectoria") { EtiquetaSeccion("trayectoria.", "+ empleo." to { nuevaFicha() }) }
            item(key = "total") {
                val n = v.fichas.count { it.delInforme }
                Text("${dias(v.fichas.sumOf { it.dias("$hoy") })} trabajados en total" + (if (n == 0) ", estimados." else if (n == v.fichas.size) ", según tu informe." else ", $n de ${v.fichas.size} según tu informe."),
                    style = Letra.pie, color = Lienzo.tintaSecundaria, modifier = Modifier.padding(horizontal = Medida.xxs))
            }
            items(v.fichas, key = { it.id }) { f -> TarjetaFicha(f, "$hoy") { hoja = HojaEmpleo.Ficha(f, false) } }
        }
        item(key = "web") { Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) { Enlace("cv e importar la vida laboral, en la web.") { abrirWeb() } } }
    }
    when (val h = hoja) {
        is HojaEmpleo.Cita -> EditorCita(h.c, h.nueva, hoy, guardar) { hoja = null }
        HojaEmpleo.Horario -> EditorHorario(v.horario, guardar) { hoja = null }
        is HojaEmpleo.Ficha -> EditorFicha(h.f, h.nueva, hoy, guardar) { hoja = null }
        null -> Unit
    }
}

@Composable
private fun Actual(f: FichaEmpleo, v: VistaEmpleo, hoy: LocalDate, abrir: () -> Unit) {
    Column(Modifier.tarjetaOscura().pulsable(0.98f, alTocar = abrir), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
            IconoCuadrado("empleo", TonoIcono.TRANSLUCIDO)
            Text("empleo actual.", style = Letra.pieFuerte, color = Lienzo.sobreOscuroSuave, modifier = Modifier.weight(1f))
            Text(sinPunto(LecturaEmpleo.modalidades, f["modalidad"]), style = Letra.pie, color = Lienzo.sobreOscuroSuave)
        }
        Column {
            Text(conPunto(f["position"].ifEmpty { f.nombre }), style = Letra.titulo, color = Lienzo.sobreOscuro)
            if (f["position"].isNotEmpty()) Text(conPunto(f.nombre), style = Letra.detalle, color = Lienzo.sobreOscuroSuave)
        }
        Row {
            Column(Modifier.weight(1f)) {
                val desde = mesAnio(f["startDate"])
                if (desde.isNotEmpty()) {
                    Text("desde.", style = Letra.pieFuerte, color = Lienzo.sobreOscuroSuave)
                    Text(desde, style = Letra.cuerpoFuerte, color = Lienzo.sobreOscuro)
                    Text(dias(f.dias("$hoy")), style = Letra.pie, color = Lienzo.sobreOscuroSuave)
                }
            }
            if (v.horario.isNotEmpty()) Column(horizontalAlignment = Alignment.End) {
                val h = v.horario[Fechas.diaJs(hoy)]
                Text("hoy.", style = Letra.pieFuerte, color = Lienzo.sobreOscuroSuave)
                Text(if (h == null) "libre." else "${h.first} a ${h.second}", style = Letra.numero, color = if (h == null) Lienzo.sobreOscuro else Lienzo.naranja)
            }
        }
    }
}

/// Un renglón por día, con la barra en sus horas de verdad dentro de la franja de toda la semana.
@Composable
private fun Semana(v: VistaEmpleo, hoy: Int) {
    val tramos = v.horario.mapValues { (_, h) ->
        val a = LecturaEmpleo.minutos(h.first) ?: 0
        val b = LecturaEmpleo.minutos(h.second) ?: a
        a to if (b <= a) b + 24 * 60 else b
    }
    val desde = tramos.values.minOf { it.first }
    val hasta = tramos.values.maxOf { it.second }.coerceAtLeast(desde + 60)
    Column(verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
        LecturaEmpleo.dias.forEach { (d, nombre) ->
            val t = tramos[d]
            if (t == null && (d == 6 || d == 0)) return@forEach
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
                Text(nombre.take(3), style = if (d == hoy) Letra.pieFuerte else Letra.pie, color = if (d == hoy) Lienzo.tinta else Lienzo.tintaSecundaria, modifier = Modifier.width(34.dp))
                Row(Modifier.weight(1f).height(10.dp).clip(CircleShape).background(Lienzo.sutil)) {
                    if (t != null) {
                        val total = (hasta - desde).toFloat()
                        if (t.first > desde) Spacer(Modifier.weight((t.first - desde) / total))
                        Box(Modifier.weight((t.second - t.first) / total).fillMaxHeight().clip(CircleShape).background(if (d == hoy) Lienzo.naranja else Lienzo.oscuro))
                        if (t.second < hasta) Spacer(Modifier.weight((hasta - t.second) / total))
                    }
                }
                Text(v.horario[d]?.let { "${it.first} a ${it.second}" } ?: "libre", style = Letra.hora, color = if (d == hoy) Lienzo.tinta else Lienzo.tintaSecundaria, modifier = Modifier.width(92.dp))
            }
        }
    }
}

@Composable
private fun TarjetaCita(c: CitaLaboral, hoy: LocalDate, pasada: Boolean, abrir: () -> Unit) {
    val tipo = sinPunto(LecturaEmpleo.tipos, c.tipo)
    Row(Modifier.tarjeta().pulsable(0.98f, alTocar = abrir), horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
        Column(Modifier.width(48.dp)) {
            Text(c.ini.ifEmpty { "sin hora" }, style = Letra.hora, color = if (c.ini.isEmpty()) Lienzo.tintaTerciaria else Lienzo.tinta)
            if (c.fin.isNotEmpty()) Text(c.fin, style = Letra.hora, color = Lienzo.tintaTerciaria)
        }
        Column(Modifier.weight(1f)) {
            Text(conPunto(c.titulo.ifEmpty { tipo }), style = Letra.tituloTarjeta, color = if (pasada) Lienzo.tintaSecundaria else Lienzo.tinta, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Text(listOf(Fechas.desdeIso(c.fecha)?.let { Fechas.relativa(it, hoy) } ?: c.fecha, c.lugar).filter { it.isNotEmpty() }.joinToString(", "), style = Letra.pie, color = Lienzo.tintaSecundaria, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        Chip(tipo, if (c.fecha == "$hoy") TonoChip.NARANJA else TonoChip.SUTIL)
    }
}

@Composable
private fun TarjetaFicha(f: FichaEmpleo, hoy: String, abrir: () -> Unit) {
    val activo = f.activo(hoy)
    Row(Modifier.tarjeta().pulsable(0.98f, alTocar = abrir), horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
        IconoCuadrado("empleo", if (activo) TonoIcono.OSCURO else TonoIcono.CLARO)
        Column(Modifier.weight(1f)) {
            Text(conPunto(f.nombre), style = Letra.tituloTarjeta, color = Lienzo.tinta, maxLines = 2, overflow = TextOverflow.Ellipsis)
            if (f["position"].isNotEmpty()) Text(f["position"], style = Letra.detalle, color = Lienzo.tintaSecundaria, maxLines = 1, overflow = TextOverflow.Ellipsis)
            val desde = mesAnio(f["startDate"])
            val hasta = if (activo) "hoy" else mesAnio(f["endDate"])
            val pie = listOf(if (desde.isEmpty()) "" else "$desde a $hasta", sinPunto(LecturaEmpleo.modalidades, f["modalidad"]), if (activo) "" else f["motivoSalida"]).filter { it.isNotEmpty() }.joinToString(", ")
            if (pie.isNotEmpty()) Text(pie, style = Letra.pie, color = Lienzo.tintaSecundaria, maxLines = 2, overflow = TextOverflow.Ellipsis)
        }
        Column(horizontalAlignment = Alignment.End) {
            Chip(if (activo) "actual" else "terminado", if (activo) TonoChip.OSCURO else TonoChip.SUTIL)
            Text(dias(f.dias(hoy)), style = Letra.hora, color = Lienzo.tintaSecundaria)
        }
    }
}

@Composable
private fun FilaFecha(rotulo: String, valor: String, hoy: LocalDate, quitable: Boolean, poner: (String) -> Unit) {
    var elige by remember { mutableStateOf(false) }
    FilaValor(rotulo, Fechas.desdeIso(valor)?.let { "${it.dayOfMonth} ${Fechas.meses[it.monthValue - 1].take(3)} ${it.year}" } ?: "sin fecha.", if (valor.isEmpty() || !quitable) null else ({ poner("") })) { elige = true }
    if (elige) ElegirFecha(Fechas.desdeIso(valor) ?: hoy, { elige = false }) { elige = false; poner("$it") }
}

@Composable
private fun FilaHora(rotulo: String, valor: String, propuesta: String, quitar: (() -> Unit)?, poner: (String) -> Unit) {
    var elige by remember { mutableStateOf(false) }
    FilaValor(rotulo, valor.ifEmpty { "sin hora." }, quitar.takeIf { valor.isNotEmpty() }) { elige = true }
    if (elige) ElegirHora(valor.ifEmpty { propuesta }, { elige = false }) { elige = false; poner(it) }
}

@Composable
private fun EditorCita(c0: CitaLaboral, nueva: Boolean, hoy: LocalDate, guardar: suspend (List<Operacion>) -> Boolean, cerrar: () -> Unit) {
    val campos = { x: CitaLaboral -> mapOf("fecha" to x.fecha, "ini" to x.ini, "fin" to x.fin, "titulo" to x.titulo, "tipo" to x.tipo, "lugar" to x.lugar, "notas" to x.notas) }
    var c by remember { mutableStateOf(c0) }
    HojaEditor(if (nueva) "nueva cita." else "cita.", c != c0, c.titulo.isNotBlank() || c.tipo == "turno", if (nueva) null else "¿eliminar esta cita?" to OperacionEmpleo.BorrarCita(c0.id), {
        val antes = campos(c0)
        OperacionEmpleo.Cita(c0.id, nueva, if (nueva) campos(c) else campos(c).filter { (k, v) -> antes[k] != v })
    }, guardar, cerrar) {
        Segmento(LecturaEmpleo.tipos, c.tipo) { c = c.copy(tipo = it) }
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            CampoTexto(c.titulo, { c = c.copy(titulo = it) }, if (c.tipo == "turno") "qué, si quieres." else "qué.", estilo = Letra.tituloTarjeta)
            Separador()
            CampoTexto(c.lugar, { c = c.copy(lugar = it) }, "dónde.")
            Separador()
            CampoTexto(c.notas, { c = c.copy(notas = it) }, "notas.", lineas = 5)
        }
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            FilaFecha("cuándo.", c.fecha, hoy, false) { c = c.copy(fecha = it) }
            FilaHora("de.", c.ini, "09:00", { c = c.copy(ini = "", fin = "") }) { c = c.copy(ini = it) }
            if (c.ini.isNotEmpty()) FilaHora("a.", c.fin, c.ini, { c = c.copy(fin = "") }) { c = c.copy(fin = it) }
        }
    }
}

@Composable
private fun EditorHorario(antes: Map<Int, Pair<String, String>>, guardar: suspend (List<Operacion>) -> Boolean, cerrar: () -> Unit) {
    // openHorarioLaboral: sin horario guardado, propone de lunes a viernes de 9 a 17.
    var h by remember { mutableStateOf(antes.ifEmpty { (1..5).associateWith { "09:00" to "17:00" } }) }
    HojaEditor("horario laboral.", h != antes, true, null, {
        OperacionEmpleo.Horario((0..6).filter { h[it] != antes[it] }.associate { d -> "$d" to (h[d]?.let { "${it.first}|${it.second}" } ?: "") })
    }, guardar, cerrar) {
        LecturaEmpleo.dias.forEach { (d, nombre) ->
            Column(Modifier.tarjeta(relleno = Medida.s, radio = Medida.radioFila)) {
                val t = h[d]
                Interruptor("$nombre.", null, t != null) { si -> h = if (si) h + (d to (h.values.firstOrNull() ?: ("09:00" to "17:00"))) else h - d }
                if (t != null) {
                    FilaHora("entrada.", t.first, "09:00", null) { h = h + (d to (it to t.second)) }
                    FilaHora("salida.", t.second, "17:00", null) { h = h + (d to (t.first to it)) }
                }
            }
        }
        Text("los cambios puntuales, como una guardia, apúntalos como cita de tipo turno.", style = Letra.pie, color = Lienzo.tintaSecundaria)
    }
}

@Composable
private fun EditorFicha(f: FichaEmpleo, nueva: Boolean, hoy: LocalDate, guardar: suspend (List<Operacion>) -> Boolean, cerrar: () -> Unit) {
    val inicial = remember { f.campos + ("salary" to f["salary"].replace('.', ',')) }
    var c by remember { mutableStateOf(inicial) }
    val de = { k: String -> c[k] ?: "" }
    val poner = { k: String, v: String -> c = c + (k to v) }
    val cambios = c.filter { (k, v) -> v != (inicial[k] ?: "") }
    val sueldo = de("salary").isBlank() || LecturaColecciones.importe(de("salary")) != null
    HojaEditor(if (nueva) "nuevo empleo." else "empleo.", cambios.isNotEmpty(), (de("company").isNotBlank() || de("title").isNotBlank()) && sueldo,
        if (nueva) null else "¿eliminar este empleo?" to OperacionEvento.Borrar(f.id), { OperacionEmpleo.Ficha(f.id, nueva, cambios) }, guardar, cerrar) {
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            CampoTexto(de("company"), { poner("company", it) }, "empresa.", estilo = Letra.tituloTarjeta)
            Separador()
            CampoTexto(de("position"), { poner("position", it) }, "cargo.")
            Separador()
            CampoTexto(de("title"), { poner("title", it) }, "título, si no es la empresa.")
        }
        Chips(LecturaEmpleo.modalidades, de("modalidad")) { poner("modalidad", it) }
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            FilaFecha("empieza.", de("startDate"), hoy, true) { poner("startDate", it) }
            FilaFecha("acaba.", de("endDate"), hoy, true) { poner("endDate", it) }
            FilaHora("entrada.", de("startTime"), "09:00", { poner("startTime", "") }) { poner("startTime", it) }
            FilaHora("salida.", de("endTime"), "17:00", { poner("endTime", "") }) { poner("endTime", it) }
        }
        Column(Modifier.tarjeta(relleno = Medida.s), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
            EtiquetaSeccion("vida laboral.")
            Chips(LecturaEmpleo.cotizaciones, de("cotizationType").ifEmpty { "general" }) { poner("cotizationType", it) }
            CampoTexto(de("cotizedDays"), { t -> poner("cotizedDays", t.filter { it.isDigit() }.take(6)) }, "días cotizados, si los sabes.", teclado = cifras)
            Separador()
            CampoTexto(de("salary"), { poner("salary", it) }, "sueldo al mes, en euros.", teclado = cifras)
        }
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            CampoTexto(de("logros"), { poner("logros", it) }, "logros.", lineas = 5)
            Separador()
            CampoTexto(de("motivoSalida"), { poner("motivoSalida", it) }, "motivo de salida.")
            Separador()
            CampoTexto(de("notes"), { poner("notes", it) }, "notas.", lineas = 5)
        }
    }
}
