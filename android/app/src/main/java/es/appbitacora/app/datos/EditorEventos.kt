package es.appbitacora.app.datos

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import java.time.LocalDate

/// Lo que se escribe en el editor de un evento.
data class BorradorEvento(
    val titulo: String = "", val lugar: String = "", val notas: String = "", val dia: LocalDate, val hora: String? = null, val fin: String? = null,
    val categoria: String = "", val cada: String = "", val dias: Set<Int> = emptySet(), val hasta: LocalDate? = null, val avisos: Set<Int> = setOf(60),
) {
    /// Los días y la fecha final solo cuentan si se usan.
    fun limpio() = copy(titulo = titulo.trim().take(500), lugar = lugar.trim().take(500), notas = notas.trim().take(2000), fin = if (hora == null) null else fin,
        dias = if (cada == "semana") dias else emptySet(), hasta = if (cada.isEmpty()) null else hasta)
}

/// Del evento guardado al borrador y del borrador a las operaciones (EditorEventoView.swift): solo viaja lo que cambió.
class EventoAEditar(private val id: String, private val nuevo: Boolean, private val dia: LocalDate, private val sueltoDe: String?, doc: DocumentoBitacora) {
    private val original: JsonObject? = if (nuevo) null else doc.valor("entries").lista?.firstOrNull { it["id"].comoId == (sueltoDe ?: id) }.objeto

    val inicial: BorradorEvento = original?.let { o ->
        val r = if (sueltoDe == null) Repeticion.regla(o) else null
        val h = o["time"].textoLleno
        BorradorEvento(o["title"].texto ?: "", o["place"].texto ?: "", o["notes"].texto ?: "", if (sueltoDe != null) dia else Repeticion.primerDia(o) ?: dia, h,
            if (h == null) null else o["endTime"].textoLleno, o["eventType"].texto ?: "", r?.get("cada").texto ?: "",
            if (r?.get("cada").texto == "semana") Repeticion.diasSemana(o).toSet() else emptySet(), Fechas.desdeIso(r?.get("hasta").texto), Repeticion.avisos(o).toSet())
    } ?: BorradorEvento(dia = dia)

    fun operaciones(borrador: BorradorEvento): List<Operacion> {
        val c = borrador.limpio()
        val antes = inicial.limpio()
        val campos = buildMap {
            val todo = nuevo || sueltoDe != null
            if (todo || c.titulo != antes.titulo) put("title", c.titulo)
            if (todo || c.lugar != antes.lugar) put("place", c.lugar)
            if (todo || c.notas != antes.notas) put("notes", c.notas)
            // En una serie, la fecha la cambia su propia operación.
            if (todo || (c.dia != antes.dia && antes.cada.isEmpty())) put("date", c.dia.toString())
            if (todo || c.hora != antes.hora) put("time", c.hora ?: "")
            if (c.fin != antes.fin) put("endTime", c.fin ?: "")
            if (c.categoria != antes.categoria) put("eventType", c.categoria)
        }
        val avisos = c.avisos.sorted().takeIf { c.avisos != antes.avisos }
        if (sueltoDe != null) return listOfNotNull(OperacionEvento.Suelto(sueltoDe, dia.toString(), id, campos), avisos?.let { OperacionEvento.Serie(id, avisos = it) })
        val cambiaRegla = c.cada != antes.cada || c.dias != antes.dias || c.hasta != antes.hasta
        val mueve = antes.cada.isNotEmpty() && c.dia != antes.dia
        val serie = if (!cambiaRegla && !mueve && avisos == null) null else OperacionEvento.Serie(
            id, if (mueve) c.dia.toString() else null, if (cambiaRegla && c.cada.isNotEmpty()) regla(c) else null, cambiaRegla && c.cada.isEmpty(), avisos)
        val primera = if (nuevo) OperacionEvento.Guardar(id, campos) else if (campos.isNotEmpty()) OperacionEvento.Parchar(id, campos) else null
        return listOfNotNull(primera, serie)
    }

    private fun regla(c: BorradorEvento): JsonObject {
        var r = objeto("cada" to js(c.cada))
        if (c.cada == "semana") r = r.con("dias" to JsonArray(c.dias.sorted().map { js(it) }))
        if (c.hasta != null) r = r.con("hasta" to js(c.hasta.toString()))
        return r
    }
}
