package es.appbitacora.app.datos

import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import java.text.Normalizer
import java.time.Instant
import java.time.LocalDate
import java.time.temporal.ChronoUnit

// InterpreteApuntar.swift: lo que entra y sale de js/apuntar.js (apuntar-puente.js). El intérprete es el mismo de la web.

@Serializable
data class ContextoApuntar(
    val uid: String = "",
    val categorias: List<Categoria> = emptyList(),
    val asignaturas: List<Asignatura> = emptyList(),
    /// Apartados apagados que cambian el tipo propuesto.
    val ocultos: List<String> = emptyList(),
) {
    @Serializable data class Categoria(val id: String, val type: String, val name: String)
    @Serializable data class Asignatura(val id: String, val name: String)

    companion object {
        fun desde(doc: DocumentoBitacora, uid: String) = ContextoApuntar(
            uid,
            doc.valor("financePro")["categories"].lista.orEmpty().mapNotNull { c -> c["id"].comoId?.let { Categoria(it, c["type"].texto ?: "", c["name"].texto ?: "") } },
            doc.valor("studies")["subjects"].lista.orEmpty().mapNotNull { s -> s["id"].comoId?.let { Asignatura(it, s["name"].texto ?: "") } },
            listOf("compra", "studies", "culture").filter { !Apartados.visible(it, doc) },
        )
    }
}

@Serializable data class DescripcionApunte(val texto: String = "", val falta: String = "")

@Serializable
data class CamposApunte(
    val fecha: String = "",
    val fechaDicha: Boolean = false,
    val fechaFin: String = "",
    val anioDicho: Boolean = false,
    val hora: String = "",
    val horaFin: String = "",
    val importe: String? = null,
    val ingreso: Boolean = false,
    val comprar: Boolean = false,
    val nota: Boolean = false,
    val titulo: String = "",
    val recurrencia: Recurrencia? = null,
    val estudio: Estudio? = null,
    val eventoTipo: String = "",
    val lugar: String = "",
    val cuenta: String = "",
    val categoria: String = "",
    val asignaturaId: String? = null,
    val asignaturaNombre: String? = null,
    /// Lo que no se puede guardar (una fecha que no existe): lo decide js/apuntar.js.
    val error: String? = null,
    val prioridad: String? = null,
    /// «antes del viernes»: la fecha es el plazo de una tarea sin día.
    val limite: Boolean? = null,
    /// Lo dicho de repetirse que no se puede guardar («cada trimestre»).
    val sinRepetir: String? = null,
) {
    @Serializable data class Recurrencia(val frecuencia: String = "diaria", val dias: List<String>? = null, val cada: Int? = null, val diaMes: Int? = null)
    @Serializable data class Estudio(val lista: String = "", val clase: String = "")
}

@Serializable
data class ApunteInterpretado(
    val texto: String,
    val tipo: String,
    val describir: Map<String, DescripcionApunte> = emptyMap(),
    val nada: Boolean = false,
    val r: CamposApunte = CamposApunte(),
) {
    companion object {
        // Un campo a null (o que esta versión no conoce) deja el valor de fábrica.
        private val json = Json { ignoreUnknownKeys = true; coerceInputValues = true }

        fun desdeJson(texto: String): List<ApunteInterpretado> = json.decodeFromString(ListSerializer(serializer()), texto)

        /// Sin intérprete (un móvil sin WebView): una tarea para hoy con lo escrito, sin adivinar nada.
        fun soloTarea(texto: String, hoy: LocalDate): ApunteInterpretado {
            val t = texto.trim()
            return ApunteInterpretado(t, "tarea", mapOf("tarea" to DescripcionApunte("tarea, hoy, sin hora, $t")), true, CamposApunte(fecha = hoy.toString(), titulo = t))
        }
    }
}

