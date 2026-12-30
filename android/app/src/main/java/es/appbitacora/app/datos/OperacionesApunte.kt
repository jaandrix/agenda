package es.appbitacora.app.datos

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import java.math.RoundingMode

// Bloque G (apuntar): lo que crea cada tipo de apunte y su registro en `apuntesRecientes`, con las mismas formas que
// apuntarCrear y apuntarQuitar (js/apuntar.js), así la web y el iPhone deshacen lo apuntado aquí y al revés.
@Serializable
sealed class OperacionApunte : Operacion() {
    abstract fun aplicar(valores: Valores): Cambios

    /// Añade un objeto a una lista de primer nivel (`entries`, `recurringTasks`), una sola vez.
    @Serializable
    @SerialName("anadirEnLista")
    data class AnadirEnLista(val clave: String, val dato: JsonObject) : OperacionApunte() {
        override val claves get() = listOf(clave)
        override fun aplicar(valores: Valores): Cambios {
            val lista = valores[clave].lista.orEmpty()
            val id = dato["id"].comoId ?: return emptyMap()
            return if (lista.any { it["id"].comoId == id }) emptyMap() else mapOf(clave to JsonArray(lista + dato))
        }
    }

    /// El registro rápido de la web (ptx_q_, manual); sin categoría queda pendiente de ajustar.
    @Serializable
    @SerialName("crearMovimiento")
    data class CrearMovimiento(val id: String, val ingreso: Boolean, val importe: String, val cuenta: String, val categoria: String?,
                               val fecha: String, val hora: String, val concepto: String) : OperacionApunte() {
        override val claves get() = listOf("financePro")
        override fun aplicar(valores: Valores): Cambios {
            val pro = valores["financePro"].objeto ?: return emptyMap()
            val d = importe.replace(',', '.').toBigDecimalOrNull()?.setScale(2, RoundingMode.HALF_UP) ?: return emptyMap()
            val lista = pro["transactions"].lista.orEmpty()
            if (d.signum() <= 0 || lista.any { it["id"].comoId == id }) return emptyMap()
            var t = objeto("id" to js(id), "date" to js(fecha), "hora" to js(hora), "account" to js(cuenta),
                "type" to js(if (ingreso) "income" else "expense"), "amount" to js(d), "manual" to js(true))
            t = if (categoria != null) t.con("category" to js(categoria)) else t.con("needsReview" to js(true))
            if (concepto.isNotEmpty()) t = t.con("note" to js(concepto))
            return mapOf("financePro" to pro.con("transactions" to JsonArray(lista + t)))
        }
    }

    @Serializable
    @SerialName("anadirCompra")
    data class AnadirCompra(val listaId: String, val textos: List<String>, val ids: List<String>) : OperacionApunte() {
        override val claves get() = listOf("listaCompra")
        override fun aplicar(valores: Valores): Cambios {
            var lc = valores["listaCompra"].objeto ?: JsonObject(emptyMap())
            val listas = lc["listas"].lista.orEmpty().toMutableList()
            if (listas.isEmpty()) listas.add(objeto("id" to js(listaId), "nombre" to js("Casa"), "items" to JsonArray(emptyList())))
            val actual = lc["actual"].comoId
            val n = listas.indexOfFirst { it["id"].comoId == listaId }.takeIf { it >= 0 } ?: listas.indexOfFirst { it["id"].comoId == actual }.coerceAtLeast(0)
            val l = listas[n].objeto ?: return emptyMap()
            val items = l["items"].lista.orEmpty().toMutableList()
            textos.forEachIndexed { k, texto ->
                val it = Compra.interpretar(texto)
                if (it.texto.isEmpty()) return@forEachIndexed
                val j = items.indexOfFirst { x -> x["hecho"].booleano != true && x["texto"].texto.orEmpty().lowercase() == it.texto.lowercase() }
                if (j >= 0) {
                    var o = items[j].objeto ?: return@forEachIndexed
                    if (it.cantidad.isNotEmpty()) o = o.con("cantidad" to js(it.cantidad))
                    if (it.precio != null) o = o.con("precio" to js(it.precio))
                    items[j] = o
                } else {
                    items.add(objeto("id" to js(ids.getOrElse(k) { "cmp_$k" }), "texto" to js(it.texto), "cantidad" to js(it.cantidad),
                        "precio" to (it.precio?.let { p -> js(p) } ?: JsonNull), "hecho" to js(false)))
                }
            }
            listas[n] = l.con("items" to JsonArray(items))
            lc = lc.con("listas" to JsonArray(listas))
            if (listas.none { it["id"].comoId == actual }) lc = lc.con("actual" to (listas[0]["id"] ?: js(listaId)))
            return mapOf("listaCompra" to lc)
        }
    }

