package es.appbitacora.app

import es.appbitacora.app.datos.AplicarOperaciones
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.JsonBitacora
import es.appbitacora.app.datos.LecturaPanorama
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionLista
import es.appbitacora.app.datos.VistaListas
import es.appbitacora.app.datos.comoId
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.lista
import es.appbitacora.app.datos.texto
import kotlinx.serialization.json.JsonArray
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.time.LocalDate

class PanoramaTest {
    // A = [a [b [c [d]]], e]; B = [f]
    private val doc = DocumentoBitacora.desde("""{"listasPanorama":[{"id":"A","titulo":"Casa","color":"menta","raro":1,"tareas":[
        {"id":"a","texto":"cocina","hecha":false,"extra":2,"hijos":[{"id":"b","texto":"horno","hecha":false,"hijos":[{"id":"c","texto":"rejilla","hecha":true,"hechaEn":"x","hijos":[{"id":"d","texto":"tornillo","hecha":false,"hijos":[]}]}]}]},
        {"id":"e","texto":"baño","hecha":true,"hijos":[]}]},{"id":"B","titulo":"","tareas":[{"id":"f","texto":"pan","hecha":false,"hijos":[]},{"id":"a","texto":"repetida","hijos":[]}]}],
        "dayPlanner":{"days":{"2026-12-31":[{"id":"t1","title":"horno","done":false,"listaId":"A","listaTareaId":"b"}]},"backlog":[]}}""")

    private fun tras(vararg ops: Operacion, de: DocumentoBitacora = doc): DocumentoBitacora {
        val r = AplicarOperaciones.sobre(de, ops.toList()).first
        for (op in ops) assertEquals(op, JsonBitacora.decodeFromString(Operacion.serializer(), JsonBitacora.encodeToString(Operacion.serializer(), op)))
        if (ops.size == 1) assertEquals(r.datos, AplicarOperaciones.sobre(r, ops.toList()).first.datos)
        return r
    }

    /// El árbol en una línea: a(b(c(d))),e
    private fun arbol(d: DocumentoBitacora, n: Int = 0): String {
        fun l(x: kotlinx.serialization.json.JsonElement?): String = x.lista.orEmpty().joinToString(",") { t -> t["id"].comoId + l(t["hijos"]).let { if (it.isEmpty()) "" else "($it)" } }
        return l(d.valor("listasPanorama").lista!![n]["tareas"])
    }

    @Test
    fun lectura() {
        val v = VistaListas.desde(doc, "2026-12-31")
        assertEquals(listOf(5 to 2, 1 to 0), v.cajas.map { it.total to it.hechas })
        assertEquals(4, v.pendientes)
        assertEquals(listOf(0, 1, 2, 3, 0), v.cajas[0].filas.map { it.nivel })
        val a = v.cajas[0].filas[0]
        assertEquals(listOf(2, 4), listOf(a.pendientesDebajo, a.altura))
        assertEquals(listOf("b", "c", "d"), a.debajo)
        assertEquals("a", v.cajas[0].filas[4].previa)
        assertEquals(mapOf("b" to ("t1" to false)), v.enHoy)
        val plegada = VistaListas.desde(tras(OperacionLista.Editar("A", "a", plegada = true)), "2026-12-31")
        assertEquals(listOf("a", "e"), plegada.cajas[0].filas.map { it.id })
        assertEquals(5, plegada.cajas[0].total)
        assertEquals(listOf("a", "b"), VistaListas.desde(tras(OperacionLista.Caja("A", ocultarHechas = true)), "2026-12-31").cajas[0].filas.map { it.id })
    }

    @Test
    fun arbol() {
        assertEquals("e,a(b(c(d)))", arbol(tras(OperacionLista.Mover("A", "a", indice = 1))))
        assertEquals("a(b(c(d))),f,e", arbol(tras(OperacionLista.Mover("B", "f", aLista = "A", indice = 1))))
        assertEquals("a(b(c(d)),e)", arbol(tras(OperacionLista.Mover("A", "e", padre = "a"))))
        // Ni dentro de sí misma, ni más de cuatro niveles.
        assertEquals(doc.datos, tras(OperacionLista.Mover("A", "a", padre = "c"), OperacionLista.Mover("A", "e", padre = "d"), OperacionLista.Mover("A", "a", padre = "f", aLista = "B")).datos)
        val a = doc.valor("listasPanorama").lista!![0]["tareas"].lista!!
        val sin = tras(OperacionLista.Borrar("A", "a"))
        assertEquals("e", arbol(sin))
        // En B hay otra «a»: con ella no se repone, sin ella vuelve entera a su sitio.
        val volver = OperacionLista.Anadir("A", JsonArray(listOf(a[0])), indice = 0)
        assertEquals("e", arbol(tras(volver, de = sin)))
        assertEquals("a(b(c(d))),e", arbol(tras(volver, de = tras(OperacionLista.BorrarCaja("B"), de = sin))))
        val quitadas = tras(OperacionLista.QuitarHechas("A"))
        assertEquals("a(b)", arbol(quitadas))
        assertEquals("a(b(c(d))),e", arbol(tras(OperacionLista.Reponer("A", JsonArray(a)), de = quitadas)))
    }

