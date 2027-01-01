package es.appbitacora.app.nucleo

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.LruCache
import es.appbitacora.app.datos.EntradaOcio
import es.appbitacora.app.datos.JsonBitacora
import es.appbitacora.app.datos.LecturaOcio
import es.appbitacora.app.datos.OperacionOcio
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.decimal
import es.appbitacora.app.datos.entero
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.js
import es.appbitacora.app.datos.lista
import es.appbitacora.app.datos.objeto
import es.appbitacora.app.datos.texto
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.JsonElement
import java.io.File
import java.net.URLEncoder
import java.security.MessageDigest

/// Las portadas: en memoria, luego en el disco del móvil y, si no, de su web. Nunca con la sesión de Bitácora.
class Imagenes(contexto: Context, private val archivos: TransporteArchivos) {
    private val carpeta = File(contexto.cacheDir, "portadas")
    private val memoria = object : LruCache<String, Bitmap>(24 * 1024 * 1024) { override fun sizeOf(k: String, b: Bitmap) = b.byteCount }
    private val turno = Semaphore(6)

    fun enMemoria(url: String): Bitmap? = memoria.get(url)

    suspend fun cargar(url: String): Bitmap? {
        memoria.get(url)?.let { return it }
        if (!url.startsWith("https://")) return null
        return withContext(Dispatchers.IO) {
            turno.withPermit {
                val f = File(carpeta, MessageDigest.getInstance("SHA-256").digest(url.toByteArray()).joinToString("") { "%02x".format(it) })
                if (!f.exists()) {
                    carpeta.mkdirs()
                    val t = File.createTempFile("baja", null, carpeta)
                    val bien = try { archivos.bajar(url, mapOf("Accept" to "image/*"), t, 5L * 1024 * 1024) == 200 } catch (e: ErrorRed) { false }
                    if (!bien || leer(t) == null || !t.renameTo(f)) { t.delete(); return@withPermit null }
                } else f.setLastModified(System.currentTimeMillis())
                leer(f)?.also { memoria.put(url, it) }
            }
        }
    }

    private fun leer(f: File): Bitmap? {
        val m = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(f.path, m)
        if (m.outWidth < 20 || m.outHeight < 20) return null
        var paso = 1
        while (m.outWidth / paso > 700) paso *= 2
        return BitmapFactory.decodeFile(f.path, BitmapFactory.Options().apply { inSampleSize = paso })
    }

    suspend fun olvidar() = withContext(Dispatchers.IO) { memoria.evictAll(); carpeta.deleteRecursively() }

    /// Como mucho 80 MB en el disco: se van las que hace más que no se ven.
    suspend fun limpiar() = withContext(Dispatchers.IO) {
        var total = 0L
        carpeta.listFiles().orEmpty().sortedByDescending { it.lastModified() }.forEach { total += it.length(); if (total > 80L * 1024 * 1024) it.delete() }
    }
}

data class Candidata(val titulo: String, val autor: String, val anio: String, val imagen: String)

// BuscarPortadas, PortadasApple, PortadasWikipedia y BuscarISBN: la función `portadas` de Bitácora y, para lo que no tiene,
// Apple Books, Wikipedia, Open Library y Google Books. Solo viaja el título, el autor o el ISBN.
class BuscadorPortadas(private val servidor: Servidor, private val transporte: Transporte) {
    private suspend fun json(url: String): JsonElement? = try {
        val r = transporte("GET", url, mapOf("Accept" to "application/json", "User-Agent" to "Bitacora/1.0 (Android)"), null, 10_000)
        if (r.ok) JsonBitacora.parseToJsonElement(r.cuerpo) else null
    } catch (e: ErrorRed) { null } catch (e: SerializationException) { null }

    private fun q(t: String) = URLEncoder.encode(t, "UTF-8")

