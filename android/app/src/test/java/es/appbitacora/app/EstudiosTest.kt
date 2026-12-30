package es.appbitacora.app

import es.appbitacora.app.datos.AplicarOperaciones
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.LecturaEstudios
import es.appbitacora.app.datos.LecturaHorario
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionEstudio
import es.appbitacora.app.datos.booleano
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.lista
import es.appbitacora.app.datos.texto
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

class EstudiosTest {
    private val hoy = LocalDate.of(2026, 12, 30)
    private val doc = DocumentoBitacora.desde("""{"studies":{"carrera":{"activa":true},"subjects":[
        {"id":"a1","name":"Historia","color":"x","exams":[{"id":"x1","title":"tema 1","date":"2026-12-01","grade":7.5,"weight":"60"},{"id":"x2","title":"tema 2","date":"2027-01-10","grade":""},{"id":"x3","title":"oral","date":"2026-12-20","grade":""}],
         "assignments":[{"id":"w1","title":"comentario","date":"2027-01-04","time":"17:45","done":false,"classroomId":9},{"id":"w2","title":"mapa","date":"2026-12-10","done":false},{"id":"w3","title":"leer","date":"","done":true,"grade":"6,5","weight":40}]}],
        "schedule":{"lun":[{"time":"09:00","subject":"Historia","endTime":"10:00","aula":"3"},{"time":"11:00","subject":"Lengua"}]}},
        "entries":[{"id":"evt_w1","type":"event","eventType":"otro","title":"Entrega: comentario (Historia)","date":"2027-01-04","time":"17:45","linkedItemId":"w1"}],
        "dayPlanner":{"days":{"2027-01-04":[{"id":"planner_assign_w1","time":"16:00","title":"trabajo pendiente. comentario","done":false,"linkedAssignmentId":"w1"}],
            "2027-01-05":[{"id":"planner_assign_w1","time":"","title":"copia","done":false}]},"backlog":[]}}""")

    private fun tras(d: DocumentoBitacora, op: Operacion): DocumentoBitacora {
        val r = AplicarOperaciones.sobre(d, listOf(op)).first
        assertEquals(r.datos, AplicarOperaciones.sobre(r, listOf(op)).first.datos)
        return r
    }

    private fun DocumentoBitacora.trabajo(id: String) = valor("studies")["subjects"].lista!![0]["assignments"].lista!!.firstOrNull { it["id"].texto == id }
    private fun DocumentoBitacora.tareas(dia: String) = valor("dayPlanner")["days"][dia].lista.orEmpty().filter { it["id"].texto == "planner_assign_w1" }

    @Test
    fun lectura() {
        val a = LecturaEstudios.vista(doc, hoy).single()
        assertEquals(listOf("mapa" to "vencido.", "comentario" to "pendiente.", "tema 2" to "pendiente."), a.pendientes.map { it.titulo to it.estado })
        assertEquals(setOf("calificado, 7.5.", "hecho, sin nota.", "calificado, 6,5."), a.pasados.map { it.estado }.toSet())
        assertEquals("7,1", a.media)
    }

    @Test
    fun marcar() {
        var d = tras(doc, OperacionEstudio.MarcarTrabajo("a1", "w1", true, 5))
        assertEquals(true, d.trabajo("w1")["done"].booleano)
        assertEquals("9", d.trabajo("w1")["classroomId"].toString())
        assertEquals("5", d.tareas("2027-01-04").single()["hechaEn"].toString())
        d = tras(d, OperacionEstudio.MarcarTrabajo("a1", "w1", false, 6))
        assertNull(d.tareas("2027-01-04").single()["hechaEn"])
        // Uno sin tarea en el plan la recupera, el día de su entrega.
        d = tras(d, OperacionEstudio.MarcarTrabajo("a1", "w2", true, 7))
        assertEquals("trabajo pendiente. mapa", d.valor("dayPlanner")["days"]["2026-12-10"].lista!!.single()["title"].texto)
    }