    @Test
    fun marcarYCajas() {
        val r = tras(OperacionLista.Editar("A", "a", hecha = true, conSubtareas = true, cuando = "2026-12-31T10:00:00.000Z"))
        assertEquals("""{"id":"a","texto":"cocina","hecha":true,"extra":2,"hijos":[{"id":"b","texto":"horno","hecha":true,"hijos":[{"id":"c","texto":"rejilla","hecha":true,"hechaEn":"x","hijos":[{"id":"d","texto":"tornillo","hecha":true,"hijos":[],"hechaEn":"2026-12-31T10:00:00.000Z"}]}],"hechaEn":"2026-12-31T10:00:00.000Z"}],"hechaEn":"2026-12-31T10:00:00.000Z"}""",
            r.valor("listasPanorama").lista!![0]["tareas"].lista!![0].toString())
        val c = tras(OperacionLista.Caja("C", true, " Nueva ", "rosa"), OperacionLista.MoverCaja("C", 0), OperacionLista.Caja("A", color = ""))
        assertEquals(listOf("C", "A", "B"), c.valor("listasPanorama").lista!!.map { it["id"].comoId })
        assertEquals("Nueva", c.valor("listasPanorama").lista!![0]["titulo"].texto)
        assertNull(c.valor("listasPanorama").lista!![1]["color"])
        val sin = tras(OperacionLista.BorrarCaja("A"))
        assertEquals(doc.datos, tras(OperacionLista.RestaurarCaja(doc.valor("listasPanorama").lista!![0], 0), de = sin).datos)
        // «a hoy.» no repite la que ya está, y crea la tarea enlazada de la que no.
        assertEquals(doc.datos, tras(OperacionLista.AHoy("A", "b", "t2", "2026-12-31", "x")).datos)
        assertEquals("f", tras(OperacionLista.AHoy("B", "f", "t3", "2026-12-31", "pan")).valor("dayPlanner")["days"]["2026-12-31"].lista!![1]["listaTareaId"].comoId)
    }

    @Test
    fun panorama() {
        val d = DocumentoBitacora.desde("""{"entries":[
            {"id":"planner_done_1","type":"event","calendarLog":true,"completionSchema":1,"plannedDate":"2026-12-30","completedDate":"2026-12-30"},
            {"id":"planner_done_2","type":"event","calendarLog":true,"completionSchema":1,"plannedDate":"2026-12-28","completedDate":"2026-12-31"},
            {"id":"planner_done_3","type":"event","calendarLog":true,"completionSchema":1,"plannedDate":null,"completedDate":"2026-11-02"},
            {"id":"planner_done_4","type":"event","calendarLog":true,"completedDate":"2026-12-29"},
            {"id":"evt_1798000000000_ab","type":"event","date":"2026-12-05"},{"id":"r","type":"event","date":"2026-12-01","repite":{"cada":"semana"}},
            {"id":"v","type":"travel","startDate":"2026-03-01"}],"habits":[{"id":"h1"},{"id":"h2","activo":false}]}""")
        val v = LecturaPanorama.vista(d, LocalDate.of(2026, 12, 31), 1_798_700_000_000)
        assertEquals(12, v.meses.size)
        assertEquals(50, v.meses.last().porcentaje)
        assertNull(v.meses[10].porcentaje)
        assertEquals("2026-11-02", v.desde)
        assertEquals(listOf(3, 6, 1, 1), listOf(v.hechasSemana, v.eventosMes, v.viajes, v.rutinas))
        // 1798000000000 es el 23 de diciembre de 2026.
        assertEquals(9, v.dias)
    }
}
