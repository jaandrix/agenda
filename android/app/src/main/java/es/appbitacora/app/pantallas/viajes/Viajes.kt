package es.appbitacora.app.pantallas.viajes

import androidx.activity.compose.BackHandler
import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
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
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import es.appbitacora.app.datos.Dinero
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.GeoDestino
import es.appbitacora.app.datos.Ids
import es.appbitacora.app.datos.ItemItinerario
import es.appbitacora.app.datos.LecturaViajes
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionEvento
import es.appbitacora.app.datos.OperacionViaje
import es.appbitacora.app.datos.ReservaViaje
import es.appbitacora.app.datos.Viaje
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.BotonRedondo
import es.appbitacora.app.diseno.CabeceraPagina
import es.appbitacora.app.diseno.CampoTexto
import es.appbitacora.app.diseno.CasillaMarcar
import es.appbitacora.app.diseno.Chip
import es.appbitacora.app.diseno.Chips
import es.appbitacora.app.diseno.Confirmar
import es.appbitacora.app.diseno.ElegirFecha
import es.appbitacora.app.diseno.ElegirHora
import es.appbitacora.app.diseno.Enlace
import es.appbitacora.app.diseno.EstadoVacio
import es.appbitacora.app.diseno.EtiquetaSeccion
import es.appbitacora.app.diseno.FilaValor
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
import es.appbitacora.app.diseno.TonoRedondo
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.diseno.tarjetaOscura
import es.appbitacora.app.nucleo.DatosDestino
import es.appbitacora.app.nucleo.Destino
import es.appbitacora.app.pantallas.HojaEditor
import es.appbitacora.app.pantallas.finanzas.Bloque
import es.appbitacora.app.pantallas.finanzas.FilaDato
import es.appbitacora.app.pantallas.recordarAhora
import java.math.BigDecimal
import java.math.RoundingMode
import java.time.LocalDate

/// Lo que Viajes pide fuera.
class ServicioViajes(val destino: Destino, val hacer: (Operacion) -> Unit, val guardar: suspend (List<Operacion>) -> Boolean, val mapa: (String) -> Unit)

private val margenes: PaddingValues @Composable get() = PaddingValues(start = Medida.margen, end = Medida.margen, top = Medida.xs, bottom = Medida.reservaBarra + Medida.xl)

private fun detalle(v: Viaje, hoy: LocalDate) = listOf(v.destino.lowercase(), v.fechas(hoy)).filter { it.isNotEmpty() }.joinToString(", ") + "."

// ViajesView.swift: el más cercano con su cuenta atrás, los demás debajo, los pasados y los sitios que ver.
@Composable
fun ViajesPantalla(doc: DocumentoBitacora, s: ServicioViajes, oculto: Boolean, volver: () -> Unit) {
    val hoy = recordarAhora().toLocalDate()
    val todos = remember(doc) { LecturaViajes.viajes(doc) }
    var abierto by rememberSaveable { mutableStateOf<String?>(null) }
    var pestana by rememberSaveable { mutableStateOf("proximos") }
    var nuevo by remember { mutableStateOf(false) }
    val v = todos.firstOrNull { it.id == abierto }
    if (v != null) {
        BackHandler { abierto = null }
        FichaViaje(v, hoy, s, oculto) { abierto = null }
        return
    }
    val activos = LecturaViajes.activos(todos, "$hoy")
    val pasados = LecturaViajes.completados(todos, "$hoy")
    val conLugares = (activos + pasados).filter { it.lugares.isNotEmpty() }
    val pestanas = listOfNotNull("proximos" to "próximos.", if (pasados.isEmpty()) null else "pasados" to "pasados.", if (conLugares.isEmpty()) null else "lugares" to "lugares.")
    val activa = pestana.takeIf { p -> pestanas.any { it.first == p } } ?: "proximos"

    LazyColumn(Modifier.fillMaxSize(), contentPadding = margenes, verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
        item {
            CabeceraPagina("viajes.", if (activos.isEmpty()) "nada a la vista." else if (activos.size == 1) "1 próximo." else "${activos.size} próximos.", volver) {
                BotonRedondo("nuevo viaje", TonoRedondo.OSCURO, alTocar = { nuevo = true }) { Icono("mas", it, tamano = 18.dp) }
            }
        }
        if (pestanas.size > 1) item { Segmento(pestanas, activa) { pestana = it } }
        when (activa) {
            "pasados" -> items(pasados, key = { it.id }) { TarjetaViaje(it, hoy, true) { abierto = it.id } }
            "lugares" -> items(conLugares, key = { it.id }) { x ->
                Bloque(x.nombre.dropLast(1) + ", ${x.lugares.count { it.visitado }} de ${x.lugares.size}.") { Lugares(x, s) }
            }
            else -> {
                val primero = activos.firstOrNull()
                if (primero == null) item { Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
                    EstadoVacio("ningún viaje a la vista. planea el siguiente.", "viajes")
                    BotonCapsula("nuevo viaje.") { nuevo = true }
                } }
                else item(key = primero.id) { Destacado(primero, hoy) { abierto = primero.id } }
                if (activos.size > 1) item(key = "despues") { EtiquetaSeccion("después.") }
                items(activos.drop(1), key = { it.id }) { TarjetaViaje(it, hoy, false) { abierto = it.id } }
            }
        }
    }
    if (nuevo) EditorViaje(null, hoy, s) { nuevo = false }
}

