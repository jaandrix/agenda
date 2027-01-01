package es.appbitacora.app.datos

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import java.math.BigDecimal
import java.net.URLEncoder
import java.text.Collator
import java.time.LocalDate
import java.time.temporal.ChronoUnit
import java.util.Locale

// Tres listas sueltas de la web, portadas de EnlacesView, EnviosView y LecturaColecciones: enlaces, envíos y coleccionables.

// ---- Enlaces ----

data class EnlaceWeb(val id: String, val titulo: String, val url: String, val descripcion: String, val categoria: String, val favorito: Boolean) {
    val dominio: String get() = LecturaEnlaces.dominio(url)
    val buscable: String by lazy { LecturaOcio.normal("$titulo $url $descripcion") }
}

data class CategoriaEnlace(val id: String, val nombre: String, val color: String)

object LecturaEnlaces {
    const val MAX_FAVORITOS = 5
    val colores = listOf("#FFADAD" to "rosa", "#FFD6A5" to "melocotón", "#FDFFB6" to "amarillo", "#CAFFBF" to "verde", "#9BF6FF" to "azul", "#BDB2FF" to "lila")

    fun dominio(url: String) = url.substringAfter("://").substringBefore('/').substringBefore('?').removePrefix("www.")

    fun enlaces(doc: DocumentoBitacora): List<EnlaceWeb> = doc.valor("links").lista.orEmpty().mapNotNull { o ->
        EnlaceWeb(o["id"].comoId ?: return@mapNotNull null, o["title"].texto ?: "", o["url"].texto ?: "", o["descripcion"].texto ?: "", o["categoryId"].comoId ?: "", o["favorito"].booleano == true)
    }

    fun categorias(doc: DocumentoBitacora): List<CategoriaEnlace> = doc.valor("linkCategories").lista.orEmpty().mapNotNull { o -> CategoriaEnlace(o["id"].comoId ?: return@mapNotNull null, o["name"].texto ?: "", o["color"].texto ?: "") }
}

private inline fun enLista(valores: Valores, clave: String, id: String, f: (JsonObject) -> JsonObject): Cambios {
    val lista = valores[clave].lista ?: return emptyMap()
    val n = lista.indexOfFirst { it["id"].comoId == id }
    val o = lista.getOrNull(n).objeto ?: return emptyMap()
    val nuevo = f(o)
    return if (nuevo == o) emptyMap() else mapOf(clave to JsonArray(lista.toMutableList().also { it[n] = nuevo }))
}

private fun sinEl(valores: Valores, clave: String, id: String): Cambios {
    val lista = valores[clave].lista ?: return emptyMap()
    val r = lista.filter { it["id"].comoId != id }
    return if (r.size == lista.size) emptyMap() else mapOf(clave to JsonArray(r))
}

@Serializable
sealed class OperacionGuardados : Operacion() {
    abstract fun aplicar(valores: Valores): Cambios

    /// Solo lo que cambia: `title`, `url`, `descripcion` y `categoryId` (vacía, sin categoría).
    @Serializable
    @SerialName("guardarEnlace")
    data class Enlace(val id: String, val nuevo: Boolean, val creado: String, val campos: Map<String, String>) : OperacionGuardados() {
        override val claves get() = listOf("links")
        override fun aplicar(valores: Valores): Cambios {
            val lista = valores["links"].lista.orEmpty()
            if (!nuevo) return enLista(valores, "links", id, ::con)
            if (campos["title"].isNullOrBlank() || campos["url"].isNullOrBlank() || lista.any { it["id"].comoId == id }) return emptyMap()
            return mapOf("links" to JsonArray(listOf(con(objeto("id" to js(id), "title" to js(""), "url" to js(""), "categoryId" to JsonNull, "createdAt" to js(creado)))) + lista))
        }

