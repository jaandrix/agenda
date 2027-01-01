package es.appbitacora.app

import es.appbitacora.app.datos.NumeroEscrito
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class NumeroEscritoTest {
    @Test
    fun leerYEscribir() {
        assertEquals("1234.50", NumeroEscrito.leer("1.234,50 €")?.toPlainString())
        assertEquals("60000", NumeroEscrito.leer("60.000")?.toPlainString())
        assertEquals("12.5", NumeroEscrito.leer("12.5")?.toPlainString())
        assertEquals("-3.2", NumeroEscrito.leer("-3,2 %")?.toPlainString())
        assertNull(NumeroEscrito.leer("hola"))
        assertNull(NumeroEscrito.leer(""))
        assertEquals("1000", NumeroEscrito.editable(1000.0))
        assertEquals("0,006827", NumeroEscrito.cantidad(0.006827))
        assertEquals("", NumeroEscrito.editable(null))
    }
}
