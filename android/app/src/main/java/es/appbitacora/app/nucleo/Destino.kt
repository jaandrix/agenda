package es.appbitacora.app.nucleo

import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.GeoDestino
import es.appbitacora.app.datos.JsonBitacora
import es.appbitacora.app.datos.Viaje
import es.appbitacora.app.datos.decimal
import es.appbitacora.app.datos.entero
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.lista
import es.appbitacora.app.datos.texto
import kotlinx.serialization.json.JsonElement
import java.math.BigDecimal
import java.net.URLEncoder
import java.time.LocalDate
import java.util.concurrent.ConcurrentHashMap
import kotlin.math.roundToInt

class DiaTiempo(val fecha: String, val codigo: Int, val max: Int, val min: Int, val lluvia: Int?)
class Historico(val max: Int, val min: Int, val lluvia: Int, val dias: Int)
class DatosDestino(val geo: GeoDestino, val cambio: BigDecimal?, val dias: List<DiaTiempo>, val historico: Historico?)

// DestinoViaje.swift: el tiempo (previsión si faltan dos semanas o menos; si no, cómo fueron esos días el año pasado) y la
// moneda, de Open-Meteo y el Banco Central Europeo, los mismos servicios que la web. Nada se escribe en el documento.
class Destino(private val transporte: Transporte) {
    private val guardado = ConcurrentHashMap<String, Pair<Long, JsonElement>>()

    private suspend fun pedir(url: String): JsonElement? {
        guardado[url]?.let { (cuando, j) -> if (System.currentTimeMillis() - cuando < 6 * 3_600_000) return j }
        return try {
            val r = transporte("GET", url, mapOf("Accept" to "application/json"), null, 10_000)
            if (!r.ok) null else JsonBitacora.parseToJsonElement(r.cuerpo).also { guardado[url] = System.currentTimeMillis() to it }
        } catch (e: ErrorRed) { null } catch (e: kotlinx.serialization.SerializationException) { null }
    }

    /// Null si no se encuentra o no hay red.
    suspend fun datos(v: Viaje, hoy: LocalDate): DatosDestino? {
        val g = v.geo ?: buscar(v.destino) ?: return null
        val moneda = GeoDestino.paises[g.pais]?.first
        val cambio = if (moneda == null || moneda == "EUR") null else pedir("https://api.frankfurter.dev/v1/latest?base=EUR&symbols=$moneda")["rates"][moneda].decimal
        val ini = Fechas.desdeIso(v.inicio) ?: hoy
        val fin = Fechas.desdeIso(v.fin) ?: ini
        if (fin < hoy) return DatosDestino(g, cambio, emptyList(), null)
        return if (ini <= hoy.plusDays(14)) DatosDestino(g, cambio, prevision(g, maxOf(ini, hoy), minOf(fin, hoy.plusDays(15))), null)
        else DatosDestino(g, cambio, emptyList(), historico(g, ini.minusYears(1), fin.minusYears(1)))
    }

    private suspend fun buscar(destino: String): GeoDestino? {
        val nombre = destino.substringBefore(',').trim()
        if (nombre.isEmpty()) return null
        val r = pedir("https://geocoding-api.open-meteo.com/v1/search?name=${URLEncoder.encode(nombre, "UTF-8")}&count=1&language=es&format=json")["results"].lista?.firstOrNull() ?: return null
        return GeoDestino(r["name"].texto ?: nombre, r["country_code"].texto.orEmpty().uppercase(), r["country"].texto ?: "", r["timezone"].texto ?: "",
            r["latitude"].decimal ?: return null, r["longitude"].decimal ?: return null)
    }

    private fun fechas(g: GeoDestino, desde: LocalDate, hasta: LocalDate) = "latitude=${g.lat}&longitude=${g.lon}&timezone=auto&start_date=$desde&end_date=$hasta"

    private suspend fun prevision(g: GeoDestino, desde: LocalDate, hasta: LocalDate): List<DiaTiempo> {
        val d = pedir("https://api.open-meteo.com/v1/forecast?${fechas(g, desde, hasta)}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max")["daily"]
        fun n(k: String, i: Int) = d[k].lista?.getOrNull(i).decimal?.toDouble()?.roundToInt()
        return d["time"].lista.orEmpty().mapIndexedNotNull { i, f ->
            DiaTiempo(f.texto ?: return@mapIndexedNotNull null, d["weather_code"].lista?.getOrNull(i).entero ?: 3, n("temperature_2m_max", i) ?: return@mapIndexedNotNull null, n("temperature_2m_min", i) ?: 0, n("precipitation_probability_max", i))
        }
    }

    private suspend fun historico(g: GeoDestino, desde: LocalDate, hasta: LocalDate): Historico? {
        val d = pedir("https://archive-api.open-meteo.com/v1/archive?${fechas(g, desde, hasta)}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum")["daily"]
        fun serie(k: String) = d[k].lista.orEmpty().mapNotNull { it.decimal?.toDouble() }
        val mx = serie("temperature_2m_max")
        val mn = serie("temperature_2m_min")
        return if (mx.isEmpty() || mn.isEmpty()) null else Historico(mx.average().roundToInt(), mn.average().roundToInt(), serie("precipitation_sum").count { it >= 1 }, mx.size)
    }
}
