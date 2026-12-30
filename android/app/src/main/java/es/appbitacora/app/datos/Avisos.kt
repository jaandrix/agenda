package es.appbitacora.app.datos

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.YearMonth

/// Un aviso que pone este móvil. `vista` es el apartado que abre al tocarlo.
@Serializable
data class Aviso(val id: String, val titulo: String, val cuerpo: String, val cuandoMs: Long, val vista: String)

// Recordatorios.swift y AvisosLocales.swift: qué avisos tocan, sacados del documento cada vez que cambia.
object AvisosDeseados {
    /// `recordatorio` de una tarea: {"tipo":"hora"} (a su hora) o {"tipo":"fecha","cuando":"AAAA-MM-DDTHH:MM"}, en hora de Madrid.
    fun cuando(r: JsonElement?, dia: String?, hora: String?): LocalDateTime? {
        val texto = when (r["tipo"].texto) {
            "hora" -> if (dia == null || hora.isNullOrEmpty()) null else "${dia}T$hora"
            "fecha" -> r["cuando"].texto
            else -> null
        } ?: return null
        val p = texto.split('-', 'T', ':').mapNotNull { it.trim().toIntOrNull() }
        return if (p.size < 5) null else runCatching { LocalDateTime.of(p[0], p[1], p[2], p[3], p[4]) }.getOrNull()
    }

    fun ms(d: LocalDateTime): Long = d.atZone(Fechas.madrid).toInstant().toEpochMilli()

    fun de(doc: DocumentoBitacora, ahoraMs: Long, conEventos: Boolean): List<Aviso> =
        (tareas(doc, ahoraMs) + if (conEventos) eventos(doc, ahoraMs) else emptyList()).sortedBy { it.cuandoMs }

    /// Las hechas no avisan.
    fun tareas(doc: DocumentoBitacora, ahoraMs: Long): List<Aviso> {
        val r = mutableListOf<Aviso>()
        fun mirar(x: JsonElement, dia: String?) {
            val id = x["id"].comoId ?: return
            if (x["done"].booleano == true) return
            val hora = x["time"].texto ?: ""
            val c = cuando(x["recordatorio"], dia, hora)?.let { ms(it) } ?: return
            if (c > ahoraMs) r.add(Aviso("recordatorio-$id", x["title"].textoLleno ?: "tarea", if (hora.isEmpty()) "recordatorio de bitácora." else "a las $hora.", c, "planner"))
        }
        val p = doc.valor("dayPlanner")
        for ((dia, l) in p["days"].objeto.orEmpty()) l.lista.orEmpty().forEach { mirar(it, dia) }
        p["backlog"].lista.orEmpty().forEach { mirar(it, null) }
        return r
    }

    /// Los de cada evento con hora que tocan en los próximos 30 días; lo que se repite, cada uno de sus días.
    fun eventos(doc: DocumentoBitacora, ahoraMs: Long): List<Aviso> {
        if (doc.valor("preferenciasAvisos")["eventos"].booleano == false) return emptyList()
        val hoy = Fechas.dia(Instant.ofEpochMilli(ahoraMs))
        val limite = ahoraMs + 30 * 86_400_000L
        // Hasta una semana más: el aviso de un evento puede ir siete días por delante.
        val ultimo = hoy.plusDays(38)
        val r = mutableListOf<Aviso>()
        var mes = YearMonth.from(hoy)
        while (mes <= YearMonth.from(ultimo)) {
            for ((dia, lista) in LecturaCalendario.mes(doc, mes)) {
                if (dia < hoy || dia > ultimo) continue
                for (e in lista) for (antes in e.avisos) {
                    val c = momento(dia, e.hora, antes) ?: continue
                    if (c > ahoraMs && c <= limite) r.add(Aviso("evento-${e.id}-$dia" + if (antes == 60) "" else "-$antes", e.titulo, cuerpo(e, antes), c, "calendar"))
                }
            }
            mes = mes.plusMonths(1)
        }
        return r
    }

