package es.appbitacora.app.nucleo

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import es.appbitacora.app.datos.AmigoSocial
import es.appbitacora.app.datos.CuentasSocial
import es.appbitacora.app.datos.DatosSocial
import es.appbitacora.app.datos.EntradaOcio
import es.appbitacora.app.datos.EventoRecibido
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.GastoSocial
import es.appbitacora.app.datos.GrupoSocial
import es.appbitacora.app.datos.JsonBitacora
import es.appbitacora.app.datos.LecturaSocial
import es.appbitacora.app.datos.MiembroSocial
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionApunte
import es.appbitacora.app.datos.RecomendacionOcio
import es.appbitacora.app.datos.SolicitudSocial
import es.appbitacora.app.datos.comoId
import es.appbitacora.app.datos.decimal
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.js
import es.appbitacora.app.datos.lista
import es.appbitacora.app.datos.objeto
import es.appbitacora.app.datos.texto
import es.appbitacora.app.datos.textoLleno
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import java.math.BigDecimal

class ErrorSocial(val mensaje: String, val codigo: String) : Exception(mensaje)

// Las tablas y funciones de Social, las mismas que usan la web y el iPhone (supabase/sql/gastos_compartidos.sql). Lo que se
// crea lleva el id puesto desde aquí: si la respuesta se pierde y se repite, el servidor dice que ya está y no sale dos veces.
class RepositorioSocial(private val servidor: Servidor) {
    private suspend fun exigir(ruta: String, metodo: String = "GET", consulta: Map<String, String> = emptyMap(), cuerpo: JsonElement? = null): JsonElement? {
        val r = servidor.pedir(ruta, metodo, consulta) { cuerpo?.toString() }
        val j = runCatching { JsonBitacora.parseToJsonElement(r.cuerpo) }.getOrNull()
        if (!r.ok) throw ErrorSocial(j["message"].texto ?: "error ${r.codigo}", j["code"].texto ?: "")
        return j
    }

    private suspend fun crear(ruta: String, cuerpo: JsonElement) {
        try { exigir(ruta, "POST", cuerpo = cuerpo) } catch (e: ErrorSocial) { if (e.codigo != REPETIDO) throw e }
    }

    private suspend fun filas(tabla: String, vararg consulta: Pair<String, String>): JsonArray =
        exigir("rest/v1/$tabla", consulta = mapOf("select" to "*") + consulta).lista ?: JsonArray(emptyList())

    private fun en(ids: Collection<String>) = "in.(${ids.joinToString(",")})"

