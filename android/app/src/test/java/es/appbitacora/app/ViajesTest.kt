package es.appbitacora.app

import es.appbitacora.app.datos.AplicarOperaciones
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.GeoDestino
import es.appbitacora.app.datos.JsonBitacora
import es.appbitacora.app.datos.LecturaViajes
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionViaje
import es.appbitacora.app.datos.booleano
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.lista
import es.appbitacora.app.datos.texto
import es.appbitacora.app.nucleo.Destino
import es.appbitacora.app.nucleo.Respuesta
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant
import java.time.LocalDate

class ViajesTest {
    private val hoy = LocalDate.parse("2026-12-31")
    private val doc = DocumentoBitacora.desde("""{"entries":[{"id":"x","type":"event","title":"otra cosa"},
        {"id":"v1","type":"travel","title":"Roma","destination":"Roma, Italia","startDate":"2026-12-30","endDate":"2027-01-02","date":"2026-12-30","raro":1,"destinoGeo":{"nombre":"Roma","pais":"IT","zona":"Europe/Rome","lat":41.9,"lon":12.5},
          "expenses":[{"amount":10.10}],"itinerario":[{"id":"i2","dia":"2026-12-31","hora":"12:00","titulo":"Comer"},{"id":"i1","dia":"2026-12-31","hora":"09:00","titulo":"Foro","lugar":"Foro","lat":1,"lon":2,"z":3},{"id":"i3","dia":"","titulo":"Suelto"}],
          "transportes":[{"id":"t2","tipo":"avion","salida":"2027-01-02T20:00","z":1},{"id":"t1","tipo":"avion","origen":"MAD","salida":"2026-12-30T07:15"}],"places":[{"id":"p1","nombre":"Trevi","visitado":false}]},
        {"id":"v2","type":"travel","title":"","destination":"Oporto","startDate":"2027-02-01"},
        {"id":"v3","type":"travel","title":"Viejo","startDate":"2026-01-01","endDate":"2026-01-03"},{"id":"v4","type":"travel","title":"Algún día"}],
        "financePro":{"transactions":[{"id":"a","type":"expense","viaje":true,"date":"2026-12-31","amount":20.20,"note":"pizza"},{"id":"b","type":"expense","viaje":true,"viajeId":"v3","date":"2026-12-31","amount":5},
          {"id":"c","type":"expense","date":"2026-12-31","amount":7},{"id":"d","type":"expense","viaje":true,"viajeId":"v1","date":"2026-11-01","amount":"100"}]}}""")

    private fun tras(vararg ops: Operacion, d: DocumentoBitacora = doc): DocumentoBitacora {
        val r = AplicarOperaciones.sobre(d, ops.toList()).first
        assertEquals(r.datos, AplicarOperaciones.sobre(r, ops.toList()).first.datos)
        for (op in ops) assertEquals(op, JsonBitacora.decodeFromString(Operacion.serializer(), JsonBitacora.encodeToString(Operacion.serializer(), op)))
        assertEquals("otra cosa", r.valor("entries").lista!![0]["title"].texto)
        return r
    }

    private fun DocumentoBitacora.v(id: String) = valor("entries").lista!!.first { it["id"].texto == id }

    @Test
    fun lectura() {
        val l = LecturaViajes.viajes(doc)
        assertEquals(listOf("v1", "v2", "v4"), LecturaViajes.activos(l, "$hoy").map { it.id })
        assertEquals(listOf("v3"), LecturaViajes.completados(l, "$hoy").map { it.id })
        val v = l[0]
        assertEquals("día 2 de 4.", v.cuentaAtras(hoy))
        assertEquals("30 dic al 2 ene 2027", v.fechas(hoy))
        assertEquals("130.30", v.total.setScale(2).toPlainString())
        assertEquals(listOf("d", "a"), v.gastos.map { it.id })
        assertEquals(4L, v.dias)
        assertEquals(listOf("2 vuelos"), LecturaViajes.reservado(v))
        assertEquals(listOf("t1", "t2"), v.transportes.map { it.id })
        assertEquals("mié 30 dic, 07:15", LecturaViajes.fechaHora(v.transportes[0]["salida"]))
        assertEquals(listOf("2026-12-31" to listOf("i1", "i2"), "" to listOf("i3")), LecturaViajes.porDia(v.itinerario).map { (d, x) -> d to x.map { it.id } })
        assertEquals("oporto.", l[1].nombre)
        assertEquals("en 32 días.", l[1].cuentaAtras(hoy))
        assertEquals("sin fecha.", l[3].cuentaAtras(hoy))
    }

