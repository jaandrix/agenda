package es.appbitacora.app

import es.appbitacora.app.datos.AplicarOperaciones
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.EntradaQR
import es.appbitacora.app.datos.EventoAEditar
import es.appbitacora.app.datos.JsonBitacora
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionEvento
import es.appbitacora.app.datos.OperacionPendiente
import es.appbitacora.app.datos.Repeticion
import es.appbitacora.app.datos.VistaEventos
import es.appbitacora.app.datos.comoId
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.lista
import es.appbitacora.app.datos.objeto
import es.appbitacora.app.datos.texto
import es.appbitacora.app.pantallas.eventos.LectorQR
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

class EventosTest {
    private fun doc(entradas: String) = DocumentoBitacora.desde("""{"entries":[$entradas]}""")

    /// Aplicar una vez y dos da lo mismo, y la cola la guarda y la lee igual.
    private fun tras(d: DocumentoBitacora, ops: List<Operacion>): DocumentoBitacora {
        val r = AplicarOperaciones.sobre(d, ops).first
        assertEquals(r.datos, AplicarOperaciones.sobre(r, ops).first.datos)
        ops.forEach { val p = OperacionPendiente("x", it); assertEquals(p, JsonBitacora.decodeFromString(OperacionPendiente.serializer(), JsonBitacora.encodeToString(OperacionPendiente.serializer(), p))) }
        return r
    }
    private fun tras(d: DocumentoBitacora, op: Operacion) = tras(d, listOf(op))
    private fun e(d: DocumentoBitacora, id: String) = d.valor("entries").lista!!.firstOrNull { it["id"].comoId == id }.objeto
    private fun dia(s: String) = LocalDate.parse(s)
    private val serie = """{"id":"s","type":"event","title":"inglés","date":"2026-12-03","time":"18:00","personas":["ana"],"repite":{"cada":"semana","rara":1}}"""

    @Test
    fun crearYCambiarSoloLoTocado() {
        val ed = EventoAEditar("n", true, dia("2026-12-30"), null, doc(""))
        var d = tras(doc(""), ed.operaciones(ed.inicial.copy(titulo = " cena ", hora = "21:00", fin = "23:00", categoria = "social")))
        assertEquals("""{"id":"n","type":"event","eventType":"social","categoryId":"cat_evento","date":"2026-12-30","time":"21:00","title":"cena","place":"","notes":"","endTime":"23:00"}""", e(d, "n").toString())
        // Mientras se edita, la web cambia el lugar: se queda.
        val otro = EventoAEditar("n", false, dia("2026-12-30"), null, d)
        assertTrue(otro.operaciones(otro.inicial).isEmpty())
        val ops = otro.operaciones(otro.inicial.copy(titulo = "cena larga", hora = null))
        d = tras(tras(d, OperacionEvento.Parchar("n", mapOf("place" to "casa"))), ops)
        assertEquals("casa", e(d, "n")!!["place"].texto); assertEquals("cena larga", e(d, "n")!!["title"].texto)
        assertEquals("", e(d, "n")!!["time"].texto); assertNull(e(d, "n")!!["endTime"])
    }

    @Test
    fun repetirAvisarYDejarDeRepetir() {
        val base = doc("""{"id":"a","type":"event","title":"x","date":"2026-12-30","time":"10:00"}""")
        val ed = EventoAEditar("a", false, dia("2026-12-30"), null, base)
        // Miércoles 30: una serie de lunes empieza el lunes siguiente.
        var d = tras(base, ed.operaciones(ed.inicial.copy(cada = "semana", dias = setOf(1), avisos = setOf(1440, 0))))
        assertEquals("""{"cada":"semana","dias":[1]}""", e(d, "a")!!["repite"].toString())
        assertEquals("2027-01-04", e(d, "a")!!["date"].texto); assertEquals("[0,1440]", e(d, "a")!!["avisos"].toString())
        d = tras(d, OperacionEvento.Serie("a", avisos = emptyList()))
        assertEquals("true", e(d, "a")!!["sinAviso"].toString()); assertNull(e(d, "a")!!["avisos"])
        d = tras(d, OperacionEvento.Serie("a", quitarRegla = true, avisos = listOf(60)))
        assertNull(e(d, "a")!!["repite"]); assertNull(e(d, "a")!!["sinAviso"]); assertNull(e(d, "a")!!["avisos"])
    }

