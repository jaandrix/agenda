package es.appbitacora.app

import es.appbitacora.app.widgets.Widgets
import android.os.SystemClock
import es.appbitacora.app.datos.AvisosDeseados
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.DatosObjetivos
import es.appbitacora.app.datos.FotoImportacion
import es.appbitacora.app.datos.JsonBitacora
import es.appbitacora.app.datos.OperacionObjetivo
import es.appbitacora.app.nucleo.BuscadorPortadas
import es.appbitacora.app.nucleo.Destino
import es.appbitacora.app.nucleo.EstadoOcio
import es.appbitacora.app.nucleo.Huella
import es.appbitacora.app.nucleo.Imagenes
import es.appbitacora.app.nucleo.ProgramadorAvisos
import kotlinx.coroutines.flow.collectLatest
import android.app.Application
import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import android.net.Network
import android.net.Uri
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import es.appbitacora.app.datos.Apartados
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.TareaPlan
import es.appbitacora.app.datos.texto
import es.appbitacora.app.datos.objeto
import es.appbitacora.app.datos.lista
import es.appbitacora.app.datos.js
import es.appbitacora.app.datos.get
import es.appbitacora.app.nucleo.AlmacenLocal
import es.appbitacora.app.nucleo.AlmacenSesionCifrado
import es.appbitacora.app.nucleo.AuthRepositorio
import es.appbitacora.app.nucleo.ClienteSupabase
import es.appbitacora.app.nucleo.Entrada
import es.appbitacora.app.nucleo.ErrorAcceso
import es.appbitacora.app.nucleo.ErrorFinanzas
import es.appbitacora.app.nucleo.ErrorRed
import es.appbitacora.app.nucleo.FinSync
import es.appbitacora.app.nucleo.InterpreteApuntar
import es.appbitacora.app.nucleo.MotorFinanzas
import es.appbitacora.app.nucleo.MotorParado
import es.appbitacora.app.nucleo.MotorSync
import es.appbitacora.app.nucleo.PreciosInversion
import es.appbitacora.app.nucleo.Preferencias
import es.appbitacora.app.nucleo.RemotoSupabase
import es.appbitacora.app.nucleo.SesionCerrada
import es.appbitacora.app.nucleo.SyncFondo
import es.appbitacora.app.nucleo.ArchivosPorHttp
import es.appbitacora.app.nucleo.TransporteArchivos
import es.appbitacora.app.nucleo.Servidor
import es.appbitacora.app.nucleo.EstadoBandeja
import es.appbitacora.app.nucleo.EstadoDocumentos
import es.appbitacora.app.nucleo.EstadoSocial
import es.appbitacora.app.nucleo.RepositorioSocial
import es.appbitacora.app.nucleo.RepositorioDocumentos
import es.appbitacora.app.nucleo.Transporte
import es.appbitacora.app.nucleo.porHttp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull

sealed class Fase {
    object Cargando : Fase()
    object Acceso : Fase()
    /// Contraseña bien; falta el código de dos pasos.
    object Codigo : Fase()
    data class Dentro(val motor: MotorSync, val correo: String?) : Fase()
}

/// Por dónde habla la app con el servidor. Las pruebas en el emulador ponen aquí una nube falsa antes de abrirla.
object Entorno {
    @Volatile var transporte: Transporte = ::porHttp
    @Volatile var archivos: TransporteArchivos = ArchivosPorHttp
}

// AppCoordinator.swift, en pequeño: decide si se ve el acceso o la app, y arranca la sincronización de la cuenta.
class AppEstado(app: Application) : AndroidViewModel(app) {
    private val cliente = ClienteSupabase(transporte = Entorno.transporte)
    private val auth = AuthRepositorio(cliente, AlmacenSesionCifrado(app))
    private val remoto = RemotoSupabase(cliente)
    private val almacen = AlmacenLocal(app.filesDir)
    // De uno en uno y en orden: dos toques seguidos se guardan en el orden en que se dieron.
    private val trabajo = Dispatchers.IO.limitedParallelism(1)
    val preferencias = Preferencias(app)
    val interprete = InterpreteApuntar(app)
    val finanzas = MotorFinanzas(app)
    val destino = Destino(Entorno.transporte)
    private val servidor = Servidor(cliente, auth, Entorno.archivos)
    val documentos = EstadoDocumentos(RepositorioDocumentos(app, servidor), viewModelScope, ::avisar) { hacer(it) }
    val social = EstadoSocial(RepositorioSocial(servidor), viewModelScope, ::avisar, ::guardar)

