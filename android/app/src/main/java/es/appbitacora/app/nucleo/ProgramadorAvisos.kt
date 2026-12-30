package es.appbitacora.app.nucleo

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import es.appbitacora.app.MainActivity
import es.appbitacora.app.R
import es.appbitacora.app.datos.Aviso
import es.appbitacora.app.datos.JsonBitacora
import kotlinx.serialization.builtins.ListSerializer
import java.io.File

// Los avisos que toca poner se guardan en un archivo y solo hay una alarma puesta, la del siguiente: al sonar enseña lo que
// toque y pone la de después. Así cambiar un evento nunca deja una alarma vieja, y tras apagar el móvil basta con releerlo.
object ProgramadorAvisos {
    private const val EVENTOS = "eventos"
    private const val TAREAS = "tareas"
    /// Lo que no pudo sonar (móvil apagado) se enseña al encenderlo si no es de hace más.
    private const val TARDE = 6 * 3_600_000L
    private val lista = ListSerializer(Aviso.serializer())

    private fun archivo(c: Context) = File(c.filesDir, "avisos.json")

    private fun leer(c: Context): List<Aviso> = runCatching { JsonBitacora.decodeFromString(lista, archivo(c).readText()) }.getOrDefault(emptyList())

    private fun guardar(c: Context, l: List<Aviso>) {
        val tmp = File(c.filesDir, "avisos.json.tmp")
        tmp.writeText(JsonBitacora.encodeToString(lista, l))
        tmp.renameTo(archivo(c))
    }

    fun permitidos(c: Context): Boolean = NotificationManagerCompat.from(c).areNotificationsEnabled()

    /// Lo que toca según el documento de ahora. Lo ya vencido y sin enseñar no se pierde por el camino.
    @Synchronized
    fun reconciliar(c: Context, nuevos: List<Aviso>) {
        val ahora = System.currentTimeMillis()
        val antes = leer(c)
        ensenar(c, antes.filter { it.cuandoMs <= ahora }, ahora)
        val quedan = nuevos.filter { it.cuandoMs > ahora }.sortedBy { it.cuandoMs }
        if (quedan != antes) guardar(c, quedan)
        ponerAlarma(c, quedan.firstOrNull())
    }

    /// La alarma, o el móvil recién encendido, o la hora cambiada.
    @Synchronized
    fun despertar(c: Context) {
        val ahora = System.currentTimeMillis()
        val (vencidos, quedan) = leer(c).partition { it.cuandoMs <= ahora }
        if (vencidos.isNotEmpty()) guardar(c, quedan)
        ensenar(c, vencidos, ahora)
        ponerAlarma(c, quedan.firstOrNull())
    }

    @Synchronized
    fun olvidar(c: Context) {
        archivo(c).delete()
        ponerAlarma(c, null)
        NotificationManagerCompat.from(c).cancelAll()
    }

    private fun ponerAlarma(c: Context, a: Aviso?) {
        val alarmas = c.getSystemService(AlarmManager::class.java) ?: return
        val i = PendingIntent.getBroadcast(c, 0, Intent(c, ReceptorAvisos::class.java).setAction("es.appbitacora.app.AVISO"),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        if (a == null) { alarmas.cancel(i); return }
        // Sin permiso de alarma exacta (se puede quitar en Android 12) suena igual, con unos minutos de margen.
        if (Build.VERSION.SDK_INT < 31 || alarmas.canScheduleExactAlarms()) alarmas.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, a.cuandoMs, i)
        else alarmas.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, a.cuandoMs, i)
    }

    private fun ensenar(c: Context, l: List<Aviso>, ahora: Long) {
        val centro = NotificationManagerCompat.from(c)
        val van = l.filter { it.cuandoMs > ahora - TARDE }
        if (van.isEmpty() || !centro.areNotificationsEnabled()) return
        c.getSystemService(NotificationManager::class.java)?.createNotificationChannels(listOf(
            NotificationChannel(EVENTOS, "eventos", NotificationManager.IMPORTANCE_HIGH),
            NotificationChannel(TAREAS, "tareas", NotificationManager.IMPORTANCE_HIGH),
        ))
        for (a in van) {
            val n = NotificationCompat.Builder(c, if (a.vista == "planner") TAREAS else EVENTOS)
                .setSmallIcon(R.drawable.ic_aviso).setColor(c.getColor(R.color.icono_acento))
                .setContentTitle(a.titulo).setContentText(a.cuerpo).setWhen(a.cuandoMs).setShowWhen(true)
                .setCategory(if (a.vista == "planner") NotificationCompat.CATEGORY_REMINDER else NotificationCompat.CATEGORY_EVENT)
                .setAutoCancel(true).setContentIntent(abrir(c, a.vista)).build()
            try { centro.notify(a.id, 1, n) } catch (e: SecurityException) { return }
        }
    }

    /// Abre la app en un apartado (o en «apuntar»).
    fun abrir(c: Context, vista: String): PendingIntent = PendingIntent.getActivity(c, 0, intentAbrir(c, vista), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    fun intentAbrir(c: Context, vista: String): Intent =
        Intent(c, MainActivity::class.java).setAction(MainActivity.ABRIR + vista).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
}

class ReceptorAvisos : BroadcastReceiver() {
    override fun onReceive(contexto: Context, intent: Intent) {
        val espera = goAsync()
        Thread { try { ProgramadorAvisos.despertar(contexto.applicationContext) } finally { espera.finish() } }.start()
    }
}
