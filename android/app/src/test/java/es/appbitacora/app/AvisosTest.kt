package es.appbitacora.app

import es.appbitacora.app.datos.AplicarOperaciones
import es.appbitacora.app.datos.AvisosDeseados
import es.appbitacora.app.datos.Cumple
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionAjuste
import es.appbitacora.app.datos.OperacionPlan
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.lista
import es.appbitacora.app.datos.texto
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate
import java.time.LocalDateTime

class AvisosTest {
    private fun ms(s: String) = AvisosDeseados.ms(LocalDateTime.parse(s))
    private fun tras(d: DocumentoBitacora, op: Operacion): DocumentoBitacora {
        val r = AplicarOperaciones.sobre(d, listOf(op)).first
        assertEquals(r.datos, AplicarOperaciones.sobre(r, listOf(op)).first.datos)
        return r
    }

    @Test
    fun tareas() {
        var d = DocumentoBitacora.desde("""{"dayPlanner":{"days":{"2026-12-30":[
            {"id":"a","title":"a","time":"18:00","recordatorio":{"tipo":"hora"}},{"id":"b","title":"b","time":"18:00","done":true,"recordatorio":{"tipo":"hora"}},
            {"id":"c","title":"c","time":"","recordatorio":{"tipo":"hora"}},{"id":"p","title":"p","time":"09:00","recordatorio":{"tipo":"hora"}}]},
            "backlog":[{"id":"e","title":"e"}]}}""")
        d = tras(d, OperacionPlan.Recordatorio("e", "fecha", "2026-12-31T08:05"))
        val l = AvisosDeseados.de(d, ms("2026-12-30T12:00"), false)
        assertEquals(listOf("recordatorio-a" to ms("2026-12-30T18:00"), "recordatorio-e" to ms("2026-12-31T08:05")), l.map { it.id to it.cuandoMs })
        assertEquals(listOf("a las 18:00.", "recordatorio de bitácora."), l.map { it.cuerpo })
        d = tras(d, OperacionPlan.Recordatorio("e", null))
        assertNull(d.valor("dayPlanner")["backlog"].lista!![0]["recordatorio"])
    }

    @Test
    fun eventos() {
        val d = DocumentoBitacora.desde("""{"entries":[
            {"id":"a","type":"event","title":"cena","date":"2026-12-30","time":"21:00","place":"casa"},
            {"id":"b","type":"event","title":"vuelo","date":"2027-01-10","time":"08:00","avisos":[0,1440,10080]},
            {"id":"c","type":"event","title":"callado","date":"2026-12-30","time":"21:00","sinAviso":true},
            {"id":"n","type":"event","title":"sin hora","date":"2026-12-30","time":""},
            {"id":"m","type":"birthday","title":"Marta","birthDate":"1990-12-31","time":"10:00"},
            {"id":"s","type":"event","title":"coro","date":"2026-12-01","time":"19:00","repite":{"cada":"semana"}}]}""")
        val ahora = ms("2026-12-30T12:00")
        val l = AvisosDeseados.de(d, ahora, true)
        assertEquals(listOf("evento-a-2026-12-30"), l.filter { it.titulo == "cena" }.map { it.id })
        assertEquals("a las 21:00, casa.", l.first { it.titulo == "cena" }.cuerpo)
        assertEquals(listOf(ms("2027-01-03T08:00") to "en una semana, a las 08:00.", ms("2027-01-09T08:00") to "mañana, a las 08:00.", ms("2027-01-10T08:00") to "empieza ahora, a las 08:00."),
            l.filter { it.titulo == "vuelo" }.map { it.cuandoMs to it.cuerpo })
        assertEquals(listOf("evento-s@2027-01-05-2027-01-05", "evento-s@2027-01-12-2027-01-12", "evento-s@2027-01-19-2027-01-19", "evento-s@2027-01-26-2027-01-26"),
            l.filter { it.titulo == "coro" }.map { it.id })
        assertTrue(l.none { it.titulo in listOf("callado", "sin hora") || "Marta" in it.titulo })
        assertTrue(AvisosDeseados.de(d, ahora, false).isEmpty())
        assertTrue(AvisosDeseados.de(tras(d, OperacionAjuste.AvisoAutomatico("eventos", false)), ahora, true).isEmpty())
    }

    /// El día antes de un cambio de hora, «un día antes» sigue siendo a la misma hora de reloj.
    @Test
    fun cambioDeHora() {
        val d = DocumentoBitacora.desde("""{"entries":[{"id":"a","type":"event","title":"x","date":"2027-03-28","time":"12:00","avisos":[1440]}]}""")
        assertEquals(ms("2027-03-27T12:00"), AvisosDeseados.de(d, ms("2027-03-20T12:00"), true).single().cuandoMs)
    }

    @Test
    fun cumples() {
        var d = DocumentoBitacora.desde("""{"entries":[{"id":"m","type":"birthday","title":"Marta","birthDate":"1996-02-29","regaloAviso":2026,"notes":""}]}""")
        val hoy = LocalDate.of(2026, 12, 30)
        assertEquals(LocalDate.of(2027, 2, 28), Cumple.leer(d, hoy).single().proximo(hoy))
        d = tras(d, OperacionAjuste.FichaCumple("n", " Berta ", "2026-12-30", true, "té"))
        assertEquals(listOf("Berta" to null, "Marta" to 1996), Cumple.leer(d, hoy).map { it.nombre to it.anio })
        assertEquals("2000-12-30", d.valor("entries").lista!![1]["birthDate"].texto)
        d = tras(d, OperacionAjuste.FichaCumple("m", "Marta R.", "1996-02-29", false, "libros"))
        assertEquals("2026", d.valor("entries").lista!![0]["regaloAviso"].toString())
        assertEquals("Marta R.", d.valor("entries").lista!![0]["firstName"].texto)
    }

    @Test
    fun apartadosYPerfil() {
        var d = DocumentoBitacora.desde("""{"apartadosConfig":{"panorama":["hoy"],"opcionales":{"links":true}},"preferenciasAvisos":{"otra":1}}""")
        d = tras(tras(d, OperacionAjuste.Perfil("estudiante")), OperacionAjuste.PonerApartado("links", false))
        d = tras(d, OperacionAjuste.PonerApartado("calendar", false))
        assertEquals("""{"panorama":["hoy"],"opcionales":{"links":false},"perfil":"estudiante"}""", d.valor("apartadosConfig").toString())
        d = tras(d, OperacionAjuste.AvisoAutomatico("ritmo", false))
        assertEquals("""{"otra":1,"ritmo":false}""", d.valor("preferenciasAvisos").toString())
        assertEquals("""{"otra":1}""", tras(d, OperacionAjuste.AvisoAutomatico("ritmo", true)).valor("preferenciasAvisos").toString())
    }
}
