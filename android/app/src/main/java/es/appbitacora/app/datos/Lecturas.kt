package es.appbitacora.app.datos

import es.appbitacora.app.R
import es.appbitacora.app.diseno.TipoPunto
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import java.time.LocalDate
import java.time.YearMonth
import java.time.ZonedDateTime

data class EventoDia(
    val id: String,
    val titulo: String,
    val hora: String?,
    val lugar: String,
    val notas: String,
    val tipo: String,
    val meta: String = "",
    val fin: String? = null,
    /// `eventType` de un evento (social, cine, futbol...): su símbolo y su nombre.
    val tipoEvento: String = "",
    /// Los propios; los que mantiene Estudios se cambian allí.
    val editable: Boolean = false,
    /// Minutos de antelación de sus avisos: una hora si no dice otra cosa.
    val avisos: List<Int> = listOf(60),
    val entradas: Int = 0,
    /// Un día de un evento que se repite: el id de lo guardado y «cada lunes».
    val serie: String? = null,
    val repeticion: String = "",
) {
    /// El de un día de una serie («<id>@<fecha>») no existe en `entries`.
    val idGuardado: String get() = serie ?: id
}

// CategoriaEvento (Features/Eventos/PiezasEventos.swift): las categorías de la web (EVENT_CATEGORIAS, EVENT_TYPE_LABELS y
// EVENT_TYPE_ICONS en js/nucleo.js). Deportes guarda la subcategoría en `eventType` (futbol, f1...), como la web.
object CategoriaEvento {
    val lista = listOf("social", "teatro", "cine", "concierto", "deportes", "estudios", "trabajo", "salud", "hogar", "viajes", "otro")
    val deportes = listOf("futbol", "baloncesto", "f1", "motogp")
    val nombres = mapOf(
        "social" to "social", "teatro" to "teatro", "cine" to "cine", "concierto" to "concierto", "deportes" to "deportes",
        "futbol" to "fútbol", "baloncesto" to "baloncesto", "f1" to "f1", "motogp" to "moto gp", "estudios" to "estudios",
        "trabajo" to "trabajo", "salud" to "salud", "hogar" to "hogar", "viajes" to "viajes", "otro" to "otro",
    )
    private val imagenes = mapOf(
        "social" to R.drawable.evento_social, "teatro" to R.drawable.evento_teatro, "cine" to R.drawable.evento_cine,
        "concierto" to R.drawable.evento_concierto, "deportes" to R.drawable.evento_deportes, "futbol" to R.drawable.evento_futbol,
        "baloncesto" to R.drawable.evento_baloncesto, "f1" to R.drawable.evento_f1, "motogp" to R.drawable.evento_motogp,
        "estudios" to R.drawable.evento_estudios, "trabajo" to R.drawable.evento_trabajo, "salud" to R.drawable.evento_salud,
        "hogar" to R.drawable.evento_hogar, "viajes" to R.drawable.evento_viajes, "otro" to R.drawable.evento_otro,
    )

    fun nombre(tipo: String?): String = nombres[tipo?.lowercase() ?: ""] ?: "otro"

    /// El símbolo del tipo exacto (fútbol antes que deportes); lo desconocido, el de «otro».
    fun imagen(tipo: String?): Int = imagenes[tipo?.lowercase() ?: ""] ?: R.drawable.evento_otro

    /// El que se ve en las filas: sin tipo o «otro», null (se queda el puntito de siempre).
    fun imagenFila(tipo: String?): Int? {
        val t = tipo?.lowercase()
        if (t.isNullOrEmpty() || t == "otro") return null
        return imagenes[t]
    }
}

// LecturaCalendario.swift (getDayAllEntries de js/calendario.js): entradas con `date` o `startDate` ese mes, cumpleaños
// por mes y día, exámenes y trabajos de Estudios sin su entrada `evt_`. Fuera las marcas de «completado» y los tipos que
// no van al calendario. Los viajes salen todos sus días; los eventos con `repite`, cada día que toca. Además, los días de
// trabajo con el horario de la agenda laboral, sus citas y los pagos recurrentes vigentes.
object LecturaCalendario {
    val fueraDelCalendario = setOf("document", "restaurant", "place", "goal", "subscription", "fixed_expense")

