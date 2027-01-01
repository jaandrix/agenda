package es.appbitacora.app.datos

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import java.math.BigDecimal
import java.time.temporal.ChronoUnit

// Empleo, portado de EmpleoView y FichasEmpleo: `agendaLaboral` = { enPrincipal, horario: { "0" (domingo) a "6": { ini, fin } },
// citas: [{ id «lab_», fecha, ini, fin, titulo, tipo, lugar, notas }] } y las entradas `type: work`.

data class CitaLaboral(val id: String, val fecha: String, val ini: String, val fin: String, val titulo: String, val tipo: String, val lugar: String, val notas: String)

data class FichaEmpleo(val id: String, val campos: Map<String, String>) {
    operator fun get(k: String) = campos[k] ?: ""
    val nombre: String get() = this["company"].ifEmpty { this["title"].ifEmpty { "empleo" } }
    fun activo(hoy: String) = this["endDate"].isEmpty() || this["endDate"] >= hoy
    val delInforme: Boolean get() = this["cotizedDays"].isNotEmpty()

    /// getCotizationDays: la cifra de la vida laboral manda; si no, de inicio a fin (o a hoy) con los dos extremos.
    fun dias(hoy: String): Int {
        this["cotizedDays"].toIntOrNull()?.let { return it.coerceAtLeast(0) }
        val a = Fechas.desdeIso(this["startDate"]) ?: return 0
        val b = Fechas.desdeIso(if (activo(hoy)) hoy else this["endDate"]) ?: return 0
        return (ChronoUnit.DAYS.between(a, b).toInt() + 1).coerceAtLeast(0)
    }
}

data class VistaEmpleo(val enPrincipal: Boolean, val horario: Map<Int, Pair<String, String>>, val citas: List<CitaLaboral>, val fichas: List<FichaEmpleo>)

object LecturaEmpleo {
    val tipos = listOf("reunion" to "reunión.", "turno" to "turno.", "plazo" to "plazo.", "otro" to "otro.")
    val modalidades = listOf("" to "sin decir.", "presencial" to "presencial.", "hibrido" to "híbrido.", "remoto" to "remoto.")
    val cotizaciones = listOf("general" to "régimen general.", "practicas" to "prácticas formativas.")
    // Los días como getDay(), empezando la semana en lunes.
    val dias = listOf(1 to "lunes", 2 to "martes", 3 to "miércoles", 4 to "jueves", 5 to "viernes", 6 to "sábado", 0 to "domingo")
    val textos = listOf("title", "company", "position", "modalidad", "startDate", "endDate", "startTime", "endTime", "cotizationType", "logros", "motivoSalida", "notes")

    fun minutos(h: String): Int? = if (Fechas.horaValida(h)) Fechas.minutosCiviles(h) else null

    fun vista(doc: DocumentoBitacora, hoy: String): VistaEmpleo {
        val a = doc.valor("agendaLaboral")
        val horario = a["horario"].objeto.orEmpty().entries.mapNotNull { (k, v) ->
            val d = k.toIntOrNull()?.takeIf { it in 0..6 } ?: return@mapNotNull null
            d to ((v["ini"].texto ?: return@mapNotNull null) to (v["fin"].texto ?: return@mapNotNull null))
        }.toMap()
        val citas = a["citas"].lista.orEmpty().mapNotNull { o ->
            fun s(k: String) = o[k].texto ?: ""
            CitaLaboral(o["id"].comoId ?: return@mapNotNull null, s("fecha"), s("ini"), s("fin"), s("titulo"), s("tipo"), s("lugar"), s("notas"))
        }.sortedWith(compareBy({ it.fecha }, { it.ini }))
        val fichas = doc.valor("entries").lista.orEmpty().filter { it["type"].texto == "work" }.mapNotNull { o ->
            val numeros = listOf("cotizedDays", "salary").associateWith { k -> o[k].decimal?.takeIf { it.signum() >= 0 }?.let { it.stripTrailingZeros().toPlainString() } ?: "" }
            FichaEmpleo(o["id"].comoId ?: return@mapNotNull null, textos.associateWith { o[it].texto ?: "" } + numeros)
        }
        // renderWork: primero los actuales y, en cada grupo, el que empezó más tarde.
        return VistaEmpleo(a["enPrincipal"].booleano != false, horario, citas, fichas.sortedWith(compareBy<FichaEmpleo> { !it.activo(hoy) }.thenByDescending { it["startDate"] }))
    }
}

@Serializable
sealed class OperacionEmpleo : Operacion() {
    override val claves get() = listOf("agendaLaboral")
    abstract fun aplicar(valores: Valores): Cambios

    // datosLaboral(): lo que falte se crea como la web, y lo que no se conoce se queda.
    protected fun agenda(valores: Valores): JsonObject {
        var a = valores["agendaLaboral"].objeto ?: objeto("enPrincipal" to js(true))
        if (a["horario"].objeto == null) a = a.con("horario" to JsonObject(emptyMap()))
        if (a["citas"].lista == null) a = a.con("citas" to JsonArray(emptyList()))
        return a
    }

