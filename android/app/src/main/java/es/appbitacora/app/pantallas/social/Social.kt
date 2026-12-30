package es.appbitacora.app.pantallas.social

import android.content.ClipData
import android.content.ClipboardManager
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import es.appbitacora.app.datos.CuentasSocial
import es.appbitacora.app.datos.DatosSocial
import es.appbitacora.app.datos.EventoRecibido
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.GrupoSocial
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.texto
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.BotonRedondo
import es.appbitacora.app.diseno.CabeceraPagina
import es.appbitacora.app.diseno.CampoTexto
import es.appbitacora.app.diseno.Chip
import es.appbitacora.app.diseno.Confirmar
import es.appbitacora.app.diseno.Enlace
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
import es.appbitacora.app.diseno.TonoIcono
import es.appbitacora.app.diseno.TonoRedondo
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.diseno.tarjetaOscura
import es.appbitacora.app.nucleo.EstadoSocial
import es.appbitacora.app.pantallas.notas.compartir

// SocialView.swift: los gastos en grupo, lo que te comparten y tus amigos. «tu gente.», mandar un evento tuyo y compartir
// con un enlace, en la web.
@Composable
fun SocialPantalla(estado: EstadoSocial, avisar: (String) -> Unit, web: () -> Unit, volver: () -> Unit) {
    var grupo by rememberSaveable { mutableStateOf<String?>(null) }
    var pestana by rememberSaveable { mutableStateOf("gastos") }
    var nuevo by remember { mutableStateOf(false) }
    var eliminar by remember { mutableStateOf<Pair<String, String>?>(null) }
    val contexto = LocalContext.current
    LaunchedEffect(Unit) { estado.cargar() }
    val d = estado.datos
    val abierto = grupo?.let(estado::grupo)
    if (d != null && abierto != null) {
        BackHandler { grupo = null }
        GrupoPantalla(estado, d, abierto) { grupo = null }
        return
    }
    val recibidas = d?.solicitudes.orEmpty().filter { it.recibida }
    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = Medida.margen, end = Medida.margen, top = Medida.xs, bottom = Medida.reservaBarra + Medida.xl),
        verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas),
    ) {
        item { CabeceraPagina("social.", "tu gente y lo que compartís.", volver, if (d != null && pestana == "gastos") ({ BotonRedondo("nuevo grupo", TonoRedondo.OSCURO, alTocar = { nuevo = true }) { Icono("mas", it, tamano = 18.dp) } }) else null) }
        estado.error?.let { e -> item(key = "error") {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(e, style = Letra.detalle, color = Lienzo.tintaSecundaria, modifier = Modifier.weight(1f))
                Enlace("reintentar.") { estado.cargar(true) }
            }
        } }
        if (d == null) { if (estado.error == null) item { Text("cargando…", style = Letra.detalle, color = Lienzo.tintaSecundaria) } }
        else {
            if (d.grupos.isNotEmpty()) item(key = "resumen") { Resumen(d) }
            item(key = "pestanas") {
                fun con(t: String, n: Int) = if (n == 0) t else "$t $n"
                Segmento(listOf("gastos" to "gastos.", "eventos" to con("eventos.", d.eventos.size), "amigos" to con("amigos.", recibidas.size)), pestana) { pestana = it }
            }
            when (pestana) {
                "gastos" -> if (d.grupos.isEmpty()) item {
                    Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
                        EstadoVacio("un viaje, una cena, el piso: apuntad quién paga qué y bitácora echa las cuentas.", "social")
                        BotonCapsula("nuevo grupo.") { nuevo = true }
                    }
                } else items(d.grupos, key = { it.id }) { g -> FilaGrupo(g, d) { grupo = g.id } }
                "eventos" -> eventos(d, estado, web)
                else -> amigos(d, estado, avisar, { t -> contexto.getSystemService(ClipboardManager::class.java)?.setPrimaryClip(ClipData.newPlainText("código", t)); avisar("código copiado.") },
                    { compartir(contexto, "Mi código de amigo en Bitácora: $it") }) { id, n -> eliminar = id to n }
            }
        }
        item { Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) { Enlace("tu gente y compartir con un enlace, en la web.", Lienzo.tintaSecundaria, web) } }
    }
    if (nuevo && d != null) EditorGrupo(estado, d, null) { nuevo = false }
    eliminar?.let { (id, n) ->
        Confirmar("¿eliminar a $n?", "dejaréis de estar conectados en bitácora.", si = "eliminar.", alCancelar = { eliminar = null }) {
            eliminar = null
            estado.lanzar("no se pudo eliminar.") { it.eliminarAmigo(id) }
        }
    }
}