    fun esMarca(o: Map<String, JsonElement>, id: String) =
        o["calendarLog"].booleano == true || id.startsWith("weekly_task_done_") || id.startsWith("planner_done_") || id.startsWith("recurring_done_")

    fun mes(doc: DocumentoBitacora, mes: YearMonth): Map<LocalDate, List<EventoDia>> {
        val r = mutableMapOf<LocalDate, MutableList<EventoDia>>()
        val cats = doc.valor("categories").lista.orEmpty().mapNotNull { c -> c["id"].comoId?.let { it to (c["name"].texto ?: "") } }.toMap()
        val lista = doc.valor("entries").lista.orEmpty()
        for (x in lista) {
            val o = x.objeto ?: continue
            val id = o["id"].comoId ?: continue
            if (esMarca(o, id)) continue
            val tipo = o["type"].texto ?: ""
            if (tipo in fueraDelCalendario) continue
            val ini = Fechas.desdeIso(o["startDate"].texto)
            val fin = Fechas.desdeIso(o["endDate"].texto)
            if (tipo == "travel" && ini != null && fin != null && fin > ini) {
                val e = evento(o, id, tipo, mes.year, cats)
                var d = maxOf(ini, mes.atDay(1))
                while (d <= fin && YearMonth.from(d) == mes) {
                    r.getOrPut(d) { mutableListOf() }.add(e)
                    d = d.plusDays(1)
                }
                continue
            }
            if (Repeticion.regla(o) != null && Repeticion.primerDia(o) != null) {
                for (d in Repeticion.enMes(o, mes)) r.getOrPut(d) { mutableListOf() }.add(evento(o, id, tipo, mes.year, cats, d))
                continue
            }
            val dia = if (tipo == "birthday") {
                val n = Fechas.desdeIso(o["birthDate"].texto) ?: continue
                // Los del 29 de febrero, el 28 los años que no lo tienen.
                YearMonth.of(mes.year, n.monthValue).let { it.atDay(minOf(n.dayOfMonth, it.lengthOfMonth())) }
            } else {
                Fechas.desdeIso(o["date"].texto) ?: Fechas.desdeIso(o["startDate"].texto) ?: continue
            }
            if (YearMonth.from(dia) != mes) continue
            r.getOrPut(dia) { mutableListOf() }.add(evento(o, id, tipo, mes.year, cats))
        }
        val enlazados = lista.mapNotNull { it["linkedItemId"].comoId }.toSet()
        for (s in doc.valor("studies")["subjects"].lista.orEmpty()) {
            val nombre = s["name"].texto ?: ""
            for ((k, etiqueta) in listOf("exams" to "Examen", "assignments" to "Entrega")) {
                for (x in s[k].lista.orEmpty()) {
                    val id = x["id"].comoId ?: continue
                    if (id in enlazados) continue
                    val dia = Fechas.desdeIso(x["date"].texto) ?: continue
                    if (YearMonth.from(dia) != mes) continue
                    val titulo = x["title"].textoLleno ?: "Sin título"
                    r.getOrPut(dia) { mutableListOf() }.add(
                        EventoDia("estudio_$id", "$etiqueta: $titulo ($nombre)", x["time"].textoLleno, "", "", "estudio")
                    )
                }
            }
        }
        anadirRecurrentes(doc, lista, mes, r)
        return r.mapValues { (_, v) -> v.sortedBy { Fechas.minutosCiviles(it.hora) } }
    }

    private val tiposLaborales = mapOf("reunion" to "reunión", "turno" to "turno", "formacion" to "formación", "viaje" to "viaje de trabajo", "otro" to "trabajo")

