package es.appbitacora.app.nucleo

import android.content.Context
import android.net.Uri
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import es.appbitacora.app.datos.ArchivoDocumento
import es.appbitacora.app.datos.LecturaDocumentos
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionDocumento
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

/// Lo que se ve de los archivos. Vive con la app y no con la pantalla: una subida a medias sigue aunque se cambie de apartado.
class EstadoDocumentos(private val repo: RepositorioDocumentos, private val alcance: CoroutineScope, private val avisar: (String) -> Unit, private val hacer: (Operacion) -> Unit) {
    var archivos by mutableStateOf<List<ArchivoDocumento>?>(null)
        private set
    var error by mutableStateOf<String?>(null)
        private set
    /// Lo que está en marcha: «abriendo», «subiendo»…
    var ocupado by mutableStateOf<String?>(null)
        private set
    private var trabajo: Job? = null
    private var carga: Job? = null

    fun cargar() {
        if (carga?.isActive == true) return
        carga = alcance.launch { probar({ error = it }) { archivos = repo.lista(); error = null } }
    }

    fun abrir(desde: Context, a: ArchivoDocumento, antesDeSalir: () -> Unit) = unaCosa("abriendo ${a.titulo}…") {
        val f = repo.bajar(a)
        antesDeSalir()
        if (!repo.abrir(desde, f)) avisar("no hay ninguna app para abrir este archivo.")
    }

    fun subir(uri: Uri) = unaCosa("subiendo…") { repo.subir(uri); avisar("documento subido."); recargar() }

    fun renombrar(a: ArchivoDocumento, nombre: String) {
        val ext = a.nombre.lastIndexOf('.').let { if (it > 0) a.nombre.drop(it) else "" }
        val nuevo = LecturaDocumentos.nombreLimpio(nombre.trim() + ext)
        if (nombre.isBlank() || nombre.trim() == a.titulo || nuevo == a.nombre) return
        unaCosa("cambiando el nombre…") {
            repo.renombrar(a.nombre, nuevo)
            hacer(OperacionDocumento.Archivo(a.nombre, nuevo))
            avisar("nombre cambiado.")
            recargar()
        }
    }

    fun borrar(a: ArchivoDocumento) = unaCosa("borrando…") {
        repo.borrar(a.nombre)
        hacer(OperacionDocumento.Archivo(a.nombre, ""))
        avisar("documento borrado.")
        recargar()
    }

    fun olvidar() {
        trabajo?.cancel()
        carga?.cancel()
        archivos = null
        error = null
        ocupado = null
        repo.limpiar()
    }

    private suspend fun recargar() { archivos = repo.lista(); error = null }

    private fun unaCosa(que: String, f: suspend () -> Unit) {
        if (trabajo?.isActive == true) return
        trabajo = alcance.launch {
            ocupado = que
            try { probar(avisar, f) } finally { ocupado = null }
        }
    }

    private suspend fun probar(decir: (String) -> Unit, f: suspend () -> Unit) {
        try { f() }
        catch (e: ErrorDocumento) { decir(e.message.orEmpty()) }
        catch (e: ErrorRed) { decir(if (e == ErrorRed.SinConexion) "sin conexión: los archivos necesitan internet." else "el servidor no responde.") }
        catch (e: SesionCerrada) { decir("la sesión ha caducado.") }
    }
}
