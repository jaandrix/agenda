package es.appbitacora.app

import es.appbitacora.app.datos.AplicarOperaciones
import es.appbitacora.app.datos.Carta
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.JsonBitacora
import es.appbitacora.app.datos.LecturaNotas
import es.appbitacora.app.datos.LecturaRutinas
import es.appbitacora.app.datos.MotivoCarta
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionNota
import es.appbitacora.app.datos.OperacionPendiente
import es.appbitacora.app.datos.OperacionRutina
import es.appbitacora.app.datos.booleano
import es.appbitacora.app.datos.entero
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.lista
import es.appbitacora.app.datos.texto
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

class RutinasNotasTest {
    private val hoy = LocalDate.of(2026, 12, 10) // jueves
    private fun doc(json: String) = DocumentoBitacora.desde(json)

    /// Aplica y comprueba que repetirlo no cambia nada y que la operación sobrevive a guardarse en la cola.
    private fun una(d: DocumentoBitacora, op: Operacion): DocumentoBitacora {
        val r = AplicarOperaciones.sobre(d, listOf(op)).first
        assertEquals(r.datos, AplicarOperaciones.sobre(r, listOf(op)).first.datos)
        val p = OperacionPendiente("x", op)
        assertEquals(p, JsonBitacora.decodeFromString(OperacionPendiente.serializer(), JsonBitacora.encodeToString(OperacionPendiente.serializer(), p)))
        return r
    }
    private fun h(d: DocumentoBitacora) = d.valor("habits").lista!![0]
    private fun marcadas(vararg dias: String) = dias.joinToString(",") { "\"$it\":true" }

    @Test
    fun marcarConPasosYConservarLoQueNoSeEntiende() {
        var d = doc("""{"habits":[{"id":7,"texto":"estirar","activo":true,"raro":[1],"pasos":["a","b"],"completadas":{"2026-12-09":true}}]}""")
        d = una(d, OperacionRutina.Marcar("7", "2026-12-10", true))
        assertEquals(true, h(d)["completadas"]["2026-12-10"].booleano)
        assertEquals("[0,1]", h(d)["pasosHechos"]["2026-12-10"].toString())
        assertEquals("[1]", h(d)["raro"].toString())
        d = una(d, OperacionRutina.Marcar("7", "2026-12-10", false))
        assertNull(h(d)["completadas"]["2026-12-10"])
        assertNull(h(d)["pasosHechos"]["2026-12-10"])
        assertEquals(true, h(d)["completadas"]["2026-12-09"].booleano)
        assertEquals(d.datos, una(d, OperacionRutina.Marcar("no", "2026-12-10", true)).datos)
    }

    @Test
    fun contarHastaElObjetivo() {
        var d = doc("""{"habits":[{"id":"a","texto":"agua","objetivoDia":3,"unidad":"vasos","completadas":{}}]}""")
        d = una(d, OperacionRutina.Contar("a", "2026-12-10", 2))
        assertEquals("2 de 3 vasos.", LecturaRutinas.vista(d, hoy).rutinas.single().detalle)
        assertNull(h(d)["completadas"]["2026-12-10"])
        d = una(d, OperacionRutina.Contar("a", "2026-12-10", 3))
        assertTrue(LecturaRutinas.vista(d, hoy).rutinas.single().hecha)
        d = una(d, OperacionRutina.Contar("a", "2026-12-10", 0))
        assertNull(h(d)["cuentas"]["2026-12-10"])
        assertFalse(LecturaRutinas.vista(d, hoy).rutinas.single().hecha)
        // Marcada sin cuenta (un día pasado, el conector) vale como cumplida.
        assertEquals(3, LecturaRutinas.vista(una(d, OperacionRutina.Marcar("a", "2026-12-10", true)), hoy).rutinas.single().cuenta)
    }

    @Test
    fun guardarRutinaNoTocaFrecuenciaNiPasos() {
        var d = doc("""{"habits":[{"id":"a","texto":"x","frecuencia":{"tipo":"dias","dias":[1,4]},"pasos":["p"],"objetivoDia":4,"unidad":"km"}]}""")
        d = una(d, OperacionRutina.Guardar("a", " leer ", "noche"))
        assertEquals("leer", h(d)["texto"].texto)
        assertEquals("[1,4]", h(d)["frecuencia"]["dias"].toString())
        assertNull(h(d)["objetivoDia"])
        assertNull(h(d)["unidad"])
        d = una(d, OperacionRutina.Guardar("b", "agua", "", 8, "vasos"))
        val n = d.valor("habits").lista!![1]
        assertEquals("diaria", n["frecuencia"]["tipo"].texto)
        assertEquals(8, n["objetivoDia"].entero)
        assertEquals(true, n["activo"].booleano)
    }

