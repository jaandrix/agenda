package es.appbitacora.app

import es.appbitacora.app.datos.AplicarOperaciones
import es.appbitacora.app.datos.Bandeja
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.JsonBitacora
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionBandeja
import es.appbitacora.app.datos.comoId
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.lista
import es.appbitacora.app.datos.objeto
import es.appbitacora.app.datos.texto
import kotlinx.serialization.json.JsonElement
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class BandejaTest {
    private val doc = DocumentoBitacora.desde("""{"raro":1,"registroConector":[{"id":"ia_viejo","resumen":"algo","deshacer":{"parche":{"notes":{}}},"origen":"auto"}],
        "dayPlanner":{"days":{"2026-12-31":[{"id":"t1","title":"uno","time":"10:00","done":true,"otra":7},{"id":"t2","title":"dos","time":"11:00","done":false}]},"backlog":[{"id":"b1","title":"suelta"}]},
        "entries":[{"id":"e1","type":"event","title":"concierto","date":"2027-01-09","nuevo":[1]},{"id":"planner_done_t1","type":"event","calendarLog":true}],
        "notes":[{"id":"n1","date":"2026-12-30","content":"hola"}],"habits":[{"id":"h1","texto":"leer","activo":true,"completadas":{"2026-12-30":true}}],"recurringTasks":[],"links":[],"pedidos":[],
        "financePro":{"x":1,"accounts":{"bancos":{"name":"Banco"}},"transactions":[{"id":"m1","amount":12.5},{"id":"m2","amount":3}]}}""")

    private fun aplicar(id: String, op: String) = OperacionBandeja.Aplicar("ia_$id", JsonBitacora.parseToJsonElement(op).objeto!!, "auto", "2026-12-31T10:00:00.000Z", "2026-12-31", 1798711200000)

    private fun tras(vararg ops: Operacion, de: DocumentoBitacora = doc): DocumentoBitacora {
        val r = AplicarOperaciones.sobre(de, ops.toList()).first
        assertEquals(r.datos, AplicarOperaciones.sobre(r, ops.toList()).first.datos)
        for (op in ops) assertEquals(op, JsonBitacora.decodeFromString(Operacion.serializer(), JsonBitacora.encodeToString(Operacion.serializer(), op)))
        return r
    }

    private fun sinDiasVacios(x: JsonElement?): Any? = x["days"].objeto?.let { d -> d.filterValues { it.lista!!.isNotEmpty() } to x["backlog"] } ?: x

    /// Aplicar y deshacer deja los datos como estaban, salvo el historial.
    private fun idaYVuelta(id: String, op: String): DocumentoBitacora {
        val r = tras(aplicar(id, op))
        assertFalse(op, Bandeja.fallida("ia_$id", r))
        val l = Bandeja.registro(r).first()
        assertEquals("ia_$id", l.ref)
        assertTrue(op, l.sePuedeDeshacer)
        val v = tras(OperacionBandeja.Deshacer("ia_$id"), de = r)
        assertTrue(Bandeja.registro(v).first().deshecho)
        for (k in listOf("entries", "dayPlanner", "notes", "habits", "recurringTasks", "links", "pedidos", "financePro", "raro")) assertEquals("$k de $op", sinDiasVacios(doc.valor(k)), sinDiasVacios(v.valor(k)))
        return r
    }

    @Test
    fun aplicaYDeshace() {
        var r = idaYVuelta("1", """{"tipo":"evento","titulo":"cena · amigos","fecha":"2027-01-02","hora":"21:00"}""")
        assertEquals("evento «cena, amigos» el 2027-01-02 a las 21:00.", Bandeja.registro(r).first().resumen)
        assertEquals("evento «cena, amigos» el 2 de enero a las 21:00.", Bandeja.conFechas(Bandeja.registro(r).first().resumen, "2026-12-31"))
        r = idaYVuelta("2", """{"tipo":"movimiento","type":"expense","fecha":"2026-12-31","cuenta":"bancos","importe":4.2,"concepto":"pan"}""")
        val m = r.valor("financePro")["transactions"].lista!!.last()
        assertEquals("4.2", m["amount"].toString())
        assertEquals("true", m["needsReview"].toString())
        assertEquals("gasto de 4,20\u00a0€, pan (2026-12-31).", Bandeja.registro(r).first().resumen)
        idaYVuelta("3", """{"tipo":"borrar","coleccion":"movimiento","id":"m1","resumen":"doce"}""")
        r = idaYVuelta("4", """{"tipo":"nota","fecha":"2026-12-30","titulo":"idea","texto":"adiós"}""")
        assertEquals("hola\n\nidea\nadiós", r.valor("notes").lista!![0]["content"].texto)
        idaYVuelta("6", """{"tipo":"habito","accion":"pausar","id":"h1","activo":false}""")
        idaYVuelta("7", """{"tipo":"habito","accion":"crear","texto":"andar","datos":{"objetivoDia":3}}""")
        idaYVuelta("8", """{"tipo":"enlace","titulo":"web","url":"https://a.test"}""")
        r = idaYVuelta("9", """{"tipo":"entrada_crear","entryType":"travel","datos":{"title":"Roma","date":"2027-03-01","sinValidar":true}}""")
        assertEquals("""{"categoryId":"cat_viaje","tags":[],"title":"Roma","date":"2027-03-01","id":"ia_9","type":"travel"}""", r.valor("entries").lista!!.last().toString())
        r = idaYVuelta("10", """{"tipo":"editar_tarea","id":"t2","resumen":"dos","cambios":{"fecha":"2027-01-03","hora":"09:00","fechaLimite":"2027-01-05"}}""")
        assertEquals("2027-01-05", r.valor("dayPlanner")["days"]["2027-01-03"].lista!![0]["fechaLimite"].texto)
        idaYVuelta("11", """{"tipo":"borrar","coleccion":"evento","id":"e1","resumen":"concierto"}""")
        r = idaYVuelta("12", """{"tipo":"correo","asunto":"factura","de":"alguien","extracto":"hola"}""")
        assertEquals(listOf("ia_12", "b1"), r.valor("dayPlanner")["backlog"].lista!!.map { it["id"].comoId })
    }

    @Test
    fun loDemas() {
        // Una nota que no existía se crea y, al deshacer, se va.
        val n = tras(aplicar("1", """{"tipo":"nota","texto":"sola"}"""))
        assertEquals(2, n.valor("notes").lista!!.size)
        assertEquals(doc.valor("notes"), tras(OperacionBandeja.Deshacer("ia_1"), de = n).valor("notes"))
        // Borrar una hecha se lleva su marca del calendario.
        val b = tras(aplicar("2", """{"tipo":"borrar","coleccion":"tarea","id":"t1","resumen":"uno"}"""))
        assertEquals(listOf("e1"), b.valor("entries").lista!!.map { it["id"].comoId })
        assertEquals(doc.valor("dayPlanner"), tras(OperacionBandeja.Deshacer("ia_2"), de = b).valor("dayPlanner"))
        // Entrada con QR y un pedido repetido.
        val q = tras(aplicar("3", """{"tipo":"entrada","eventoId":"e1","qr":"ABC"}"""), aplicar("4", """{"tipo":"entrada","eventoId":"e1","qr":"ABC"}"""))
        assertEquals(1, q.valor("entries").lista!![0]["entradas"].lista!!.size)
        assertTrue(Bandeja.fallida("ia_4", q))
        // Lo que ya no está queda dicho y no cambia nada más.
        val f = tras(aplicar("5", """{"tipo":"borrar","coleccion":"evento","id":"zz","resumen":"nada"}"""))
        assertTrue(Bandeja.fallida("ia_5", f))
        assertEquals(doc.valor("entries"), f.valor("entries"))
        // Descartada, ya no se aplica.
        val d = tras(OperacionBandeja.Descartar("ia_6", "evento", "nuevo evento: «x»", "c"), aplicar("6", """{"tipo":"evento","titulo":"x","fecha":"2027-01-01"}"""))
        assertEquals(doc.valor("entries"), d.valor("entries"))
        assertEquals("descartado", Bandeja.registro(d).first().origen)
        assertTrue(Bandeja.registro(doc)[0].seDeshaceEnLaWeb)
    }

    @Test
    fun quienEspera() {
        fun op(t: String) = JsonBitacora.parseToJsonElement(t).objeto!!
        assertTrue(Bandeja.espera(op("""{"tipo":"movimiento"}""")))
        assertTrue(Bandeja.espera(op("""{"tipo":"loquesea"}""")))
        assertTrue(Bandeja.espera(op("""{"tipo":"plato","accion":"quitar"}""")))
        assertTrue(Bandeja.espera(op("""{"tipo":"tarea","espera":true}""")))
        assertFalse(Bandeja.espera(op("""{"tipo":"tarea"}""")))
        assertFalse(Bandeja.sabeAplicar(op("""{"tipo":"movimiento","clase":"ahorro","type":"expense","importe":3}""")))
        assertFalse(Bandeja.sabeAplicar(op("""{"tipo":"editar_tarea","cambios":{"loNuevo":1}}""")))
        assertFalse(Bandeja.sabeAplicar(op("""{"tipo":"entrada_crear","entryType":"subscription"}""")))
        assertEquals("nuevo gasto", Bandeja.describir(op("""{"tipo":"movimiento","type":"expense","importe":3}""")).tipo)
    }
}
