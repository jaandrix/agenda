package es.appbitacora.app

import es.appbitacora.app.datos.BorradorPlan
import es.appbitacora.app.datos.CasillaPlan
import es.appbitacora.app.datos.JsonBitacora
import es.appbitacora.app.datos.booleano
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.lista
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PresupuestoTest {
    @Test
    fun losImportesSeLeenComoSeEscriben() {
        fun n(t: String) = BorradorPlan.importe(t)?.toPlainString()
        assertEquals("1200.00", n("1.200")); assertEquals("1200.50", n("1.200,5")); assertEquals("12.50", n("12.50")); assertEquals("0.30", n(",3"))
        assertNull(n("1,2,3")); assertNull(n("-4")); assertNull(n(""))
    }

    @Test
    fun elBorradorVuelveComoVino() {
        val b = BorradorPlan.de(JsonBitacora.parseToJsonElement("""{"salary":1500,"contributions":0,"heredado":false,"autoQuitadas":{"fijos":true},"allocations":[
            {"id":"a","label":"comida","amount":250.5,"categoryId":"cat_comida"},{"id":"b","label":"suscripciones","amount":30,"categoryId":"","auto":"suscripciones"}]}"""))
        assertEquals("1500", b.sueldo); assertEquals("", b.aportaciones); assertEquals("250,50", b.casillas[0].importe)
        val j = JsonBitacora.parseToJsonElement(b.con(b.casillas[1].copy(importe = "40", limiteManual = true)).json())
        assertEquals("1500", j["salary"].toString()); assertEquals("0", j["contributions"].toString()); assertEquals(true, j["autoQuitadas"]["fijos"].booleano)
        assertEquals("250.5", j["allocations"].lista!![0]["amount"].toString()); assertNull(j["allocations"].lista!![0]["auto"])
        assertEquals("40", j["allocations"].lista!![1]["amount"].toString()); assertEquals(true, j["allocations"].lista!![1]["limiteManual"].booleano)
        assertEquals(listOf("b"), b.sin("a").casillas.map { it.id })
        assertTrue(b.vale)
        assertFalse(b.copy(casillas = listOf(CasillaPlan("c", importe = "1,2,3"))).vale)
    }
}
