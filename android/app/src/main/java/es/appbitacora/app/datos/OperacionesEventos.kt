package es.appbitacora.app.datos

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import java.time.LocalDate

// Eventos (`entries`): guardarEvento, parcharEvento y borrarEntrada de Operaciones.swift, SeriesOp de Repeticion.swift y
// las entradas con QR de OperacionesExtra.swift. Solo cambian sus campos: lo demás del evento se conserva.
@Serializable
sealed class OperacionEvento : Operacion() {
    abstract fun aplicar(valores: Valores): Cambios
    override val claves: List<String> get() = listOf("entries")

    /// Crea el evento o, si ya existe con ese id, cambia sus campos.
    @Serializable
    @SerialName("guardarEvento")
    data class Guardar(val id: String, val campos: Map<String, String>) : OperacionEvento() {
        override fun aplicar(valores: Valores): Cambios {
            val lista = valores["entries"].lista.orEmpty()
            if (lista.any { it["id"].comoId == id }) return Entradas.cambiarEntrada(valores, id) { Entradas.poner(it, campos) }
            val nuevo = objeto("id" to js(id), "type" to js("event"), "eventType" to js("otro"), "categoryId" to js("cat_evento"),
                "date" to js(""), "time" to js(""), "title" to js(""), "place" to js(""), "notes" to js(""))
            return mapOf("entries" to JsonArray(lista + Entradas.poner(nuevo, campos)))
        }
    }

    /// Solo lo que cambió: si la web tocó otro campo mientras tanto, se queda.
    @Serializable
    @SerialName("parcharEvento")
    data class Parchar(val id: String, val campos: Map<String, String>) : OperacionEvento() {
        override fun aplicar(valores: Valores): Cambios = Entradas.cambiarEntrada(valores, id) { Entradas.poner(it, campos) }
    }

    /// Como deleteEntry: también lo quita de las listas de Ocio.
    @Serializable
    @SerialName("borrarEntrada")
    data class Borrar(val id: String) : OperacionEvento() {
        override val claves get() = listOf("entries", "cultureLists")
        override fun aplicar(valores: Valores): Cambios = buildMap {
            val lista = valores["entries"].lista.orEmpty()
            if (lista.any { it["id"].comoId == id }) put("entries", JsonArray(lista.filter { it["id"].comoId != id }))
            val listas = valores["cultureLists"].lista.orEmpty()
            if (listas.any { l -> l["entryIds"].lista.orEmpty().any { it.comoId == id } }) put("cultureLists", JsonArray(listas.map { l ->
                val o = l.objeto
                val ids = l["entryIds"].lista
                if (o == null || ids == null || ids.none { it.comoId == id }) l else o.con("entryIds" to JsonArray(ids.filter { it.comoId != id }))
            }))
        }
    }

    /// «Se repite» y los avisos. `regla` = {cada, dias?, hasta?}; sin ella ni `quitarRegla`, sigue la que haya;
    /// `fecha` y `avisos`, solo si cambian.
    @Serializable
    @SerialName("eventoSerie")
    data class Serie(val id: String, val fecha: String? = null, val regla: JsonObject? = null, val quitarRegla: Boolean = false, val avisos: List<Int>? = null) : OperacionEvento() {
        override fun aplicar(valores: Valores): Cambios = Entradas.cambiarEntrada(valores, id) { e ->
            var o = e
            if (avisos != null) {
                o = if (avisos.isEmpty()) o.con("sinAviso" to js(true)) else o.sin("sinAviso")
                // Una hora antes es el aviso de siempre: se guarda sin el campo, como la web.
                o = if (avisos.isEmpty() || avisos == listOf(60)) o.sin("avisos") else o.con("avisos" to JsonArray(avisos.map { js(it) }))
            }
            ponerRepite(o)
        }

