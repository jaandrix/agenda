package es.appbitacora.app

import es.appbitacora.app.datos.AplicarOperaciones
import es.appbitacora.app.datos.ApunteInterpretado
import es.appbitacora.app.datos.Compra
import es.appbitacora.app.datos.CrearApunte
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.JsonBitacora
import es.appbitacora.app.datos.LecturaPlan
import es.appbitacora.app.datos.NoSePuedeApuntar
import es.appbitacora.app.datos.OperacionApunte
import es.appbitacora.app.datos.booleano
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.lista
import es.appbitacora.app.datos.objeto
import es.appbitacora.app.datos.texto
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.io.File
import java.time.LocalDate
import java.time.ZonedDateTime

// Con el banco de frases que comparten la web y el iPhone (pruebas/apuntar-casos.json): lo interpretado es lo que da
// js/apuntar.js el 5 de noviembre de 2026 a las 16:00; aquí se comprueba qué se crea con ello y que deshacerlo lo quita.
class ApuntarTest {
    private val ahora = ZonedDateTime.of(2026, 11, 5, 16, 0, 0, 0, Fechas.madrid).toInstant().toEpochMilli()
    private val banco = JsonBitacora.parseToJsonElement(File("../../pruebas/apuntar-casos.json").readText())
    private fun cosas(frase: String): List<ApunteInterpretado> =
        ApunteInterpretado.desdeJson(banco["casos"].lista!!.first { it["frase"].texto == frase }["cosas"].toString())

    private val doc = DocumentoBitacora.desde("""{"userName":"x","dayPlanner":{"days":{},"backlog":[]},"entries":[{"id":"s9","type":"series","title":"Los hombres de Paco","status":"Pendiente"}],
        "notes":[{"id":"n1","date":"2026-11-05","content":"antes"}],"recurringTasks":[],"apuntesRecientes":[],"studies":{"subjects":[{"id":"s0","name":"Estadística"},{"id":"s3","name":"Psicología"},{"id":"s2","name":"Inglés B2"}],"schedule":{}},
        "financePro":{"accounts":[1],"categories":[],"transactions":[]},"listaCompra":{"listas":[{"id":"l1","nombre":"Casa","items":[]}],"actual":"l1"}}""")

    private fun apuntar(frase: String): DocumentoBitacora {
        var d = doc
        cosas(frase).forEachIndexed { k, it ->
            val ops = CrearApunte.crear(it, it.tipo, d, ahora + k).ops
            d = AplicarOperaciones.sobre(d, ops).first
            assertEquals(d.datos, AplicarOperaciones.sobre(d, ops).first.datos)
        }
        return d
    }

    @Test
    fun todoElBancoSeLeeYLoQueSeCreaSeDeshace() {
        var creados = 0
        for (c in banco["casos"].lista!!) for (it in ApunteInterpretado.desdeJson(c["cosas"].toString())) {
            val hecho = try { CrearApunte.crear(it, it.tipo, doc, ahora) } catch (e: NoSePuedeApuntar) { continue }
            creados += 1
            val con = AplicarOperaciones.sobre(doc, hecho.ops).first
            assertEquals(it.texto, con.valor("apuntesRecientes").lista!!.first()["texto"].texto)
            val id = con.valor("apuntesRecientes").lista!!.first()["id"].texto!!
            val sin = AplicarOperaciones.sobre(con, listOf(OperacionApunte.DeshacerApunte(id))).first
            assertEquals(true, sin.valor("apuntesRecientes").lista!!.first()["deshecho"].booleano)
            for (clave in listOf("dayPlanner", "notes", "recurringTasks", "financePro", "listaCompra")) {
                val antes = LecturaPlan.vista(doc, LocalDate.of(2026, 11, 5), LocalDate.of(2026, 11, 5)).tareas
                if (clave == "dayPlanner") assertEquals(it.texto, antes, LecturaPlan.vista(sin, LocalDate.of(2026, 11, 5), LocalDate.of(2026, 11, 5)).tareas)
                else assertEquals("${it.texto} ($clave)", doc.valor(clave), sin.valor(clave))
            }
        }
        assertTrue("solo $creados", creados > 60)
    }

    @Test
    fun dosCosasDeUnaFrase() {
        val d = apuntar("dentista mañana a las 5 y comprar pan y leche")
        assertEquals("evento", cosas("dentista mañana a las 5 y comprar pan y leche")[0].tipo)
        val e = d.valor("entries").lista!!.last()
        assertEquals("2026-11-06", e["date"].texto); assertEquals("17:00", e["time"].texto)
        assertEquals(listOf("Pan", "Leche"), d.valor("listaCompra")["listas"].lista!![0]["items"].lista!!.map { it["texto"].texto })
        assertEquals(2, d.valor("apuntesRecientes").lista!!.size)
    }

    @Test
    fun gastoConSuImporteYCuenta() {
        val pro = apuntar("gasté doce euros en gasolina en efectivo").valor("financePro")
        val t = pro["transactions"].lista!!.single()
        assertEquals("12", t["amount"].toString()); assertEquals("efectivo", t["account"].texto); assertEquals("expense", t["type"].texto)
        assertEquals("16:00:00", t["hora"].texto)
        assertEquals("[1]", pro["accounts"].toString())
    }

    @Test
    fun trabajoCreaEntregaEventoYTarea() {
        val d = apuntar("entregar trabajo de psicología el 25")
        val item = d.valor("studies")["subjects"].lista!![1]["assignments"].lista!!.single()
        assertEquals("2026-11-25", item["date"].texto)
        assertTrue(d.valor("entries").lista!!.any { it["linkedItemId"] == item["id"] })
        val t = d.valor("dayPlanner")["days"]["2026-11-25"].lista!!.single()
        assertEquals("2026-11-25", t["fechaLimite"].texto)
        assertEquals(item["id"], t["linkedAssignmentId"])
    }

    @Test
    fun serieQueYaEstabaSePoneEnMarcha() {
        val l = apuntar("serie Los hombres de Paco").valor("entries").lista!!
        assertEquals(1, l.size); assertEquals("Viendo", l[0]["status"].texto)
    }

    @Test
    fun plazoYNota() {
        val t = apuntar("entregar el informe antes del viernes").valor("dayPlanner")["backlog"].lista!!.single()
        assertEquals("2026-11-06", t["fechaLimite"].texto)
        assertEquals("antes\n\nidea para el proyecto", apuntar("nota: idea para el proyecto").valor("notes").lista!!.single()["content"].texto)
    }

    @Test
    fun loImposibleNoSeApunta() {
        try {
            val it = cosas("dentista el 31 de febrero").single()
            CrearApunte.crear(it, it.tipo, doc, ahora)
            fail("debía negarse")
        } catch (e: NoSePuedeApuntar) { assertTrue(e.motivo.isNotEmpty()) }
    }

    @Test
    fun compraConCantidades() {
        assertEquals("Huevos" to "2", Compra.interpretar("dos huevos").let { it.texto to it.cantidad })
        assertEquals("Leche" to "3", Compra.interpretar("leche x3").let { it.texto to it.cantidad })
        assertEquals("1.5", Compra.interpretar("pan 1,5€").precio.toString())
        assertNull(doc.valor("listaCompra")["listas"].lista!![0].objeto!!["x"])
    }
}
