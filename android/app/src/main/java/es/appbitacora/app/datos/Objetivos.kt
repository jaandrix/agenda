package es.appbitacora.app.datos

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import java.math.BigDecimal
import java.math.RoundingMode
import java.text.DecimalFormat
import java.text.DecimalFormatSymbols
import java.time.LocalDate
import java.util.Locale

// LecturaObjetivos y MetodoOp (Features/Objetivos): entradas `type: goal`. Lo automático lo mide js/objetivos.js en el motor
// de Finanzas (objetivos-puente.js); aquí se junta con lo leído. El mandala y el kaizen siguen en la web.

data class HitoObjetivo(val texto: String, val hecho: Boolean)
data class AutoObjetivo(val fuente: String, val ref: String, val desde: String)

@Serializable
data class ContadoObjetivo(val titulo: String = "", val dia: String = "")

@Serializable
data class MedidaObjetivo(val id: String, val automatico: Boolean = false, val dinero: Boolean = false, val vencido: Boolean = false, val perdido: Boolean = false, val llega: Boolean = false,
                          val grupo: String = "", val avance: String = "", val tiempo: String = "", val cuenta: String = "", val pct: Int? = null, val sinFecha: Int = 0, val contado: List<ContadoObjetivo> = emptyList())

@Serializable
data class OpcionObjetivo(val id: String, val nombre: String = "")

@Serializable
data class FuenteObjetivo(val id: String, val nombre: String, val grupo: String, val unidad: String = "", val periodo: Boolean = false, val refs: List<OpcionObjetivo>? = null)

@Serializable
data class DatosObjetivos(val objetivos: List<MedidaObjetivo> = emptyList(), val fuentes: List<FuenteObjetivo> = emptyList(), val desdes: List<OpcionObjetivo> = emptyList(), val desdeInicial: String = "")

data class Objetivo(
    val id: String, val titulo: String, val plazo: String, val estado: String, val unidad: String, val notas: String, val proposito: String, val numerico: Boolean,
    val actual: BigDecimal, val meta: BigDecimal, val hitos: List<HitoObjetivo>, val auto: AutoObjetivo?, val fijado: Boolean, val limite: String, val completadoEn: String, val medida: MedidaObjetivo? = null,
) {
    val cumplido get() = estado == "Completado"

    /// Lo medido si se cuenta solo; si no, la cifra o los hitos hechos. De 0 a 100.
    val avance: Int?
        get() = when {
            cumplido -> 100
            medida != null && auto != null -> medida.pct?.coerceIn(0, 100)
            numerico -> if (meta.signum() > 0) (actual * BigDecimal(100)).divide(meta, 0, RoundingMode.DOWN).toInt().coerceIn(0, 100) else null
            hitos.isEmpty() -> null
            else -> hitos.count { it.hecho } * 100 / hitos.size
        }

    fun frase(oculto: Boolean): String = when {
        oculto && (medida?.dinero == true || auto?.fuente in LecturaObjetivos.deDinero || "€" in unidad || "euro" in unidad.lowercase()) -> "cifras ocultas."
        auto != null && medida != null && medida.avance.isNotEmpty() -> medida.avance
        numerico -> "${LecturaObjetivos.cifra(actual)} de ${LecturaObjetivos.cifra(meta)}${if (unidad.isEmpty()) "" else " $unidad"}."
        hitos.isNotEmpty() -> "${hitos.count { it.hecho }} de ${hitos.size} hitos."
        else -> if (cumplido) "conseguido." else "márcalo cuando lo consigas."
    }

    fun tiempo(hoy: LocalDate): String {
        fun corta(d: LocalDate) = "${d.dayOfMonth} ${Fechas.meses[d.monthValue - 1].take(3)}" + if (d.year == hoy.year) "" else " ${d.year}"
        medida?.tiempo?.takeIf { it.isNotEmpty() }?.let { return "$it." }
        if (cumplido) return Fechas.desdeIso(completadoEn)?.let { "conseguido el ${corta(it)}." } ?: ""
        val fin = Fechas.desdeIso(limite) ?: return ""
        return if (fin < hoy) "el plazo ya acabó." else if (fin == hoy) "acaba hoy." else "hasta el ${corta(fin)}."
    }
}