        private fun con(o: JsonObject): JsonObject = campos.entries.fold(o) { r, (k, crudo) ->
            val v = crudo.trim()
            when (k) {
                "title" -> if (v.isEmpty()) r else r.con(k to js(v.take(300)))
                // saveNewLink: sin esquema se le pone https://. Solo se guardan direcciones web.
                "url" -> if (v.isEmpty()) r else r.con(k to js((if (Regex("^https?://", RegexOption.IGNORE_CASE).containsMatchIn(v)) v else "https://$v").take(2000)))
                "categoryId" -> r.con(k to if (v.isEmpty()) JsonNull else js(v))
                "descripcion" -> if (v.isEmpty()) r.sin(k) else r.con(k to js(v.take(500)))
                else -> r
            }
        }
    }

    @Serializable
    @SerialName("favoritoEnlace")
    data class Favorito(val id: String, val favorito: Boolean) : OperacionGuardados() {
        override val claves get() = listOf("links")
        override fun aplicar(valores: Valores) = enLista(valores, "links", id) { o ->
            if (favorito && o["favorito"].booleano != true && valores["links"].lista.orEmpty().count { it["favorito"].booleano == true } >= LecturaEnlaces.MAX_FAVORITOS) o else o.con("favorito" to js(favorito))
        }
    }

    @Serializable
    @SerialName("borrarEnlace")
    data class BorrarEnlace(val id: String) : OperacionGuardados() {
        override val claves get() = listOf("links")
        override fun aplicar(valores: Valores) = sinEl(valores, "links", id)
    }

    @Serializable
    @SerialName("categoriaEnlace")
    data class Categoria(val id: String, val nueva: Boolean, val nombre: String, val color: String) : OperacionGuardados() {
        override val claves get() = listOf("linkCategories")
        override fun aplicar(valores: Valores): Cambios {
            val lista = valores["linkCategories"].lista.orEmpty()
            val puesto = arrayOf("name" to js(nombre.trim().take(80)), "color" to js(color))
            if (nombre.isBlank()) return emptyMap()
            if (!nueva) return enLista(valores, "linkCategories", id) { it.con(*puesto) }
            return if (lista.any { it["id"].comoId == id }) emptyMap() else mapOf("linkCategories" to JsonArray(lista + objeto("id" to js(id), *puesto)))
        }
    }

    /// Sus enlaces pasan a otra categoría o se quedan sin ella.
    @Serializable
    @SerialName("borrarCategoriaEnlace")
    data class BorrarCategoria(val id: String, val destino: String) : OperacionGuardados() {
        override val claves get() = listOf("links", "linkCategories")
        override fun aplicar(valores: Valores): Cambios {
            val r = sinEl(valores, "linkCategories", id)
            if (r.isEmpty()) return r
            val links = valores["links"].lista.orEmpty().map { l -> if (l["categoryId"].comoId == id) l.objeto!!.con("categoryId" to if (destino.isEmpty()) JsonNull else js(destino)) else l }
            return r + ("links" to JsonArray(links))
        }
    }

    /// guardarPedido: solo lo que cambia. Al crear, o si cambia el estado o hay nota, una línea más en el historial.
    @Serializable
    @SerialName("guardarPedido")
    data class Pedido(val id: String, val nuevo: Boolean, val hoy: String, val campos: Map<String, String>, val nota: String = "") : OperacionGuardados() {
        override val claves get() = listOf("pedidos")
        override fun aplicar(valores: Valores): Cambios {
            val lista = valores["pedidos"].lista.orEmpty()
            if (campos["estado"]?.let { e -> LecturaEnvios.estados.none { it.first == e } } == true) return emptyMap()
            if (!nuevo) return enLista(valores, "pedidos", id) { con(it, it["estado"].texto) }
            if (campos["titulo"].isNullOrBlank() || lista.any { it["id"].comoId == id }) return emptyMap()
            val vacio = objeto("id" to js(id), *listOf("titulo", "tienda", "seguimiento", "url", "fechaPedido", "fechaEstimada").map { it to js("") }.toTypedArray(), "estado" to js("pedido"))
            return mapOf("pedidos" to JsonArray(lista + con(vacio, null)))
        }