    val ocio = EstadoOcio(Imagenes(app, Entorno.archivos), BuscadorPortadas(servidor, Entorno.transporte), preferencias, viewModelScope, ::guardar)

    val precios = PreciosInversion(servidor, finanzas, preferencias, ::guardar)
    val bandeja = EstadoBandeja(servidor, ::guardar, ::avisar)

    private val _fase = MutableStateFlow<Fase>(Fase.Cargando)
    val fase: StateFlow<Fase> = _fase.asStateFlow()
    private val _error = MutableStateFlow<String?>(null)
    val error: StateFlow<String?> = _error.asStateFlow()
    private val _entrando = MutableStateFlow(false)
    val entrando: StateFlow<Boolean> = _entrando.asStateFlow()
    private val _apariencia = MutableStateFlow(preferencias.apariencia)
    val apariencia: StateFlow<String> = _apariencia.asStateFlow()
    private val _avisos = MutableSharedFlow<String>(extraBufferCapacity = 4, onBufferOverflow = BufferOverflow.DROP_OLDEST)
    val avisos: SharedFlow<String> = _avisos.asSharedFlow()

    private val _avisosEventos = MutableStateFlow(preferencias.avisosEventos)
    val avisosEventos: StateFlow<Boolean> = _avisosEventos.asStateFlow()
    private val _bloqueo = MutableStateFlow(preferencias.bloqueo)
    val bloqueo: StateFlow<Boolean> = _bloqueo.asStateFlow()
    private val _bloqueada = MutableStateFlow(preferencias.bloqueo)
    val bloqueada: StateFlow<Boolean> = _bloqueada.asStateFlow()
    // La huella se pide sola una vez por bloqueo: si se cancela, queda el botón.
    private var pedirHuella = true
    private var salidaCorta = false
    private var fueraDesde = 0L
    private var vigilante: Job? = null

    private var reintento: Job? = null
    private var espera = ESPERA_MINIMA