object LecturaObjetivos {
    val plazos = listOf("short" to "corto plazo.", "medium" to "medio plazo.", "long" to "largo plazo.")
    internal val deDinero = setOf("patrimonio", "inversiones", "emergencia", "cuenta", "ahorro")
    private val formato = DecimalFormatSymbols(Locale.ROOT).apply { groupingSeparator = '.'; decimalSeparator = ',' }

    fun cifra(n: BigDecimal): String = DecimalFormat(if (n.abs() >= BigDecimal(10_000)) "#,##0.##" else "0.##", formato).apply { roundingMode = RoundingMode.HALF_UP }.format(n)

    fun objetivos(doc: DocumentoBitacora, medidas: List<MedidaObjetivo> = emptyList()): List<Objetivo> {
        val por = medidas.associateBy { it.id }
        return doc.valor("entries").lista.orEmpty().filter { it["type"].texto == "goal" }.mapNotNull { o ->
            val id = o["id"].comoId ?: return@mapNotNull null
            Objetivo(id, o["title"].texto ?: "", o["term"].texto ?: "short", o["status"].texto ?: "Pendiente", o["unit"].texto ?: "", o["notes"].texto ?: "", o["proposito"].texto.orEmpty().trim(),
                o["goalType"].texto == "numeric", o["currentValue"].decimal ?: BigDecimal.ZERO, o["targetValue"].decimal ?: BigDecimal.ZERO,
                o["milestones"].lista.orEmpty().mapNotNull { h -> h["text"].textoLleno?.let { HitoObjetivo(it, h["done"].booleano == true) } },
                o["auto"].objeto?.let { AutoObjetivo(it["fuente"].texto ?: "", it["ref"].comoId ?: "", it["desde"].texto ?: "") }, o["fijado"].booleano == true, o["limite"].texto ?: "", o["completadoEn"].texto ?: "", por[id])
        }.distinctBy { it.id }
    }

    /// El puesto en «lo primero.»; si no, el primero en progreso y, si no hay, el de plazo más corto.
    fun principal(l: List<Objetivo>): Objetivo? {
        val vivos = l.filter { !it.cumplido }
        return vivos.firstOrNull { it.fijado } ?: vivos.firstOrNull { it.estado == "En progreso" } ?: vivos.minByOrNull { g -> plazos.indexOfFirst { it.first == g.plazo }.let { if (it < 0) 9 else it } }
    }

    fun cumplidos(l: List<Objetivo>) = l.filter { it.cumplido }.sortedByDescending { it.completadoEn }
}

@Serializable
sealed class OperacionObjetivo : Operacion() {
    override val claves get() = listOf("entries")
    abstract fun aplicar(valores: Valores): Cambios

    /// Los campos que cambian según objetivos-puente.js ({ poner, quitar }). Uno borrado en otro sitio no resucita: solo lo
    /// añade la operación que lo crea.
    @Serializable
    @SerialName("camposObjetivo")
    data class Campos(val id: String, val nuevo: Boolean, val poner: JsonObject, val quitar: List<String>) : OperacionObjetivo() {
        override fun aplicar(valores: Valores): Cambios {
            val lista = valores["entries"].lista.orEmpty()
            val antes = lista.firstOrNull { it["id"].comoId == id }
            if (antes == null && !nuevo || antes != null && antes["type"].texto != "goal") return emptyMap()
            var g = antes.objeto ?: objeto("id" to js(id), "type" to js("goal"))
            for ((k, v) in poner) if (k in EDITABLES || antes == null && k in AL_CREAR) g = g.con(k to v)
            for (k in quitar) if (k in EDITABLES) g = g.sin(k)
            return mapOf("entries" to JsonArray(if (antes == null) lista + g else lista.map { if (it["id"].comoId == id) g else it }))
        }
    }

