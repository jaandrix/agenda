package es.appbitacora.app

import com.google.zxing.BarcodeFormat
import com.google.zxing.oned.EAN13Writer
import es.appbitacora.app.datos.AplicarOperaciones
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.ImportarOcio
import es.appbitacora.app.datos.JsonBitacora
import es.appbitacora.app.datos.LecturaOcio
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionOcio
import es.appbitacora.app.datos.booleano
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.lista
import es.appbitacora.app.datos.texto
import es.appbitacora.app.nucleo.BuscadorPortadas
import es.appbitacora.app.nucleo.Candidata
import es.appbitacora.app.pantallas.eventos.LectorQR
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

class OcioTest {
    private val doc = DocumentoBitacora.desde("""{"entries":[{"id":"x","type":"event","title":"otra cosa"},
        {"id":"l1","type":"book","title":"cien años de soledad","author":"Gabriel García Márquez","status":"Completado","startDate":"2026-01-01","endDate":"2026-02-01","rating":4,"ratingMedia":4.5,"year":1967,"raro":1},
        {"id":"l2","type":"book","title":"Ánima","author":"Wajdi Mouawad","status":"Leyendo","startDate":"2026-12-01","rating":3,"ratingMedia":4.5,"year":"2012"},
        {"id":"l3","type":"book","title":"Zeta","startDate":"","status":"Por leer"},
        {"id":"p1","type":"movie","title":"Dune","date":"2026-03-01","rating":5},{"id":"p2","type":"movie","title":"Otra"},
        {"id":"s1","type":"series","title":"Dark","status":"Viendo","seasonsSeen":2,"seasonsTotal":3},
        {"id":"j1","type":"game","title":"Zelda","platform":"switch","format":"fisico","status":"Jugando"},{"id":"j2","type":"game","title":"Halo","platform":"Switch"},{"id":"j3","type":"game","title":"Tetris"}],
        "cultureLists":[{"id":"c1","name":"favoritos","entryIds":["l1","p1"],"color":"azul"}],
        "dayPlanner":{"days":{"2026-12-31":[{"id":"t","title":"valorar la película. Otra","valorarPeliculaId":"p2","done":false},{"id":"u","title":"nada","done":false}]},"otro":1}}""")

    private fun tras(vararg ops: Operacion): DocumentoBitacora {
        val r = AplicarOperaciones.sobre(doc, ops.toList()).first
        assertEquals(r.datos, AplicarOperaciones.sobre(r, ops.toList()).first.datos)
        for (op in ops) assertEquals(op, JsonBitacora.decodeFromString(Operacion.serializer(), JsonBitacora.encodeToString(Operacion.serializer(), op)))
        return r
    }

    private fun DocumentoBitacora.e(id: String) = valor("entries").lista!!.first { it["id"].texto == id }

    @Test
    fun lectura() {
        val l = LecturaOcio.entradas(doc)
        val libros = l.filter { it.tipo == "book" }
        assertEquals(listOf("l2", "l1", "l3"), libros.map { it.id })
        // El medio solo vale si sigue de acuerdo con el entero.
        assertEquals(listOf(3.0, 4.5), libros.take(2).map { it.nota })
        assertEquals("4,5 de 5.", LecturaOcio.textoNota(4.5))
        assertEquals("1967", libros[1].anio)
        assertEquals(listOf("l1", "l2", "l3"), LecturaOcio.ordenar(libros, "autor").map { it.id })
        assertEquals(listOf("l2", "l1", "l3"), LecturaOcio.ordenar(libros, "alfabetico").map { it.id })
        assertEquals(listOf("l2", "l1", "l3"), LecturaOcio.ordenar(libros, "publicacion").map { it.id })
        assertEquals(listOf("l1"), LecturaOcio.filtrar(libros, "terminados").map { it.id })
        assertEquals(listOf("p1"), LecturaOcio.filtrar(l, "cinco").map { it.id })
        assertEquals(listOf("p2"), LecturaOcio.filtrar(l.filter { it.tipo == "movie" }, "pendientes").map { it.id })
        assertEquals(listOf("Switch" to 2, "" to 1), LecturaOcio.porPlataforma(l.filter { it.tipo == "game" }).map { (p, x) -> p to x.size })
        assertEquals("2 de 3 temp.", l.first { it.id == "s1" }.meta)
        assertEquals("switch, físico", l.first { it.id == "j1" }.meta)
        assertEquals("terminado el 1 feb", libros[1].cuando(LocalDate.parse("2026-12-31")))
        assertTrue(libros[0].enCurso)
        assertEquals("La invitación", LecturaOcio.mayuscula("la invitación "))
        assertEquals("iPhone", LecturaOcio.mayuscula("iPhone"))
        assertEquals("9788437604947", LecturaOcio.isbn("978-84-376-0494-7"))
        assertEquals("", LecturaOcio.isbn("123"))
    }

