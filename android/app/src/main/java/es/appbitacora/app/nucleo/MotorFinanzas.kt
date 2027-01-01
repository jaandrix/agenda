package es.appbitacora.app.nucleo

import android.content.Context
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.JsonBitacora
import es.appbitacora.app.datos.OperacionFinanzas
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.objeto
import es.appbitacora.app.nucleo.PaginaOculta.Companion.literal
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonPrimitive

/// Lo que la web diría al guardar algo mal («Introduce un importe válido»).
class ErrorFinanzas(mensaje: String) : Exception(mensaje)

/// Lo que devuelve un cambio: el resultado y, si algo cambió, la operación que hay que guardar.
class CambioMotor(val resultado: JsonElement?, val operacion: OperacionFinanzas?)

// MotorFinanzas.swift: Finanzas se calcula con el mismo código de la web, así las cifras no pueden salir distintas. Se le
// da el documento, se le pregunta por una pestaña y, al escribir, dice qué ha cambiado (finanzas-puente.js).
class MotorFinanzas(contexto: Context) {
    private val pagina = PaginaOculta(contexto, "finanzas", GUIONES, "typeof __fin === 'object'")
    private var puesto: List<JsonElement?>? = null
    private var dia: String? = null
    private var sinPreparar = true
    private var ultimaPreparacion: String? = null
    /// Los últimos precios de las inversiones. No van en el documento (de cada día solo se guarda el primero), así que se ponen tras cada carga.
    var precios: String? = null

    /// Lee una función de `__fin`. El texto es el JSON que devuelve.
    suspend fun leer(doc: DocumentoBitacora, llamada: String): JsonElement = pagina.usar { evaluar, nueva ->
        cargar(doc, evaluar, nueva)
        analizar(pedir(evaluar, llamada)).also { ultimas.remove(llamada); ultimas[llamada] = it; if (ultimas.size > 12) ultimas.remove(ultimas.keys.first()) }
    }

    /// Un paso de algo que el motor lleva a medias (importar un extracto): no se recuerda, que lleva dentro el archivo entero.
    suspend fun paso(doc: DocumentoBitacora, llamada: String): JsonElement = analizar(pasoTexto(doc, llamada))
    suspend fun pasoTexto(doc: DocumentoBitacora, llamada: String): String = pagina.usar { evaluar, nueva ->
        cargar(doc, evaluar, nueva)
        pedir(evaluar, llamada)
    }

    /// Lo último que respondió a esa llamada: se enseña al volver mientras se calcula lo de ahora.
    private val ultimas = LinkedHashMap<String, JsonElement>()
    fun ultima(llamada: String): JsonElement? = ultimas[llamada]

    suspend fun cambiar(doc: DocumentoBitacora, llamada: String): CambioMotor = pagina.usar { evaluar, nueva ->
        cargar(doc, evaluar, nueva)
        // El motor se queda ya cambiado: la próxima carga compara y, si el cambio no llegó a guardarse, vuelve a lo del documento.
        puesto = null
        comoCambio(analizar(pedir(evaluar, llamada)))
    }

    /// objetivosDatos: los mide js/objetivos.js con lo de Finanzas, que ya está cargado, y con rutinas, notas y estudios.
    /// `despues`, otra función de objetivos-puente.js que se pide con todo eso recién puesto.
    suspend fun objetivos(doc: DocumentoBitacora, despues: String? = null): JsonElement = pagina.usar { evaluar, nueva ->
        cargar(doc, evaluar, nueva)
        val textos = withContext(Dispatchers.Default) { listOf("habits", "notes", "studies", "estudiar").map { literal(doc.valor(it)?.toString() ?: "null") } }
        val datos = pedir(evaluar, "__fin.objetivosDatos(${textos.joinToString(",")})")
        analizar(if (despues == null) datos else pedir(evaluar, despues))
    }

    /// prepararFinanzas, como la web al abrir Finanzas: cargos de suscripciones, programados, historial. Una vez por cada
    /// estado de los datos; si vuelve a pedir justo lo mismo, no se repite.
    suspend fun preparar(doc: DocumentoBitacora): OperacionFinanzas? = pagina.usar { evaluar, nueva ->
        cargar(doc, evaluar, nueva)
        if (!sinPreparar) return@usar null
        sinPreparar = false
        puesto = null
        val texto = pedir(evaluar, "__fin.preparar()")
        val repetida = texto == ultimaPreparacion
        ultimaPreparacion = texto
        if (repetida) null else comoCambio(analizar(texto)).operacion
    }

    /// Al salir de la cuenta: en el motor no queda nada suyo.
    suspend fun olvidar() {
        puesto = null
        ultimaPreparacion = null
        ultimas.clear()
        pagina.cerrar()
    }

    private suspend fun cargar(doc: DocumentoBitacora, evaluar: suspend (String) -> String, nueva: Boolean) {
        val hoy = Fechas.dia().toString()
        val valores = CLAVES.map { doc.valor(it) }
        if (nueva) {
            puesto = null
            ultimaPreparacion = null
        }
        if (dia != hoy) {
            dia = hoy
            sinPreparar = true
            pedir(evaluar, "String(__fin.invalidar())")
        }
        if (puesto == valores) return
        // «null» y no vacío: sin el dato, el motor se queda con lo que tuviera de antes.
        val textos = withContext(Dispatchers.Default) { valores.map { literal(it?.toString() ?: "null") } }
        // Si esto se corta a medias, la próxima vez se carga y se prepara otra vez.
        val antes = sinPreparar
        puesto = null
        sinPreparar = true
        if (pedir(evaluar, "__fin.cargar(${textos.joinToString(",")},true)") == "igual") sinPreparar = antes
        precios?.let { pedir(evaluar, llamada("inversionPrecios", it)) }
        puesto = valores
    }

    private suspend fun pedir(evaluar: suspend (String) -> String, llamada: String): String {
        val crudo = evaluar("(function(){try{return '0'+$llamada}catch(e){return '1'+(e&&e.message||e)}})()")
        val texto = withContext(Dispatchers.Default) { (JsonBitacora.parseToJsonElement(crudo) as? JsonPrimitive)?.takeIf { it.isString }?.content }
            ?: throw MotorParado("no se pudo calcular finanzas.")
        if (texto.startsWith("1")) throw ErrorFinanzas(texto.drop(1))
        return texto.drop(1)
    }

    private suspend fun analizar(texto: String) = withContext(Dispatchers.Default) { JsonBitacora.parseToJsonElement(texto) }

    private fun comoCambio(r: JsonElement) = CambioMotor(r["resultado"], r["cambios"].objeto?.let { OperacionFinanzas(it) })

    companion object {
        /// MotorFinanzas.archivos; app/build.gradle.kts comprueba que la lista es la del iPhone.
        val ARCHIVOS = listOf("iconos", "nucleo", "datos", "entradas", "finanzas", "finanzas-pro", "presupuesto", "suscripciones", "finanzas-resumen", "inversion",
            "finanzas-salud", "asistente", "objetivos")
        private val GUIONES = listOf("almacen.js", "finanzas-entorno.js") + ARCHIVOS.map { "$it.js" } + "finanzas-puente.js" + "objetivos-puente.js"
        private val CLAVES = listOf("financePro", "entries", "financeProfile", "investmentData")

        /// `__fin.<funcion>(…)` con sus textos escapados.
        fun llamada(funcion: String, vararg textos: String) = "__fin.$funcion(${textos.joinToString(",") { literal(it) }})"
    }
}