    /// Los hitos no tienen id: se reconocen por el texto, como en la web.
    @Serializable
    @SerialName("hitoObjetivo")
    data class Hito(val id: String, val texto: String, val hecho: Boolean, val hoy: String, val nuevo: Boolean = false) : OperacionObjetivo() {
        override fun aplicar(valores: Valores) = cambiar(valores, id) { g ->
            val t = texto.trim().take(300)
            if (t.isEmpty()) return@cambiar g
            val l = g["milestones"].lista.orEmpty()
            val n = l.indexOfFirst { igual(it, t) }
            if (nuevo) return@cambiar if (n >= 0) g else g.con("milestones" to JsonArray(l + objeto("text" to js(t), "done" to js(false))))
            if (n < 0) return@cambiar g
            val nuevos = l.mapIndexed { k, h -> if (k == n) h.objeto!!.con("done" to js(hecho)) else h }
            val r = g.con("milestones" to JsonArray(nuevos))
            // toggleGoalMilestone: sin cifra, con todos los hitos hechos está conseguido y al soltar uno se abre.
            if (g["goalType"].texto == "numeric") r
            else if (nuevos.all { it["done"].booleano == true }) conseguido(r, hoy)
            else if (r["status"].texto == "Completado") abierto(r, "En progreso") else r
        }
    }

    @Serializable
    @SerialName("quitarHitoObjetivo")
    data class QuitarHito(val id: String, val texto: String) : OperacionObjetivo() {
        override fun aplicar(valores: Valores) = cambiar(valores, id) { g ->
            val l = g["milestones"].lista.orEmpty()
            val n = l.indexOfFirst { igual(it, texto) }
            if (n < 0) g else g.con("milestones" to JsonArray(l.filterIndexed { k, _ -> k != n }))
        }
    }

    /// objetivoApuntar: lo automático no se apunta a mano; al llegar a la meta se da por conseguido.
    @Serializable
    @SerialName("progresoObjetivo")
    data class Progreso(val id: String, val actual: String, val hoy: String) : OperacionObjetivo() {
        override fun aplicar(valores: Valores) = cambiar(valores, id) { g ->
            val d = actual.trim().replace(',', '.').toBigDecimalOrNull()
            if (d == null || g["auto"].objeto != null) return@cambiar g
            val r = g.con("goalType" to js("numeric"), "currentValue" to js(d))
            val meta = g["targetValue"].decimal ?: BigDecimal.ZERO
            if (meta.signum() > 0 && d >= meta) conseguido(r, hoy) else abierto(r, if (d.signum() > 0) "En progreso" else "Pendiente")
        }
    }

    companion object {
        private val EDITABLES = setOf("title", "term", "notes", "goalType", "targetValue", "currentValue", "unit", "auto", "limite", "status", "completadoEn", "fijado")
        private val AL_CREAR = setOf("categoryId", "tags", "milestones", "date")

        /// { poner, quitar } del motor. Null si no cambia nada.
        fun campos(id: String, cambio: JsonElement, nuevo: Boolean = false): Campos? {
            val poner = cambio["poner"].objeto ?: JsonObject(emptyMap())
            val quitar = cambio["quitar"].lista.orEmpty().mapNotNull { it.texto }
            return if (!nuevo && poner.isEmpty() && quitar.isEmpty()) null else Campos(id, nuevo, poner, quitar)
        }

        private fun igual(h: JsonElement, t: String) = LecturaNotas.normalizar(h["text"].texto.orEmpty()).trim() == LecturaNotas.normalizar(t).trim()

        private fun cambiar(valores: Valores, id: String, f: (JsonObject) -> JsonObject): Cambios {
            val lista = valores["entries"].lista.orEmpty()
            if (lista.none { it["id"].comoId == id && it["type"].texto == "goal" }) return emptyMap()
            return mapOf("entries" to JsonArray(lista.map { if (it["id"].comoId == id && it["type"].texto == "goal") f(it.objeto!!) else it }))
        }

        private fun conseguido(g: JsonObject, hoy: String): JsonObject {
            if (g["status"].texto == "Completado") return g
            val r = g.con("status" to js("Completado"), "completadoEn" to js(hoy))
            return r["auto"].objeto?.let { r.con("auto" to it.sin("reabierto")) } ?: r
        }

        private fun abierto(g: JsonObject, estado: String): JsonObject {
            val r = g.con("status" to js(estado)).sin("completadoEn")
            val auto = g["auto"].objeto
            return if (g["status"].texto == "Completado" && auto != null) r.con("auto" to auto.con("reabierto" to (g["targetValue"] ?: js(0)))) else r
        }
    }
}