@Composable
private fun Resumen(d: DatosSocial) {
    val total = remember(d) { d.grupos.sumOf { CuentasSocial.totales(it, d.yo).saldo } }
    Column(Modifier.tarjetaOscura(), verticalArrangement = Arrangement.spacedBy(Medida.xxs)) {
        Text(if (total == 0) "estás en paz con todos." else if (total > 0) "te deben en total." else "debes en total.", style = Letra.detalle, color = Lienzo.sobreOscuroSuave)
        Text(CuentasSocial.dinero(kotlin.math.abs(total)), style = Letra.numeroGrande, color = Lienzo.sobreOscuro)
        Text(CuentasSocial.cuenta(d.grupos.size, "grupo", "grupos") + ".", style = Letra.pie, color = Lienzo.sobreOscuroSuave)
    }
}

@Composable
private fun FilaGrupo(g: GrupoSocial, d: DatosSocial, abrir: () -> Unit) {
    val t = remember(g, d.yo) { CuentasSocial.totales(g, d.yo) }
    Row(Modifier.pulsable(0.98f, alTocar = abrir).tarjeta(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
        IconoCuadrado("social", if (t.saldo != 0) TonoIcono.OSCURO else TonoIcono.CLARO)
        Column(Modifier.weight(1f)) {
            Text(g.nombre, style = Letra.cuerpoFuerte, color = Lienzo.tinta, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(g.miembros.joinToString(", ") { CuentasSocial.nombre(g, it.id, d) }, style = Letra.pie, color = Lienzo.tintaSecundaria, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        Column(horizontalAlignment = Alignment.End) {
            Text(CuentasSocial.textoSaldo(t.saldo), style = Letra.pieFuerte, color = tonoSaldo(t.saldo), textAlign = TextAlign.End)
            Text("${CuentasSocial.dinero(t.total)}, ${CuentasSocial.cuenta(g.gastos.count { it.tipo != "transferencia" }, "gasto", "gastos")}", style = Letra.pie, color = Lienzo.tintaSecundaria)
        }
    }
}

@Composable
internal fun tonoSaldo(c: Int) = if (c > 0) Lienzo.positivo else if (c < 0) Lienzo.negativo else Lienzo.tintaSecundaria

private fun LazyListScope.eventos(d: DatosSocial, estado: EstadoSocial, web: () -> Unit) {
    if (d.eventos.isEmpty()) item { Column(Modifier.tarjeta()) { EstadoVacio("nada pendiente. lo que te compartan tus amigos aparecerá aquí.", "eventos") } }
    items(d.eventos, key = { "ev" + it.id }) { Recibido(it, estado) }
    item { Enlace("para mandar un evento tuyo, compártelo desde la web.", Lienzo.tintaSecundaria, web) }
}

@Composable
private fun Recibido(e: EventoRecibido, estado: EstadoSocial) {
    val titulo = e.evento["title"].texto?.take(200) ?: "evento"
    val cuando = listOfNotNull(e.evento["date"].texto?.let { Fechas.desdeIso(it) }?.let(Fechas::corta), e.evento["time"].texto?.takeIf { Fechas.horaValida(it) }, e.evento["place"].texto?.take(200)?.ifBlank { null })
    Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.xxs)) {
        Text(e.de.lowercase() + ".", style = Letra.pieFuerte, color = Lienzo.tintaSecundaria)
        Text(titulo, style = Letra.tituloTarjeta, color = Lienzo.tinta)
        if (cuando.isNotEmpty()) Text(cuando.joinToString(", "), style = Letra.pie, color = Lienzo.tintaSecundaria)
        if (e.nota.isNotBlank()) Text("«${e.nota}»", style = Letra.detalle, color = Lienzo.tinta)
        Row(Modifier.padding(top = Medida.xs), horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
            BotonCapsula("añadir.", activo = !estado.ocupado) { estado.anadirEvento(e) }
            BotonCapsula("descartar.", TonoCapsula.CLARO, activo = !estado.ocupado) { estado.lanzar("no se pudo descartar.") { it.descartarEvento(e.id) } }
        }
    }
}

private fun LazyListScope.amigos(d: DatosSocial, estado: EstadoSocial, avisar: (String) -> Unit, copiar: (String) -> Unit, pasar: (String) -> Unit, eliminar: (String, String) -> Unit) {
    val recibidas = d.solicitudes.filter { it.recibida }
    val enviadas = d.solicitudes.filter { !it.recibida }
    if (recibidas.isNotEmpty()) item(key = "recibidas") {
        Bloque("quieren ser tus amigos.") {
            recibidas.forEachIndexed { n, s ->
                if (n > 0) Separador()
                Persona(s.nombre) {
                    BotonCapsula("aceptar.", activo = !estado.ocupado) { estado.lanzar("no se pudo procesar la solicitud.") { it.responder(s.id, true) } }
                    Enlace("rechazar.", Lienzo.tintaSecundaria) { estado.lanzar("no se pudo procesar la solicitud.") { it.responder(s.id, false) } }
                }
            }
        }
    }
    item(key = "codigo") {
        Bloque("tu código de amigo.") {
            val c = d.codigo
            if (c != null) Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
                Column(Modifier.weight(1f)) {
                    Text(c, style = Letra.numeroGrande, color = Lienzo.tinta, modifier = Modifier.semantics { contentDescription = "tu código, " + c.toList().joinToString(" ") })
                    Text("compártelo para que te añadan.", style = Letra.pie, color = Lienzo.tintaSecundaria)
                }
                Column(horizontalAlignment = Alignment.End) {
                    Enlace("copiar.") { copiar(c) }
                    Enlace("compartir.") { pasar(c) }
                }
            } else {
                Text("aún no tienes código. genéralo y pásaselo a quien quieras.", style = Letra.detalle, color = Lienzo.tintaSecundaria)
                BotonCapsula("generar código.", activo = !estado.ocupado) { estado.lanzar("no se pudo generar el código.") { it.generarCodigo() } }
            }
        }
    }
    item(key = "anadir") {
        var codigo by rememberSaveable { mutableStateOf("") }
        Bloque("añadir un amigo.") {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
                CampoTexto(codigo, { codigo = it.filter(Char::isLetterOrDigit).uppercase().take(8) }, "código de amigo.", Modifier.weight(1f), teclado = KeyboardOptions(capitalization = KeyboardCapitalization.Characters, autoCorrectEnabled = false))
                BotonCapsula("enviar.", activo = codigo.isNotEmpty() && !estado.ocupado) {
                    var ya = false
                    estado.lanzar("no se pudo enviar la solicitud.", despues = { codigo = ""; avisar(if (ya) "ya sois amigos: esa persona te había enviado una solicitud." else "solicitud enviada, a la espera de que la acepte.") }) { ya = it.enviarSolicitud(codigo) }
                }
            }
            Text("escribe el código que te ha pasado; le llegará una solicitud.", style = Letra.pie, color = Lienzo.tintaSecundaria)
        }
    }
    item(key = "amigos") {
        Bloque("mis amigos.") {
            if (d.amigos.isEmpty() && enviadas.isEmpty()) EstadoVacio("aún no tienes amigos añadidos.", "social")
            enviadas.forEachIndexed { n, s -> if (n > 0) Separador(); Persona(s.nombre) { Chip("pendiente.") } }
            d.amigos.forEachIndexed { n, a ->
                if (n > 0 || enviadas.isNotEmpty()) Separador()
                Persona(a.nombre) { Box(Modifier.semantics { contentDescription = "eliminar a ${a.nombre}" }) { Enlace("eliminar.", Lienzo.tintaSecundaria) { eliminar(a.id, a.nombre) } } }
            }
        }
    }
}

@Composable
private fun Bloque(titulo: String, contenido: @Composable ColumnScope.() -> Unit) = Column(verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
    EtiquetaSeccion(titulo)
    Column(Modifier.tarjeta(relleno = Medida.s), verticalArrangement = Arrangement.spacedBy(Medida.xs), content = contenido)
}

@Composable
private fun Persona(nombre: String, derecha: @Composable () -> Unit) {
    Row(Modifier.fillMaxWidth().defaultMinSize(minHeight = Medida.toque), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
        Text(nombre, style = Letra.cuerpoFuerte, color = Lienzo.tinta, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
        derecha()
    }
}
