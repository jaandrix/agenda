package es.appbitacora.app

import es.appbitacora.app.datos.AplicarOperaciones
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.JsonBitacora
import es.appbitacora.app.datos.LecturaProyectos
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionProyecto
import es.appbitacora.app.datos.booleano
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.lista
import es.appbitacora.app.datos.texto
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ProyectosTest {
    private val hoy = "2026-12-31"
    private val doc = DocumentoBitacora.desde("""{"entries":[{"id":"x","type":"event","title":"otra cosa"},
        {"id":"p1","type":"project","title":"Web","status":"En desarrollo","categoryId":"c9","raro":1,"siguienteId":"b","tareas":[{"id":"a","texto":"Uno","estado":"curso","faseId":"f1","z":2},{"id":"b","texto":"Dos","estado":"pendiente","faseId":null},{"id":"c","texto":"Tres","estado":"hecha","faseId":"perdida"}],
          "tasks":[{"text":"Uno","done":false},{"text":"Del conector","done":true}],"fases":[{"id":"f1","nombre":"Base","hecha":false}],"diario":[{"id":"d1","fecha":"2026-12-01","texto":"antes"}],"colina":0.3},
        {"id":"p2","type":"project","title":"Antiguo","status":"Pendiente","tasks":[{"text":"Vieja","done":false}]},
        {"id":"p3","type":"project","title":"Acabado","status":"Completado"}],
        "dayPlanner":{"days":{"$hoy":[{"id":"t1","title":"Web: Uno","done":false,"proyectoId":"p1","proyectoTareaId":"a"},{"id":"t2","title":"de otro","done":false,"proyectoId":"p2","proyectoTareaId":"a"}]},"backlog":[],"otra":7}}""")

    private fun tras(vararg ops: Operacion, d: DocumentoBitacora = doc): DocumentoBitacora {
        val r = AplicarOperaciones.sobre(d, ops.toList()).first
        assertEquals(r.datos, AplicarOperaciones.sobre(r, ops.toList()).first.datos)
        for (op in ops) assertEquals(op, JsonBitacora.decodeFromString(Operacion.serializer(), JsonBitacora.encodeToString(Operacion.serializer(), op)))
        assertEquals("otra cosa", r.valor("entries").lista!![0]["title"].texto)
        return r
    }

    private fun DocumentoBitacora.p(id: String) = valor("entries").lista!!.first { it["id"].texto == id }
    private fun DocumentoBitacora.tarea(id: String, p: String = "p1") = p(p)["tareas"].lista!!.first { it["id"].texto == id }

    @Test
    fun lectura() {
        val l = LecturaProyectos.proyectos(doc, hoy)
        assertEquals(listOf("p2", "p1", "p3"), l.map { it.id })
        val p = l[1]
        assertEquals("En progreso", p.estado)
        assertEquals(listOf("a", "b", "c", "pt_c1"), p.tareas.map { it.id })
        assertEquals(2, p.hechas)
        assertEquals("b", p.siguienteId)
        assertEquals(listOf("a"), p.de("f1").map { it.id })
        assertEquals(listOf("b", "c", "pt_c1"), p.de(null).map { it.id })
        assertEquals(listOf(true, false, false, false), p.tareas.map { it.enHoy })
        assertEquals("probando.", LecturaProyectos.paso(p.colina)?.second)
        assertNull(LecturaProyectos.paso(l[0].colina))
        assertEquals("Vieja", l[0].siguiente?.texto)
    }

    @Test
    fun tareas() {
        val hecha = tras(OperacionProyecto.Tarea("p1", "a", 5, estado = "hecha"))
        assertEquals("hecha", hecha.tarea("a")["estado"].texto)
        assertEquals("2", hecha.tarea("a")["z"].toString())
        assertEquals("1", hecha.p("p1")["raro"].toString())
        assertTrue(hecha.p("p1")["tasks"].lista!!.first { it["text"].texto == "Uno" }["done"].booleano!!)
        // Su tarea del plan va igual; la de otro proyecto con el mismo id, no.
        val plan = hecha.valor("dayPlanner")["days"][hoy].lista!!
        assertEquals(listOf(true, false), plan.map { it["done"].booleano })
        assertEquals("5", plan[0]["hechaEn"].toString())
        assertEquals("7", hecha.valor("dayPlanner")["otra"].toString())
        val suelta = tras(OperacionProyecto.Tarea("p1", "a", 6, estado = "pendiente"), d = hecha)
        assertNull(suelta.valor("dayPlanner")["days"][hoy].lista!![0]["hechaEn"])
        // Hacer el siguiente paso lo suelta; borrarlo, también.
        assertNull(tras(OperacionProyecto.Tarea("p1", "b", 5, estado = "hecha")).p("p1")["siguienteId"])
        assertNull(tras(OperacionProyecto.BorrarTarea("p1", "b")).p("p1")["siguienteId"])

        val e = tras(OperacionProyecto.Tarea("p1", "a", 5, texto = "Primera", fecha = hoy, faseId = "", notas = " n "))
        assertEquals("Primera", e.tarea("a")["texto"].texto)
        assertNull(e.tarea("a")["faseId"].texto)
        assertEquals("n", e.tarea("a")["notas"].texto)
        assertEquals(1, e.p("p1")["tasks"].lista!!.count { it["text"].texto == "Primera" })
        assertTrue(e.p("p1")["tasks"].lista!!.none { it["text"].texto == "Uno" })

        // Las que solo están en `tasks` pasan a `tareas`, y lo borrado no resucita.
        assertEquals(2, tras(OperacionProyecto.AnadirTarea("p2", "n", "Nueva")).p("p2")["tareas"].lista!!.size)
        assertEquals("curso", tras(OperacionProyecto.Tarea("p2", "pt_c0", 5, estado = "curso")).tarea("pt_c0", "p2")["estado"].texto)
        assertEquals(doc.datos, tras(OperacionProyecto.Tarea("p1", "no", 5, estado = "hecha"), OperacionProyecto.Colina("x", "0.5"), OperacionProyecto.AnadirTarea("no", "n", "a")).datos)
    }

    @Test
    fun alPlanDeHoy() {
        val r = tras(OperacionProyecto.AHoy("p1", "b", "planner_1", hoy), OperacionProyecto.AHoy("p1", "b", "planner_2", hoy), OperacionProyecto.AHoy("p1", "a", "planner_3", hoy))
        val nuevas = r.valor("dayPlanner")["days"][hoy].lista!!.filter { it["id"].texto!!.startsWith("planner_") }
        assertEquals(listOf("Web: Dos"), nuevas.map { it["title"].texto })
        assertEquals("curso", r.tarea("b")["estado"].texto)
    }

    @Test
    fun elResto() {
        val n = tras(OperacionProyecto.Crear("p9", " Nuevo ", hoy))
        assertEquals("Nuevo", n.p("p9")["title"].texto)
        assertEquals("c9", n.p("p9")["categoryId"].texto)
        val c = tras(OperacionProyecto.Colina("p2", "0.28"))
        assertEquals("0.28", c.p("p2")["colina"].toString())
        assertEquals("En progreso", c.p("p2")["status"].texto)
        assertEquals("Completado", tras(OperacionProyecto.Colina("p3", "0.28")).p("p3")["status"].texto)
        val f = tras(OperacionProyecto.AnadirFase("p1", "f2", "Final"), OperacionProyecto.Fase("p1", "f2", fecha = hoy, hecha = true), OperacionProyecto.QuitarFase("p1", "f1"))
        assertEquals(listOf("f2"), f.p("p1")["fases"].lista!!.map { it["id"].texto })
        assertNull(f.tarea("a")["faseId"].texto)
        val d = tras(OperacionProyecto.Apuntar("p1", "d2", hoy, "ahora"))
        assertEquals(listOf("d2", "d1"), d.p("p1")["diario"].lista!!.map { it["id"].texto })
        assertEquals(1, tras(OperacionProyecto.QuitarApunte("p1", "d2"), d = d).p("p1")["diario"].lista!!.size)
        val e = tras(OperacionProyecto.Editar("p1", titulo = "Otra", fin = "2027-01-05"), OperacionProyecto.Siguiente("p1", "a")).p("p1")
        assertEquals("Otra", e["title"].texto)
        assertEquals("2027-01-05", e["date"].texto)
        assertEquals("En desarrollo", e["status"].texto)
        assertEquals("a", e["siguienteId"].texto)
    }
}
