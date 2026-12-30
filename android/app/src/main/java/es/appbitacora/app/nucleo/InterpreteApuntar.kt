package es.appbitacora.app.nucleo

import android.content.Context
import es.appbitacora.app.datos.ApunteInterpretado
import es.appbitacora.app.datos.ContextoApuntar
import es.appbitacora.app.datos.JsonBitacora
import es.appbitacora.app.nucleo.PaginaOculta.Companion.literal
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonPrimitive

// InterpreteApuntar.swift: js/apuntar.js en la página oculta.
class InterpreteApuntar(contexto: Context) {
    private val pagina = PaginaOculta(contexto, "apuntar", listOf("apuntar-entorno.js", "apuntar.js", "apuntar-puente.js"), "typeof __apuntar === 'function'")
    private var puesto: ContextoApuntar? = null

    /// Lo carga antes de que se abra la hoja: la primera letra no espera al motor.
    suspend fun precalentar() { runCatching { pagina.usar { _, _ -> } } }

    /// Solo para las pruebas: un «ahora» fijo, como pruebas/apuntar-casos.mjs.
    suspend fun fijarAhora(a: Int, m: Int, d: Int, h: Int) { pagina.usar { evaluar, _ -> evaluar("__fijarAhora($a,$m,$d,$h)") } }

    suspend fun interpretar(texto: String, fechaBase: String?, ctx: ContextoApuntar): List<ApunteInterpretado> {
        val json = pagina.usar { evaluar, nueva ->
            if (nueva || puesto != ctx) {
                evaluar("__contexto(${literal(JsonBitacora.encodeToString(ContextoApuntar.serializer(), ctx))})")
                puesto = ctx
            }
            evaluar("__apuntar(${literal(texto)}, ${fechaBase?.let { literal(it) } ?: "null"})")
        }
        return withContext(Dispatchers.Default) {
            // evaluateJavascript devuelve el valor en JSON: aquí, una cadena que a su vez es JSON.
            val salida = JsonBitacora.parseToJsonElement(json) as JsonPrimitive
            check(salida.isString) { "el intérprete no ha respondido" }
            ApunteInterpretado.desdeJson(salida.content)
        }
    }
}
