package es.appbitacora.app.datos

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

// ios/BitacoraApp/CONTRATO-DATOS.md y ContratoDatos.swift. La fila `bitacora` se lee entera y se guarda tal cual en la
// copia local; solo se escriben, por operaciones, las claves de primer nivel que cambian. Nunca la fila entera.
object ContratoDatos {
    /// La nativa nunca las escribe.
    val especiales = setOf("apuntes", "_meta")

    /// De las primeras versiones de la web: se conservan, nadie las lee.
    val heredadas = setOf("diasFiesta", "fantasyData", "wishlistItems")
}

/// La fila de la nube (o la copia local) partida por claves de primer nivel.
class DocumentoBitacora(val datos: JsonObject) {
    fun valor(clave: String): JsonElement? = datos[clave]

    fun conCambios(parche: Map<String, JsonElement>): DocumentoBitacora = DocumentoBitacora(JsonObject(datos + parche))

    fun serializado(): String = datos.toString()

    companion object {
        val vacio = DocumentoBitacora(JsonObject(emptyMap()))

        fun desde(texto: String): DocumentoBitacora =
            DocumentoBitacora(JsonBitacora.parseToJsonElement(texto) as? JsonObject ?: JsonObject(emptyMap()))
    }
}