    @Test
    fun guardar() {
        val n = tras(OperacionOcio.Guardar("n", "book", true, "2026-12-31T10:00:00Z", mapOf("title" to "Nuevo", "year" to "2020", "rating" to "3.5", "isbn" to "978-84-376-0494-7", "startDate" to "2026-12-30"))).e("n")
        assertEquals(listOf("cat_libro", "2026-12-30", "9788437604947", "2026-12-31T10:00:00Z"), listOf("categoryId", "date", "isbn", "createdAt").map { n[it].texto })
        assertEquals(listOf("2020", "3", "3.5"), listOf("year", "rating", "ratingMedia").map { n[it].toString() })
        val e = tras(OperacionOcio.Guardar("l1", "book", false, "", mapOf("rating" to "5"))).e("l1")
        assertEquals("5", e["rating"].toString())
        assertNull(e["ratingMedia"])
        assertEquals("1", e["raro"].toString())
        assertEquals("Gabriel García Márquez", e["author"].texto)
        assertEquals(doc.datos, tras(OperacionOcio.Guardar("borrado", "book", false, "", mapOf("title" to "a")), OperacionOcio.Guardar("x", "book", false, "", mapOf("title" to "a"))).datos)
        val s = tras(OperacionOcio.Guardar("s1", "series", false, "", mapOf("seasonsSeen" to "0", "endDate" to "2026-12-31"))).e("s1")
        assertNull(s["seasonsSeen"])
        assertEquals("2026-12-31", s["date"].texto)
        // La que se busca sola no pisa la puesta a mano.
        val p = tras(OperacionOcio.Guardar("p1", "movie", false, "", mapOf("portada" to "https://a/1.jpg")), OperacionOcio.PortadaSiFalta("p1", "https://a/2.jpg"), OperacionOcio.PortadaSiFalta("p2", "https://a/3.jpg"))
        assertEquals(listOf("https://a/1.jpg", "https://a/3.jpg"), listOf("p1", "p2").map { p.e(it)["portada"].texto })
    }

    @Test
    fun valorarYListas() {
        val d = tras(OperacionOcio.Valorada("p2", 5)).valor("dayPlanner")
        assertEquals(listOf(true, false), d["days"]["2026-12-31"].lista!!.map { it["done"].booleano })
        assertEquals("1", d["otro"].toString())
        val l = tras(OperacionOcio.GuardarLista("c1", false, "Mis favoritos", listOf("s1"), listOf("p1")), OperacionOcio.GuardarLista("c2", true, "Otra", listOf("j1"), emptyList())).valor("cultureLists").lista!!
        assertEquals(listOf("l1", "s1"), l[0]["entryIds"].lista!!.map { it.texto })
        assertEquals("azul", l[0]["color"].texto)
        assertEquals(2, l.size)
        assertEquals(0, tras(OperacionOcio.BorrarLista("c1")).valor("cultureLists").lista!!.size)
    }

    @Test
    fun importar() {
        val g = ImportarOcio.leer("\uFEFFTitle,Author,ISBN13,My Rating,Exclusive Shelf,Date Read,Date Added,Year Published\r\n\"El juego, \"\"otra vez\"\"\",ana,\"=\"\"9788437604947\"\"\",4,read,2024/05/06,2024/01/01,2001\r\nPara luego,luis,,0,to-read,,2024/01/02,\r\nCien años de soledad,x,,5,read,,,1967\r\n",
            "book", LecturaOcio.entradas(doc), 0)!!
        assertEquals(2, g.ops.size)
        assertEquals(1, g.omitidas)
        val a = g.ops[0] as OperacionOcio.Guardar
        assertEquals("El juego, \"otra vez\"", a.campos["title"])
        assertEquals(listOf("Completado", "2024-05-06", "Ana"), listOf("status", "endDate", "author").map { a.campos[it] })
        assertEquals("9788437604947", AplicarOperaciones.sobre(doc, listOf(a)).first.valor("entries").lista!!.last()["isbn"].texto)
        assertEquals("Por leer", (g.ops[1] as OperacionOcio.Guardar).campos["status"])
        assertNull((g.ops[1] as OperacionOcio.Guardar).campos["startDate"])
        val m = ImportarOcio.leer("Date,Name,Year,Letterboxd URI,Rating\n2024-01-05,Past Lives,2023,https://boxd.it/a,4.5\n", "movie", emptyList(), 0)!!
        assertEquals("4.5", (m.ops.single() as OperacionOcio.Guardar).campos["rating"])
        assertNull(ImportarOcio.leer("fecha,importe\n1,2\n", "book", emptyList(), 0))
        assertEquals("2024-12-25", ImportarOcio.iso("12/25/2024"))
        assertEquals("2024-12-25", ImportarOcio.iso("25/12/2024"))
    }

    @Test
    fun portadas() {
        val r = listOf(Candidata("Dune: Parte dos", "", "2024", "a"), Candidata("Dune", "", "1984", "b"), Candidata("Dune", "", "2021", "c"), Candidata("Otra", "", "2021", "d"))
        assertEquals(listOf("c", "b", "a"), BuscadorPortadas.ordenadas(r, "dune", anio = "2021").map { it.imagen })
        assertEquals("b", BuscadorPortadas.ordenadas(listOf(Candidata("Fuego", "Pepe Gil", "", "a"), Candidata("Fuego", "Ana Ruiz", "", "b")), "Fuego", "ana ruiz").first().imagen)
    }

    @Test
    fun codigoDeBarras() {
        val m = EAN13Writer().encode("9788437604947", BarcodeFormat.EAN_13, 600, 200)
        fun puntos(w: Int, h: Int, f: (Int, Int) -> Boolean) = IntArray(w * h) { if (f(it % w, it / w)) 0xFF000000.toInt() else -1 }
        assertEquals("9788437604947", LectorQR.isbn(m.width, m.height, puntos(m.width, m.height) { x, y -> m.get(x, y) }))
        assertNull(LectorQR.isbn(100, 100, puntos(100, 100) { _, _ -> false }))
    }
}
