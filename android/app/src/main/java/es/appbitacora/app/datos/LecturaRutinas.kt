package es.appbitacora.app.datos

import kotlinx.serialization.json.JsonObject
import java.time.LocalDate

enum class MomentoRutina(val valor: String, val titulo: String) {
    MANANA("manana", "por la mañana."), TARDE("tarde", "por la tarde."), NOCHE("noche", "por la noche."), CUANDO_SEA("", "cuando sea.");

    companion object {
        fun de(texto: String?): MomentoRutina = entries.firstOrNull { it.valor == texto } ?: CUANDO_SEA
    }
}

data class DiaRutina(val dia: LocalDate, val hecho: Boolean, val toca: Boolean, val esHoy: Boolean)

/// `veces`: por semana; null, las diarias y las de ciertos días. `rachaPrevia` no cuenta hoy (o esta semana).
data class RutinaHoy(
    val id: String, val texto: String, val momento: MomentoRutina, val hecha: Boolean, val semana: List<DiaRutina>, val veces: Int?,
    val rachaPrevia: Int, val objetivo: Int, val unidad: String, val cuenta: Int,
) {
    val hechasSemana get() = semana.count { it.hecho }
    val racha: Int get() = rachaPrevia + if (if (veces != null) hechasSemana >= veces else hecha) 1 else 0
    val deObjetivo get() = "de $objetivo" + if (unidad.isEmpty()) "" else " $unidad"
    val detalle: String?
        get() = when {
            objetivo > 0 -> "$cuenta $deObjetivo."
            veces != null -> if (racha >= 2) "$racha semanas seguidas." else "$hechasSemana de $veces esta semana."
            racha >= 2 -> "$racha días seguidos."
            else -> null
        }
}

/// `activas`, toquen hoy o no; `paradas`, las que una semana de mínimos tiene paradas hoy.
data class VistaRutinas(val rutinas: List<RutinaHoy>, val activas: Int, val paradas: List<String>) {
    val hechas get() = rutinas.count { it.hecha }
    val mejorRacha get() = rutinas.filter { it.racha >= 2 }.maxByOrNull { it.racha }
}

// LecturaRutinas.swift (habitStreak y rutinaToca en js/planificador.js). Solo lee `habits`.
object LecturaRutinas {
    fun objetivo(h: JsonObject): Int = (h["objetivoDia"].decimal?.toInt() ?: 0).let { if (it >= 2) it else 0 }

    /// Un día marcado sin cuenta (desde el conector o un día pasado) vale como objetivo cumplido.
    fun cuenta(h: JsonObject, dia: String): Int {
        val n = h["cuentas"][dia].decimal?.toInt() ?: 0
        return if (n > 0) n else if (h["completadas"][dia].booleano == true) objetivo(h) else 0
    }

    fun vista(doc: DocumentoBitacora, hoy: LocalDate = Fechas.diaLogico()): VistaRutinas {
        val rutinas = mutableListOf<RutinaHoy>()
        val paradas = mutableListOf<String>()
        var activas = 0
        for (x in doc.valor("habits").lista.orEmpty()) {
            val h = x.objeto ?: continue
            val id = h["id"].comoId ?: continue
            if (h["activo"].booleano == false) continue
            activas++
            if (Pausas.enPausa(h, hoy.toString())) { paradas.add(h["texto"].texto ?: ""); continue }
            val f = h["frecuencia"]
            val dias = f["dias"].lista.orEmpty().mapNotNull { it.decimal?.toInt() }.toSet()
            val porDias = f["tipo"].texto == "dias" && dias.isNotEmpty()
            val veces = if (f["tipo"].texto == "semana") (f["veces"].decimal?.toInt() ?: 1).coerceAtLeast(1) else null
            fun toca(d: LocalDate) = !porDias || Fechas.diaJs(d) in dias
            if (!toca(hoy)) continue
            val hechas = h["completadas"]
            fun hecho(d: LocalDate) = hechas[d.toString()].booleano == true
            fun pausa(d: LocalDate) = Pausas.enPausa(h, d.toString())

            var previa = 0
            if (veces != null) {
                var l = Fechas.lunes(hoy).minusDays(7)
                for (i in 0 until 300) {
                    val s = Fechas.semana(l)
                    // Una semana con días en pausa que no llega ni suma ni rompe.
                    if (s.count(::hecho) >= veces) previa++ else if (s.none(::pausa)) break
                    l = l.minusDays(7)
                }
            } else {
                var d = hoy.minusDays(1)
                for (i in 0 until 2000) {
                    if (hecho(d)) previa++ else if (toca(d) && !pausa(d)) break
                    d = d.minusDays(1)
                }
            }
            rutinas.add(RutinaHoy(id, h["texto"].texto ?: "", MomentoRutina.de(h["momento"].texto), hecho(hoy),
                Fechas.semana(hoy).map { DiaRutina(it, hecho(it), toca(it) && !pausa(it), it == hoy) }, veces, previa,
                objetivo(h), h["unidad"].texto ?: "", cuenta(h, hoy.toString())))
        }
        return VistaRutinas(rutinas, activas, paradas)
    }
}
