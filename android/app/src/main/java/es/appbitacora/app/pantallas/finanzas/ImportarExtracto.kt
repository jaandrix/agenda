package es.appbitacora.app.pantallas.finanzas

import android.content.ActivityNotFoundException
import android.content.Context
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.FotoImportacion
import es.appbitacora.app.datos.ResultadoImportacion
import es.appbitacora.app.datos.VistaImportacion
import es.appbitacora.app.datos.js
import es.appbitacora.app.datos.objeto
import es.appbitacora.app.datos.texto
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.CampoTexto
import es.appbitacora.app.diseno.CasillaMarcar
import es.appbitacora.app.diseno.Chips
import es.appbitacora.app.diseno.Confirmar
import es.appbitacora.app.diseno.Enlace
import es.appbitacora.app.diseno.Hoja
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.TonoCapsula
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.nucleo.ErrorExtracto
import es.appbitacora.app.nucleo.ErrorFinanzas
import es.appbitacora.app.nucleo.LectorExtracto
import es.appbitacora.app.nucleo.MotorFinanzas.Companion.llamada
import es.appbitacora.app.nucleo.MotorParado
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.JsonArray
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.time.Instant

/// El archivo entero, dejando de leer si pasa del máximo.
private suspend fun leerArchivo(contexto: Context, uri: Uri): String = withContext(Dispatchers.IO) {
    try {
        val sale = ByteArrayOutputStream()
        (contexto.contentResolver.openInputStream(uri) ?: throw IOException()).use { e ->
            val b = ByteArray(1 shl 16)
            while (sale.size() <= LectorExtracto.MAX_EXCEL) { val n = e.read(b); if (n < 0) break; sale.write(b, 0, n) }
        }
        LectorExtracto.leer(sale.toByteArray())
    } catch (e: IOException) { throw ErrorExtracto("no se pudo leer el archivo.") } catch (e: SecurityException) { throw ErrorExtracto("no se pudo leer el archivo.") }
}