@Composable
private fun Destacado(v: Viaje, hoy: LocalDate, abrir: () -> Unit) {
    Column(Modifier.tarjetaOscura().pulsable(0.98f, alTocar = abrir), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
        Text(if (v.estado("$hoy") == "en curso") "de viaje." else "el próximo.", style = Letra.pieFuerte, color = Lienzo.sobreOscuroSuave)
        Text(v.cuentaAtras(hoy), style = Letra.titulo, color = Lienzo.sobreOscuro)
        Text(v.nombre, style = Letra.tituloTarjeta, color = Lienzo.sobreOscuro, maxLines = 2, overflow = TextOverflow.Ellipsis)
        Text(detalle(v, hoy), style = Letra.pie, color = Lienzo.sobreOscuroSuave)
        Reservado(v, TonoChip.BLANCO)
    }
}

@Composable
private fun Reservado(v: Viaje, tono: TonoChip) {
    val l = LecturaViajes.reservado(v)
    if (l.isNotEmpty()) Row(horizontalArrangement = Arrangement.spacedBy(Medida.xs)) { l.take(4).forEach { Chip(it, tono) } }
}

@Composable
private fun TarjetaViaje(v: Viaje, hoy: LocalDate, apagada: Boolean, abrir: () -> Unit) {
    val enCurso = v.estado("$hoy") == "en curso"
    Row(Modifier.tarjeta(relleno = Medida.s).pulsable(0.98f, alTocar = abrir), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
        IconoCuadrado("viajes", if (enCurso) TonoIcono.OSCURO else TonoIcono.CLARO)
        Column(Modifier.weight(1f)) {
            Text(v.nombre, style = Letra.tituloTarjeta, color = if (apagada) Lienzo.tintaSecundaria else Lienzo.tinta, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Text(detalle(v, hoy), style = Letra.pie, color = Lienzo.tintaSecundaria, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        if (v.inicio.isNotEmpty()) Chip(v.cuentaAtras(hoy), if (enCurso) TonoChip.NARANJA else TonoChip.SUTIL)
    }
}

@Composable
private fun CampoAlta(pista: String, boton: String, enviar: (String) -> Unit) {
    var t by rememberSaveable(pista) { mutableStateOf("") }
    val mandar = { if (t.isNotBlank()) { enviar(t.trim()); t = "" } }
    Row(verticalAlignment = Alignment.CenterVertically) {
        CampoTexto(t, { t = it }, pista, Modifier.weight(1f), acciones = KeyboardActions(onDone = { mandar() }),
            teclado = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences, imeAction = ImeAction.Done))
        if (t.isNotBlank()) Enlace(boton, Lienzo.naranjaProfundo) { mandar() }
    }
}

@Composable
private fun FilaMarca(texto: String, hecho: Boolean, tachar: Boolean, quitar: (() -> Unit)?, marcar: () -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        CasillaMarcar(hecho, texto, marcar)
        Text(texto, style = Letra.cuerpo, color = if (hecho) Lienzo.tintaTerciaria else Lienzo.tinta, textDecoration = if (hecho && tachar) TextDecoration.LineThrough else null, modifier = Modifier.weight(1f))
        if (quitar != null) Enlace("quitar.", Lienzo.tintaTerciaria, quitar)
    }
}

@Composable
private fun Lugares(v: Viaje, s: ServicioViajes, quitar: Boolean = false) = Column {
    v.lugares.forEach { l ->
        FilaMarca(l.nombre, l.visitado, false, if (quitar) ({ s.hacer(OperacionViaje.Quitar(v.id, "places", l.id)) }) else null) { s.hacer(OperacionViaje.Visitado(v.id, l.id, !l.visitado)) }
    }
}

private sealed class Editando {
    object Ficha : Editando()
    class Paso(val item: ItemItinerario?) : Editando()
    class Reserva(val lista: String, val r: ReservaViaje?) : Editando()
}

@Composable
private fun FichaViaje(v: Viaje, hoy: LocalDate, s: ServicioViajes, oculto: Boolean, volver: () -> Unit) {
    var parte by rememberSaveable { mutableStateOf("itinerario") }
    var editando by remember { mutableStateOf<Editando?>(null) }
    var lista by remember { mutableStateOf<Pair<String, String>?>(null) }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = margenes, verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
        item { CabeceraPagina(v.nombre, detalle(v, hoy), volver) { Enlace("editar.") { editando = Editando.Ficha } } }
        item(key = "resumen") {
            Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
                Text(v.cuentaAtras(hoy), style = Letra.tituloTarjeta, color = Lienzo.tinta)
                Reservado(v, TonoChip.SUTIL)
                if (v.companeros.isNotBlank()) Text("con ${v.companeros.trim().removeSuffix(".")}.", style = Letra.detalle, color = Lienzo.tintaSecundaria)
                if (v.notas.isNotBlank()) Text(v.notas.trim(), style = Letra.cuerpo, color = Lienzo.tinta)
            }
        }
        item(key = "partes") {
            Chips(listOf("itinerario" to "itinerario.", "reservas" to "reservas.", "lugares" to "lugares.", "listas" to "listas.", "destino" to "destino.", "gastos" to "gastos."), parte) { parte = it }
        }
        when (parte) {
            "reservas" -> reservas(v, { l, r -> editando = Editando.Reserva(l, r) })
            "lugares" -> item(key = "lugares") { Column(Modifier.tarjeta(relleno = Medida.s).animateContentSize()) {
                Lugares(v, s, quitar = true)
                CampoAlta("un sitio que ver.", "añadir.") { s.hacer(OperacionViaje.Poner(v.id, "places", Ids.nuevo("place"), true, mapOf("nombre" to it))) }
            } }
            "listas" -> {
                items(v.listas, key = { it.id }) { l ->
                    Column(Modifier.tarjeta(relleno = Medida.s).animateContentSize()) {
                        EtiquetaSeccion("${l.nombre.lowercase().removeSuffix(".")}, ${l.items.count { it.hecho }} de ${l.items.size}.", "eliminar." to { lista = l.id to l.nombre })
                        l.items.forEach { i ->
                            FilaMarca(i.texto, i.hecho, true, { s.hacer(OperacionViaje.ItemLista(v.id, l.id, i.id, quitar = true)) }) { s.hacer(OperacionViaje.ItemLista(v.id, l.id, i.id, hecho = !i.hecho)) }
                        }
                        CampoAlta("añadir a ${l.nombre.lowercase()}.", "añadir.") { s.hacer(OperacionViaje.ItemLista(v.id, l.id, Ids.nuevo("item"), it)) }
                    }
                }
                item(key = "nueva") { Column(Modifier.tarjeta(relleno = Medida.s)) {
                    CampoAlta("nueva lista, como qué llevar.", "crear.") { s.hacer(OperacionViaje.Poner(v.id, "listas", Ids.nuevo("lista"), true, mapOf("nombre" to it))) }
                } }
            }
            "destino" -> item(key = "destino") { DestinoViaje(v, hoy, s) }
            "gastos" -> item(key = "gastos") { Gastos(v, hoy, oculto) }
            else -> {
                if (v.itinerario.isEmpty()) item(key = "vacio") { Column(Modifier.tarjeta()) { EstadoVacio("qué vais a hacer cada día, con su hora y su sitio.", "viajes") } }
                items(LecturaViajes.porDia(v.itinerario), key = { "dia-${it.first}" }) { (dia, l) ->
                    Bloque(Fechas.desdeIso(dia)?.let { Fechas.corta(it) + "." } ?: "sin día.") {
                        l.forEachIndexed { i, x ->
                            if (i > 0) Separador()
                            Row(Modifier.fillMaxWidth().pulsable(0.98f) { editando = Editando.Paso(x) }.padding(vertical = Medida.xs), horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
                                Text(x.hora, style = Letra.hora, color = Lienzo.tinta, modifier = Modifier.width(46.dp))
                                Column(Modifier.weight(1f)) {
                                    Text(x.titulo, style = Letra.cuerpoFuerte, color = Lienzo.tinta)
                                    val pie = listOf(x.lugar, x.notas).filter { it.isNotBlank() }.joinToString(". ")
                                    if (pie.isNotEmpty()) Text(pie, style = Letra.pie, color = Lienzo.tintaSecundaria)
                                }
                                if (x.lugar.isNotBlank()) Enlace("mapa.", Lienzo.tintaSecundaria) { s.mapa(listOf(x.lugar, v.destino).filter { it.isNotBlank() }.joinToString(", ")) }
                            }
                        }
                    }
                }
                item(key = "nuevo-paso") { BotonCapsula("+ al itinerario.", TonoCapsula.CLARO, ancho = true) { editando = Editando.Paso(null) } }
            }
        }
    }

    val cerrar = { editando = null }
    when (val e = editando) {
        Editando.Ficha -> EditorViaje(v, hoy, s, cerrar)
        is Editando.Paso -> EditorPaso(v, e.item, hoy, s, cerrar)
        is Editando.Reserva -> EditorReserva(v, e.lista, e.r, hoy, s, cerrar)
        null -> Unit
    }
    lista?.let { (id, nombre) ->
        Confirmar("¿eliminar la lista ${nombre.lowercase()}?", si = "eliminar.", alCancelar = { lista = null }) { lista = null; s.hacer(OperacionViaje.Quitar(v.id, "listas", id)) }
    }
}

