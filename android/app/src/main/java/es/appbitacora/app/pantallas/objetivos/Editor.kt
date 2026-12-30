package es.appbitacora.app.pantallas.objetivos

import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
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
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.Ids
import es.appbitacora.app.datos.JsonBitacora
import es.appbitacora.app.datos.LecturaObjetivos
import es.appbitacora.app.datos.Objetivo
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionEvento
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.texto
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.CampoTexto
import es.appbitacora.app.diseno.Chips
import es.appbitacora.app.diseno.Confirmar
import es.appbitacora.app.diseno.ElegirFecha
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
import kotlinx.serialization.Serializable
import java.math.BigDecimal

/// El borrador que entiende objetivos-puente.js.
@Serializable
private data class Borrador(val id: String?, val titulo: String = "", val modo: String = "auto", val fuente: String = "", val ref: String = "", val desde: String = "", val limite: String = "",
                            val meta: String = "", val actual: String = "", val unidad: String = "", val plazo: String = "short", val notas: String = "")

private fun BigDecimal.escrita() = if (signum() == 0) "" else stripTrailingZeros().toPlainString().replace('.', ',')
private fun borrador(g: Objetivo?) = if (g == null) Borrador(null) else Borrador(g.id, g.titulo, if (g.auto != null) "auto" else if (g.numerico) "numero" else "simple", g.auto?.fuente ?: "", g.auto?.ref ?: "", g.auto?.desde ?: "",
    g.limite, g.meta.escrita(), g.actual.escrita(), g.unidad, g.plazo, g.notas)