    @Test
    fun guardar() {
        val n = tras(OperacionViaje.Guardar("n", true, "Lisboa", "Lisboa", "2027-03-01", "2027-03-04", "", "")).v("n")
        assertEquals("cat_viaje", n["categoryId"].texto)
        assertEquals("2027-03-01", n["date"].texto)
        val e = tras(OperacionViaje.Guardar("v1", false, inicio = "2026-12-29")).v("v1")
        assertEquals("Roma", e["title"].texto)
        assertEquals("2026-12-29", e["date"].texto)
        assertEquals("1", e["raro"].toString())
        assertNotNull(e["destinoGeo"])
        assertNull(tras(OperacionViaje.Guardar("v1", false, destino = "Milán")).v("v1")["destinoGeo"])
        assertEquals(doc.datos, tras(OperacionViaje.Guardar("borrado", false, "a"), OperacionViaje.Guardar("x", false, "a"), OperacionViaje.Poner("v1", "expenses", "e", true, mapOf("nombre" to "a"))).datos)
    }

    @Test
    fun loDeDentro() {
        val r = tras(OperacionViaje.Poner("v1", "itinerario", "i1", false, mapOf("hora" to "10:00")), OperacionViaje.Poner("v1", "transportes", "t2", false, mapOf("asiento" to "4A", "raro" to "no")),
            OperacionViaje.Poner("v1", "places", "p2", true, mapOf("nombre" to "Panteón")), OperacionViaje.Visitado("v1", "p1", true), OperacionViaje.Poner("v1", "listas", "l1", true, mapOf("nombre" to "Maleta")),
            OperacionViaje.ItemLista("v1", "l1", "a", "paraguas"), OperacionViaje.ItemLista("v1", "l1", "a", hecho = true), OperacionViaje.ItemLista("v1", "l1", "b", "botas"), OperacionViaje.Quitar("v1", "itinerario", "i3")).v("v1")
        val i1 = r["itinerario"].lista!!.first { it["id"].texto == "i1" }
        assertEquals("10:00", i1["hora"].texto)
        assertEquals("1", i1["lat"].toString())
        assertEquals("3", i1["z"].toString())
        val t = r["transportes"].lista!!.first { it["id"].texto == "t2" }
        assertEquals("4A", t["asiento"].texto)
        assertNull(t["raro"])
        assertEquals("1", t["z"].toString())
        assertEquals(listOf(true, false), r["places"].lista!!.map { it["visitado"].booleano })
        assertEquals(listOf(true, false), r["listas"].lista!![0]["items"].lista!!.map { it["hecho"].booleano })
        assertEquals(2, r["itinerario"].lista!!.size)
        // Con otro lugar, la web tiene que volver a localizarlo.
        assertNull(tras(OperacionViaje.Poner("v1", "itinerario", "i1", false, mapOf("lugar" to "Coliseo"))).v("v1")["itinerario"].lista!!.first { it["id"].texto == "i1" }["lat"])
        // Lo quitado en otro sitio no resucita al editarlo.
        assertEquals(3, tras(OperacionViaje.Poner("v1", "itinerario", "no", false, mapOf("titulo" to "a"))).v("v1")["itinerario"].lista!!.size)
    }

    @Test
    fun destino() = runBlocking {
        val urls = mutableListOf<String>()
        val d = Destino { _, url, _, _, _ ->
            urls.add(url)
            Respuesta(200, when {
                "geocoding" in url -> """{"results":[{"name":"Oporto","latitude":41.1,"longitude":-8.6,"country_code":"pt","country":"Portugal","timezone":"Europe/Lisbon"}]}"""
                "archive" in url -> """{"daily":{"temperature_2m_max":[10,13],"temperature_2m_min":[5,6],"precipitation_sum":[0,2.5]}}"""
                else -> """{"daily":{"time":["2026-12-31","2027-01-01"],"weather_code":[0,95],"temperature_2m_max":[9.6,null],"temperature_2m_min":[1,2],"precipitation_probability_max":[null,3]}}"""
            })
        }
        val l = LecturaViajes.viajes(doc)
        val roma = d.datos(l[0], hoy)!!
        assertEquals(listOf(10), roma.dias.map { it.max })
        assertEquals("despejado", GeoDestino.tiempo(roma.dias[0].codigo))
        assertEquals("EUR", roma.geo.info?.first)
        assertTrue(urls.single().contains("start_date=2026-12-31&end_date=2027-01-02"))
        val oporto = d.datos(l[1], hoy)!!
        assertEquals("PT", oporto.geo.pais)
        assertEquals(12, oporto.historico!!.max)
        assertEquals(1, oporto.historico!!.lluvia)
        assertEquals("12:00, 1 hora menos que en españa.", oporto.geo.hora(Instant.parse("2026-12-31T12:00:00Z")))
        assertEquals(3, urls.size)
        d.datos(l[1], hoy)
        assertEquals(3, urls.size)
        assertEquals("lleva adaptador.", GeoDestino.enchufe("G").substringAfter(", "))
        assertEquals(58, GeoDestino.paises.size)
    }
}
