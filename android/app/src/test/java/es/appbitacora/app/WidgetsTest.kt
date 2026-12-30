package es.appbitacora.app

import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.widgets.DatosWidget
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.time.LocalDateTime

class WidgetsTest {
    private val doc = DocumentoBitacora.desde("""{"dayPlanner":{"days":{"2026-12-30":[{"id":"a","title":"informe","time":"17:30"},{"id":"b","title":"hecha","time":"09:00","done":true}]},"backlog":[]},
        "entries":[{"id":"x","type":"event","title":"desayuno","date":"2026-12-30","time":"08:00"},{"id":"y","type":"event","title":"cena","date":"2026-12-30","time":"21:00"},
            {"id":"z","type":"event","title":"cine","date":"2027-01-02","time":"19:00"},{"id":"w","type":"event","title":"otra semana","date":"2027-01-05","time":"19:00"}]}""")

    private fun a(t: String) = DatosWidget.de(doc, LocalDateTime.parse(t).atZone(Fechas.madrid))

    @Test
    fun hoy() {
        val d = a("2026-12-30T12:00")
        assertEquals(listOf("informe", "cena"), d.quedan.map { it.titulo })
        assertEquals("cena" to "hoy, 21:00", d.siguiente)
        assertEquals(listOf(28, 29, 30, 31, 1, 2, 3), d.dias.map { it.numero })
        assertEquals("LMMJVSD".lowercase(), d.dias.joinToString("") { it.letra })
        assertEquals(30, d.dias.single { it.hoy }.numero)
    }

    /// A la una de la madrugada aún es el día de antes: la cena ya ha pasado y la tarea sigue ahí.
    @Test
    fun madrugada() {
        val d = a("2026-12-31T01:00")
        assertEquals(listOf("informe"), d.quedan.map { it.titulo })
        assertEquals("cine" to "sábado, 19:00", d.siguiente)
        assertNull(a("2027-01-03T12:00").siguiente)
    }
}
