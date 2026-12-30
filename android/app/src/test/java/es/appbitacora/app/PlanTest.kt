package es.appbitacora.app

import es.appbitacora.app.datos.AjustesRecurrente
import es.appbitacora.app.datos.AplicarOperaciones
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.JsonBitacora
import es.appbitacora.app.datos.LecturaPlan
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionPendiente
import es.appbitacora.app.datos.OperacionPlan
import es.appbitacora.app.datos.Recurrentes
import es.appbitacora.app.datos.booleano
import es.appbitacora.app.datos.comoId
import es.appbitacora.app.datos.entero
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.lista
import es.appbitacora.app.datos.objeto
import es.appbitacora.app.datos.texto
import kotlinx.serialization.json.JsonElement
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

class PlanTest {
    private val hoy = LocalDate.of(2026, 12, 10)
    private fun doc(json: String) = DocumentoBitacora.desde(json)

    /// Aplica y comprueba, de paso, que aplicarlo otra vez no cambia nada.
    private fun aplicar(d: DocumentoBitacora, vararg ops: Operacion): DocumentoBitacora {
        val (r, _) = AplicarOperaciones.sobre(d, ops.toList())
        return r
    }
    private fun unaVez(d: DocumentoBitacora, op: Operacion): DocumentoBitacora {
        val r = aplicar(d, op)
        assertEquals(r.datos, aplicar(r, op).datos)
        return r
    }
    private fun dia(d: DocumentoBitacora, iso: String): List<JsonElement> = d.valor("dayPlanner")["days"][iso].lista.orEmpty()
    private fun sinDia(d: DocumentoBitacora): List<JsonElement> = d.valor("dayPlanner")["backlog"].lista.orEmpty()

    @Test
    fun crearEnUnDiaYSinDia() {
        var d = doc("""{"userName":"x","dayPlanner":{"days":{},"backlog":[{"id":"vieja","title":"v"}],"minimos":{"x":1}}}""")
        d = unaVez(d, OperacionPlan.CrearTarea("planner_1", "2026-12-10", "llamar", "10:30"))
        d = unaVez(d, OperacionPlan.CrearTarea("backlog_1", null, "ordenar"))
        val t = dia(d, "2026-12-10").single()
        assertEquals("10:30", t["time"].texto)
        assertEquals(false, t["done"].booleano)
        assertEquals(listOf("backlog_1", "vieja"), sinDia(d).map { it["id"].texto })
        assertNull(sinDia(d)[0]["time"])
        assertEquals(1, d.valor("dayPlanner")["minimos"]["x"].entero)
        assertEquals("x", d.valor("userName").texto)
    }

    @Test
    fun moverQuitaElArrastreYLaHoraSinDia() {
        val d = doc("""{"dayPlanner":{"days":{"2026-12-09":[{"id":"a","title":"x","time":"09:00","arrastrado":true,"fechaPrevista":"2026-12-08","raro":7}]},"backlog":[]}}""")
        val manana = unaVez(d, OperacionPlan.MoverTarea("a", "2026-12-11"))
        val t = dia(manana, "2026-12-11").single()
        assertNull(t["arrastrado"]); assertNull(t["fechaPrevista"])
        assertEquals("09:00", t["time"].texto); assertEquals(7, t["raro"].entero)
        assertTrue(dia(manana, "2026-12-09").isEmpty())
        val sin = unaVez(manana, OperacionPlan.MoverTarea("a", null))
        assertNull(sinDia(sin).single()["time"])
        assertEquals("", dia(unaVez(sin, OperacionPlan.MoverTarea("a", "2026-12-12")), "2026-12-12").single()["time"].texto)
    }

    @Test
    fun parcharSoloLoQueCambia() {
        val d = doc("""{"dayPlanner":{"days":{"2026-12-10":[{"id":"a","title":"x","time":"","notes":"n","prioridad":"alta"}]},"backlog":[{"id":"b","title":"y"}]}}""")
        var r = unaVez(d, OperacionPlan.ParcharTarea("a", mapOf("title" to "z", "time" to "08:00", "prioridad" to "")))
        val t = dia(r, "2026-12-10").single()
        assertEquals("z", t["title"].texto); assertEquals("n", t["notes"].texto); assertNull(t["prioridad"])
        r = unaVez(d, OperacionPlan.ParcharTarea("b", mapOf("time" to "08:00", "prioridad" to "media")))
        assertNull(sinDia(r).single()["time"]); assertEquals("media", sinDia(r).single()["prioridad"].texto)
        assertEquals(d.datos, aplicar(d, OperacionPlan.ParcharTarea("noesta", mapOf("title" to "z"))).datos)
    }

