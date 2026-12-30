package es.appbitacora.app.datos

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import java.math.BigDecimal
import java.math.RoundingMode

// LecturaDespensa y OperacionesDespensa (Features/Despensa), con el formato de js/compra.js: `listaCompra` = { listas,
// actual, frecuentes, historial, aprendido, recetas, plan }. La despensa nunca apunta gastos: llegan con el extracto.

data class ItemDespensa(val id: String, val texto: String, val cantidad: String, val seccion: String, val precio: BigDecimal?, val hecho: Boolean, val recetas: List<String>, val crudo: JsonObject)
data class ListaDespensa(val id: String, val nombre: String, val items: List<ItemDespensa>) {
    val porComprar get() = items.filter { !it.hecho }
    val cesta get() = items.filter { it.hecho }
    val estimado: BigDecimal get() = porComprar.fold(BigDecimal.ZERO) { s, i -> s + (i.precio ?: BigDecimal.ZERO) }
}
data class CompraPasada(val id: String, val fecha: String, val tienda: String, val total: BigDecimal, val conTicket: Boolean, val productos: Int, val faltaron: Int)
data class Ingrediente(val texto: String, val cantidad: String) { val linea get() = listOf(cantidad, texto).filter { it.isNotEmpty() }.joinToString(" "); internal fun json() = objeto("texto" to js(texto), "cantidad" to js(cantidad)) }
data class Receta(val id: String, val nombre: String, val raciones: Int?, val ingredientes: List<Ingrediente>, val pasos: String, val notas: String)
data class Plato(val id: String, val dia: String, val momento: String, val nombre: String, val recetaId: String?, val ingredientes: List<Ingrediente>, val descongelar: String)
data class CosteReceta(val total: BigDecimal, val conPrecio: Int, val distintos: Int)

data class VistaDespensa(val listas: List<ListaDespensa>, val lista: ListaDespensa?, val historial: List<CompraPasada>, val recetas: List<Receta>,
                         val plan: Map<String, List<Plato>>, val frecuentes: List<String>)

object LecturaDespensa {
    val momentos = listOf("desayuno", "comida", "merienda", "cena")

    internal fun aprendido(lc: JsonElement?): Map<String, String> = lc["aprendido"].objeto.orEmpty().mapNotNull { (k, v) -> v.texto?.let { k to it } }.toMap()

    fun ingredientes(v: JsonElement?): List<Ingrediente> = v.lista.orEmpty().mapNotNull { i -> i["texto"].textoLleno?.let { Ingrediente(it, i["cantidad"].texto ?: "") } }

    /// compraLeerIngredientes: una línea por ingrediente, con su cantidad delante si la lleva.
    fun leerIngredientes(t: String): List<Ingrediente> = t.lines().filter { it.isNotBlank() }.map { l -> Compra.interpretar(l).let { Ingrediente(it.texto, it.cantidad) } }.filter { it.texto.isNotEmpty() }

    /// Las líneas que siguen igual conservan su ingrediente entero.
    internal fun mezclarIngredientes(antes: JsonElement?, t: String): JsonArray {
        val quedan = antes.lista.orEmpty().toMutableList()
        return JsonArray(t.lines().map { it.trim() }.filter { it.isNotEmpty() }.flatMap { linea ->
            val n = quedan.indexOfFirst { ingredientes(JsonArray(listOf(it))).firstOrNull()?.linea == linea }
            if (n >= 0) listOf(quedan.removeAt(n)) else leerIngredientes(linea).map { it.json() }
        })
    }

    /// La web guarda los pasos como un texto; el iPhone, como una lista de líneas.
    internal fun pasos(v: JsonElement?): String = v.texto ?: v.lista.orEmpty().mapNotNull { it.texto }.joinToString("\n")

