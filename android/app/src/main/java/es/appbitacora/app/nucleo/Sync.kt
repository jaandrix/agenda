package es.appbitacora.app.nucleo

import es.appbitacora.app.datos.AplicarOperaciones
import es.appbitacora.app.datos.ContratoDatos
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.JsonBitacora
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionPendiente
import es.appbitacora.app.datos.objeto
import es.appbitacora.app.datos.texto
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import java.io.File
import java.util.UUID

data class FilaRemota(val datos: JsonObject, val actualizado: String?, val huellas: Map<String, String>? = null)

enum class ResultadoMezcla { APLICADA, CONFLICTO }

class SinActualizar : Exception("faltan las funciones de escritura protegida en el servidor.")

interface Remoto {
    suspend fun leerFila(sesion: Sesion): FilaRemota?
    suspend fun mezclar(parche: Map<String, JsonElement>, huellas: Map<String, String>, sesion: Sesion): ResultadoMezcla
    suspend fun mezclarSi(parche: Map<String, JsonElement>, esperado: Map<String, JsonElement?>, sesion: Sesion): ResultadoMezcla
}

// BitacoraRemoteDataSource.swift. Se lee con leer_bitacora (fila + md5 de cada clave) y se escribe con guardar_bitacora,
// que solo aplica el parche si nadie cambió esos bloques desde la lectura. Nunca un upsert de la fila: si faltan las
// funciones, el cambio espera en la cola.
class RemotoSupabase(private val cliente: ClienteSupabase) : Remoto {
    override suspend fun leerFila(sesion: Sesion): FilaRemota? {
        val r = cliente.enviar("rest/v1/rpc/leer_bitacora", "POST", token = sesion.accessToken, cuerpo = "{}")
        if (r.codigo == 401 || r.codigo == 403) throw ErrorRed.NoAutorizado
        if (r.ok) return conHuellas(r.cuerpo)
        if (!faltaFuncion(r)) throw ErrorRed.Servidor(r.codigo, r.cuerpo)
        val r2 = cliente.enviar("rest/v1/bitacora", consulta = mapOf("select" to "data,updated_at", "user_id" to "eq.${sesion.userId}"),
            token = sesion.accessToken)
        if (r2.codigo == 401 || r2.codigo == 403) throw ErrorRed.NoAutorizado
        if (r2.codigo != 200) throw ErrorRed.Servidor(r2.codigo, r2.cuerpo)
        val fila = (JsonBitacora.parseToJsonElement(r2.cuerpo) as? JsonArray)?.firstOrNull().objeto ?: return null
        return FilaRemota(fila["data"].objeto ?: JsonObject(emptyMap()), fila["updated_at"].texto)
    }

    override suspend fun mezclar(parche: Map<String, JsonElement>, huellas: Map<String, String>, sesion: Sesion): ResultadoMezcla {
        require(parche.keys.none { it in ContratoDatos.especiales }) { "apuntes y _meta no se escriben desde Android" }
        val h = JsonObject(parche.keys.associateWith { JsonPrimitive(huellas[it] ?: "") })
        val cuerpo = JsonObject(mapOf("p_patch" to JsonObject(parche), "p_huellas" to h)).toString()
        return resultado(cliente.enviar("rest/v1/rpc/guardar_bitacora", "POST", token = sesion.accessToken, cuerpo = cuerpo, tiempoMs = 15_000))
    }

    override suspend fun mezclarSi(parche: Map<String, JsonElement>, esperado: Map<String, JsonElement?>, sesion: Sesion): ResultadoMezcla {
        require(parche.keys.none { it in ContratoDatos.especiales }) { "apuntes y _meta no se escriben desde Android" }
        val previo = JsonObject(esperado.filterValues { it != null }.mapValues { it.value!! })
        val cuerpo = JsonObject(mapOf("p_patch" to JsonObject(parche), "p_esperado" to previo)).toString()
        return resultado(cliente.enviar("rest/v1/rpc/merge_bitacora_si", "POST", token = sesion.accessToken, cuerpo = cuerpo, tiempoMs = 15_000))
    }

    private fun resultado(r: Respuesta): ResultadoMezcla {
        if (r.codigo == 401 || r.codigo == 403) throw ErrorRed.NoAutorizado
        if (r.ok) return if (r.cuerpo.trim() == "true") ResultadoMezcla.APLICADA else ResultadoMezcla.CONFLICTO
        if (faltaFuncion(r)) throw SinActualizar()
        throw ErrorRed.Servidor(r.codigo, r.cuerpo)
    }

    companion object {
        fun faltaFuncion(r: Respuesta) = r.codigo == 404 || r.cuerpo.contains("PGRST202")

        /// `{"data": {...}, "updated_at": "...", "huellas": {...}}`, o `null` si la cuenta aún no tiene fila.
        fun conHuellas(texto: String): FilaRemota? {
            val v = JsonBitacora.parseToJsonElement(texto)
            if (v is JsonNull) return null
            val o = v.objeto ?: throw ErrorRed.Servidor(200, "respuesta inválida")
            val datos = o["data"].objeto ?: throw ErrorRed.Servidor(200, "respuesta sin datos")
            val huellas = o["huellas"].objeto?.mapNotNull { (k, h) -> h.texto?.let { k to it } }?.toMap() ?: emptyMap()
            return FilaRemota(datos, o["updated_at"].texto, huellas)
        }
    }
}

// AlmacenLocal.swift: por usuario, la última fila leída (base.json, tal cual) y la cola de operaciones sin subir.
class AlmacenLocal(private val raiz: File) {
    private val cola = ListSerializer(OperacionPendiente.serializer())

