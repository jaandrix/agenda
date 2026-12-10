package es.appbitacora.app

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.TareaPlan
import es.appbitacora.app.nucleo.AlmacenLocal
import es.appbitacora.app.nucleo.AlmacenSesionCifrado
import es.appbitacora.app.nucleo.AuthRepositorio
import es.appbitacora.app.nucleo.ClienteSupabase
import es.appbitacora.app.nucleo.ErrorAcceso
import es.appbitacora.app.nucleo.ErrorRed
import es.appbitacora.app.nucleo.MotorSync
import es.appbitacora.app.nucleo.RemotoSupabase
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

sealed class Fase {
    object Acceso : Fase()
    data class Dentro(val motor: MotorSync, val correo: String?) : Fase()
}

// AppCoordinator.swift, en pequeño: decide si se ve el acceso o la app, y arranca la sincronización de la cuenta.
class AppEstado(app: Application) : AndroidViewModel(app) {
    private val cliente = ClienteSupabase()
    private val auth = AuthRepositorio(cliente, AlmacenSesionCifrado(app))
    private val remoto = RemotoSupabase(cliente)
    private val almacen = AlmacenLocal(app.filesDir)

    private val _fase = MutableStateFlow<Fase>(Fase.Acceso)
    val fase: StateFlow<Fase> = _fase.asStateFlow()
    private val _error = MutableStateFlow<String?>(null)
    val error: StateFlow<String?> = _error.asStateFlow()
    private val _entrando = MutableStateFlow(false)
    val entrando: StateFlow<Boolean> = _entrando.asStateFlow()

    init {
        // Con sesión guardada se entra ya con la copia local y se comprueba la sesión al sincronizar.
        auth.sesionGuardada()?.let { abrir(it.userId, it.email) }
    }

    private fun abrir(uid: String, correo: String?) {
        val motor = MotorSync(auth, remoto, almacen, uid)
        _fase.value = Fase.Dentro(motor, correo)
        sincronizar()
    }

    fun entrar(correo: String, clave: String) {
        if (_entrando.value) return
        _entrando.value = true
        _error.value = null
        viewModelScope.launch {
            try {
                val s = auth.entrar(correo, clave)
                abrir(s.userId, s.email)
            } catch (e: ErrorAcceso) {
                _error.value = e.message
            } catch (e: ErrorRed.SinConexion) {
                _error.value = "sin conexión. prueba otra vez en un momento."
            } catch (e: Exception) {
                _error.value = "no se pudo entrar. ${e.message ?: ""}".trim()
            } finally {
                _entrando.value = false
            }
        }
    }

    fun sincronizar() {
        val f = _fase.value as? Fase.Dentro ?: return
        viewModelScope.launch {
            try {
                f.motor.sincronizar()
            } catch (e: ErrorRed.NoAutorizado) {
                _error.value = "tu sesión ha caducado. vuelve a entrar."
                _fase.value = Fase.Acceso
            }
        }
    }

    fun marcar(t: TareaPlan) {
        val f = _fase.value as? Fase.Dentro ?: return
        viewModelScope.launch {
            try {
                f.motor.encolar(Operacion.MarcarTarea(t.id, !t.hecha, System.currentTimeMillis()))
            } catch (e: ErrorRed.NoAutorizado) {
                _fase.value = Fase.Acceso
            }
        }
    }

    fun salir() {
        viewModelScope.launch {
            auth.salir()
            _fase.value = Fase.Acceso
        }
    }
}