        private fun con(o: JsonObject, antes: String?): JsonObject {
            var r = campos.entries.fold(o) { r, (k, crudo) ->
                val v = crudo.trim()
                when (k) {
                    "titulo" -> if (v.isEmpty()) r else r.con(k to js(v.take(300)))
                    "seguimiento" -> r.con(k to js(v.uppercase()))
                    "tienda", "url", "fechaPedido", "fechaEstimada", "estado" -> r.con(k to js(v))
                    "precio" -> LecturaColecciones.importe(v)?.takeIf { it.signum() > 0 }?.let { r.con(k to js(it)) } ?: r.sin(k)
                    else -> r
                }
            }
            val estado = r["estado"].texto ?: "pedido"
            if (antes != estado || nota.isNotBlank()) {
                var h = objeto("fecha" to js(hoy), "estado" to js(estado))
                if (nota.isNotBlank()) h = h.con("nota" to js(nota.trim().take(500)))
                val historial = r["historial"].lista.orEmpty()
                // Reintentar la misma operación no repite la línea.
                if (historial.lastOrNull() != h) r = r.con("historial" to JsonArray(historial + h))
            }
            return if (estado != "entregado") r.sin("fechaEntrega") else if (r["fechaEntrega"].textoLleno == null) r.con("fechaEntrega" to js(hoy)) else r
        }
    }

    @Serializable
    @SerialName("borrarPedido")
    data class BorrarPedido(val id: String) : OperacionGuardados() {
        override val claves get() = listOf("pedidos")
        override fun aplicar(valores: Valores) = sinEl(valores, "pedidos", id)
    }

    /// saveNewCollectible y saveEditCollectible. `name`, `category`, `value` y los de una carta: `set`, `numero`, `anio`, `estado`.
    @Serializable
    @SerialName("guardarPieza")
    data class Pieza(val id: String, val nueva: Boolean, val creado: String, val campos: Map<String, String>) : OperacionGuardados() {
        override val claves get() = listOf("collectibles", "collectibleCategories")
        override fun aplicar(valores: Valores): Cambios {
            val lista = valores["collectibles"].lista.orEmpty()
            val cats = categoriasDe(valores)
            if (campos["category"]?.let { c -> cats.none { it["id"].comoId == c } } == true) return emptyMap()
            val r = if (!nueva) enLista(valores, "collectibles", id, ::con)
            else if (campos["name"].isNullOrBlank() || campos["category"] == null || lista.any { it["id"].comoId == id }) emptyMap()
            else mapOf("collectibles" to JsonArray(lista + con(objeto("id" to js(id), "name" to js(""), "category" to js(""), "value" to js(0), "createdAt" to js(creado)))))
            // Las de por defecto se guardan con el primer cambio, como en la web.
            return if (r.isEmpty() || !valores["collectibleCategories"].lista.isNullOrEmpty()) r else r + ("collectibleCategories" to JsonArray(cats))
        }

        private fun con(o: JsonObject): JsonObject {
            var r = o
            var carta = o["carta"].objeto ?: JsonObject(emptyMap())
            for ((k, crudo) in campos) {
                val v = crudo.trim()
                when (k) {
                    "name" -> if (v.isNotEmpty()) r = r.con(k to js(v.take(200)))
                    "category" -> r = r.con(k to js(v))
                    "value" -> r = r.con(k to js((LecturaColecciones.importe(v) ?: BigDecimal.ZERO).max(BigDecimal.ZERO)))
                    "set", "numero", "estado" -> carta = if (v.isEmpty()) carta.sin(k) else carta.con(k to js(v.take(120)))
                    "anio" -> carta = v.toIntOrNull()?.takeIf { it > 0 }?.let { carta.con(k to js(it)) } ?: carta.sin(k)
                }
            }
            return if (carta.isEmpty()) r.sin("carta") else r.con("carta" to carta)
        }
    }