    @Test
    fun editar() {
        var d = tras(doc, OperacionEstudio.Editar("otra", "assignments", "w1", "comentario largo", "2027-01-08", "", "8,25", ""))
        assertEquals("8.25", d.trabajo("w1")["grade"].toString())
        val e = d.valor("entries").lista!!.single()
        assertEquals(listOf("Entrega: comentario largo (Historia)", "2027-01-08", "", "estudios"), listOf("title", "date", "time", "eventType").map { e[it].texto })
        // Una sola tarea, en su día nuevo, con la hora que se puso a mano en el plan.
        assertTrue(d.tareas("2027-01-04").isEmpty() && d.tareas("2027-01-05").isEmpty())
        assertEquals("16:00" to "2027-01-08", d.tareas("2027-01-08").single().let { it["time"].texto to it["fechaLimite"].texto })
        d = tras(d, OperacionEstudio.Editar("a1", "assignments", "w1", "comentario largo", "", "", "", ""))
        assertTrue(d.valor("entries").lista!!.isEmpty() && d.tareas("2027-01-08").isEmpty())
        // Un examen no lleva tarea.
        d = tras(d, OperacionEstudio.Editar("a1", "exams", "x2", "tema 2", "2027-01-11", "10:00", "", "50"))
        assertEquals("evt_x2" to "10:00", d.valor("entries").lista!!.single().let { it["id"].texto to it["time"].texto })
        assertEquals("50", d.valor("studies")["subjects"].lista!![0]["exams"].lista!![1]["weight"].toString())
    }

    @Test
    fun borrar() {
        val d = tras(doc, OperacionEstudio.Borrar("a1", "assignments", "w1"))
        assertNull(d.trabajo("w1"))
        assertTrue(d.valor("entries").lista!!.isEmpty() && d.tareas("2027-01-04").isEmpty() && d.tareas("2027-01-05").isEmpty())
        assertEquals("true", d.valor("studies")["carrera"]["activa"].toString())
    }

    @Test
    fun horario() {
        val historia = OperacionEstudio.SitioClase("lun", "09:00", "Historia")
        var d = tras(doc, OperacionEstudio.GuardarClase(historia, "mar", "12:00", "13:00", "Historia"))
        val h = LecturaHorario.vista(d)
        assertEquals(listOf("Lengua"), h["lun"]!!.map { it.asignatura })
        assertEquals("12:00" to "13:00", h["mar"]!!.single().let { it.hora to it.fin })
        assertEquals("3", d.valor("studies")["schedule"]["mar"].lista!![0]["aula"].texto)
        d = tras(d, OperacionEstudio.GuardarClase(null, "lun", "10:00", "", "Arte"))
        assertEquals(listOf("Arte", "Lengua"), LecturaHorario.vista(d)["lun"]!!.map { it.asignatura })
        // Acabar antes de empezar no se guarda.
        assertEquals(d.datos, tras(d, OperacionEstudio.GuardarClase(null, "lun", "10:00", "09:00", "Física")).datos)
        d = tras(d, OperacionEstudio.QuitarClase(OperacionEstudio.SitioClase("lun", "10:00", "Arte")))
        assertEquals(listOf("Lengua"), LecturaHorario.vista(d)["lun"]!!.map { it.asignatura })
        assertEquals(listOf("Historia", "Lengua"), LecturaHorario.asignaturas(d))
    }

    @Test
    fun huecos() {
        val h = LecturaHorario.vista(doc)
        val (a, b) = h["lun"]!!
        assertEquals("10:00", LecturaHorario.hueco(a, b, 60))
        assertEquals("12:00", LecturaHorario.hueco(b, null, LecturaHorario.duracionTipica(h)))
        assertNull(LecturaHorario.hueco(b, a, 60))
        assertTrue(LecturaHorario.enCurso(a, 599) && !LecturaHorario.enCurso(a, 600) && !LecturaHorario.enCurso(b, 700))
    }
}
