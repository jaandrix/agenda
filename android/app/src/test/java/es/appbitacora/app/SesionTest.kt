package es.appbitacora.app

import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionPlan
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.lista
import es.appbitacora.app.nucleo.AlmacenLocal
import es.appbitacora.app.nucleo.AlmacenSesion
import es.appbitacora.app.nucleo.AuthRepositorio
import es.appbitacora.app.nucleo.ClienteSupabase
import es.appbitacora.app.nucleo.Entrada
import es.appbitacora.app.nucleo.ErrorAcceso
import es.appbitacora.app.nucleo.ErrorRed
import es.appbitacora.app.nucleo.FinSync
import es.appbitacora.app.nucleo.MotorSync
import es.appbitacora.app.nucleo.RemotoSupabase
import es.appbitacora.app.nucleo.Respuesta
import es.appbitacora.app.nucleo.Sesion
import es.appbitacora.app.nucleo.SesionCerrada
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.io.File
import java.nio.file.Files

class SesionTest {
    private class Memoria(var s: Sesion?) : AlmacenSesion {
        override fun leer() = s
        override fun guardar(s: Sesion) { this.s = s }
        override fun borrar() { s = null }
    }

    private fun sesionJson(token: String, factores: String = "[]") =
        """{"access_token":"$token","refresh_token":"r-$token","expires_in":3600,"user":{"id":"uid","email":"a@b.c","factors":$factores}}"""

    private val totp = """[{"id":"f0","factor_type":"totp","status":"unverified"},{"id":"f1","factor_type":"totp","status":"verified"}]"""

    @Test
    fun dosPasosNoGuardaLaSesionHastaElCodigo() = runTest {
        val m = Memoria(null)
        val auth = AuthRepositorio(ClienteSupabase(transporte = { _, url, cab, cuerpo, _ -> when {
            "token?" in url -> Respuesta(200, sesionJson("aal1", totp))
            url.endsWith("factors/f1/challenge") -> { assertEquals("Bearer aal1", cab["Authorization"]); Respuesta(200, """{"id":"reto"}""") }
            url.endsWith("factors/f1/verify") -> if ("123456" in cuerpo!! && "reto" in cuerpo) Respuesta(200, sesionJson("aal2")) else Respuesta(422, "{}")
            else -> error(url)
        } }), m)
        assertEquals(Entrada.FaltaCodigo, auth.entrar("a@b.c", "x"))
        assertNull(m.s)
        try { auth.verificar("000000"); fail() } catch (e: ErrorAcceso) { assertTrue("código" in e.message!!) }
        assertNull(m.s)
        assertEquals("aal2", auth.verificar("123 456").accessToken)
        assertEquals("aal2", m.s!!.accessToken)
    }

    @Test
    fun salirSoloCierraEsteMovil() = runTest {
        var url = ""
        val m = Memoria(Sesion("t", "r", Long.MAX_VALUE, "uid"))
        AuthRepositorio(ClienteSupabase(transporte = { _, u, _, _, _ -> url = u; Respuesta(204, "") }), m).salir()
        assertTrue(url.endsWith("logout?scope=local")); assertNull(m.s)
    }

    private fun motor(m: Memoria, raiz: File, t: suspend (String) -> Respuesta): MotorSync {
        val c = ClienteSupabase(transporte = { _, url, _, _, _ -> t(url) })
        return MotorSync(AuthRepositorio(c, m), RemotoSupabase(c), AlmacenLocal(raiz), "uid")
    }
    private fun raiz() = Files.createTempDirectory("bitacora").toFile()

    @Test
    fun un403DelServidorNoEchaDeLaCuenta() = runTest {
        val m = Memoria(Sesion("t", "r", Long.MAX_VALUE, "uid"))
        val mo = motor(m, raiz()) { if ("token" in it) Respuesta(200, sesionJson("nuevo")) else Respuesta(403, "{}") }
        assertEquals(FinSync.PARAR, mo.sincronizar())
        assertEquals("nuevo", m.s!!.accessToken); assertNotNull(mo.estado.value.error)
    }