        // repiteLeer (js/entradas.js).
        private fun ponerRepite(e: JsonObject): JsonObject {
            val antes = e["repite"].objeto
            val previa = Repeticion.primerDia(e)
            var o = Fechas.desdeIso(fecha)?.let { e.con("date" to js(it.toString())) } ?: e
            if (quitarRegla) return o.sin("repite")
            val pedido = regla ?: antes ?: return o
            val cada = pedido["cada"].texto ?: return o
            var dia = Repeticion.primerDia(o) ?: return o
            val elegida = dia
            // Lo que la regla lleve y no se conozca aquí, se conserva.
            var r = (antes ?: JsonObject(emptyMap())).sin("dias").sin("hasta").con("cada" to js(cada))
            if (cada == "semana") {
                val dias = pedido["dias"].lista.orEmpty().mapNotNull { it.entero }.filter { it in 0..6 }.sorted().ifEmpty { listOf(Fechas.diaJs(dia)) }
                // La serie empieza en su primer día de verdad.
                while (Fechas.diaJs(dia) !in dias) dia = dia.plusDays(1)
                r = r.con("dias" to JsonArray(dias.map { js(it) }))
                o = o.con("date" to js(dia.toString()))
            }
            pedido["hasta"].textoLleno?.let { r = r.con("hasta" to js(maxOf(it, dia.toString()))) }
            if (antes?.get("cada").texto != cada || previa != elegida) r = r.sin("ancla")
            val salvo = antes?.get("salvo").lista.orEmpty().filter { (it.texto ?: "") > dia.toString() }
            r = if (salvo.isEmpty()) r.sin("salvo") else r.con("salvo" to JsonArray(salvo))
            return o.con("repite" to r)
        }
    }

    /// Quita un día de una serie.
    @Serializable
    @SerialName("soltarDiaSerie")
    data class Soltar(val serie: String, val fecha: String) : OperacionEvento() {
        override fun aplicar(valores: Valores): Cambios {
            val lista = valores["entries"].lista.orEmpty()
            return mapOf("entries" to JsonArray(Entradas.soltarDia(serie, Fechas.desdeIso(fecha) ?: return emptyMap(), lista)))
        }
    }

    /// «Solo ese día»: lo saca de la serie y lo guarda como un evento suelto con los campos cambiados.
    @Serializable
    @SerialName("diaSueltoSerie")
    data class Suelto(val serie: String, val fecha: String, val id: String, val campos: Map<String, String>) : OperacionEvento() {
        override fun aplicar(valores: Valores): Cambios {
            val lista = valores["entries"].lista.orEmpty()
            val dia = Fechas.desdeIso(fecha) ?: return emptyMap()
            if (lista.any { it["id"].comoId == id }) return emptyMap()
            // Los demás campos vienen de la serie, menos lo que es de ella o de un solo evento.
            var e = lista.firstOrNull { it["id"].comoId == serie }.objeto ?: objeto("type" to js("event"), "eventType" to js("otro"), "categoryId" to js("cat_evento"))
            for (k in listOf("repite", "coste", "peliculaId", "valorarTareaId", "compartidoId")) e = e.sin(k)
            e = Entradas.poner(e.con("date" to js(dia.toString())), campos).con("id" to js(id), "serieId" to js(serie))
            return mapOf("entries" to JsonArray(Entradas.soltarDia(serie, dia, lista) + e))
        }
    }

    @Serializable
    @SerialName("borrarSerie")
    data class BorrarSerie(val serie: String) : OperacionEvento() {
        override fun aplicar(valores: Valores): Cambios {
            val lista = valores["entries"].lista.orEmpty()
            return mapOf("entries" to JsonArray(lista.filter { it["id"].comoId != serie && it["serieId"].comoId != serie }))
        }
    }

    /// No repite el mismo QR ni el mismo id.
    @Serializable
    @SerialName("entradaQR")
    data class AnadirQR(val eventoId: String, val id: String, val qr: String) : OperacionEvento() {
        override fun aplicar(valores: Valores): Cambios = Entradas.cambiarEntrada(valores, eventoId) { e ->
            val lista = e["entradas"].lista.orEmpty()
            if (qr.isEmpty() || lista.any { it["id"].comoId == id || it["qr"].texto == qr }) e
            else e.con("entradas" to JsonArray(lista + objeto("id" to js(id), "qr" to js(qr), "etiqueta" to js(""))))
        }
    }

    @Serializable
    @SerialName("quitarEntradaQR")
    data class QuitarQR(val eventoId: String, val id: String) : OperacionEvento() {
        override fun aplicar(valores: Valores): Cambios = Entradas.cambiarEntrada(valores, eventoId) { e ->
            val lista = e["entradas"].lista.orEmpty().filter { it["id"].comoId != id }
            if (lista.isEmpty()) e.sin("entradas") else e.con("entradas" to JsonArray(lista))
        }
    }
}

