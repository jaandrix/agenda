package es.appbitacora.app

import es.appbitacora.app.datos.AplicarOperaciones
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.JsonBitacora
import es.appbitacora.app.datos.LecturaConexiones
import es.appbitacora.app.datos.LecturaProfesorado
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionProfesorado
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.lista
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

class ProfesoradoTest {
    private val hoy = LocalDate.of(2026, 12, 30)
    private val doc = DocumentoBitacora.desde("""{"profesorado":{"nuevo":1,"curso":{"fin":"2027-01-05","ini":"x"},"festivos":["2027-01-01"],"nombresFestivos":{"2027-01-01":"año nuevo"},"notasDia":{"c1|2026-12-28":"bien","c1|2026-12-29":"mejor","c2|2026-12-29":"otra"},
        "clases":[{"id":"c1","nombre":"1º ESO A","materia":"Lengua","raro":true,"alumnos":[{"id":"a2","nombre":"Zoe"},{"id":"a1","nombre":"Ana"}],"deberes":[{"id":"d1","titulo":"redacción","entrega":"2027-01-04","extra":2,"entregados":{"a1":true}}]},{"id":"c2","nombre":"2º B","dias":[1,3],"color":"#123456"}],
        "sesiones":[{"id":"s1","claseId":"c1","fecha":"2026-12-28","titulo":"uno","hecha":true},{"id":"s2","claseId":"c1","fecha":"2026-12-29","titulo":"dos","hecha":false,"otra":[1]},{"id":"s3","claseId":"c1","fecha":"2026-12-29","titulo":"tres","hecha":false,"descartada":true},
            {"id":"s4","claseId":"c1","fecha":"2026-12-31","titulo":"aviso","hecha":null},{"id":"s5","claseId":"c1","fecha":"2027-01-04","titulo":"cuatro","hecha":false},{"id":"s6","claseId":"borrada","fecha":"2026-12-01","titulo":"x","hecha":false}]}}""")

    private fun tras(vararg ops: Operacion): DocumentoBitacora {
        val r = AplicarOperaciones.sobre(doc, ops.toList()).first
        assertEquals(r.datos, AplicarOperaciones.sobre(r, ops.toList()).first.datos)
        for (op in ops) assertEquals(op, JsonBitacora.decodeFromString(Operacion.serializer(), JsonBitacora.encodeToString(Operacion.serializer(), op)))
        return r
    }

    @Test
    fun lectura() {
        val v = LecturaProfesorado.vista(doc)
        val c1 = v.clase("c1")!!
        val c2 = v.clase("c2")!!
        assertEquals(listOf("Ana", "Zoe"), c1.alumnos.map { it.nombre })
        assertEquals("#e07a3f", c1.color)
        assertEquals("#123456", c2.color)
        assertTrue(v.esLectivo(c1, hoy))
        assertFalse(v.esLectivo(c1, LocalDate.of(2027, 1, 1)))
        assertFalse(v.esLectivo(c1, LocalDate.of(2027, 1, 2)))
        assertTrue(v.esLectivo(c2, hoy))
        assertFalse(v.esLectivo(c2, hoy.plusDays(1)))
        assertEquals(listOf("s2"), v.pendientes("$hoy").map { it.id })
        assertEquals(listOf("2026-12-29", "2026-12-28"), v.notas("c1").map { it.first })
        // 30 y 31 de diciembre, 4 y 5 de enero.
        val a = v.avance(c1, hoy)
        assertEquals(listOf(1, 3, 1, 2, 4), listOf(a.dadas, a.total, a.atrasadas, a.porDar, a.clases))
        assertEquals(33, a.porcentaje)
        assertEquals("1 tarea por detrás.", a.estado)
        assertEquals("al día.", v.avance(c2, hoy).estado)
    }

    @Test
    fun escrituras() {
        val r = tras(OperacionProfesorado.Hecha("s2", true), OperacionProfesorado.Hecha("s3", true), OperacionProfesorado.Nota("c1", "2026-12-28", " "), OperacionProfesorado.Nota("c1", "2026-12-30", " faltó Ana "),
            OperacionProfesorado.Entregado("c1", "d1", "a1", false), OperacionProfesorado.Entregado("c1", "d1", "a2", true))
        val v = LecturaProfesorado.vista(r)
        assertEquals(listOf(true, false), v.sesiones("c1", "2026-12-29").let { l -> listOf(l.all { it.hecha == true }, l.any { it.descartada }) })
        assertNull(v.nota("c1", "2026-12-28"))
        assertEquals("faltó Ana", v.nota("c1", "2026-12-30"))
        assertEquals(setOf("a2"), v.clase("c1")!!.deberes[0].entregados)
        val p = r.valor("profesorado")
        assertEquals("1", p["nuevo"].toString())
        assertEquals("[1]", p["sesiones"].lista!![1]["otra"].toString())
        assertEquals("true", p["clases"].lista!![0]["raro"].toString())
        assertEquals("2", p["clases"].lista!![0]["deberes"].lista!![0]["extra"].toString())
        // Lo que ya no existe no cambia nada.
        assertEquals(doc.datos, tras(OperacionProfesorado.Hecha("zz", true), OperacionProfesorado.Nota("zz", "2026-12-30", "x"), OperacionProfesorado.Entregado("c1", "zz", "a1", true)).datos)
    }

    @Test
    fun conexiones() {
        val d = DocumentoBitacora.desde("""{"studies":{"subjects":[{"id":"q","name":"Química.","exams":[{}],"assignments":[]}]},"entries":[
            {"id":"v","type":"travel","title":"Roma","startDate":"2026-05-01","endDate":"2026-05-04","companions":"Marta y Leo, ab","notes":"ver [[Cena rara]] y /quim"},
            {"id":"e1","type":"event","title":"Cena rara","date":"2026-05-02","place":"Casa Lola","tags":["ocio/cenas"]},
            {"id":"e2","type":"event","title":"⚽ Zaragoza vs Huesca","date":"2026-03-01","notes":"con MARTA","place":"casa lola"},
            {"id":"e3","type":"event","title":"Teruel - Zaragoza","date":"2026-02-01","eventType":"futbol"},
            {"id":"e4","type":"event","title":"comer - cenar","date":"2026-02-02"},
            {"id":"e5","type":"event","title":"examen quimica","date":"2026-06-01"}]}""")
        val c = LecturaConexiones.centros(d).associateBy { it.id }
        assertEquals(setOf("viaje:v", "equipo:zaragoza", "persona:marta", "etiqueta:ocio/cenas", "asignatura:q", "lugar:casa lola", "enlace:v"), c.keys)
        assertEquals(listOf("e1"), c["viaje:v"]!!.cosas.map { it.id })
        assertEquals("1 a 4 may 2026", c["viaje:v"]!!.sub)
        assertEquals(listOf("e3", "e2"), c["equipo:zaragoza"]!!.cosas.map { it.id })
        assertEquals(listOf("e2", "v"), c["persona:marta"]!!.cosas.map { it.id })
        assertEquals("1 examen, 0 trabajos", c["asignatura:q"]!!.sub)
        assertEquals(listOf("e5"), c["asignatura:q"]!!.cosas.map { it.id })
        assertEquals(listOf("e1", "e5"), c["enlace:v"]!!.cosas.map { it.id })
        assertEquals("28 abr a 2 may 2026", LecturaConexiones.rango("2026-04-28", "2026-05-02"))
    }
}