// ImportarExtractoView: el archivo o lo pegado, las filas que entrarían, y si el saldo cuadra con el del banco. Todo lo
// decide el código de la web; aquí se enseña y se guarda como un solo cambio.
@Composable
fun ImportarHoja(doc: DocumentoBitacora, s: ServicioFinanzas, cifras: Cifras, cerrarHoja: () -> Unit) {
    val contexto = LocalContext.current
    val alcance = rememberCoroutineScope()
    val documento by rememberUpdatedState(doc)
    var texto by remember { mutableStateOf("") }
    var pegado by remember { mutableStateOf("") }
    var vista by remember { mutableStateOf<VistaImportacion?>(null) }
    var resultado by remember { mutableStateOf<ResultadoImportacion?>(null) }
    var arreglado by remember { mutableStateOf<String?>(null) }
    var marcados by remember { mutableStateOf(emptySet<String>()) }
    var error by remember { mutableStateOf<String?>(null) }
    var ocupada by remember { mutableStateOf("") }
    var foto by remember { mutableStateOf<FotoImportacion?>(null) }
    var pide by remember { mutableStateOf("") }
    LaunchedEffect(Unit) { foto = s.fotos.leer() }

    /// De una en una: mientras se lee o se guarda, lo demás espera.
    fun hacer(que: String, f: suspend () -> Unit) {
        if (ocupada.isNotEmpty()) return
        ocupada = que
        error = null
        alcance.launch {
            try { f() } catch (e: ErrorExtracto) { error = e.message } catch (e: MotorParado) { error = e.message }
            catch (e: ErrorFinanzas) { error = "no se pudo leer el extracto. elige el archivo otra vez."; vista = null }
            catch (e: SerializationException) { error = "no se pudo leer el extracto." }
            finally { ocupada = "" }
        }
    }
    suspend fun paso(funcion: String, vararg textos: String): VistaImportacion? =
        s.motor.paso(documento, llamada(funcion, *textos)).objeto?.let { o -> withContext(Dispatchers.Default) { JsonFinanzas.decodeFromJsonElement(VistaImportacion.serializer(), o) } }
    suspend fun preparar(t: String) {
        texto = t
        vista = if (t.isBlank()) null else paso("importarPreparar", t, "")
        if (vista == null) error = "el archivo no tiene filas suficientes."
    }
    fun cambiar(funcion: String, vararg textos: String) = hacer("un momento…") { vista = paso(funcion, *textos) ?: throw ErrorFinanzas("") }
    fun arreglar(accion: String, datos: String) = hacer("guardando…") { s.cambiar(llamada("accion", accion, datos))?.let { arreglado = it.texto ?: "hecho." } }

    val elegir = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri -> if (uri != null) hacer("leyendo el archivo…") { preparar(leerArchivo(contexto, uri)) } }

    Hoja(cerrarHoja) { cerrar ->
        LazyColumn(Modifier.weight(1f, fill = false).fillMaxWidth(), contentPadding = PaddingValues(horizontal = Medida.margen), verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas)) {
            item(key = "titulo") { Text("importar extracto.", style = Letra.titulo, color = Lienzo.tinta, modifier = Modifier.semantics { heading() }) }
            error?.let { item(key = "error") { Text(it, style = Letra.detalle, color = Lienzo.negativo) } }
            val r = resultado
            val v = vista
            if (r != null) resultado(r, arreglado, cifras, marcados, { marcados = it }, foto != null, { pide = "deshacer" }) { accion, datos -> arreglar(accion, datos) }
            else if (v != null) vistaPrevia(v, cifras, { f, a -> cambiar(f, *a) }) { vista = null; pegado = "" }
            else {
                item(key = "elegir") {
                    Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
                        BotonCapsula("elegir el archivo del banco.", ancho = true, activo = ocupada.isEmpty()) {
                            s.alSalir()
                            try { elegir.launch(arrayOf("text/*", "application/csv", "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/octet-stream")) }
                            catch (e: ActivityNotFoundException) { error = "no hay con qué elegir un archivo." }
                        }
                        Text("CSV, TSV, TXT o Excel (.xlsx) de cualquier banco: Revolut, Ibercaja, N26, ING, Sabadell, BBVA, Santander, PayPal…", style = Letra.pie, color = Lienzo.tintaSecundaria)
                    }
                }
                item(key = "pegar") {
                    Column(Modifier.tarjeta(relleno = Medida.s)) {
                        CampoTexto(pegado, { pegado = it }, "o pega aquí el extracto.", lineas = 6)
                        if (pegado.isNotBlank()) Enlace("ver las filas.") { hacer("un momento…") { preparar(pegado) } }
                    }
                }
                foto?.let { f ->
                    item(key = "deshacer") {
                        Column(Modifier.tarjeta(relleno = Medida.s)) {
                            Text("la última: ${f.texto}, el ${Fechas.corta(Instant.ofEpochMilli(f.cuando).atZone(Fechas.madrid).toLocalDate())}.", style = Letra.detalle, color = Lienzo.tintaSecundaria)
                            Enlace("deshacerla.") { pide = "deshacer" }
                        }
                    }
                }
            }
        }
        Box(Modifier.padding(horizontal = Medida.margen, vertical = Medida.s)) {
            val v = vista
            if (resultado != null) BotonCapsula(ocupada.ifEmpty { "hecho." }, ancho = true, activo = ocupada.isEmpty(), alTocar = cerrar)
            else if (v != null) BotonCapsula(ocupada.ifEmpty { v.boton }, TonoCapsula.NARANJA, ancho = true, activo = v.lista && ocupada.isEmpty()) {
                hacer("importando…") {
                    val antes = s.motor.pasoTexto(documento, llamada("foto"))
                    val j = s.cambiar(llamada("importarEjecutar"))
                    if (j == null) preparar(texto).also { error = "no se pudo guardar. todo sigue como estaba." }
                    else {
                        val x = JsonFinanzas.decodeFromJsonElement(ResultadoImportacion.serializer(), j)
                        // Solo si algo ha entrado: comprobar el saldo no pisa la foto de la importación de verdad.
                        if (x.nuevos > 0 || x.quitados > 0) { foto = FotoImportacion(System.currentTimeMillis(), "importación de ${v.nombreCuenta}", antes); s.fotos.guardar(foto) }
                        marcados = x.cuadre?.detalle?.sobran.orEmpty().filter { it.marcado }.map { it.id }.toSet()
                        resultado = x
                    }
                }
            }
            else if (ocupada.isNotEmpty()) Text(ocupada, style = Letra.detalle, color = Lienzo.tintaSecundaria)
        }
        if (pide == "deshacer") Confirmar("¿volver a como estaba finanzas antes de la ${foto?.texto}?", texto = "lo que hayas apuntado después en finanzas también se va.", si = "volver.", alCancelar = { pide = "" }) {
            pide = ""
            val f = foto
            if (f != null) hacer("volviendo…") {
                if (s.cambiar(llamada("accion", "volver", "{\"foto\":${f.foto}}")) != null) { s.fotos.guardar(null); foto = null; s.avisar("deshecha."); cerrar() }
            }
        }
    }
}

