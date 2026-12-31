package es.appbitacora.app.datos

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull

// Propuestas (js/conector.js, BandejaView.swift y OperacionesConector.swift): lo que Claude, ChatGPT, Siri o el correo dejan
// en `conector_bandeja`. Lo automático se aplica solo; el dinero y lo que quita algo espera a que se valide. Lo que este
// móvil no sabe aplicar entero se queda en el servidor para la web.

data class FilaBandeja(val id: String, val op: JsonObject, val creado: String) {
    val ref get() = "ia_$id"
    val tipo get() = op["tipo"].texto ?: ""
}

/// Una línea de `registroConector`.
data class LineaBandeja(val ref: String, val resumen: String, val origen: String, val deshecho: Boolean, val sePuedeDeshacer: Boolean, val seDeshaceEnLaWeb: Boolean)

data class DescripcionBandeja(val tipo: String, val texto: String, val meta: String)

object Bandeja {
    const val MAXIMO = 300

    // OPS_AUTOMATICAS, OPS_QUITAR y opEspera.
    private val automaticas = setOf("evento", "presupuesto", "editar_evento", "entrada", "ocio", "tarjetas", "compra", "ticket", "receta", "proyecto", "apuntar", "correo", "pedido", "objetivo", "laboral", "carrera", "profe", "test", "listas",
        "tarea", "editar_tarea", "tarea_recurrente", "estudio_crear", "estudio_editar", "clase", "nota", "habito", "dia", "enlace", "deseo", "entrada_crear", "entrada_editar", "cambiar", "coleccionable", "plato")
    private val quitan = mapOf("plato" to setOf("quitar"), "deseo" to setOf("quitar"), "clase" to setOf("quitar"), "objetivo" to setOf("quitar", "hito_quitar"), "proyecto" to setOf("quitar"), "laboral" to setOf("cita_quitar"),
        "carrera" to setOf("quitar_perfil", "quitar_oferta"), "profe" to setOf("sesion_quitar"), "listas" to setOf("borrar_lista", "borrar", "quitar_hechas"), "presupuesto" to setOf("quitar"))

    private fun quitaAlgo(op: JsonObject): Boolean {
        val t = op["tipo"].texto ?: ""
        return (op["accion"].texto ?: "") in quitan[t].orEmpty() || (t == "laboral" && op["quitar"].lista.orEmpty().isNotEmpty())
    }

    fun espera(op: JsonObject) = op["tipo"].texto !in automaticas || op["espera"].booleano == true || quitaAlgo(op)

    // Una clave de `cambios` que no esté aquí la añadió la web después: aplicar solo parte perdería lo demás.
    private val cambiosTarea = setOf("titulo", "notas", "fecha", "hora", "sinFecha", "hecha", "fechaLimite", "horaLimite", "sinFechaLimite")

    fun sabeAplicar(op: JsonObject): Boolean = when (op["tipo"].texto) {
        "tarea", "correo", "evento", "pedido", "entrada", "nota", "habito", "tarea_recurrente", "enlace" -> true
        "editar_tarea" -> op["cambios"].objeto.orEmpty().keys.all { it in cambiosTarea }
        // Traspasos, ahorros e inversiones (`clase`) tocan además el fondo o la cuenta: los aplica la web.
        "movimiento" -> op["clase"] == null && op["importe"].decimal != null && op["type"].texto in listOf("expense", "income")
        "borrar" -> op["coleccion"].texto in listOf("tarea", "evento", "movimiento")
        // Las suscripciones y gastos fijos son dinero, y un archivo tiene una sola ficha: van a la web.
        "entrada_crear" -> op["entryType"].texto in listOf("travel", "birthday", "document") && op["datos"]["archivo"].textoLleno == null
        else -> false
    }

    fun origen(op: JsonObject) = if (op["origen"].texto == "siri") "Siri" else if (op["origen"].texto == "correo" || op["tipo"].texto == "correo") "tu correo" else "tu ia"