private fun LazyListScope.reservas(v: Viaje, editar: (String, ReservaViaje?) -> Unit) {
    if (v.transportes.isEmpty() && v.alojamientos.isEmpty()) item(key = "sin-reservas") { Column(Modifier.tarjeta()) { EstadoVacio("vuelos, trenes y alojamiento, con su localizador a mano.", "viajes") } }
    items(v.transportes, key = { "tr-${it.id}" }) { r ->
        TarjetaReserva("${r["origen"].ifEmpty { "?" }} a ${r["destino"].ifEmpty { "?" }}", LecturaViajes.clase(r["tipo"]), r["notas"],
            listOf("compañía." to r["compania"], "número." to r["numero"], "salida." to LecturaViajes.fechaHora(r["salida"]), "llegada." to LecturaViajes.fechaHora(r["llegada"]), "reserva." to r["reserva"], "asiento." to r["asiento"])) { editar("transportes", r) }
    }
    items(v.alojamientos, key = { "al-${it.id}" }) { r ->
        TarjetaReserva(r["nombre"].ifEmpty { "alojamiento" }, "hotel", r["notas"],
            listOf("dirección." to r["direccion"], "entrada." to LecturaViajes.fechaHora(r["entrada"]), "salida." to LecturaViajes.fechaHora(r["salida"]), "reserva." to r["reserva"])) { editar("alojamientos", r) }
    }
    item(key = "nuevas") {
        Row(horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
            BotonCapsula("+ transporte.", TonoCapsula.CLARO) { editar("transportes", null) }
            BotonCapsula("+ alojamiento.", TonoCapsula.CLARO) { editar("alojamientos", null) }
        }
    }
}

