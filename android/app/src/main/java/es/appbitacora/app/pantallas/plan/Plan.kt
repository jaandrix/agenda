package es.appbitacora.app.pantallas.plan

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.LecturaCalendario
import es.appbitacora.app.datos.LecturaPlan
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionPlan
import es.appbitacora.app.datos.RecurrenteHoy
import es.appbitacora.app.datos.TareaPlan
import es.appbitacora.app.datos.VistaPlan
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.BotonRedondo
import es.appbitacora.app.diseno.CabeceraPagina
import es.appbitacora.app.diseno.Confirmar
import es.appbitacora.app.diseno.ElegirFecha
import es.appbitacora.app.diseno.Enlace
import es.appbitacora.app.diseno.EstadoVacio
import es.appbitacora.app.diseno.Icono
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.Segmento
import es.appbitacora.app.diseno.Separador
import es.appbitacora.app.diseno.TipoPunto
import es.appbitacora.app.diseno.TonoCapsula
import es.appbitacora.app.diseno.TonoRedondo
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.nucleo.EstadoSync
import es.appbitacora.app.pantallas.FilaTarea
import es.appbitacora.app.pantallas.OpcionMenu
import es.appbitacora.app.pantallas.TarjetaSemana
import es.appbitacora.app.pantallas.cuentaSub
import es.appbitacora.app.pantallas.recordarAhora
import java.time.LocalDate
import java.time.YearMonth

private class Grupo(val id: String, val titulo: String, val tareas: List<TareaPlan>)

