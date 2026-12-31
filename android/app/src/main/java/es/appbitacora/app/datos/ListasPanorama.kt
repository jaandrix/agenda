package es.appbitacora.app.datos

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

// Listas de Panorama, portado de OperacionesListas.swift: `listasPanorama` = [{ id, titulo, color?, ocultarHechas?, tareas:
// [{ id, texto, hecha, hechaEn?, plegada?, hijos }] }], hasta cuatro niveles. Cada cambio busca por id lo suyo en lo último
// de la nube y no reescribe la caja ni la tarea que no toca.

object ArbolListas {
    const val NIVELES = 4
    val colores = listOf("rosa" to "F4A7B9", "melocotón" to "F7C19A", "amarillo" to "F3DC6B", "menta" to "9FDCBC", "cielo" to "A3C9EF", "lavanda" to "C7B3EE", "salvia" to "BFD29D", "arena" to "E2CBA6")

    fun nodo(texto: String): JsonObject = objeto("id" to js(Ids.nuevo("lt", letras = 5)), "texto" to js(texto), "hecha" to js(false), "hijos" to JsonArray(emptyList()))

    fun hijos(n: JsonElement): List<JsonElement> = n["hijos"].lista.orEmpty()
    fun todas(l: List<JsonElement>): List<JsonElement> = l.flatMap { listOf(it) + todas(hijos(it)) }
    fun altura(n: JsonElement): Int = 1 + (hijos(n).maxOfOrNull { altura(it) } ?: 0)

    /// El camino de índices hasta la tarea; el último es su sitio entre sus hermanas.
    fun ruta(id: String, l: List<JsonElement>): List<Int>? {
        l.forEachIndexed { i, n ->
            if (n["id"].comoId == id) return listOf(i)
            ruta(id, hijos(n))?.let { return listOf(i) + it }
        }
        return null
    }

    fun en(l: List<JsonElement>, r: List<Int>): JsonElement? {
        val n = l.getOrNull(r.firstOrNull() ?: return null) ?: return null
        return if (r.size == 1) n else en(hijos(n), r.drop(1))
    }

    /// Cambia la lista de hermanas que cuelga de `padre` (vacío, la raíz de la caja).
    fun hermanas(l: List<JsonElement>, padre: List<Int>, f: (List<JsonElement>) -> List<JsonElement>): List<JsonElement> {
        val i = padre.firstOrNull() ?: return f(l)
        return l.mapIndexed { n, x -> if (n == i && x is JsonObject) x.con("hijos" to JsonArray(hermanas(hijos(x), padre.drop(1), f))) else x }
    }

    fun cambiar(l: List<JsonElement>, r: List<Int>, f: (JsonObject) -> JsonObject) = hermanas(l, r.dropLast(1)) { h -> h.mapIndexed { i, x -> if (i == r.last() && x is JsonObject) f(x) else x } }

    fun quitar(l: List<JsonElement>, r: List<Int>) = hermanas(l, r.dropLast(1)) { h -> h.filterIndexed { i, _ -> i != r.last() } }

    /// Null si el padre ya no está. Al meter algo dentro, el padre se despliega.
    fun insertar(l: List<JsonElement>, padre: String?, indice: Int?, nodos: List<JsonElement>): List<JsonElement>? {
        val r = if (padre == null) emptyList() else ruta(padre, l) ?: return null
        val abierto = if (r.isEmpty()) l else cambiar(l, r) { it.sin("plegada") }
        return hermanas(abierto, r) { h -> val i = (indice ?: h.size).coerceIn(0, h.size); h.take(i) + nodos + h.drop(i) }
    }

    /// Que la rama quepa en los cuatro niveles colgada de `padre`.
    fun cabe(n: JsonElement, padre: String?, l: List<JsonElement>) = if (padre == null) altura(n) <= NIVELES else (ruta(padre, l)?.size ?: NIVELES) + altura(n) <= NIVELES

    fun marcar(n: JsonObject, hecha: Boolean, cuando: String, conSubtareas: Boolean): JsonObject {
        val o = if (!hecha) n.con("hecha" to js(false)).sin("hechaEn") else if (n["hecha"].booleano == true) n else n.con("hecha" to js(true), "hechaEn" to js(cuando))
        return if (!conSubtareas || o["hijos"].lista == null) o else o.con("hijos" to JsonArray(hijos(o).map { if (it is JsonObject) marcar(it, hecha, cuando, true) else it }))
    }