    fun describir(op: JsonObject): DescripcionBandeja {
        fun t(k: String) = op[k].texto ?: ""
        fun junto(vararg x: String) = x.filter { it.isNotEmpty() }.joinToString(", ")
        val importe = (op["importe"] as? JsonPrimitive)?.contentOrNull?.replace('.', ',') ?: ""
        val dinero = "$importe €, ${t("concepto").ifEmpty { "sin concepto" }}"
        val entra = t("type") == "income"
        return if (quitaAlgo(op)) DescripcionBandeja("quitar", t("resumen"), "se puede deshacer después") else when (t("tipo")) {
            "movimiento" -> when (t("clase")) {
                "traspaso" -> DescripcionBandeja("traspaso", dinero, junto(t("fecha"), "${t("cuenta")} a ${t("aCuenta")}"))
                "ahorro" -> DescripcionBandeja(if (entra) "vuelta de un ahorro" else "ahorro", dinero, junto(t("fecha"), t("cuenta")))
                "inversion" -> DescripcionBandeja("inversión", dinero, junto(t("fecha"), t("cuenta")))
                else -> DescripcionBandeja(if (entra) "nuevo ingreso" else "nuevo gasto", dinero, junto(t("fecha"), t("cuenta")))
            }
            "editar_movimiento" -> DescripcionBandeja("corregir movimiento", "«${t("resumen")}»", "")
            "importar" -> DescripcionBandeja("importar extracto", "${maxOf(0, t("csv").lines().count { it.isNotBlank() } - 1)} filas", t("cuenta"))
            "borrar" -> DescripcionBandeja("borrar ${t("coleccion")}", t("resumen"), "se puede deshacer después")
            "tarea" -> DescripcionBandeja("nueva tarea", "«${t("titulo")}»", t("fecha"))
            "evento" -> DescripcionBandeja("nuevo evento", "«${t("titulo")}»", t("fecha"))
            else -> DescripcionBandeja(t("tipo").replace('_', ' '), if (t("titulo").isEmpty()) t("resumen") else "«${t("titulo")}»", t("fecha"))
        }
    }

    private val fecha = Regex("\\bel (\\d{4}-\\d{2}-\\d{2})\\b")

    /// «el 2026-12-31» como «hoy» o «el 3 de enero».
    fun conFechas(texto: String, hoy: String) = fecha.replace(texto) { m ->
        if (m.groupValues[1] == hoy) "hoy" else Fechas.desdeIso(m.groupValues[1])?.let { "el ${it.dayOfMonth} de ${Fechas.meses[it.monthValue - 1]}" } ?: m.value
    }

    fun registro(doc: DocumentoBitacora): List<LineaBandeja> = doc.valor("registroConector").lista.orEmpty().mapNotNull { l ->
        val dh = l["deshacer"].objeto
        val deshecho = l["deshecho"].booleano == true
        val sabe = !deshecho && dh != null && sabeDeshacer(dh)
        LineaBandeja(l["id"].comoId ?: return@mapNotNull null, l["resumen"].texto ?: "", l["origen"].texto ?: "", deshecho, sabe, !deshecho && dh != null && !sabe)
    }

    /// Con `parche` (lo que cambió, campo a campo) y con el fondo de emergencia, lo deshace la web.
    fun sabeDeshacer(dh: JsonObject): Boolean {
        if (dh["parche"] != null || dh["emergencia"] != null) return false
        val col = dh["coleccion"].texto
        return when (dh["accion"].texto) {
            "quitar", "reinsertar" -> col in listOf("tarea", "evento", "movimiento")
            "entrada", "pedido_quitar", "habito_quitar", "recurrente_quitar", "enlace_quitar", "habito_activo", "recurrente_activo", "tarea", "nota" -> true
            else -> false
        }
    }

    fun fallida(ref: String, doc: DocumentoBitacora) = doc.valor("registroConector").lista.orEmpty().any { it["id"].comoId == ref && it["origen"].texto == "fallido" }
}

@Serializable
sealed class OperacionBandeja : Operacion() {
    abstract val ref: String
    override val claves get() = listOf("registroConector", "entries", "dayPlanner", "pedidos", "notes", "financePro", "studies", "recurringTasks", "habits", "links", "listasPanorama")
    abstract fun aplicar(valores: Valores): Cambios