    @Test
    fun borrarLimiteYSubtareas() {
        var d = doc("""{"dayPlanner":{"days":{"2026-12-10":[{"id":"a","title":"x"}]},"backlog":[]}}""")
        d = unaVez(d, OperacionPlan.LimiteTarea("a", "2026-12-12", "25:99"))
        assertEquals("2026-12-12", dia(d, "2026-12-10")[0]["fechaLimite"].texto)
        assertNull(dia(d, "2026-12-10")[0]["horaLimite"])
        d = unaVez(d, OperacionPlan.CrearSubtarea("a", "s1", " uno "))
        d = unaVez(d, OperacionPlan.CrearSubtarea("a", "s2", "dos"))
        d = unaVez(d, OperacionPlan.MarcarSubtarea("a", "s1", true))
        d = unaVez(d, OperacionPlan.QuitarSubtarea("a", "s2"))
        val t = LecturaPlan.vista(d, hoy, hoy).tareas.single()
        assertEquals("uno", t.subtareas.single().texto); assertEquals(1, t.subHechas)
        assertEquals("entrega sáb 12" to false, t.plazo(hoy))
        d = unaVez(d, OperacionPlan.LimiteTarea("a", null))
        assertNull(dia(d, "2026-12-10")[0]["fechaLimite"])
        assertTrue(dia(unaVez(d, OperacionPlan.BorrarTarea("a")), "2026-12-10").isEmpty())
    }

    @Test
    fun marcarPropagaAlProyectoYALasListas() {
        val d = doc("""{"dayPlanner":{"days":{"2026-12-10":[{"id":"a","title":"x","proyectoId":"p","proyectoTareaId":"pt"},{"id":"b","title":"y","listaId":"l","listaTareaId":"n2"}]},"backlog":[]},
            "entries":[{"id":"p","type":"project","title":"P","tareas":[{"id":"pt","texto":"x","estado":"pendiente","fase":"f1"}]}],
            "listasPanorama":[{"id":"l","tareas":[{"id":"n1","texto":"madre","hijos":[{"id":"n2","texto":"y"}]}]}]}""")
        val r = aplicar(d, Operacion.MarcarTarea("a", true, 1765360000000), Operacion.MarcarTarea("b", true, 1765360000000))
        val p = r.valor("entries").lista!!.first { it["id"].texto == "p" }
        assertEquals("hecha", p["tareas"].lista!![0]["estado"].texto)
        assertEquals("f1", p["tareas"].lista!![0]["fase"].texto)
        assertEquals(true, p["tasks"].lista!![0]["done"].booleano)
        val hijo = r.valor("listasPanorama").lista!![0]["tareas"].lista!![0]["hijos"].lista!![0]
        assertEquals(true, hijo["hecha"].booleano)
        assertTrue(hijo["hechaEn"].texto!!.endsWith("Z"))
    }

    @Test
    fun hoyArrastraLoNoHechoYRespetaLoApartado() {
        val d = doc("""{"dayPlanner":{"days":{"2026-12-08":[{"id":"v","title":"vieja"},{"id":"h","title":"hecha","done":true}],
            "2026-12-09":[{"id":"m","title":"minimos","apartada":{"desde":"2026-12-09","hasta":"2026-12-09"}}],
            "2026-12-10":[{"id":"t","title":"tarde","time":"17:00"},{"id":"s","title":"baja","prioridad":"baja"},{"id":"q","title":"alta","prioridad":"alta"},
              {"id":"z","title":"apartada","apartada":{"desde":"2026-12-10","hasta":"2026-12-11"}}],
            "2026-12-14":[{"id":"p","title":"plazo","fechaLimite":"2026-12-12"}]},"backlog":[]}}""")
        val v = LecturaPlan.vista(d, hoy, hoy)
        assertEquals(setOf("v", "m", "t", "s", "q"), v.tareas.map { it.id }.toSet())
        assertTrue(v.tareas.first { it.id == "v" }.arrastrada)
        assertFalse(v.tareas.first { it.id == "m" }.arrastrada)
        assertEquals("t", v.tareas.last().id)
        assertTrue(v.tareas.indexOfFirst { it.id == "q" } < v.tareas.indexOfFirst { it.id == "s" })
        assertEquals("p", v.vencenPronto.single().id)
        assertEquals(setOf(LocalDate.of(2026, 12, 8), hoy, LocalDate.of(2026, 12, 14)), LecturaPlan.diasConTareas(d, hoy))
    }