@Composable
private fun TarjetaReserva(titulo: String, clase: String, notas: String, datos: List<Pair<String, String>>, abrir: () -> Unit) {
    Column(Modifier.tarjeta().pulsable(0.98f, alTocar = abrir)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
            Text(titulo, style = Letra.tituloTarjeta, color = Lienzo.tinta, modifier = Modifier.weight(1f))
            Chip(clase)
        }
        datos.filter { it.second.isNotBlank() }.forEach { (k, x) -> Dato(k, x) }
        if (notas.isNotBlank()) Text(notas.trim(), style = Letra.pie, color = Lienzo.tintaSecundaria)
    }
}

// Como FilaDato, pero lo largo (una dirección, una hora con su diferencia) sigue en otro renglón.
@Composable
private fun Dato(rotulo: String, valor: String) {
    Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
        Text(rotulo, style = Letra.detalle, color = Lienzo.tintaSecundaria, modifier = Modifier.width(92.dp))
        Text(valor, style = Letra.cuerpo, color = Lienzo.tinta, modifier = Modifier.weight(1f))
    }
}

@Composable
private fun Gastos(v: Viaje, hoy: LocalDate, oculto: Boolean) {
    fun euros(n: BigDecimal) = if (oculto) "•••" else Dinero.formato(n)
    if (v.gastos.isEmpty() && v.aMano.signum() == 0) {
        Column(Modifier.tarjeta()) { EstadoVacio("en finanzas, marca los gastos de estos días como «gasto de viaje.» y aparecerán aquí.", "finanzas") }
        return
    }
    Bloque("gastado en el viaje.") {
        Text(euros(v.total), style = Letra.titulo, color = Lienzo.tinta)
        v.dias?.let { if (it > 1) Text("${euros(v.total.divide(BigDecimal(it), 2, RoundingMode.HALF_UP))} al día.", style = Letra.pie, color = Lienzo.tintaSecundaria) }
        v.gastos.forEach { g -> Separador(); FilaDato(g.nota.ifBlank { "gasto" } + ", " + LecturaViajes.corta(g.fecha, hoy), euros(g.importe)) }
        if (v.aMano.signum() != 0) { Separador(); FilaDato("apuntados a mano en el viaje.", euros(v.aMano)) }
    }
}

