package es.appbitacora.app.pantallas.finanzas

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.FilaMov
import es.appbitacora.app.datos.ModeloGestor
import es.appbitacora.app.diseno.Confirmar
import es.appbitacora.app.diseno.Enlace
import es.appbitacora.app.diseno.EstadoVacio
import es.appbitacora.app.diseno.Hoja
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.Separador
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.nucleo.MotorFinanzas.Companion.llamada
import kotlinx.coroutines.launch
import kotlinx.serialization.builtins.ListSerializer

private val filas = ListSerializer(FilaMov.serializer())

/// Los movimientos que esperan categoría; tocar uno lo abre.
@Composable
fun RevisarHoja(doc: DocumentoBitacora, s: ServicioFinanzas, cifras: Cifras, abrir: (FilaMov) -> Unit, cerrarHoja: () -> Unit) {
    val r = leerFinanzas(s.motor, doc, llamada("revisar"), filas)
    Hoja(cerrarHoja) {
        LazyColumn(Modifier.weight(1f, fill = false).fillMaxWidth().padding(horizontal = Medida.margen), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
            item { Text("por ajustar.", style = Letra.titulo, color = Lienzo.tinta, modifier = Modifier.semantics { heading() }) }
            val lista = r.valor.orEmpty()
            if (lista.isEmpty()) item { Box(Modifier.tarjeta()) { EstadoVacio(r.error ?: if (r.valor == null) "un momento…" else "todo tiene su categoría.", "finanzas") } }
            items(lista, key = { it.id }) { f ->
                Box(Modifier.tarjeta(relleno = Medida.xxs, radio = Medida.radioFila).padding(horizontal = Medida.xs)) { FilaMovimiento(f, cifras) { abrir(f) } }
            }
        }
    }
}

// GestorSuscripciones: dar de baja y de alta; las de baja se pueden borrar. Añadir y cambiar importes, en la web.
@Composable
fun SuscripcionesHoja(doc: DocumentoBitacora, s: ServicioFinanzas, cifras: Cifras, cerrarHoja: () -> Unit) {
    val r = leerFinanzas(s.motor, doc, llamada("gestor"), ModeloGestor.serializer())
    var borrar by remember { mutableStateOf<ModeloGestor.Baja?>(null) }
    val alcance = rememberCoroutineScope()
    fun accion(id: String, que: String) { alcance.launch { s.cambiar(llamada("suscripcion", id, que)) } }
    Hoja(cerrarHoja) {
        Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(horizontal = Medida.margen).padding(bottom = Medida.s), verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
            Text("suscripciones.", style = Letra.titulo, color = Lienzo.tinta, modifier = Modifier.semantics { heading() })
            val m = r.valor
            if (m == null || m.activas.isEmpty() && m.deBaja.isEmpty()) Box(Modifier.tarjeta()) { EstadoVacio(r.error ?: if (m == null) "un momento…" else "no tienes suscripciones apuntadas.", "finanzas") }
            else {
                if (m.activas.isNotEmpty()) Bloque("activas.") {
                    m.activas.forEachIndexed { i, x -> if (i > 0) Separador(); Suscripcion(x.titulo, "${cifras(x.importe)}, ${cuandoCobra(x)}.") { Enlace("dar de baja.") { accion(x.id, "baja") } } }
                }
                if (m.deBaja.isNotEmpty()) Bloque("de baja.") {
                    m.deBaja.forEachIndexed { i, x ->
                        if (i > 0) Separador()
                        Suscripcion(x.titulo, cifras(x.importe) + if (x.desde.isEmpty()) "." else ", desde el ${x.desde}.") {
                            Enlace("dar de alta.") { accion(x.id, "alta") }
                            Enlace("borrar.", Lienzo.negativo) { borrar = x }
                        }
                    }
                }
            }
        }
        borrar?.let { x -> Confirmar("¿borrar ${x.titulo}?", "los cargos que ya están apuntados se quedan.", si = "borrar.", alCancelar = { borrar = null }) { borrar = null; accion(x.id, "borrar") } }
    }
}

@Composable
private fun Suscripcion(titulo: String, detalle: String, acciones: @Composable () -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(titulo, style = Letra.cuerpoFuerte, color = Lienzo.tinta)
            Text(detalle, style = Letra.pie, color = Lienzo.tintaSecundaria)
        }
        acciones()
    }
}