object TipoApunte {
    // APUNTAR_TIPOS y APUNTAR_TIPO_NOMBRE (js/apuntar.js).
    private val todos = listOf("tarea" to "tarea", "evento" to "evento", "gasto" to "gasto o ingreso", "compra" to "a la compra", "nota" to "nota",
        "cumple" to "cumpleaños", "examen" to "examen", "trabajo" to "trabajo o entrega", "recurrente" to "tarea que se repite",
        "clase" to "clase del horario", "viaje" to "viaje", "libro" to "libro", "serie" to "serie", "peli" to "película", "juego" to "videojuego")
    private val cortos = mapOf("gasto" to "gasto", "compra" to "compra", "trabajo" to "entrega", "clase" to "clase")

    fun nombre(tipo: String) = cortos[tipo] ?: todos.firstOrNull { it.first == tipo }?.second ?: tipo

    fun disponibles(ctx: ContextoApuntar) = todos.filter { (k, _) ->
        when (k) {
            "compra" -> "compra" !in ctx.ocultos
            "examen", "trabajo", "clase" -> "studies" !in ctx.ocultos
            "libro", "serie", "peli", "juego" -> "culture" !in ctx.ocultos
            else -> true
        }
    }

    /// El dibujo del catálogo (los mismos que el menú).
    fun icono(tipo: String) = when (tipo) {
        "evento", "cumple" -> "calendario"
        "examen", "clase", "trabajo" -> "estudios"
        "gasto" -> "finanzas"
        "compra" -> "despensa"
        "nota" -> "notas"
        "viaje" -> "viajes"
        "recurrente" -> "rutinas"
        "libro", "serie", "peli", "juego" -> "ocio"
        else -> "plan"
    }
}

class NoSePuedeApuntar(val motivo: String) : Exception(motivo)

data class ApunteCreado(val ops: List<Operacion>, val aviso: String)

// CrearApunte.swift: cada tipo en operaciones con los ids decididos de antemano (dos toques no duplican y reaplicar no
// repite), con su registro en `apuntesRecientes` al final para poder deshacerlo.
object CrearApunte {
    private val ocio = mapOf("libro" to "book", "serie" to "series", "peli" to "movie", "juego" to "game")
    private val categoriaOcio = mapOf("book" to "cat_libro", "series" to "cat_serie", "movie" to "cat_pelicula", "game" to "cat_videojuego")
    private val enMarcha = mapOf("book" to "Leyendo", "series" to "Viendo", "game" to "Jugando")
    private val diaClave = mapOf("lunes" to "lun", "martes" to "mar", "miercoles" to "mie", "jueves" to "jue", "viernes" to "vie", "sabado" to "sab", "domingo" to "dom")
    private val diasSemana = listOf("domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado")
    private val cuentas = setOf("efectivo", "bancos", "online")

    fun norm(t: String): String = Normalizer.normalize(t.lowercase(), Normalizer.Form.NFD).replace(Regex("\\p{Mn}+"), "")
    private fun clave(t: String) = norm(t).replace(Regex("[^a-z0-9]+"), " ").trim()

