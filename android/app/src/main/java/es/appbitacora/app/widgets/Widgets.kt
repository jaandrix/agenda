package es.appbitacora.app.widgets

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews
import es.appbitacora.app.R
import es.appbitacora.app.datos.AplicarOperaciones
import es.appbitacora.app.datos.Cosa
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.VistaInicio
import es.appbitacora.app.nucleo.AlmacenLocal
import es.appbitacora.app.nucleo.Preferencias
import es.appbitacora.app.nucleo.ProgramadorAvisos
import java.time.ZonedDateTime
import java.time.temporal.ChronoUnit

/// Lo que enseñan los widgets, ya decidido y sin nada de Android: así se prueba.
class DatosWidget(val cuenta: String, val quedan: List<Cosa>, val dias: List<Dia>, val siguiente: Pair<String, String>?) {
    class Dia(val letra: String, val numero: Int, val hoy: Boolean, val conCosas: Boolean)

    companion object {
        fun de(doc: DocumentoBitacora, ahora: ZonedDateTime = Fechas.ahora()): DatosWidget {
            val v = VistaInicio.desde(doc, ahora)
            // De 0:00 a 4:00 el día sigue siendo el de ayer.
            val minuto = ahora.hour * 60 + ahora.minute + ChronoUnit.DAYS.between(v.hoy, ahora.toLocalDate()).toInt() * 1440
            val quedan = v.agenda.filter { c -> !c.hecha && (c.evento == null || c.hora == null || Fechas.minutosCiviles(c.hora) > minuto - 60) }
            val hoyMismo = quedan.firstOrNull { it.evento != null && it.hora != null }
            val siguiente = hoyMismo?.let { it.titulo to "hoy, ${it.hora}" } ?: v.semana.filter { it > v.hoy }.firstNotNullOfOrNull { d ->
                VistaInicio.desde(doc, ahora, d).agenda.firstOrNull { it.evento != null }?.let { it.titulo to Fechas.relativa(d, v.hoy).substringBefore(" ") + (it.hora?.let { h -> ", $h" } ?: "") }
            }
            return DatosWidget(v.contexto, quedan, v.semana.map { Dia(Fechas.diasCortos[it.dayOfWeek.value - 1].take(1), it.dayOfMonth, it == v.hoy, it in v.tipos) }, siguiente)
        }
    }
}

// Los widgets del escritorio (bloque H). Leen la copia local, nunca la red, y no se guarda nada aparte. Con el bloqueo puesto
// no enseñan nada: están a la vista de cualquiera.
object Widgets {
    private val clases = listOf(WidgetHoy::class.java, WidgetSemana::class.java, WidgetRapido::class.java)

    fun puestos(c: Context): Boolean = AppWidgetManager.getInstance(c)?.let { m -> clases.any { m.getAppWidgetIds(ComponentName(c, it)).isNotEmpty() } } == true

    /// `doc` null: se lee del disco.
    fun actualizar(c: Context, doc: DocumentoBitacora? = null) {
        if (!puestos(c)) return
        val m = AppWidgetManager.getInstance(c)
        val p = Preferencias(c)
        val datos = if (p.bloqueo) null else (doc ?: p.uid?.let { visible(c, it) })?.let { DatosWidget.de(it) }
        val sinDatos = if (p.bloqueo) "bloqueada." else "abre bitácora para empezar."
        for (id in m.getAppWidgetIds(ComponentName(c, WidgetHoy::class.java))) m.updateAppWidget(id, hoy(c, datos, sinDatos, filas(m.getAppWidgetOptions(id))))
        for (id in m.getAppWidgetIds(ComponentName(c, WidgetSemana::class.java))) m.updateAppWidget(id, semana(c, datos, sinDatos))
        for (id in m.getAppWidgetIds(ComponentName(c, WidgetRapido::class.java))) m.updateAppWidget(id, rapido(c))
    }

