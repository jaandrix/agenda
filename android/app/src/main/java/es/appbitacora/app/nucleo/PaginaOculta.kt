package es.appbitacora.app.nucleo

import android.annotation.SuppressLint
import android.content.Context
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebView
import android.webkit.WebViewClient
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.json.JsonPrimitive

class MotorParado(mensaje: String) : Exception(mensaje)

// El motor del WebView del sistema con una página vacía que nunca se enseña, sin red ni acceso a archivos: donde en el
// iPhone el código de la web corre en JavaScriptCore, aquí corre en esto. Los guiones se copian a los assets al compilar
// (app/build.gradle.kts), así la web, el iPhone y Android calculan con los mismos archivos.
class PaginaOculta(private val contexto: Context, private val carpeta: String, private val guiones: List<String>, private val prueba: String) {
    private val cerrojo = Mutex()
    private var web: WebView? = null
    private var esperando: CompletableDeferred<String>? = null

    /// Usa la página de uno en uno. `nueva` avisa de que se acaba de cargar y no tiene nada puesto.
    suspend fun <T> usar(f: suspend (evaluar: suspend (String) -> String, nueva: Boolean) -> T): T = withContext(Dispatchers.Main) {
        cerrojo.withLock {
            val nueva = web == null
            val w = web ?: withTimeoutOrNull(60_000) { cargar() } ?: throw MotorParado("el motor de cálculo no ha arrancado.")
            val r = withTimeoutOrNull(30_000) { Listo(f({ evaluar(w, it) }, nueva)) }
            if (r == null) {
                soltar()
                throw MotorParado("el motor de cálculo no responde.")
            }
            r.valor
        }
    }

    private class Listo<T>(val valor: T)

    suspend fun cerrar() = withContext(Dispatchers.Main) { cerrojo.withLock { soltar() } }

    private fun soltar() {
        web?.destroy()
        web = null
    }

    @SuppressLint("SetJavaScriptEnabled")
    private suspend fun cargar(): WebView {
        val textos = withContext(Dispatchers.IO) { guiones.map { n -> contexto.assets.open("$carpeta/$n").use { it.readBytes().toString(Charsets.UTF_8) } } }
        val w = WebView(contexto)
        w.settings.javaScriptEnabled = true
        w.settings.blockNetworkLoads = true
        w.settings.allowFileAccess = false
        w.settings.allowContentAccess = false
        val lista = CompletableDeferred<Unit>()
        w.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView?, url: String?) { lista.complete(Unit) }

            // Si Android cierra el proceso de la página para ahorrar memoria, se vuelve a cargar la próxima vez.
            override fun onRenderProcessGone(view: WebView?, detail: RenderProcessGoneDetail?): Boolean {
                if (web === w) web = null
                w.destroy()
                esperando?.completeExceptionally(MotorParado("el motor de cálculo se ha cerrado. prueba otra vez."))
                return true
            }
        }
        try {
            preparar(w, textos, lista)
        } catch (e: Throwable) {
            if (web !== w) w.destroy()
            throw e
        }
        web = w
        return w
    }

    private suspend fun preparar(w: WebView, textos: List<String>, lista: CompletableDeferred<Unit>) {
        w.loadDataWithBaseURL(null, "<!doctype html><title>$carpeta</title><body>", "text/html", "utf-8", null)
        lista.await()
        textos.forEach { evaluar(w, "$it\n;true") }
        if (evaluar(w, prueba) != "true") throw MotorParado("este móvil lleva un Android System WebView antiguo. actualízalo en Google Play.")
    }

    private suspend fun evaluar(w: WebView, js: String): String {
        val r = CompletableDeferred<String>()
        esperando = r
        w.evaluateJavascript(js) { r.complete(it ?: "null") }
        return r.await()
    }

    companion object {
        fun literal(s: String) = JsonPrimitive(s).toString().replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
    }
}