@Composable
private fun DestinoViaje(v: Viaje, hoy: LocalDate, s: ServicioViajes) {
    var datos by remember(v.id, v.destino) { mutableStateOf<DatosDestino?>(null) }
    var buscando by remember(v.id, v.destino) { mutableStateOf(true) }
    var importe by rememberSaveable { mutableStateOf("") }
    val ahora = recordarAhora()
    LaunchedEffect(v.destino, v.inicio, v.fin, v.geo) { buscando = true; datos = s.destino.datos(v, hoy) ?: datos; buscando = false }
    val d = datos
    if (d == null) {
        Column(Modifier.tarjeta()) { EstadoVacio(if (v.destino.isBlank()) "ponle un destino al viaje y aquí tendrás el tiempo, la hora, la moneda y los enchufes de allí." else if (buscando) "buscando el destino…"
            else "no encuentro ${v.destino}. mira la conexión o prueba a escribir solo la ciudad.", "viajes") }
        return
    }
    Column(verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
        Bloque(listOf(d.geo.nombre, d.geo.paisNombre).filter { it.isNotEmpty() }.joinToString(", ").lowercase() + ".") {
            d.geo.hora(ahora.toInstant())?.let { Text("allí son las $it", style = Letra.cuerpo, color = Lienzo.tinta) }
            Enlace("ver en el mapa.") { s.mapa(v.destino) }
        }
        if (v.fin.ifEmpty { v.inicio.ifEmpty { "$hoy" } } >= "$hoy") Bloque("el tiempo.") {
            val h = d.historico
            if (d.dias.isNotEmpty()) d.dias.forEach { x ->
                Row(Modifier.fillMaxWidth().padding(vertical = 2.dp), horizontalArrangement = Arrangement.spacedBy(Medida.s), verticalAlignment = Alignment.CenterVertically) {
                    Text(LecturaViajes.diaCorto(x.fecha), style = Letra.pie, color = Lienzo.tintaSecundaria, modifier = Modifier.width(52.dp))
                    Text(GeoDestino.tiempo(x.codigo), style = Letra.detalle, color = Lienzo.tinta, modifier = Modifier.weight(1f))
                    if ((x.lluvia ?: 0) >= 40) Text("lluvia ${x.lluvia} %", style = Letra.pie, color = Lienzo.tintaSecundaria)
                    Text("${x.min}° a ${x.max}°", style = Letra.numero, color = Lienzo.tinta)
                }
            } else if (h != null) Text("el año pasado, esos mismos días: entre ${h.min}° y ${h.max}° de media" + (if (h.lluvia > 0) ", y llovió ${h.lluvia} de ${h.dias} días." else ", sin lluvia.") + " la previsión llega dos semanas antes.",
                style = Letra.detalle, color = Lienzo.tintaSecundaria)
            else Text("no se pudo mirar el tiempo.", style = Letra.detalle, color = Lienzo.tintaSecundaria)
        }
        val info = d.geo.info
        if (info != null) Bloque("el dinero.") {
            val c = d.cambio
            if (info.first == "EUR") Text("se paga en euros.", style = Letra.cuerpo, color = Lienzo.tinta)
            else if (c == null || c.signum() <= 0) Text("se paga en ${info.first}.", style = Letra.cuerpo, color = Lienzo.tinta)
            else {
                FilaDato("1 €", "${c.setScale(if (c < BigDecimal.TEN) 3 else 1, RoundingMode.HALF_UP).toPlainString().replace('.', ',')} ${info.first}")
                Row(verticalAlignment = Alignment.CenterVertically) {
                    CampoTexto(importe, { importe = it }, "importe en ${info.first}.", Modifier.weight(1f), teclado = KeyboardOptions(keyboardType = KeyboardType.Decimal))
                    val n = importe.trim().replace(',', '.').toBigDecimalOrNull()
                    if (n != null && n.signum() > 0) Text(Dinero.formato(n.divide(c, 2, RoundingMode.HALF_UP)), style = Letra.numero, color = Lienzo.tinta)
                }
            }
        }
        Bloque(if (info == null) "urgencias." else "enchufes y urgencias.") {
            if (info != null) Text(GeoDestino.enchufe(info.second), style = Letra.cuerpo, color = Lienzo.tinta)
            Dato("urgencias.", d.geo.urgencias)
        }
        Text("datos de open-meteo y del banco central europeo. los festivos de allí, en la web.", style = Letra.pie, color = Lienzo.tintaSecundaria)
    }
}