private fun LazyListScope.vistaPrevia(v: VistaImportacion, cifras: Cifras, cambiar: (String, Array<out String>) -> Unit, otro: () -> Unit) {
    fun paso(f: String, vararg a: String) = cambiar(f, a)
    item(key = "cuenta") {
        Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
            Text("cuenta.", style = Letra.pieFuerte, color = Lienzo.tintaSecundaria)
            Chips(v.cuentas.map { it.id to it.nombre.lowercase() + "." }, v.cuenta) { paso("importarCuenta", it) }
            if (v.cuentaDetectada) Text("la he sacado del archivo.", style = Letra.pie, color = Lienzo.tintaSecundaria)
            else if (!v.confirmada) {
                Text("no la he podido sacar del archivo: elígela o confírmala.", style = Letra.pie, color = Lienzo.negativo)
                Enlace("es ${v.nombreCuenta.lowercase()}.") { paso("importarConfirmar") }
            }
        }
    }
    val f = v.formato
    if (f.preguntaFechas || f.preguntaDecimal) item(key = "formato") {
        Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
            Text("el formato del archivo.", style = Letra.pieFuerte, color = Lienzo.tintaSecundaria)
            if (f.preguntaFechas) Chips(listOf("dmy" to "día/mes/año.", "mdy" to "mes/día/año."), if (f.dudaFechas) "" else f.fechas) { paso("importarFormato", "fechas", it) }
            if (f.preguntaDecimal) Chips(listOf("," to "1,234 son 1,23 €.", "." to "1,234 son 1.234 €."), if (f.dudaDecimal) "" else f.decimal) { paso("importarFormato", "decimal", it) }
            Text("no lo puedo saber por las filas: 04/05 puede ser 4 de mayo o 5 de abril, y 1,234 puede ser 1,23 € o 1.234 €.", style = Letra.pie, color = Lienzo.tintaSecundaria)
        }
    }
    item(key = "cuantas") {
        Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.xxs)) {
            Text(if (v.nuevas > 0) "${v.nuevas} ${if (v.nuevas == 1) "nueva" else "nuevas"}." else "nada nuevo.", style = Letra.tituloTarjeta, color = Lienzo.tinta)
            Text((if (v.ya > 0) "${v.ya} ya ${if (v.ya == 1) "estaba" else "estaban"} en ${v.nombreCuenta.lowercase()}" else "ninguna estaba ya") +
                (if (v.fuera > 0) ", ${v.fuera} ${if (v.fuera == 1) "no cuenta" else "no cuentan"} (anuladas, de una hucha o con un estado que no conozco)" else "") + ", de ${v.total} filas.", style = Letra.pie, color = Lienzo.tintaSecundaria)
            if (v.repetido.isNotEmpty()) Text("este mismo archivo ya lo importaste el ${v.repetido}: lo que ya está no entra otra vez.", style = Letra.pie, color = Lienzo.tintaSecundaria)
            if (!v.conSaldo) Text("este extracto no trae la columna de saldo: no podré comprobar que cuadra con el banco.", style = Letra.pie, color = Lienzo.negativo)
            Enlace("elegir otro archivo.", alTocar = otro)
        }
    }
    item(key = "filas") { Text("salen desmarcadas las que ya están. las que solo se parecen por el importe siguen marcadas, con un aviso: míralas.", style = Letra.pie, color = Lienzo.tintaSecundaria) }
    items(v.filas, key = { "f${it.fila}" }) { x ->
        Row(Modifier.tarjeta(relleno = Medida.xxs, radio = Medida.radioFila).padding(end = Medida.xs), verticalAlignment = Alignment.CenterVertically) {
            if (x.bloqueada) Box(Modifier.width(Medida.toque)) else CasillaMarcar(x.marcada, x.concepto) { paso("importarFila", "${x.fila}", "${!x.marcada}") }
            Column(Modifier.weight(1f)) {
                Text(x.concepto.ifEmpty { "sin concepto" }, style = Letra.cuerpo, color = if (x.marcada) Lienzo.tinta else Lienzo.tintaSecundaria, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(listOf(x.dia, if (x.fuera.isNotEmpty()) x.fuera else if (x.ya) "parece que ya está" else "").filter { it.isNotEmpty() }.joinToString(", "), style = Letra.pie, color = Lienzo.tintaSecundaria)
                if (x.fuera.isEmpty() && !x.ya && x.posible.isNotEmpty()) Text(x.posible, style = Letra.pie, color = Lienzo.negativo)
            }
            x.importe?.let { Text(cifras(it, signo = true), style = Letra.numero, color = if (it > 0) Lienzo.positivo else Lienzo.tinta, maxLines = 1, modifier = Modifier.padding(start = Medida.xs)) }
        }
    }
}

