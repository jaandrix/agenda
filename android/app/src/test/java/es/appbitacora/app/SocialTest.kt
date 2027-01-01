package es.appbitacora.app

import es.appbitacora.app.datos.CuentasSocial
import es.appbitacora.app.datos.EventoRecibido
import es.appbitacora.app.datos.GastoSocial
import es.appbitacora.app.datos.GrupoSocial
import es.appbitacora.app.datos.JsonBitacora
import es.appbitacora.app.datos.LecturaSocial
import es.appbitacora.app.datos.MiembroSocial
import es.appbitacora.app.datos.PagoSocial
import es.appbitacora.app.datos.ParteSocial
import es.appbitacora.app.datos.TotalesSocial
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.lista
import es.appbitacora.app.datos.texto
import es.appbitacora.app.nucleo.AlmacenSesion
import es.appbitacora.app.nucleo.AuthRepositorio
import es.appbitacora.app.nucleo.ArchivosPorHttp
import es.appbitacora.app.nucleo.ClienteSupabase
import es.appbitacora.app.nucleo.ErrorSocial
import es.appbitacora.app.nucleo.RepositorioSocial
import es.appbitacora.app.nucleo.Respuesta
import es.appbitacora.app.nucleo.Servidor
import es.appbitacora.app.nucleo.Sesion
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SocialTest {
    private val gente = listOf(MiembroSocial("a", "yo", "Yo"), MiembroSocial("b", null, "Bea"), MiembroSocial("c", null, "Ciro"))
    private fun gasto(tipo: String, c: Int, paga: String, vararg r: Pair<String, Int>) = GastoSocial("g$tipo$c", tipo, "x", c, paga, "importes", r.map { ParteSocial(it.first, it.second) }, "2026-12-01", null)
    private fun grupo(vararg g: GastoSocial) = GrupoSocial("gr", "Viaje", "", "yo", gente, g.toList())

    @Test
    fun saldos() {
        val g = grupo(gasto("gasto", 9000, "a", "a" to 3000, "b" to 3000, "c" to 3000), gasto("gasto", 3000, "b", "a" to 1500, "b" to 1500), gasto("ingreso", 600, "c", "a" to 200, "b" to 200, "c" to 200))
        assertEquals(mapOf("a" to 4700, "b" to -1300, "c" to -3400), CuentasSocial.saldos(g))
        assertEquals(listOf(PagoSocial("c", "a", 3400), PagoSocial("b", "a", 1300)), CuentasSocial.comoSaldar(g))
        assertEquals(TotalesSocial(11400, 4300, 4700), CuentasSocial.totales(g, "yo"))
        val saldado = grupo(*(g.gastos + CuentasSocial.comoSaldar(g).map { gasto("transferencia", it.centimos, it.de, it.a to it.centimos) }).toTypedArray())
        assertTrue(CuentasSocial.saldos(saldado).values.all { it == 0 })
        assertEquals(11400, CuentasSocial.totales(saldado, "yo").total)
    }

    @Test
    fun reparto() {
        fun r(modo: String, c: Int, vararg v: Pair<String, String>) = CuentasSocial.reparto(gente, modo, v.associate { it.first to it.second.toBigDecimal() }, c)
        assertEquals(listOf(334, 333, 333), r("igual", 1000, "a" to "1", "b" to "1", "c" to "1").map { it.centimos })
        assertEquals(listOf(ParteSocial("a", 667, 2.0), ParteSocial("c", 333, 1.0)), r("partes", 1000, "a" to "2", "c" to "1"))
        assertEquals(listOf(ParteSocial("b", 1250)), r("importes", 1000, "b" to "12.5"))
        assertEquals(emptyList<ParteSocial>(), r("igual", 1000))
        assertEquals(1250, CuentasSocial.centimos(" 12,50 "))
        assertNull(CuentasSocial.centimos("-3"))
        assertNull(CuentasSocial.centimos("1e30"))
        assertNull(CuentasSocial.centimos("doce"))
    }

    @Test
    fun eventoRecibido() {
        fun e(t: String) = EventoRecibido("7", "Marta", JsonBitacora.parseToJsonElement(t), "")
        val o = CuentasSocial.entrada(e("""{"title":"Cena","date":"2027-01-02","time":"","place":null,"id":"entry_robado","type":"goal","onclick":"x"}"""), "2026-12-30T10:00:00.000Z")!!
        assertEquals("entry_c_7", o["id"].texto)
        assertEquals("event", o["type"].texto)
        assertEquals(setOf("id", "type", "categoryId", "tags", "title", "date", "compartidoPor", "createdAt"), o.keys)
        for (malo in listOf("""{"title":"x"}""", """{"title":"x","date":"mañana"}""", """{"title":{"a":1},"date":"2027-01-02"}""", """{"title":"x","date":"2027-01-02","eventType":"a b"}""", "[]"))
            assertNull(malo, CuentasSocial.entrada(e(malo), ""))
    }

    @Test
    fun lectura() {
        fun l(t: String) = JsonBitacora.parseToJsonElement(t).lista!!
        val g = LecturaSocial.grupos(l("""[{"id":"gr","nombre":"Piso","descripcion":null,"creador_id":"yo"}]"""), l("""[{"id":"a","grupo_id":"gr","user_id":"yo","nombre":"Yo"},{"id":"z","grupo_id":"otro","nombre":"No"}]"""),
            l("""[{"id":"1","grupo_id":"gr","titulo":"luz","importe":"12.30","pagado_por":"a","reparto":[{"miembro":"a","importe":12.3,"partes":1}]}]"""))
        assertEquals(1230, g[0].gastos[0].centimos)
        assertEquals(ParteSocial("a", 1230, 1.0), g[0].gastos[0].reparto[0])
        assertEquals(1, g[0].miembros.size)
    }

    private class Memoria(var s: Sesion?) : AlmacenSesion {
        override fun leer() = s
        override fun guardar(s: Sesion) { this.s = s }
        override fun borrar() { s = null }
    }

    private fun repo(f: (String, String, Map<String, String>, String?) -> Respuesta): RepositorioSocial {
        val cliente = ClienteSupabase("https://nube.test", "clave") { metodo, url, cab, cuerpo, _ -> f(metodo, url.removePrefix("https://nube.test/"), cab, cuerpo) }
        return RepositorioSocial(Servidor(cliente, AuthRepositorio(cliente, Memoria(Sesion("viejo", "r", System.currentTimeMillis() + 3_600_000, "yo"))), ArchivosPorHttp))
    }

    // La respuesta se perdió pero el gasto llegó: repetirlo con el mismo id no es un error ni lo apunta dos veces.
    @Test
    fun repetirNoDuplica() = runBlocking {
        val cuerpos = mutableListOf<String>()
        val r = repo { metodo, ruta, _, cuerpo -> assertEquals("POST rest/v1/gastos_compartidos", "$metodo $ruta"); cuerpos.add(cuerpo!!); if (cuerpos.size == 1) Respuesta(201, "") else Respuesta(409, """{"code":"23505","message":"duplicate key"}""") }
        repeat(2) { r.guardarGasto("gr", gasto("gasto", 1234, "a", "b" to 1234), true) }
        assertEquals(cuerpos[0], cuerpos[1])
        val o = JsonBitacora.parseToJsonElement(cuerpos[0])
        assertEquals("12.34", o["importe"].toString())
        assertEquals("yo", o["creado_por"].texto)
    }

    // Si no llegan los gastos no se enseña un grupo que parezca saldado.
    @Test
    fun aMediasNoVale() = runBlocking {
        val r = repo { _, ruta, _, _ -> if ("gastos_compartidos" in ruta) Respuesta(500, "{}") else if ("grupos_gastos?" in ruta) Respuesta(200, """[{"id":"gr","nombre":"x","creador_id":"yo"}]""") else Respuesta(200, "[]") }
        assertTrue(runCatching { r.cargar() }.exceptionOrNull() is ErrorSocial)
    }

    @Test
    fun conLaSesionCaducadaSeRepite() = runBlocking {
        val fichas = mutableListOf<String?>()
        val r = repo { _, ruta, cab, _ ->
            if ("auth/v1/token" in ruta) Respuesta(200, """{"access_token":"nuevo","refresh_token":"r2","expires_in":3600,"user":{"id":"yo"}}""")
            else { fichas.add(cab["Authorization"]); if (cab["Authorization"] == "Bearer viejo") Respuesta(401, "{}") else Respuesta(204, "") }
        }
        r.borrarGasto("g")
        assertEquals(listOf("Bearer viejo", "Bearer nuevo"), fichas)
    }
}
