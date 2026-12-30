package es.appbitacora.app.nucleo

import android.annotation.SuppressLint
import android.content.Context
import android.webkit.WebView
import android.webkit.WebViewClient
import es.appbitacora.app.datos.ApunteInterpretado
import es.appbitacora.app.datos.ContextoApuntar
import es.appbitacora.app.datos.JsonBitacora
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import kotlinx.serialization.json.JsonPrimitive

// InterpreteApuntar.swift. En el iPhone js/apuntar.js corre en JavaScriptCore; aquí, en el motor del WebView del sistema:
// una página vacía que nunca se enseña, sin red ni acceso a archivos. Los tres guiones se copian a los assets al compilar
// (app/build.gradle.kts), así la web, el iPhone y Android interpretan con el mismo archivo.
class InterpreteApuntar(private val contexto: Context) {
    private val cerrojo = Mutex()
    private var web: WebView? = null
    private var puesto: ContextoApuntar? = null

    @SuppressLint("SetJavaScriptEnabled")
    private suspend fun preparado(): WebView {
        web?.let { return it }
        val guiones = withContext(Dispatchers.IO) {
            listOf("apuntar-entorno.js", "apuntar.js", "apuntar-puente.js").map { n -> contexto.assets.open("apuntar/$n").use { it.readBytes().toString(Charsets.UTF_8) } }
        }
        val w = WebView(contexto)
        w.settings.javaScriptEnabled = true
        w.settings.blockNetworkLoads = true
        w.settings.allowFileAccess = false
        w.settings.allowContentAccess = false
        val lista = CompletableDeferred<Unit>()
        w.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView?, url: String?) { lista.complete(Unit) }
        }
        w.loadDataWithBaseURL(null, "<!doctype html><title>apuntar</title>", "text/html", "utf-8", null)
        lista.await()
        guiones.forEach { evaluar(w, "$it\n;true") }
        check(evaluar(w, "typeof __apuntar") == "\"function\"") { "el intérprete no ha cargado" }
        web = w
        return w
    }

    private suspend fun evaluar(w: WebView, js: String): String {
        val r = CompletableDeferred<String>()
        w.evaluateJavascript(js) { r.complete(it ?: "null") }
        return r.await()
    }

    /// Lo carga antes de que se abra la hoja: la primera letra no espera al motor.
    suspend fun precalentar() { runCatching { usar { } } }

    private suspend fun <T> usar(f: suspend (WebView) -> T): T = withContext(Dispatchers.Main) {
        cerrojo.withLock { withTimeout(15_000) { f(preparado()) } }
    }

    /// Solo para las pruebas: un «ahora» fijo, como pruebas/apuntar-casos.mjs.
    suspend fun fijarAhora(a: Int, m: Int, d: Int, h: Int) { usar { evaluar(it, "__fijarAhora($a,$m,$d,$h)") } }

    suspend fun interpretar(texto: String, fechaBase: String?, ctx: ContextoApuntar): List<ApunteInterpretado> {
        val json = usar { w ->
            if (puesto != ctx) {
                evaluar(w, "__contexto(${literal(JsonBitacora.encodeToString(ContextoApuntar.serializer(), ctx))})")
                puesto = ctx
            }
            evaluar(w, "__apuntar(${literal(texto)}, ${fechaBase?.let { literal(it) } ?: "null"})")
        }
        return withContext(Dispatchers.Default) {
            // evaluateJavascript devuelve el valor en JSON: aquí, una cadena que a su vez es JSON.
            val salida = JsonBitacora.parseToJsonElement(json) as JsonPrimitive
            check(salida.isString) { "el intérprete no ha respondido" }
            ApunteInterpretado.desdeJson(salida.content)
        }
    }

    private fun literal(s: String) = JsonPrimitive(s).toString().replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
}