    private val conectividad = app.getSystemService(ConnectivityManager::class.java)
    private val alVolverLaRed = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) { viewModelScope.launch { espera = ESPERA_MINIMA; sincronizar() } }
    }

    init {
        viewModelScope.launch {
            // Con sesión guardada se entra ya con la copia local y se comprueba la sesión al sincronizar.
            val s = withContext(Dispatchers.IO) { auth.sesionGuardada() }
            if (s == null) { _bloqueada.value = false; _fase.value = Fase.Acceso } else abrir(s.userId, s.email)
        }
        runCatching { conectividad?.registerDefaultNetworkCallback(alVolverLaRed) }
    }

    override fun onCleared() {
        SyncFondo.cerrarApp(this)
        runCatching { conectividad?.unregisterNetworkCallback(alVolverLaRed) }
    }

    private suspend fun abrir(uid: String, correo: String?) {
        SyncFondo.abrirApp(this)
        SyncFondo.programar(getApplication())
        val motor = MotorSync(auth, remoto, almacen, uid, trabajo)
        motor.cargar()
        _error.value = null
        preferencias.uid = uid
        _fase.value = Fase.Dentro(motor, correo)
        vigilante?.cancel()
        // Con una espera: marcar cinco cosas seguidas no rehace los avisos cinco veces.
        vigilante = viewModelScope.launch { motor.documento.collectLatest { delay(1_500); reconciliar() } }
        sincronizar()
        interprete.precalentar()
    }

    private fun conAcceso(f: suspend () -> Unit) {
        if (_entrando.value) return
        _entrando.value = true
        _error.value = null
        viewModelScope.launch {
            try {
                f()
            } catch (e: ErrorAcceso) {
                _error.value = e.message
            } catch (e: ErrorRed.SinConexion) {
                _error.value = "sin conexión. prueba otra vez en un momento."
            } catch (e: Exception) {
                _error.value = "no se pudo entrar. prueba otra vez en un momento."
            } finally {
                _entrando.value = false
            }
        }
    }

    fun entrar(correo: String, clave: String) = conAcceso {
        when (val r = withContext(Dispatchers.IO) { auth.entrar(correo, clave) }) {
            is Entrada.Dentro -> abrir(r.sesion.userId, r.sesion.email)
            Entrada.FaltaCodigo -> _fase.value = Fase.Codigo
        }
    }

    fun verificar(codigo: String) = conAcceso {
        val s = withContext(Dispatchers.IO) { auth.verificar(codigo) }
        abrir(s.userId, s.email)
    }

    fun volverAlAcceso() {
        auth.olvidarAMedias()
        _error.value = null
        _fase.value = Fase.Acceso
    }

    fun sincronizar() {
        val f = _fase.value as? Fase.Dentro ?: return
        reintento?.cancel()
        reintento = null
        viewModelScope.launch {
            try {
                when (f.motor.sincronizar()) {
                    FinSync.BIEN -> { espera = ESPERA_MINIMA; bandeja.revisar(f.motor) }
                    FinSync.REINTENTAR -> {
                        val ms = espera
                        espera = minOf(espera * 2, ESPERA_MAXIMA)
                        reintento?.cancel()
                        reintento = viewModelScope.launch { delay(ms); reintento = null; sincronizar() }
                    }
                    FinSync.PARAR -> {}
                }
            } catch (e: SesionCerrada) {
                // La cola se queda en el móvil: sube cuando se vuelva a entrar con esta cuenta.
                if (_fase.value !== f) return@launch
                f.motor.cerrar(borrar = false)
                _error.value = e.message
                _bloqueada.value = false
                _fase.value = Fase.Acceso
            }
        }
    }

    /// Lo que pide el trabajo de fondo si la app sigue viva: con este motor, no con otro sobre los mismos archivos.
    suspend fun ponerAlDia() {
        val f = _fase.value as? Fase.Dentro ?: return
        try { f.motor.sincronizar() } catch (e: SesionCerrada) { return sincronizar() }
        reconciliar()
    }

    private suspend fun reconciliar() {
        val doc = (_fase.value as? Fase.Dentro)?.motor?.documento?.value ?: return
        val conEventos = _avisosEventos.value
        withContext(Dispatchers.Default) {
            runCatching { ProgramadorAvisos.reconciliar(getApplication(), AvisosDeseados.de(doc, System.currentTimeMillis(), conEventos)) }
            runCatching { Widgets.actualizar(getApplication(), doc) }
        }
    }

    fun ponerAvisosEventos(si: Boolean) {
        preferencias.avisosEventos = si
        _avisosEventos.value = si
        viewModelScope.launch { reconciliar() }
    }

    fun ponerBloqueo(si: Boolean) {
        preferencias.bloqueo = si
        _bloqueo.value = si
        viewModelScope.launch { reconciliar() }
    }

    fun desbloquear() { _bloqueada.value = false }

    fun tocaPedirHuella(): Boolean {
        // Sin PIN en el móvil no hay con qué abrir: se apaga para no dejar a nadie fuera.
        if (!Huella.disponible(getApplication())) { ponerBloqueo(false); desbloquear(); return false }
        return pedirHuella.also { pedirHuella = false }
    }

    /// Se sale un momento a elegir una foto: al volver no se pide la huella, salvo que se tarde.
    fun saleUnMomento() { salidaCorta = true }

    fun alVolver() {
        if (salidaCorta && SystemClock.elapsedRealtime() - fueraDesde > 60_000) bloquear()
        salidaCorta = false
    }

    private fun bloquear() {
        if (!_bloqueo.value || _fase.value !is Fase.Dentro || _bloqueada.value) return
        pedirHuella = true
        _bloqueada.value = true
    }

    /// En pausa no se reintenta solo; al volver, MainActivity sincroniza.
    fun alPausar() {
        fueraDesde = SystemClock.elapsedRealtime()
        if (!salidaCorta) bloquear()
        viewModelScope.launch { reconciliar() }
        reintento?.cancel()
        reintento = null
    }

    /// Guarda los cambios en el móvil, los enseña y los sube. False si no se han podido guardar (lo escrito no se pierde).
    suspend fun guardar(ops: List<Operacion>): Boolean {
        val f = _fase.value as? Fase.Dentro ?: return false
        if (ops.isEmpty()) return true
        try {
            f.motor.encolar(ops)
        } catch (e: java.io.IOException) {
            avisar("no se pudo guardar en este móvil.")
            return false
        } catch (e: SesionCerrada) {
            return false
        }
        sincronizar()
        return true
    }

    /// Un cambio de Finanzas: lo calcula el motor y se guarda lo que diga. Devuelve su resultado, o null si no se guardó
    /// (ya se ha dicho por qué).
    suspend fun cambiarFinanzas(llamada: String): JsonElement? {
        val doc = (_fase.value as? Fase.Dentro)?.motor?.documento?.value ?: return null
        return try {
            val c = finanzas.cambiar(doc, llamada)
            if (c.operacion != null && !guardar(listOf(c.operacion))) null else c.resultado ?: JsonNull
        } catch (e: ErrorFinanzas) {
            avisar(e.message.orEmpty().replaceFirstChar { it.lowercase() }.trimEnd('.') + ".")
            null
        } catch (e: MotorParado) {
            avisar(e.message.orEmpty())
            null
        }
    }

    /// Los precios de lo invertido, cada minuto con Finanzas a la vista.
    suspend fun actualizarPrecios(forzar: Boolean) { (_fase.value as? Fase.Dentro)?.motor?.documento?.value?.let { precios.actualizar(it, forzar) } }

    suspend fun fotoImportacion(): FotoImportacion? = (_fase.value as? Fase.Dentro)?.let { f -> withContext(Dispatchers.IO) { almacen.fotoImportacion(f.motor.uid) } }
    suspend fun guardarFotoImportacion(foto: FotoImportacion?) {
        val f = _fase.value as? Fase.Dentro ?: return
        withContext(Dispatchers.IO) { almacen.guardarFotoImportacion(f.motor.uid, foto) }
    }

    private val dandoPorHechos = mutableSetOf<String>()

    /// Lo que se cuenta solo, medido. El que llega a su meta se da por conseguido, con lo que llevaba ese día (objetivosRevisar).
    suspend fun medirObjetivos(doc: DocumentoBitacora): DatosObjetivos? {
        val d = try {
            JsonBitacora.decodeFromJsonElement(DatosObjetivos.serializer(), finanzas.objetivos(doc))
        } catch (e: ErrorFinanzas) { return null } catch (e: MotorParado) { return null } catch (e: SerializationException) { return null }
        for (m in d.objetivos) if (m.llega && dandoPorHechos.add(m.id)) {
            if (cambiarObjetivo(m.id, "objetivosCambiar", listOf(m.id, "conseguir")) == null) avisar("objetivo conseguido.")
            dandoPorHechos.remove(m.id)
        }
        return d
    }

    /// objetivosCambiar (conseguir, abrir, fijar) y objetivosGuardar. Null si se ha guardado; si no, por qué.
    suspend fun cambiarObjetivo(id: String, funcion: String, textos: List<String>, nuevo: Boolean = false): String? {
        val doc = (_fase.value as? Fase.Dentro)?.motor?.documento?.value ?: return "no se pudo guardar."
        return try {
            val op = OperacionObjetivo.campos(id, finanzas.objetivos(doc, MotorFinanzas.llamada(funcion, *textos.toTypedArray())), nuevo)
            if (op == null || guardar(listOf(op))) null else "no se pudo guardar."
        } catch (e: ErrorFinanzas) {
            e.message.orEmpty().replaceFirstChar { it.lowercase() }
        } catch (e: MotorParado) {
            "no se pudo guardar."
        }
    }

    /// Mientras se escribe: el nombre propuesto y cuánto se lleva ya.
    suspend fun vistaObjetivo(borrador: String): JsonElement? {
        val doc = (_fase.value as? Fase.Dentro)?.motor?.documento?.value ?: return null
        return try { finanzas.objetivos(doc, MotorFinanzas.llamada("objetivosVista", borrador)) } catch (e: ErrorFinanzas) { null } catch (e: MotorParado) { null }
    }

    fun tocarObjetivo(id: String, que: String) { viewModelScope.launch { cambiarObjetivo(id, "objetivosCambiar", listOf(id, que))?.let(::avisar) } }

    /// Lo que la web apunta sola al abrir Finanzas (cargos de suscripciones, gastos programados, el punto del mes).
    fun prepararFinanzas() {
        viewModelScope.launch {
            val doc = (_fase.value as? Fase.Dentro)?.motor?.documento?.value ?: return@launch
            val op = try { finanzas.preparar(doc) } catch (e: ErrorFinanzas) { null } catch (e: MotorParado) { null }
            if (op != null) guardar(listOf(op))
        }
    }

    fun hacer(vararg ops: Operacion) { viewModelScope.launch { guardar(ops.toList()) } }

    fun marcar(t: TareaPlan) = hacer(Operacion.MarcarTarea(t.id, !t.hecha, System.currentTimeMillis()))

    fun abrirWeb(contexto: Context, vista: String) {
        val i = Intent(Intent.ACTION_VIEW, Uri.parse(Apartados.web(vista)))
        if (runCatching { contexto.startActivity(i) }.isFailure) avisar("no hay navegador para abrir la web.")
    }

    fun abrirEnlace(contexto: Context, url: String) {
        if (runCatching { contexto.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }.isFailure) avisar("no se pudo abrir el enlace.")
    }

    /// actualizarPedido: la función pregunta al transportista y guarda lo que diga en la nube; luego se trae. Devuelve qué contar.
    suspend fun consultarPedido(id: String): String {
        val fallo = "no se pudo actualizar el pedido."
        return try {
            // Antes sube lo que quede en la cola: un pedido recién apuntado aún no está allí.
            ponerAlDia()
            val r = servidor.pedir("functions/v1/seguimiento-pedidos", "POST", tiempoMs = 25_000) { objeto("pedido" to js(id)).toString() }
            if (!r.ok) return fallo
            val informe = JsonBitacora.parseToJsonElement(r.cuerpo)["resumen"].lista?.firstOrNull()["informe"].lista?.firstOrNull() ?: return "este número aún no se puede seguir solo."
            if (informe["error"] != null) return "el transportista no contesta ahora."
            ponerAlDia()
            if (informe["a"].texto != null && informe["a"].texto != informe["de"].texto) "pedido actualizado." else "sin novedades."
        } catch (_: java.io.IOException) { fallo } catch (_: SerializationException) { fallo } catch (_: SesionCerrada) { fallo }
    }

    /// La aplicación de mapas que tenga el móvil; si no hay ninguna, la web.
    fun abrirMapa(contexto: Context, lugar: String) {
        val q = Uri.encode(lugar)
        if (listOf("geo:0,0?q=$q", "https://www.openstreetmap.org/search?query=$q").none { u -> runCatching { contexto.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(u))) }.isSuccess }) avisar("no hay con qué abrir el mapa.")
    }

    fun avisar(texto: String) { _avisos.tryEmit(texto) }

    fun ponerApariencia(v: String) {
        preferencias.apariencia = v
        _apariencia.value = v
    }

    /// Sale de este móvil y borra lo suyo (la pantalla pregunta antes si hay cambios sin subir).
    fun salir() {
        val f = _fase.value as? Fase.Dentro ?: return
        _error.value = null
        _fase.value = Fase.Acceso
        reintento?.cancel()
        vigilante?.cancel()
        _bloqueada.value = false
        viewModelScope.launch {
            SyncFondo.quitar(getApplication())
            documentos.olvidar()
            social.olvidar()
            bandeja.olvidar()
            ocio.imagenes.olvidar()
            f.motor.cerrar(borrar = true)
            preferencias.olvidar(f.motor.uid)
            _bloqueo.value = false
            _avisosEventos.value = false
            withContext(Dispatchers.Default) { ProgramadorAvisos.olvidar(getApplication()); Widgets.actualizar(getApplication()) }
            precios.olvidar()
            finanzas.olvidar()
            withContext(Dispatchers.IO) { auth.salir() }
        }
    }

    private companion object {
        const val ESPERA_MINIMA = 5_000L
        const val ESPERA_MAXIMA = 300_000L
    }
}
