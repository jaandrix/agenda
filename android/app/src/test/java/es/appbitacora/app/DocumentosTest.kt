package es.appbitacora.app

import es.appbitacora.app.datos.AplicarOperaciones
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.JsonBitacora
import es.appbitacora.app.datos.LecturaDocumentos
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionDocumento
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.lista
import es.appbitacora.app.datos.texto
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

class DocumentosTest {
    private val hoy = LocalDate.parse("2026-12-30")
    private val doc = DocumentoBitacora.desde("""{"entries":[{"id":"x","type":"event","title":"otra","archivo":"1700000000000_a_b.pdf"},
        {"id":"d1","type":"document","title":"DNI","date":"2027-01-10","docTipo":"DNI","notes":"","url":"https://x.test","raro":1},
        {"id":"d2","type":"document","title":"a b","date":"","notes":"","carpeta":"Coche","archivo":"1700000000000_a_b.pdf","resumen":"póliza"},
        {"id":"d3","type":"document","title":"otra cosa","date":"","notes":"con nota","carpeta":"coche","archivo":"1700000000000_a_b.pdf"}],
        "financePro":{"transactions":[{"id":"t1","amount":5,"recibo":"1700000000000_a_b.pdf"},{"id":"t2","amount":6}],"y":2}}""")

    private fun tras(vararg ops: Operacion): DocumentoBitacora {
        val r = AplicarOperaciones.sobre(doc, ops.toList()).first
        assertEquals(r.datos, AplicarOperaciones.sobre(r, ops.toList()).first.datos)
        for (op in ops) assertEquals(op, JsonBitacora.decodeFromString(Operacion.serializer(), JsonBitacora.encodeToString(Operacion.serializer(), op)))
        assertEquals("1700000000000_a_b.pdf", r.valor("entries").lista!![0]["archivo"].texto)
        return r
    }

    private fun DocumentoBitacora.ficha(id: String) = valor("entries").lista!!.firstOrNull { it["id"].texto == id }

    @Test
    fun lectura() {
        val l = LecturaDocumentos.fichas(doc)
        assertEquals("d1", l[0].id)
        assertEquals("caduca en 11 días." to true, l[0].estado(hoy))
        assertEquals("sin caducidad." to false, l[1].estado(hoy))
        assertEquals(listOf(true, false, false), l.map { it.aparte })
        assertEquals(listOf("Coche"), LecturaDocumentos.carpetas(l))
        assertEquals("a b", LecturaDocumentos.titulo("1700000000000_a_b.pdf"))
        assertEquals("Poliza_del_coche_2026.pdf", LecturaDocumentos.nombreLimpio("Póliza del coche (2026).PDF"))
        assertEquals("archivo.png", LecturaDocumentos.nombreLimpio("¿?.png"))
        assertEquals("application/pdf", LecturaDocumentos.mime("x.PDF"))
        assertNull(LecturaDocumentos.mime("pagina.html"))
        assertEquals("1,5 MB", LecturaDocumentos.peso(1572864))
    }

    @Test
    fun fichas() {
        val g = tras(OperacionDocumento.Ficha("d1", false, " DNI nuevo ", "", "", "n")).ficha("d1")
        assertEquals("DNI nuevo", g["title"].texto)
        assertEquals("", g["docTipo"].texto)
        assertEquals("1", g["raro"].toString())
        assertEquals("https://x.test", g["url"].texto)
        assertNull(tras(OperacionDocumento.Ficha("no", false, "t", "", "", "")).ficha("no"))
        assertNull(tras(OperacionDocumento.Ficha("n", true, "t", "", "2027-01-01", "")).ficha("n")["docTipo"])
    }

    @Test
    fun elArchivoCambia() {
        val r = tras(OperacionDocumento.Archivo("1700000000000_a_b.pdf", "seguro_coche.pdf"))
        assertEquals("seguro coche", r.ficha("d2")["title"].texto)
        assertEquals("otra cosa", r.ficha("d3")["title"].texto)
        assertEquals("seguro_coche.pdf", r.ficha("d3")["archivo"].texto)
        assertEquals("seguro_coche.pdf", r.valor("financePro")["transactions"].lista!![0]["recibo"].texto)
        assertEquals("2", r.valor("financePro")["y"].toString())
        // Borrado: la ficha que solo hablaba de él sobra; la que tiene notas se queda.
        val b = tras(OperacionDocumento.Archivo("1700000000000_a_b.pdf", ""))
        assertNull(b.ficha("d2"))
        assertTrue(b.ficha("d3") != null && b.ficha("d3")["archivo"] == null)
        assertNull(b.valor("financePro")["transactions"].lista!![0]["recibo"])
    }
}
