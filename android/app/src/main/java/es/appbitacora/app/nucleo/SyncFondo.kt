package es.appbitacora.app.nucleo

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import es.appbitacora.app.AppEstado
import es.appbitacora.app.Entorno
import es.appbitacora.app.datos.AvisosDeseados
import es.appbitacora.app.widgets.Widgets
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

// Cada pocas horas, con red y la app cerrada: baja lo último, sube lo que quedara y rehace avisos y widgets. La copia y la
// cola del disco solo las puede llevar un motor a la vez: con la app viva lo hace el suyo, y al abrirla espera a que este acabe.
object SyncFondo {
    private const val TRABAJO = 71
    private const val CADA = 3 * 3_600_000L
    private val turno = Mutex()
    @Volatile private var viva: AppEstado? = null

    suspend fun abrirApp(a: AppEstado) {
        viva = a
        turno.withLock { }
    }

    fun cerrarApp(a: AppEstado) { if (viva === a) viva = null }

    fun programar(c: Context) {
        val s = c.getSystemService(JobScheduler::class.java) ?: return
        if (s.getPendingJob(TRABAJO) != null) return
        s.schedule(JobInfo.Builder(TRABAJO, ComponentName(c, TrabajoSync::class.java)).setPeriodic(CADA).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).build())
    }

    fun quitar(c: Context) { c.getSystemService(JobScheduler::class.java)?.cancel(TRABAJO) }

    suspend fun ponerAlDia(c: Context) {
        val app = turno.withLock { viva ?: return aSolas(c) }
        app.ponerAlDia()
    }

    private suspend fun aSolas(c: Context) {
        val cliente = ClienteSupabase(transporte = Entorno.transporte)
        val auth = AuthRepositorio(cliente, AlmacenSesionCifrado(c))
        val sesion = auth.sesionGuardada() ?: return quitar(c)
        val motor = MotorSync(auth, RemotoSupabase(cliente), AlmacenLocal(c.filesDir), sesion.userId)
        try { motor.sincronizar() } catch (e: SesionCerrada) { return quitar(c) }
        val doc = motor.documento.value ?: return
        ProgramadorAvisos.reconciliar(c, AvisosDeseados.de(doc, System.currentTimeMillis(), Preferencias(c).avisosEventos))
        Widgets.actualizar(c, doc)
    }
}

class TrabajoSync : JobService() {
    private val alcance = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private var tarea: Job? = null

    override fun onStartJob(p: JobParameters): Boolean {
        tarea = alcance.launch {
            runCatching { SyncFondo.ponerAlDia(applicationContext) }
            jobFinished(p, false)
        }
        return true
    }

    // Se ha quedado sin red o sin tiempo: lo pendiente sigue en el disco y se vuelve a probar.
    override fun onStopJob(p: JobParameters): Boolean {
        tarea?.cancel()
        return true
    }
}
