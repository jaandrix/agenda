package es.appbitacora.app.datos

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull

// Lectura tolerante del JSON de la fila (JSONValue.swift): la web guarda a veces ids como número y fechas como texto,
// así que todo se lee con estas propiedades y nunca con un decodificador estricto.

val JsonBitacora = Json { ignoreUnknownKeys = true; encodeDefaults = true }

val JsonElement?.objeto: JsonObject? get() = this as? JsonObject
val JsonElement?.lista: JsonArray? get() = this as? JsonArray
val JsonElement?.texto: String? get() = (this as? JsonPrimitive)?.takeIf { it.isString }?.content
val JsonElement?.booleano: Boolean? get() = (this as? JsonPrimitive)?.takeIf { !it.isString }?.booleanOrNull

/// Un id tal como lo compara la web (`String(id)`): texto o número.
val JsonElement?.comoId: String?
    get() {
        val p = this as? JsonPrimitive ?: return null
        if (p is JsonNull) return null
        return p.content
    }

operator fun JsonElement?.get(clave: String): JsonElement? = (this as? JsonObject)?.get(clave)

/// Texto no vacío o null.
val JsonElement?.textoLleno: String? get() = texto?.takeIf { it.isNotEmpty() }

fun JsonObject.con(vararg pares: Pair<String, JsonElement>): JsonObject = JsonObject(this + pares)
fun JsonObject.sin(clave: String): JsonObject = JsonObject(this - clave)

fun js(s: String) = JsonPrimitive(s)
fun js(b: Boolean) = JsonPrimitive(b)
fun js(n: Long) = JsonPrimitive(n)