    suspend fun buscar(tipo: String, texto: String, anio: String = ""): List<Candidata> = coroutineScope {
        if (texto.isBlank()) return@coroutineScope emptyList()
        val a = async { deBitacora(tipo, texto.trim(), if (tipo == "movie" || tipo == "series") anio.take(4) else "") }
        val b = async { if (tipo == "book") apple("https://itunes.apple.com/search?term=${q(texto)}&media=ebook&entity=ebook&country=es&limit=10") else if (tipo == "game") juegos(texto) else emptyList() }
        (a.await() + b.await()).filter { it.imagen.startsWith("https://") }.distinctBy { it.imagen }
    }

    private suspend fun deBitacora(tipo: String, texto: String, anio: String): List<Candidata> = try {
        val r = servidor.pedir("functions/v1/portadas", "POST", tiempoMs = 15_000) { objeto(*listOfNotNull("tipo" to js(tipo), "q" to js(texto), if (anio.isEmpty()) null else "anio" to js(anio)).toTypedArray()).toString() }
        if (!r.ok) emptyList() else JsonBitacora.parseToJsonElement(r.cuerpo)["resultados"].lista.orEmpty().mapNotNull { x ->
            Candidata(x["titulo"].texto ?: "", x["autor"].texto ?: "", x["anio"].let { it.texto ?: it.decimal?.toPlainString() } ?: "", x["imagen"].texto?.replace("http://", "https://") ?: return@mapNotNull null)
        }
    } catch (e: ErrorRed) { emptyList() } catch (e: SesionCerrada) { emptyList() } catch (e: SerializationException) { emptyList() }

    private suspend fun apple(url: String) = json(url)["results"].lista.orEmpty().mapNotNull { x ->
        val img = x["artworkUrl100"].texto ?: return@mapNotNull null
        Candidata(x["trackName"].texto ?: return@mapNotNull null, x["artistName"].texto ?: "", x["releaseDate"].texto.orEmpty().take(4), img.replace(Regex("""\d+x\d+bb"""), "600x900bb"))
    }

    // La imagen del artículo de un videojuego es su carátula; son imágenes no libres y hay que pedirlas con `pilicense=any`.
    private suspend fun juegos(texto: String) = coroutineScope {
        listOf("en" to " video game", "es" to " videojuego").map { (idioma, cola) ->
            async {
                json("https://$idioma.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrsearch=${q(texto + cola)}&gsrlimit=6&prop=pageimages&piprop=thumbnail&pithumbsize=600&pilicense=any")["query"]["pages"].objeto.orEmpty().values
                    .sortedBy { it["index"].entero ?: 99 }.mapNotNull { p ->
                        val img = p["thumbnail"]["source"].texto?.takeIf { ".svg" !in it.lowercase() } ?: return@mapNotNull null
                        Candidata(p["title"].texto.orEmpty().replace(Regex("""\s*\((video ?game|videojuego)[^)]*\)""", RegexOption.IGNORE_CASE), ""), "", "", img)
                    }
            }
        }.awaitAll().flatten()
    }

    /// El libro de un ISBN. Null si no lo conoce ninguna de las tres.
    suspend fun libro(isbn: String): Candidata? = coroutineScope {
        val ol = async {
            val d = json("https://openlibrary.org/api/books?bibkeys=ISBN:$isbn&format=json&jscmd=data")["ISBN:$isbn"]
            d["title"].texto?.let { t -> Candidata(t, d["authors"].lista?.firstOrNull()["name"].texto ?: "", anio(d["publish_date"].texto), segura(d["cover"]["large"].texto ?: d["cover"]["medium"].texto)) }
        }
        val gb = async {
            val v = json("https://www.googleapis.com/books/v1/volumes?q=isbn:$isbn&maxResults=1")["items"].lista?.firstOrNull()["volumeInfo"]
            v["title"].texto?.let { t -> Candidata(t, v["authors"].lista?.firstOrNull().texto ?: "", anio(v["publishedDate"].texto), segura(v["imageLinks"]["thumbnail"].texto).replace("zoom=1", "zoom=2").replace("&edge=curl", "")) }
        }
        val a = ol.await()
        val b = gb.await()
        val c = if ((a?.imagen ?: "").isEmpty() && (b?.imagen ?: "").isEmpty()) apple("https://itunes.apple.com/lookup?isbn=$isbn&country=es").firstOrNull() else null
        val todas = listOfNotNull(a, b, c)
        fun primero(f: (Candidata) -> String) = todas.map(f).firstOrNull { it.isNotEmpty() } ?: ""
        if (todas.isEmpty()) null else Candidata(primero { it.titulo }, primero { it.autor }, primero { it.anio }, primero { it.imagen })
    }