    /// Lo último de la nube con lo que falte por subir encima, como lo enseña la app.
    private fun visible(c: Context, uid: String): DocumentoBitacora? {
        val almacen = AlmacenLocal(c.filesDir)
        val base = almacen.leerBase(uid) ?: return null
        val cola = almacen.pendientes(uid)
        return if (cola.isEmpty()) base else AplicarOperaciones.sobre(base, cola.map { it.operacion }).first
    }

    /// En vertical vale el alto máximo que da el escritorio.
    private fun filas(o: Bundle): Int = ((o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 110) - 76) / 30).coerceIn(1, 12)

    fun hoy(c: Context, d: DatosWidget?, sinDatos: String, filas: Int): RemoteViews = RemoteViews(c.packageName, R.layout.widget_hoy).apply {
        setTextViewText(R.id.w_cuenta, d?.cuenta ?: sinDatos)
        setOnClickPendingIntent(android.R.id.background, ProgramadorAvisos.abrir(c, "home"))
        setOnClickPendingIntent(R.id.w_apuntar, ProgramadorAvisos.abrir(c, "apuntar"))
        removeAllViews(R.id.w_filas)
        val l = d?.quedan.orEmpty()
        val caben = if (l.size > filas) filas - 1 else filas
        fun fila(titulo: String, hora: String) = addView(R.id.w_filas, RemoteViews(c.packageName, R.layout.widget_fila).apply {
            setTextViewText(R.id.w_titulo, titulo)
            setTextViewText(R.id.w_hora, hora)
        })
        l.take(caben).forEach { fila(it.titulo, it.hora ?: "") }
        if (l.size > caben) fila(if (caben == 0) "${l.size} cosas para hoy." else "y ${l.size - caben} más.", "")
    }

    fun semana(c: Context, d: DatosWidget?, sinDatos: String): RemoteViews = RemoteViews(c.packageName, R.layout.widget_semana).apply {
        setOnClickPendingIntent(android.R.id.background, ProgramadorAvisos.abrir(c, "calendar"))
        removeAllViews(R.id.w_dias)
        d?.dias?.forEach { x ->
            addView(R.id.w_dias, RemoteViews(c.packageName, R.layout.widget_dia).apply {
                setTextViewText(R.id.w_letra, x.letra)
                setTextViewText(R.id.w_numero, "${x.numero}")
                setViewVisibility(R.id.w_punto, if (x.conCosas) View.VISIBLE else View.INVISIBLE)
                if (x.hoy) {
                    setInt(R.id.w_dia, "setBackgroundResource", R.drawable.w_hoy)
                    listOf(R.id.w_letra, R.id.w_numero).forEach { setTextColor(it, c.getColor(R.color.w_sobre_boton)) }
                }
            })
        }
        setTextViewText(R.id.w_titulo, if (d == null) sinDatos else d.siguiente?.first ?: "nada más esta semana.")
        setTextViewText(R.id.w_hora, d?.siguiente?.second ?: "")
    }

    fun rapido(c: Context): RemoteViews = RemoteViews(c.packageName, R.layout.widget_rapido).apply {
        setOnClickPendingIntent(R.id.w_gasto, ProgramadorAvisos.abrir(c, "gasto"))
        setOnClickPendingIntent(R.id.w_ingreso, ProgramadorAvisos.abrir(c, "ingreso"))
        setOnClickPendingIntent(R.id.w_apuntar, ProgramadorAvisos.abrir(c, "apuntar"))
    }
}

/// Todos se pintan igual: cuando el sistema lo pide (cada media hora) o al cambiar de tamaño.
abstract class WidgetBase : AppWidgetProvider() {
    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) = pintar(c)
    override fun onAppWidgetOptionsChanged(c: Context, m: AppWidgetManager, id: Int, o: Bundle) = pintar(c)

    private fun pintar(c: Context) {
        val espera = goAsync()
        Thread { try { runCatching { Widgets.actualizar(c.applicationContext) } } finally { espera?.finish() } }.start()
    }
}

class WidgetHoy : WidgetBase()
class WidgetSemana : WidgetBase()
class WidgetRapido : WidgetBase()
