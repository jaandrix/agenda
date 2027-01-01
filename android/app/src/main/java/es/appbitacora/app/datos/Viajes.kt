package es.appbitacora.app.datos

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import java.math.BigDecimal
import java.time.LocalDate
import java.time.temporal.ChronoUnit

// ViajesView.swift y js/viajes.js: entradas `type: travel` con itinerario, reservas, lugares y listas. Los gastos son los de
// Finanzas marcados `viaje` más los apuntados a mano en el viaje (`expenses`).

data class ItemItinerario(val id: String, val dia: String, val hora: String, val titulo: String, val lugar: String, val notas: String)
data class LugarViaje(val id: String, val nombre: String, val visitado: Boolean)
data class GastoViaje(val id: String, val fecha: String, val nota: String, val importe: BigDecimal)
data class ReservaViaje(val id: String, val campos: Map<String, String>) { operator fun get(k: String) = campos[k] ?: "" }
data class ItemListaViaje(val id: String, val texto: String, val hecho: Boolean)
data class ListaViaje(val id: String, val nombre: String, val items: List<ItemListaViaje>)

data class Viaje(
    val id: String, val titulo: String, val destino: String, val inicio: String, val fin: String, val companeros: String, val notas: String,
    val itinerario: List<ItemItinerario>, val lugares: List<LugarViaje>, val transportes: List<ReservaViaje>, val alojamientos: List<ReservaViaje>,
    val listas: List<ListaViaje>, val gastos: List<GastoViaje>, val aMano: BigDecimal, val geo: GeoDestino?,
) {
    // tripStatus.
    fun estado(hoy: String) = if (inicio.isEmpty()) "sin fecha" else if (inicio > hoy) "próximo" else if (fin.isEmpty() || fin >= hoy) "en curso" else "completado"

    val nombre get() = titulo.ifEmpty { destino.ifEmpty { "viaje" } }.lowercase().removeSuffix(".") + "."
    val total: BigDecimal get() = gastos.fold(aMano) { a, g -> a + g.importe }
    val dias: Long? get() { val a = Fechas.desdeIso(inicio) ?: return null; return maxOf(1L, ChronoUnit.DAYS.between(a, Fechas.desdeIso(fin) ?: a) + 1) }

    fun fechas(hoy: LocalDate) = if (inicio.isEmpty()) "sin fecha" else if (fin.isEmpty() || fin == inicio) LecturaViajes.corta(inicio, hoy) else "${LecturaViajes.corta(inicio, hoy)} al ${LecturaViajes.corta(fin, hoy)}"

    /// «en 12 días.», «mañana.», «hoy.», «día 2 de 5.» durante el viaje y «hace 3 días.» al acabar.
    fun cuentaAtras(hoy: LocalDate): String {
        val a = Fechas.desdeIso(inicio) ?: return "sin fecha."
        val n = ChronoUnit.DAYS.between(hoy, a)
        if (n > 1) return "en $n días."
        if (n == 1L) return "mañana."
        val b = Fechas.desdeIso(fin) ?: a
        val fin = ChronoUnit.DAYS.between(hoy, b)
        return if (fin == -1L) "ayer." else if (fin < 0) "hace ${-fin} días." else if (a == b) "hoy." else "día ${1 - n} de ${ChronoUnit.DAYS.between(a, b) + 1}."
    }
}

object LecturaViajes {
    val tipos = listOf("avion" to "avión.", "tren" to "tren.", "bus" to "autobús.", "coche" to "coche.", "barco" to "barco.", "otro" to "otro.")
    private val nombres = mapOf("avion" to ("vuelo" to "vuelos"), "tren" to ("tren" to "trenes"), "bus" to ("bus" to "buses"), "coche" to ("coche" to "coches"), "barco" to ("barco" to "barcos"))
    private val semana = listOf("lun", "mar", "mié", "jue", "vie", "sáb", "dom")

    fun corta(iso: String, hoy: LocalDate): String {
        val d = Fechas.desdeIso(iso) ?: return iso
        return "${d.dayOfMonth} ${Fechas.meses[d.monthValue - 1].take(3)}" + if (d.year == hoy.year) "" else " ${d.year}"
    }

    fun diaCorto(iso: String) = Fechas.desdeIso(iso)?.let { "${semana[it.dayOfWeek.value - 1]} ${it.dayOfMonth}" } ?: iso

    /// fechaHoraViaje: «2026-12-01T09:30», «mar 1 dic, 09:30».
    fun fechaHora(v: String): String {
        if (v.isEmpty()) return ""
        val d = Fechas.desdeIso(v.take(10))
        val dia = if (d == null) v.take(10) else "${semana[d.dayOfWeek.value - 1]} ${d.dayOfMonth} ${Fechas.meses[d.monthValue - 1].take(3)}"
        return if (v.length >= 16) "$dia, ${v.substring(11, 16)}" else dia
    }

    fun clase(tipo: String) = nombres[tipo]?.first ?: "transporte"