    /// Los días se restan en el calendario: «un día antes» es a la misma hora aunque esa noche cambie.
    private fun momento(dia: LocalDate, hora: String?, antes: Int): Long? {
        val m = Fechas.minutosCiviles(hora)
        if (m !in 0 until 1440) return null
        return ms(dia.minusDays((antes / 1440).toLong()).atTime(m / 60, m % 60)) - (antes % 1440) * 60_000L
    }

    private fun cuerpo(e: EventoDia, antes: Int): String {
        val dias = antes / 1440
        val previo = when { antes == 0 -> "empieza ahora, "; dias == 0 -> ""; dias == 1 -> "mañana, "; dias == 7 -> "en una semana, "; else -> "en $dias días, " }
        return previo + "a las ${e.hora}" + if (e.lugar.isEmpty()) "." else ", ${e.lugar}."
    }
}

/// Un cumpleaños (LecturaCumples en AvisosView.swift).
data class Cumple(val id: String, val nombre: String, val mes: Int, val dia: Int, val anio: Int?, val notas: String) {
    /// El próximo día que lo cumple, hoy incluido; los del 29 de febrero, el 28 los años que no lo tienen (como el calendario).
    fun proximo(hoy: LocalDate): LocalDate {
        fun en(y: Int) = YearMonth.of(y, mes).let { it.atDay(minOf(dia, it.lengthOfMonth())) }
        return en(hoy.year).takeIf { it >= hoy } ?: en(hoy.year + 1)
    }

    companion object {
        fun leer(doc: DocumentoBitacora, hoy: LocalDate): List<Cumple> = doc.valor("entries").lista.orEmpty().mapNotNull { o ->
            val id = o["id"].comoId ?: return@mapNotNull null
            if (o["type"].texto != "birthday") return@mapNotNull null
            val f = Fechas.desdeIso(o["birthDate"].texto ?: o["date"].texto) ?: return@mapNotNull null
            Cumple(id, (o["title"].textoLleno ?: o["firstName"].texto ?: "").trim().ifEmpty { "sin nombre" }, f.monthValue, f.dayOfMonth,
                if (o["sinAnio"].booleano == true) null else f.year, o["notes"].texto ?: "")
        }.sortedWith(compareBy({ it.proximo(hoy) }, { it.nombre }))
    }
}

/// AVISOS_AUTOMATICOS de la web, en el mismo orden: tipo, título y qué avisa.
object AvisosAutomaticos {
    val lista = listOf(
        Triple("eventos", "eventos.", "antes de cada evento con hora."),
        Triple("aportaciones", "cargos vigilados.", "un cargo que avisa si no aparece en el banco y no ha llegado 3 días después."),
        Triple("estudios", "exámenes y entregas.", "los de hoy y los exámenes de mañana."),
        Triple("documentos", "documentos que caducan.", "a 30 días, 7 días, un día y el mismo día."),
        Triple("pedidos", "envíos.", "cuando un pedido con seguimiento cambia de estado."),
        Triple("reembolsos", "reembolsos atascados.", "un ingreso que lleva más de 7 días pendiente."),
        Triple("cumpleanos", "cumpleaños.", "los de hoy y los de mañana."),
        Triple("ritmo", "ritmo de gasto.", "cuando el día a día va bastante por encima de lo normal en ti."),
        Triple("bandeja", "propuestas.", "cambios de tu ia que llevan más de un día esperando."),
        Triple("semana", "tu semana.", "el domingo a las 20:00, lo que viene."),
        Triple("volver", "si llevas días sin entrar.", "tras 4 días sin abrir bitácora, como mucho uno por semana."),
        Triple("regalos", "regalos de cumpleaños.", "una semana antes, la tarea «pensar regalo»."),
    )

    fun apagados(doc: DocumentoBitacora): Set<String> = doc.valor("preferenciasAvisos").objeto?.filterValues { it.booleano == false }?.keys.orEmpty()

    fun poner(p: JsonObject, tipo: String, activo: Boolean): JsonObject = if (activo) p.sin(tipo) else p.con(tipo to js(false))
}