private object Entradas {
    val camposFormulario = setOf("title", "notes", "time", "date", "place", "eventType", "ocioTipo", "endTime")

    fun poner(e: JsonObject, campos: Map<String, String>): JsonObject = campos.entries.fold(e) { o, (k, v) ->
        // Sin hora de fin, el campo se quita (la web lo trata igual vacío que ausente).
        if (k !in camposFormulario) o else if (k == "endTime" && v.isEmpty()) o.sin(k) else o.con(k to js(v))
    }

    fun cambiarEntrada(valores: Valores, id: String, f: (JsonObject) -> JsonObject): Cambios {
        val lista = valores["entries"].lista.orEmpty()
        val n = lista.indexOfFirst { it["id"].comoId == id }
        val e = lista.getOrNull(n).objeto ?: return emptyMap()
        return mapOf("entries" to JsonArray(lista.toMutableList<JsonElement>().also { it[n] = f(e) }))
    }

    // serieSoltarDia. Si es el primero, la serie pasa a empezar en el siguiente; si no queda ninguno, se va.
    fun soltarDia(serie: String, f: LocalDate, lista: List<JsonElement>): List<JsonElement> {
        val n = lista.indexOfFirst { it["id"].comoId == serie }
        val e = lista.getOrNull(n).objeto ?: return lista
        var r = Repeticion.regla(e) ?: return lista
        val base = Repeticion.primerDia(e) ?: return lista
        fun con(x: JsonObject) = lista.toMutableList().also { it[n] = x }
        if (f < base) return lista
        if (f > base) {
            val salvo = r["salvo"].lista.orEmpty()
            return if (salvo.any { it.texto == f.toString() }) lista else con(e.con("repite" to r.con("salvo" to JsonArray(salvo + js(f.toString())))))
        }
        val otro = Repeticion.entre(e, f.plusDays(1), 1).firstOrNull() ?: return lista.filterIndexed { i, _ -> i != n }
        when (r["cada"].texto) {
            // Sin el ancla, una del día 31 que pasa a empezar en febrero se quedaría en el 28.
            "mes", "anio" -> if (r["ancla"].textoLleno == null) r = r.con("ancla" to js(base.toString()))
            "semana" -> if (r["dias"].lista.orEmpty().isEmpty()) r = r.con("dias" to JsonArray(listOf(js(Fechas.diaJs(base)))))
        }
        return con(e.con("repite" to r, "date" to js(otro.toString())))
    }
}

/// Una entrada con su QR: `qrB64` son los bytes tal cual; `qr`, el texto.
class EntradaQR(val id: String, val datos: ByteArray, val etiqueta: String) {
    companion object {
        fun de(e: JsonElement?): List<EntradaQR> = e["entradas"].lista.orEmpty().mapNotNull { x ->
            val datos = x["qrB64"].textoLleno?.let { runCatching { java.util.Base64.getMimeDecoder().decode(it) }.getOrNull() } ?: x["qr"].textoLleno?.toByteArray()
            if (datos == null || datos.isEmpty()) null else EntradaQR(x["id"].comoId ?: "", datos, x["etiqueta"].texto ?: "")
        }
    }
}

/// renderMobileEvents: los eventos por venir (una serie, en su próximo día) y los últimos pasados.
class VistaEventos(val proximos: List<Fila>, val pasados: List<Fila>) {
    class Fila(val evento: EventoDia, val dia: LocalDate)

    companion object {
        fun desde(doc: DocumentoBitacora, hoy: LocalDate): VistaEventos {
            val filas = doc.valor("entries").lista.orEmpty().mapNotNull { x ->
                val o = x.objeto ?: return@mapNotNull null
                val id = o["id"].comoId ?: return@mapNotNull null
                if (o["type"].texto != "event" || LecturaCalendario.esMarca(o, id)) return@mapNotNull null
                val base = Repeticion.primerDia(o) ?: return@mapNotNull null
                val dia = if (Repeticion.regla(o) == null) base else Repeticion.entre(o, hoy, 1).firstOrNull() ?: base
                Fila(LecturaCalendario.evento(o, id, "event", dia.year, dia = dia), dia)
            }
            val (prox, pas) = filas.partition { it.dia >= hoy }
            return VistaEventos(prox.sortedWith(compareBy({ it.dia }, { it.evento.hora ?: "" })), pas.sortedByDescending { it.dia }.take(30))
        }
    }
}