    /// «vuelo», «2 trenes», «hotel».
    fun reservado(v: Viaje): List<String> {
        val t = v.transportes.groupingBy { if (it["tipo"] in nombres) it["tipo"] else "otro" }.eachCount()
            .map { (k, n) -> val c = nombres[k] ?: ("transporte" to "transportes"); if (n == 1) c.first else "$n ${c.second}" }
        val n = v.alojamientos.size
        return if (n == 0) t else t + if (n == 1) "hotel" else "$n hoteles"
    }

    fun activos(l: List<Viaje>, hoy: String) = l.filter { it.estado(hoy) != "completado" }.sortedBy { it.inicio.ifEmpty { "9" } }
    fun completados(l: List<Viaje>, hoy: String) = l.filter { it.estado(hoy) == "completado" }.sortedByDescending { it.inicio }

    /// Por día y hora; lo que no tiene día, al final.
    fun porDia(l: List<ItemItinerario>): List<Pair<String, List<ItemItinerario>>> =
        l.groupBy { it.dia }.toList().sortedBy { it.first.ifEmpty { "9" } }.map { (d, x) -> d to x.sortedBy { it.hora } }

    fun viajes(doc: DocumentoBitacora): List<Viaje> {
        val txs = doc.valor("financePro")["transactions"].lista.orEmpty().filter { it["type"].texto == "expense" && it["viaje"].booleano == true }
        return doc.valor("entries").lista.orEmpty().filter { it["type"].texto == "travel" }.mapNotNull { o ->
            val id = o["id"].comoId ?: return@mapNotNull null
            fun s(k: String) = o[k].texto ?: ""
            val inicio = s("startDate")
            val fin = s("endDate")
            Viaje(id, s("title"), s("destination"), inicio, fin, s("companions"), s("notes"),
                hijos(o["itinerario"]) { i, x -> ItemItinerario(i, x["dia"].texto ?: "", x["hora"].texto ?: "", x["titulo"].texto ?: "", x["lugar"].texto ?: "", x["notas"].texto ?: "") },
                hijos(o["places"]) { i, x -> LugarViaje(i, x["nombre"].texto ?: "", x["visitado"].booleano == true) },
                reservas(o["transportes"], "salida"), reservas(o["alojamientos"], "entrada"),
                hijos(o["listas"]) { i, x -> ListaViaje(i, x["nombre"].texto ?: "", hijos(x["items"]) { j, y -> ItemListaViaje(j, y["texto"].texto ?: "", y["hecho"].booleano == true) }) },
                // financeProGastosDelViaje: los de este viaje o, sin decir de cuál, los de sus fechas.
                txs.mapNotNull { t ->
                    val f = t["date"].texto ?: ""
                    val de = t["viajeId"].comoId
                    if (if (de != null) de != id else inicio.isEmpty() || f < inicio || f > fin.ifEmpty { inicio }) null
                    else GastoViaje(t["id"].comoId ?: return@mapNotNull null, f, t["note"].texto ?: "", t["amount"].decimal ?: return@mapNotNull null)
                }.sortedBy { it.fecha },
                o["expenses"].lista.orEmpty().fold(BigDecimal.ZERO) { a, x -> a + (x["amount"].decimal ?: BigDecimal.ZERO) }, GeoDestino.desde(o["destinoGeo"]))
        }.distinctBy { it.id }
    }

    private fun <T> hijos(l: JsonElement?, f: (String, JsonElement) -> T): List<T> = l.lista.orEmpty().distinctBy { it["id"].comoId }.mapNotNull { x -> x["id"].comoId?.let { f(it, x) } }

    private fun reservas(l: JsonElement?, orden: String) = hijos(l) { i, x -> ReservaViaje(i, x.objeto.orEmpty().filterKeys { it != "id" }.mapNotNull { (k, v) -> v.texto?.let { k to it } }.toMap()) }.sortedBy { it[orden] }
}

@Serializable
sealed class OperacionViaje : Operacion() {
    override val claves get() = listOf("entries")
    abstract fun aplicar(valores: Valores): Cambios

    @Serializable
    @SerialName("guardarViaje")
    data class Guardar(val id: String, val nuevo: Boolean, val titulo: String? = null, val destino: String? = null, val inicio: String? = null, val fin: String? = null, val companeros: String? = null, val notas: String? = null) : OperacionViaje() {
        override fun aplicar(valores: Valores): Cambios {
            val lista = valores["entries"].lista.orEmpty()
            val antes = lista.firstOrNull { it["id"].comoId == id }
            if (antes == null && (!nuevo || titulo.isNullOrBlank()) || antes != null && antes["type"].texto != "travel") return emptyMap()
            val vacia = JsonArray(emptyList())
            var o = antes.objeto ?: objeto("id" to js(id), "type" to js("travel"), "categoryId" to js("cat_viaje"), "tags" to vacia, "expenses" to vacia,
                "destination" to js(""), "startDate" to js(""), "endDate" to js(""), "companions" to js(""), "notes" to js(""))
            if (!titulo.isNullOrBlank()) o = o.con("title" to js(titulo.trim().take(200)))
            for ((k, v) in listOf("destination" to destino, "startDate" to inicio, "endDate" to fin, "companions" to companeros, "notes" to notas)) if (v != null) o = o.con(k to js(v.trim()))
            // El destino ya localizado por la web era el de antes.
            if (destino != null && antes != null && antes["destination"].texto.orEmpty() != destino.trim()) o = o.sin("destinoGeo")
            o = o.con("date" to js(o["startDate"].textoLleno ?: o["endDate"].texto ?: ""))
            return mapOf("entries" to JsonArray(if (antes == null) lista + o else lista.map { if (it["id"].comoId == id) o else it }))
        }
    }