    protected fun registrado(v: Valores) = v["registroConector"].lista.orEmpty().any { it["id"].comoId == ref }
    protected fun conLinea(v: Valores, cambios: Cambios, cuando: String, tipo: String, resumen: String, deshacer: JsonElement, origen: String): Cambios =
        cambios + ("registroConector" to JsonArray((listOf(objeto("id" to js(ref), "cuando" to js(cuando), "tipo" to js(tipo), "resumen" to js(resumen), "deshacer" to deshacer, "origen" to js(origen))) + v["registroConector"].lista.orEmpty()).take(Bandeja.MAXIMO)))

    @Serializable
    @SerialName("bandejaDescartar")
    data class Descartar(override val ref: String, val tipo: String, val resumen: String, val cuando: String) : OperacionBandeja() {
        override fun aplicar(valores: Valores): Cambios = if (registrado(valores)) emptyMap() else conLinea(valores, emptyMap(), cuando, tipo, resumen, JsonNull, "descartado")
    }

    /// `ref` es «ia_» más el id de la fila: si ya está en el historial, aquí o en la web, no hace nada.
    @Serializable
    @SerialName("bandejaAplicar")
    data class Aplicar(override val ref: String, val op: JsonObject, val origen: String, val cuando: String, val hoy: String, val ahoraMs: Long) : OperacionBandeja() {
        private class Hecho(val cambios: Cambios, val tipo: String, val resumen: String, val deshacer: JsonElement)

        override fun aplicar(valores: Valores): Cambios {
            if (registrado(valores)) return emptyMap()
            val h = if (Bandeja.sabeAplicar(op)) hacer(valores) else null
            if (h != null) return conLinea(valores, h.cambios, cuando, h.tipo, h.resumen, h.deshacer, origen)
            // Si ya está en algún dato es que estaba aplicada. Si no, queda dicho: la propuesta se borra del servidor.
            if (valores.any { (k, v) -> k != "registroConector" && v != null && "\"$ref\"" in v.toString() }) return emptyMap()
            val d = Bandeja.describir(op)
            val texto = listOf(d.tipo, d.texto).filter { it.isNotEmpty() }.joinToString(": ")
            return conLinea(valores, emptyMap(), cuando, op["tipo"].texto ?: "", "no se ha podido aplicar: ${texto.trimEnd('.')}.", JsonNull, "fallido")
        }

        // sinPuntoMedioConector.
        private fun t(k: String, o: JsonElement = op) = (o[k].texto ?: "").replace(" · ", ", ").replace("·", ",")
        private fun corto(x: String) = x.trim().let { if (it.length > 70) it.take(70) + "…" else it }
        private fun quitar(col: String) = objeto("accion" to js("quitar"), "coleccion" to js(col), "id" to js(ref))

        /// plazoPoner.
        private fun plazo(o: JsonObject, fecha: String, hora: String): JsonObject =
            if (Fechas.desdeIso(fecha) == null) o.sin("fechaLimite").sin("horaLimite")
            else o.con("fechaLimite" to js(fecha)).let { if (Fechas.horaValida(hora)) it.con("horaLimite" to js(hora)) else it.sin("horaLimite") }

