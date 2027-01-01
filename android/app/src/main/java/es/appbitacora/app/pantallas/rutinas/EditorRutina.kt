package es.appbitacora.app.pantallas.rutinas

import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.Ids
import es.appbitacora.app.datos.MomentoRutina
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionRutina
import es.appbitacora.app.datos.RutinaHoy
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.BotonRedondo
import es.appbitacora.app.diseno.CampoTexto
import es.appbitacora.app.diseno.Chips
import es.appbitacora.app.diseno.Confirmar
import es.appbitacora.app.diseno.EtiquetaSeccion
import es.appbitacora.app.diseno.Hoja
import es.appbitacora.app.diseno.Icono
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.Separador
import es.appbitacora.app.diseno.TonoRedondo
import es.appbitacora.app.diseno.tarjeta
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

class RutinaAbierta(val r: RutinaHoy?) { val id: String = r?.id ?: Ids.nuevo("habit") }

private data class CamposRutina(val texto: String, val momento: MomentoRutina, val objetivo: Int, val unidad: String)

// EditorRutinaView.swift. La frecuencia y los pasos se cambian en la web.
@Composable
fun EditorRutina(a: RutinaAbierta, guardar: suspend (List<Operacion>) -> Boolean, cerrarHoja: () -> Unit) {
    val r = a.r
    val inicial = remember { CamposRutina(r?.texto ?: "", r?.momento ?: MomentoRutina.CUANDO_SEA, r?.objetivo ?: 0, r?.unidad ?: "") }
    var c by remember { mutableStateOf(inicial) }
    var conNumero by remember { mutableStateOf(inicial.objetivo > 0) }
    var numero by remember { mutableStateOf(if (inicial.objetivo > 0) "${inicial.objetivo}" else "8") }
    var descartar by remember { mutableStateOf(false) }
    var guardando by remember { mutableStateOf(false) }
    val alcance = rememberCoroutineScope()
    val foco = remember { FocusRequester() }
    val objetivo = if (conNumero) numero.toIntOrNull() ?: 0 else 0
    val limpios = CamposRutina(c.texto.trim().take(300), c.momento, objetivo, if (conNumero) c.unidad.trim() else "")
    val cambiado = limpios != inicial

    Hoja(cerrarHoja, intentarCerrar = { if (cambiado) { descartar = true; false } else true }) { cerrar ->
        Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(horizontal = Medida.margen),
            verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
            Text(if (r == null) "nueva rutina." else "rutina.", style = Letra.titulo, color = Lienzo.tinta, modifier = Modifier.semantics { heading() })
            Column(Modifier.tarjeta(relleno = Medida.s)) {
                CampoTexto(c.texto, { c = c.copy(texto = it) }, "beber agua, leer, estirar…", Modifier.focusRequester(foco), Letra.tituloTarjeta, lineas = 3)
            }
            Column(Modifier.tarjeta(relleno = Medida.s), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
                EtiquetaSeccion("cuándo, más o menos.")
                Chips(MomentoRutina.entries.map { it to it.titulo.removePrefix("por la ") }, c.momento) { c = c.copy(momento = it) }
            }
            Column(Modifier.tarjeta(relleno = Medida.s).animateContentSize(), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
                EtiquetaSeccion("cómo se marca.")
                Chips(listOf(false to "hecha o no.", true to "con un número."), conNumero) { conNumero = it }
                if (conNumero) {
                    Separador()
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
                        Box(Modifier.width(72.dp)) {
                            CampoTexto(numero, { numero = it.filter(Char::isDigit).take(4) }, "objetivo de cada día", estilo = Letra.numero,
                                teclado = KeyboardOptions(keyboardType = KeyboardType.Number))
                        }
                        CampoTexto(c.unidad, { c = c.copy(unidad = it.take(OperacionRutina.MAX_UNIDAD)) }, "vasos, minutos, páginas…", Modifier.weight(1f))
                    }
                    Text("cada toque suma uno; mantén pulsado para corregir. cuenta como hecha al llegar.", style = Letra.pie, color = Lienzo.tintaSecundaria)
                }
            }
            if (r != null) Text("los días que toca y los pasos se cambian en la web.", style = Letra.pie, color = Lienzo.tintaSecundaria, modifier = Modifier.padding(horizontal = Medida.xxs))
        }
        Box(Modifier.padding(horizontal = Medida.margen, vertical = Medida.s)) {
            BotonCapsula(if (guardando) "guardando…" else "guardar.", ancho = true, activo = limpios.texto.isNotEmpty() && (!conNumero || objetivo >= 2) && !guardando) {
                guardando = true
                alcance.launch {
                    if (guardar(listOf(OperacionRutina.Guardar(a.id, limpios.texto, limpios.momento.valor, limpios.objetivo, limpios.unidad)))) cerrar() else guardando = false
                }
            }
        }
        if (descartar) Confirmar("¿descartar los cambios?", si = "descartar.", no = "seguir.", alCancelar = { descartar = false }) { descartar = false; cerrar() }
    }
    if (r == null) LaunchedEffect(Unit) { delay(250); runCatching { foco.requestFocus() } }
}

/// Poner el valor de hoy de una rutina con número.
@Composable
fun CuentaRutinaHoja(r: RutinaHoy, hacer: (Operacion) -> Unit, cerrarHoja: () -> Unit) {
    var valor by remember { mutableIntStateOf(r.cuenta) }
    // El día en que se abrió: pasar de las 4:00 con la hoja puesta no lo cambia de día.
    val dia = remember { Fechas.diaLogico().toString() }
    Hoja(cerrarHoja) { cerrar ->
        Column(Modifier.padding(horizontal = Medida.margen).padding(bottom = Medida.s), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(Medida.l)) {
            Text(r.texto, style = Letra.tituloTarjeta, color = Lienzo.tinta, modifier = Modifier.semantics { heading() })
            Text("hoy, ${r.deObjetivo}.", style = Letra.cuerpo, color = Lienzo.tintaSecundaria)
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.l)) {
                BotonRedondo("uno menos", alTocar = { valor = (valor - 1).coerceAtLeast(0) }) { Icono("menos", it, tamano = 18.dp) }
                Text("$valor", style = Letra.numeroGrande, color = Lienzo.tinta)
                BotonRedondo("uno más", TonoRedondo.OSCURO, alTocar = { valor++ }) { Icono("mas", it, tamano = 18.dp) }
            }
            BotonCapsula("guardar.", ancho = true) { hacer(OperacionRutina.Contar(r.id, dia, valor)); cerrar() }
        }
    }
}