    /// Crea o cambia algo del viaje con id propio: solo los campos que llegan.
    @Serializable
    @SerialName("ponerEnViaje")
    data class Poner(val id: String, val lista: String, val itemId: String, val nuevo: Boolean, val campos: Map<String, String>) : OperacionViaje() {
        override fun aplicar(valores: Valores): Cambios {
            val validos = CAMPOS[lista] ?: return emptyMap()
            return cambiar(valores, id) { v ->
                val l = v[lista].lista.orEmpty()
                val antes = l.firstOrNull { it["id"].comoId == itemId }.objeto
                if (antes == null && !nuevo) return@cambiar v
                var o = antes ?: objeto("id" to js(itemId), *BASE[lista].orEmpty())
                // Con otro lugar, las coordenadas de antes no valen: la web las vuelve a buscar.
                if (lista == "itinerario" && campos["lugar"].let { it != null && it.trim() != o["lugar"].texto.orEmpty() }) o = o.sin("lat").sin("lon")
                for ((k, x) in campos) if (k in validos) o = o.con(k to js(x.trim().take(if (k == "notas") 2000 else 300)))
                v.con(lista to JsonArray(if (antes == null) l + o else l.map { if (it["id"].comoId == itemId) o else it }))
            }
        }
    }

    @Serializable
    @SerialName("quitarDeViaje")
    data class Quitar(val id: String, val lista: String, val itemId: String) : OperacionViaje() {
        override fun aplicar(valores: Valores): Cambios = if (lista !in CAMPOS) emptyMap() else cambiar(valores, id) { v ->
            if (v[lista].lista.orEmpty().none { it["id"].comoId == itemId }) v else v.con(lista to JsonArray(v[lista].lista.orEmpty().filter { it["id"].comoId != itemId }))
        }
    }

    @Serializable
    @SerialName("lugarVisitado")
    data class Visitado(val id: String, val lugarId: String, val visitado: Boolean) : OperacionViaje() {
        override fun aplicar(valores: Valores) = cambiar(valores, id) { v -> en(v, "places", lugarId) { it.con("visitado" to js(visitado)) } }
    }

    /// Una cosa de una lista: con texto se añade; si no, se marca. `quitar`, fuera.
    @Serializable
    @SerialName("itemListaViaje")
    data class ItemLista(val id: String, val listaId: String, val itemId: String, val texto: String? = null, val hecho: Boolean = false, val quitar: Boolean = false) : OperacionViaje() {
        override fun aplicar(valores: Valores) = cambiar(valores, id) { v ->
            en(v, "listas", listaId) { l ->
                val items = l["items"].lista.orEmpty()
                val esta = items.any { it["id"].comoId == itemId }
                if (quitar) l.con("items" to JsonArray(items.filter { it["id"].comoId != itemId }))
                else if (texto != null) if (esta || texto.isBlank()) l else l.con("items" to JsonArray(items + objeto("id" to js(itemId), "texto" to js(texto.trim().take(300)), "hecho" to js(false))))
                else en(l, "items", itemId) { it.con("hecho" to js(hecho)) }
            }
        }
    }

    companion object {
        private val CAMPOS = mapOf(
            "itinerario" to setOf("dia", "hora", "titulo", "lugar", "notas"),
            "transportes" to setOf("tipo", "compania", "numero", "origen", "destino", "salida", "llegada", "reserva", "asiento", "notas"),
            "alojamientos" to setOf("nombre", "direccion", "entrada", "salida", "reserva", "notas"),
            "places" to setOf("nombre"), "listas" to setOf("nombre"))
        private val BASE = mapOf("places" to arrayOf<Pair<String, JsonElement>>("visitado" to js(false)), "listas" to arrayOf<Pair<String, JsonElement>>("items" to JsonArray(emptyList())))

        private fun cambiar(valores: Valores, id: String, f: (JsonObject) -> JsonObject): Cambios {
            val lista = valores["entries"].lista.orEmpty()
            if (lista.none { it["id"].comoId == id && it["type"].texto == "travel" }) return emptyMap()
            return mapOf("entries" to JsonArray(lista.map { if (it["id"].comoId == id && it["type"].texto == "travel") f(it.objeto!!) else it }))
        }

        private fun en(o: JsonObject, clave: String, id: String, f: (JsonObject) -> JsonObject): JsonObject {
            val l = o[clave].lista ?: return o
            return o.con(clave to JsonArray(l.map { x -> x.objeto?.takeIf { it["id"].comoId == id }?.let(f) ?: x }))
        }
    }
}