    /// Si algo falla no se enseña a medias: un grupo sin sus gastos parecería saldado.
    suspend fun cargar(): DatosSocial = coroutineScope {
        val yo = servidor.yo()
        val grupos = async {
            val gs = filas("grupos_gastos", "order" to "creado_en.desc")
            val ids = gs.mapNotNull { it["id"].texto }
            if (ids.isEmpty()) emptyList() else {
                val m = async { filas("grupos_gastos_miembros", "grupo_id" to en(ids), "order" to "creado_en") }
                val x = async { filas("gastos_compartidos", "grupo_id" to en(ids), "order" to "fecha.desc,creado_en.desc") }
                LecturaSocial.grupos(gs, m.await(), x.await())
            }
        }
        val eventos = async { filas("eventos_compartidos", "destinatario_id" to "eq.$yo", "order" to "creado_en.desc") }
        val amigos = async { filas("amistades", "select" to "friend_id,friend_nombre,creado_en", "user_id" to "eq.$yo", "order" to "creado_en.desc") }
        val solicitudes = async {
            filas("solicitudes_amistad", "select" to "id,remitente_id,destinatario_id,estado,creado_en", "estado" to "eq.pendiente", "or" to "(remitente_id.eq.$yo,destinatario_id.eq.$yo)", "order" to "creado_en.desc")
        }
        val codigo = async { filas("codigos_amigo", "select" to "codigo", "user_id" to "eq.$yo") }
        fun otro(s: JsonElement) = (if (s["destinatario_id"].texto == yo) s["remitente_id"] else s["destinatario_id"]).texto
        val gente = (listOf(yo) + eventos.await().mapNotNull { it["remitente_id"].texto } + amigos.await().mapNotNull { it["friend_id"].texto } + solicitudes.await().mapNotNull(::otro)).distinct()
        val nombres = try {
            filas("perfiles_publicos", "select" to "user_id,nombre_publico", "user_id" to en(gente)).mapNotNull { x -> x["user_id"].texto?.let { u -> x["nombre_publico"].textoLleno?.let { u to it } } }.toMap()
        } catch (e: ErrorSocial) { emptyMap() }
        val porAmistad = amigos.await().mapNotNull { a -> a["friend_id"].texto?.let { id -> a["friend_nombre"].textoLleno?.let { id to it } } }.toMap()
        DatosSocial(yo, nombres[yo] ?: "", grupos.await(),
            eventos.await().mapNotNull { e -> e["id"].comoId?.let { EventoRecibido(it, nombres[e["remitente_id"].texto] ?: porAmistad[e["remitente_id"].texto] ?: "Un amigo", e["evento"], e["nota"].texto ?: "") } },
            amigos.await().mapNotNull { a -> a["friend_id"].texto?.let { AmigoSocial(it, nombres[it] ?: porAmistad[it] ?: "Amigo sin nombre") } },
            solicitudes.await().mapNotNull { s -> s["id"].comoId?.let { SolicitudSocial(it, nombres[otro(s)] ?: "Alguien", s["destinatario_id"].texto == yo) } },
            codigo.await().firstOrNull()["codigo"].texto)
    }

    suspend fun responder(id: String, aceptar: Boolean) { exigir("rest/v1/rpc/responder_solicitud_amistad", "POST", cuerpo = objeto("p_solicitud_id" to js(id), "p_aceptar" to js(aceptar))) }

    /// True si ya sois amigos al momento, porque esa persona te había mandado antes una solicitud.
    suspend fun enviarSolicitud(codigo: String) = exigir("rest/v1/rpc/enviar_solicitud_amistad_por_codigo", "POST", cuerpo = objeto("p_codigo" to js(codigo))).texto == "aceptada_directa"

    suspend fun eliminarAmigo(id: String) { exigir("rest/v1/rpc/eliminar_amigo", "POST", cuerpo = objeto("p_friend_id" to js(id))) }

    /// Sin 0, O, 1 ni I, para no confundirse al escribirlo. Solo se repite si ese código ya era de otra persona.
    suspend fun generarCodigo() {
        val yo = servidor.yo()
        for (intento in 1..3) {
            val codigo = (1..8).map { "ABCDEFGHJKLMNPQRSTUVWXYZ23456789".random() }.joinToString("")
            try { exigir("rest/v1/codigos_amigo", "POST", cuerpo = objeto("user_id" to js(yo), "codigo" to js(codigo))); return } catch (e: ErrorSocial) { if (e.codigo != REPETIDO || intento == 3) throw e }
        }
    }

    /// Al crear, el grupo y luego su gente (tú el primero); al editar, nombre, descripción y los nuevos.
    suspend fun guardarGrupo(id: String, esNuevo: Boolean, nombre: String, descripcion: String, gente: List<MiembroSocial>) {
        val desc = if (descripcion.isEmpty()) JsonNull else js(descripcion)
        if (esNuevo) crear("rest/v1/grupos_gastos", objeto("id" to js(id), "nombre" to js(nombre), "descripcion" to desc, "creador_id" to js(servidor.yo())))
        else exigir("rest/v1/grupos_gastos", "PATCH", mapOf("id" to "eq.$id"), objeto("nombre" to js(nombre), "descripcion" to desc))
        if (gente.isNotEmpty()) crear("rest/v1/grupos_gastos_miembros", JsonArray(gente.map { objeto("id" to js(it.id), "grupo_id" to js(id), "user_id" to (it.userId?.let(::js) ?: JsonNull), "nombre" to js(it.nombre)) }))
    }

