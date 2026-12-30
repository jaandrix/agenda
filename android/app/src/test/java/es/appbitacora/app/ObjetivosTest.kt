package es.appbitacora.app

import es.appbitacora.app.datos.AplicarOperaciones
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.JsonBitacora
import es.appbitacora.app.datos.LecturaObjetivos
import es.appbitacora.app.datos.MedidaObjetivo
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionObjetivo
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.lista
import es.appbitacora.app.datos.texto
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

class ObjetivosTest {
    private val hoy = "2026-12-30"
    private val doc = DocumentoBitacora.desde("""{"entries":[{"id":"x","type":"event","title":"otra cosa"},
        {"id":"g1","type":"goal","title":"Correr","term":"medium","status":"Pendiente","goalType":"numeric","currentValue":2.5,"targetValue":10,"unit":"km","mandala":{"pilares":[]},"raro":1},
        {"id":"g2","type":"goal","title":"Estantería","term":"short","status":"Pendiente","milestones":[{"text":"Comprar","done":false,"z":1},{"text":"Montar","done":true}]},
        {"id":"g3","type":"goal","title":"Leer","term":"long","status":"Completado","completadoEn":"2026-12-01","goalType":"numeric","currentValue":4,"targetValue":4,"auto":{"fuente":"libros","desde":"2026-01-01"}},
        {"id":"g4","type":"goal","title":"Ahorrar","term":"long","fijado":true,"goalType":"numeric","targetValue":1000,"auto":{"fuente":"ahorro"}}]}""")

    private fun tras(vararg ops: Operacion, d: DocumentoBitacora = doc): DocumentoBitacora {
        val r = AplicarOperaciones.sobre(d, ops.toList()).first
        assertEquals(r.datos, AplicarOperaciones.sobre(r, ops.toList()).first.datos)
        for (op in ops) assertEquals(op, JsonBitacora.decodeFromString(Operacion.serializer(), JsonBitacora.encodeToString(Operacion.serializer(), op)))
        assertEquals("otra cosa", r.valor("entries").lista!![0]["title"].texto)
        return r
    }

    private fun DocumentoBitacora.meta(id: String) = valor("entries").lista!!.first { it["id"].texto == id }

    @Test
    fun lectura() {
        val l = LecturaObjetivos.objetivos(doc, listOf(MedidaObjetivo("g4", dinero = true, grupo = "dinero", avance = "250 de 1000 €.", pct = 25)))
        assertEquals(listOf(25, 50, 100, 25), l.map { it.avance })
        assertEquals("2,5 de 10 km.", l[0].frase(false))
        assertEquals("1 de 2 hitos.", l[1].frase(false))
        assertEquals("250 de 1000 €.", l[3].frase(false))
        assertEquals("cifras ocultas.", l[3].frase(true))
        assertEquals("cifras ocultas.", LecturaObjetivos.objetivos(doc)[3].frase(true))
        assertEquals("conseguido el 1 dic.", l[2].tiempo(LocalDate.parse(hoy)))
        assertEquals("g4", LecturaObjetivos.principal(l)?.id)
        assertEquals("g2", LecturaObjetivos.principal(l.filter { !it.fijado })?.id)
        assertEquals(listOf("g3"), LecturaObjetivos.cumplidos(l).map { it.id })
    }

    @Test
    fun hitosYProgreso() {
        val hecho = tras(OperacionObjetivo.Hito("g2", "comprar", true, hoy))
        assertEquals("Completado", hecho.meta("g2")["status"].texto)
        assertEquals(hoy, hecho.meta("g2")["completadoEn"].texto)
        assertEquals("1", hecho.meta("g2")["milestones"].lista!![0]["z"].toString())
        // Al soltar uno se abre; añadir otro no toca el estado, y repetido no se duplica.
        val suelto = tras(OperacionObjetivo.Hito("g2", "Montar", false, hoy), d = hecho)
        assertEquals("En progreso", suelto.meta("g2")["status"].texto)
        assertNull(suelto.meta("g2")["completadoEn"])
        val mas = tras(OperacionObjetivo.Hito("g2", "Pintar", false, hoy, true), OperacionObjetivo.Hito("g2", "montar", false, hoy, true), d = hecho)
        assertEquals(3, mas.meta("g2")["milestones"].lista!!.size)
        assertEquals("Completado", mas.meta("g2")["status"].texto)
        assertEquals(1, tras(OperacionObjetivo.QuitarHito("g2", "Montar")).meta("g2")["milestones"].lista!!.size)

        val medio = tras(OperacionObjetivo.Progreso("g1", "7,25", hoy)).meta("g1")
        assertEquals("7.25", medio["currentValue"].toString())
        assertEquals("En progreso", medio["status"].texto)
        assertEquals("1", medio["raro"].toString())
        assertEquals("Completado", tras(OperacionObjetivo.Progreso("g1", "10", hoy)).meta("g1")["status"].texto)
        // Lo automático no se apunta a mano, ni lo que no es un objetivo.
        assertEquals(doc.datos, tras(OperacionObjetivo.Progreso("g4", "5", hoy), OperacionObjetivo.Hito("x", "a", true, hoy)).datos)
    }

    @Test
    fun camposDelMotor() {
        val cambio = JsonBitacora.parseToJsonElement("""{"poner":{"title":"Andar","fijado":true,"mandala":null,"type":"event"},"quitar":["unit","raro"]}""")
        val g = tras(OperacionObjetivo.campos("g1", cambio)!!).meta("g1")
        assertEquals("Andar", g["title"].texto)
        assertEquals("goal", g["type"].texto)
        assertNull(g["unit"])
        assertEquals("1", g["raro"].toString())
        assertNull(OperacionObjetivo.campos("g1", JsonBitacora.parseToJsonElement("""{"poner":{},"quitar":[]}""")))
        // Uno borrado no resucita; uno nuevo sí se crea, una vez.
        assertFalse(tras(OperacionObjetivo.campos("no", cambio)!!).valor("entries").lista!!.any { it["id"].texto == "no" })
        val nuevo = tras(OperacionObjetivo.campos("n", JsonBitacora.parseToJsonElement("""{"poner":{"title":"Nuevo","date":"$hoy","tags":[]},"quitar":[]}"""), nuevo = true)!!)
        assertEquals(1, nuevo.valor("entries").lista!!.count { it["id"].texto == "n" })
        assertTrue(nuevo.meta("n")["tags"].lista!!.isEmpty())
    }
}