    fun vista(doc: DocumentoBitacora): VistaDespensa {
        val d = doc.valor("listaCompra")
        val aprendido = aprendido(d)
        val listas = d["listas"].lista.orEmpty().mapNotNull { l ->
            val id = l["id"].comoId ?: return@mapNotNull null
            ListaDespensa(id, l["nombre"].textoLleno ?: "Casa", l["items"].lista.orEmpty().mapNotNull { x ->
                val iid = x["id"].comoId ?: return@mapNotNull null
                val texto = x["texto"].texto ?: ""
                ItemDespensa(iid, texto, x["cantidad"].comoId ?: "", SeccionesCompra.de(texto, x["seccion"].texto, aprendido), x["precio"].decimal?.takeIf { it.signum() > 0 },
                    x["hecho"].booleano == true, x["recetas"].lista.orEmpty().mapNotNull { it.texto }, x.objeto!!)
            }.distinctBy { it.id })
        }.distinctBy { it.id }
        val historial = d["historial"].lista.orEmpty().mapNotNull { x ->
            CompraPasada(x["id"].comoId ?: return@mapNotNull null, x["fecha"].texto ?: "", x["tienda"].texto ?: "", x["total"].decimal ?: BigDecimal.ZERO,
                x["fuente"].texto == "ticket", x["items"].lista.orEmpty().size, x["sinComprar"].lista.orEmpty().size)
        }.distinctBy { it.id }.sortedWith(compareByDescending<CompraPasada> { it.fecha }.thenByDescending { it.id })
        val recetas = d["recetas"].lista.orEmpty().mapNotNull { r ->
            Receta(r["id"].comoId ?: return@mapNotNull null, r["nombre"].textoLleno ?: "receta", r["raciones"].entero?.takeIf { it > 0 }, ingredientes(r["ingredientes"]), pasos(r["pasos"]), r["notas"].texto ?: "")
        }.distinctBy { it.id }.sortedBy { SeccionesCompra.clave(it.nombre) }
        val porId = recetas.associateBy { it.id }
        val plan = d["plan"].objeto.orEmpty().mapValues { (dia, l) ->
            l.lista.orEmpty().mapNotNull { p ->
                val rid = p["recetaId"].comoId
                // Con receta usa sus ingredientes al día (compraIngredientesPlato).
                Plato(p["id"].comoId ?: return@mapNotNull null, dia, p["momento"].texto ?: "", p["nombre"].texto ?: "", rid, porId[rid]?.ingredientes ?: ingredientes(p["ingredientes"]), p["descongelar"].texto ?: "")
            }.distinctBy { it.id }.sortedBy { p -> momentos.indexOf(p.momento).let { if (it < 0) 9 else it } }
        }
        val frecuentes = d["frecuentes"].objeto.orEmpty().mapNotNull { (k, v) -> (v.decimal?.takeIf { it.signum() > 0 })?.let { k to it } }
            .sortedWith(compareByDescending<Pair<String, BigDecimal>> { it.second }.thenBy { it.first }).map { it.first }.take(12)
        return VistaDespensa(listas, listas.firstOrNull { it.id == d["actual"].comoId } ?: listas.firstOrNull(), historial, recetas, plan, frecuentes)
    }

    fun secciones(l: ListaDespensa): List<Triple<String, String, List<ItemDespensa>>> {
        val g = l.porComprar.groupBy { it.seccion }
        return SeccionesCompra.todas.mapNotNull { (k, n) -> g[k]?.let { Triple(k, n, it) } }
    }

    fun yaEstan(l: ListaDespensa?): Set<String> = l?.porComprar.orEmpty().map { SeccionesCompra.clave(it.texto) }.toSet()

    fun coste(r: Receta, listas: List<ListaDespensa>): CosteReceta? {
        val precios = listas.flatMap { it.items }.mapNotNull { i -> i.precio?.let { SeccionesCompra.clave(i.texto) to it } }.toMap()
        val claves = r.ingredientes.map { SeccionesCompra.clave(it.texto) }.distinct()
        val con = claves.mapNotNull { precios[it] }
        return if (con.isEmpty()) null else CosteReceta(con.fold(BigDecimal.ZERO, BigDecimal::add), con.size, claves.size)
    }

    /// Lo que piden los platos de esos días y no está ya por comprar: ingrediente y para qué.
    fun faltaDelPlan(v: VistaDespensa, dias: List<String>): List<Pair<Ingrediente, String>> {
        val ya = yaEstan(v.lista)
        return dias.flatMap { v.plan[it].orEmpty() }.flatMap { p -> p.ingredientes.map { it to if (it.cantidad.isEmpty()) p.nombre else "${p.nombre} (${it.cantidad})" } }
            .filter { SeccionesCompra.clave(it.first.texto).let { k -> k.isNotEmpty() && k !in ya } }
    }
}

@Serializable
sealed class OperacionDespensa : Operacion() {
    override val claves get() = listOf("listaCompra")

    fun aplicar(valores: Valores): Cambios {
        val antes = valores["listaCompra"].objeto ?: JsonObject(emptyMap())
        val despues = cambiar(antes) ?: return emptyMap()
        return if (despues == antes) emptyMap() else mapOf("listaCompra" to despues)
    }