@Composable
private fun FilaFecha(rotulo: String, valor: String, hoy: LocalDate, sin: String = "sin fecha.", poner: (String) -> Unit) {
    var elige by remember { mutableStateOf(false) }
    FilaValor(rotulo, if (valor.isEmpty()) sin else LecturaViajes.diaCorto(valor) + " " + LecturaViajes.corta(valor, hoy).substringAfter(' '), if (valor.isEmpty()) null else ({ poner("") })) { elige = true }
    if (elige) ElegirFecha(Fechas.desdeIso(valor) ?: hoy, { elige = false }) { elige = false; poner("$it") }
}

/// «AAAA-MM-DDTHH:MM» sin zona, como el datetime-local de la web: primero el día y luego la hora.
@Composable
private fun FilaFechaHora(rotulo: String, valor: String, porDefecto: LocalDate, poner: (String) -> Unit) {
    var paso by remember { mutableStateOf(0) }
    var dia by remember { mutableStateOf(porDefecto) }
    FilaValor(rotulo, LecturaViajes.fechaHora(valor).ifEmpty { "sin fecha." }, if (valor.isEmpty()) null else ({ poner("") })) { paso = 1 }
    if (paso == 1) ElegirFecha(Fechas.desdeIso(valor.take(10)) ?: porDefecto, { paso = 0 }) { dia = it; paso = 2 }
    if (paso == 2) ElegirHora(valor.drop(11).take(5).ifEmpty { null }, { paso = 0 }) { paso = 0; poner("${dia}T$it") }
}

