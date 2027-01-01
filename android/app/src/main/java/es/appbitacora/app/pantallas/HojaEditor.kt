package es.appbitacora.app.pantallas

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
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
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.Confirmar
import es.appbitacora.app.diseno.Enlace
import es.appbitacora.app.diseno.Hoja
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import kotlinx.coroutines.launch

/// Lo común de los editores sencillos: título, campos, guardar abajo, y preguntar antes de borrar o de perder cambios.
@Composable
fun HojaEditor(titulo: String, cambiado: Boolean, vale: Boolean, borrar: Pair<String, Operacion>?, op: () -> Operacion?, guardar: suspend (List<Operacion>) -> Boolean,
                       cerrarHoja: () -> Unit, boton: String = "guardar.", siempre: Boolean = false, campos: @Composable ColumnScope.() -> Unit) =
    HojaGuardar(titulo, cambiado, vale, borrar?.let { (t, o) -> t to suspend { guardar(listOf(o)) } }, { op()?.let { guardar(listOf(it)) } ?: true }, cerrarHoja, boton, siempre, campos)

/// La misma hoja cuando lo que se guarda no es una operación (Social escribe directamente en el servidor).
@Composable
fun HojaGuardar(titulo: String, cambiado: Boolean, vale: Boolean, borrar: Pair<String, suspend () -> Boolean>?, guardar: suspend () -> Boolean,
                cerrarHoja: () -> Unit, boton: String = "guardar.", siempre: Boolean = false, campos: @Composable ColumnScope.() -> Unit) {
    var pide by remember { mutableStateOf<String?>(null) }
    var guardando by remember { mutableStateOf(false) }
    val alcance = rememberCoroutineScope()
    Hoja(cerrarHoja, intentarCerrar = { if (cambiado) { pide = "descartar"; false } else true }) { cerrar ->
        fun enviar(f: suspend () -> Boolean) {
            if (guardando) return
            guardando = true
            alcance.launch { if (f()) cerrar() else guardando = false }
        }
        Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(horizontal = Medida.margen), verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
            Text(titulo, style = Letra.titulo, color = Lienzo.tinta, modifier = Modifier.semantics { heading() })
            campos()
            if (borrar != null) Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) { Enlace("borrar.", Lienzo.negativo) { pide = "borrar" } }
        }
        Box(Modifier.padding(horizontal = Medida.margen, vertical = Medida.s)) {
            BotonCapsula(if (guardando) "guardando…" else boton, ancho = true, activo = vale && !guardando) { if (cambiado || siempre) enviar(guardar) else cerrar() }
        }
        when (pide) {
            "borrar" -> Confirmar(borrar!!.first, si = "borrar.", alCancelar = { pide = null }) { pide = null; enviar(borrar.second) }
            "descartar" -> Confirmar("¿descartar los cambios?", si = "descartar.", no = "seguir.", alCancelar = { pide = null }) { pide = null; cerrar() }
        }
    }
}