        private fun hacer(v: Valores): Hecho? {
            fun lista(k: String) = v[k].lista.orEmpty()
            fun esta(k: String) = lista(k).any { it["id"].comoId == ref }
            val plan = Planificador.planificador(v["dayPlanner"])
            val tipo = op["tipo"].texto
            return when (tipo) {
                "tarea", "correo" -> {
                    if (Planificador.buscar(ref, plan) != null) return null
                    val correo = tipo == "correo"
                    val titulo = if (!correo) t("titulo") else if (t("asunto").isEmpty()) "Correo reenviado" else "Correo: " + t("asunto")
                    val notas = if (correo) listOf(if (t("de").isEmpty()) "" else "De " + t("de"), t("extracto")).filter { it.isNotEmpty() }.joinToString("\n") else t("notas")
                    val fecha = if (correo) "" else t("fecha")
                    val hora = if (correo) "" else t("hora")
                    val limite = if (correo) "" else t("fechaLimite")
                    val enDia = fecha.isNotEmpty() && hora.isNotEmpty()
                    val base = objeto("id" to js(ref), "title" to js(titulo), "done" to js(false))
                    val p = if (enDia) Planificador.poner(plazo(base.con("time" to js(hora), "notes" to js(notas)), limite, t("horaLimite")), fecha, plan).first
                    else Planificador.alPrincipioDePendientes(plazo(base.con("notes" to js(listOf(if (fecha.isEmpty()) "" else "para el " + (Fechas.desdeIso(fecha)?.let { Fechas.corta(it) } ?: fecha), notas).filter { it.isNotEmpty() }.joinToString(", "))), limite, t("horaLimite")), plan)
                    Hecho(mapOf("dayPlanner" to p), if (correo) "correo" else "tarea", if (correo) "correo «${corto(t("asunto").ifEmpty { t("de") })}» en tareas pendientes."
                    else "tarea «${corto(titulo)}»" + (if (enDia) " el $fecha a las $hora" else " en tareas pendientes") + (if (limite.isEmpty()) "" else ", para entregar el $limite") + ".", quitar("tarea"))
                }
                "editar_tarea" -> editarTarea(v, plan)
                "evento" -> if (esta("entries")) null else Hecho(mapOf("entries" to JsonArray(lista("entries") + objeto("id" to js(ref), "title" to js(t("titulo")), "type" to js("event"), "categoryId" to js("cat_evento"), "tags" to JsonArray(emptyList()),
                    "eventType" to js(t("eventType").ifEmpty { "otro" }), "date" to js(t("fecha")), "time" to js(t("hora")), "place" to js(t("lugar")), "notes" to js(t("notas"))))),
                    "evento", "evento «${corto(t("titulo"))}» el ${t("fecha")}" + (if (t("hora").isEmpty()) "." else " a las ${t("hora")}."), quitar("evento"))
                "pedido" -> {
                    val seg = t("seguimiento").uppercase()
                    if (esta("pedidos") || (seg.isNotEmpty() && lista("pedidos").any { it["seguimiento"].texto == seg })) return null
                    Hecho(mapOf("pedidos" to JsonArray(lista("pedidos") + objeto("id" to js(ref), "titulo" to js(t("titulo").ifEmpty { "Pedido" }), "tienda" to js(t("tienda").ifEmpty { t("transportista") }), "seguimiento" to js(seg), "url" to js(t("url")),
                        "fechaPedido" to js(t("fechaPedido").ifEmpty { hoy }), "fechaEstimada" to js(t("fechaEstimada")), "estado" to js("pedido"),
                        "historial" to JsonArray(listOf(objeto("fecha" to js(hoy), "estado" to js("pedido"), "nota" to js(t("nota").ifEmpty { "Llegó por tu correo" }))))))),
                        "pedido", "envío «${corto(t("titulo"))}»" + (if (t("tienda").isEmpty()) "." else " de ${t("tienda")}."), objeto("accion" to js("pedido_quitar"), "id" to js(ref)))
                }
                "entrada" -> {
                    val qr = op["qr"].texto ?: ""
                    val b64 = op["qrB64"].texto ?: ""
                    val ev = lista("entries").firstOrNull { it["id"].comoId == t("eventoId") }.objeto ?: return null
                    val l = ev["entradas"].lista.orEmpty()
                    if (l.any { it["id"].comoId == ref || (b64.isNotEmpty() && it["qrB64"].texto == b64) || (b64.isEmpty() && qr.isNotEmpty() && it["qr"].texto == qr) }) return null
                    val x = objeto("id" to js(ref), "qr" to js(qr), "etiqueta" to js(t("etiqueta"))).let { if (b64.isEmpty()) it else it.con("qrB64" to js(b64)) }
                    Hecho(mapOf("entries" to uno(lista("entries"), t("eventoId")) { it.con("entradas" to JsonArray(l + x)) }), "entrada", "entrada con QR para «${corto(ev["title"].texto ?: "")}».",
                        objeto("accion" to js("entrada"), "eventoId" to js(t("eventoId")), "id" to js(ref)))
                }
                "nota" -> nota(lista("notes"))
                "movimiento" -> {
                    val fp = v["financePro"].objeto ?: return null
                    val txs = fp["transactions"].lista.orEmpty()
                    if (txs.any { it["id"].comoId == ref } || fp["accounts"][t("cuenta")] == null) return null
                    val categoria = t("categoria")
                    var tx = objeto("id" to js(ref), "date" to js(t("fecha")), "account" to js(t("cuenta")), "type" to js(t("type")), "amount" to js(op["importe"].decimal ?: return null), "manual" to js(true), "needsReview" to js(categoria.isEmpty()))
                    if (categoria.isNotEmpty()) tx = tx.con("category" to js(categoria))
                    if (t("concepto").isNotEmpty()) tx = tx.con("note" to js(t("concepto")))
                    Hecho(mapOf("financePro" to fp.con("transactions" to JsonArray(txs + tx))), "movimiento", "${if (t("type") == "income") "ingreso" else "gasto"} de ${Bandeja.describir(op).texto.substringBefore(',' + " ")}, ${corto(t("concepto"))} (${t("fecha")}).", quitar("movimiento"))
                }
                "borrar" -> borrar(v, plan)
                "habito", "tarea_recurrente" -> {
                    val rutina = tipo == "habito"
                    val k = if (rutina) "habits" else "recurringTasks"
                    val linea = if (rutina) "rutina" else "recurrente"
                    val raiz = if (rutina) "habito" else "recurrente"
                    if (t("accion") == "crear") {
                        if (esta(k)) return null
                        val datos = op["datos"].objeto ?: JsonObject(emptyMap())
                        val fijo = objeto("id" to js(ref), "activo" to js(true), "completadas" to JsonObject(emptyMap()))
                        val o = if (rutina) JsonObject(datos + fijo + ("texto" to js(t("texto")))) else JsonObject(fijo + datos + ("id" to js(ref)))
                        Hecho(mapOf(k to JsonArray(lista(k) + o)), linea, if (rutina) "rutina nueva «${corto(t("texto"))}»." else "tarea recurrente «${corto(t("texto", datos))}» (${t("frecuencia", datos)}).", objeto("accion" to js("${raiz}_quitar"), "id" to js(ref)))
                    } else {
                        val id = op["id"].comoId ?: return null
                        val o = lista(k).firstOrNull { it["id"].comoId == id }.objeto ?: return null
                        val activo = op["activo"].booleano == true
                        Hecho(mapOf(k to uno(lista(k), id) { it.con("activo" to js(activo)) }), linea, (if (rutina) "rutina" else "tarea recurrente") + " «${corto(o["texto"].texto ?: "")}» " + (if (activo) "reactivada." else "en pausa."),
                            objeto("accion" to js("${raiz}_activo"), "id" to js(id), "antes" to js(o["activo"].booleano ?: true)))
                    }
                }
                "enlace" -> if (lista("links").any { it["id"].comoId == ref || it["url"].texto == op["url"].texto }) null
                else Hecho(mapOf("links" to JsonArray(listOf(objeto("id" to js(ref), "title" to js(t("titulo")), "url" to js(op["url"].texto ?: ""), "categoryId" to js(t("categoryId")), "createdAt" to js(cuando))) + lista("links"))),
                    "enlace", "enlace «${corto(t("titulo"))}».", objeto("accion" to js("enlace_quitar"), "id" to js(ref)))
                "entrada_crear" -> {
                    if (esta("entries")) return null
                    val clase = t("entryType")
                    val (nombre, categoria) = when (clase) { "travel" -> "viaje" to "cat_viaje"; "birthday" -> "cumpleaños" to "cat_general"; else -> "documento" to "cat_general" }
                    val o = JsonObject(objeto("categoryId" to js(categoria), "tags" to JsonArray(emptyList())) + (op["datos"].objeto.orEmpty() - "sinValidar") + objeto("id" to js(ref), "type" to js(clase)))
                    val f = Fechas.desdeIso(o["date"].texto ?: "")
                    val extra = if (f == null) "" else when (clase) { "travel" -> ", $f"; "document" -> ", caduca $f"; else -> ", %02d/%02d".format(f.dayOfMonth, f.monthValue) }
                    Hecho(mapOf("entries" to JsonArray(lista("entries") + o)), nombre, "$nombre «${corto(o["title"].texto ?: "")}»$extra.", quitar("evento"))
                }
                else -> null
            }
        }