    fun crear(a: ApunteInterpretado, tipo: String, doc: DocumentoBitacora, ahoraMs: Long = System.currentTimeMillis()): ApunteCreado {
        val r = a.r
        if (!r.error.isNullOrEmpty()) falla(r.error)
        val instante = Instant.ofEpochMilli(ahoraMs)
        val hoy = Fechas.dia(instante).toString()
        var titulo = r.titulo
        if (r.comprar && tipo != "compra" && titulo.isNotEmpty() && !Regex("^comprar\\b", RegexOption.IGNORE_CASE).containsMatchIn(titulo)) {
            titulo = "Comprar " + titulo.replaceFirstChar { it.lowercase() }
        }
        val aviso = (a.describir[tipo]?.texto?.takeIf { it.isNotEmpty() } ?: a.texto).replaceFirstChar { it.uppercase() }
        val apunteId = Ids.nuevo("apn", ahoraMs, 4)
        val ops = mutableListOf<Operacion>()
        var deshacer: JsonObject = JsonObject(emptyMap())
        fun entrada(o: JsonObject) {
            ops.add(OperacionApunte.AnadirEnLista("entries", o))
            deshacer = objeto("tipo" to js("evento"), "eventoId" to o["id"]!!)
        }

        when (tipo) {
            "gasto" -> {
                val d = r.importe?.toBigDecimalOrNull()
                if (d == null || d.signum() <= 0) falla("falta el importe")
                if (doc.valor("financePro").objeto == null) falla("abre antes finanzas en la web para crear tus cuentas")
                val ultima = doc.valor("financePro")["transactions"].lista.orEmpty().lastOrNull { it["manual"].booleano == true && it["account"].texto != null }["account"].texto
                val cuenta = if (r.cuenta == "efectivo") "efectivo" else ultima?.takeIf { it in cuentas } ?: "bancos"
                val fecha = if (r.fechaDicha) r.fecha else hoy
                val hora = if (fecha == hoy) java.time.format.DateTimeFormatter.ofPattern("HH:mm:ss").format(instante.atZone(Fechas.madrid)) else ""
                val id = Ids.nuevo("ptx_q", ahoraMs)
                ops.add(OperacionApunte.CrearMovimiento(id, r.ingreso, r.importe, cuenta, r.categoria.ifEmpty { null }, fecha, hora, titulo))
                deshacer = objeto("tipo" to js("gasto"), "txId" to js(id))
            }
            "compra" -> {
                val lc = doc.valor("listaCompra")
                val listas = lc["listas"].lista.orEmpty()
                val listaId = (listas.firstOrNull { it["id"].comoId == lc["actual"].comoId } ?: listas.firstOrNull())["id"].comoId ?: "lista_$ahoraMs"
                val cosas = titulo.ifEmpty { a.texto }.split(Regex("\\n|,(?!\\d)|\\s+y\\s+")).map { it.trim() }.filter { it.isNotEmpty() }
                if (cosas.isEmpty()) falla("falta qué comprar")
                ops.add(OperacionApunte.AnadirCompra(listaId, cosas, cosas.map { Ids.nuevo("cmp", ahoraMs, 4) }))
                deshacer = objeto("tipo" to js("compra"), "listaId" to js(listaId), "textos" to JsonArray(cosas.map { js(Compra.interpretar(it).texto) }))
            }
            "nota" -> {
                val id = doc.valor("notes").lista.orEmpty().firstOrNull { it["date"].texto == hoy }["id"].comoId ?: "note_$ahoraMs"
                val texto = (if (r.nota) a.texto.replace(Regex("^\\s*(?:nota|idea|apunte|apuntar que)\\s*:\\s*", RegexOption.IGNORE_CASE), "") else a.texto).trim()
                ops.add(OperacionApunte.AnadirANota(id, hoy, texto, Fechas.isoUtc(ahoraMs), apunteId))
                deshacer = objeto("tipo" to js("nota"), "notaId" to js(id), "texto" to js(texto))
            }
            "cumple" -> {
                if (titulo.isEmpty()) falla("falta de quién es")
                val fecha = if (r.anioDicho) r.fecha else "2000-" + r.fecha.takeLast(5)
                val o = objeto("id" to js(Ids.nuevo("ap_cumple", ahoraMs)), "type" to js("birthday"), "categoryId" to js("cat_general"), "tags" to JsonArray(emptyList()),
                    "title" to js(titulo), "firstName" to js(titulo), "lastName" to js(""), "birthDate" to js(fecha), "date" to js(fecha))
                entrada(if (r.anioDicho) o else o.con("sinAnio" to js(true)))
            }
            "examen", "trabajo" -> {
                val aid = r.asignaturaId ?: falla("no encuentro la asignatura")
                val lista = if (tipo == "examen") "exams" else "assignments"
                val clase = r.estudio?.clase ?: ""
                val nombre = when {
                    tipo == "examen" -> if (clase.isNotEmpty() && clase != "examen") "Examen $clase" else "Examen"
                    titulo.isNotEmpty() && norm(titulo) != norm(r.asignaturaNombre ?: "") -> titulo
                    else -> "Entrega"
                }
                val id = Ids.nuevo("ap_est", ahoraMs)
                ops.add(OperacionApunte.CrearEntrega(aid, lista, id, nombre, r.fecha, r.hora.ifEmpty { null }))
                deshacer = objeto("tipo" to js("estudio"), "subjectId" to js(aid), "lista" to js(lista), "id" to js(id))
            }
            "recurrente" -> {
                if (titulo.isEmpty()) falla("falta qué hacer")
                val rc = r.recurrencia
                if (rc == null && !r.sinRepetir.isNullOrEmpty()) falla("«${r.sinRepetir}» no se puede repetir")
                val frecuencia = rc?.frecuencia ?: "diaria"
                val id = Ids.nuevo("ap_rec", ahoraMs)
                var o = objeto("id" to js(id), "activo" to js(true), "completadas" to JsonObject(emptyMap()), "texto" to js(titulo), "frecuencia" to js(frecuencia))
                if (frecuencia == "semanal") o = o.con("diasSemana" to JsonArray(rc?.dias.orEmpty().map { diasSemana.indexOf(it) }.filter { it >= 0 }.map { js(it) }))
                if (frecuencia == "mensual" && rc?.diaMes != null) o = o.con("diaMes" to js(rc.diaMes))
                if (frecuencia == "intervalo") o = o.con("intervaloDias" to js(maxOf(2, rc?.cada ?: 2)), "intervaloInicio" to js(if (r.fechaDicha) r.fecha else hoy))
                if (r.hora.isNotEmpty()) o = o.con("hora" to js(r.hora))
                ops.add(OperacionApunte.AnadirEnLista("recurringTasks", o))
                deshacer = objeto("tipo" to js("recurrente"), "id" to js(id))
            }
            "clase" -> {
                val dias = r.recurrencia?.dias.orEmpty()
                if (dias.isEmpty()) falla("faltan los días")
                if (r.hora.isEmpty()) falla("falta la hora")
                val horario = doc.valor("studies")["schedule"]
                val nuevos = dias.mapNotNull { diaClave[it] }.filter { k -> horario[k].lista.orEmpty().none { it["time"].texto == r.hora && it["subject"].texto == titulo } }
                if (nuevos.isEmpty()) falla("ya estaba en el horario")
                nuevos.forEach { ops.add(OperacionApunte.AnadirClase(it, r.hora, titulo)) }
                deshacer = objeto("tipo" to js("clase"), "bloques" to JsonArray(nuevos.map { objeto("dia" to js(it), "time" to js(r.hora), "subject" to js(titulo)) }))
            }
            "viaje" -> {
                if (titulo.isEmpty()) falla("falta el destino")
                entrada(objeto("id" to js(Ids.nuevo("ap_viaje", ahoraMs)), "type" to js("travel"), "categoryId" to js("cat_viaje"), "tags" to JsonArray(emptyList()),
                    "title" to js("Viaje a $titulo"), "destination" to js(titulo), "startDate" to js(r.fecha), "endDate" to js(r.fechaFin.ifEmpty { r.fecha }), "date" to js(r.fecha)))
            }
            in ocio -> {
                if (titulo.isEmpty()) falla("falta el título")
                val t = ocio.getValue(tipo)
                val ya = if (t == "movie") null else doc.valor("entries").lista.orEmpty().firstOrNull { it["type"].texto == t && clave(it["title"].texto ?: "") == clave(titulo) }
                val yaId = ya["id"].comoId
                if (yaId != null) {
                    ops.add(OperacionApunte.OcioEnMarcha(yaId, enMarcha.getValue(t), hoy))
                } else {
                    val o = objeto("id" to js(Ids.nuevo("ap_ocio", ahoraMs)), "type" to js(t), "categoryId" to js(categoriaOcio.getValue(t)), "tags" to JsonArray(emptyList()),
                        "date" to js(hoy), "rating" to js(0), "title" to js(titulo))
                    entrada(if (t == "movie") o.con("notes" to js("")) else o.con("status" to js(enMarcha.getValue(t)), "startDate" to js(hoy), "endDate" to js("")))
                }
            }
            else -> {
                if (titulo.isEmpty()) falla("falta qué es")
                val conLugar = if (r.lugar.isEmpty()) titulo else "$titulo en ${r.lugar}"
                val enDias = Fechas.desdeIso(r.fecha)?.let { ChronoUnit.DAYS.between(Fechas.diaLogico(instante), it) } ?: 0L
                val plazo = tipo == "tarea" && r.limite == true && r.fechaDicha
                if (plazo || (tipo == "tarea" && enDias in 0..2)) {
                    val id = Ids.nuevo(if (plazo) "backlog" else "planner", ahoraMs)
                    if (plazo) {
                        ops.add(OperacionPlan.CrearTarea(id, null, conLugar))
                        ops.add(OperacionPlan.LimiteTarea(id, r.fecha, r.hora.ifEmpty { null }))
                    } else {
                        ops.add(OperacionPlan.CrearTarea(id, r.fecha, conLugar, r.hora.ifEmpty { null }))
                    }
                    if (r.prioridad in OperacionPlan.PRIORIDADES) ops.add(OperacionPlan.ParcharTarea(id, mapOf("prioridad" to r.prioridad!!)))
                    deshacer = objeto("tipo" to js("tarea"), "tareaId" to js(id))
                } else {
                    entrada(objeto("id" to js(Ids.nuevo("evt", ahoraMs)), "type" to js("event"), "categoryId" to js("cat_evento"), "tags" to JsonArray(emptyList()),
                        "eventType" to js(r.eventoTipo.ifEmpty { if (r.estudio != null) "estudios" else "otro" }), "title" to js(titulo), "date" to js(r.fecha),
                        "time" to js(r.hora), "place" to js(r.lugar), "notes" to js(if (r.horaFin.isEmpty()) "" else "hasta las ${r.horaFin}")))
                }
            }
        }
        ops.add(OperacionApunte.RegistrarApunte(objeto("id" to js(apunteId), "cuando" to js(Fechas.isoUtc(ahoraMs)), "texto" to js(a.texto.trim()),
            "tipo" to js(tipo), "resumen" to js(aviso), "deshacer" to deshacer)))
        return ApunteCreado(ops, aviso)
    }

    private fun falla(motivo: String): Nothing = throw NoSePuedeApuntar(motivo)
}

data class ApunteReciente(val id: String, val texto: String, val tipo: String, val cuando: String, val deshecho: Boolean, val desdeLaWeb: Boolean) {
    companion object {
        fun lista(doc: DocumentoBitacora, ahora: Instant = Instant.now()): List<ApunteReciente> =
            doc.valor("apuntesRecientes").lista.orEmpty().mapNotNull { a ->
                val id = a["id"].comoId ?: return@mapNotNull null
                val z = a["cuando"].texto?.let { runCatching { Instant.parse(it) }.getOrNull() }?.atZone(Fechas.madrid)
                val cuando = when {
                    z == null -> ""
                    z.toLocalDate() == Fechas.dia(ahora) -> "%02d:%02d".format(z.hour, z.minute)
                    else -> "${z.dayOfMonth} ${Fechas.meses[z.monthValue - 1].take(3)}"
                }
                ApunteReciente(id, a["texto"].texto ?: "", a["tipo"].texto ?: "", cuando, a["deshecho"].booleano == true, a["deshacer"]["tipo"].texto == "conector")
            }
    }
}
