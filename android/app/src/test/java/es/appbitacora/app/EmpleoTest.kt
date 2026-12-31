package es.appbitacora.app

import es.appbitacora.app.datos.AplicarOperaciones
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.JsonBitacora
import es.appbitacora.app.datos.LecturaEmpleo
import es.appbitacora.app.datos.LecturaEtiquetas
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionEmpleo
import es.appbitacora.app.datos.OperacionEtiqueta
import es.appbitacora.app.datos.comoId
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.lista
import es.appbitacora.app.datos.texto
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class EmpleoTest {
    private val doc = DocumentoBitacora.desde("""{"agendaLaboral":{"horario":{"1":{"ini":"08:00","fin":"15:00","raro":1}},"citas":[{"id":"lab_1","fecha":"2027-01-05","ini":"10:00","fin":"","titulo":"revisión","tipo":"reunion","otra":true}],"nuevo":7},
        "entries":[{"id":"w1","type":"work","title":"Taller","company":"Taller","startDate":"2020-01-01","endDate":"2020-01-10","tags":["oficio/madera","viejo"],"documentos":[1]},
            {"id":"w2","type":"work","title":"Tienda","position":"cajera","startDate":"2026-12-30","cotizedDays":null,"salary":1200.5},{"id":"w3","type":"work","company":"Antes","startDate":"2022-01-01","endDate":"2022-02-01","cotizedDays":15},
            {"id":"b1","type":"book","title":"Sierras","tags":["oficio","oficio/madera"]},{"id":"t1","type":"travel","title":"Teruel","tags":["viejo"]}]}""")

    private fun tras(vararg ops: Operacion): DocumentoBitacora {
        val r = AplicarOperaciones.sobre(doc, ops.toList()).first
        assertEquals(r.datos, AplicarOperaciones.sobre(r, ops.toList()).first.datos)
        for (op in ops) assertEquals(op, JsonBitacora.decodeFromString(Operacion.serializer(), JsonBitacora.encodeToString(Operacion.serializer(), op)))
        return r
    }

    private fun DocumentoBitacora.entrada(id: String) = valor("entries").lista!!.first { it["id"].comoId == id }

    @Test
    fun lectura() {
        val v = LecturaEmpleo.vista(doc, "2026-12-31")
        assertTrue(v.enPrincipal)
        assertEquals(mapOf(1 to ("08:00" to "15:00")), v.horario)
        assertEquals(listOf("w2", "w3", "w1"), v.fichas.map { it.id })
        assertEquals(listOf(2, 15, 10), v.fichas.map { it.dias("2026-12-31") })
        assertEquals("1200.5", v.fichas[0]["salary"])
    }

    @Test
    fun agenda() {
        val r = tras(OperacionEmpleo.Horario(mapOf("1" to "09:00|15:00", "2" to "22:00|06:00", "3" to "mal")), OperacionEmpleo.EnPrincipal(false), OperacionEmpleo.Cita("lab_1", false, mapOf("lugar" to " sala 2 ")),
            OperacionEmpleo.Cita("lab_2", true, mapOf("fecha" to "2027-01-06", "tipo" to "turno")), OperacionEmpleo.Cita("lab_3", true, mapOf("fecha" to "2027-01-06", "tipo" to "plazo")))
        assertEquals("""{"horario":{"1":{"ini":"09:00","fin":"15:00","raro":1},"2":{"ini":"22:00","fin":"06:00"}},"citas":[{"id":"lab_1","fecha":"2027-01-05","ini":"10:00","fin":"","titulo":"revisión","tipo":"reunion","otra":true,"lugar":"sala 2"},{"id":"lab_2","fecha":"2027-01-06","ini":"","fin":"","titulo":"","tipo":"turno","lugar":"","notas":""}],"nuevo":7,"enPrincipal":false}""", r.valor("agendaLaboral").toString())
        assertEquals("{}", tras(OperacionEmpleo.Horario(mapOf("1" to ""))).valor("agendaLaboral")["horario"].toString())
        assertEquals(0, tras(OperacionEmpleo.BorrarCita("lab_1")).valor("agendaLaboral")["citas"].lista!!.size)
        // Sin agenda todavía, se crea como la web.
        val nuevo = AplicarOperaciones.sobre(DocumentoBitacora.desde("{}"), listOf(OperacionEmpleo.Horario(mapOf("5" to "09:00|14:00")))).first
        assertEquals("""{"enPrincipal":true,"horario":{"5":{"ini":"09:00","fin":"14:00"}},"citas":[]}""", nuevo.valor("agendaLaboral").toString())
    }

    @Test
    fun fichas() {
        val r = tras(OperacionEmpleo.Ficha("w2", false, mapOf("endDate" to "2027-03-01", "salary" to "1.300,75", "startTime" to "09:00")), OperacionEmpleo.Ficha("n", true, mapOf("company" to "Nueva", "cotizedDays" to "20")))
        val w = r.entrada("w2")
        assertEquals(listOf("Completado", "2026-12-30", "09:00", "cajera"), listOf("status", "date", "schedule", "position").map { w[it].texto })
        assertEquals("1300.75", w["salary"].toString())
        assertEquals(listOf("Nueva", "Trabajo actual", "general", "cat_trabajo"), listOf("title", "status", "cotizationType", "categoryId").map { r.entrada("n")[it].texto })
        assertEquals("20", r.entrada("n")["cotizedDays"].toString())
        assertEquals("[1]", tras(OperacionEmpleo.Ficha("w1", false, mapOf("logros" to "mesa"))).entrada("w1")["documentos"].toString())
        // No toca lo que no es un empleo ni crea uno sin nombre.
        assertEquals(doc.datos, tras(OperacionEmpleo.Ficha("b1", false, mapOf("company" to "x")), OperacionEmpleo.Ficha("z", true, mapOf("position" to "x"))).datos)
    }

    @Test
    fun etiquetas() {
        val l = LecturaEtiquetas.entradas(doc)
        val g = LecturaEtiquetas.grupos(l)
        assertEquals(listOf("oficio", "viejo"), g.map { it.ruta })
        assertEquals(listOf("oficio/madera"), g[0].hijas)
        assertEquals("1 empleo, 1 libro", LecturaEtiquetas.desglose(g[0].entradas))
        assertEquals(listOf("viejo"), LecturaEtiquetas.grupos(l, "VIÉ").map { it.ruta })
        val r = tras(OperacionEtiqueta("oficio/madera", "oficio"), OperacionEtiqueta("viejo", entrada = "t1"))
        assertEquals("""["oficio","viejo"]""", r.entrada("w1")["tags"].toString())
        assertEquals("""["oficio"]""", r.entrada("b1")["tags"].toString())
        assertEquals("[]", r.entrada("t1")["tags"].toString())
        assertEquals(doc.datos, tras(OperacionEtiqueta("viejo", " "), OperacionEtiqueta("nada")).datos)
    }
}
