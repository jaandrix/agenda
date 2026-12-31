package es.appbitacora.app.datos

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import java.text.Collator
import java.util.Locale

// Etiquetas, portado de LecturaEtiquetas: salen de `tags` de cada entrada, y «viaje/japón» cuelga de «viaje».

data class EntradaEtiquetada(val id: String, val tipo: String, val titulo: String, val fecha: String, val etiquetas: List<String>)

data class GrupoEtiqueta(val ruta: String, val hijas: List<String>, val entradas: List<EntradaEtiquetada>)

object LecturaEtiquetas {
    /// Tipo: singular, plural, apartado que lo abre e icono (TYPE_LABELS y TIPO_PLURAL de la web).
    private class Tipo(val uno: String, val varios: String, val vista: String, val icono: String)
    private val tipos = mapOf("book" to Tipo("libro", "libros", "culture", "ocio"), "movie" to Tipo("película", "películas", "culture", "ocio"), "series" to Tipo("serie", "series", "culture", "ocio"),
        "game" to Tipo("videojuego", "videojuegos", "culture", "ocio"), "travel" to Tipo("viaje", "viajes", "travels", "viajes"), "place" to Tipo("lugar", "lugares", "travels", "viajes"),
        "work" to Tipo("empleo", "empleos", "work", "empleo"), "project" to Tipo("proyecto", "proyectos", "projects", "proyectos"), "event" to Tipo("evento", "eventos", "events", "eventos"),
        "document" to Tipo("documento", "documentos", "documents", "documentos"), "goal" to Tipo("objetivo", "objetivos", "goals", "objetivos"), "birthday" to Tipo("cumpleaños", "cumpleaños", "avisos", "avisos"),
        "subscription" to Tipo("suscripción", "suscripciones", "finances", "finanzas"), "fixed_expense" to Tipo("gasto fijo", "gastos fijos", "finances", "finanzas"))

    fun singular(t: String) = tipos[t]?.uno ?: t
    fun plural(t: String) = tipos[t]?.varios ?: t
    fun vista(t: String) = tipos[t]?.vista ?: "calendar"
    fun icono(t: String) = tipos[t]?.icono ?: "etiquetas"

    fun entradas(doc: DocumentoBitacora): List<EntradaEtiquetada> = doc.valor("entries").lista.orEmpty().mapNotNull { o ->
        val tags = o["tags"].lista.orEmpty().mapNotNull { it.comoId }.filter { it.isNotEmpty() }
        if (tags.isEmpty()) null
        else EntradaEtiquetada(o["id"].comoId ?: return@mapNotNull null, o["type"].texto ?: "", o["title"].textoLleno ?: o["destination"].texto ?: "", o["date"].textoLleno ?: o["startDate"].texto ?: "", tags)
    }

    fun partes(t: String) = t.split("/").map { it.trim() }.filter { it.isNotEmpty() }

    fun con(ruta: String, l: List<EntradaEtiquetada>) = l.filter { e -> e.etiquetas.any { it == ruta || it.startsWith("$ruta/") } }

    fun grupos(l: List<EntradaEtiquetada>, busqueda: String = ""): List<GrupoEtiqueta> {
        val q = LecturaOcio.normal(busqueda)
        val orden = Collator.getInstance(Locale("es"))
        val hijas = linkedMapOf<String, MutableSet<String>>()
        for (t in l.flatMap { it.etiquetas }.distinct()) {
            if (q.isNotEmpty() && q !in LecturaOcio.normal(t)) continue
            val p = partes(t)
            val raiz = p.firstOrNull() ?: continue
            hijas.getOrPut(raiz) { linkedSetOf() }.let { if (p.size > 1) it.add("$raiz/${p[1]}") }
        }
        return hijas.map { (r, h) -> GrupoEtiqueta(r, h.sortedWith(orden), con(r, l)) }.sortedWith(compareByDescending<GrupoEtiqueta> { it.entradas.size }.then(compareBy(orden) { it.ruta }))
    }

    /// desgloseTipos: «3 libros, 1 viaje», los más numerosos primero.
    fun desglose(l: List<EntradaEtiquetada>) = l.groupingBy { it.tipo }.eachCount().entries.sortedByDescending { it.value }
        .joinToString(", ") { (t, n) -> "$n ${if (n == 1) tipos[t]?.uno ?: t else plural(t)}" }
}

/// renameTag, deleteTagEverywhere y quitarEtiquetaDeEntrada: solo cambian `tags`. Sin `a`, se quita; con `entrada`, solo de esa.
@Serializable
@SerialName("etiqueta")
data class OperacionEtiqueta(val de: String, val a: String? = null, val entrada: String? = null) : Operacion() {
    override val claves get() = listOf("entries")

    fun aplicar(valores: Valores): Cambios {
        val nueva = a?.trim()
        if (de.isEmpty() || nueva == "" || nueva == de) return emptyMap()
        val lista = valores["entries"].lista ?: return emptyMap()
        val r = lista.map { x ->
            val tags = x["tags"].lista
            if (tags == null || (entrada != null && x["id"].comoId != entrada) || tags.none { it.comoId == de }) x
            else x.objeto!!.con("tags" to JsonArray(tags.mapNotNull<JsonElement, JsonElement> { t -> if (t.comoId == de) nueva?.let(::js) else t }.distinct()))
        }
        return if (r == lista.toList()) emptyMap() else mapOf("entries" to JsonArray(r))
    }
}
