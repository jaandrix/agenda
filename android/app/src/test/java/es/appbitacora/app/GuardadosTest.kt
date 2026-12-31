package es.appbitacora.app

import es.appbitacora.app.datos.AplicarOperaciones
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.JsonBitacora
import es.appbitacora.app.datos.LecturaColecciones
import es.appbitacora.app.datos.LecturaEnlaces
import es.appbitacora.app.datos.LecturaEnvios
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionGuardados
import es.appbitacora.app.datos.booleano
import es.appbitacora.app.datos.comoId
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.lista
import es.appbitacora.app.datos.texto
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

class GuardadosTest {
    private val hoy = LocalDate.parse("2026-12-31")
    private val doc = DocumentoBitacora.desde("""{"links":[{"id":1,"title":"Mapa","url":"https://www.mapas.test/a?b","categoryId":"c1","favorito":true,"raro":1},{"id":"e2","title":"Otro","url":"http://otro.test","categoryId":null,"descripcion":"cosas"}],
        "linkCategories":[{"id":"c1","name":"viajes","color":"#FFADAD"},{"id":"c2","name":"casa","color":"#CAFFBF"}],
        "pedidos":[{"id":"p1","titulo":"lámpara","tienda":"Amazon","seguimiento":"AB 1","url":"","fechaEstimada":"2027-01-02","estado":"enviado","precio":12.5,"historial":[{"fecha":"2026-12-20","estado":"enviado","nota":"salió"}],
            "seguimientoAuto":{"eventos":[{"fecha":"2026-12-20T10:00:00","texto":"admitido"},{"fecha":"2026-12-21T09:30:00","texto":"en ruta"}]}},
            {"id":"p2","titulo":"libro","estado":"reparto","url":"https://www.seur.com/x"},{"id":"p3","titulo":"viejo","estado":"entregado","fechaEntrega":"2026-11-02"}],
        "collectibles":[{"id":"k1","name":"Dragón","category":"cat_cartas","value":100.5,"carta":{"set":"Base","numero":4,"anio":1999,"estado":"Mint"},"mercadoId":7},{"id":"k2","name":"Ábaco","category":"cat_videojuegos","value":"3"}]}""")

    private fun tras(vararg ops: Operacion): DocumentoBitacora {
        val r = AplicarOperaciones.sobre(doc, ops.toList()).first
        assertEquals(r.datos, AplicarOperaciones.sobre(r, ops.toList()).first.datos)
        for (op in ops) assertEquals(op, JsonBitacora.decodeFromString(Operacion.serializer(), JsonBitacora.encodeToString(Operacion.serializer(), op)))
        return r
    }

    private fun DocumentoBitacora.uno(clave: String, id: String) = valor(clave).lista!!.first { it["id"].comoId == id }

    @Test
    fun enlaces() {
        assertEquals(listOf("mapas.test", "otro.test"), LecturaEnlaces.enlaces(doc).map { it.dominio })
        val r = tras(OperacionGuardados.Enlace("n", true, "2026", mapOf("title" to "Nuevo", "url" to "nuevo.test", "categoryId" to "c2")), OperacionGuardados.Enlace("1", false, "", mapOf("title" to "Mapas")), OperacionGuardados.Enlace("e2", false, "", mapOf("descripcion" to "")))
        assertEquals(listOf("n", "1", "e2"), r.valor("links").lista!!.map { it["id"].comoId })
        assertEquals("https://nuevo.test", r.uno("links", "n")["url"].texto)
        assertEquals("""{"id":1,"title":"Mapas","url":"https://www.mapas.test/a?b","categoryId":"c1","favorito":true,"raro":1}""", r.uno("links", "1").toString())
        assertNull(r.uno("links", "e2")["descripcion"])
        assertEquals(doc.datos, tras(OperacionGuardados.Enlace("no", false, "", mapOf("title" to "a")), OperacionGuardados.BorrarEnlace("no"), OperacionGuardados.BorrarCategoria("no", "c1")).datos)
        val b = tras(OperacionGuardados.BorrarCategoria("c1", "c2"), OperacionGuardados.Categoria("c2", false, "hogar", "#9BF6FF"))
        assertEquals("c2", b.uno("links", "1")["categoryId"].texto)
        assertEquals("hogar", b.valor("linkCategories").lista!!.single()["name"].texto)
        // Como mucho cinco favoritos.
        val muchos = (1..6).flatMap { listOf(OperacionGuardados.Enlace("f$it", true, "", mapOf("title" to "a", "url" to "a")), OperacionGuardados.Favorito("f$it", true)) }
        assertEquals(5, tras(*muchos.toTypedArray()).valor("links").lista!!.count { it["favorito"].booleano == true })
    }