        // moverTareaConector: con día y hora va a la línea de ese día; sin alguno de los dos, a pendientes sin día.
        private fun editarTarea(v: Valores, plan: JsonObject): Hecho? {
            val id = op["id"].comoId ?: return null
            val sitio = Planificador.buscar(id, plan) ?: return null
            val antes = Planificador.tareaEn(sitio, plan) ?: return null
            val dia = (sitio as? Planificador.Sitio.Dia)?.dia
            val n = when (sitio) { is Planificador.Sitio.Dia -> sitio.n; is Planificador.Sitio.Pendiente -> sitio.n }
            val c = op["cambios"].objeto ?: return null
            fun ct(k: String) = if (c[k].texto == null) null else t(k, c)
            var it = antes
            ct("titulo")?.let { x -> it = it.con("title" to js(x)) }
            ct("notas")?.let { x -> it = it.con("notes" to js(x)) }
            val sinLimite = c["sinFechaLimite"].booleano == true
            if (sinLimite) it = plazo(it, "", "")
            else if (ct("fechaLimite") != null) it = plazo(it, ct("fechaLimite")!!, ct("horaLimite") ?: "")
            else if (ct("horaLimite") != null && it["fechaLimite"].texto != null) it = plazo(it, it["fechaLimite"].texto!!, ct("horaLimite")!!)
            val sinFecha = c["sinFecha"].booleano == true
            val seMueve = ct("fecha") != null || ct("hora") != null || sinFecha
            val p = if (!seMueve) Planificador.cambiar(sitio, plan) { _ -> it } else {
                val sin = Planificador.quitar(sitio, plan).first
                val aDia = if (sinFecha) null else ct("fecha")?.ifEmpty { null } ?: dia
                val hora = if (sinFecha) "" else ct("hora")?.ifEmpty { null } ?: it["time"].texto ?: ""
                if (aDia != null && hora.isNotEmpty()) Planificador.poner(it.con("time" to js(hora)), aDia, sin).first else Planificador.alPrincipioDePendientes(it.sin("time"), sin)
            }
            var r: Cambios = mapOf("dayPlanner" to p)
            val hecha = c["hecha"].booleano
            if (hecha != null) r = r + Planificador.marcar(Operacion.MarcarTarea(id, hecha, ahoraMs), v + r)
            val que = listOf(if (hecha == true) "hecha" else if (hecha == false) "pendiente otra vez" else "",
                if (sinFecha) "a tareas pendientes" else if (seMueve) "al ${ct("fecha") ?: dia ?: "mismo día"}" + (ct("hora")?.let { h -> " a las $h" } ?: "") else "",
                if (ct("titulo") != null) "nuevo título" else "", if (sinLimite) "sin fecha límite" else ct("fechaLimite")?.let { f -> "fecha límite el $f" } ?: "").filter { x -> x.isNotEmpty() }.joinToString(", ")
            return Hecho(r, "cambio", "tarea «${corto(t("resumen"))}»: ${que.ifEmpty { "cambiada" }}.", objeto("accion" to js("tarea"), "id" to js(id),
                "antes" to objeto("item" to antes, "dia" to (dia?.let { d -> js(d) } ?: JsonNull), "i" to js(n))))
        }

