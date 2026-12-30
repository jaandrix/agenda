package es.appbitacora.app

import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.LecturaCalendario
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.VistaInicio
import es.appbitacora.app.datos.booleano
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.lista
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.nucleo.AlmacenLocal
import es.appbitacora.app.nucleo.AlmacenSesion
import es.appbitacora.app.nucleo.AuthRepositorio
import es.appbitacora.app.nucleo.ClienteSupabase
import es.appbitacora.app.nucleo.FilaRemota
import es.appbitacora.app.nucleo.FinSync
import es.appbitacora.app.nucleo.Remoto
import es.appbitacora.app.nucleo.RemotoSupabase
import es.appbitacora.app.nucleo.ResultadoMezcla
import es.appbitacora.app.nucleo.Respuesta
import es.appbitacora.app.nucleo.Sesion
import es.appbitacora.app.nucleo.MotorSync
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.nio.file.Files
import java.time.LocalDate
import java.time.YearMonth
import java.time.ZonedDateTime

class SyncTest {
    private class SesionEnMemoria(var s: Sesion?) : AlmacenSesion {
        override fun leer() = s
        override fun guardar(s: Sesion) { this.s = s }
        override fun borrar() { s = null }
    }

    // Un servidor de mentira con la regla de guardar_bitacora: el parche solo entra si las huellas de esas claves siguen.
    private class NubeFalsa(var datos: JsonObject) : Remoto {
        var escrituras = 0
        var conflictosPendientes = 0
        val parches = mutableListOf<Set<String>>()
        private fun huellas() = datos.mapValues { it.value.toString().hashCode().toString() }
        override suspend fun leerFila(sesion: Sesion) = FilaRemota(datos, "ahora", huellas())
        override suspend fun mezclar(parche: Map<String, JsonElement>, huellas: Map<String, String>, sesion: Sesion): ResultadoMezcla {
            if (conflictosPendientes > 0) {
                conflictosPendientes -= 1
                datos = JsonObject(datos + ("userName" to kotlinx.serialization.json.JsonPrimitive("otro")))
                return ResultadoMezcla.CONFLICTO
            }
            val actuales = huellas()
            if (parche.keys.any { (actuales[it] ?: "") != (huellas[it] ?: "") }) return ResultadoMezcla.CONFLICTO
            escrituras += 1
            parches.add(parche.keys)
            datos = JsonObject(datos + parche)
            return ResultadoMezcla.APLICADA
        }
        override suspend fun mezclarSi(parche: Map<String, JsonElement>, esperado: Map<String, JsonElement?>, sesion: Sesion) = error("no")
    }

    private fun motor(nube: NubeFalsa): MotorSync {
        val sesion = Sesion("t", "r", System.currentTimeMillis() + 3_600_000, "uid")
        val auth = AuthRepositorio(ClienteSupabase(transporte = { _, _, _, _, _ -> Respuesta(500, "") }), SesionEnMemoria(sesion))
        return MotorSync(auth, nube, AlmacenLocal(Files.createTempDirectory("bitacora").toFile()), "uid")
    }

    private val fila = """{"userName":"Alejandro","apuntes":"no tocar","financePro":{"accounts":[1,2,3]},
        "dayPlanner":{"days":{"2026-12-10":[{"id":"a","title":"x","done":false}]},"backlog":[]},"entries":[]}"""

    @Test
    fun marcarSubeSoloLoQueCambia() = runTest {
        val nube = NubeFalsa(DocumentoBitacora.desde(fila).datos)
        val m = motor(nube)
        m.sincronizar()
        m.encolar(Operacion.MarcarTarea("a", true, System.currentTimeMillis()))
        assertEquals(1, m.estado.value.pendientes)
        assertEquals(FinSync.BIEN, m.sincronizar())
        assertEquals(1, nube.escrituras)
        assertEquals(setOf("dayPlanner", "entries"), nube.parches.single())
        assertEquals("no tocar", (nube.datos["apuntes"] as kotlinx.serialization.json.JsonPrimitive).content)
        assertEquals(0, m.estado.value.pendientes)
        assertTrue(m.documento.value!!.valor("dayPlanner")["days"].let { d -> (d as JsonObject).values.flatMap { it.lista!! } }.any { it["done"].booleano == true })
    }

    @Test
    fun conConflictoSeRepiteSobreLoNuevo() = runTest {
        val nube = NubeFalsa(DocumentoBitacora.desde(fila).datos)
        nube.conflictosPendientes = 1
        val m = motor(nube)
        m.encolar(Operacion.MarcarTarea("a", true, System.currentTimeMillis()))
        assertEquals(1, m.estado.value.pendientes)
        assertEquals(FinSync.BIEN, m.sincronizar())
        assertEquals(1, nube.escrituras)
        assertEquals("\"otro\"", nube.datos["userName"].toString())
        assertNull(m.estado.value.error)
    }

    @Test
    fun leeLaRespuestaDeLeerBitacora() {
        val f = RemotoSupabase.conHuellas("""{"data":{"userName":"a"},"updated_at":"2026-12-10","huellas":{"userName":"abc"}}""")!!
        assertEquals(mapOf("userName" to "abc"), f.huellas)
        assertNull(RemotoSupabase.conHuellas("null"))
    }

    @Test
    fun leeLaSesionDeGoTrue() {
        val s = AuthRepositorio.leerSesion("""{"access_token":"x","refresh_token":"y","expires_in":3600,"user":{"id":"u","email":"a@b.c"}}""")
        assertEquals("u", s.userId)
        assertTrue(s.caducaMs > System.currentTimeMillis())
    }

    @Test
    fun calendarioConCategoriaYCumple() {
        val d = DocumentoBitacora.desde("""{"entries":[
            {"id":"e1","type":"event","title":"Partido","date":"2026-12-10","time":"18:00","eventType":"futbol"},
            {"id":"e2","type":"birthday","title":"María","birthDate":"1995-12-10"},
            {"id":"planner_done_x","type":"event","title":"Completado: x","date":"2026-12-10","calendarLog":true}]}""")
        val dia = LecturaCalendario.mes(d, YearMonth.of(2026, 12))[LocalDate.of(2026, 12, 10)]!!
        assertEquals(2, dia.size)
        assertEquals("fútbol", dia.first { it.id == "e1" }.meta)
        assertEquals("cumpleaños de María (31 años)", dia.first { it.id == "e2" }.titulo)
    }

    @Test
    fun inicioCuentaPendientesYHechas() {
        val d = DocumentoBitacora.desde("""{"userName":"Alejandro Pérez","dayPlanner":{"days":{"2026-12-10":[
            {"id":"a","title":"uno","done":true},{"id":"b","title":"dos","done":false,"time":"10:00"}]},"backlog":[]}}""")
        val v = VistaInicio.desde(d, ZonedDateTime.of(2026, 12, 10, 9, 0, 0, 0, Fechas.madrid))
        assertEquals("hola, alejandro.", v.saludo)
        assertEquals("1 pendiente, 1 hecha.", v.contexto)
        assertEquals(7, v.semana.size)
    }
}
