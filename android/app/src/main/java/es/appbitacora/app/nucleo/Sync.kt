package es.appbitacora.app.nucleo

import es.appbitacora.app.datos.AplicarOperaciones
import es.appbitacora.app.datos.ContratoDatos
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.FotoImportacion
import es.appbitacora.app.datos.JsonBitacora
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionPendiente
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.objeto
import es.appbitacora.app.datos.texto
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.util.UUID
import java.util.concurrent.atomic.AtomicLong

data class FilaRemota(val datos: JsonObject, val actualizado: String?, val huellas: Map<String, String>? = null)

enum class ResultadoMezcla { APLICADA, CONFLICTO }

class SinActualizar : Exception("faltan las funciones de escritura protegida en el servidor.")

/// La nube no admite los datos del cambio (demasiado grande o un valor imposible): volver a mandarlos daría lo mismo.
class Rechazado : Exception("la nube no admite ese cambio.")

class Conflicto : Exception("otro dispositivo estaba guardando a la vez.")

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
        if (rechazaLosDatos(r)) throw Rechazado()
        throw ErrorRed.Servidor(r.codigo, r.cuerpo)
    }

    companion object {
        // Un parche demasiado grande (413) o un valor que Postgres no puede guardar (clases 22 y 54, o una restricción). Lo
        // demás puede ser de la red, de la sesión o del servidor, y el cambio espera en la cola.
        fun rechazaLosDatos(r: Respuesta): Boolean {
            if (r.codigo == 413) return true
            if (r.codigo != 400) return false
            val c = runCatching { JsonBitacora.parseToJsonElement(r.cuerpo) }.getOrNull()["code"].texto ?: return false
            return c.startsWith("22") || c.startsWith("54") || c == "23514"
        }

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
    private fun carpeta(uid: String) = File(raiz, "bitacora/$uid").apply { mkdirs() }

    fun leerBase(uid: String): DocumentoBitacora? =
        File(carpeta(uid), "base.json").takeIf { it.exists() }?.let { runCatching { DocumentoBitacora.desde(it.readText()) }.getOrNull() }

    fun guardarBase(uid: String, doc: DocumentoBitacora) = escribir(File(carpeta(uid), "base.json"), doc.serializado())

    /// La cola guardada. Lo que no se sepa leer (un archivo a medias, una operación de otra versión) no se pierde: se
    /// aparta en su propio archivo antes de que se escriba encima.
    fun pendientes(uid: String): List<OperacionPendiente> {
        val f = File(carpeta(uid), "pendientes.json").takeIf { it.exists() } ?: return emptyList()
        val texto = f.readText()
        val lista = runCatching { JsonBitacora.parseToJsonElement(texto) as JsonArray }.getOrNull()
        if (lista == null) {
            apartar(uid, texto)
            return emptyList()
        }
        return lista.mapNotNull { x ->
            runCatching { JsonBitacora.decodeFromJsonElement(OperacionPendiente.serializer(), x) }.getOrElse { apartar(uid, x.toString()); null }
        }
    }

    fun guardarPendientes(uid: String, lista: List<OperacionPendiente>) =
        escribir(File(carpeta(uid), "pendientes.json"), JsonBitacora.encodeToString(ListSerializer(OperacionPendiente.serializer()), lista))

    /// Cambios que no se han podido leer o que la nube no admite, uno por línea.
    fun apartar(uid: String, texto: String) {
        val f = File(carpeta(uid), "apartadas.jsonl")
        if (!f.exists() || texto !in f.readText()) f.appendText(texto.replace("\n", " ") + "\n")
    }

    fun fotoImportacion(uid: String): FotoImportacion? = File(carpeta(uid), "importacion.json").takeIf { it.exists() }
        ?.let { f -> runCatching { JsonBitacora.decodeFromString(FotoImportacion.serializer(), f.readText()) }.getOrNull() }

    /// Si no cabe, se importa igual y solo falta poder deshacerlo.
    fun guardarFotoImportacion(uid: String, foto: FotoImportacion?) {
        val f = File(carpeta(uid), "importacion.json")
        if (foto == null) f.delete() else runCatching { escribir(f, JsonBitacora.encodeToString(FotoImportacion.serializer(), foto)) }
    }

    fun borrar(uid: String) {
        File(raiz, "bitacora/$uid").deleteRecursively()
    }

    // Se escribe aparte y se cambia de golpe: si la app se cierra a la mitad, queda lo de antes entero.
    private fun escribir(f: File, texto: String) {
        val tmp = File(f.parentFile, f.name + ".tmp")
        FileOutputStream(tmp).use { it.write(texto.toByteArray(Charsets.UTF_8)); it.fd.sync() }
        Files.move(tmp.toPath(), f.toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE)
    }
}