    /// Añade a la nota de ese día o la crea. Va con su registro: si el apunte ya está registrado, no se repite.
    @Serializable
    @SerialName("anadirANota")
    data class AnadirANota(val id: String, val dia: String, val texto: String, val creada: String, val apunteId: String) : OperacionApunte() {
        override val claves get() = listOf("notes", "apuntesRecientes")
        override fun aplicar(valores: Valores): Cambios {
            if (valores["apuntesRecientes"].lista.orEmpty().any { it["id"].comoId == apunteId }) return emptyMap()
            val lista = valores["notes"].lista.orEmpty().toMutableList()
            val n = lista.indexOfFirst { it["date"].texto == dia }
            val o = lista.getOrNull(n).objeto
            if (o != null) {
                lista[n] = o.con("content" to js(listOf(o["content"].texto ?: "", texto).filter { it.isNotEmpty() }.joinToString("\n\n")))
            } else {
                lista.add(objeto("id" to js(id), "date" to js(dia), "content" to js(texto), "createdAt" to js(creada)))
            }
            return mapOf("notes" to JsonArray(lista))
        }
    }

    /// Un examen (`exams`) o un trabajo (`assignments`), con su evento en el calendario y, los trabajos, su tarea en el plan.
    @Serializable
    @SerialName("crearEntrega")
    data class CrearEntrega(val asignaturaId: String, val lista: String, val id: String, val titulo: String, val fecha: String, val hora: String?) : OperacionApunte() {
        override val claves get() = listOf("studies", "entries", "dayPlanner")
        override fun aplicar(valores: Valores): Cambios {
            if (lista != "exams" && lista != "assignments") return emptyMap()
            val st = valores["studies"].objeto ?: return emptyMap()
            val asignaturas = st["subjects"].lista.orEmpty().toMutableList()
            val i = asignaturas.indexOfFirst { it["id"].comoId == asignaturaId }
            val s = asignaturas.getOrNull(i).objeto ?: return emptyMap()
            val items = s[lista].lista.orEmpty()
            if (items.any { it["id"].comoId == id }) return emptyMap()
            var item = objeto("id" to js(id), "title" to js(titulo), "date" to js(fecha), "grade" to js(""), "weight" to js(""), "done" to js(false))
            if (!hora.isNullOrEmpty()) item = item.con("time" to js(hora))
            asignaturas[i] = s.con(lista to JsonArray(items + item))
            val r = linkedMapOf<String, JsonElement>("studies" to st.con("subjects" to JsonArray(asignaturas)))
            if (fecha.isEmpty()) return r
            val nombre = s["name"].texto ?: ""
            val visible = titulo.ifEmpty { "Sin título" }
            val entradas = valores["entries"].lista.orEmpty().toMutableList()
            val campos = arrayOf<Pair<String, JsonElement>>(
                "title" to js("${if (lista == "exams") "Examen" else "Entrega"}: $visible ($nombre)"), "date" to js(fecha), "time" to js(hora ?: ""))
            val n = entradas.indexOfFirst { it["linkedItemId"].comoId == id }
            val e = entradas.getOrNull(n).objeto
            if (e != null) {
                entradas[n] = e.con(*campos).let { if (it["eventType"].texto == "otro") it.con("eventType" to js("estudios")) else it }
            } else {
                entradas.add(objeto("id" to js("evt_$id"), "type" to js("event"), "eventType" to js("estudios"), "notes" to js(""), "linkedItemId" to js(id),
                    "linkedSubjectId" to js(asignaturaId), "linkedKind" to js(lista)).con(*campos))
            }
            r["entries"] = JsonArray(entradas)
            if (lista == "assignments") {
                val p = Planificador.planificador(valores["dayPlanner"])
                if (Planificador.buscar("planner_assign_$id", p) == null) {
                    // El día de entrega, sin hora, y la entrega en la fecha límite.
                    val t = objeto("id" to js("planner_assign_$id"), "time" to js(""), "title" to js("trabajo pendiente. $visible"),
                        "notes" to js(if (nombre.isEmpty()) "" else "Asignatura: $nombre"), "done" to js(false), "arrastrado" to js(false),
                        "linkedAssignmentId" to js(id))
                    r["dayPlanner"] = Planificador.poner(Limite.poner(t, fecha, hora), fecha, p).first
                }
            }
            return r
        }
    }

