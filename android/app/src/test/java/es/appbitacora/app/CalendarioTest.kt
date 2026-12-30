package es.appbitacora.app

import es.appbitacora.app.datos.Apartados
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.LecturaCalendario
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate
import java.time.YearMonth

class CalendarioTest {
    private fun mes(json: String, a: Int, m: Int) = LecturaCalendario.mes(DocumentoBitacora.desde("""{"entries":[$json]}"""), YearMonth.of(a, m))
    private fun dias(json: String, a: Int, m: Int) = mes(json, a, m).keys.map { it.dayOfMonth }.sorted()

    @Test
    fun losQueSeRepiten() {
        assertEquals(listOf(3, 10, 24, 31), dias("""{"id":"a","type":"event","title":"x","date":"2026-12-03","repite":{"cada":"semana","salvo":["2026-12-17"]}}""", 2026, 12))
        assertEquals(listOf(28), dias("""{"id":"a","type":"event","title":"x","date":"2026-01-31","repite":{"cada":"mes"}}""", 2027, 2))
        assertEquals(listOf(1, 2), dias("""{"id":"a","type":"event","title":"x","date":"2026-11-20","repite":{"cada":"dia","hasta":"2026-12-02"}}""", 2026, 12))
        assertEquals("a@2026-12-10", mes("""{"id":"a","type":"event","title":"x","date":"2026-12-03","repite":{"cada":"semana"}}""", 2026, 12)[LocalDate.of(2026, 12, 10)]!![0].id)
    }

    @Test
    fun viajesDeVariosDiasYBisiestos() {
        val viaje = """{"id":"v","type":"travel","title":"Lisboa","startDate":"2026-11-29","endDate":"2026-12-02"}"""
        assertEquals(listOf(29, 30), dias(viaje, 2026, 11))
        assertEquals(listOf(1, 2), dias(viaje, 2026, 12))
        assertEquals(listOf(28), dias("""{"id":"b","type":"birthday","title":"Ana","birthDate":"2000-02-29"}""", 2027, 2))
        assertEquals(listOf(29), dias("""{"id":"b","type":"birthday","title":"Ana","birthDate":"2000-02-29"}""", 2028, 2))
    }

    @Test
    fun pagosVigentes() {
        val m = mes("""{"id":"s","type":"subscription","title":"Música","amount":10.99,"renewalDay":31}""", 2026, 11)
        val e = m[LocalDate.of(2026, 11, 30)]!!.single()
        assertEquals("pago: Música", e.titulo); assertEquals("10,99\u00a0€", e.meta)
        assertTrue(dias("""{"id":"s","type":"subscription","title":"x","amount":1,"renewalDay":5,"bajas":[{"desde":"2026-11-01"}]}""", 2026, 11).isEmpty())
        val anual = """{"id":"s","type":"fixed_expense","title":"seguro","cobro":{"cada":12,"mes":"2025-12","dia":4,"importe":300}}"""
        assertEquals(listOf(4), dias(anual, 2026, 12)); assertTrue(dias(anual, 2026, 11).isEmpty())
    }

    @Test
    fun trabajoConSuHorario() {
        val d = DocumentoBitacora.desde("""{"entries":[{"id":"w","type":"work","title":"e","company":"Acme","startDate":"2026-01-01"}],
            "agendaLaboral":{"horario":{"1":{"ini":"08:00","fin":"15:00"}},"citas":[{"id":"lab_1","fecha":"2026-12-09","ini":"10:00","tipo":"reunion"}]}}""")
        val m = LecturaCalendario.mes(d, YearMonth.of(2026, 12))
        assertEquals("de 08:00 a 15:00", m[LocalDate.of(2026, 12, 7)]!!.single().meta)
        assertNull(m[LocalDate.of(2026, 12, 8)])
        assertEquals("reunión", m[LocalDate.of(2026, 12, 9)]!!.single().titulo)
    }

    @Test
    fun apartadosSegunElPerfil() {
        val d = DocumentoBitacora.desde("""{"apartadosConfig":{"perfil":"trabajador","opcionales":{"compra":true}},"entries":[]}""")
        val vistas = Apartados.visibles(d).flatMap { it.second }.map { it.vista }
        assertTrue("compra" in vistas); assertTrue("work" in vistas)
        assertFalse("studies" in vistas); assertFalse("collectibles" in vistas)
    }
}
