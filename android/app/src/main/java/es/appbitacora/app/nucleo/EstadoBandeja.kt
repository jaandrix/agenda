package es.appbitacora.app.nucleo

import es.appbitacora.app.datos.Bandeja
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.FilaBandeja
import es.appbitacora.app.datos.JsonBitacora
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionBandeja
import es.appbitacora.app.datos.comoId
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.lista
import es.appbitacora.app.datos.objeto
import es.appbitacora.app.datos.texto
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.serialization.SerializationException
import java.io.IOException

data class PropuestasPendientes(val filas: List<FilaBandeja> = emptyList(), val enLaWeb: Int = 0)

// BandejaConector (BandejaView.swift). Una propuesta se borra del servidor solo cuando la nube ya la tiene en su historial:
// si este móvil pierde la cola antes, sigue allí. Aplicarla dos veces no puede pasar: su operación mira antes el historial.
class EstadoBandeja(private val servidor: Servidor, private val guardar: suspend (List<Operacion>) -> Boolean, private val avisar: (String) -> Unit) {
    private val _pendientes = MutableStateFlow(PropuestasPendientes())
    val pendientes: StateFlow<PropuestasPendientes> = _pendientes.asStateFlow()
    private val turno = Mutex()
    private var ultima = 0L
    private var avisadas = emptySet<String>()
    private var porBorrar = false

    fun olvidar() {
        _pendientes.value = PropuestasPendientes()
        ultima = 0L
        avisadas = emptySet()
        porBorrar = false
    }

    private fun refs(d: DocumentoBitacora?) = d?.valor("registroConector").lista.orEmpty().mapNotNull { it["id"].comoId }.toSet()

    /// Al sincronizar, como mucho cada 30 segundos; en su pantalla, siempre. Sin red no pasa nada: se mira en la siguiente.
    suspend fun revisar(motor: MotorSync, forzar: Boolean = false) {
        if (!forzar && !porBorrar && System.currentTimeMillis() - ultima < 30_000) return
        if (!turno.tryLock()) return
        try {
            val r = servidor.pedir("rest/v1/conector_bandeja", consulta = mapOf("select" to "id,op,creado", "order" to "creado"))
            if (!r.ok) return
            ultima = System.currentTimeMillis()
            val leidas = JsonBitacora.parseToJsonElement(r.cuerpo).lista.orEmpty().mapNotNull { f -> FilaBandeja(f["id"].comoId ?: return@mapNotNull null, f["op"].objeto ?: return@mapNotNull null, f["creado"].texto ?: "") }
            val confirmadas = refs(motor.enLaNube())
            val listas = leidas.filter { it.ref in confirmadas }
            if (listas.isNotEmpty()) servidor.pedir("rest/v1/conector_bandeja", "DELETE", mapOf("id" to "in.(${listas.take(100).joinToString(",") { it.id }})"))
            val doc = motor.documento.value ?: return
            val atendidas = refs(doc)
            val filas = leidas.filter { it.ref !in atendidas && it.ref !in confirmadas }
            val aplicar = automaticas(filas, doc)
            _pendientes.value = PropuestasPendientes(filas.filter { Bandeja.espera(it.op) }, filas.count { !Bandeja.espera(it.op) } - aplicar.size)
            if (aplicar.isNotEmpty() && guardar(aplicar.map { operacion(it, "auto") })) contar(aplicar, motor)
            else {
                val nuevas = _pendientes.value.filas.map { it.id }.filter { it !in avisadas }
                if (nuevas.isNotEmpty() && !forzar) avisar(if (nuevas.size == 1) "una propuesta espera tu visto bueno." else "${nuevas.size} propuestas esperan tu visto bueno.")
                avisadas = _pendientes.value.filas.map { it.id }.toSet()
            }
            porBorrar = aplicar.isNotEmpty() || leidas.any { it.ref in atendidas && it.ref !in confirmadas }
        } catch (_: IOException) {
        } catch (_: SesionCerrada) {
        } catch (_: SerializationException) {
        } finally {
            turno.unlock()
        }
    }

    /// Una entrada con QR espera a que esté su evento, que puede crearlo otra fila.
    private fun automaticas(filas: List<FilaBandeja>, doc: DocumentoBitacora): List<FilaBandeja> {
        val eventos = doc.valor("entries").lista.orEmpty().mapNotNull { it["id"].comoId }.toMutableSet()
        return filas.filter { f ->
            val si = !Bandeja.espera(f.op) && Bandeja.sabeAplicar(f.op) && (f.tipo != "entrada" || f.op["eventoId"].comoId in eventos)
            if (si && f.tipo == "evento") eventos.add(f.ref)
            si
        }
    }

    private fun contar(filas: List<FilaBandeja>, motor: MotorSync) {
        val doc = motor.documento.value ?: return
        val bien = filas.filter { !Bandeja.fallida(it.ref, doc) }
        val de = (bien.ifEmpty { filas }).map { Bandeja.origen(it.op) }.distinct().singleOrNull() ?: "tu ia"
        val una = bien.singleOrNull()?.let { f -> Bandeja.registro(doc).firstOrNull { it.ref == f.ref }?.resumen }
        avisar(when {
            bien.isEmpty() -> "algo de $de no se ha podido aplicar."
            una != null -> "de $de: ${Bandeja.conFechas(una, "${Fechas.dia()}")}"
            else -> "${bien.size} cosas nuevas de $de."
        })
    }

    fun operacion(f: FilaBandeja, origen: String): OperacionBandeja {
        val ms = System.currentTimeMillis()
        return OperacionBandeja.Aplicar(f.ref, f.op, origen, Fechas.isoUtc(ms), "${Fechas.dia()}", ms)
    }

    private fun quitar(filas: List<FilaBandeja>) {
        porBorrar = true
        val ids = filas.map { it.id }.toSet()
        _pendientes.value = _pendientes.value.let { p -> p.copy(filas = p.filas.filter { it.id !in ids }) }
    }

    suspend fun validar(filas: List<FilaBandeja>, motor: MotorSync) {
        val sabe = filas.filter { Bandeja.sabeAplicar(it.op) }
        if (sabe.isEmpty() || !guardar(sabe.map { operacion(it, "validado") })) return
        quitar(sabe)
        val mal = motor.documento.value?.let { d -> sabe.count { Bandeja.fallida(it.ref, d) } } ?: 0
        val bien = sabe.size - mal
        avisar(listOf(if (bien == 0) "" else if (bien == 1) "cambio validado." else "$bien cambios validados.",
            if (mal == 0) "" else if (mal == 1) "uno se ha quedado sin aplicar." else "$mal se han quedado sin aplicar.").filter { it.isNotEmpty() }.joinToString(" "))
    }

    suspend fun descartar(filas: List<FilaBandeja>) {
        val cuando = Fechas.isoUtc(System.currentTimeMillis())
        if (filas.isEmpty() || !guardar(filas.map { f -> Bandeja.describir(f.op).let { OperacionBandeja.Descartar(f.ref, f.tipo, "${it.tipo}: ${it.texto}", cuando) } })) return
        quitar(filas)
        avisar(if (filas.size == 1) "cambio descartado." else "${filas.size} cambios descartados.")
    }

    suspend fun deshacer(ref: String, motor: MotorSync) {
        if (!guardar(listOf(OperacionBandeja.Deshacer(ref)))) return
        val hecho = motor.documento.value?.let { d -> Bandeja.registro(d).firstOrNull { it.ref == ref }?.deshecho } == true
        avisar(if (hecho) "deshecho." else "no se ha podido deshacer: todo sigue como estaba.")
    }
}