private fun LazyListScope.resultado(r: ResultadoImportacion, arreglado: String?, cifras: Cifras, marcados: Set<String>, marcar: (Set<String>) -> Unit, conFoto: Boolean, deshacer: () -> Unit, arreglar: (String, String) -> Unit) {
    val q = r.cuadre
    item(key = "resultado") {
        Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
            Text(r.texto.trimEnd('.') + (if (r.quitados > 0) ", ${r.quitados} ${if (r.quitados == 1) "duplicado quitado" else "duplicados quitados"}" else "") + ".", style = Letra.cuerpo, color = Lienzo.tinta)
            if (q?.cuadra == true) Text("saldo cuadrado con el extracto: " + (if (q.retenido > 0) "${cifras(q.saldoBanco ?: q.esperado)} en el banco menos ${cifras(q.retenido)} retenidos" else cifras(q.esperado)) + ".", style = Letra.detalle, color = Lienzo.positivo)
            if (conFoto && r.nuevos + r.quitados > 0) Enlace("deshacer la importación.", Lienzo.tintaSecundaria, alTocar = deshacer)
        }
    }
    if (q == null || q.cuadra) return
    val d = q.detalle
    item(key = "cuadre") {
        Bloque("el saldo no cuadra.") {
            FilaDato("el extracto dice.", cifras(q.esperado))
            FilaDato("bitácora dice.", cifras(q.actual))
            FilaDato("diferencia.", cifras(q.diff, signo = true), Lienzo.negativo)
            if (d != null) Text("saldo de ${q.cuenta} a ${d.hasta}, ya descontados los cargos pendientes. he cruzado uno a uno los movimientos del ${d.desde} al ${d.hasta} con el extracto.", style = Letra.pie, color = Lienzo.tintaSecundaria)
        }
    }
    if (arreglado != null) { item(key = "arreglado") { Box(Modifier.tarjeta()) { Text(arreglado, style = Letra.cuerpo, color = Lienzo.positivo) } }; return }
    if (d == null) return
    if (d.sobran.isNotEmpty()) item(key = "sobran") {
        Bloque("sobran en bitácora.") {
            Text("no están en el extracto. marcado se borra de bitácora. " + if (d.sobran.any { it.marcado }) "ya he marcado lo justo para que cuadre." else "ninguna combinación cuadra sola: marca solo lo que sepas que no pasó.", style = Letra.pie, color = Lienzo.tintaSecundaria)
            d.sobran.forEach { x ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    CasillaMarcar(x.id in marcados, x.concepto) { marcar(if (x.id in marcados) marcados - x.id else marcados + x.id) }
                    Movimiento(x.dia, x.concepto, cifras(if (x.tipo == "income") x.importe else -x.importe, signo = true), Modifier.weight(1f))
                }
            }
            BotonCapsula("borrar los marcados.", TonoCapsula.CLARO, activo = marcados.isNotEmpty()) { arreglar("cuadreQuitar", objeto("ids" to JsonArray(marcados.map { js(it) })).toString()) }
        }
    }
    if (d.faltan.isNotEmpty()) item(key = "faltan") {
        Bloque("faltan en bitácora.") { d.faltan.forEach { Movimiento(it.dia, it.concepto, cifras(it.importe, signo = true), Modifier.fillMaxWidth()) } }
    }
    item(key = "arreglos") {
        Bloque("arreglarlo de otra forma.") {
            Enlace("fijar el saldo de partida.") { arreglar("cuadreFijar", "{}") }
            Text("cambia con cuánto empezaba la cuenta, sin añadir ningún movimiento. es lo que toca al importar el historial de meses atrás.", style = Letra.pie, color = Lienzo.tintaSecundaria)
            Enlace("ajustar el saldo a ${cifras(q.esperado)}.") { arreglar("cuadreAjustar", "{}") }
            Text("apunta un movimiento de ajuste por la diferencia.", style = Letra.pie, color = Lienzo.tintaSecundaria)
        }
    }
}

@Composable
private fun Movimiento(dia: String, concepto: String, importe: String, modifier: Modifier) {
    Row(modifier, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.xs)) {
        Column(Modifier.weight(1f)) {
            Text(concepto, style = Letra.cuerpo, color = Lienzo.tinta, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(dia, style = Letra.pie, color = Lienzo.tintaSecundaria)
        }
        Text(importe, style = Letra.numero, color = Lienzo.tinta, maxLines = 1, modifier = Modifier.padding(vertical = 6.dp))
    }
}