    @Serializable
    @SerialName("anadirClase")
    data class AnadirClase(val dia: String, val hora: String, val texto: String) : OperacionApunte() {
        override val claves get() = listOf("studies")
        override fun aplicar(valores: Valores): Cambios {
            val st = valores["studies"].objeto ?: return emptyMap()
            val horario = st["schedule"].objeto ?: JsonObject(emptyMap())
            val lista = horario[dia].lista.orEmpty()
            if (lista.any { it["time"].texto == hora && it["subject"].texto == texto }) return emptyMap()
            val nueva = (lista + objeto("time" to js(hora), "subject" to js(texto))).sortedBy { it["time"].texto ?: "" }
            return mapOf("studies" to st.con("schedule" to horario.con(dia to JsonArray(nueva))))
        }
    }

    /// Lo que ya estaba en Ocio se pone en marcha en vez de repetirlo. Solo toca el estado y las fechas.
    @Serializable
    @SerialName("ocioEnMarcha")
    data class OcioEnMarcha(val id: String, val estado: String, val hoy: String) : OperacionApunte() {
        override val claves get() = listOf("entries")
        override fun aplicar(valores: Valores): Cambios {
            val lista = valores["entries"].lista.orEmpty().toMutableList()
            val n = lista.indexOfFirst { it["id"].comoId == id }
            val o = lista.getOrNull(n).objeto ?: return emptyMap()
            val inicio = o["startDate"].textoLleno ?: hoy
            lista[n] = o.con("status" to js(estado), "startDate" to js(inicio), "endDate" to js(""), "date" to js(inicio))
            return mapOf("entries" to JsonArray(lista))
        }
    }

    @Serializable
    @SerialName("registrarApunte")
    data class RegistrarApunte(val dato: JsonObject) : OperacionApunte() {
        override val claves get() = listOf("apuntesRecientes")
        override fun aplicar(valores: Valores): Cambios {
            val lista = valores["apuntesRecientes"].lista.orEmpty()
            if (lista.any { it["id"].comoId == dato["id"].comoId }) return emptyMap()
            return mapOf("apuntesRecientes" to JsonArray((listOf<JsonElement>(dato) + lista).take(40)))
        }
    }

    /// Quita solo lo que creó ese apunte, por su id: nunca busca por título ni importe.
    @Serializable
    @SerialName("deshacerApunte")
    data class DeshacerApunte(val id: String) : OperacionApunte() {
        override val claves get() = listOf("apuntesRecientes", "dayPlanner", "entries", "financePro", "listaCompra", "notes", "studies", "recurringTasks")
        override fun aplicar(valores: Valores): Cambios {
            val lista = valores["apuntesRecientes"].lista.orEmpty().toMutableList()
            val n = lista.indexOfFirst { it["id"].comoId == id }
            val a = lista.getOrNull(n).objeto ?: return emptyMap()
            if (a["deshecho"].booleano == true) return emptyMap()
            lista[n] = a.con("deshecho" to js(true))
            return quitar(a["deshacer"], valores) + ("apuntesRecientes" to JsonArray(lista))
        }

        private fun quitarDe(valores: Valores, clave: String, id: String): Cambios {
            val l = valores[clave].lista ?: return emptyMap()
            return mapOf(clave to JsonArray(l.filter { it["id"].comoId != id }))
        }