    private fun rec(json: String) = JsonBitacora.parseToJsonElement(json).objeto!!

    @Test
    fun cuandoTocaCadaRecurrente() {
        assertTrue(Recurrentes.tocaHoy(rec("""{"activo":true,"frecuencia":"semanal","diasSemana":[4]}"""), hoy))
        assertFalse(Recurrentes.tocaHoy(rec("""{"activo":false,"frecuencia":"diaria"}"""), hoy))
        assertTrue(Recurrentes.tocaHoy(rec("""{"activo":true,"frecuencia":"mensual","diaMes":31}"""), LocalDate.of(2026, 11, 30)))
        assertFalse(Recurrentes.tocaHoy(rec("""{"activo":true,"frecuencia":"intervalo","intervaloDias":3,"intervaloInicio":"2026-12-08"}"""), hoy))
        val desde = rec("""{"activo":true,"frecuencia":"intervalo","intervaloDias":3,"desdeCompletada":true,"completadas":{"2026-12-05":true}}""")
        assertTrue(Recurrentes.tocaHoy(desde, hoy)); assertEquals("2026-12-08", Recurrentes.atrasadaDesde(desde, hoy))
        val sin = rec("""{"activo":true,"frecuencia":"semanal","diasSemana":[1],"sinAmontonar":true,"completadas":{}}""")
        assertEquals("2026-12-07", Recurrentes.atrasadaDesde(sin, hoy))
        assertFalse(Recurrentes.tocaHoy(rec("""{"activo":true,"frecuencia":"diaria","pausas":[{"desde":"2026-12-10","hasta":"2026-12-10"}]}"""), hoy))
    }

    @Test
    fun marcarYGuardarRecurrentes() {
        var d = doc("""{"recurringTasks":[],"entries":[]}""")
        d = unaVez(d, OperacionPlan.GuardarRecurrente("r", "regar", AjustesRecurrente("semanal", listOf(4, 1)), "2026-12-10"))
        d = unaVez(d, OperacionPlan.MarcarRecurrente("r", "2026-12-10", true, 5))
        assertEquals(true, LecturaPlan.vista(d, hoy, hoy).recurrentes.single().hecha)
        assertEquals("recurring_done_r_2026-12-10", d.valor("entries").lista!!.single()["id"].texto)
        d = unaVez(d, OperacionPlan.GuardarRecurrente("r", "regar todo", AjustesRecurrente("diaria"), "2026-12-11"))
        val r = d.valor("recurringTasks").lista!!.single()
        assertEquals("2026-12-10", r["creada"].texto); assertEquals(true, r["completadas"]["2026-12-10"].booleano)
        d = unaVez(d, OperacionPlan.MarcarRecurrente("r", "2026-12-10", false, 6))
        assertTrue(d.valor("entries").lista!!.isEmpty())
        d = unaVez(d, OperacionPlan.ActivarRecurrente("r", false))
        assertTrue(LecturaPlan.vista(d, hoy, hoy).recurrentes.isEmpty())
        assertEquals("regar todo", LecturaPlan.vista(d, hoy, hoy).enPausa.single().texto)
        d = unaVez(d, OperacionPlan.ActivarRecurrente("r", true))
        assertTrue(LecturaPlan.vista(d, hoy, hoy).enPausa.isEmpty())
        d = unaVez(d, OperacionPlan.BorrarRecurrente("r"))
        assertTrue(d.valor("recurringTasks").lista!!.isEmpty())
    }

    @Test
    fun laColaSeGuardaYSeLeeIgual() {
        val ops: List<Operacion> = listOf(OperacionPlan.CrearTarea("a", null, "x"), OperacionPlan.GuardarRecurrente("r", "y", AjustesRecurrente(), "2026-12-10"),
            OperacionPlan.ParcharTarea("a", mapOf("title" to "z")), Operacion.MarcarTarea("a", true, 3))
        ops.forEach {
            val s = JsonBitacora.encodeToString(OperacionPendiente.serializer(), OperacionPendiente("i", it))
            assertEquals(it, JsonBitacora.decodeFromString(OperacionPendiente.serializer(), s).operacion)
        }
        assertEquals("a", (ops[0] as OperacionPlan.CrearTarea).id.also { assertEquals(it, JsonBitacora.parseToJsonElement("\"a\"").comoId) })
    }
}