data class EstadoSync(
    val sincronizando: Boolean = false,
    val pendientes: Int = 0,
    val error: String? = null,
    val sinRed: Boolean = false,
    val ultimaMs: Long? = null,
)

/// Qué hacer después de un ciclo: nada, volver a probar en un rato, o esperar a que algo cambie.
enum class FinSync { BIEN, REINTENTAR, PARAR }

// SyncEngine.swift: lo visible es la base con la cola aplicada encima. Cada ciclo lee la fila, vuelve a aplicar la cola
// sobre lo último de la nube y sube solo las claves que cambian, comprobadas con sus huellas. Si otro cliente escribió esos
// bloques entretanto, se repite sobre lo nuevo (hasta cuatro veces).
//
// Dos cerrojos: `red` (un ciclo a la vez) y `datos` (base y cola, solo mientras se tocan). Así apuntar o marcar no espera a
// que acabe una petición lenta. El JSON y el disco van siempre fuera del hilo principal.
class MotorSync(
    private val auth: AuthRepositorio,
    private val remoto: Remoto,
    private val almacen: AlmacenLocal,
    val uid: String,
    private val trabajo: CoroutineDispatcher = Dispatchers.IO,
) {
    private val red = Mutex()
    private val datos = Mutex()
    private var cargado = false
    private var cerrado = false
    private var base: DocumentoBitacora? = null
    private var cola: List<OperacionPendiente> = emptyList()
    private val pedidos = AtomicLong()
    private var atendidos = 0L

    private val _documento = MutableStateFlow<DocumentoBitacora?>(null)
    val documento: StateFlow<DocumentoBitacora?> = _documento.asStateFlow()
    private val _estado = MutableStateFlow(EstadoSync())
    val estado: StateFlow<EstadoSync> = _estado.asStateFlow()

    // Todo lo que toca base y cola pasa por aquí, con la copia del disco ya leída.
    private suspend fun <T> conDatos(f: () -> T): T = withContext(trabajo) {
        datos.withLock {
            if (!cargado) {
                base = almacen.leerBase(uid)
                cola = almacen.pendientes(uid)
                cargado = true
                publicar()
            }
            f()
        }
    }

    private fun publicar() {
        val b = base ?: if (cola.isEmpty()) null else DocumentoBitacora.vacio
        _documento.value = b?.let { AplicarOperaciones.sobre(it, cola.map { p -> p.operacion }).first }
        _estado.update { it.copy(pendientes = cola.size) }
    }

    suspend fun cargar() = conDatos { }

    /// La copia de la nube, sin la cola: lo que está aquí ya no se puede perder.
    suspend fun enLaNube(): DocumentoBitacora? = conDatos { base }

    /// Guarda los cambios en la cola (todos o ninguno) y los enseña ya. No sube: eso es `sincronizar`.
    suspend fun encolar(ops: List<Operacion>) = conDatos {
        if (cerrado) throw SesionCerrada()
        val nueva = cola + ops.map { OperacionPendiente(UUID.randomUUID().toString(), it) }
        almacen.guardarPendientes(uid, nueva)
        cola = nueva
        publicar()
    }

    suspend fun encolar(op: Operacion) = encolar(listOf(op))

    /// Deja de escribir en el disco (al salir de la cuenta), aunque haya un ciclo a medias.
    suspend fun cerrar(borrar: Boolean) = conDatos {
        cerrado = true
        if (borrar) almacen.borrar(uid)
    }

    /// Un ciclo. Si mientras se esperaba el turno ya empezó y acabó otro, ese vale. Lanza SesionCerrada si hay que entrar.
    suspend fun sincronizar(): FinSync {
        val miTurno = pedidos.incrementAndGet()
        return red.withLock {
            if (atendidos >= miTurno) return@withLock FinSync.BIEN
            val hasta = pedidos.get()
            cargar()
            _estado.update { it.copy(sincronizando = true) }
            try {
                conRenovacion { traerYSubir(it) }
                atendidos = hasta
                _estado.update { it.copy(error = null, sinRed = false, ultimaMs = System.currentTimeMillis()) }
                FinSync.BIEN
            } catch (e: SesionCerrada) {
                throw e
            } catch (e: CancellationException) {
                throw e
            } catch (e: ErrorRed.SinConexion) {
                fallo("sin conexión. lo que cambies se guarda en este móvil.", sinRed = true)
                FinSync.REINTENTAR
            } catch (e: ErrorRed.NoAutorizado) {
                fallo("el servidor no ha aceptado tu sesión. sal y vuelve a entrar.")
                FinSync.PARAR
            } catch (e: SinActualizar) {
                fallo("el servidor aún no admite cambios desde aquí. se guardan en este móvil.")
                FinSync.PARAR
            } catch (e: Conflicto) {
                fallo("otro dispositivo estaba guardando a la vez. se vuelve a probar.")
                FinSync.REINTENTAR
            } catch (e: ErrorRed.Servidor) {
                fallo("el servidor no responde. se vuelve a probar en un momento.")
                FinSync.REINTENTAR
            } catch (e: Rechazado) {
                fallo("un cambio no se ha podido guardar en la nube.")
                FinSync.PARAR
            } catch (e: IOException) {
                fallo("no se ha podido guardar en este móvil. mira si le queda espacio.")
                FinSync.REINTENTAR
            } catch (e: Exception) {
                fallo("no se ha entendido la respuesta del servidor. se vuelve a probar.")
                FinSync.REINTENTAR
            } finally {
                _estado.update { it.copy(sincronizando = false) }
            }
        }
    }

    private fun fallo(mensaje: String, sinRed: Boolean = false) = _estado.update { it.copy(error = mensaje, sinRed = sinRed) }

    // Un 401 se arregla renovando una vez. Si con el token nuevo sigue igual, no es la sesión: se dice y no se echa a nadie.
    private suspend fun conRenovacion(f: suspend (Sesion) -> Unit) {
        val s = withContext(trabajo) { auth.sesionValida() }
        if (s.userId != uid) throw SesionCerrada()
        try {
            f(s)
        } catch (e: ErrorRed.NoAutorizado) {
            f(withContext(trabajo) { auth.sesionValida(forzar = true) })
        }
    }

    private suspend fun traerYSubir(sesion: Sesion) {
        try {
            subir(sesion, conDatos { cola })
        } catch (e: Rechazado) {
            // La nube no admite los datos de algún cambio: se prueban de uno en uno para que no se quede toda la cola atrás.
            var malos = 0
            for (p in conDatos { cola }) {
                try {
                    subir(sesion, listOf(p))
                } catch (e: Rechazado) {
                    malos += 1
                    conDatos {
                        almacen.apartar(uid, JsonBitacora.encodeToString(OperacionPendiente.serializer(), p))
                        quitarDeLaCola(setOf(p.id))
                        publicar()
                    }
                }
            }
            if (malos > 0) throw Rechazado()
        }
    }

    private fun quitarDeLaCola(ids: Set<String>) {
        if (cola.none { it.id in ids }) return
        val quedan = cola.filter { it.id !in ids }
        if (!cerrado) almacen.guardarPendientes(uid, quedan)
        cola = quedan
    }

    private suspend fun subir(sesion: Sesion, lote: List<OperacionPendiente>) {
        repeat(4) {
            val fila = withContext(trabajo) { remoto.leerFila(sesion) } ?: FilaRemota(JsonObject(emptyMap()), null, emptyMap())
            val nube = DocumentoBitacora(fila.datos)
            val (resultado, parche) = withContext(trabajo) { AplicarOperaciones.sobre(nube, lote.map { it.operacion }) }
            val r = when {
                parche.isEmpty() -> ResultadoMezcla.APLICADA
                fila.huellas != null -> remoto.mezclar(parche, fila.huellas, sesion)
                else -> remoto.mezclarSi(parche, parche.keys.associateWith { nube.valor(it) }, sesion)
            }
            if (r == ResultadoMezcla.APLICADA) {
                conDatos {
                    // Primero la base: si la app se cierra entre las dos, la cola se reaplica y no pasa nada.
                    if (base?.datos != resultado.datos) {
                        if (!cerrado) almacen.guardarBase(uid, resultado)
                        base = resultado
                    }
                    quitarDeLaCola(lote.map { it.id }.toSet())
                    publicar()
                }
                return
            }
        }
        throw Conflicto()
    }
}