        private fun nota(notas: List<JsonElement>): Hecho? {
            val fecha = t("fecha").ifEmpty { hoy }
            // Una carta cerrada no enseña su texto: lo que llega va a otra nota de ese día.
            fun suya(x: JsonElement) = x["date"].texto == fecha && x.objeto?.let { !Carta.cerrada(it) } == true
            val nueva = notas.none(::suya)
            val l = if (nueva) notas + objeto("id" to js("note_$ref"), "date" to js(fecha), "content" to js(""), "createdAt" to js(cuando)) else notas
            val i = l.indexOfFirst(::suya)
            var n = l[i].objeto ?: return null
            val refs = n["refsConector"].lista.orEmpty()
            if (refs.any { it.texto == ref }) return null
            val contenido = n["content"].texto ?: ""
            val antes = objeto("content" to js(contenido), "title" to (n["title"] ?: JsonNull))
            val titulo = t("titulo").trim()
            val usaTitulo = titulo.isNotEmpty() && n["title"].textoLleno == null && contenido.isBlank()
            if (usaTitulo) n = n.con("title" to js(titulo))
            val texto = listOf(if (usaTitulo) "" else titulo, t("texto").trim()).filter { it.isNotEmpty() }.joinToString("\n")
            val despues = listOf(contenido, texto).filter { it.isNotEmpty() }.joinToString("\n\n")
            n = n.con("content" to js(despues), "refsConector" to JsonArray(refs + js(ref)))
            return Hecho(mapOf("notes" to JsonArray(l.mapIndexed { k, x -> if (k == i) n else x })), "nota", "en la nota del $fecha: «${corto(titulo.ifEmpty { t("texto") })}».",
                objeto("accion" to js("nota"), "notaId" to (n["id"] ?: JsonNull), "antes" to antes, "despues" to js(despues), "titulo" to js(if (usaTitulo) titulo else ""), "nueva" to js(nueva)))
        }

