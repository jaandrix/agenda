package es.appbitacora.app.datos

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject

/// Lo que abre una carta: aprobar un examen, que acabe un viaje o completar un objetivo.
@Serializable
data class MotivoCarta(val tipo: String, val id: String, val nombre: String) {
    val frase: String
        get() = (when (tipo) { "examen" -> "cuando apruebe"; "viaje" -> "cuando acabe"; "objetivo" -> "cuando complete"; else -> "cuando pase" }) + " «$nombre»."
}

// Notas (`notes`): crearNota de Operaciones.swift y CartaOp.swift. Nunca toca `apuntes`, que es otra página de la web.
@Serializable
sealed class OperacionNota : Operacion() {
    abstract fun aplicar(valores: Valores): Cambios
    override val claves: List<String> get() = listOf("notes")

    /// `dia` null: nota suelta, sin día.
    @Serializable
    @SerialName("crearNota")
    data class Crear(val id: String, val dia: String?, val texto: String, val creada: String) : OperacionNota() {
        override fun aplicar(valores: Valores): Cambios {
            val lista = valores["notes"].lista.orEmpty()
            if (texto.isBlank() || lista.any { it["id"].comoId == id }) return emptyMap()
            val o = objeto("id" to js(id), "date" to js(dia ?: ""), "content" to js(texto), "createdAt" to js(creada))
            return mapOf("notes" to JsonArray(lista + if (dia == null) o.con("suelta" to js(true), "updatedAt" to js(creada)) else o))
        }
    }

    /// Cierra una nota con llave hasta un día (`hasta`) o hasta que pase algo (`cuando`): el texto pasa a `carta.texto`.
    @Serializable
    @SerialName("cerrarCarta")
    data class Cerrar(val id: String, val hasta: String?, val cuando: MotivoCarta?, val ahora: String) : OperacionNota() {
        override fun aplicar(valores: Valores): Cambios = cambiar(valores, id) { n ->
            val texto = n["content"].texto ?: ""
            if (Carta.cerrada(n) || texto.isBlank() || (hasta == null && cuando == null)) return@cambiar n
            var carta = objeto("texto" to js(texto), "cerrada" to js(ahora))
            if (hasta != null) carta = carta.con("hasta" to js(hasta))
            if (cuando != null) carta = carta.con("cuando" to objeto("tipo" to js(cuando.tipo), "id" to js(cuando.id), "nombre" to js(cuando.nombre)))
            n.con("carta" to carta, "content" to js(""), "updatedAt" to js(ahora))
        }
    }

    @Serializable
    @SerialName("abrirCarta")
    data class Abrir(val id: String, val ahora: String) : OperacionNota() {
        override fun aplicar(valores: Valores): Cambios = cambiar(valores, id) { n ->
            val carta = n["carta"].objeto
            if (carta == null || !Carta.cerrada(n)) n
            else n.con("content" to js(carta["texto"].texto ?: ""), "carta" to carta.sin("texto").con("abierta" to js(ahora)))
        }
    }

    companion object {
        private fun cambiar(valores: Valores, id: String, f: (JsonObject) -> JsonObject): Cambios {
            val lista = valores["notes"].lista?.toMutableList() ?: return emptyMap()
            val i = lista.indexOfFirst { it["id"].comoId == id }
            if (i < 0) return emptyMap()
            lista[i] = f(lista[i].objeto ?: return emptyMap())
            return mapOf("notes" to JsonArray(lista))
        }
    }
}