    private fun anadirRecurrentes(doc: DocumentoBitacora, lista: List<JsonElement>, mes: YearMonth, r: MutableMap<LocalDate, MutableList<EventoDia>>) {
        val laboral = doc.valor("agendaLaboral")
        val enPrincipal = laboral["enPrincipal"].booleano != false
        val horario = laboral["horario"].objeto.orEmpty().filterValues { it.objeto != null }
        val entradas = lista.mapNotNull { it.objeto }
        val trabajos = entradas.filter { it["type"].texto == "work" && it["startDate"].texto != null }
        val citas = laboral["citas"].lista.orEmpty()
        for (n in 1..mes.lengthOfMonth()) {
            if (!enPrincipal) break
            val d = mes.atDay(n)
            val iso = d.toString()
            val semana = Fechas.diaJs(d)
            val h = horario["$semana"]
            if (if (horario.isEmpty()) semana in 1..5 else h != null) {
                for (w in trabajos) {
                    if (w["startDate"].texto!! > iso || (w["endDate"].textoLleno ?: iso) < iso) continue
                    val ini = h["ini"].texto ?: w["startTime"].texto ?: ""
                    val fin = h["fin"].texto ?: w["endTime"].texto ?: ""
                    val horas = if (ini.isEmpty() && fin.isEmpty()) "" else "de ${ini.ifEmpty { "--" }} a ${fin.ifEmpty { "--" }}"
                    r.getOrPut(d) { mutableListOf() }.add(EventoDia(
                        "trabajo_" + (w["id"].comoId ?: ""), "trabajando en ${w["company"].textoLleno ?: "tu empresa"}", ini.ifEmpty { null }, "", "", "work",
                        meta = listOf(horas, w["position"].texto ?: "").filter { it.isNotEmpty() }.joinToString(", "),
                    ))
                }
            }
            for (c in citas) {
                if (c["fecha"].texto != iso) continue
                val lugar = c["lugar"].texto ?: ""
                r.getOrPut(d) { mutableListOf() }.add(EventoDia(
                    c["id"].comoId ?: "lab", c["titulo"].textoLleno ?: tiposLaborales[c["tipo"].texto] ?: "trabajo", c["ini"].textoLleno, lugar,
                    c["notas"].texto ?: "", "laboral", meta = listOf(lugar, "trabajo").filter { it.isNotEmpty() }.joinToString(", "),
                ))
            }
        }
        for (p in entradas) {
            if (p["type"].texto != "subscription" && p["type"].texto != "fixed_expense") continue
            val cobro = Cobro.de(p) ?: continue
            if (!cobro.toca(mes)) continue
            val d = cobro.fecha(mes)
            if (!Cobro.vigente(p, d.toString())) continue
            r.getOrPut(d) { mutableListOf() }.add(EventoDia(
                "pago_" + (p["id"].comoId ?: ""), "pago: ${p["title"].texto ?: ""}", null, "", "", "pago",
                meta = if (cobro.importe.signum() == 0) "" else Dinero.formato(cobro.importe),
            ))
        }
    }

    fun evento(o: JsonObject, id: String, tipo: String, anio: Int, categorias: Map<String, String> = emptyMap(), dia: LocalDate? = null): EventoDia {
        var titulo = o["title"].texto ?: ""
        if (tipo == "birthday") {
            var t = "cumpleaños de $titulo"
            val y = o["birthDate"].texto?.take(4)?.toIntOrNull()
            if (o["sinAnio"].booleano != true && y != null) t += " (${anio - y} años)"
            titulo = t
        } else if (tipo == "travel") {
            titulo = "viaje: " + (o["destination"].textoLleno ?: titulo)
        }
        val hora = (o["time"].texto ?: o["startTime"].texto)?.takeIf { it.isNotEmpty() }
        val tipoEvento = if (tipo == "event") o["eventType"].texto ?: "" else ""
        val categoria = when (tipo) {
            "event" -> if (CategoriaEvento.imagenFila(tipoEvento) == null) "" else CategoriaEvento.nombre(tipoEvento)
            "birthday" -> ""
            else -> o["categoryId"].comoId?.let { categorias[it] } ?: ""
        }
        val lugar = o["place"].texto ?: ""
        val serie = Repeticion.regla(o) != null
        return EventoDia(
            id = if (serie && dia != null && dia != Repeticion.primerDia(o)) "$id@$dia" else id, titulo = titulo, hora = hora, lugar = lugar, notas = o["notes"].texto ?: "", tipo = tipo,
            meta = listOf(lugar, categoria).filter { it.isNotEmpty() }.joinToString(", "),
            fin = o["endTime"].textoLleno, tipoEvento = tipoEvento, editable = tipo == "event" && o["linkedItemId"] == null,
            avisos = if (tipo == "birthday") emptyList() else Repeticion.avisos(o), entradas = o["entradas"].lista.orEmpty().size,
            serie = if (serie) id else null, repeticion = Repeticion.texto(o),
        )
    }
}