    suspend fun salirGrupo(id: String) { exigir("rest/v1/rpc/salir_grupo_gastos", "POST", cuerpo = objeto("p_grupo" to js(id))) }
    suspend fun borrarGrupo(id: String) { exigir("rest/v1/grupos_gastos", "DELETE", mapOf("id" to "eq.$id")) }

    private fun euros(c: Int) = js(BigDecimal(c).movePointLeft(2))

    suspend fun guardarGasto(grupo: String, g: GastoSocial, esNuevo: Boolean) {
        val fila = mapOf("grupo_id" to js(grupo), "tipo" to js(g.tipo), "titulo" to js(g.titulo), "importe" to euros(g.centimos), "pagado_por" to js(g.pagadoPor), "modo" to js(g.modo), "fecha" to js(g.fecha),
            "categoria" to (g.categoria?.let(::js) ?: JsonNull),
            "reparto" to JsonArray(g.reparto.map { r -> JsonObject(mapOf("miembro" to js(r.miembro), "importe" to euros(r.centimos)) + (r.partes?.let { mapOf("partes" to JsonPrimitive(it)) } ?: emptyMap())) }))
        if (esNuevo) crear("rest/v1/gastos_compartidos", JsonObject(fila + mapOf("id" to js(g.id), "creado_por" to js(servidor.yo()))))
        else exigir("rest/v1/gastos_compartidos", "PATCH", mapOf("id" to "eq.${g.id}"), JsonObject(fila + ("actualizado_en" to js(Fechas.isoUtc(System.currentTimeMillis())))))
    }

    suspend fun borrarGasto(id: String) { exigir("rest/v1/gastos_compartidos", "DELETE", mapOf("id" to "eq.$id")) }
    suspend fun descartarEvento(id: String) { exigir("rest/v1/eventos_compartidos", "DELETE", mapOf("id" to "eq.$id")) }

    suspend fun recomendaciones(): List<RecomendacionOcio> {
        val f = filas("recomendaciones", "select" to "id,remitente_id,tipo,entrada,nota", "destinatario_id" to "eq.${servidor.yo()}", "order" to "creado_en.desc")
        if (f.isEmpty()) return emptyList()
        val nombres = filas("perfiles_publicos", "select" to "user_id,nombre_publico", "user_id" to en(f.mapNotNull { it["remitente_id"].texto }.distinct())).associate { it["user_id"].texto to it["nombre_publico"].textoLleno }
        return f.mapNotNull { r ->
            val e = r["entrada"]
            RecomendacionOcio(r["id"].comoId ?: return@mapNotNull null, r["tipo"].texto ?: return@mapNotNull null, e["title"].texto ?: "sin título", e["author"].texto ?: "", e["portada"].texto ?: "",
                e["year"].let { it.texto ?: it.decimal?.toPlainString() } ?: "", r["nota"].texto ?: "", nombres[r["remitente_id"].texto] ?: "un amigo")
        }
    }

    suspend fun recomendar(amigo: String, e: EntradaOcio, nota: String) {
        val entrada = mapOf("title" to e.titulo, "author" to e.autor, "portada" to e.portada.takeIf { it.startsWith("https://") }.orEmpty(), "year" to e.anio).filterValues { it.isNotEmpty() }.mapValues { js(it.value) }
        exigir("rest/v1/recomendaciones", "POST", cuerpo = objeto("remitente_id" to js(servidor.yo()), "destinatario_id" to js(amigo), "tipo" to js(e.tipo), "entrada" to JsonObject(entrada), "nota" to if (nota.isBlank()) JsonNull else js(nota.trim())))
    }

