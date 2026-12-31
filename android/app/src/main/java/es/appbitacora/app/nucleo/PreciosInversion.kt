package es.appbitacora.app.nucleo

import es.appbitacora.app.datos.ActivoCotizado
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.JsonBitacora
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.js
import es.appbitacora.app.datos.lista
import es.appbitacora.app.datos.objeto
import es.appbitacora.app.nucleo.MotorFinanzas.Companion.llamada
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.serialization.SerializationException
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject

// PreciosInversion (PosicionesView.swift), invActualizarPrecios en la web: los precios de las posiciones, de CoinGecko y Yahoo por la
// función `cotizaciones`. Los últimos se quedan en el móvil para que sin red sigan valiendo.
class PreciosInversion(private val servidor: Servidor, private val motor: MotorFinanzas, private val preferencias: Preferencias, private val guardar: suspend (List<Operacion>) -> Boolean) {
    private val _vuelta = MutableStateFlow(0)
    /// Sube con cada tanda de precios: los datos no cambian, pero lo que se pinta sí.
    val vuelta: StateFlow<Int> = _vuelta.asStateFlow()
    private var ultima = 0L

    init { motor.precios = preferencias.precios }

    suspend fun actualizar(doc: DocumentoBitacora, forzar: Boolean = false) {
        if (!forzar && System.currentTimeMillis() - ultima < 55_000) return
        try {
            val pedir = motor.leer(doc, llamada("inversionPreciosPedir"))
            if (pedir["cripto"].lista.isNullOrEmpty() && pedir["valores"].lista.isNullOrEmpty()) return
            ultima = System.currentTimeMillis()
            val r = servidor.pedir("functions/v1/cotizaciones", "POST", tiempoMs = 15_000) { pedir.toString() }
            if (!r.ok) return
            val nuevos = JsonBitacora.parseToJsonElement(r.cuerpo)
            val antes = preferencias.precios?.let { JsonBitacora.parseToJsonElement(it) }
            // Lo que esta vez no trae precio conserva el último.
            val todo = objeto(*listOf("cripto", "valores").map { g -> g to JsonObject(antes[g].objeto.orEmpty() + nuevos[g].objeto.orEmpty().filterValues { it != JsonNull }) }.toTypedArray()).toString()
            preferencias.precios = todo
            motor.precios = todo
            val op = motor.cambiar(doc, llamada("inversionPrecios", todo)).operacion
            if (op != null) guardar(listOf(op))
            _vuelta.value++
        } catch (_: ErrorRed) {
        } catch (_: SesionCerrada) {
        } catch (_: ErrorFinanzas) {
        } catch (_: MotorParado) {
        } catch (_: SerializationException) {
        }
    }

    /// bitcoin, VWCE, un ISIN... null si no se ha podido buscar.
    suspend fun buscar(que: String): List<ActivoCotizado>? = try {
        val r = servidor.pedir("functions/v1/cotizaciones", "POST", tiempoMs = 15_000) { objeto("buscar" to js(que)).toString() }
        if (r.ok) JsonBitacora.decodeFromJsonElement(ListSerializer(ActivoCotizado.serializer()), JsonBitacora.parseToJsonElement(r.cuerpo)["resultados"] ?: kotlinx.serialization.json.JsonArray(emptyList())) else null
    } catch (_: ErrorRed) { null } catch (_: SesionCerrada) { null } catch (_: SerializationException) { null }

    fun olvidar() {
        ultima = 0L
        motor.precios = null
    }
}
