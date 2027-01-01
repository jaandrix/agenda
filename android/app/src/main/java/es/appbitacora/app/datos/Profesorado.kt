package es.appbitacora.app.datos

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import java.time.LocalDate
import kotlin.math.roundToInt

// Profesorado, portado de LecturaProfesorado.swift. Clave `profesorado`: clases (alumnos, deberes y franjas de horario),
// sesiones (varias por casilla; `hecha` true, false o null, que es sin casilla; `descartada`), festivos y notas del día
// («claseId|fecha»). El cuadrante, correr el temario, importar y exportar siguen en la web.

data class AlumnoProfe(val id: String, val nombre: String)
data class DeberProfe(val id: String, val titulo: String, val entrega: String, val entregados: Set<String>)
data class FranjaProfe(val dia: Int, val inicio: String, val fin: String, val aula: String)
data class ClaseProfe(val id: String, val nombre: String, val materia: String, val color: String, val dias: List<Int>, val alumnos: List<AlumnoProfe>, val deberes: List<DeberProfe>, val horario: List<FranjaProfe>)
data class SesionProfe(val id: String, val claseId: String, val fecha: String, val titulo: String, val hecha: Boolean?, val descartada: Boolean, val orden: Double) {
    /// profeEsPendiente: con casilla, sin hacer ni descartar y de un día pasado.
    fun pendiente(hoy: String) = hecha == false && !descartada && fecha < hoy
}
data class AvanceProfe(val dadas: Int, val total: Int, val atrasadas: Int, val porDar: Int, val clases: Int, val fin: String, val estado: String) {
    val parte get() = if (total == 0) 0.0 else dadas.toDouble() / total
    val porcentaje get() = (parte * 100).roundToInt()
}

data class VistaProfesorado(val clases: List<ClaseProfe>, val sesiones: List<SesionProfe>, val festivos: Set<String>, val nombresFestivos: Map<String, String>, val notas: Map<String, String>, val cursoFin: String?) {
    fun clase(id: String) = clases.firstOrNull { it.id == id }

    /// profeEsLectivo: sin días marcados, de lunes a viernes; los festivos no cuentan para ninguna.
    fun esLectivo(c: ClaseProfe, dia: LocalDate): Boolean = "$dia" !in festivos && Fechas.diaJs(dia).let { if (c.dias.isEmpty()) it in 1..5 else it in c.dias }

    fun sesiones(claseId: String, fecha: String) = sesiones.filter { it.claseId == claseId && it.fecha == fecha }.sortedBy { it.orden }

    fun pendientes(hoy: String): List<SesionProfe> {
        val ids = clases.map { it.id }.toSet()
        return sesiones.filter { it.pendiente(hoy) && it.claseId in ids }.sortedWith(compareBy({ it.fecha }, { it.orden }))
    }

    fun nota(claseId: String, fecha: String) = notas["$claseId|$fecha"]

    fun notas(claseId: String) = notas.mapNotNull { (k, t) -> k.split("|", limit = 2).let { p -> if (p.size == 2 && p[0] == claseId) p[1] to t else null } }.sortedByDescending { it.first }

    /// profeAvance: lo dado sobre lo que lleva casilla, lo que va por detrás y las clases que quedan hasta el fin de curso.
    fun avance(c: ClaseProfe, hoy: LocalDate): AvanceProfe {
        val ses = sesiones.filter { it.claseId == c.id && it.hecha != null && !it.descartada }
        val dadas = ses.count { it.hecha == true }
        val atrasadas = ses.count { it.pendiente("$hoy") }
        val porDar = ses.size - dadas
        val fin = cursoFin ?: ses.maxOfOrNull { it.fecha } ?: "$hoy"
        val clases = generateSequence(hoy) { it.plusDays(1) }.take(400).takeWhile { "$it" <= fin }.count { esLectivo(c, it) }
        val estado = if (atrasadas > 0) "$atrasadas ${if (atrasadas == 1) "tarea" else "tareas"} por detrás." else if (clases in 1..<porDar) "ajustado: $porDar por dar y $clases clases." else "al día."
        return AvanceProfe(dadas, ses.size, atrasadas, porDar, clases, fin, estado)
    }
}

object LecturaProfesorado {
    // PROFE_COLORES: la web da este color a la clase que no tiene ninguno, por su posición.
    private val colores = listOf("#e07a3f", "#3f7be0", "#3a9e64", "#c94f7c", "#8a63d2", "#cf9f22", "#2aa5a0", "#8b6f55")