    private fun carpeta(uid: String) = File(raiz, "bitacora/$uid").apply { mkdirs() }

    fun leerBase(uid: String): DocumentoBitacora? =
        File(carpeta(uid), "base.json").takeIf { it.exists() }?.let { runCatching { DocumentoBitacora.desde(it.readText()) }.getOrNull() }

    fun guardarBase(uid: String, doc: DocumentoBitacora) = escribir(File(carpeta(uid), "base.json"), doc.serializado())

    fun pendientes(uid: String): List<OperacionPendiente> =
        File(carpeta(uid), "pendientes.json").takeIf { it.exists() }
            ?.let { runCatching { JsonBitacora.decodeFromString(cola, it.readText()) }.getOrNull() } ?: emptyList()

    fun guardarPendientes(uid: String, lista: List<OperacionPendiente>) =
        escribir(File(carpeta(uid), "pendientes.json"), JsonBitacora.encodeToString(cola, lista))

    fun borrar(uid: String) {
        File(raiz, "bitacora/$uid").deleteRecursively()
    }

    private fun escribir(f: File, texto: String) {
        val tmp = File(f.parentFile, f.name + ".tmp")
        tmp.writeText(texto)
        if (!tmp.renameTo(f)) {
            f.delete()
            tmp.renameTo(f)
        }
    }
}

data class EstadoSync(
    val sincronizando: Boolean = false,
    val pendientes: Int = 0,
    val error: String? = null,
    val ultimaMs: Long? = null,
)

// SyncEngine.swift, en pequeño: lo visible es la base con la cola aplicada encima. Cada ciclo lee la fila, vuelve a
// aplicar la cola sobre lo último de la nube y sube solo las claves que cambian, comprobadas con sus huellas. Si otro
// cliente escribió esos bloques entretanto, se repite sobre lo nuevo (hasta cuatro veces).
class MotorSync(
    private val auth: AuthRepositorio,
    private val remoto: Remoto,
    private val almacen: AlmacenLocal,
    private val uid: String,
) {
    private val cerrojo = Mutex()
    private val _documento = MutableStateFlow(visible())
    val documento: StateFlow<DocumentoBitacora?> = _documento.asStateFlow()
    private val _estado = MutableStateFlow(EstadoSync(pendientes = almacen.pendientes(uid).size))
    val estado: StateFlow<EstadoSync> = _estado.asStateFlow()

    private fun visible(): DocumentoBitacora? {
        val base = almacen.leerBase(uid) ?: return if (almacen.pendientes(uid).isEmpty()) null else DocumentoBitacora.vacio
        return AplicarOperaciones.sobre(base, almacen.pendientes(uid).map { it.operacion }).first
    }

    suspend fun encolar(op: Operacion) {
        cerrojo.withLock {
            almacen.guardarPendientes(uid, almacen.pendientes(uid) + OperacionPendiente(UUID.randomUUID().toString(), op))
            _documento.value = visible()
            _estado.value = _estado.value.copy(pendientes = almacen.pendientes(uid).size)
        }
        sincronizar()
    }

    suspend fun sincronizar() {
        _estado.value = _estado.value.copy(sincronizando = true)
        try {
            cerrojo.withLock { conRenovacion { traerYSubir(it) } }
            _estado.value = EstadoSync(pendientes = almacen.pendientes(uid).size, ultimaMs = System.currentTimeMillis())
        } catch (e: ErrorRed.SinConexion) {
            _estado.value = _estado.value.copy(sincronizando = false, error = "sin conexión, se guarda en el móvil.")
        } catch (e: Exception) {
            _estado.value = _estado.value.copy(sincronizando = false, error = e.message ?: "no se pudo sincronizar.")
            if (e is ErrorRed.NoAutorizado) throw e
        }
    }

    private suspend fun conRenovacion(trabajo: suspend (Sesion) -> Unit) {
        try {
            trabajo(auth.sesionValida())
        } catch (e: ErrorRed.NoAutorizado) {
            val nueva = auth.sesionValida(forzar = true)
            if (nueva.userId != uid) throw ErrorRed.NoAutorizado
            trabajo(nueva)
        }
    }

    private suspend fun traerYSubir(sesion: Sesion) {
        var intento = 0
        while (true) {
            val fila = remoto.leerFila(sesion) ?: FilaRemota(JsonObject(emptyMap()), null, emptyMap())
            val nube = DocumentoBitacora(fila.datos)
            val lote = almacen.pendientes(uid)
            if (lote.isEmpty()) {
                almacen.guardarBase(uid, nube)
                _documento.value = nube
                return
            }
            val (resultado, parche) = AplicarOperaciones.sobre(nube, lote.map { it.operacion })
            if (parche.isNotEmpty()) {
                val r = if (fila.huellas != null) {
                    remoto.mezclar(parche, fila.huellas, sesion)
                } else {
                    remoto.mezclarSi(parche, parche.keys.associateWith { nube.valor(it) }, sesion)
                }
                if (r == ResultadoMezcla.CONFLICTO) {
                    intento += 1
                    if (intento < 4) continue
                    throw Exception("otro dispositivo estaba guardando a la vez; se reintentará.")
                }
            }
            almacen.guardarBase(uid, resultado)
            val hechas = lote.map { it.id }.toSet()
            val quedan = almacen.pendientes(uid).filter { it.id !in hechas }
            almacen.guardarPendientes(uid, quedan)
            _documento.value = AplicarOperaciones.sobre(resultado, quedan.map { it.operacion }).first
            return
        }
    }
}
