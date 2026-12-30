package es.appbitacora.app

import es.appbitacora.app.datos.AplicarOperaciones
import es.appbitacora.app.datos.CifraFin
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.JsonBitacora
import es.appbitacora.app.datos.OperacionFinanzas
import es.appbitacora.app.datos.OperacionPendiente
import es.appbitacora.app.datos.comoId
import es.appbitacora.app.datos.entero
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.lista
import es.appbitacora.app.datos.objeto
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

// Las mismas reglas que CambioFinanzas.swift (pruebas/finanzas-ios.mjs).
class FinanzasTest {
    private fun doc(json: String) = DocumentoBitacora.desde(json)
    private fun op(json: String) = OperacionFinanzas(JsonBitacora.parseToJsonElement(json).objeto!!)
    private fun una(d: DocumentoBitacora, o: OperacionFinanzas): DocumentoBitacora {
        val r = AplicarOperaciones.sobre(d, listOf(o)).first
        assertEquals(r.datos, AplicarOperaciones.sobre(r, listOf(o)).first.datos)
        val p = OperacionPendiente("x", o)
        assertEquals(p, JsonBitacora.decodeFromString(OperacionPendiente.serializer(), JsonBitacora.encodeToString(OperacionPendiente.serializer(), p)))
        return r
    }
    private fun movs(d: DocumentoBitacora) = d.valor("financePro")["transactions"].lista!!

    private val base = doc("""{"financePro":{"nada":null,"rules":[1],"viejo":2,"transactions":[
        {"id":1,"date":"2026-12-01","account":"bancos","amount":5,"type":"expense","note":"pan","deLaWeb":true},{"id":"b","date":"2026-12-02","account":"bancos","amount":7.10,"type":"expense"}]},
        "financeProfile":{"cash":1},"entries":[{"id":"e","type":"event"}],"apuntes":{"x":1}}""")

    @Test
    fun cambiaCampoACampoYNoPisaLoDeOtros() {
        val o = op("""{"movimientos":{"anadir":[{"t":{"id":"n","date":"2026-12-03","account":"online","amount":0.1,"type":"income"},"claves":["online|2026-12-03|0.1|"],"veces":[0]}],
            "cambiar":[{"id":"1","poner":{"note":"pan y leche"},"quitar":["type"]}],"quitar":["b"]},
            "pro":{"viejo":null,"rules":[1,2]},"perfil":{"cash":null,"meta":3},"entradas":{"anadir":[{"id":"s"}],"cambiar":[],"quitar":[]}}""")
        // Entretanto, otro dispositivo apuntó «c» y cambió la fecha de «1».
        val nube = doc(base.serializado().replace("\"2026-12-01\"", "\"2026-12-05\"").replace("{\"id\":\"b\"", "{\"id\":\"c\",\"amount\":9},{\"id\":\"b\""))
        val r = una(nube, o)
        assertEquals(listOf("1", "c", "n"), movs(r).map { it["id"].comoId })
        assertEquals("""{"id":1,"date":"2026-12-05","account":"bancos","amount":5,"note":"pan y leche","deLaWeb":true}""", movs(r)[0].toString())
        assertEquals("0.1", movs(r)[2]["amount"].toString())
        assertEquals("[1,2]", r.valor("financePro")["rules"].toString())
        assertEquals("null", r.valor("financePro")["nada"].toString())
        assertNull(r.valor("financePro")["viejo"])
        assertEquals("""{"meta":3}""", r.valor("financeProfile").toString())
        assertEquals(2, r.valor("entries").lista!!.size)
        assertEquals("""{"x":1}""", r.valor("apuntes").toString())
    }

    @Test
    fun noDuplicaLoQueOtroDispositivoYaImporto() {
        val fila = """{"date":"2026-12-04","account":"online","transferTo":"bancos","amount":20,"type":"transfer","bankNote":"recarga"}"""
        val o = op("""{"movimientos":{"anadir":[{"t":${fila.replace("{\"date", "{\"id\":\"mio\",\"date")},"claves":["online|2026-12-04|20|recarga","bancos|2026-12-04|20|recarga"],"veces":[0,0]}],"cambiar":[],"quitar":[]},
            "pro":{},"perfil":{},"entradas":{"anadir":[],"cambiar":[],"quitar":[]}}""")
        assertEquals(3, movs(una(base, o)).size)
        val conLaSuya = una(base, op("""{"movimientos":{"anadir":[{"t":{"id":"suyo","date":"2026-12-04","account":"bancos","amount":20,"bankNote":"recarga"}}]}}"""))
        assertEquals(listOf("1", "b", "suyo"), movs(una(conLaSuya, o)).map { it["id"].comoId })
    }

    @Test
    fun loUnidoAUnoBorradoEntraComoDelBanco() {
        val o = op("""{"movimientos":{"cambiar":[{"id":"zz","poner":{"conciliado":true},"quitar":[],"siFalta":{"id":"zz","date":"2026-12-06","account":"bancos","amount":3,"bankNote":"bar","conciliado":true}},{"id":"yy","poner":{"note":"x"}}]}}""")
        assertEquals(listOf("1", "b", "zz"), movs(una(base, o)).map { it["id"].comoId })
        assertEquals(emptyMap<String, Any>(), AplicarOperaciones.sobre(base, listOf(op("{}"))).second)
    }

    @Test
    fun unNumeroEnteroSeLeeIgualEnTodosLosAndroid() {
        val v = JsonBitacora.parseToJsonElement("""{"a":3,"b":"15","c":99999999999,"d":null}""")
        assertEquals(listOf(3, 15, null, null), listOf("a", "b", "c", "d").map { v[it].entero })
    }

    @Test
    fun lasCifrasSeEscribenComoEnLaWeb() {
        fun t(v: Double, signo: Boolean = false) = CifraFin.texto(v, signo).replace('\u00a0', ' ')
        assertEquals(listOf("1234,50 €", "12.345,60 €", "−0,05 €", "+3,00 €", "0,00 €"), listOf(t(1234.5), t(12345.6), t(-0.05), t(3.0, true), t(0.0, true)))
        assertEquals("−12,5 %", CifraFin.porcentaje(-12.5, true).replace('\u00a0', ' '))
    }
}