    /// Solo lo que cambia: `fecha`, `ini`, `fin`, `titulo`, `tipo`, `lugar`, `notas`.
    @Serializable
    @SerialName("citaLaboral")
    data class Cita(val id: String, val nueva: Boolean, val campos: Map<String, String>) : OperacionEmpleo() {
        override fun aplicar(valores: Valores): Cambios {
            if (campos["tipo"]?.let { t -> LecturaEmpleo.tipos.none { it.first == t } } == true || campos["fecha"]?.let { Fechas.desdeIso(it) == null } == true) return emptyMap()
            val a = agenda(valores)
            val citas = a["citas"].lista.orEmpty()
            val limpios = campos.map { (k, v) -> k to js(v.trim().take(if (k == "notas") 2000 else 200)) }.toTypedArray()
            val n = citas.indexOfFirst { it["id"].comoId == id }
            if (nueva == (n >= 0)) return emptyMap()
            val o = if (nueva) objeto("id" to js(id), *listOf("fecha", "ini", "fin", "titulo", "tipo", "lugar", "notas").map { it to js("") }.toTypedArray()) else citas[n].objeto ?: return emptyMap()
            val c = o.con(*limpios)
            if (c["titulo"].texto.isNullOrBlank() && c["tipo"].texto != "turno") return emptyMap()
            return if (c == o) emptyMap() else mapOf("agendaLaboral" to a.con("citas" to JsonArray(if (nueva) citas + c else citas.mapIndexed { i, x -> if (i == n) c else x })))
        }
    }

    @Serializable
    @SerialName("borrarCitaLaboral")
    data class BorrarCita(val id: String) : OperacionEmpleo() {
        override fun aplicar(valores: Valores): Cambios {
            val a = valores["agendaLaboral"].objeto ?: return emptyMap()
            val citas = a["citas"].lista.orEmpty()
            val r = citas.filter { it["id"].comoId != id }
            return if (r.size == citas.size) emptyMap() else mapOf("agendaLaboral" to a.con("citas" to JsonArray(r)))
        }
    }

    /// Los días que cambian: «09:00|17:00», o vacío si ese día no se trabaja.
    @Serializable
    @SerialName("horarioLaboral")
    data class Horario(val dias: Map<String, String>) : OperacionEmpleo() {
        override fun aplicar(valores: Valores): Cambios {
            val a = agenda(valores)
            var h = a["horario"].objeto!!
            for ((d, v) in dias) {
                if (d.toIntOrNull() !in 0..6) continue
                val p = v.split("|")
                h = if (v.isEmpty()) h.sin(d) else if (p.size == 2 && p.all(Fechas::horaValida)) h.con(d to (h[d].objeto ?: JsonObject(emptyMap())).con("ini" to js(p[0]), "fin" to js(p[1]))) else h
            }
            return if (h == valores["agendaLaboral"]["horario"]) emptyMap() else mapOf("agendaLaboral" to a.con("horario" to h))
        }
    }

    @Serializable
    @SerialName("laboralEnPrincipal")
    data class EnPrincipal(val si: Boolean) : OperacionEmpleo() {
        override fun aplicar(valores: Valores) = mapOf("agendaLaboral" to agenda(valores).con("enPrincipal" to js(si)))
    }

    /// saveEntry para `type: work`, solo con lo que cambia. Los números, vacíos, se quedan a null como en la web.
    @Serializable
    @SerialName("fichaEmpleo")
    data class Ficha(val id: String, val nueva: Boolean, val campos: Map<String, String>) : OperacionEmpleo() {
        override val claves get() = listOf("entries")
        override fun aplicar(valores: Valores): Cambios {
            val lista = valores["entries"].lista.orEmpty()
            val n = lista.indexOfFirst { it["id"].comoId == id }
            if (nueva == (n >= 0)) return emptyMap()
            val antes = if (nueva) null else lista[n].objeto?.takeIf { it["type"].texto == "work" } ?: return emptyMap()
            var e = antes ?: objeto("id" to js(id), "type" to js("work"), "categoryId" to js("cat_trabajo"), "tags" to JsonArray(emptyList()),
                *LecturaEmpleo.textos.map { it to js(if (it == "cotizationType") "general" else "") }.toTypedArray(), "cotizedDays" to JsonNull, "salary" to JsonNull)
            for ((k, crudo) in campos) {
                val v = crudo.trim()
                e = when (k) {
                    "cotizedDays" -> e.con(k to (v.toIntOrNull()?.takeIf { it >= 0 }?.let { js(it) } ?: JsonNull))
                    "salary" -> e.con(k to (LecturaColecciones.importe(v)?.takeIf { it > BigDecimal.ZERO }?.let { js(it) } ?: JsonNull))
                    in LecturaEmpleo.textos -> e.con(k to js(v.take(if (k == "notes" || k == "logros") 4000 else 300)))
                    else -> e
                }
            }
            if (e["title"].texto.isNullOrBlank()) e = e.con("title" to js(e["company"].texto.orEmpty()))
            if (e["title"].texto.isNullOrBlank()) return emptyMap()
            // Lo que la web saca de esos campos, solo si alguno ha cambiado.
            if (nueva || "startDate" in campos || "endDate" in campos) {
                val fin = e["endDate"].texto.orEmpty()
                e = e.con("date" to js(e["startDate"].texto.orEmpty().ifEmpty { fin }), "status" to js(if (fin.isEmpty()) "Trabajo actual" else "Completado"))
            }
            if (nueva || "startTime" in campos || "endTime" in campos) {
                val sale = e["endTime"].texto.orEmpty()
                e = e.con("schedule" to js(e["startTime"].texto.orEmpty() + if (sale.isEmpty()) "" else " - $sale"))
            }
            return if (e == antes) emptyMap() else mapOf("entries" to JsonArray(if (nueva) lista + e else lista.mapIndexed { i, x -> if (i == n) e else x }))
        }
    }
}