data class Cosa(
    val id: String,
    val hora: String?,
    val titulo: String,
    val notas: String,
    val hecha: Boolean,
    val acento: Boolean,
    val tarea: TareaPlan? = null,
    val evento: EventoDia? = null,
)

data class VistaInicio(
    val hoy: LocalDate,
    val dia: LocalDate,
    val semana: List<LocalDate>,
    val tipos: Map<LocalDate, List<TipoPunto>>,
    val agenda: List<Cosa>,
    val sinDia: List<TareaPlan>,
    val pendientes: Int,
    val hechas: Int,
    val nombre: String,
) {
    companion object {
        // VistaInicio.desde (InicioView.swift): la semana lunes-domingo del día elegido con sus puntitos por tipo, y la
        // agenda del día (eventos y tareas por hora; lo apuntado como evento y como tarea a la misma hora, solo tarea).
        fun desde(doc: DocumentoBitacora, ahora: ZonedDateTime = Fechas.ahora(), elegido: LocalDate? = null): VistaInicio {
            val hoy = Fechas.diaLogico(ahora.toInstant())
            val dia = elegido ?: hoy
            val plan = LecturaPlan.vista(doc, dia, hoy)
            val semana = Fechas.semana(dia)
            val porDia = mutableMapOf<LocalDate, List<EventoDia>>()
            for (m in semana.map { YearMonth.from(it) }.toSet()) porDia.putAll(LecturaCalendario.mes(doc, m))
            fun clave(t: String, h: String?) = t.trim().lowercase() + "|" + (h ?: "")
            val enPlan = plan.tareas.map { clave(it.titulo, it.hora) }.toSet()
            val eventos = porDia[dia].orEmpty().filter { it.tipo == "birthday" || clave(it.titulo, it.hora) !in enPlan }.map {
                Cosa("e" + it.id, it.hora, it.titulo, it.meta, hecha = false, acento = false, evento = it)
            }
            val tareas = plan.tareas.map { Cosa("t" + it.id, it.hora, it.titulo, it.notas, it.hecha, it.arrastrada, tarea = it) }
            val agenda = (eventos + tareas).sortedBy { Fechas.minutosCiviles(it.hora) }
            val conTareas = LecturaPlan.diasConTareas(doc, hoy)
            val tipos = semana.associateWith { d ->
                val s = porDia[d].orEmpty().map { TipoPunto.de(it.tipo) }.toMutableSet()
                if (d in conTareas) s.add(TipoPunto.TAREA)
                s.sortedBy { it.ordinal }
            }.filterValues { it.isNotEmpty() }
            val hechas = plan.tareas.count { it.hecha }
            val nombre = (doc.valor("userName").texto ?: "")
                .trim().split(" ").firstOrNull()?.lowercase() ?: ""
            return VistaInicio(hoy, dia, semana, tipos, agenda, if (dia == hoy) plan.sinDia else emptyList(),
                plan.tareas.size - hechas, hechas, nombre)
        }
    }

    val saludo get() = if (nombre.isEmpty()) "hola." else "hola, $nombre."

    val nombreDia: String
        get() {
            val n = java.time.temporal.ChronoUnit.DAYS.between(hoy, dia)
            return when (n) { 0L -> "hoy"; 1L -> "mañana"; -1L -> "ayer"; else -> Fechas.corta(dia) }
        }

    /// «3 pendientes, 1 hecha.»; otro día lleva delante cuál es.
    val contexto: String
        get() {
            val total = pendientes + hechas
            val cuenta = if (total == 0) {
                if (dia == hoy) "día libre." else "nada apuntado."
            } else {
                "$pendientes ${if (pendientes == 1) "pendiente" else "pendientes"}, $hechas ${if (hechas == 1) "hecha" else "hechas"}."
            }
            return if (dia == hoy) cuenta else "$nombreDia, $cuenta"
        }
}