// PlanView.swift: la semana, el día elegido repartido en «por hacer», «hechas» y «sin día», con lo arrastrado, los momentos
// del día y las recurrentes en tarjetas que se pliegan. La casilla marca, tocar abre y mantener pulsado mueve.
@Composable
fun PlanPantalla(doc: DocumentoBitacora, sync: EstadoSync, abrir: (TareaPlan) -> Unit, nueva: (LocalDate?) -> Unit,
                 recurrente: (RecurrenteHoy?) -> Unit, hacer: (Operacion) -> Unit) {
    val hoy = Fechas.diaLogico(recordarAhora().toInstant())
    var elegido by rememberSaveable { mutableStateOf<String?>(null) }
    val dia = elegido?.let { LocalDate.parse(it) } ?: hoy
    var segmento by rememberSaveable { mutableStateOf("porHacer") }
    // Lo marcado en esta visita se queda a la vista, tachado, hasta cambiar de día o de segmento.
    val recien = remember(dia, segmento) { mutableStateListOf<String>() }
    val plegadas = remember { mutableStateListOf<String>() }
    var todasSinDia by rememberSaveable { mutableStateOf(false) }
    var moviendo by remember { mutableStateOf<TareaPlan?>(null) }
    var borrando by remember { mutableStateOf<TareaPlan?>(null) }
    val v = remember(doc, dia, hoy) { LecturaPlan.vista(doc, dia, hoy) }
    val semana = remember(dia) { Fechas.semana(dia) }
    val puntos = remember(doc, semana, hoy) {
        val con = LecturaPlan.diasConTareas(doc, hoy)
        val meses = semana.map { YearMonth.from(it) }.distinct().associateWith { LecturaCalendario.mes(doc, it) }
        semana.associateWith { d ->
            val tipos = meses[YearMonth.from(d)]?.get(d).orEmpty().map { TipoPunto.de(it.tipo) }
            (tipos + if (d in con) listOf(TipoPunto.TAREA) else emptyList()).distinct().sortedBy { it.ordinal }
        }
    }

    fun marcar(t: TareaPlan) {
        if (t.hecha) recien.remove(t.id) else recien.add(t.id)
        hacer(Operacion.MarcarTarea(t.id, !t.hecha, System.currentTimeMillis()))
    }

    fun menu(t: TareaPlan, enSinDia: Boolean): (@Composable (cerrar: () -> Unit) -> Unit)? {
        if (t.deTrabajo) return null
        return { cerrar ->
            fun mover(d: LocalDate?) { cerrar(); hacer(OperacionPlan.MoverTarea(t.id, d?.toString())) }
            if (enSinDia || dia != hoy) OpcionMenu("pasar a hoy.") { mover(hoy) }
            if (!enSinDia && dia == hoy) OpcionMenu("pasar a mañana.") { mover(hoy.plusDays(1)) }
            if (!enSinDia) OpcionMenu("dejar sin día.") { mover(null) }
            OpcionMenu("mover a una fecha.") { cerrar(); moviendo = t }
            HorizontalDivider(color = Lienzo.filo)
            OperacionPlan.PRIORIDADES.forEach { p ->
                OpcionMenu("prioridad $p.", icono = if (t.prioridad == p) "hecho" else null) {
                    cerrar(); hacer(OperacionPlan.ParcharTarea(t.id, mapOf("prioridad" to if (t.prioridad == p) "" else p)))
                }
            }
            HorizontalDivider(color = Lienzo.filo)
            OpcionMenu("borrar.", Lienzo.negativo) { cerrar(); borrando = t }
        }
    }

    @Composable
    fun Filas(tareas: List<TareaPlan>, enSinDia: Boolean = false, planificada: Boolean = false) {
        tareas.forEachIndexed { i, t ->
            key(t.id) {
                if (i > 0) Sangrado()
                FilaTarea(t.titulo, t.hecha, hora = if (enSinDia || planificada) null else t.hora,
                    notas = if (planificada) t.dia?.let { "planificada " + Fechas.corta(it) } ?: "" else t.notas,
                    arrastrada = t.arrastrada, prioridad = t.prioridad, plazo = t.plazo(hoy), subtareas = cuentaSub(t),
                    abrir = { abrir(t) }, menu = if (planificada) null else menu(t, enSinDia)) { marcar(t) }
            }
        }
    }

    @Composable
    fun Tarjeta(id: String, titulo: String, detalle: String, contenido: @Composable () -> Unit) {
        val abierta = id !in plegadas
        Column(Modifier.tarjeta(relleno = Medida.xs)) {
            Row(Modifier.fillMaxWidth().defaultMinSize(minHeight = 36.dp).pulsable(0.99f) { if (abierta) plegadas.add(id) else plegadas.remove(id) }
                .padding(horizontal = Medida.xs), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
                Icono(if (abierta) "abajo" else "derecha", Lienzo.tintaTerciaria, tamano = 12.dp)
                Text(titulo, style = Letra.rotulo, color = Lienzo.tintaSecundaria, modifier = Modifier.weight(1f))
                Text(detalle, style = Letra.pieFuerte, color = Lienzo.tintaTerciaria)
            }
            if (abierta) contenido()
        }
    }

    @Composable
    fun Recurrentes(lista: List<RecurrenteHoy>) {
        Tarjeta("recurrentes", "recurrentes.", "${v.recurrentes.count { it.hecha }} de ${v.recurrentes.size}") {
            lista.forEachIndexed { i, r ->
                key(r.id) {
                    if (i > 0) Sangrado()
                    FilaTarea(r.texto, r.hecha, notas = textoAtrasada(r.atrasadaDesde), arrastrada = false, abrir = { recurrente(r) }) {
                        if (r.hecha) recien.remove(r.id) else recien.add(r.id)
                        hacer(OperacionPlan.MarcarRecurrente(r.id, hoy.toString(), !r.hecha, System.currentTimeMillis()))
                    }
                }
            }
        }
    }

    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = Medida.margen, end = Medida.margen, top = Medida.xs, bottom = Medida.reservaBarra + Medida.xl),
        verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas),
    ) {
        item(key = "cabecera") {
            CabeceraPagina("plan.", contexto(v, hoy, sync)) {
                BotonRedondo(if (segmento == "sinDia") "nueva tarea sin día" else "nueva tarea", TonoRedondo.OSCURO, alTocar = { nueva(if (segmento == "sinDia") null else dia) }) {
                    Icono("mas", it, tamano = 20.dp)
                }
            }
        }
        item(key = "semana") {
            TarjetaSemana(semana, dia, hoy, puntos, pasar = { n -> elegido = dia.plusDays(7L * n).toString() }) { d -> elegido = if (d == hoy) null else d.toString() }
        }
        item(key = "segmento") {
            Segmento(listOf("porHacer" to "por hacer", "hechas" to "hechas", "sinDia" to "sin día"), segmento) { segmento = it }
        }
        when (segmento) {
            "porHacer" -> {
                val grupos = grupos(v, recien)
                val rec = v.recurrentes.filter { !it.hecha || it.id in recien }
                if (grupos.isEmpty() && rec.isEmpty()) {
                    item(key = "vacio") { Invitacion(if (v.tareas.isEmpty()) "nada apuntado para este día." else "todo hecho.", "añadir tarea.") { nueva(dia) } }
                }
                if (v.vencenPronto.isNotEmpty()) item(key = "vencen") { Tarjeta("vencen", "vence pronto.", "${v.vencenPronto.size}") { Filas(v.vencenPronto, planificada = true) } }
                grupos.forEach { g -> item(key = g.id) { Tarjeta(g.id, g.titulo, "${g.tareas.count { !it.hecha }}") { Filas(g.tareas) } } }
                if (rec.isNotEmpty()) item(key = "recurrentes") { Recurrentes(rec) }
                if (dia == hoy) item(key = "nuevaRecurrente") { Enlace("+ tarea que se repite.") { recurrente(null) } }
            }
            "hechas" -> {
                val hechas = v.tareas.filter { it.hecha }
                val rec = v.recurrentes.filter { it.hecha }
                if (hechas.isEmpty() && rec.isEmpty()) item(key = "vacio") { Box(Modifier.tarjeta()) { EstadoVacio("aún no has marcado nada.") } }
                if (hechas.isNotEmpty()) item(key = "hechas") { Tarjeta("hechas", "hechas.", "${hechas.size}") { Filas(hechas) } }
                if (rec.isNotEmpty()) item(key = "recurrentes") { Recurrentes(rec) }
            }
            else -> {
                if (v.sinDia.isEmpty()) item(key = "vacio") { Invitacion("nada pendiente sin día.", "apuntar una.") { nueva(null) } }
                else item(key = "sinDia") {
                    Tarjeta("sinDia", "sin día.", "${v.sinDia.size}") {
                        Filas(if (todasSinDia) v.sinDia else v.sinDia.take(8), enSinDia = true)
                        if (v.sinDia.size > 8) Enlace(if (todasSinDia) "ver menos." else "ver todas.") { todasSinDia = !todasSinDia }
                    }
                }
            }
        }
    }

    moviendo?.let { t ->
        ElegirFecha(dia, { moviendo = null }) { d -> moviendo = null; hacer(OperacionPlan.MoverTarea(t.id, d.toString())) }
    }
    borrando?.let { t ->
        Confirmar("¿borrar «${t.titulo}»?", si = "borrar.", alCancelar = { borrando = null }) { borrando = null; hacer(OperacionPlan.BorrarTarea(t.id)) }
    }
}