    fun sinHechas(l: List<JsonElement>): List<JsonElement> = l.filter { it["hecha"].booleano != true }.map { if (it is JsonObject && it["hijos"].lista != null) it.con("hijos" to JsonArray(sinHechas(hijos(it)))) else it }

    fun plegar(l: List<JsonElement>, si: Boolean): List<JsonElement> = l.map { n ->
        val h = hijos(n)
        if (n !is JsonObject) n else (if (si && h.isNotEmpty()) n.con("plegada" to js(true)) else n.sin("plegada")).let { if (h.isEmpty()) it else it.con("hijos" to JsonArray(plegar(h, si))) }
    }

    /// listasNormalizar: un id repetido se queda en su primer sitio.
    fun normalizar(l: List<JsonElement>, vistos: MutableSet<String>): List<JsonElement> = l.mapNotNull { n ->
        if (n !is JsonObject || !vistos.add(n["id"].comoId ?: return@mapNotNull null)) null
        else if (n["hijos"].lista == null) n else n.con("hijos" to JsonArray(normalizar(hijos(n), vistos)))
    }
}

@Serializable
sealed class OperacionLista : Operacion() {
    override val claves get() = listOf("listasPanorama")
    /// Las cajas como quedan, o null si no hay nada que hacer.
    protected abstract fun cambiar(cajas: List<JsonElement>): List<JsonElement>?
    open fun aplicar(valores: Valores): Cambios = cambiar(valores["listasPanorama"].lista.orEmpty())?.let { mapOf("listasPanorama" to JsonArray(it)) } ?: emptyMap()

    protected fun en(cajas: List<JsonElement>, lista: String, f: (JsonObject) -> JsonObject?): List<JsonElement>? {
        val n = cajas.indexOfFirst { it["id"].comoId == lista }
        val c = f(cajas.getOrNull(n).objeto ?: return null) ?: return null
        return cajas.mapIndexed { i, x -> if (i == n) c else x }
    }

    protected fun tareas(cajas: List<JsonElement>, lista: String, f: (List<JsonElement>) -> List<JsonElement>?) =
        en(cajas, lista) { c -> f(c["tareas"].lista.orEmpty())?.let { c.con("tareas" to JsonArray(it)) } }

    protected fun sinRepetir(cajas: List<JsonElement>, nodos: List<JsonElement>): List<JsonElement> {
        val ids = cajas.flatMap { ArbolListas.todas(it["tareas"].lista.orEmpty()) }.mapNotNull { it["id"].comoId }.toSet()
        return nodos.filter { it["id"].comoId !in ids }
    }

    /// Crea la caja si no está; si está, solo cambia lo que venga. Un color vacío lo quita.
    @Serializable
    @SerialName("lista")
    data class Caja(val lista: String, val nueva: Boolean = false, val titulo: String? = null, val color: String? = null, val ocultarHechas: Boolean? = null) : OperacionLista() {
        override fun cambiar(cajas: List<JsonElement>): List<JsonElement>? {
            val f = { c: JsonObject ->
                var o = if (titulo == null) c else c.con("titulo" to js(titulo.trim()))
                if (color != null) o = if (color.isEmpty()) o.sin("color") else o.con("color" to js(color))
                if (ocultarHechas != null) o = if (ocultarHechas) o.con("ocultarHechas" to js(true)) else o.sin("ocultarHechas")
                o
            }
            if (cajas.any { it["id"].comoId == lista }) return if (nueva) null else en(cajas, lista, f)
            return if (nueva) cajas + f(objeto("id" to js(lista), "titulo" to js(""), "tareas" to JsonArray(emptyList()))) else null
        }
    }

    @Serializable
    @SerialName("borrarLista")
    data class BorrarCaja(val lista: String) : OperacionLista() {
        override fun cambiar(cajas: List<JsonElement>) = cajas.filter { it["id"].comoId != lista }.takeIf { it.size < cajas.size }
    }

    @Serializable
    @SerialName("restaurarLista")
    data class RestaurarCaja(val caja: JsonElement, val indice: Int) : OperacionLista() {
        override fun cambiar(cajas: List<JsonElement>): List<JsonElement>? {
            val id = caja["id"].comoId ?: return null
            if (cajas.any { it["id"].comoId == id }) return null
            val i = indice.coerceIn(0, cajas.size)
            return cajas.take(i) + caja + cajas.drop(i)
        }
    }