    protected abstract fun cambiar(lc: JsonObject): JsonObject?

    @Serializable
    @SerialName("marcarCompra")
    data class Marcar(val listaId: String, val id: String, val hecho: Boolean) : OperacionDespensa() {
        // Un producto borrado en otro sitio no vuelve.
        override fun cambiar(lc: JsonObject) = conItem(lc, listaId, id) { if (it["hecho"].booleano == hecho) it else it.con("hecho" to js(hecho)) }
    }

    /// guardarCompraItem: no toca `hecho` ni `recetas`; la sección elegida se aprende. Si el producto no existe, se crea.
    @Serializable
    @SerialName("editarCompra")
    data class Editar(val listaId: String, val id: String, val texto: String, val cantidad: String, val seccion: String, val precio: String) : OperacionDespensa() {
        override fun cambiar(lc: JsonObject): JsonObject? {
            val t = texto.trim().take(160)
            if (t.isEmpty()) return null
            val campos = arrayOf("texto" to js(t), "cantidad" to js(cantidad.trim().take(80)), "precio" to (importe(precio)?.let { js(it) } ?: JsonNull))
            var r = conItem(lc, listaId, id) { it.con(*campos) }
                ?: conLista(lc, listaId) { l -> l + objeto("id" to js(id), *campos, "hecho" to js(false)) } ?: return null
            val clave = SeccionesCompra.clave(t)
            val sabido = r["aprendido"].objeto ?: JsonObject(emptyMap())
            if (SeccionesCompra.todas.any { it.first == seccion }) {
                if (seccion != SeccionesCompra.deducir(t)) r = r.con("aprendido" to sabido.con(clave to js(seccion)))
                else if (sabido[clave] != null) r = r.con("aprendido" to sabido.sin(clave))
            }
            return r
        }
    }

    @Serializable
    @SerialName("quitarCompra")
    data class Quitar(val listaId: String, val id: String) : OperacionDespensa() {
        override fun cambiar(lc: JsonObject) = conLista(lc, listaId, crear = false) { l -> l.filter { it["id"].comoId != id } }
    }

    /// Deshacer: vuelve tal como estaba, en su sitio.
    @Serializable
    @SerialName("reponerCompra")
    data class Reponer(val listaId: String, val item: JsonObject, val sitio: Int) : OperacionDespensa() {
        override fun cambiar(lc: JsonObject) = conLista(lc, listaId, crear = false) { l ->
            if (l.any { it["id"].comoId == item["id"].comoId }) l else l.toMutableList().apply { add(sitio.coerceIn(0, size), item) }
        }
    }

    @Serializable
    @SerialName("listaCompra")
    data class Lista(val id: String, val nombre: String) : OperacionDespensa() {
        override fun cambiar(lc: JsonObject): JsonObject? {
            val n = nombre.trim().take(80)
            if (n.isEmpty()) return null
            val l = lc["listas"].lista.orEmpty()
            return if (l.any { it["id"].comoId == id }) lc.con("listas" to JsonArray(l.map { if (it["id"].comoId == id) it.objeto!!.con("nombre" to js(n)) else it }))
            else lc.con("listas" to JsonArray(l + objeto("id" to js(id), "nombre" to js(n), "items" to JsonArray(emptyList()))), "actual" to js(id))
        }
    }

    @Serializable
    @SerialName("borrarListaCompra")
    data class BorrarLista(val id: String) : OperacionDespensa() {
        override fun cambiar(lc: JsonObject): JsonObject? {
            val l = lc["listas"].lista.orEmpty()
            val queda = l.filter { it["id"].comoId != id }
            if (queda.isEmpty() || queda.size == l.size) return null
            val r = lc.con("listas" to JsonArray(queda))
            return if (lc["actual"].comoId == id) r.con("actual" to (queda[0]["id"] ?: JsonNull)) else r
        }
    }

    @Serializable
    @SerialName("elegirListaCompra")
    data class ElegirLista(val id: String) : OperacionDespensa() {
        override fun cambiar(lc: JsonObject) = if (lc["listas"].lista.orEmpty().any { it["id"].comoId == id } && lc["actual"].comoId != id) lc.con("actual" to js(id)) else null
    }

