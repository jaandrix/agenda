package es.appbitacora.app

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import es.appbitacora.app.datos.AplicarOperaciones
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.comoId
import es.appbitacora.app.datos.decimal
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.lista
import es.appbitacora.app.datos.texto
import es.appbitacora.app.nucleo.ErrorFinanzas
import es.appbitacora.app.nucleo.MotorFinanzas
import es.appbitacora.app.nucleo.MotorFinanzas.Companion.llamada
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import es.appbitacora.app.datos.BorradorPlan
import es.appbitacora.app.datos.CasillaPlan
import org.junit.Test
import org.junit.runner.RunWith

/// Finanzas con el código de la web dentro del WebView del emulador, con datos inventados.
@RunWith(AndroidJUnit4::class)
class MotorFinanzasTest {
    private val hoy = Fechas.dia()
    private var doc = DocumentoBitacora.desde("""{"entries":[{"id":"s1","type":"subscription","title":"Música","amount":10.99,"renewalDay":1,"active":true}],
        "financeProfile":{"cashTarget":5000,"raro":{"a":1}},
        "financePro":{"accounts":{"efectivo":{"name":"Efectivo","balance0":50},"bancos":{"name":"Banco","balance0":1000}},"otra":[7],
          "transactions":[{"id":1,"date":"${hoy.minusDays(2)}","account":"bancos","type":"expense","amount":12.5,"category":"cat_comida","note":"súper"}]}}""")

    @Test
    fun calculaApuntaCambiaYBorra(): Unit = runBlocking {
        val m = MotorFinanzas(InstrumentationRegistry.getInstrumentation().targetContext)
        suspend fun cambiar(l: String) = m.cambiar(doc, l).also { c -> c.operacion?.let { doc = AplicarOperaciones.sobre(doc, listOf(it)).first } }
        suspend fun saldo(id: String) = m.leer(doc, llamada("pestana", "cuentas", "{}"))["cuentas"].lista!!.first { it["id"].texto == id }["saldo"].decimal!!.toDouble()

        m.preparar(doc)?.let { doc = AplicarOperaciones.sobre(doc, listOf(it)).first }
        assertNull("se prepara una vez por estado", m.preparar(doc))
        assertEquals(987.5, saldo("bancos"), 0.001)
        listOf("planificacion", "movimientos", "resumen").forEach { m.leer(doc, llamada("pestana", it, "{}")) }

        cambiar(llamada("guardarMovimiento", """{"id":"n1","tipo":"transfer","fecha":"$hoy","importe":"1.200,50","cuenta":"bancos","destino":"efectivo","nota":"cajero"}"""))
        assertEquals(1250.5, saldo("efectivo"), 0.001)
        assertEquals("1200.5", doc.valor("financePro")["transactions"].lista!!.last()["amount"].toString())
        cambiar(llamada("guardarMovimiento", """{"id":"1","tipo":"expense","fecha":"$hoy","importe":"20","cuenta":"efectivo","categoria":"cat_comida","nota":"súper"}"""))
        assertEquals(1230.5, saldo("efectivo"), 0.001)
        cambiar(llamada("borrarMovimiento", "n1"))
        assertEquals(30.0, saldo("efectivo"), 0.001)
        assertTrue(doc.valor("financePro")["transactions"].lista!!.none { it["id"].comoId == "n1" })
        assertEquals("[7]", doc.valor("financePro")["otra"].toString())
        assertEquals("""{"a":1}""", doc.valor("financeProfile")["raro"].toString())

        // El reparto del mes: se guarda solo ese plan y se conserva lo que la app no conoce.
        val abierto = m.leer(doc, llamada("presupuestoDatos", ""))
        val mes = abierto["vista"]["mes"].texto!!
        val plan = BorradorPlan.de(abierto["borrador"]).let { it.copy(sueldo = "1.500,50", casillas = it.casillas + CasillaPlan("ba1", "comida", "250", "cat_comida")) }
        assertEquals(1500.5, m.leer(doc, llamada("presupuestoModelo", mes, plan.json()))["ingresos"].decimal!!.toDouble(), 0.001)
        cambiar(llamada("guardarPresupuesto", mes, plan.json()))
        val guardado = doc.valor("financeProfile")["budgetPlans"][mes]
        assertEquals("1500.5", guardado["salary"].toString())
        assertEquals("250", guardado["allocations"].lista!!.single { it["id"].texto == "ba1" }["amount"].toString())
        assertEquals("""{"a":1}""", doc.valor("financeProfile")["raro"].toString())

        val error = runCatching { cambiar(llamada("guardarMovimiento", """{"id":"n2","tipo":"expense","importe":"","cuenta":"bancos"}""")) }.exceptionOrNull()
        assertEquals("Introduce un importe válido", (error as ErrorFinanzas).message)
        // Un cambio que no llegó a guardarse no se queda en las cifras.
        m.cambiar(doc, llamada("guardarMovimiento", """{"id":"n3","tipo":"expense","importe":"5","cuenta":"efectivo"}"""))
        assertEquals(30.0, saldo("efectivo"), 0.001)
        // Otra cuenta sin Finanzas no hereda nada.
        doc = DocumentoBitacora.vacio
        assertEquals(0.0, saldo("bancos"), 0.001)
        m.olvidar()
    }
}