    @Serializable
    @SerialName("moverLista")
    data class MoverCaja(val lista: String, val indice: Int) : OperacionLista() {
        override fun cambiar(cajas: List<JsonElement>): List<JsonElement>? {
            val c = cajas.firstOrNull { it["id"].comoId == lista } ?: return null
            val resto = cajas - c
            val i = indice.coerceIn(0, resto.size)
            return resto.take(i) + c + resto.drop(i)
        }
    }

    @Serializable
    @SerialName("plegarLista")
    data class Plegar(val lista: String, val si: Boolean) : OperacionLista() {
        override fun cambiar(cajas: List<JsonElement>) = tareas(cajas, lista) { ArbolListas.plegar(it, si) }
    }

    @Serializable
    @SerialName("quitarHechasLista")
    data class QuitarHechas(val lista: String) : OperacionLista() {
        override fun cambiar(cajas: List<JsonElement>) = tareas(cajas, lista) { ArbolListas.sinHechas(it) }
    }

    /// Deshace «quitar las hechas»: vuelven las que falten, cada una en su sitio, sin tocar lo cambiado desde entonces.
    @Serializable
    @SerialName("reponerTareasLista")
    data class Reponer(val lista: String, val tareas: JsonArray) : OperacionLista() {
        override fun cambiar(cajas: List<JsonElement>): List<JsonElement>? = tareas(cajas, lista) { l -> reponer(l, tareas, null) }

        private fun reponer(l: List<JsonElement>, antes: List<JsonElement>, padre: String?): List<JsonElement> {
            var r = l
            antes.forEachIndexed { i, n ->
                val id = n["id"].comoId ?: return@forEachIndexed
                r = if (ArbolListas.ruta(id, r) != null) reponer(r, ArbolListas.hijos(n), id)
                else {
                    // Lo de dentro que siga en otra parte no se repite.
                    val vivos = ArbolListas.todas(r).mapNotNull { it["id"].comoId }.toMutableSet()
                    ArbolListas.insertar(r, padre, i, ArbolListas.normalizar(listOf(n), vivos)) ?: r
                }
            }
            return r
        }
    }

    @Serializable
    @SerialName("anadirALista")
    data class Anadir(val lista: String, val tareas: JsonArray, val padre: String? = null, val indice: Int? = null) : OperacionLista() {
        override fun cambiar(cajas: List<JsonElement>): List<JsonElement>? {
            val nodos = sinRepetir(cajas, tareas)
            return if (nodos.isEmpty()) null else tareas(cajas, lista) { l -> if (nodos.all { ArbolListas.cabe(it, padre, l) }) ArbolListas.insertar(l, padre, indice, nodos) else null }
        }
    }

    @Serializable
    @SerialName("editarDeLista")
    data class Editar(val lista: String, val id: String, val texto: String? = null, val hecha: Boolean? = null, val conSubtareas: Boolean = false, val cuando: String = "", val plegada: Boolean? = null) : OperacionLista() {
        override fun cambiar(cajas: List<JsonElement>) = tareas(cajas, lista) { l ->
            ArbolListas.ruta(id, l)?.let { r ->
                ArbolListas.cambiar(l, r) { n ->
                    var o = if (texto == null) n else n.con("texto" to js(texto))
                    if (hecha != null) o = ArbolListas.marcar(o, hecha, cuando, conSubtareas)
                    if (plegada == null) o else if (plegada) o.con("plegada" to js(true)) else o.sin("plegada")
                }
            }
        }
    }

    @Serializable
    @SerialName("borrarDeLista")
    data class Borrar(val lista: String, val id: String) : OperacionLista() {
        override fun cambiar(cajas: List<JsonElement>) = tareas(cajas, lista) { l -> ArbolListas.ruta(id, l)?.let { ArbolListas.quitar(l, it) } }
    }

    @Serializable
    @SerialName("moverDeLista")
    data class Mover(val lista: String, val id: String, val padre: String? = null, val indice: Int? = null, val aLista: String? = null) : OperacionLista() {
        override fun cambiar(cajas: List<JsonElement>): List<JsonElement>? {
            val l = cajas.firstOrNull { it["id"].comoId == lista }["tareas"].lista ?: return null
            val r = ArbolListas.ruta(id, l) ?: return null
            val n = ArbolListas.en(l, r) ?: return null
            if (padre != null && ArbolListas.ruta(padre, listOf(n)) != null) return null
            val sinEl = tareas(cajas, lista) { ArbolListas.quitar(it, r) } ?: return null
            return tareas(sinEl, aLista ?: lista) { d -> if (ArbolListas.cabe(n, padre, d)) ArbolListas.insertar(d, padre, indice, listOf(n)) else null }
        }
    }

