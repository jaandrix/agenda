package es.appbitacora.app

import es.appbitacora.app.datos.AplicarOperaciones
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.JsonBitacora
import es.appbitacora.app.datos.LecturaDespensa
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionApunte
import es.appbitacora.app.datos.OperacionDespensa
import es.appbitacora.app.datos.SeccionesCompra
import es.appbitacora.app.datos.booleano
import es.appbitacora.app.datos.decimal
import es.appbitacora.app.datos.entero
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.lista
import es.appbitacora.app.datos.texto
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class DespensaTest {
    private val doc = DocumentoBitacora.desde("""{"entries":[],"listaCompra":{"actual":"l1","futuro":{"x":1},"frecuentes":{"leche":3,"pan":5},"aprendido":{"quinoa":"despensa"},
        "listas":[{"id":"l1","nombre":"Casa","color":"y","items":[{"id":"i1","texto":"Leche","cantidad":"2","precio":1.15,"hecho":false,"marca":"z"},{"id":"i2","texto":"Tomates","cantidad":"","precio":null,"hecho":true},{"id":"i3","texto":"Quinoa","hecho":false}]},{"id":"l2","nombre":"Pueblo","items":[]}],
        "historial":[{"id":"h1","fecha":"2026-12-01","tienda":"Súper","total":20.5,"fuente":"ticket","items":[{"texto":"a"}],"sinComprar":["b"]}],
        "recetas":[{"id":"r1","nombre":"Tortilla","raciones":null,"ingredientes":[{"texto":"Huevos","cantidad":"6","nota":"camperos"},{"texto":"Patatas","cantidad":"1 kg"},{"texto":"leche","cantidad":""}],"pasos":"1. pelar\n2. freír","notas":"","creada":"2026-01-01"}],
        "plan":{"2026-12-30":[{"id":"p1","momento":"cena","nombre":"Tortilla","recetaId":"r1","ingredientes":[{"texto":"viejo","cantidad":""}],"descongelar":"pan"}]}}}""")

    private fun tras(d: DocumentoBitacora, vararg ops: Operacion): DocumentoBitacora {
        val r = AplicarOperaciones.sobre(d, ops.toList()).first
        assertEquals(r.datos, AplicarOperaciones.sobre(r, ops.toList()).first.datos)
        // También tienen que sobrevivir a la cola en disco.
        for (op in ops) assertEquals(op, JsonBitacora.decodeFromString(Operacion.serializer(), JsonBitacora.encodeToString(Operacion.serializer(), op)))
        assertEquals("1", r.valor("listaCompra")["futuro"]["x"].toString())
        return r
    }

    private fun DocumentoBitacora.items(l: Int = 0) = valor("listaCompra")["listas"].lista!![l]["items"].lista!!

    @Test
    fun secciones() {
        val casos = mapOf("2 tomates" to "fruta", "Tomate frito" to "despensa", "caldo de pollo" to "despensa", "Leche de avena" to "despensa", "patatas de jamón" to "aperitivo",
            "Champú" to "higiene", "papel higiénico" to "limpieza", "pizza" to "congelado", "cosa rara" to "otros", "Pan" to "pan")
        for ((t, s) in casos) assertEquals(t, s, SeccionesCompra.deducir(t))
        assertEquals("tomat frito", SeccionesCompra.clave("3 kg Tomates frito"))
        assertEquals(SeccionesCompra.clave("Limón"), SeccionesCompra.clave("limones"))
    }

    @Test
    fun lectura() {
        val v = LecturaDespensa.vista(doc)
        assertEquals(listOf("lacteo", "despensa"), LecturaDespensa.secciones(v.lista!!).map { it.first })
        assertEquals("1.15", v.lista!!.estimado.toPlainString())
        assertEquals(listOf("pan", "leche"), v.frecuentes)
        assertEquals("1. pelar\n2. freír", v.recetas[0].pasos)
        // Con receta manda la receta, no la copia vieja del plato.
        assertEquals(listOf("Huevos", "Patatas", "leche"), v.plan["2026-12-30"]!![0].ingredientes.map { it.texto })
        val falta = LecturaDespensa.faltaDelPlan(v, listOf("2026-12-30"))
        assertEquals(listOf("Tortilla (6)", "Tortilla (1 kg)"), falta.map { it.second })
        assertEquals(1, LecturaDespensa.coste(v.recetas[0], v.listas)!!.conPrecio)
    }

    @Test
    fun productos() {
        var d = tras(doc, OperacionDespensa.Marcar("l1", "i1", true))
        assertEquals("z", d.items()[0]["marca"].texto)
        assertTrue(d.items()[0]["hecho"].booleano!!)
        assertEquals(doc.datos, tras(doc, OperacionDespensa.Marcar("l1", "ya-no", true)).datos)

        d = tras(doc, OperacionDespensa.Editar("l1", "i1", "Leche", "3", "congelado", "1,255"))
        assertEquals("1.26", d.items()[0]["precio"].decimal!!.toPlainString())
        assertEquals("congelado", LecturaDespensa.vista(d).lista!!.items[0].seccion)
        d = tras(d, OperacionDespensa.Editar("l1", "i1", "Leche", "3", "lacteo", ""))
        assertNull(d.valor("listaCompra")["aprendido"]["leche"])

        val item = LecturaDespensa.vista(doc).lista!!.items[0]
        d = tras(doc, OperacionDespensa.Quitar("l1", "i1"))
        assertEquals(2, d.items().size)
        assertEquals(doc.datos, tras(d, OperacionDespensa.Reponer("l1", item.crudo, 0)).datos)
    }

    @Test
    fun listas() {
        var d = tras(doc, OperacionDespensa.BorrarLista("l1"))
        assertEquals("l2", d.valor("listaCompra")["actual"].texto)
        assertEquals(d.datos, tras(d, OperacionDespensa.BorrarLista("l2")).datos)
        d = tras(doc, OperacionDespensa.Lista("l1", " Piso "))
        assertEquals("y", d.valor("listaCompra")["listas"].lista!![0]["color"].texto)
        // Sin ninguna lista, lo primero que se añade crea «Casa».
        val vacio = DocumentoBitacora.desde("""{"listaCompra":{"listas":[],"actual":null,"futuro":{"x":1}}}""")
        assertEquals("Casa", LecturaDespensa.vista(tras(vacio, OperacionDespensa.Editar("n", "c", "Sal", "", "despensa", ""))).lista!!.nombre)
        assertEquals("Casa", LecturaDespensa.vista(AplicarOperaciones.sobre(vacio, listOf(OperacionApunte.AnadirCompra("n", listOf("sal"), listOf("c")))).first).lista!!.nombre)
    }

    @Test
    fun terminar() {
        val d = tras(doc, OperacionDespensa.Terminar("l1", "cmpr_1", "2026-12-30", "Mercado", "12,3"))
        val lc = d.valor("listaCompra")
        assertEquals(listOf("i1", "i3"), d.items().map { it["id"].texto })
        assertEquals(1, lc["frecuentes"]["tomates"].entero)
        val c = lc["historial"].lista!!.last()
        assertEquals("12.3", c["total"].toString())
        assertEquals("fruta", c["items"].lista!![0]["seccion"].texto)
        assertEquals(setOf("listaCompra", "entries"), d.datos.keys)
    }

    @Test
    fun recetas() {
        val r = LecturaDespensa.vista(doc).recetas[0]
        val ings = r.ingredientes.joinToString("\n") { it.linea }
        // Cambiar solo el nombre no toca ni los pasos ni lo que no entiende de cada ingrediente.
        var d = tras(doc, OperacionDespensa.GuardarReceta("r1", "tortilla de patatas", 4, ings, r.pasos, "", "x"))
        val o = d.valor("listaCompra")["recetas"].lista!![0]
        assertEquals("camperos", o["ingredientes"].lista!![0]["nota"].texto)
        assertEquals("1. pelar\n2. freír", o["pasos"].texto)
        assertEquals("2026-01-01", o["creada"].texto)

        d = tras(doc, OperacionDespensa.ALaLista("l1", r.ingredientes.mapIndexed { n, i -> OperacionDespensa.ParaLista("n$n", i.texto, "Tortilla (${i.cantidad})") }))
        // «leche» ya estaba: solo se anota.
        assertEquals(5, d.items().size)
        assertEquals("Tortilla ()", d.items()[0]["recetas"].lista!![0].texto)
        // Los pasos que guardó el iPhone, como lista, también se leen.
        val lista = DocumentoBitacora.desde("""{"listaCompra":{"recetas":[{"id":"r","nombre":"a","pasos":["uno","dos"]}]}}""")
        assertEquals("uno\ndos", LecturaDespensa.vista(lista).recetas[0].pasos)
    }

    @Test
    fun platos() {
        var d = tras(doc, OperacionDespensa.GuardarPlato("2026-12-31", "p1", "comida", "tortilla", null, "6 Huevos"))
        val plan = d.valor("listaCompra")["plan"]
        assertNull(plan["2026-12-30"])
        val p = plan["2026-12-31"].lista!![0]
        assertEquals("pan", p["descongelar"].texto)
        assertNull(p["recetaId"])
        assertEquals("Huevos", p["ingredientes"].lista!![0]["texto"].texto)
        d = tras(d, OperacionDespensa.BorrarPlato("p1"))
        assertNull(d.valor("listaCompra")["plan"]["2026-12-31"])
    }
}