    @Serializable
    @SerialName("borrarPieza")
    data class BorrarPieza(val id: String) : OperacionGuardados() {
        override val claves get() = listOf("collectibles")
        override fun aplicar(valores: Valores) = sinEl(valores, "collectibles", id)
    }

    @Serializable
    @SerialName("categoriaPieza")
    data class CategoriaPieza(val id: String, val nombre: String) : OperacionGuardados() {
        override val claves get() = listOf("collectibleCategories")
        override fun aplicar(valores: Valores): Cambios {
            val cats = categoriasDe(valores)
            val n = nombre.trim().take(80)
            // saveNewCollectibleCategory: no dos con el mismo nombre.
            if (n.isEmpty() || cats.any { it["id"].comoId != id && it["name"].texto.orEmpty().equals(n, ignoreCase = true) }) return emptyMap()
            val i = cats.indexOfFirst { it["id"].comoId == id }
            val nuevas = if (i < 0) cats + objeto("id" to js(id), "name" to js(n)) else cats.mapIndexed { j, c -> if (j == i) c.objeto!!.con("name" to js(n)) else c }
            return if (nuevas == valores["collectibleCategories"].lista?.toList()) emptyMap() else mapOf("collectibleCategories" to JsonArray(nuevas))
        }
    }

    protected fun categoriasDe(valores: Valores): List<JsonElement> =
        valores["collectibleCategories"].lista?.takeIf { it.isNotEmpty() } ?: LecturaColecciones.porDefecto.map { objeto("id" to js(it.id), "name" to js(it.nombre)) }
}

// ---- Envíos ----

data class MovimientoEnvio(val fecha: String, val texto: String)

data class PedidoWeb(val id: String, val titulo: String, val tienda: String, val seguimiento: String, val url: String, val fechaPedido: String, val fechaEstimada: String, val estado: String, val fechaEntrega: String,
                     val nota: String, val precio: BigDecimal?, val movimientos: List<MovimientoEnvio>) {
    val paso: Int get() = LecturaEnvios.estados.indexOfFirst { it.first == estado }.coerceAtLeast(0)
    val entregado: Boolean get() = estado == "entregado"
    fun tarde(hoy: LocalDate) = !entregado && Fechas.desdeIso(fechaEstimada)?.isBefore(hoy) == true

    /// textoLlegada.
    fun llegada(hoy: LocalDate): String {
        if (entregado) return if (fechaEntrega.isEmpty()) "entregado." else "entregado el ${LecturaViajes.corta(fechaEntrega, hoy)}."
        val f = Fechas.desdeIso(fechaEstimada) ?: return "sin fecha estimada."
        val d = ChronoUnit.DAYS.between(hoy, f)
        val corta = LecturaViajes.corta(fechaEstimada, hoy)
        return if (d < 0) "debía llegar el $corta." else if (d == 0L) "llega hoy." else if (d == 1L) "llega mañana." else "llega en $d días, el $corta."
    }

    /// urlSeguimiento: la página del transportista si el número o el enlace lo es; si no, 17TRACK.
    val pagina: String? get() = listOf(seguimiento, url).firstOrNull(LecturaEnvios::esDeTransportista) ?: if (seguimiento.isEmpty()) null else "https://t.17track.net/es#nums=" + URLEncoder.encode(seguimiento, "UTF-8")
}

object LecturaEnvios {
    val estados = listOf("pedido" to "pedido.", "enviado" to "enviado.", "transito" to "en camino.", "reparto" to "en reparto.", "entregado" to "entregado.")
    val tiendas = listOf("AliExpress", "Vinted", "Amazon", "Shein", "Temu", "Wallapop", "Zara", "Otra")
    private val transportista = Regex("^https?://[^/]*(inpost|correos|seur|gls|mrw|ups|dhl|dpd|nacex|ctt|17track|cainiao)\\.", RegexOption.IGNORE_CASE)
    fun esDeTransportista(u: String) = transportista.containsMatchIn(u)