@Composable
private fun Sangrado() = Box(Modifier.padding(start = Medida.toque)) { Separador() }

@Composable
private fun Invitacion(texto: String, boton: String, tocar: () -> Unit) {
    Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
        EstadoVacio(texto)
        BotonCapsula(boton, TonoCapsula.CLARO, ancho = true, alTocar = tocar)
    }
}

private fun grupos(v: VistaPlan, recien: List<String>): List<Grupo> {
    fun ordenar(l: List<TareaPlan>) = l.filter { !it.hecha } + l.filter { it.hecha }
    val visibles = v.tareas.filter { !it.hecha || it.id in recien }
    val (de, resto) = visibles.partition { it.arrastrada }
    val r = mutableListOf<Grupo>()
    if (de.isNotEmpty()) r.add(Grupo("arrastradas", "de otros días.", ordenar(de)))
    for ((id, titulo) in listOf("sinHora" to "sin hora.", "manana" to "por la mañana.", "tarde" to "por la tarde.", "noche" to "por la noche.")) {
        val l = resto.filter { momento(it.hora) == id }
        if (l.isNotEmpty()) r.add(Grupo(id, titulo, ordenar(l)))
    }
    return r
}

private fun momento(hora: String?): String = when (hora?.substringBefore(":")?.toIntOrNull()) {
    null -> "sinHora"
    in 4..13 -> "manana"
    in 14..19 -> "tarde"
    else -> "noche"
}

private fun contexto(v: VistaPlan, hoy: LocalDate, sync: EstadoSync): String {
    val hechas = v.tareas.count { it.hecha }
    return listOfNotNull(
        Fechas.relativa(v.dia, hoy), "${v.tareas.size - hechas} por hacer", if (hechas == 1) "1 hecha" else "$hechas hechas",
        if (sync.sinRed) "sin conexión" else if (sync.error != null) "sin sincronizar" else null,
        if (sync.error != null && sync.pendientes > 0) "${sync.pendientes} por subir" else null,
    ).joinToString(", ") + "."
}

internal fun textoAtrasada(iso: String?): String {
    val d = Fechas.desdeIso(iso) ?: return ""
    return "pendiente desde el ${Fechas.diasLargos[d.dayOfWeek.value - 1].take(3)} ${d.dayOfMonth}"
}