    fun vista(doc: DocumentoBitacora): VistaProfesorado {
        val p = doc.valor("profesorado")
        val clases = p["clases"].lista.orEmpty().mapIndexedNotNull { i, c ->
            ClaseProfe(c["id"].comoId ?: return@mapIndexedNotNull null, c["nombre"].texto ?: "", c["materia"].texto ?: "", c["color"].textoLleno ?: colores[i % colores.size], c["dias"].lista.orEmpty().mapNotNull { it.entero },
                c["alumnos"].lista.orEmpty().mapNotNull { a -> a["id"].comoId?.let { AlumnoProfe(it, a["nombre"].texto ?: "") } }.sortedBy { LecturaOcio.normal(it.nombre) },
                c["deberes"].lista.orEmpty().mapNotNull { d -> DeberProfe(d["id"].comoId ?: return@mapNotNull null, d["titulo"].texto ?: "", d["entrega"].texto ?: return@mapNotNull null, d["entregados"].objeto.orEmpty().filterValues { it.booleano == true }.keys) },
                c["horario"].lista.orEmpty().mapNotNull { h -> FranjaProfe(h["dia"].entero ?: return@mapNotNull null, h["inicio"].texto ?: "", h["fin"].texto ?: "", h["aula"].texto ?: "") }
                    .sortedWith(compareBy({ (it.dia + 6) % 7 }, { it.inicio })))
        }
        val sesiones = p["sesiones"].lista.orEmpty().mapNotNull { s ->
            SesionProfe(s["id"].comoId ?: return@mapNotNull null, s["claseId"].comoId ?: return@mapNotNull null, s["fecha"].texto ?: return@mapNotNull null, s["titulo"].texto ?: "", s["hecha"].booleano, s["descartada"].booleano == true, s["orden"].decimal?.toDouble() ?: 0.0)
        }
        fun textos(clave: String) = p[clave].objeto.orEmpty().mapNotNull { (k, v) -> v.textoLleno?.let { k to it } }.toMap()
        return VistaProfesorado(clases, sesiones, p["festivos"].lista.orEmpty().mapNotNull { it.texto }.toSet(), textos("nombresFestivos"), textos("notasDia"), p["curso"]["fin"].textoLleno)
    }

    /// profeNombrePartido: de «1º ESO A», «1º».
    fun curso(nombre: String) = nombre.trim().substringBefore(' ')
}

/// Solo cambian lo suyo dentro de `profesorado`; lo demás de cada sesión, clase y deber se queda.
@Serializable
sealed class OperacionProfesorado : Operacion() {
    override val claves get() = listOf("profesorado")
    protected abstract fun cambiar(p: JsonObject): JsonObject?
    fun aplicar(valores: Valores): Cambios = valores["profesorado"].objeto?.let { cambiar(it) }?.let { mapOf("profesorado" to it) } ?: emptyMap()

    /// Cambia el de esa lista con ese id; null si ya no está.
    protected fun JsonObject.uno(lista: String, id: String, f: (JsonObject) -> JsonObject?): JsonObject? {
        val l = this[lista].lista.orEmpty()
        val n = l.indexOfFirst { it["id"].comoId == id }
        val o = f(l.getOrNull(n).objeto ?: return null) ?: return null
        return con(lista to JsonArray(l.mapIndexed { i, x -> if (i == n) o else x }))
    }

    @Serializable
    @SerialName("sesionHechaProfe")
    data class Hecha(val id: String, val hecha: Boolean) : OperacionProfesorado() {
        override fun cambiar(p: JsonObject) = p.uno("sesiones", id) { it.con("hecha" to js(hecha)).sin("descartada") }
    }

    /// Vacía, se borra.
    @Serializable
    @SerialName("notaDiaProfe")
    data class Nota(val claseId: String, val fecha: String, val texto: String) : OperacionProfesorado() {
        override fun cambiar(p: JsonObject): JsonObject? {
            if (Fechas.desdeIso(fecha) == null || p["clases"].lista.orEmpty().none { it["id"].comoId == claseId }) return null
            val notas = p["notasDia"].objeto ?: JsonObject(emptyMap())
            val k = "$claseId|$fecha"
            return p.con("notasDia" to if (texto.isBlank()) notas.sin(k) else notas.con(k to js(texto.trim().take(5000))))
        }
    }

    @Serializable
    @SerialName("entregadoProfe")
    data class Entregado(val claseId: String, val deberId: String, val alumnoId: String, val si: Boolean) : OperacionProfesorado() {
        override fun cambiar(p: JsonObject) = p.uno("clases", claseId) { c ->
            c.uno("deberes", deberId) { d ->
                val e = d["entregados"].objeto ?: JsonObject(emptyMap())
                d.con("entregados" to if (si) e.con(alumnoId to js(true)) else e.sin(alumnoId))
            }
        }
    }
}