    private fun segura(u: String?) = u.orEmpty().replace("http://", "https://")
    private fun anio(t: String?) = Regex("""\d{4}""").find(t.orEmpty())?.value ?: ""

    companion object {
        private fun clave(t: String) = LecturaOcio.normal(t).replace(Regex("[^a-z0-9]+"), " ").trim()

        /// Las que son del título, la que más se acerca primero: cuentan el título, el autor y el año; desempata el orden de llegada.
        fun ordenadas(r: List<Candidata>, titulo: String, autor: String = "", anio: String = ""): List<Candidata> {
            val t = clave(titulo)
            if (t.isEmpty()) return emptyList()
            val apellidos = clave(autor).split(' ').filter { it.length > 2 }
            val y = anio.take(4).toIntOrNull()
            return r.mapIndexedNotNull { i, k ->
                val kt = clave(k.titulo)
                var p = if (kt == t) 100 else if (kt.isEmpty()) return@mapIndexedNotNull null else if (kt.startsWith("$t ") || t.startsWith("$kt ")) 70 else if (t.length > 3 && t in kt) 40 else return@mapIndexedNotNull null
                val ka = clave(k.autor)
                if (apellidos.isNotEmpty() && ka.isNotEmpty()) p += if (apellidos.any { it in ka }) 30 else -25
                val ky = k.anio.take(4).toIntOrNull()
                if (y != null && ky != null) p += if (ky == y) 25 else if (kotlin.math.abs(ky - y) == 1) 10 else -15
                k to p - i
            }.sortedByDescending { it.second }.map { it.first }
        }
    }
}

/// Rellena de fondo las portadas que faltan: cada entrada se intenta una vez en este móvil.
class EstadoOcio(val imagenes: Imagenes, val buscador: BuscadorPortadas, private val preferencias: Preferencias, private val alcance: CoroutineScope, private val guardar: suspend (List<Operacion>) -> Boolean) {
    private var relleno: Job? = null

    /// Una portada que carga de verdad, o null.
    suspend fun portada(tipo: String, titulo: String, autor: String, anio: String, isbn: String): String? {
        if (tipo == "book" && isbn.isNotEmpty()) buscador.libro(isbn)?.imagen?.takeIf { it.isNotEmpty() && imagenes.cargar(it) != null }?.let { return it }
        val r = buscador.buscar(tipo, if (tipo == "book" && autor.isNotEmpty()) "$titulo $autor" else titulo, anio)
        return BuscadorPortadas.ordenadas(r, titulo, if (tipo == "book") autor else "", anio).take(4).firstOrNull { imagenes.cargar(it.imagen) != null }?.imagen
    }

    fun rellenar(l: List<EntradaOcio>) {
        if (relleno?.isActive == true) return
        relleno = alcance.launch {
            imagenes.limpiar()
            val intentadas = preferencias.portadasIntentadas
            for (tanda in l.filter { it.portada.isEmpty() && it.id !in intentadas }.chunked(4)) {
                val halladas = coroutineScope { tanda.map { e -> async { portada(e.tipo, e.titulo, e.autor, e.anio, e.isbn)?.let { OperacionOcio.PortadaSiFalta(e.id, it) } } }.awaitAll() }.filterNotNull()
                // Sin ninguna en toda la tanda puede ser que no haya red: se deja para otra vez.
                if (halladas.isEmpty()) continue
                preferencias.portadasIntentadas = preferencias.portadasIntentadas + tanda.map { it.id }
                guardar(halladas)
            }
        }
    }

    fun buscarPara(id: String, tipo: String, titulo: String, autor: String, anio: String, isbn: String) {
        alcance.launch { portada(tipo, titulo, autor, anio, isbn)?.let { guardar(listOf(OperacionOcio.PortadaSiFalta(id, it))) } }
    }
}