        private fun quitar(dh: JsonElement?, valores: Valores): Cambios {
            when (dh["tipo"].texto) {
                "tarea" -> return OperacionPlan.BorrarTarea(dh["tareaId"].comoId ?: return emptyMap()).aplicar(valores)
                "evento" -> return quitarDe(valores, "entries", dh["eventoId"].comoId ?: return emptyMap())
                "recurrente" -> return quitarDe(valores, "recurringTasks", dh["id"].comoId ?: return emptyMap())
                "gasto" -> {
                    val pro = valores["financePro"].objeto ?: return emptyMap()
                    val l = pro["transactions"].lista ?: return emptyMap()
                    return mapOf("financePro" to pro.con("transactions" to JsonArray(l.filter { it["id"].comoId != dh["txId"].comoId })))
                }
                "compra" -> {
                    val fuera = dh["textos"].lista.orEmpty().mapNotNull { it.texto?.lowercase() }.toSet()
                    val lc = valores["listaCompra"].objeto ?: return emptyMap()
                    val listas = lc["listas"].lista.orEmpty().map { l ->
                        if (l["id"].comoId != dh["listaId"].comoId) l
                        else l.objeto!!.con("items" to JsonArray(l["items"].lista.orEmpty().filter { it["hecho"].booleano == true || it["texto"].texto.orEmpty().lowercase() !in fuera }))
                    }
                    return mapOf("listaCompra" to lc.con("listas" to JsonArray(listas)))
                }
                "nota" -> {
                    val texto = dh["texto"].textoLleno ?: return emptyMap()
                    val l = valores["notes"].lista.orEmpty().toMutableList()
                    val n = l.indexOfFirst { it["id"].comoId == dh["notaId"].comoId }
                    val o = l.getOrNull(n).objeto ?: return emptyMap()
                    val c = o["content"].texto ?: return emptyMap()
                    val i = c.lastIndexOf(texto)
                    if (i < 0) return emptyMap()
                    l[n] = o.con("content" to js(c.removeRange(i, i + texto.length).replace(Regex("\n{3,}"), "\n\n").trim()))
                    return mapOf("notes" to JsonArray(l))
                }
                "estudio" -> return quitarEstudio(dh, valores)
                "clase" -> {
                    val st = valores["studies"].objeto ?: return emptyMap()
                    var horario = st["schedule"].objeto ?: return emptyMap()
                    for (b in dh["bloques"].lista.orEmpty()) {
                        val dia = b["dia"].texto ?: continue
                        val l = horario[dia].lista?.toMutableList() ?: continue
                        val i = l.indexOfFirst { it["time"] == b["time"] && it["subject"] == b["subject"] }
                        if (i < 0) continue
                        l.removeAt(i)
                        horario = if (l.isEmpty()) horario.sin(dia) else horario.con(dia to JsonArray(l))
                    }
                    return mapOf("studies" to st.con("schedule" to horario))
                }
                else -> return emptyMap()
            }
        }

        private fun quitarEstudio(dh: JsonElement?, valores: Valores): Cambios {
            val lista = dh["lista"].texto?.takeIf { it == "exams" || it == "assignments" } ?: return emptyMap()
            val item = dh["id"].comoId ?: return emptyMap()
            val st = valores["studies"].objeto ?: return emptyMap()
            val asignaturas = st["subjects"].lista.orEmpty()
            if (asignaturas.none { s -> s[lista].lista.orEmpty().any { it["id"].comoId == item } }) return emptyMap()
            val r = linkedMapOf<String, JsonElement>()
            r["studies"] = st.con("subjects" to JsonArray(asignaturas.map { s ->
                val l = s[lista].lista
                if (l == null) s else s.objeto!!.con(lista to JsonArray(l.filter { it["id"].comoId != item }))
            }))
            valores["entries"].lista?.let { l -> r["entries"] = JsonArray(l.filter { it["linkedItemId"].comoId != item }) }
            if (lista == "assignments") r.putAll(OperacionPlan.BorrarTarea("planner_assign_$item").aplicar(valores))
            return r
        }
    }
}