    @Test
    fun rachas() {
        val d = doc("""{"habits":[
          {"id":"diaria","texto":"a","completadas":{${marcadas("2026-12-09", "2026-12-08", "2026-12-06")}}},
          {"id":"pausa","texto":"b","pausas":[{"desde":"2026-12-07","hasta":"2026-12-07"}],"completadas":{${marcadas("2026-12-09", "2026-12-08", "2026-12-06")}}},
          {"id":"dias","texto":"c","frecuencia":{"tipo":"dias","dias":[4]},"completadas":{${marcadas("2026-12-10", "2026-12-03", "2026-11-26")}}},
          {"id":"semana","texto":"d","frecuencia":{"tipo":"semana","veces":2},"completadas":{${marcadas("2026-12-07", "2026-12-08", "2026-12-01", "2026-12-02")}}},
          {"id":"nohoy","texto":"e","frecuencia":{"tipo":"dias","dias":[0]}},
          {"id":"parada","texto":"correr","pausas":[{"desde":"2026-12-10","hasta":"2026-12-12"}]},
          {"id":"vieja","texto":"f","activo":false}]}""")
        val v = LecturaRutinas.vista(d, hoy)
        assertEquals(mapOf("diaria" to 2, "pausa" to 3, "dias" to 3, "semana" to 2), v.rutinas.associate { it.id to it.racha })
        assertEquals(6, v.activas)
        assertEquals(listOf("correr"), v.paradas)
        assertEquals("2 semanas seguidas.", v.rutinas.last().detalle)
        assertEquals(LocalDate.of(2026, 12, 7), v.rutinas[0].semana.first().dia)
    }

    @Test
    fun crearNotas() {
        var d = doc("""{"notes":[{"id":"n0","date":"2026-12-10","content":"primera","x":1}],"apuntes":{"a":1}}""")
        d = una(d, OperacionNota.Crear("n1", "2026-12-10", "segunda", "2026-12-10T10:00:00.000Z"))
        d = una(d, OperacionNota.Crear("n2", null, "suelta", "2026-12-09T10:00:00.000Z"))
        assertEquals(3, d.valor("notes").lista!!.size)
        val f = LecturaNotas.fichas(d, hoy)
        assertEquals(listOf("n2", "n1", "n0"), f.map { it.id })
        assertEquals("2026-12-09", f[0].cambiada)
        assertEquals("11:00", f[1].hora)
        assertEquals(1, d.valor("apuntes")["a"].entero)
    }

    @Test
    fun laCartaCerradaNoEnsenaNiEncuentraSuTexto() {
        var d = doc("""{"notes":[{"id":"c","date":"","suelta":true,"content":"un secreto","createdAt":"2026-12-01T10:00:00.000Z"}]}""")
        d = una(d, OperacionNota.Cerrar("c", "2026-12-24", null, "2026-12-10T10:00:00.000Z"))
        val f = LecturaNotas.fichas(d, hoy).single()
        assertTrue(f.cerrada)
        assertFalse(f.yaSePuede)
        assertEquals("cerrada hasta el 24 de diciembre de 2026.", f.cuerpo)
        assertFalse(f.toString().contains("secreto"))
        assertTrue(LecturaNotas.buscar(listOf(f), "secreto").isEmpty())
        assertTrue(LecturaNotas.fichas(d, LocalDate.of(2026, 12, 24)).single().yaSePuede)
        // Cerrar otra vez una ya cerrada no pierde el texto.
        d = AplicarOperaciones.sobre(d, listOf(OperacionNota.Cerrar("c", "2027-01-01", null, "z"))).first
        d = una(d, OperacionNota.Abrir("c", "2026-12-11T10:00:00.000Z"))
        assertEquals("un secreto", d.valor("notes").lista!![0]["content"].texto)
        assertNull(d.valor("notes").lista!![0]["carta"]["texto"])
        assertFalse(LecturaNotas.fichas(d, hoy).single().cerrada)
    }

    @Test
    fun loQueAbreUnaCarta() {
        val d = doc("""{"studies":{"subjects":[{"name":"Historia","exams":[{"id":"x1","title":"final","grade":"4,9"},{"id":"x2","grade":7}]}]},
          "entries":[{"id":"v1","type":"travel","title":"Roma","startDate":"2026-12-20"},{"id":"v2","type":"travel","startDate":"2026-11-01","endDate":"2026-11-05"},
          {"id":"g1","type":"goal","title":"leer","status":"En progreso"},{"id":"g2","type":"goal","title":"y","status":"Completado"}]}""")
        assertEquals(listOf("cuando apruebe «final de Historia».", "cuando acabe «Roma».", "cuando complete «leer»."), Carta.motivos(d, hoy).map { it.frase })
        fun lista(tipo: String, id: String): Boolean {
            val n = una(doc("""{"notes":[{"id":"n","content":"t"}]}"""), OperacionNota.Cerrar("n", null, MotivoCarta(tipo, id, "z"), "a")).valor("notes").lista!![0]
            return Carta.lista(n as kotlinx.serialization.json.JsonObject, d, hoy)
        }
        assertEquals(listOf(false, true, false, true, false, true), listOf(lista("examen", "x1"), lista("examen", "x2"), lista("viaje", "v1"), lista("viaje", "v2"), lista("objetivo", "g1"), lista("objetivo", "g2")))
    }

    @Test
    fun tituloYBusqueda() {
        val larga = "esta primera línea es bastante más larga de lo que cabe en el título de una ficha"
        val d = doc("""{"notes":[{"id":"1","date":"2026-12-01","content":"$larga\nresto"},{"id":"2","date":"2026-11-01","title":"Canción","text":"de cuna","tags":["música"]},{"id":"3","content":" "}]}""")
        val f = LecturaNotas.fichas(d, hoy)
        assertEquals(2, f.size)
        assertTrue(f[0].titulo.endsWith("…") && f[0].titulo.length <= 61)
        assertTrue(f[0].cuerpo.startsWith("esta primera"))
        assertEquals(listOf("2"), LecturaNotas.buscar(f, "MUSICA cancion").map { it.id })
        assertEquals("noviembre 2026", LecturaNotas.mes("2026-11-01"))
    }
}