    fun pedidos(doc: DocumentoBitacora): List<PedidoWeb> = doc.valor("pedidos").lista.orEmpty().mapNotNull { o ->
        fun s(k: String) = o[k].texto ?: ""
        PedidoWeb(o["id"].comoId ?: return@mapNotNull null, s("titulo"), s("tienda"), s("seguimiento"), s("url"), s("fechaPedido"), s("fechaEstimada"), s("estado").ifEmpty { "pedido" }, s("fechaEntrega"),
            o["historial"].lista?.lastOrNull()["nota"].texto ?: "", o["precio"].decimal?.takeIf { it.signum() > 0 },
            o["seguimientoAuto"]["eventos"].lista.orEmpty().mapNotNull { m -> m["texto"].texto?.let { MovimientoEnvio((m["fecha"].texto ?: "").replace('T', ' ').take(16), it) } }.reversed())
    }

    /// El que va más avanzado primero y, a igualdad, el que antes se espera.
    fun porLlegar(l: List<PedidoWeb>) = l.filter { !it.entregado }.sortedWith(compareBy({ -it.paso }, { it.fechaEstimada.ifEmpty { "9999" } }))
}

// ---- Coleccionables ----

data class PiezaColeccion(val id: String, val nombre: String, val categoria: String, val creado: String, val valor: BigDecimal, val set: String, val numero: String, val anio: String, val estado: String) {
    val carta: String get() = listOf(set, if (numero.isEmpty()) "" else "#$numero", anio).filter { it.isNotEmpty() }.joinToString(", ")
    val buscable: String by lazy { LecturaOcio.normal("$nombre $set $numero $anio") }
}

data class CategoriaPiezas(val id: String, val nombre: String) {
    /// esCategoriaCartas.
    val cartas: Boolean get() = id == "cat_cartas" || Regex("^cartas?$", RegexOption.IGNORE_CASE).matches(nombre.trim())
}

object LecturaColecciones {
    // Sin categorías, la web enseña estas dos.
    val porDefecto = listOf(CategoriaPiezas("cat_cartas", "Cartas"), CategoriaPiezas("cat_videojuegos", "Videojuegos"))
    val estados = listOf("Sellado" to "sellado", "Mint" to "M", "Near Mint" to "NM", "Excellent" to "EX", "Good" to "GD", "Light Played" to "LP", "Played" to "PL", "Poor" to "PO")

    /// «1.234,50», «12,5» o «12.5».
    fun importe(t: String): BigDecimal? = t.replace("€", "").trim().let { if (',' in it) it.replace(".", "").replace(',', '.') else it }.toBigDecimalOrNull()

    fun piezas(doc: DocumentoBitacora): List<PiezaColeccion> = doc.valor("collectibles").lista.orEmpty().mapNotNull { o ->
        val id = o["id"].comoId ?: return@mapNotNull null
        val c = o["carta"]
        PiezaColeccion(id, o["name"].texto ?: "", o["category"].comoId ?: "", o["createdAt"].texto ?: id, (o["value"].decimal ?: BigDecimal.ZERO).max(BigDecimal.ZERO), c["set"].texto ?: "", c["numero"].comoId ?: "", c["anio"].comoId ?: "", c["estado"].texto ?: "")
    }

    fun categorias(doc: DocumentoBitacora): List<CategoriaPiezas> =
        doc.valor("collectibleCategories").lista.orEmpty().mapNotNull { o -> o["id"].comoId?.let { CategoriaPiezas(it, o["name"].texto ?: "") } }.ifEmpty { porDefecto }

    fun ordenar(l: List<PiezaColeccion>, orden: String): List<PiezaColeccion> {
        val nombre = compareBy(Collator.getInstance(Locale("es")), PiezaColeccion::nombre)
        return when (orden) {
            "nombre" -> l.sortedWith(nombre)
            "recientes" -> l.sortedByDescending { it.creado }
            else -> l.sortedWith(compareByDescending<PiezaColeccion> { it.valor }.then(nombre))
        }
    }
}