@Composable
private fun EditorViaje(v: Viaje?, hoy: LocalDate, s: ServicioViajes, cerrar: () -> Unit) {
    val id = remember { v?.id ?: Ids.nuevo("entry", letras = 6) }
    val inicial = remember { listOf(v?.titulo ?: "", v?.destino ?: "", v?.inicio ?: "", v?.fin ?: "", v?.companeros ?: "", v?.notas ?: "") }
    var c by remember { mutableStateOf(inicial) }
    fun poner(n: Int, x: String) { c = c.toMutableList().also { it[n] = x } }
    fun si(n: Int) = c[n].takeIf { v == null || it != inicial[n] }
    HojaEditor(if (v == null) "nuevo viaje." else "viaje.", c != inicial, c[0].isNotBlank() || c[1].isNotBlank(), if (v == null) null else "¿eliminar este viaje?" to OperacionEvento.Borrar(id), {
        OperacionViaje.Guardar(id, v == null, if (c[0].isBlank()) "Viaje a ${c[1].trim()}" else si(0), si(1), si(2), si(3), si(4), si(5))
    }, s.guardar, cerrar) {
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            CampoTexto(c[0], { poner(0, it) }, "título.", estilo = Letra.tituloTarjeta)
            Separador()
            CampoTexto(c[1], { poner(1, it) }, "a dónde.")
            Separador()
            CampoTexto(c[4], { poner(4, it) }, "con quién.")
        }
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            // La vuelta nunca queda antes de la ida.
            FilaFecha("ida.", c[2], hoy) { poner(2, it); if (it.isEmpty() || c[3].isNotEmpty() && c[3] < it) poner(3, it) }
            if (c[2].isNotEmpty()) { Separador(); FilaFecha("vuelta.", c[3], Fechas.desdeIso(c[2]) ?: hoy, "el mismo día.") { poner(3, if (it.isNotEmpty() && it < c[2]) c[2] else it) } }
        }
        Column(Modifier.tarjeta(relleno = Medida.s)) { CampoTexto(c[5], { poner(5, it) }, "notas.", lineas = 8) }
    }
}

@Composable
private fun EditorPaso(v: Viaje, x: ItemItinerario?, hoy: LocalDate, s: ServicioViajes, cerrar: () -> Unit) {
    val inicial = remember { x ?: ItemItinerario(Ids.nuevo("it"), if ("$hoy" in v.inicio..v.fin) "$hoy" else v.inicio, "", "", "", "") }
    var c by remember { mutableStateOf(inicial) }
    var hora by remember { mutableStateOf(false) }
    HojaEditor(if (x == null) "al itinerario." else "itinerario.", c != inicial, c.titulo.isNotBlank(), if (x == null) null else "¿quitarlo del itinerario?" to OperacionViaje.Quitar(v.id, "itinerario", x.id), {
        val todos = mapOf("titulo" to c.titulo, "dia" to c.dia, "hora" to c.hora, "lugar" to c.lugar, "notas" to c.notas)
        val antes = mapOf("titulo" to inicial.titulo, "dia" to inicial.dia, "hora" to inicial.hora, "lugar" to inicial.lugar, "notas" to inicial.notas)
        OperacionViaje.Poner(v.id, "itinerario", c.id, x == null, if (x == null) todos else todos.filter { (k, n) -> antes[k] != n })
    }, s.guardar, cerrar) {
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            CampoTexto(c.titulo, { c = c.copy(titulo = it) }, "qué vas a hacer.", estilo = Letra.tituloTarjeta, lineas = 3)
            Separador()
            CampoTexto(c.lugar, { c = c.copy(lugar = it) }, "lugar.")
            Separador()
            CampoTexto(c.notas, { c = c.copy(notas = it) }, "notas.", lineas = 5)
        }
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            FilaFecha("día.", c.dia, Fechas.desdeIso(v.inicio) ?: hoy, "sin día.") { c = c.copy(dia = it) }
            Separador()
            FilaValor("hora.", c.hora.ifEmpty { "sin hora." }, if (c.hora.isEmpty()) null else ({ c = c.copy(hora = "") })) { hora = true }
        }
        if (hora) ElegirHora(c.hora.ifEmpty { null }, { hora = false }) { hora = false; c = c.copy(hora = it) }
    }
}