    suspend fun quitarRecomendacion(id: String) { exigir("rest/v1/recomendaciones", "DELETE", mapOf("id" to "eq.$id")) }

    private companion object { const val REPETIDO = "23505" }
}

/// Lo último traído, solo en memoria: se pinta al momento y se vuelve a pedir si tiene más de un minuto o tras un cambio.
class EstadoSocial(private val repo: RepositorioSocial, private val alcance: CoroutineScope, private val avisar: (String) -> Unit, private val guardar: suspend (List<Operacion>) -> Boolean) {
    var datos by mutableStateOf<DatosSocial?>(null)
        private set
    var error by mutableStateOf<String?>(null)
        private set
    var ocupado by mutableStateOf(false)
        private set
    private var traido = 0L
    private var carga: Job? = null

    fun cargar(siempre: Boolean = false) {
        if (carga?.isActive == true || !siempre && datos != null && System.currentTimeMillis() - traido in 0 until 60_000) return
        carga = alcance.launch { recargar() }
    }

    fun grupo(id: String): GrupoSocial? = datos?.grupos?.firstOrNull { it.id == id }

    private suspend fun recargar() {
        try {
            datos = repo.cargar()
            traido = System.currentTimeMillis()
            error = null
        } catch (e: ErrorRed) { error = if (e == ErrorRed.SinConexion) "sin conexión: social necesita internet." else "no se pudo cargar social." }
        catch (e: ErrorSocial) { error = "no se pudo cargar social." }
        catch (e: SesionCerrada) { error = "la sesión ha caducado." }
    }

    /// Hace el cambio en el servidor y vuelve a pedirlo todo. False si no ha salido (ya se ha dicho por qué).
    suspend fun hacer(fallo: String, f: suspend (RepositorioSocial) -> Unit): Boolean {
        if (ocupado) return false
        ocupado = true
        try {
            f(repo)
            recargar()
            return true
        } catch (e: ErrorRed) { avisar(if (e == ErrorRed.SinConexion) "sin conexión." else fallo) }
        catch (e: ErrorSocial) { avisar(CuentasSocial.error(e.mensaje, fallo)) }
        catch (e: SesionCerrada) { avisar("la sesión ha caducado.") }
        finally { ocupado = false }
        return false
    }

    fun lanzar(fallo: String, bien: String? = null, despues: () -> Unit = {}, f: suspend (RepositorioSocial) -> Unit) {
        alcance.launch { if (hacer(fallo, f)) { bien?.let(avisar); despues() } }
    }

    fun anadirEvento(e: EventoRecibido) {
        val o = CuentasSocial.entrada(e, Fechas.isoUtc(System.currentTimeMillis())) ?: return avisar("ese evento no se puede añadir: llegó con datos raros.")
        alcance.launch {
            if (ocupado || !guardar(listOf(OperacionApunte.AnadirEnLista("entries", o)))) return@launch
            avisar("añadido a tu calendario.")
            hacer("añadido, pero no se pudo quitar de la lista.") { it.descartarEvento(e.id) }
        }
    }

    var recomendaciones by mutableStateOf<List<RecomendacionOcio>>(emptyList())
        private set

    /// Sin red o con un fallo, Ocio sale sin ellas.
    fun cargarRecomendaciones() {
        alcance.launch { recomendaciones = try { repo.recomendaciones() } catch (e: ErrorRed) { return@launch } catch (e: ErrorSocial) { return@launch } catch (e: SesionCerrada) { return@launch } }
    }

    fun quitarRecomendacion(id: String) {
        val antes = recomendaciones
        recomendaciones = antes.filter { it.id != id }
        alcance.launch { if (!hacer("no se pudo quitar la recomendación.") { it.quitarRecomendacion(id) }) recomendaciones = antes }
    }

    fun olvidar() {
        recomendaciones = emptyList()
        carga?.cancel()
        datos = null
        error = null
        traido = 0
    }
}