    @Serializable
    @SerialName("terminarCompra")
    data class Terminar(val listaId: String, val compraId: String, val fecha: String, val tienda: String, val total: String) : OperacionDespensa() {
        override fun cambiar(lc: JsonObject): JsonObject? {
            val historial = lc["historial"].lista.orEmpty()
            if (historial.any { it["id"].comoId == compraId }) return null
            val todos = lc["listas"].lista.orEmpty().firstOrNull { it["id"].comoId == listaId }["items"].lista.orEmpty()
            val (carro, resto) = todos.partition { it["hecho"].booleano == true }
            if (carro.isEmpty()) return null
            val sabido = LecturaDespensa.aprendido(lc)
            val suma = importe(total) ?: carro.fold(BigDecimal.ZERO) { s, x -> s + (x["precio"].decimal ?: BigDecimal.ZERO) }
            val lineas = carro.map { x ->
                val t = x["texto"].texto ?: ""
                objeto("texto" to js(t), "clave" to js(SeccionesCompra.clave(t)), "deLista" to js(t), "cantidad" to js(x["cantidad"].comoId ?: ""), "precio" to (x["precio"] ?: JsonNull),
                    "importe" to (x["precio"] ?: JsonNull), "planeado" to js(true), "seccion" to js(SeccionesCompra.de(t, x["seccion"].texto, sabido)))
            }
            val compra = objeto("id" to js(compraId), "fecha" to js(fecha), "tienda" to js(tienda.trim().take(100)), "listaId" to js(listaId), "fuente" to js("manual"),
                "total" to js(suma), "items" to JsonArray(lineas), "sinComprar" to JsonArray(resto.map { js(it["texto"].texto ?: "") }))
            var veces = lc["frecuentes"].objeto ?: JsonObject(emptyMap())
            for (x in carro) x["texto"].textoLleno?.lowercase()?.let { k -> veces = veces.con(k to js((veces[k].entero ?: 0) + 1)) }
            return conLista(lc, listaId, crear = false) { resto }?.con("historial" to JsonArray(historial + compra), "frecuentes" to veces)
        }
    }

    @Serializable
    @SerialName("recetaCompra")
    data class GuardarReceta(val id: String, val nombre: String, val raciones: Int?, val ingredientes: String, val pasos: String, val notas: String, val creada: String) : OperacionDespensa() {
        override fun cambiar(lc: JsonObject): JsonObject? {
            val n = nombre.trim().take(120).replaceFirstChar { it.uppercase() }
            if (n.isEmpty()) return null
            val l = lc["recetas"].lista.orEmpty()
            val antes = l.firstOrNull { it["id"].comoId == id }.objeto
            var o = (antes ?: objeto("id" to js(id), "creada" to js(creada))).con("nombre" to js(n), "raciones" to (raciones?.takeIf { it > 0 }?.let { js(it) } ?: JsonNull), "notas" to js(notas.trim().take(2000)))
            // Lo que no se ha tocado se queda como estaba, también lo que esta app no entienda de cada ingrediente.
            o = o.con("ingredientes" to LecturaDespensa.mezclarIngredientes(antes["ingredientes"], ingredientes))
            if (antes == null || LecturaDespensa.pasos(antes["pasos"]) != pasos.trim()) o = o.con("pasos" to js(pasos.trim().take(8000)))
            return lc.con("recetas" to JsonArray(if (antes == null) l + o else l.map { if (it["id"].comoId == id) o else it }))
        }
    }

    @Serializable
    @SerialName("borrarRecetaCompra")
    data class BorrarReceta(val id: String) : OperacionDespensa() {
        override fun cambiar(lc: JsonObject) = lc.con("recetas" to JsonArray(lc["recetas"].lista.orEmpty().filter { it["id"].comoId != id }))
    }

    @Serializable
    data class ParaLista(val id: String, val texto: String, val para: String)

    /// recetaALaLista: lo que ya está por comprar no se repite, solo se le anota para qué es.
    @Serializable
    @SerialName("recetaALista")
    data class ALaLista(val listaId: String, val cosas: List<ParaLista>) : OperacionDespensa() {
        override fun cambiar(lc: JsonObject) = conLista(lc, listaId) { antes ->
            val l = antes.toMutableList()
            for (c in cosas) {
                if (l.any { it["id"].comoId == c.id }) continue
                val n = l.indexOfFirst { it["hecho"].booleano != true && SeccionesCompra.clave(it["texto"].texto ?: "") == SeccionesCompra.clave(c.texto) }
                if (n < 0) l.add(objeto("id" to js(c.id), "texto" to js(c.texto), "cantidad" to js(""), "precio" to JsonNull, "hecho" to js(false), "recetas" to JsonArray(listOf(js(c.para)))))
                else {
                    val para = l[n]["recetas"].lista.orEmpty()
                    if (para.none { it.texto == c.para }) l[n] = l[n].objeto!!.con("recetas" to JsonArray(para + js(c.para)))
                }
            }
            l
        }
    }