@Composable
fun EditorObjetivo(id: String?, doc: DocumentoBitacora, s: ServicioObjetivos, oculto: Boolean, guardar: suspend (List<Operacion>) -> Boolean, cerrarHoja: () -> Unit) {
    val (_, datos) = medidos(doc, s)
    val g = remember { LecturaObjetivos.objetivos(doc).firstOrNull { it.id == id } }
    val idFinal = remember { id ?: Ids.nuevo("entry", letras = 6) }
    var inicial by remember { mutableStateOf(borrador(g)) }
    var b by remember { mutableStateOf(inicial) }
    var pide by remember { mutableStateOf<String?>(null) }
    var fallo by remember { mutableStateOf("") }
    var guardando by remember { mutableStateOf(false) }
    var propuesto by remember { mutableStateOf("") }
    var nota by remember { mutableStateOf("") }
    val alcance = rememberCoroutineScope()
    val fuente = datos?.fuentes?.firstOrNull { it.id == b.fuente }
    fun elegir(f: String) = b.copy(fuente = f, ref = datos?.fuentes?.firstOrNull { it.id == f }?.refs?.firstOrNull()?.id ?: "")

    // Lo que se rellena solo no cuenta como un cambio al cancelar.
    LaunchedEffect(datos != null) {
        val d = datos ?: return@LaunchedEffect
        if (b.fuente.isEmpty()) d.fuentes.firstOrNull()?.let { f ->
            val intacto = b == inicial
            b = elegir(f.id).copy(desde = d.desdeInicial)
            if (intacto) inicial = b
        }
    }
    LaunchedEffect(b, datos != null) {
        if (datos == null || b.modo != "auto") { nota = ""; return@LaunchedEffect }
        delay(250)
        val v = s.vista(JsonBitacora.encodeToString(Borrador.serializer(), b)) ?: return@LaunchedEffect
        propuesto = v["titulo"].texto ?: ""
        nota = if (oculto && fuente?.unidad == "euros") "" else v["nota"].texto ?: ""
    }

    Hoja(cerrarHoja, intentarCerrar = { if (b != inicial) { pide = "descartar"; false } else true }) { cerrar ->
        fun enviar() {
            if (guardando) return
            guardando = true
            alcance.launch {
                val error = s.cambiar(idFinal, "objetivosGuardar", listOf(JsonBitacora.encodeToString(Borrador.serializer(), b)), g == null)
                if (error == null) cerrar() else { fallo = error; guardando = false }
            }
        }
        val cifras = KeyboardOptions(keyboardType = KeyboardType.Decimal)
        Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(horizontal = Medida.margen), verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
            Text(if (g == null) "nuevo objetivo." else "objetivo.", style = Letra.titulo, color = Lienzo.tinta, modifier = Modifier.semantics { heading() })
            EtiquetaSeccion("cómo se mide.")
            Chips(listOf("auto" to "se cuenta solo.", "numero" to "con un número.", "simple" to "sí o no, o con hitos."), b.modo) { b = b.copy(modo = it); fallo = "" }
            if (b.modo == "auto") {
                if (datos == null) Text("viendo qué se puede contar…", style = Letra.detalle, color = Lienzo.tintaSecundaria)
                else {
                    EtiquetaSeccion("qué cuenta.")
                    Chips(datos.fuentes.map { it.id to it.nombre + "." }, b.fuente) { b = elegir(it) }
                    val refs = fuente?.refs
                    if (refs != null) { EtiquetaSeccion("cuál."); Chips(refs.map { it.id to it.nombre }, b.ref) { b = b.copy(ref = it) } }
                    if (fuente?.periodo == true) {
                        EtiquetaSeccion("desde cuándo.")
                        val desdes = datos.desdes.map { it.id to it.nombre + "." }
                        Chips(if (desdes.any { it.first == b.desde }) desdes else desdes + (b.desde to "desde el ${b.desde}."), b.desde) { b = b.copy(desde = it) }
                    }
                }
            }
            Column(Modifier.tarjeta(relleno = Medida.s).animateContentSize()) {
                if (b.modo == "numero") { CampoTexto(b.actual, { b = b.copy(actual = it) }, "llevas.", teclado = cifras); Separador() }
                if (b.modo != "simple") { CampoTexto(b.meta, { b = b.copy(meta = it); fallo = "" }, if (b.modo == "auto" && fuente != null) "meta, en ${fuente.unidad}." else "meta.", teclado = cifras); Separador() }
                if (b.modo == "numero") { CampoTexto(b.unidad, { b = b.copy(unidad = it) }, "unidad: libros, €, km."); Separador() }
                CampoTexto(b.titulo, { b = b.copy(titulo = it); fallo = "" }, if (b.modo == "auto" && propuesto.isNotEmpty()) propuesto else "qué quieres conseguir.", estilo = Letra.tituloTarjeta, lineas = 3)
                if (nota.isNotEmpty() && b.modo == "auto") Text(nota, style = Letra.pie, color = Lienzo.tintaSecundaria, modifier = Modifier.padding(bottom = Medida.xs))
            }
            Chips(LecturaObjetivos.plazos, b.plazo) { b = b.copy(plazo = it) }
            Column(Modifier.tarjeta(relleno = Medida.s)) {
                val fin = Fechas.desdeIso(b.limite)
                FilaValor("fecha límite.", fin?.let { Fechas.relativa(it, Fechas.dia()) } ?: "sin fecha", fin?.let { { b = b.copy(limite = "") } }) { pide = "fecha" }
                Separador()
                CampoTexto(b.notas, { b = b.copy(notas = it) }, "notas.", lineas = 20)
            }
            if (fallo.isNotEmpty()) Text(fallo, style = Letra.detalle, color = Lienzo.negativo)
            if (g != null) Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) { Enlace("eliminar objetivo.", Lienzo.negativo) { pide = "borrar" } }
        }
        Box(Modifier.padding(horizontal = Medida.margen, vertical = Medida.s)) {
            BotonCapsula(if (guardando) "guardando…" else "guardar.", ancho = true, activo = !guardando && (b.titulo.isNotBlank() || b.modo == "auto" && b.meta.isNotBlank())) { if (g != null && b == inicial) cerrar() else enviar() }
        }
        when (pide) {
            "fecha" -> ElegirFecha(Fechas.desdeIso(b.limite) ?: Fechas.dia(), { pide = null }) { b = b.copy(limite = it.toString()); pide = null }
            "borrar" -> Confirmar("¿eliminar este objetivo?", si = "eliminar.", alCancelar = { pide = null }) { pide = null; alcance.launch { if (guardar(listOf(OperacionEvento.Borrar(idFinal)))) cerrar() } }
            "descartar" -> Confirmar("¿descartar los cambios?", si = "descartar.", no = "seguir.", alCancelar = { pide = null }) { pide = null; cerrar() }
        }
    }
}