    @Test
    fun soloEseDiaDeUnaSerie() {
        val d0 = doc(serie)
        val ed = EventoAEditar("n", false, dia("2026-12-10"), "s", d0)
        assertEquals("", ed.inicial.cada); assertEquals(dia("2026-12-10"), ed.inicial.dia)
        val d = tras(d0, ed.operaciones(ed.inicial.copy(hora = "19:30")))
        assertEquals("""{"cada":"semana","rara":1,"salvo":["2026-12-10"]}""", e(d, "s")!!["repite"].toString())
        val n = e(d, "n")!!
        assertEquals("19:30", n["time"].texto); assertEquals("s", n["serieId"].texto); assertEquals("2026-12-10", n["date"].texto)
        assertEquals("""["ana"]""", n["personas"].toString()); assertNull(n["repite"])
        assertEquals("inglés", n["title"].texto)
        assertTrue(tras(d, OperacionEvento.BorrarSerie("s")).valor("entries").lista!!.isEmpty())
    }

    @Test
    fun soltarElPrimerDiaMueveLaSerie() {
        val d = tras(doc(serie), OperacionEvento.Soltar("s", "2026-12-03"))
        assertEquals("2026-12-10", e(d, "s")!!["date"].texto); assertEquals("[4]", e(d, "s")!!["repite"]["dias"].toString())
        // Del 31 de enero pasa al 28 de febrero, pero marzo sigue siendo el 31.
        val m = tras(doc("""{"id":"m","type":"event","title":"x","date":"2026-01-31","repite":{"cada":"mes"}}"""), OperacionEvento.Soltar("m", "2026-01-31"))
        assertEquals("2026-02-28", e(m, "m")!!["date"].texto)
        assertEquals(listOf(dia("2026-03-31")), Repeticion.entre(e(m, "m")!!, dia("2026-03-01"), 1))
        val fin = doc("""{"id":"u","type":"event","title":"x","date":"2026-01-31","repite":{"cada":"dia","hasta":"2026-01-31"}}""")
        assertNull(e(tras(fin, OperacionEvento.Soltar("u", "2026-01-31")), "u"))
    }

    @Test
    fun textosYLista() {
        val x = doc("""{"id":"s","type":"event","title":"x","date":"2026-12-01","repite":{"cada":"semana","dias":[0,2,4],"hasta":"2027-05-03"}}""")
        assertEquals("cada martes, jueves y domingo, hasta el 3 de mayo de 2027", Repeticion.texto(e(x, "s")!!))
        assertEquals("a la hora, un día antes, 45 min antes", Repeticion.textoAvisos(listOf(0, 1440, 45)))
        val v = VistaEventos.desde(doc("""$serie,{"id":"p","type":"event","title":"p","date":"2026-12-01"},{"id":"planner_done_1","type":"event","date":"2026-12-31","calendarLog":true},
            {"id":"f","type":"event","title":"f","date":"2026-12-30","time":"20:00"}"""), dia("2026-12-30"))
        assertEquals(listOf("f", "s@2026-12-31"), v.proximos.map { it.evento.id }); assertEquals("s", v.proximos[1].evento.idGuardado)
        assertEquals(listOf("p"), v.pasados.map { it.evento.id })
    }

    @Test
    fun entradasConQR() {
        var d = tras(doc("""{"id":"a","type":"event","title":"x","date":"2026-12-30","entradas":[{"id":"1","qrB64":"AP8B","etiqueta":"grada"}]}"""), OperacionEvento.AnadirQR("a", "2", "HTTPS://X/ñ"))
        d = tras(d, OperacionEvento.AnadirQR("a", "3", "HTTPS://X/ñ"))
        val l = EntradaQR.de(e(d, "a"))
        assertEquals(listOf("1", "2"), l.map { it.id }); assertEquals(listOf<Byte>(0, -1, 1), l[0].datos.toList())
        // Lo que se dibuja se vuelve a leer igual.
        val m = LectorQR.matriz(l[1].datos)!!
        val lado = (m.width + 8) * 4
        val puntos = IntArray(lado * lado) { i ->
            val x = i % lado / 4 - 4; val y = i / lado / 4 - 4
            if (x in 0 until m.width && y in 0 until m.height && m.get(x, y).toInt() == 1) 0xFF000000.toInt() else 0xFFFFFFFF.toInt()
        }
        assertEquals("HTTPS://X/ñ", LectorQR.leer(lado, lado, puntos))
        assertNull(LectorQR.leer(40, 40, IntArray(1600) { -1 }))
        assertNull(e(tras(d, listOf(OperacionEvento.QuitarQR("a", "1"), OperacionEvento.QuitarQR("a", "2"))), "a")!!["entradas"])
    }

    @Test
    fun borrarTambienDeLasListas() {
        val d = DocumentoBitacora.desde("""{"entries":[{"id":"a"},{"id":"b"}],"cultureLists":[{"id":"l","entryIds":["a","b"]},{"id":"m","otra":1}]}""")
        assertEquals("""{"entries":[{"id":"b"}],"cultureLists":[{"id":"l","entryIds":["b"]},{"id":"m","otra":1}]}""", tras(d, OperacionEvento.Borrar("a")).datos.toString())
    }
}