    @Test
    fun envios() {
        val l = LecturaEnvios.pedidos(doc)
        assertEquals(listOf("p2", "p1"), LecturaEnvios.porLlegar(l).map { it.id })
        assertEquals(listOf("llega en 2 días, el 2 ene 2027.", "sin fecha estimada.", "entregado el 2 nov."), l.map { it.llegada(hoy) })
        assertEquals("debía llegar el 2 ene.", l[0].llegada(LocalDate.parse("2027-01-05")))
        assertTrue(l[0].tarde(LocalDate.parse("2027-01-05")))
        assertEquals(listOf("https://t.17track.net/es#nums=AB+1", "https://www.seur.com/x", null), l.map { it.pagina })
        assertEquals("2026-12-21 09:30", l[0].movimientos.first().fecha)
        assertEquals("salió", l[0].nota)
        val r = tras(OperacionGuardados.Pedido("p1", false, "2026-12-31", mapOf("estado" to "entregado"), "en el buzón"), OperacionGuardados.Pedido("n", true, "2026-12-31", mapOf("titulo" to "taza", "precio" to "1.234,50", "seguimiento" to "zz9")))
        val p = r.uno("pedidos", "p1")
        assertEquals("2026-12-31", p["fechaEntrega"].texto)
        assertEquals(2, p["historial"].lista!!.size)
        assertEquals("12.5", p["precio"].toString())
        assertEquals(listOf("ZZ9", "pedido"), listOf("seguimiento", "estado").map { r.uno("pedidos", "n")[it].texto })
        assertEquals("1234.5", r.uno("pedidos", "n")["precio"].toString())
        assertNull(tras(OperacionGuardados.Pedido("p3", false, "2026-12-31", mapOf("estado" to "transito"))).uno("pedidos", "p3")["fechaEntrega"])
        assertEquals(doc.datos, tras(OperacionGuardados.Pedido("p1", false, "2026-12-31", mapOf("estado" to "inventado"))).datos)
    }

    @Test
    fun coleccionables() {
        val l = LecturaColecciones.piezas(doc)
        assertEquals("Base, #4, 1999", l[0].carta)
        assertEquals(listOf("k2", "k1"), LecturaColecciones.ordenar(l, "nombre").map { it.id })
        assertEquals(listOf("k1", "k2"), LecturaColecciones.ordenar(l, "valor").map { it.id })
        assertTrue(LecturaColecciones.categorias(doc)[0].cartas)
        val r = tras(OperacionGuardados.Pieza("k1", false, "", mapOf("estado" to "", "value" to "99,90")), OperacionGuardados.Pieza("n", true, "2026", mapOf("name" to "Vinilo", "category" to "cat_v", "value" to "5")), OperacionGuardados.Pieza("k3", true, "2026", mapOf("name" to "Zelda", "category" to "cat_videojuegos")))
        assertEquals("""{"id":"k1","name":"Dragón","category":"cat_cartas","value":99.9,"carta":{"set":"Base","numero":4,"anio":1999},"mercadoId":7}""", r.uno("collectibles", "k1").toString())
        // En una categoría que no existe no entra; con el primer cambio se guardan las de por defecto.
        assertEquals(listOf("k1", "k2", "k3"), r.valor("collectibles").lista!!.map { it["id"].comoId })
        assertEquals(2, r.valor("collectibleCategories").lista!!.size)
        val c = tras(OperacionGuardados.CategoriaPieza("cat_v", "Vinilos"), OperacionGuardados.CategoriaPieza("cat_x", "cartas"), OperacionGuardados.Pieza("n", true, "2026", mapOf("name" to "Vinilo", "category" to "cat_v")))
        assertEquals(listOf("Cartas", "Videojuegos", "Vinilos"), c.valor("collectibleCategories").lista!!.map { it["name"].texto })
        assertEquals("cat_v", c.uno("collectibles", "n")["category"].texto)
        assertEquals(1, tras(OperacionGuardados.BorrarPieza("k1")).valor("collectibles").lista!!.size)
    }
}