    /// «→ hoy» (listaAHoy): si ese día ya la tiene, no se repite.
    @Serializable
    @SerialName("listaAHoy")
    data class AHoy(val lista: String, val id: String, val idTarea: String, val dia: String, val titulo: String) : OperacionLista() {
        override val claves get() = listOf("dayPlanner")
        override fun cambiar(cajas: List<JsonElement>): List<JsonElement>? = null
        override fun aplicar(valores: Valores): Cambios {
            val p = Planificador.planificador(valores["dayPlanner"])
            if (Planificador.buscar(idTarea, p) != null || p["days"][dia].lista.orEmpty().any { it["listaTareaId"].comoId == id }) return emptyMap()
            return mapOf("dayPlanner" to Planificador.poner(objeto("id" to js(idTarea), "time" to js(""), "title" to js(titulo), "notes" to js(""), "done" to js(false), "listaId" to js(lista), "listaTareaId" to js(id)), dia, p).first)
        }
    }
}

data class FilaLista(val id: String, val texto: String, val hecha: Boolean, val nivel: Int, val plegada: Boolean, val hijas: Int, val hijasHechas: Int,
                     /// Lo que cuelga sin hacer, a cualquier profundidad (si hay, marcarla pregunta), y los ids de todo lo que cuelga.
                     val pendientesDebajo: Int, val debajo: List<String>, val padre: String?, val indice: Int, val hermanas: Int, val previa: String?, val altura: Int)

data class CajaLista(val id: String, val titulo: String, val color: String?, val ocultarHechas: Boolean, val filas: List<FilaLista>, val total: Int, val hechas: Int, val hayHijas: Boolean) {
    val nombre get() = titulo.ifEmpty { "sin nombre" }
}

/// `enHoy`: tarea de la lista → la del plan de hoy y si está hecha.
data class VistaListas(val cajas: List<CajaLista>, val enHoy: Map<String, Pair<String, Boolean>>, val hoy: String) {
    val pendientes get() = cajas.sumOf { it.total - it.hechas }

    companion object {
        fun desde(doc: DocumentoBitacora, hoy: String): VistaListas {
            val enHoy = doc.valor("dayPlanner")["days"][hoy].lista.orEmpty().mapNotNull { t -> (t["listaTareaId"].comoId ?: return@mapNotNull null) to ((t["id"].comoId ?: return@mapNotNull null) to (t["done"].booleano == true)) }.toMap()
            val vistos = mutableSetOf<String>()
            val cajas = doc.valor("listasPanorama").lista.orEmpty().mapNotNull { c ->
                val id = c["id"].comoId ?: return@mapNotNull null
                if (!vistos.add("caja:$id")) return@mapNotNull null
                val ocultar = c["ocultarHechas"].booleano == true
                val filas = mutableListOf<FilaLista>()
                fun recorrer(l: List<JsonElement>, nivel: Int, padre: String?, oculta: Boolean): Unit = l.forEachIndexed { i, n ->
                    val nid = n["id"].comoId!!
                    val h = ArbolListas.hijos(n)
                    val debajo = ArbolListas.todas(h)
                    val hecha = n["hecha"].booleano == true
                    val plegada = n["plegada"].booleano == true && h.isNotEmpty()
                    val esconder = oculta || (ocultar && hecha)
                    if (!esconder) filas.add(FilaLista(nid, n["texto"].texto ?: "", hecha, nivel, plegada, h.size, h.count { it["hecha"].booleano == true }, debajo.count { it["hecha"].booleano != true },
                        debajo.mapNotNull { it["id"].comoId }, padre, i, l.size, l.getOrNull(i - 1)?.get("id").comoId, ArbolListas.altura(n)))
                    recorrer(h, nivel + 1, nid, esconder || plegada)
                }
                val tareas = ArbolListas.normalizar(c["tareas"].lista.orEmpty(), vistos)
                recorrer(tareas, 0, null, false)
                val todas = ArbolListas.todas(tareas)
                CajaLista(id, c["titulo"].texto ?: "", c["color"].textoLleno, ocultar, filas, todas.size, todas.count { it["hecha"].booleano == true }, tareas.any { ArbolListas.hijos(it).isNotEmpty() })
            }
            return VistaListas(cajas, enHoy, hoy)
        }
    }
}
