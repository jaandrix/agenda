package es.appbitacora.app

import es.appbitacora.app.datos.AplicarOperaciones
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.JsonBitacora
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionPendiente
import es.appbitacora.app.datos.booleano
import es.appbitacora.app.datos.comoId
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.lista
import es.appbitacora.app.datos.texto
import kotlinx.serialization.builtins.ListSerializer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.ZonedDateTime

class OperacionesTest {
    private val momento = ZonedDateTime.of(2026, 12, 10, 12, 0, 0, 0, Fechas.madrid).toInstant().toEpochMilli()

    private fun doc(json: String) = DocumentoBitacora.desde(json)

    @Test
    fun marcarUnaTareaDeHoyCambiaSoloSusClaves() {
        val d = doc("""{"userName":"Alejandro","apuntes":{"x":1},"dayPlanner":{"days":{"2026-12-10":[{"id":"planner_1","title":"Pagar a Valle","time":"","notes":"","done":false}]},"backlog":[]},"entries":[]}""")
        val (r, parche) = AplicarOperaciones.sobre(d, listOf(Operacion.MarcarTarea("planner_1", true, momento)))
        assertEquals(setOf("dayPlanner", "entries"), parche.keys)
        val t = r.valor("dayPlanner")["days"]["2026-12-10"].lista!![0]
        assertEquals(true, t["done"].booleano)
        assertEquals(momento.toString(), t["hechaEn"].comoId)
        val marca = r.valor("entries").lista!!.single()
        assertEquals("planner_done_planner_1", marca["id"].texto)
        assertEquals("Completado: Pagar a Valle", marca["title"].texto)
        assertEquals("2026-12-10", marca["plannedDate"].texto)
        assertEquals("android", marca["source"].texto)
        assertEquals("Alejandro", r.valor("userName").texto)
    }

    @Test
    fun esIdempotente() {
        val d = doc("""{"dayPlanner":{"days":{"2026-12-10":[{"id":"a","title":"x","done":false}]},"backlog":[]},"entries":[]}""")
        val op = Operacion.MarcarTarea("a", true, momento)
        val (una, _) = AplicarOperaciones.sobre(d, listOf(op))
        val (dos, parche) = AplicarOperaciones.sobre(una, listOf(op))
        assertEquals(una.datos, dos.datos)
        assertTrue(parche.isEmpty())
    }

    @Test
    fun desmarcarQuitaLaMarcaDelCalendario() {
        val d = doc("""{"dayPlanner":{"days":{"2026-12-10":[{"id":"a","title":"x","done":false}]},"backlog":[]},"entries":[{"id":"otra"}]}""")
        val (r, _) = AplicarOperaciones.sobre(d, listOf(Operacion.MarcarTarea("a", true, momento), Operacion.MarcarTarea("a", false, momento + 1)))
        val t = r.valor("dayPlanner")["days"]["2026-12-10"].lista!![0]
        assertEquals(false, t["done"].booleano)
        assertNull(t["hechaEn"])
        assertEquals(listOf("otra"), r.valor("entries").lista!!.map { it["id"].texto })
    }

    @Test
    fun unaTareaDeUnDiaPasadoSeTraeAHoy() {
        val d = doc("""{"dayPlanner":{"days":{"2026-12-08":[{"id":"a","title":"x","done":false}]},"backlog":[]},"entries":[]}""")
        val (r, _) = AplicarOperaciones.sobre(d, listOf(Operacion.MarcarTarea("a", true, momento)))
        val dias = r.valor("dayPlanner")["days"]
        assertTrue(dias["2026-12-08"].lista!!.isEmpty())
        val t = dias["2026-12-10"].lista!!.single()
        assertEquals(true, t["arrastrado"].booleano)
        assertEquals("2026-12-08", t["fechaPrevista"].texto)
        assertEquals(true, r.valor("entries").lista!!.single()["automaticCarry"].booleano)
    }

    @Test
    fun marcaElTrabajoDeEstudios() {
        val d = doc("""{"dayPlanner":{"days":{"2026-12-10":[{"id":"planner_assign_w","title":"trabajo pendiente. x","done":false,"linkedAssignmentId":"w"}]},"backlog":[]},
            "entries":[],"studies":{"subjects":[{"id":"s","assignments":[{"id":"w","done":false}]}]}}""")
        val (r, parche) = AplicarOperaciones.sobre(d, listOf(Operacion.MarcarTarea("planner_assign_w", true, momento)))
        assertTrue("studies" in parche.keys)
        assertEquals(true, r.valor("studies")["subjects"].lista!![0]["assignments"].lista!![0]["done"].booleano)
    }

    @Test
    fun unaTareaBorradaNoSeResucita() {
        val d = doc("""{"dayPlanner":{"days":{},"backlog":[]},"entries":[]}""")
        val (r, parche) = AplicarOperaciones.sobre(d, listOf(Operacion.MarcarTarea("nada", true, momento)))
        assertTrue(parche.isEmpty())
        assertEquals(d.datos, r.datos)
    }

    @Test
    fun laColaSeGuardaYSeLee() {
        val cola = ListSerializer(OperacionPendiente.serializer())
        val lista = listOf(OperacionPendiente("1", Operacion.MarcarTarea("a", true, 5)))
        val texto = JsonBitacora.encodeToString(cola, lista)
        assertEquals(lista, JsonBitacora.decodeFromString(cola, texto))
        assertFalse(texto.contains("claves"))
    }

    @Test
    fun elDiaLogicoCambiaALasCuatro() {
        val antes = ZonedDateTime.of(2026, 12, 11, 3, 59, 0, 0, Fechas.madrid).toInstant()
        val despues = ZonedDateTime.of(2026, 12, 11, 4, 0, 0, 0, Fechas.madrid).toInstant()
        assertEquals("2026-12-10", Fechas.diaLogico(antes).toString())
        assertEquals("2026-12-11", Fechas.diaLogico(despues).toString())
        assertEquals("2026-12-11", Fechas.dia(antes).toString())
    }
}