    @Serializable
    @SerialName("platoCompra")
    data class GuardarPlato(val dia: String, val id: String, val momento: String, val nombre: String, val recetaId: String?, val ingredientes: String) : OperacionDespensa() {
        override fun cambiar(lc: JsonObject): JsonObject? {
            val n = nombre.trim().take(120).replaceFirstChar { it.uppercase() }
            if (n.isEmpty()) return null
            val plan = lc["plan"].objeto ?: JsonObject(emptyMap())
            val donde = plan.entries.firstOrNull { e -> e.value.lista.orEmpty().any { it["id"].comoId == id } }?.key
            val antes = donde?.let { d -> plan[d].lista!!.first { it["id"].comoId == id }.objeto }
            var o = (antes ?: objeto("id" to js(id))).con("momento" to js(momento), "nombre" to js(n))
            o = o.con("ingredientes" to LecturaDespensa.mezclarIngredientes(antes["ingredientes"], ingredientes))
            o = if (recetaId == null) o.sin("recetaId") else o.con("recetaId" to js(recetaId))
            if (donde == dia) return lc.con("plan" to plan.con(dia to JsonArray(plan[dia].lista!!.map { if (it["id"].comoId == id) o else it })))
            val sin = if (donde == null) plan else quitarPlato(plan, donde, id)
            return lc.con("plan" to sin.con(dia to JsonArray(sin[dia].lista.orEmpty() + o)))
        }
    }

    @Serializable
    @SerialName("borrarPlatoCompra")
    data class BorrarPlato(val id: String) : OperacionDespensa() {
        override fun cambiar(lc: JsonObject): JsonObject? {
            val plan = lc["plan"].objeto ?: return null
            val dia = plan.entries.firstOrNull { e -> e.value.lista.orEmpty().any { it["id"].comoId == id } }?.key ?: return null
            return lc.con("plan" to quitarPlato(plan, dia, id))
        }
    }

    companion object {
        /// Lo escrito como importe, con coma o punto; sin cifra o a cero, nada.
        fun importe(t: String): BigDecimal? = t.replace("€", "").trim().replace(',', '.').toBigDecimalOrNull()?.setScale(2, RoundingMode.HALF_UP)?.takeIf { it.signum() > 0 }


        private fun quitarPlato(plan: JsonObject, dia: String, id: String): JsonObject {
            val queda = plan[dia].lista.orEmpty().filter { it["id"].comoId != id }
            return if (queda.isEmpty()) plan.sin(dia) else plan.con(dia to JsonArray(queda))
        }

        /// Su lista primero; si el producto se movió en otro dispositivo, donde esté. Null si no está en ninguna.
        private fun conItem(lc: JsonObject, listaId: String, id: String, f: (JsonObject) -> JsonObject): JsonObject? {
            val listas = lc["listas"].lista.orEmpty()
            fun tiene(l: JsonElement) = l["items"].lista.orEmpty().any { it["id"].comoId == id }
            val n = listas.indexOfFirst { it["id"].comoId == listaId && tiene(it) }.takeIf { it >= 0 } ?: listas.indexOfFirst(::tiene).takeIf { it >= 0 } ?: return null
            return lc.con("listas" to JsonArray(listas.mapIndexed { k, l ->
                if (k != n) l else l.objeto!!.con("items" to JsonArray(l["items"].lista!!.map { if (it["id"].comoId == id) f(it.objeto!!) else it }))
            }))
        }

        /// Cambia los productos de una lista. Sin ninguna lista, crea «Casa», como la web.
        private fun conLista(lc: JsonObject, listaId: String, crear: Boolean = true, f: (List<JsonElement>) -> List<JsonElement>): JsonObject? {
            val listas = lc["listas"].lista.orEmpty()
            if (listas.isEmpty()) return if (!crear) null else
                lc.con("listas" to JsonArray(listOf(objeto("id" to js(listaId), "nombre" to js("Casa"), "items" to JsonArray(f(emptyList()))))), "actual" to js(listaId))
            if (listas.none { it["id"].comoId == listaId }) return null
            return lc.con("listas" to JsonArray(listas.map { if (it["id"].comoId == listaId) it.objeto!!.con("items" to JsonArray(f(it["items"].lista.orEmpty()))) else it }))
        }
    }
}