@Composable
private fun EditorReserva(v: Viaje, lista: String, r: ReservaViaje?, hoy: LocalDate, s: ServicioViajes, cerrar: () -> Unit) {
    val transporte = lista == "transportes"
    val id = remember { r?.id ?: Ids.nuevo(if (transporte) "tr" else "al") }
    val inicial = remember { (r?.campos ?: emptyMap()).let { if (transporte && it["tipo"].isNullOrEmpty()) it + ("tipo" to "avion") else it }.filterValues { it.isNotEmpty() } }
    var c by remember { mutableStateOf(inicial) }
    val dia = Fechas.desdeIso(v.inicio) ?: hoy
    fun poner(k: String, x: String) { c = if (x.isEmpty()) c - k else c + (k to x) }
    val vale = if (transporte) !c["origen"].isNullOrBlank() || !c["destino"].isNullOrBlank() else !c["nombre"].isNullOrBlank()

    @Composable
    fun ColumnScope.campos(vararg l: Pair<String, String>) = l.forEachIndexed { i, (k, pista) ->
        if (i > 0) Separador()
        CampoTexto(c[k] ?: "", { poner(k, it) }, pista, lineas = if (k == "notas") 5 else 1)
    }
    HojaEditor(if (transporte) "transporte." else "alojamiento.", c != inicial, vale, if (r == null) null else "¿eliminar esta reserva?" to OperacionViaje.Quitar(v.id, lista, id), {
        // Lo que se ha vaciado viaja vacío: el resto de la reserva se queda.
        OperacionViaje.Poner(v.id, lista, id, r == null, if (r == null) c else (inicial.keys + c.keys).filter { inicial[it] != c[it] }.associateWith { c[it] ?: "" })
    }, s.guardar, cerrar) {
        if (transporte) {
            Chips(LecturaViajes.tipos, c["tipo"] ?: "otro") { poner("tipo", it) }
            Column(Modifier.tarjeta(relleno = Medida.s)) { campos("origen" to "desde dónde.", "destino" to "hasta dónde.", "compania" to "compañía.") }
            Column(Modifier.tarjeta(relleno = Medida.s)) {
                FilaFechaHora("salida.", c["salida"] ?: "", dia) { poner("salida", it) }
                Separador()
                FilaFechaHora("llegada.", c["llegada"] ?: "", Fechas.desdeIso(c["salida"]?.take(10)) ?: dia) { poner("llegada", it) }
            }
            Column(Modifier.tarjeta(relleno = Medida.s)) { campos("numero" to "número de vuelo o tren.", "reserva" to "localizador.", "asiento" to "asiento.", "notas" to "notas: terminal, equipaje, puerta.") }
        } else {
            Column(Modifier.tarjeta(relleno = Medida.s)) { campos("nombre" to "hotel, apartamento…", "direccion" to "dirección.") }
            Column(Modifier.tarjeta(relleno = Medida.s)) {
                FilaFechaHora("entrada.", c["entrada"] ?: "", dia) { poner("entrada", it) }
                Separador()
                FilaFechaHora("salida.", c["salida"] ?: "", Fechas.desdeIso(v.fin) ?: dia) { poner("salida", it) }
            }
            Column(Modifier.tarjeta(relleno = Medida.s)) { campos("reserva" to "número de confirmación.", "notas" to "notas: entrada, desayuno, contacto.") }
        }
    }
}
