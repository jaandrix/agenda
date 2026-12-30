package es.appbitacora.app.datos

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

// Pausas.swift, semana de mínimos (enPausa y tareaApartada en js/planificador.js). Lo apartado no se enseña como
// pendiente esos días y vuelve solo. Aquí solo se leen.
object Pausas {
    fun enPausa(o: JsonObject, iso: String): Boolean = o["pausas"].lista.orEmpty().any { dentro(it, iso) }

    /// Una tarea ya hecha se sigue viendo aunque estuviera apartada.
    fun apartada(t: JsonObject, iso: String): Boolean = t["done"].booleano != true && cubre(t, iso)

    fun cubre(t: JsonObject, iso: String): Boolean = t["apartada"]?.let { dentro(it, iso) } ?: false

    private fun dentro(p: JsonElement, iso: String): Boolean {
        val desde = p["desde"].texto ?: return false
        val hasta = p["hasta"].texto ?: return false
        return iso in desde..hasta
    }
}