    @Test
    fun renovacionRechazadaPideEntrarYConservaLaCola() = runTest {
        val m = Memoria(Sesion("t", "r", 0, "uid"))
        val r = raiz()
        val mo = motor(m, r) { Respuesta(400, "{}") }
        mo.encolar(OperacionPlan.CrearTarea("a", null, "x"))
        try { mo.sincronizar(); fail() } catch (_: SesionCerrada) { }
        assertNull(m.s)
        mo.cerrar(borrar = false)
        assertEquals(1, AlmacenLocal(r).pendientes("uid").size)
    }

    @Test
    fun sinRedGuardaYLoDice() = runTest {
        val r = raiz()
        val mo = motor(Memoria(Sesion("t", "r", Long.MAX_VALUE, "uid")), r) { throw ErrorRed.SinConexion }
        mo.encolar(listOf(OperacionPlan.CrearTarea("a", null, "x"), OperacionPlan.ParcharTarea("a", mapOf("prioridad" to "alta"))))
        assertEquals(FinSync.REINTENTAR, mo.sincronizar())
        assertTrue(mo.estado.value.sinRed); assertEquals(2, mo.estado.value.pendientes)
        assertEquals(1, mo.documento.value!!.valor("dayPlanner")["backlog"].lista!!.size)
        mo.cerrar(borrar = true)
        assertFalse(File(r, "bitacora/uid").exists())
    }

    @Test
    fun unaColaIlegibleSeAparta() = runTest {
        val r = raiz()
        val carpeta = File(r, "bitacora/uid").apply { mkdirs() }
        File(carpeta, "pendientes.json").writeText("""[{"id":"1","operacion":{"type":"delFuturo","x":1}},{"id":"2","operacion":{"type":"crearTarea","id":"a","dia":null,"titulo":"x"}}]""")
        val a = AlmacenLocal(r)
        assertEquals(listOf("2"), a.pendientes("uid").map { it.id })
        assertTrue("delFuturo" in File(carpeta, "apartadas.jsonl").readText())
        File(carpeta, "pendientes.json").writeText("[roto")
        assertTrue(a.pendientes("uid").isEmpty())
        assertTrue("[roto" in File(carpeta, "apartadas.jsonl").readText())
    }

    @Test
    fun loRechazadoNoAtascaElResto() = runTest {
        val r = raiz()
        var datos = DocumentoBitacora.desde("""{"dayPlanner":{"days":{},"backlog":[]}}""")
        val c = ClienteSupabase(transporte = { _, url, _, cuerpo, _ ->
            when {
                "leer_bitacora" in url -> Respuesta(200, """{"data":${datos.serializado()},"updated_at":"x","huellas":{}}""")
                "veneno" in cuerpo!! -> Respuesta(400, """{"code":"22P05"}""")
                else -> { datos = DocumentoBitacora(kotlinx.serialization.json.JsonObject(datos.datos + (DocumentoBitacora.desde(cuerpo).valor("p_patch") as kotlinx.serialization.json.JsonObject))); Respuesta(200, "true") }
            }
        })
        val mo = MotorSync(AuthRepositorio(c, Memoria(Sesion("t", "r", Long.MAX_VALUE, "uid"))), RemotoSupabase(c), AlmacenLocal(r), "uid")
        mo.encolar(listOf<Operacion>(OperacionPlan.CrearTarea("a", null, "bien"), OperacionPlan.CrearTarea("b", null, "veneno"), OperacionPlan.CrearTarea("c", null, "también")))
        assertEquals(FinSync.PARAR, mo.sincronizar())
        assertEquals(0, mo.estado.value.pendientes)
        assertEquals(2, datos.valor("dayPlanner")["backlog"].lista!!.size)
        assertTrue("veneno" in File(r, "bitacora/uid/apartadas.jsonl").readText())
    }
}