        private fun borrar(v: Valores, plan: JsonObject): Hecho? {
            val id = op["id"].comoId ?: return null
            val col = t("coleccion")
            fun hecho(r: Cambios, item: JsonElement, dia: String?, i: Int) = Hecho(r, "borrado", "borrado: ${corto(t("resumen"))}.",
                objeto("accion" to js("reinsertar"), "coleccion" to js(col), "item" to item, "dia" to (dia?.let { js(it) } ?: JsonNull), "i" to js(i)))
            if (col == "tarea") {
                val s = Planificador.buscar(id, plan) ?: return null
                val item = Planificador.tareaEn(s, plan) ?: return null
                // Una hecha se desmarca antes: se lleva su marca del calendario y lo que tuviera enlazado.
                val r: Cambios = if (item["done"].booleano == true && s is Planificador.Sitio.Dia) Planificador.marcar(Operacion.MarcarTarea(id, false, ahoraMs), v) else emptyMap()
                val p = r["dayPlanner"].objeto ?: plan
                val ahora = Planificador.buscar(id, p) ?: return null
                val i = when (s) { is Planificador.Sitio.Dia -> s.n; is Planificador.Sitio.Pendiente -> s.n }
                return hecho(r + ("dayPlanner" to Planificador.quitar(ahora, p).first), item, (s as? Planificador.Sitio.Dia)?.dia, i)
            }
            val fp = v["financePro"].objeto
            val l = if (col == "evento") v["entries"].lista.orEmpty() else fp["transactions"].lista.orEmpty()
            val i = l.indexOfFirst { it["id"].comoId == id }
            if (i < 0) return null
            val quedan = JsonArray(l.filterIndexed { n, _ -> n != i })
            return hecho(if (col == "evento") mapOf("entries" to quedan) else mapOf("financePro" to fp!!.con("transactions" to quedan)), l[i], null, i)
        }
    }

    /// deshacerConector: quita o repone lo de esa línea y la marca `deshecho`.
    @Serializable
    @SerialName("bandejaDeshacer")
    data class Deshacer(override val ref: String) : OperacionBandeja() {
        override fun aplicar(valores: Valores): Cambios {
            val reg = valores["registroConector"].lista.orEmpty()
            val l = reg.firstOrNull { it["id"].comoId == ref }.objeto ?: return emptyMap()
            val dh = l["deshacer"].objeto ?: return emptyMap()
            if (l["deshecho"].booleano == true || !Bandeja.sabeDeshacer(dh)) return emptyMap()
            val r = hacer(dh, valores) ?: return emptyMap()
            return r + ("registroConector" to uno(reg, ref) { it.con("deshecho" to js(true)) })
        }

        private fun hacer(dh: JsonObject, v: Valores): Cambios? {
            val id = dh["id"].comoId ?: ""
            val accion = dh["accion"].texto ?: return null
            val col = dh["coleccion"].texto
            fun sin(k: String): Cambios = mapOf(k to JsonArray(v[k].lista.orEmpty().filter { it["id"].comoId != id }))
            fun plan(f: (JsonObject) -> JsonObject): Cambios = mapOf("dayPlanner" to f(Planificador.planificador(v["dayPlanner"])))
            fun movimientos(f: (List<JsonElement>) -> List<JsonElement>): Cambios? = v["financePro"].objeto?.let { fp -> mapOf("financePro" to fp.con("transactions" to JsonArray(f(fp["transactions"].lista.orEmpty())))) }
            return when (accion) {
                "quitar" -> when (col) {
                    "tarea" -> plan { p -> Planificador.buscar(id, p)?.let { Planificador.quitar(it, p).first } ?: p }
                    "evento" -> sin("entries")
                    else -> movimientos { l -> l.filter { it["id"].comoId != id } }
                }
                "reinsertar" -> {
                    val item = dh["item"].objeto ?: return null
                    val i = dh["i"].entero
                    fun meter(l: List<JsonElement>) = if (l.any { it["id"].comoId == item["id"].comoId }) l else (i ?: l.size).coerceIn(0, l.size).let { n -> l.take(n) + item + l.drop(n) }
                    when (col) {
                        "tarea" -> plan { p -> if (Planificador.buscar(item["id"].comoId ?: "", p) != null) p else enSuSitio(item, dh["dia"].textoLleno, ::meter, p) }
                        "evento" -> mapOf("entries" to JsonArray(meter(v["entries"].lista.orEmpty())))
                        else -> movimientos(::meter)
                    }
                }
                "entrada" -> mapOf("entries" to uno(v["entries"].lista.orEmpty(), dh["eventoId"].comoId ?: "") { e -> e.con("entradas" to JsonArray(e["entradas"].lista.orEmpty().filter { it["id"].comoId != id })) })
                "pedido_quitar" -> sin("pedidos")
                "habito_quitar" -> sin("habits")
                "recurrente_quitar" -> sin("recurringTasks")
                "enlace_quitar" -> sin("links")
                "habito_activo", "recurrente_activo" -> (if (accion == "habito_activo") "habits" else "recurringTasks").let { k -> mapOf(k to uno(v[k].lista.orEmpty(), id) { it.con("activo" to js(dh["antes"].booleano ?: true)) }) }
                "tarea" -> {
                    val item = dh["antes"]["item"].objeto ?: return null
                    plan { p ->
                        val libre = Planificador.buscar(id, p)?.let { Planificador.quitar(it, p).first } ?: p
                        enSuSitio(item, dh["antes"]["dia"].textoLleno, { l -> (dh["antes"]["i"].entero ?: l.size).coerceIn(0, l.size).let { n -> l.take(n) + item + l.drop(n) } }, libre)
                    }
                }
                "nota" -> nota(dh, v["notes"].lista.orEmpty())
                else -> null
            }
        }

        private fun enSuSitio(item: JsonObject, dia: String?, meter: (List<JsonElement>) -> List<JsonElement>, p: JsonObject): JsonObject =
            if (dia == null) p.con("backlog" to JsonArray(meter(p["backlog"].lista.orEmpty())))
            else (p["days"].objeto ?: JsonObject(emptyMap())).let { d -> p.con("days" to d.con(dia to JsonArray(meter(d[dia].lista.orEmpty())))) }

        // Solo se quita lo que añadió: lo escrito después se queda.
        private fun nota(dh: JsonObject, notas: List<JsonElement>): Cambios? {
            val nid = dh["notaId"].comoId ?: return null
            var n = notas.firstOrNull { it["id"].comoId == nid }.objeto ?: return null
            val antes = dh["antes"]["content"].texto ?: ""
            val anadido = (dh["despues"].texto ?: "").let { if (it.startsWith(antes)) it.drop(antes.length) else "" }
            if (anadido.isNotEmpty()) n = n.con("content" to js((n["content"].texto ?: "").replaceFirst(anadido, "").trim()))
            if (dh["titulo"].textoLleno != null && n["title"].texto == dh["titulo"].texto) n = n.sin("title")
            val refs = n["refsConector"].lista.orEmpty().filter { it.texto != ref }
            n = if (refs.isEmpty()) n.sin("refsConector") else n.con("refsConector" to JsonArray(refs))
            val sobra = dh["nueva"].booleano == true && n["content"].texto.isNullOrBlank() && n["title"].textoLleno == null
            return mapOf("notes" to if (sobra) JsonArray(notas.filter { it["id"].comoId != nid }) else uno(notas, nid) { n })
        }
    }

    protected fun uno(l: List<JsonElement>, id: String, f: (JsonObject) -> JsonObject) = JsonArray(l.map { x -> if (x is JsonObject && x["id"].comoId == id) f(x) else x })
}
