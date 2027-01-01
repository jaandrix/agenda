package es.appbitacora.app

import android.content.Intent
import android.graphics.Bitmap
import es.appbitacora.app.widgets.Widgets
import es.appbitacora.app.widgets.DatosWidget
import androidx.compose.ui.test.hasAnyDescendant
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.SemanticsActions
import android.widget.FrameLayout
import android.view.View
import android.graphics.Canvas
import android.content.res.Configuration
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.hasScrollToNodeAction
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.getBoundsInRoot
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import androidx.compose.ui.test.longClick
import androidx.compose.ui.test.onAllNodesWithContentDescription
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performImeAction
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.click
import es.appbitacora.app.nucleo.TransporteArchivos
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTextReplacement
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModelProvider
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import es.appbitacora.app.datos.ApunteInterpretado
import es.appbitacora.app.datos.ContextoApuntar
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.JsonBitacora
import es.appbitacora.app.datos.booleano
import es.appbitacora.app.datos.entero
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.lista
import es.appbitacora.app.datos.objeto
import es.appbitacora.app.datos.texto
import es.appbitacora.app.nucleo.ErrorRed
import es.appbitacora.app.nucleo.InterpreteApuntar
import es.appbitacora.app.nucleo.Respuesta
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File

// La app entera en el emulador contra una nube de mentira y con datos inventados: nunca habla con el servidor de verdad.
@OptIn(ExperimentalTestApi::class)
@RunWith(AndroidJUnit4::class)
class RecorridoTest {
    @get:Rule val ui = createEmptyComposeRule()

    private val hoy = Fechas.diaLogico()
    private class Nube(@Volatile var datos: JsonObject) {
        @Volatile var sinRed = false
        @Volatile var bandeja = emptyList<String>()
        @Volatile var archivos = listOf("1700000000000_seguro_del_coche.pdf", "1700000000001_factura.png")
        val gastos = java.util.concurrent.CopyOnWriteArrayList(listOf("""{"id":"g1","grupo_id":"gr","tipo":"gasto","titulo":"cena del viernes","importe":90.00,"pagado_por":"m2","modo":"igual","fecha":"2026-12-20","categoria":"comida",
            "reparto":[{"miembro":"m1","importe":30},{"miembro":"m2","importe":30},{"miembro":"m3","importe":30}]}"""))
        @Volatile var compartidos = """[{"id":"ec1","remitente_id":"u2","destinatario_id":"prueba","nota":"¿te vienes?","evento":{"title":"concierto en la plaza","date":"2027-01-09","time":"21:00","place":"Plaza Mayor","eventType":"concierto"}}]"""
        @Volatile var recomendaciones = """[{"id":3,"remitente_id":"u3","tipo":"book","entrada":{"title":"la casa de las olas","author":"Marta Gil","year":2020},"nota":"te va a encantar"}]"""
        fun huellas() = JsonObject(datos.mapValues { kotlinx.serialization.json.JsonPrimitive(it.value.toString().hashCode().toString()) })

        @Synchronized
        fun responder(metodo: String, url: String, cuerpo: String?): Respuesta {
            if (sinRed) throw ErrorRed.SinConexion
            fun sesion(factores: String) = """{"access_token":"t","refresh_token":"r","expires_in":3600,"user":{"id":"prueba","email":"prueba@ejemplo.test","factors":$factores}}"""
            return when {
                "auth/v1/token" in url -> Respuesta(200, sesion("""[{"id":"f1","factor_type":"totp","status":"verified"}]"""))
                url.endsWith("/challenge") -> Respuesta(200, """{"id":"reto"}""")
                url.endsWith("/verify") -> if ("123456" in cuerpo!!) Respuesta(200, sesion("[]")) else Respuesta(422, "{}")
                "logout" in url -> Respuesta(204, "")
                "functions/v1/cotizaciones" in url -> Respuesta(200, if ("buscar" in cuerpo!!) """{"resultados":[{"fuente":"coingecko","id":"bitcoin","nombre":"Bitcoin","simbolo":"BTC","tipo":"cripto"}]}"""
                    else """{"cripto":{"bitcoin":{"eur":50000,"cambio24h":1.5}},"valores":{}}""")
                "functions/v1/portadas" in url -> Respuesta(200, """{"resultados":[{"titulo":"El faro","autor":"Ana Ruiz","anio":2019,"imagen":"https://portadas.test/faro.png"},{"titulo":"El faro del fin","autor":"Otra","anio":2001,"imagen":"https://portadas.test/otra.png"}]}""")
                "rest/v1/recomendaciones" in url -> { if (metodo == "DELETE") recomendaciones = "[]"; Respuesta(200, recomendaciones) }
                "geocoding-api" in url -> Respuesta(200, """{"results":[{"name":"Edimburgo","latitude":55.95,"longitude":-3.19,"country_code":"GB","country":"Reino Unido","timezone":"Europe/London"}]}""")
                "api.open-meteo" in url -> Respuesta(200, """{"daily":{"time":["2027-01-04","2027-01-05"],"weather_code":[3,61],"temperature_2m_max":[7.4,5.6],"temperature_2m_min":[1.2,0.4],"precipitation_probability_max":[10,80]}}""")
                "functions/v1/seguimiento-pedidos" in url -> {
                    val p = datos["pedidos"].lista!![0].objeto!!
                    datos = JsonObject(datos + ("pedidos" to JsonArray(listOf(JsonObject(p + JsonBitacora.parseToJsonElement("""{"estado":"reparto","seguimientoAuto":{"eventos":[{"fecha":"2026-12-30T09:10:00","texto":"admitido en la oficina"},{"fecha":"2026-12-31T08:05:00","texto":"en reparto"}]}}""").objeto!!)))))
                    Respuesta(200, """{"resumen":[{"informe":[{"id":"x","de":"enviado","a":"reparto"}]}]}""")
                }
                "frankfurter" in url -> Respuesta(200, """{"rates":{"GBP":0.8512}}""")
                "leer_bitacora" in url -> Respuesta(200, """{"data":$datos,"updated_at":"x","huellas":${huellas()}}""")
                "object/list/documents" in url -> Respuesta(200, "[" + archivos.joinToString(",") { """{"name":"$it","id":"i-$it","metadata":{"size":245000}}""" } + """,{"name":"viewer","id":null,"metadata":null}]""")
                "object/move" in url -> {
                    val o = JsonBitacora.parseToJsonElement(cuerpo!!)
                    archivos = archivos.map { if ("prueba/$it" == o["sourceKey"].texto) o["destinationKey"].texto!!.removePrefix("prueba/") else it }
                    Respuesta(200, "{}")
                }
                "rest/v1/grupos_gastos_miembros" in url -> Respuesta(200, """[{"id":"m1","grupo_id":"gr","user_id":"prueba","nombre":"Lucía"},{"id":"m2","grupo_id":"gr","user_id":"u2","nombre":"Marta"},{"id":"m3","grupo_id":"gr","user_id":null,"nombre":"Nico"}]""")
                "rest/v1/grupos_gastos" in url -> Respuesta(200, """[{"id":"gr","nombre":"Fin de semana","descripcion":"la casa rural","creador_id":"prueba"}]""")
                "rest/v1/gastos_compartidos" in url -> { if (metodo == "POST") gastos.add(0, cuerpo!!); Respuesta(200, gastos.joinToString(",", "[", "]")) }
                "rest/v1/eventos_compartidos" in url -> { if (metodo == "DELETE") compartidos = "[]"; Respuesta(200, compartidos) }
                "rest/v1/conector_bandeja" in url -> {
                    if (metodo == "DELETE") bandeja = bandeja.filter { "\"id\":\"([^\"]+)\"".toRegex().find(it)!!.groupValues[1] !in url }
                    Respuesta(200, bandeja.joinToString(",", "[", "]"))
                }
                "rest/v1/amistades" in url -> Respuesta(200, """[{"friend_id":"u2","friend_nombre":"Marta"}]""")
                "rest/v1/solicitudes_amistad" in url -> Respuesta(200, """[{"id":7,"remitente_id":"u3","destinatario_id":"prueba","estado":"pendiente"}]""")
                "rest/v1/codigos_amigo" in url -> Respuesta(200, """[{"codigo":"ABCD2345"}]""")
                "rest/v1/perfiles_publicos" in url -> Respuesta(200, """[{"user_id":"u3","nombre_publico":"Rocío"},{"user_id":"prueba","nombre_publico":"Lucía"}]""")
                "guardar_bitacora" in url -> {
                    val o = JsonBitacora.parseToJsonElement(cuerpo!!)
                    val h = huellas()
                    if (o["p_huellas"].objeto!!.any { (k, v) -> (h[k].texto ?: "") != v.texto }) Respuesta(200, "false")
                    else { datos = JsonObject(datos + o["p_patch"].objeto!!); Respuesta(200, "true") }
                }
                else -> Respuesta(404, "{}")
            }
        }
    }

    private val nube = Nube(DocumentoBitacora.desde("""{"userName":"Lucía","apuntes":{"no":"tocar"},"claveNueva":[1,2,3],
        "apartadosConfig":{"perfil":"ambos","opcionales":{"compra":true,"studies":true,"projects":true,"links":true,"actualizaciones":true,"collectibles":true,"work":true,"tags":true,"graph":true,"profesorado":true}},
        "dayPlanner":{"days":{
            "${hoy.minusDays(1)}":[{"id":"v1","title":"devolver el libro","done":false}],
            "$hoy":[{"id":"t1","title":"regar las plantas","time":"","notes":"las del balcón","done":false,"prioridad":"alta"},
                    {"id":"t2","title":"enviar el informe","time":"17:30","notes":"","done":false,"fechaLimite":"$hoy","subtasks":[{"id":"s1","text":"revisar","done":true},{"id":"s2","text":"adjuntar","done":false}]}],
            "${hoy.plusDays(1)}":[{"id":"t3","title":"llamar al taller","time":"10:00","done":false}]},
          "backlog":[{"id":"b1","title":"ordenar las fotos"},{"id":"b2","title":"mirar vuelos","prioridad":"media"}]},
        "recurringTasks":[{"id":"r1","texto":"leer veinte minutos","activo":true,"frecuencia":"diaria","completadas":{}}],
        "entries":[{"id":"e1","type":"event","eventType":"futbol","title":"partido con los del trabajo","date":"$hoy","time":"20:00","place":"Polideportivo","tags":["equipo/fútbol"]},
          {"id":"e2","type":"birthday","title":"Marta","birthDate":"1996-${hoy.toString().drop(5).replace("02-29", "02-28")}"},
          {"id":"e3","type":"event","title":"clase de inglés","date":"${hoy.minusDays(7)}","time":"18:00","eventType":"estudios","repite":{"cada":"semana"}},
          {"id":"e4","type":"subscription","title":"Música","amount":10.99,"renewalDay":${hoy.dayOfMonth}}],
        "notes":[{"id":"n1","date":"${hoy.minusDays(1)}","content":"ideas para el viaje\nllevar la guía","createdAt":"${hoy.minusDays(1)}T09:00:00.000Z"}],
        "habits":[{"id":"h1","texto":"estirar","activo":true,"momento":"manana","frecuencia":{"tipo":"diaria"},"completadas":{"${hoy.minusDays(1)}":true,"${hoy.minusDays(2)}":true}},
          {"id":"h2","texto":"beber agua","activo":true,"momento":"","objetivoDia":8,"unidad":"vasos","cuentas":{"$hoy":2},"completadas":{}},
          {"id":"h3","texto":"nadar","activo":true,"momento":"tarde","frecuencia":{"tipo":"semana","veces":2},"completadas":{}}],
        "apuntesRecientes":[],"studies":{"subjects":[{"id":"a1","name":"Historia"}],"schedule":{}},
        "financeProfile":{"cashTarget":5000,"budgetPlans":{"${hoy.toString().take(7)}":{"salary":1500,"contributions":0,"allocations":[{"id":"a1","label":"Comida","amount":250,"categoryId":"cat_comida"}]}}},
        "financePro":{"accounts":{"efectivo":{"name":"Efectivo","balance0":60},"bancos":{"name":"Banco","balance0":900},"online":{"name":"Online","balance0":120}},"categories":[],"loQueNoEntiendo":[1],
          "transactions":[{"id":"m1","date":"${hoy.minusDays(40)}","account":"bancos","type":"income","amount":1500,"category":"cat_sueldo","note":"nómina"},
            {"id":"m2","date":"${hoy.minusDays(30)}","account":"bancos","type":"expense","amount":320.4,"category":"cat_vivienda","note":"alquiler"},
            {"id":"m3","date":"$hoy","account":"online","type":"expense","amount":45.2,"category":"cat_comida","note":"súper de la semana"},
            {"id":"m4","date":"$hoy","account":"bancos","type":"expense","amount":18,"note":"pago sin saber","needsReview":true}]},"listaCompra":{"listas":[],"actual":null},
        "profesorado":{"curso":{"fin":"${hoy.plusDays(60)}"},"festivos":["${hoy.plusDays(1)}"],"nombresFestivos":{"${hoy.plusDays(1)}":"fiesta local"},"notasDia":{},
            "clases":[{"id":"c1","nombre":"1º ESO A","materia":"Lengua","color":"#3f7be0","dias":[0,1,2,3,4,5,6],"alumnos":[{"id":"a1","nombre":"Ana"},{"id":"a2","nombre":"Bruno"}],"deberes":[{"id":"d1","titulo":"redacción","entrega":"${hoy.plusDays(3)}","entregados":{}}],"horario":[{"dia":${hoy.dayOfWeek.value % 7},"inicio":"09:00","fin":"09:55","aula":"aula 3"}]},
                {"id":"c2","nombre":"3º ESO B","materia":"Literatura","dias":[0,1,2,3,4,5,6]}],
            "sesiones":[{"id":"s0","claseId":"c1","fecha":"${hoy.minusDays(2)}","titulo":"el sujeto","hecha":true},{"id":"s1","claseId":"c1","fecha":"${hoy.minusDays(1)}","titulo":"el predicado","hecha":false},{"id":"s2","claseId":"c1","fecha":"$hoy","titulo":"oraciones simples","hecha":false},{"id":"s3","claseId":"c2","fecha":"$hoy","titulo":"traer el libro","hecha":null},{"id":"s4","claseId":"c1","fecha":"${hoy.plusDays(2)}","titulo":"repaso","hecha":false}]}}""").datos)

    private fun captura(nombre: String, quieta: Boolean = true) {
        if (quieta) ui.waitForIdle()
        Thread.sleep(500)
        val inst = InstrumentationRegistry.getInstrumentation()
        val carpeta = InstrumentationRegistry.getArguments().getString("additionalTestOutputDir")?.let { File(it) } ?: inst.targetContext.getExternalFilesDir(null)!!
        carpeta.mkdirs()
        inst.uiAutomation.takeScreenshot()?.let { b -> File(carpeta, "$nombre.png").outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 90, it) } }
    }

    private fun esperar(texto: String, conDescripcion: Boolean = false) =
        ui.waitUntilAtLeastOneExists(if (conDescripcion) hasContentDescription(texto) else hasText(texto, substring = true), 15_000)
    // Baja hasta la fila de una lista y la abre, aunque quede bajo la barra.
    private fun abrirFila(texto: String) {
        ui.waitUntil(10_000) {
            runCatching {
                ui.onNode(hasScrollToNodeAction()).performScrollToNode(hasText(texto))
                ui.onNodeWithText(texto).performSemanticsAction(androidx.compose.ui.semantics.SemanticsActions.OnClick)
            }.isSuccess
        }
    }
    private fun movimientos() = nube.datos["financePro"]["transactions"].lista.orEmpty()
    /// Espera a que no se mueva: con el teclado subiendo o bajando, el toque caía en otro sitio.
    private fun quieto(n: androidx.compose.ui.test.SemanticsNodeInteraction): androidx.compose.ui.test.SemanticsNodeInteraction {
        // La posición se lee en el hilo de la pantalla: desde el de la prueba podía coincidir con un dibujo y cerrar la app.
        fun donde() = n.fetchSemanticsNode().let { nodo -> ui.runOnUiThread { nodo.positionOnScreen } }
        var antes = donde()
        repeat(15) {
            Thread.sleep(150)
            val ahora = donde()
            if (ahora == antes) return n
            antes = ahora
        }
        return n
    }
    private fun tocar(texto: String) { ui.waitUntilAtLeastOneExists(hasText(texto), 10_000); quieto(ui.onNodeWithText(texto)).performClick() }
    /// Baja hasta algo en la lista que lo tenga: la de una hoja o la que quede debajo.
    private fun bajarA(que: androidx.compose.ui.test.SemanticsMatcher) = ui.waitUntil("está en una lista", 10_000) {
        val listas = ui.onAllNodes(hasScrollToNodeAction())
        listas.fetchSemanticsNodes().indices.reversed().any { try { listas[it].performScrollToNode(que); true } catch (_: AssertionError) { false } }
    }

    /// Una pastilla de una fila que se desliza.
    private fun pastilla(texto: String) { ui.waitUntilAtLeastOneExists(hasText(texto), 10_000); quieto(ui.onNodeWithText(texto).performScrollTo()).performClick() }
    private fun tocarIcono(que: String) { ui.waitUntilAtLeastOneExists(hasContentDescription(que), 10_000); quieto(ui.onNodeWithContentDescription(que)).performClick() }
    private fun cuando(que: String, f: () -> Boolean) = ui.waitUntil(que, 15_000) { f() }
    private fun plan() = nube.datos["dayPlanner"]
    private fun dia(d: String) = plan()["days"][d].lista.orEmpty()

    @Test
    fun recorrido() {
        val contexto = InstrumentationRegistry.getInstrumentation().targetContext
        entrar()
        abrirApp { escena ->
            // Acceso con dos pasos.
            esperar("entra con tu cuenta.")
            captura("01-acceso")
            ui.onNodeWithContentDescription("correo.").performTextInput("prueba@ejemplo.test")
            ui.onNodeWithContentDescription("contraseña.").performTextInput("inventada")
            tocar("entrar.")
            esperar("dos pasos.")
            ui.onNodeWithContentDescription("código de seis cifras.").performTextInput("000000")
            tocar("entrar.")
            esperar("ese código no es correcto")
            captura("02-dos-pasos")
            ui.onNode(hasSetTextAction()).performTextReplacement("123456")
            tocar("entrar.")

            // Inicio.
            esperar("hola, lucía.")
            captura("03-inicio")

            // Plan: marcar, desmarcar no hace falta; lo de ayer viene arrastrado.
            tocarIcono("plan")
            esperar("de otros días.")
            captura("04-plan")
            tocarIcono("marcar regar las plantas")
            cuando("marcada en la nube") { dia("$hoy").any { it["id"].texto == "t1" && it["done"].booleano == true } }
            assertEquals("\"tocar\"", nube.datos["apuntes"]["no"].toString())
            assertEquals("[1,2,3]", nube.datos["claveNueva"].toString())
            tocarIcono("marcar leer veinte minutos")
            cuando("recurrente en la nube") { nube.datos["recurringTasks"].lista!![0]["completadas"]["$hoy"].booleano == true }

            // Pausar una que se repite, y reanudarla desde «en pausa.».
            abrirFila("leer veinte minutos")
            tocar("pausar.")
            cuando("en pausa en la nube") { nube.datos["recurringTasks"].lista!![0]["activo"].booleano == false }
            abrirFila("leer veinte minutos")
            tocar("reanudar.")
            cuando("reanudada en la nube") { nube.datos["recurringTasks"].lista!![0]["activo"].booleano == true }

            // Mover con el menú de mantener pulsado.
            ui.onNodeWithText("enviar el informe", substring = true).performTouchInput { longClick() }
            esperar("pasar a mañana.")
            captura("05-plan-menu")
            tocar("pasar a mañana.")
            cuando("movida") { dia("${hoy.plusDays(1)}").any { it["id"].texto == "t2" } }

            // Crear.
            tocarIcono("nueva tarea")
            esperar("nueva tarea.")
            ui.onNodeWithContentDescription("qué hay que hacer.").performTextInput("comprar pilas")
            Thread.sleep(1_000) // la hoja se recoloca al salir el teclado
            captura("06-editor")
            assertTrue("el título queda bajo la hora", ui.onNodeWithText("nueva tarea.").getBoundsInRoot().top >= 60.dp)
            ui.onNodeWithText("fecha límite.").performScrollTo()
            tocar("media.")
            // Atrás con cambios pregunta, y «seguir.» los conserva.
            repeat(3) { if (!hay("¿descartar los cambios?")) atras() }
            esperar("¿descartar los cambios?")
            tocar("seguir.")
            ui.waitUntilDoesNotExist(hasText("¿descartar los cambios?"), 5_000)
            tocar("guardar.")
            cuando("creada") { dia("$hoy").any { it["title"].texto == "comprar pilas" && it["prioridad"].texto == "media" } }
            ui.waitUntilDoesNotExist(hasText("guardar."), 10_000)
            esperar("comprar pilas")

            // Abrir una existente con subtareas y añadir otra.
            ui.onNodeWithText("devolver el libro", substring = true).performClick()
            esperar("borrar tarea.")
            ui.onNodeWithContentDescription("+ subtarea.").performScrollTo().performTextInput("buscar el recibo")
            ui.onNodeWithContentDescription("+ subtarea.").performImeAction()
            cuando("subtarea") { dia("${hoy.minusDays(1)}").any { t -> t["subtasks"].lista.orEmpty().any { it["text"].texto == "buscar el recibo" } } }
            captura("07-editor-existente")
            volverDeHoja("borrar tarea.")

            // Apuntar dos cosas, sin red, y que suban al volver.
            nube.sinRed = true
            tocarIcono("apuntar")
            esperar("¿qué quieres apuntar?")
            captura("08-apuntar-vacio")
            ui.onNodeWithContentDescription("¿qué quieres apuntar?").performTextInput("dentista mañana a las 5 y comprar pan")
            esperar("2 cosas")
            captura("09-apuntar")
            ui.onAllNodesWithText("apuntar.").onLast().performClick()
            ui.waitUntilDoesNotExist(hasContentDescription("¿qué quieres apuntar?"), 10_000)
            esperar("sin conexión")
            captura("10-sin-conexion")
            assertTrue(nube.datos["apuntesRecientes"].lista!!.isEmpty())
            nube.sinRed = false
            cuando("lo apuntado sube solo") { nube.datos["apuntesRecientes"].lista!!.size == 2 }
            val e = nube.datos["entries"].lista!!.last { it["type"].texto == "event" && it["calendarLog"] == null }
            assertEquals("17:00", e["time"].texto)

            // Deshacer.
            tocarIcono("apuntar")
            esperar("lo último.")
            tocar("lo último.")
            esperar("lo que has apuntado.")
            captura("11-ultimos")
            ui.onAllNodesWithText("deshacer.").onFirst().performClick()
            cuando("deshecho") { nube.datos["apuntesRecientes"].lista!!.any { it["deshecho"].booleano == true } }
            volverDeHoja("lo que has apuntado.")

            // Calendario y menú.
            tocarIcono("calendario")
            esperar("partido con los del trabajo")
            captura("12-calendario")
            tocarIcono("menú")
            esperar("general.")
            captura("13-menu")
            ui.onNodeWithContentDescription("buscar un apartado.").performTextInput("plani")
            esperar("planificador")
            captura("14-menu-filtro")

            // Girar o recrear no pierde el sitio ni la sesión, y el oscuro se ve.
            escena.recreate()
            esperar("planificador")
            ui.onNodeWithContentDescription("buscar un apartado.").performTextReplacement("")
            esperar("general.")
            volverDelTeclado()
            ui.waitUntilAtLeastOneExists(hasContentDescription("inicio"), 10_000)
            tocarIcono("inicio")
            esperar("hola, lucía.")
            escena.onActivity { ViewModelProvider(it)[AppEstado::class.java].ponerApariencia("oscuro") }
            captura("15-inicio-oscuro")
            tocarIcono("plan")
            esperar("por hacer")
            captura("16-plan-oscuro")

            // Salir borra la copia de este móvil.
            escena.onActivity { ViewModelProvider(it)[AppEstado::class.java].salir() }
            esperar("entra con tu cuenta.")
            cuando("sin copia") { !File(contexto.filesDir, "bitacora/prueba").exists() }
        }
    }

    private fun entrar() {
        // Si otra prueba falla a medias, deja la sesión abierta: cada una empieza desde el acceso.
        val c = InstrumentationRegistry.getInstrumentation().targetContext
        listOf("ajustes", "sesion").forEach { c.getSharedPreferences(it, 0).edit().clear().commit() }
        Entorno.transporte = { metodo, url, _, cuerpo, _ -> nube.responder(metodo, url, cuerpo) }
        // Las portadas, de un color liso; lo demás sigue sin poder bajarse.
        val antes = Entorno.archivos
        if (antes !is ArchivosDePrueba) Entorno.archivos = ArchivosDePrueba(antes)
    }

    private class ArchivosDePrueba(private val otros: TransporteArchivos) : TransporteArchivos {
        override suspend fun bajar(url: String, cabeceras: Map<String, String>, destino: File, maximo: Long): Int {
            if ("portadas.test" !in url) return otros.bajar(url, cabeceras, destino, maximo)
            val b = Bitmap.createBitmap(200, 300, Bitmap.Config.ARGB_8888).apply { eraseColor(if ("faro" in url) 0xFF35506B.toInt() else 0xFF8A6A4A.toInt()) }
            destino.outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 90, it) }
            return 200
        }
        override suspend fun subir(url: String, cabeceras: Map<String, String>, origen: File) = otros.subir(url, cabeceras, origen)
    }

    /// Si algo falla, una captura de lo que había en pantalla: desde fuera del emulador no se ve otra cosa.
    private fun abrirApp(intento: Intent? = null, f: (ActivityScenario<MainActivity>) -> Unit) =
        (if (intento == null) ActivityScenario.launch(MainActivity::class.java) else ActivityScenario.launch<MainActivity>(intento)).use { e ->
            try { f(e) } catch (t: Throwable) {
                val donde = t.stackTrace.lastOrNull { it.className.startsWith("es.appbitacora.app.RecorridoTest") && it.methodName.none { c -> c == '$' } }?.methodName ?: "algo"
                runCatching { captura("fallo-$donde", quieta = false) }
                throw t
            }
        }

    private fun acceder() {
        esperar("entra con tu cuenta.")
        ui.onNodeWithContentDescription("correo.").performTextInput("prueba@ejemplo.test")
        ui.onNodeWithContentDescription("contraseña.").performTextInput("inventada")
        tocar("entrar.")
        esperar("dos pasos.")
        ui.onNodeWithContentDescription("código de seis cifras.").performTextInput("123456")
        // El teclado sube después de escribir y mueve el botón: un toque a medias se pierde.
        Thread.sleep(1_000)
        tocar("entrar.")
        esperar("hola, lucía.")
    }

    private fun abrirDelMenu(nombre: String) {
        tocarIcono("menú")
        // El menú recuerda por dónde ibas, así que no hay un texto fijo que esperar.
        for (n in 1..20) {
            Thread.sleep(500)
            val r = runCatching { ui.onNode(hasScrollToNodeAction()).performScrollToNode(hasText(nombre)) }
            if (r.isSuccess) break
            r.exceptionOrNull()!!.let { if (n == 20 || it !is AssertionError) throw it }
        }
        // Por accesibilidad y no con el dedo: la fila puede haber quedado justo debajo de la barra.
        ui.onAllNodesWithText(nombre).onLast().performSemanticsAction(androidx.compose.ui.semantics.SemanticsActions.OnClick)
    }

    // Lo que cuelga del menú, abriendo la app con un texto compartido desde otra.
    @Test
    fun apartados() {
        entrar()
        val contexto = InstrumentationRegistry.getInstrumentation().targetContext
        val compartir = Intent(contexto, MainActivity::class.java).setAction(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, "comprar entradas mañana")
        abrirApp(compartir) { escena ->
            acceder()
            esperar("comprar entradas mañana")
            captura("20-compartido")
            ui.onAllNodesWithText("apuntar.").onLast().performClick()
            cuando("lo compartido, en el plan") { dia("${hoy.plusDays(1)}").any { "entradas" in it["title"].texto.orEmpty() } }
            ui.waitUntilDoesNotExist(hasContentDescription("¿qué quieres apuntar?"), 10_000)

            // Rutinas.
            abrirDelMenu("rutinas")
            esperar("0 de 3 hoy.")
            captura("21-rutinas")
            tocarIcono("marcar estirar")
            cuando("rutina marcada") { nube.datos["habits"].lista!![0]["completadas"]["$hoy"].booleano == true }
            esperar("3 días seguidos.")
            tocarIcono("sumar uno a beber agua")
            cuando("un vaso más") { nube.datos["habits"].lista!![1]["cuentas"]["$hoy"].entero == 3 }
            ui.onNodeWithContentDescription("sumar uno a beber agua").performTouchInput { longClick() }
            esperar("poner el valor.")
            tocar("poner el valor.")
            esperar("hoy, de 8 vasos.")
            repeat(5) { tocarIcono("uno más") }
            captura("22-rutina-valor")
            tocar("guardar.")
            cuando("al llegar cuenta como hecha") { nube.datos["habits"].lista!![1]["completadas"]["$hoy"].booleano == true }
            ui.waitUntilDoesNotExist(hasText("hoy, de 8 vasos."), 10_000)
            tocarIcono("nueva rutina")
            esperar("cómo se marca.")
            ui.onNodeWithContentDescription("beber agua, leer, estirar…").performTextInput("leer")
            Thread.sleep(1_000)
            tocar("con un número.")
            captura("23-rutina-nueva")
            tocar("guardar.")
            cuando("rutina creada") { nube.datos["habits"].lista!!.any { it["texto"].texto == "leer" && it["objetivoDia"].entero == 8 } }
            ui.waitUntilDoesNotExist(hasText("cómo se marca."), 10_000)
            atras()
            esperar("general.")

            // Notas, con una carta con llave.
            abrirDelMenu("notas")
            esperar("1 nota.")
            tocar("ideas para el viaje")
            esperar("copiar.")
            ui.onNodeWithContentDescription("escribe una nota.").performTextInput("para mí, dentro de un tiempo")
            esperar("suelta.")
            tocar("suelta.")
            captura("24-notas")
            tocar("guardar.")
            cuando("nota suelta") { nube.datos["notes"].lista!!.any { it["suelta"].booleano == true && it["content"].texto == "para mí, dentro de un tiempo" } }
            esperar("sueltas.")
            ui.onNode(hasText("para mí, dentro de un tiempo") and hasSetTextAction().not()).performClick()
            esperar("cerrar con llave.")
            tocar("cerrar con llave.")
            esperar("se abre.")
            captura("25-carta")
            tocar("cerrarla.")
            cuando("carta cerrada") { nube.datos["notes"].lista!!.any { it["carta"]["texto"].texto == "para mí, dentro de un tiempo" && it["content"].texto == "" } }
            esperar("carta con llave.")
            assertTrue("se ve el texto de una carta cerrada", !hay("para mí, dentro de un tiempo"))
            captura("26-notas-carta")
            ui.waitUntilDoesNotExist(hasText("se abre."), 10_000)
            ui.waitUntilAtLeastOneExists(hasText("abrir la carta."), 10_000)
            tocar("abrir la carta.")
            esperar("aún no es el momento.")
            tocar("abrirla ya.")
            cuando("carta abierta") { nube.datos["notes"].lista!!.any { it["carta"]["abierta"].texto != null && it["content"].texto == "para mí, dentro de un tiempo" } }

            // Finanzas: las cifras del motor, un gasto, cambiarlo, buscarlo y borrarlo.
            abrirDelMenu("finanzas")
            ui.waitUntilAtLeastOneExists(hasText("2196,40", substring = true), 60_000)
            captura("30-finanzas")
            tocar("gasto.")
            ui.waitUntilAtLeastOneExists(hasContentDescription("0,00"), 15_000)
            ui.onNodeWithContentDescription("0,00").performTextInput("12,35")
            ui.onNodeWithContentDescription("nota, si quieres.").performScrollTo().performTextInput("merienda")
            Thread.sleep(1_000)
            captura("31-movimiento")
            ui.onNodeWithText("comida y bebida").performScrollTo().performClick()
            captura("32-movimiento-categoria")
            tocar("guardar.")
            cuando("gasto en la nube") { movimientos().any { it["note"].texto == "merienda" && it["amount"].toString() == "12.35" && it["category"].texto == "cat_comida" && it["account"].texto == "efectivo" } }
            assertEquals("[1]", nube.datos["financePro"]["loQueNoEntiendo"].toString())
            ui.waitUntilDoesNotExist(hasContentDescription("0,00"), 10_000)
            esperar("2184,05")
            tocar("plan.")
            esperar("presupuestos.")
            captura("33-plan-mes")
            tocar("cambiar.")
            ui.waitUntilAtLeastOneExists(hasContentDescription("importe de Comida"), 15_000)
            ui.onNodeWithContentDescription("importe de Comida").performScrollTo().performTextReplacement("275,50")
            Thread.sleep(1_500)
            captura("33b-reparto")
            tocar("guardar planificación.")
            cuando("reparto en la nube") { nube.datos["financeProfile"]["budgetPlans"][hoy.toString().take(7)]["allocations"].lista.orEmpty().any { it["amount"].toString() == "275.5" } }
            ui.waitUntilDoesNotExist(hasText("guardar planificación."), 10_000)
            tocar("movimientos.")
            esperar("buscar un movimiento.", conDescripcion = true)
            esperar("nómina")
            captura("34-movimientos")
            ui.onNodeWithContentDescription("buscar un movimiento.").performTextInput("merien")
            ui.waitUntilDoesNotExist(hasText("nómina"), 10_000)
            tocar("merienda")
            esperar("borrar movimiento.")
            ui.onNodeWithText("borrar movimiento.").performScrollTo().performClick()
            esperar("¿borrar este movimiento?")
            tocar("borrar.")
            cuando("borrado") { movimientos().none { it["note"].texto == "merienda" } }
            ui.waitUntilDoesNotExist(hasText("borrar movimiento."), 10_000)
            tocar("resumen.")
            esperar("fin de mes.")
            captura("35-resumen")
            tocar("cuentas.")
            esperar("1 movimiento por ajustar.")
            tocar("1 movimiento por ajustar.")
            esperar("por ajustar.")
            tocar("pago sin saber")
            ui.waitUntilAtLeastOneExists(hasText("borrar movimiento."), 15_000)
            ui.onNodeWithText("ocio").performScrollTo().performClick()
            tocar("guardar.")
            cuando("revisado") { movimientos().any { it["id"].texto == "m4" && it["category"].texto == "cat_ocio" && it["needsReview"].booleano != true } }
            ui.waitUntilDoesNotExist(hasText("guardar."), 10_000)
            tocarIcono("tapar las cifras")
            esperar("•••")
            captura("36-finanzas-tapadas")
            tocarIcono("enseñar las cifras")

            // Mantener pulsado el menú enseña lo que más se abre.
            ui.onNodeWithContentDescription("menú").performTouchInput { longClick() }
            esperar("más usados.")
            captura("27-mas-usados")
            volverDeHoja("más usados.")

            escena.onActivity { ViewModelProvider(it)[AppEstado::class.java].ponerApariencia("oscuro") }
            abrirDelMenu("rutinas")
            esperar("de 4 hoy.")
            captura("28-rutinas-oscuro")
            abrirDelMenu("finanzas")
            esperar("2196,40")
            captura("37-finanzas-oscuro")
            escena.onActivity { ViewModelProvider(it)[AppEstado::class.java].salir() }
            esperar("entra con tu cuenta.")
        }
    }

    private fun atras() {
        InstrumentationRegistry.getInstrumentation().uiAutomation.executeShellCommand("input keyevent 4").close()
        Thread.sleep(700)
    }

    private fun hay(texto: String) = ui.onAllNodesWithText(texto).fetchSemanticsNodes().isNotEmpty()

    /// Atrás cierra primero el teclado, si está, y después la hoja.
    private fun volverDeHoja(texto: String) {
        repeat(3) { if (hay(texto)) atras() }
        ui.waitUntilDoesNotExist(hasText(texto), 10_000)
    }

    private fun volverDelTeclado() {
        if (ui.onAllNodesWithContentDescription("inicio").fetchSemanticsNodes().isEmpty()) atras()
    }

    @Test
    fun elInterpreteDaLoMismoQueLaWeb() = runBlocking {
        val inst = InstrumentationRegistry.getInstrumentation()
        val banco = JsonBitacora.parseToJsonElement(inst.context.assets.open("apuntar-casos.json").use { it.readBytes().toString(Charsets.UTF_8) })
        val ctx = JsonBitacora.decodeFromString(ContextoApuntar.serializer(), banco["contexto"].toString())
        val i = InterpreteApuntar(inst.targetContext)
        val a = banco["ahora"].lista!!.map { it.entero!! }
        i.fijarAhora(a[0], a[1], a[2], a[3])
        val distintas = banco["casos"].lista!!.filter { c -> i.interpretar(c["frase"].texto!!, null, ctx) != ApunteInterpretado.desdeJson(c["cosas"].toString()) }
        assertEquals(emptyList<String>(), distintas.map { it["frase"].texto!!.take(80) })
    }

    // Eventos: crear uno que se repite, cambiar solo un día, su ficha y borrarlo.
    @Test
    fun eventos() {
        entrar()
        abrirApp {
            acceder()
            fun eventos() = nube.datos["entries"].lista.orEmpty().filter { it["type"].texto == "event" && it["calendarLog"] == null }
            abrirDelMenu("eventos")
            esperar("el próximo.")
            captura("40-eventos")
            tocarIcono("nuevo evento")
            ui.waitUntilAtLeastOneExists(hasContentDescription("qué es."), 10_000)
            ui.onNodeWithContentDescription("qué es.").performTextInput("coro")
            Thread.sleep(1_000)
            captura("41-evento-nuevo")
            ui.onNodeWithText("cada día.").performScrollTo().performClick()
            // Con el teclado abierto, la fila queda debajo: antes se baja la hoja.
            ui.onNode(SemanticsMatcher.keyIsDefined(SemanticsProperties.VerticalScrollAxisRange) and hasAnyDescendant(hasText("se repite.")))
                .performSemanticsAction(SemanticsActions.ScrollBy) { it(0f, 5_000f) }
            Thread.sleep(700)
            ui.onNodeWithText("concierto.").performScrollTo().performClick()
            captura("42-evento-repite")
            tocar("guardar.")
            cuando("serie en la nube") { eventos().any { it["title"].texto == "coro" && it["repite"]["cada"].texto == "dia" && it["eventType"].texto == "concierto" } }
            ui.waitUntilDoesNotExist(hasText("guardar."), 10_000)

            // Cambiar solo hoy.
            ui.onNode(hasScrollToNodeAction()).performScrollToNode(hasText("coro"))
            tocar("coro")
            esperar("cada día")
            captura("43-ficha-serie")
            tocar("editar.")
            esperar("¿qué quieres cambiar?")
            captura("44-solo-ese-dia")
            ui.onNodeWithText("solo el", substring = true).performClick()
            ui.waitUntilAtLeastOneExists(hasContentDescription("dónde."), 10_000)
            ui.onNodeWithContentDescription("dónde.").performTextInput("parroquia")
            tocar("guardar.")
            cuando("suelto") { eventos().any { it["place"].texto == "parroquia" && it["serieId"].texto != null && it["repite"] == null } }
            assertTrue(eventos().any { it["title"].texto == "coro" && it["repite"] != null && it["date"].texto == "${hoy.plusDays(1)}" })
            ui.waitUntilDoesNotExist(hasText("guardar."), 10_000)

            // Desde el calendario, la ficha del partido, y borrarlo.
            tocarIcono("calendario")
            ui.onNode(hasScrollToNodeAction()).performScrollToNode(hasText("partido con los del trabajo"))
            tocar("partido con los del trabajo")
            esperar("una hora antes")
            captura("45-ficha-partido")
            tocar("borrar.")
            esperar("¿borrar este evento?")
            ui.onAllNodesWithText("borrar.").onLast().performClick()
            cuando("borrado") { eventos().none { it["id"].texto == "e1" } }
        }
    }

    // Avisos (cumpleaños, automáticos, «recordarme» que suena de verdad), ajustes y el bloqueo con el PIN del emulador.
    @Test
    fun avisosYAjustes() {
        entrar()
        val inst = InstrumentationRegistry.getInstrumentation()
        val contexto = inst.targetContext
        fun shell(orden: String) = android.os.ParcelFileDescriptor.AutoCloseInputStream(inst.uiAutomation.executeShellCommand(orden)).use { String(it.readBytes()) }
        if (android.os.Build.VERSION.SDK_INT >= 33) shell("pm grant ${contexto.packageName} android.permission.POST_NOTIFICATIONS")
        val centro = contexto.getSystemService(android.app.NotificationManager::class.java)
        abrirApp { escena ->
            acceder()
            abrirDelMenu("avisos")
            esperar("1 cumpleaños.")
            captura("50-avisos")
            tocarIcono("avisar de los eventos.")
            tocarIcono("nuevo cumpleaños")
            ui.waitUntilAtLeastOneExists(hasContentDescription("de quién es."), 10_000)
            ui.onNodeWithContentDescription("de quién es.").performTextInput("Berta")
            Thread.sleep(1_000)
            captura("51-cumple")
            tocar("guardar.")
            cuando("cumpleaños") { nube.datos["entries"].lista.orEmpty().any { it["title"].texto == "Berta" && it["sinAnio"].booleano == true && it["birthDate"].texto!!.startsWith("2000-") } }
            ui.waitUntilDoesNotExist(hasText("guardar."), 10_000)

            // Un recordatorio puesto en otro dispositivo suena aquí solo, y a la vez se guarda el del partido.
            Thread.sleep(4_000) // La app rehace sus avisos 1,5 s después de sincronizar: que no pise este.
            val ms = System.currentTimeMillis() + 12_000
            es.appbitacora.app.nucleo.ProgramadorAvisos.reconciliar(contexto, listOf(es.appbitacora.app.datos.Aviso("prueba", "regar las plantas", "a las 10:00.", ms, "planner")))
            val fin = System.currentTimeMillis() + 60_000
            while (System.currentTimeMillis() < fin && centro.activeNotifications.none { it.tag == "prueba" }) Thread.sleep(500)
            assertTrue("el aviso no ha sonado", centro.activeNotifications.any { it.tag == "prueba" })
            captura("52-aviso-puesto")

            // Ajustes: apagar un apartado lo quita del menú.
            abrirDelMenu("ajustes")
            esperar("eres.")
            captura("53-ajustes")
            ui.onNode(hasScrollToNodeAction()).performScrollToNode(hasText("despensa."))
            tocarIcono("despensa.")
            cuando("apartado apagado") { nube.datos["apartadosConfig"]["opcionales"]["compra"].booleano == false }
            captura("54-apartados")

            // Bloqueo.
            shell("locksettings set-pin 1234")
            try {
                escena.moveToState(androidx.lifecycle.Lifecycle.State.CREATED)
                escena.moveToState(androidx.lifecycle.Lifecycle.State.RESUMED)
                ui.onNode(hasScrollToNodeAction()).performScrollToNode(hasContentDescription("pedir la huella al abrir."))
                tocarIcono("pedir la huella al abrir.")
                Thread.sleep(3_000)
                capturaSola("55-pide-pin")
                shell("input text 1234")
                shell("input keyevent 66")
                cuando("bloqueo puesto") { contexto.getSharedPreferences("ajustes", 0).getBoolean("bloqueo", false) }
                Thread.sleep(1_500)
                shell("input keyevent 3")
                Thread.sleep(2_000)
                shell("am start -n ${contexto.packageName}/es.appbitacora.app.MainActivity")
                Thread.sleep(3_000)
                capturaSola("56-bloqueada-pin")
                shell("input keyevent 4")
                Thread.sleep(1_500)
                esperar("bloqueada.")
                Thread.sleep(1_500)
                capturaSola("57-bloqueada")
                tocar("abrir.")
                Thread.sleep(3_000)
                shell("input text 1234")
                shell("input keyevent 66")
                ui.waitUntilDoesNotExist(hasText("bloqueada."), 15_000)
                captura("58-abierta")
            } finally {
                shell("locksettings clear --old 1234")
            }
        }
    }

    // Estudios: la primera clase, un trabajo (con su evento y su tarea) y marcarlo entregado.
    @Test
    fun estudios() {
        entrar()
        abrirApp {
            acceder()
            abrirDelMenu("estudios")
            esperar("aún no tienes horario.")
            tocar("+ primera clase.")
            ui.waitUntilAtLeastOneExists(hasContentDescription("asignatura o clase."), 10_000)
            ui.onNodeWithText("Historia").performClick()
            captura("65-clase")
            tocar("guardar.")
            cuando("clase") { nube.datos["studies"]["schedule"].objeto.orEmpty().values.any { d -> d.lista.orEmpty().any { it["subject"].texto == "Historia" && it["time"].texto == "09:00" } } }
            ui.waitUntilDoesNotExist(hasText("guardar."), 10_000)
            esperar("+ clase a esta hora.")

            fun trabajo() = nube.datos["studies"]["subjects"].lista!![0]["assignments"].lista.orEmpty().firstOrNull()
            ui.onNode(hasScrollToNodeAction()).performScrollToNode(hasText("asignaturas."))
            tocar("asignaturas.")
            ui.onNode(hasScrollToNodeAction()).performScrollToNode(hasText("+ trabajo."))
            tocar("+ trabajo.")
            ui.waitUntilAtLeastOneExists(hasContentDescription("qué hay que entregar."), 10_000)
            ui.onNodeWithContentDescription("qué hay que entregar.").performTextInput("comentario de texto")
            Thread.sleep(1_000)
            captura("66-trabajo")
            tocar("guardar.")
            cuando("trabajo") { trabajo()["title"].texto == "comentario de texto" }
            val id = trabajo()["id"].texto!!
            assertTrue(nube.datos["entries"].lista.orEmpty().any { it["linkedItemId"].texto == id })
            ui.waitUntilDoesNotExist(hasText("guardar."), 10_000)
            captura("67-asignatura")
            ui.onNode(hasScrollToNodeAction()).performScrollToNode(hasText("próximo."))
            tocar("próximo.")
            ui.onNode(hasScrollToNodeAction()).performScrollToNode(hasText("marcar entregado."))
            captura("68-proximo")
            tocar("marcar entregado.")
            cuando("entregado") { trabajo()["done"].booleano == true && plan()["days"].objeto.orEmpty().values.any { d -> d.lista.orEmpty().any { it["linkedAssignmentId"].texto == id && it["done"].booleano == true } } }
        }
    }

    @Test
    fun despensa() {
        entrar()
        abrirApp {
            acceder()
            abrirDelMenu("despensa")
            fun lc() = nube.datos["listaCompra"]
            fun cosas() = lc()["listas"].lista.orEmpty().firstOrNull()["items"].lista.orEmpty()
            esperar("la lista está vacía.")
            for (t in listOf("2 leches", "tomates", "pan 1,20 €")) {
                ui.onNodeWithContentDescription("añadir: leche, 2 tomates…").performTextInput(t)
                ui.onNodeWithContentDescription("añadir: leche, 2 tomates…").performImeAction()
                ui.waitUntilDoesNotExist(hasText("añadir."), 5_000)
            }
            cuando("tres cosas") { cosas().size == 3 }
            esperar("frutas y verduras.")
            atras() // el teclado
            Thread.sleep(700)
            tocarIcono("marcar Tomates")
            cuando("en la cesta") { cosas().any { it["texto"].texto == "Tomates" && it["hecho"].booleano == true } }
            captura("70-despensa")

            tocarIcono("listas y acciones")
            tocar("nueva receta.")
            ui.waitUntilAtLeastOneExists(hasContentDescription("nombre de la receta."), 10_000)
            ui.onNodeWithContentDescription("nombre de la receta.").performTextInput("tortilla")
            ui.onNodeWithContentDescription("ingredientes, uno por línea: 200 g arroz.").performScrollTo().performTextInput("6 huevos\n1 kg patatas\npan")
            Thread.sleep(1_000)
            captura("71-receta")
            tocar("guardar.")
            cuando("receta") { lc()["recetas"].lista.orEmpty().firstOrNull()["ingredientes"].lista.orEmpty().size == 3 }
            ui.waitUntilDoesNotExist(hasText("guardar."), 10_000)
            tocar("recetas.")
            esperar("tortilla.")
            captura("72-recetas")
            tocar("a la lista.")
            esperar("pasar 2 a la lista.")
            captura("73-pasar")
            tocar("pasar 2 a la lista.")
            cuando("ingredientes") { cosas().size == 5 }
            ui.waitUntilDoesNotExist(hasText("pasar 2 a la lista."), 10_000)

            tocar("comidas.")
            esperar("+ plato.")
            ui.onAllNodesWithText("+ plato.").onFirst().performClick()
            ui.waitUntilAtLeastOneExists(hasContentDescription("qué vas a comer."), 10_000)
            tocar("tortilla")
            captura("74-plato")
            tocar("guardar.")
            cuando("plato") { lc()["plan"].objeto.orEmpty().values.any { d -> d.lista.orEmpty().any { it["nombre"].texto == "Tortilla" && it["recetaId"].texto != null } } }
            ui.waitUntilDoesNotExist(hasText("guardar."), 10_000)
            captura("75-comidas")

            tocar("lista.")
            ui.onNode(hasScrollToNodeAction()).performScrollToNode(hasText("terminar la compra."))
            tocar("terminar la compra.")
            ui.waitUntilAtLeastOneExists(hasContentDescription("tienda."), 10_000)
            ui.onNodeWithContentDescription("tienda.").performTextInput("Mercado")
            tocar("terminar.")
            cuando("terminada") { lc()["historial"].lista.orEmpty().firstOrNull()["tienda"].texto == "Mercado" && cosas().size == 4 }
        }
    }

    // Con la app cerrada, el trabajo de fondo sube lo que quedó sin red y baja lo de otros dispositivos.
    @Test
    fun appCerrada() {
        entrar()
        val inst = InstrumentationRegistry.getInstrumentation()
        val contexto = inst.targetContext
        abrirApp { escena ->
            acceder()
            cuando("sincronizado") { File(contexto.filesDir, "bitacora/prueba/base.json").exists() }
            nube.sinRed = true
            escena.onActivity { ViewModelProvider(it)[AppEstado::class.java].hacer(es.appbitacora.app.datos.OperacionDocumento.Ficha("fondo", true, "pasaporte", "", "", "")) }
            cuando("en la cola") { File(contexto.filesDir, "bitacora/prueba").listFiles().orEmpty().any { it.name != "base.json" && "pasaporte" in it.readText() } }
        }
        nube.sinRed = false
        nube.datos = JsonObject(nube.datos + ("userName" to kotlinx.serialization.json.JsonPrimitive("Desde otro sitio")))
        inst.uiAutomation.executeShellCommand("cmd jobscheduler run -f ${contexto.packageName} 71").close()
        val fin = System.currentTimeMillis() + 30_000
        fun hecho() = nube.datos["entries"].lista!!.any { it["id"].texto == "fondo" } && "Desde otro sitio" in File(contexto.filesDir, "bitacora/prueba/base.json").readText()
        while (!hecho() && System.currentTimeMillis() < fin) Thread.sleep(300)
        assertTrue("el trabajo de fondo no ha sincronizado", hecho())
    }

    // Las fichas y los archivos; abrir uno con el visor del móvil se queda fuera (lo pone el sistema).
    @Test
    fun documentos() {
        entrar()
        abrirApp {
            acceder()
            abrirDelMenu("documentos")
            fun fichas() = nube.datos["entries"].lista.orEmpty().filter { it["type"].texto == "document" }
            esperar("seguro del coche")
            tocarIcono("nueva ficha")
            ui.waitUntilAtLeastOneExists(hasContentDescription("qué es: dni, seguro del coche…"), 10_000)
            ui.onNodeWithContentDescription("qué es: dni, seguro del coche…").performTextInput("garantía de la lavadora")
            ui.onNodeWithText("garantía.").performScrollTo().performClick()
            Thread.sleep(700)
            captura("85-ficha")
            tocar("guardar.")
            cuando("ficha") { fichas().any { it["title"].texto == "garantía de la lavadora" && it["docTipo"].texto == "garantía" } }
            ui.waitUntilDoesNotExist(hasText("guardar."), 10_000)
            captura("86-documentos")
            ui.onNode(hasScrollToNodeAction()).performScrollToNode(hasText("seguro del coche"))
            tocarIcono("opciones de seguro del coche")
            ui.waitUntilAtLeastOneExists(hasContentDescription("nombre del archivo."), 10_000)
            ui.onNodeWithContentDescription("nombre del archivo.").performTextReplacement("mi seguro")
            Thread.sleep(700)
            captura("87-archivo")
            tocar("cambiar el nombre.")
            cuando("renombrado") { "mi_seguro.pdf" in nube.archivos }
        }
    }

    // Un grupo con sus cuentas, un gasto nuevo, un evento recibido y los amigos.
    @Test
    fun social() {
        entrar()
        abrirApp {
            acceder()
            abrirDelMenu("social")
            esperar("Fin de semana")
            captura("90-social")
            tocar("Fin de semana")
            esperar("cena del viernes")
            captura("91-grupo")
            tocar("apuntar un gasto.")
            ui.waitUntilAtLeastOneExists(hasContentDescription("importe en euros."), 10_000)
            ui.onNodeWithContentDescription("cena, gasolina, supermercado…").performTextInput("gasolina")
            ui.onNodeWithContentDescription("importe en euros.").performTextInput("40,01")
            Thread.sleep(700)
            captura("92-gasto")
            ui.onNodeWithContentDescription("Nico, paga").performScrollTo().performClick()
            captura("93-reparto")
            tocar("guardar.")
            cuando("gasto apuntado") { nube.gastos.size == 2 }
            val g = JsonBitacora.parseToJsonElement(nube.gastos[0])
            assertEquals("40.01", g["importe"].toString())
            assertEquals(listOf("20.01", "20"), g["reparto"].lista!!.map { it["importe"].toString() })
            ui.waitUntilDoesNotExist(hasText("guardar."), 10_000)
            tocar("saldos.")
            esperar("cómo saldar.")
            captura("94-saldos")
            atras()
            tocar("eventos. 1")
            esperar("concierto en la plaza")
            captura("95-recibido")
            tocar("añadir.")
            cuando("evento añadido") { nube.compartidos == "[]" && nube.datos["entries"].lista!!.any { it["title"].texto == "concierto en la plaza" && it["compartidoPor"].texto == "Marta" } }
            tocar("amigos. 1")
            esperar("Rocío")
            captura("96-amigos")
        }
    }

    @Test
    fun objetivos() {
        entrar()
        abrirApp {
            acceder()
            abrirDelMenu("objetivos")
            fun metas() = nube.datos["entries"].lista.orEmpty().filter { it["type"].texto == "goal" }
            // El que se cuenta solo, medido con js/objetivos.js en el motor (el banco tiene más de 500 euros).
            tocarIcono("nuevo objetivo")
            ui.waitUntilAtLeastOneExists(hasText("patrimonio."), 40_000)
            tocar("patrimonio.")
            ui.waitUntilAtLeastOneExists(hasContentDescription("meta, en euros."), 10_000)
            ui.onNodeWithContentDescription("meta, en euros.").performTextInput("10000")
            Thread.sleep(2_000)
            captura("80-objetivo-nuevo")
            tocar("guardar.")
            cuando("automático") { metas().any { it["auto"]["fuente"].texto == "patrimonio" && it["targetValue"].entero == 10_000 } }
            ui.waitUntilDoesNotExist(hasText("guardar."), 10_000)

            tocarIcono("nuevo objetivo")
            esperar("sí o no, o con hitos.")
            tocar("sí o no, o con hitos.")
            ui.onNodeWithContentDescription("qué quieres conseguir.").performTextInput("montar la estantería")
            tocar("guardar.")
            cuando("simple") { metas().size == 2 }
            ui.waitUntilDoesNotExist(hasText("guardar."), 10_000)
            ui.onNode(hasScrollToNodeAction()).performScrollToNode(hasText("montar la estantería."))
            tocar("montar la estantería.")
            ui.waitUntilAtLeastOneExists(hasContentDescription("+ hito."), 10_000)
            ui.onNodeWithContentDescription("+ hito.").performScrollTo().performTextInput("comprar las baldas")
            ui.onNodeWithContentDescription("+ hito.").performImeAction()
            cuando("hito") { metas().any { it["milestones"].lista.orEmpty().size == 1 } }
            Thread.sleep(700)
            captura("81-objetivo")
            // También sale en la tarjeta de detrás: la última es la de la hoja.
            ui.onAllNodesWithContentDescription("marcar comprar las baldas").onLast().performScrollTo().performClick()
            cuando("conseguido con sus hitos") { metas().any { it["title"].texto == "montar la estantería" && it["status"].texto == "Completado" && it["completadoEn"].texto != null } }
            volverDeHoja("volver a abrir.")
            Thread.sleep(700)
            captura("82-objetivos")
            tocar("cumplidos.")
            esperar("montar la estantería.")
            captura("83-cumplidos")
        }
    }

    // Proyectos: crear uno, una tarea, llevarla al plan de hoy, hacerla (y en el plan también), la colina y el diario.
    @Test
    fun proyectos() {
        entrar()
        abrirApp {
            acceder()
            abrirDelMenu("proyectos")
            fun p() = nube.datos["entries"].lista.orEmpty().firstOrNull { it["title"].texto == "arreglar la bici" }
            fun escribir(donde: String, que: String) {
                ui.waitUntilAtLeastOneExists(hasContentDescription(donde), 10_000)
                ui.onNodeWithContentDescription(donde).performTextInput(que)
            }
            escribir("nuevo proyecto.", "arreglar la bici")
            tocar("crear.")
            cuando("proyecto") { p() != null }
            tocar("arreglar la bici.")
            escribir("nueva tarea.", "comprar una cámara\ncambiar la rueda")
            tocar("añadir.")
            cuando("dos tareas") { p()["tareas"].lista.orEmpty().size == 2 }
            tocar("al plan de hoy.")
            cuando("en el plan") { dia("$hoy").any { it["title"].texto == "arreglar la bici: comprar una cámara" } && p()["tareas"].lista!![0]["estado"].texto == "curso" }
            tocar("hecho.")
            cuando("hecha en los dos") { dia("$hoy").any { it["proyectoTareaId"] != null && it["done"].booleano == true } && p()["tasks"].lista!![0]["done"].booleano == true }
            tocar("probando.")
            cuando("colina") { p()["colina"].texto == null && p()["colina"].toString() == "0.28" && p()["status"].texto == "En progreso" }
            captura("100-proyecto")
            ui.onNode(hasScrollToNodeAction()).performScrollToNode(hasContentDescription("marcar cambiar la rueda"))
            ui.onAllNodesWithText("cambiar la rueda").onLast().performClick()
            ui.waitUntilAtLeastOneExists(hasText("tarea."), 10_000)
            Thread.sleep(700)
            captura("101-tarea-proyecto")
            volverDeHoja("tarea.")
            ui.onNode(hasScrollToNodeAction()).performScrollToNode(hasContentDescription("una decisión o un avance."))
            escribir("una decisión o un avance.", "mejor una cubierta nueva")
            tocar("apuntar.")
            cuando("diario") { p()["diario"].lista.orEmpty().size == 1 }
            Thread.sleep(700)
            captura("102-proyecto-abajo")
            repeat(3) { if (!hay("proyectos.")) atras() }
            esperar("1 en marcha.")
            captura("103-proyectos")
        }
    }

    // Viajes: crear uno, un paso del itinerario, una reserva, una lista y el destino con su tiempo y su moneda.
    @Test
    fun viajes() {
        entrar()
        abrirApp {
            acceder()
            abrirDelMenu("viajes")
            fun v() = nube.datos["entries"].lista.orEmpty().firstOrNull { it["type"].texto == "travel" && it["destination"].texto == "Edimburgo" }
            fun escribir(donde: String, que: String) {
                ui.waitUntilAtLeastOneExists(hasContentDescription(donde), 10_000)
                ui.onNodeWithContentDescription(donde).performTextInput(que)
            }
            fun elDia(rotulo: String) {
                Thread.sleep(700)
                ui.onNodeWithText(rotulo).performScrollTo().performClick()
                tocar("elegir.")
                Thread.sleep(500)
            }
            tocarIcono("nuevo viaje")
            escribir("título.", "fin de semana en escocia")
            escribir("a dónde.", "Edimburgo")
            elDia("ida.")
            captura("110-viaje-nuevo")
            tocar("guardar.")
            cuando("viaje") { v()["title"].texto == "fin de semana en escocia" && v()["startDate"].texto!!.length == 10 && v()["categoryId"].texto == "cat_viaje" }
            ui.waitUntilDoesNotExist(hasText("guardar."), 10_000)
            tocar("fin de semana en escocia.")
            tocar("+ al itinerario.")
            escribir("qué vas a hacer.", "subir a la colina")
            escribir("lugar.", "Arthur's Seat")
            tocar("guardar.")
            cuando("itinerario") { v()["itinerario"].lista.orEmpty().any { it["lugar"].texto == "Arthur's Seat" && it["dia"].texto == v()["startDate"].texto } }
            ui.waitUntilDoesNotExist(hasText("guardar."), 10_000)
            captura("111-viaje")
            pastilla("reservas.")
            tocar("+ transporte.")
            escribir("desde dónde.", "Madrid")
            escribir("hasta dónde.", "Edimburgo")
            captura("112-reserva")
            tocar("guardar.")
            cuando("reserva") { v()["transportes"].lista.orEmpty().any { it["tipo"].texto == "avion" && it["origen"].texto == "Madrid" } }
            ui.waitUntilDoesNotExist(hasText("guardar."), 10_000)
            esperar("Madrid a Edimburgo")
            captura("113-reservas")
            pastilla("listas.")
            escribir("nueva lista, como qué llevar.", "maleta")
            tocar("crear.")
            cuando("lista") { v()["listas"].lista.orEmpty().size == 1 }
            escribir("añadir a maleta.", "paraguas")
            tocar("añadir.")
            cuando("cosa") { v()["listas"].lista!![0]["items"].lista.orEmpty().size == 1 }
            tocarIcono("marcar paraguas")
            cuando("marcada") { v()["listas"].lista!![0]["items"].lista!![0]["hecho"].booleano == true }
            Thread.sleep(700)
            ui.onNodeWithText("destino.").performScrollTo().performClick()
            esperar("0,851 GBP")
            captura("114-destino")
            atras()
            esperar("1 próximo.")
            captura("115-viajes")
        }
    }

    // Un extracto pegado: elegir la cuenta, quitar una fila, importar, ver que no cuadra, arreglarlo y deshacerlo todo.
    @Test
    fun importar() {
        entrar()
        abrirApp {
            acceder()
            abrirDelMenu("finanzas")
            val antes = movimientos().size
            tocar("movimientos.")
            esperar("importar extracto.")
            captura("130-movimientos")
            tocar("importar extracto.")
            ui.waitUntilAtLeastOneExists(hasContentDescription("o pega aquí el extracto."), 10_000)
            captura("131-importar")
            ui.onNodeWithContentDescription("o pega aquí el extracto.").performTextInput("Fecha;Concepto;Importe;Saldo\n${hoy.minusDays(3)};Panaderia Sol;-3,20;500,00\n${hoy.minusDays(2)};Libreria Luna;-18,75;481,25\n${hoy.minusDays(1)};Nomina;1200,00;1681,25")
            tocar("ver las filas.")
            esperar("elígela o confírmala")
            // La página de detrás también tiene su «banco.».
            quieto(ui.onAllNodesWithText("banco.").onLast()).performClick()
            ui.waitUntilAtLeastOneExists(hasText("importar 3 movimientos."), 15_000)
            captura("132-filas")
            bajarA(hasContentDescription("marcar Libreria Luna"))
            ui.onNodeWithContentDescription("marcar Libreria Luna").performClick()
            tocar("importar 2 movimientos.")
            cuando("importado") { movimientos().size == antes + 2 }
            assertTrue(movimientos().any { it["bankNote"].texto == "Nomina" || it["note"].texto == "Nomina" })
            esperar("el saldo no cuadra.")
            captura("133-cuadre")
            bajarA(hasText("fijar el saldo de partida."))
            tocar("fijar el saldo de partida.")
            cuando("saldo de partida") { nube.datos["financePro"]["accounts"]["bancos"]["balance0"].toString() != "900" }
            esperar("y cuadra con el extracto")
            bajarA(hasText("deshacer la importación."))
            tocar("deshacer la importación.")
            tocar("volver.")
            cuando("deshecho") { movimientos().size == antes && nube.datos["financePro"]["accounts"]["bancos"]["balance0"].toString() == "900" }
            assertEquals("[1]", nube.datos["financePro"]["loQueNoEntiendo"].toString())
        }
    }

    // Ocio: una recomendación, un libro nuevo con su portada sola, la nota con medio punto, otra portada, un juego y una lista.
    @Test
    fun ocio() {
        entrar()
        abrirApp {
            acceder()
            abrirDelMenu("ocio")
            fun e(t: String) = nube.datos["entries"].lista.orEmpty().firstOrNull { it["title"].texto == t }
            fun escribir(donde: String, que: String) {
                ui.waitUntilAtLeastOneExists(hasContentDescription(donde), 10_000)
                ui.onNodeWithContentDescription(donde).performScrollTo().performTextInput(que)
            }
            esperar("te va a encantar")
            ui.onAllNodesWithText("añadir.").onFirst().performClick()
            cuando("recomendado") { e("La casa de las olas")["status"].texto == "Por leer" && nube.recomendaciones == "[]" }
            tocarIcono("añadir libro")
            escribir("título.", "el faro")
            escribir("autor.", "Ana Ruiz")
            captura("120-libro")
            tocar("guardar.")
            cuando("libro") { e("El faro")["status"].texto == "Leyendo" && e("El faro")["categoryId"].texto == "cat_libro" }
            cuando("portada") { e("El faro")["portada"].texto == "https://portadas.test/faro.png" }
            ui.waitUntilDoesNotExist(hasText("guardar."), 10_000)
            captura("121-ocio")
            tocar("leyendo.")
            ui.waitUntilAtLeastOneExists(hasContentDescription("tu nota"), 10_000)
            ui.onNodeWithContentDescription("tu nota").performScrollTo().performTouchInput { click(percentOffset(0.68f, 0.5f)) }
            esperar("3,5 de 5.")
            captura("122-ficha")
            pastilla("guardar nota.")
            cuando("nota") { e("El faro")["rating"].toString() == "3" && e("El faro")["ratingMedia"].toString() == "3.5" }
            ui.waitUntilDoesNotExist(hasContentDescription("tu nota"), 10_000)
            tocar("leyendo.")
            pastilla("cambiar portada.")
            esperar("Otra, 2001")
            captura("123-portadas")
            tocarIcono("portada de El faro del fin")
            cuando("otra portada") { e("El faro")["portada"].texto == "https://portadas.test/otra.png" }
            ui.waitUntilDoesNotExist(hasText("Otra, 2001"), 10_000)
            pastilla("juegos.")
            tocarIcono("añadir videojuego")
            escribir("título.", "tetris")
            pastilla("switch.")
            pastilla("físico.")
            captura("124-juego")
            tocar("guardar.")
            cuando("juego") { e("Tetris")["platform"].texto == "Switch" && e("Tetris")["format"].texto == "fisico" }
            ui.waitUntilDoesNotExist(hasText("guardar."), 10_000)
            pastilla("listas.")
            tocarIcono("nueva lista")
            escribir("nombre.", "para el invierno")
            ui.onNodeWithContentDescription("marcar El faro").performScrollTo().performClick()
            tocar("guardar.")
            cuando("lista") { nube.datos["cultureLists"].lista.orEmpty().any { it["name"].texto == "para el invierno" && it["entryIds"].lista.orEmpty().size == 1 } }
            esperar("1 elemento.")
            captura("125-listas")
        }
    }

    // Enlaces, envíos y coleccionables: crear, cambiar y volver de cada uno.
    @Test
    fun guardados() {
        entrar()
        abrirApp {
            acceder()
            fun de(clave: String) = nube.datos[clave].lista.orEmpty()
            fun escribir(donde: String, que: String) {
                ui.waitUntilAtLeastOneExists(hasContentDescription(donde), 10_000)
                ui.onNodeWithContentDescription(donde).performScrollTo().performTextInput(que)
            }
            fun guardar() { tocar("guardar."); ui.waitUntilDoesNotExist(hasText("guardar."), 10_000) }
            abrirDelMenu("enlaces")
            tocar("nueva categoría.")
            escribir("nombre de la categoría.", "recetas")
            tocarIcono("color verde")
            captura("140-categoria-enlace")
            guardar()
            cuando("categoría") { de("linkCategories").singleOrNull()["color"].texto == "#CAFFBF" }
            tocarIcono("nuevo enlace")
            escribir("nombre del enlace.", "pan de casa")
            escribir("dirección.", "pan.test/masa")
            ui.onAllNodesWithText("recetas.").onLast().performScrollTo().performClick()
            guardar()
            cuando("enlace") { de("links").singleOrNull()["url"].texto == "https://pan.test/masa" && de("links")[0]["categoryId"].texto == de("linkCategories")[0]["id"].texto }
            tocarIcono("opciones de pan de casa")
            tocar("a favoritos.")
            cuando("favorito") { de("links")[0]["favorito"].booleano == true }
            tocarIcono("opciones de pan de casa")
            tocar("duplicar.")
            cuando("copia") { de("links").size == 2 }
            esperar("pan de casa (copia)")
            captura("141-enlaces")

            abrirDelMenu("envíos")
            tocarIcono("nuevo pedido")
            escribir("qué has pedido.", "lámpara de mesa")
            escribir("número de seguimiento.", "ab123")
            escribir("precio.", "24,90")
            pastilla("amazon.")
            captura("142-pedido-nuevo")
            guardar()
            cuando("pedido") { de("pedidos").singleOrNull()["precio"].toString() == "24.9" && de("pedidos")[0]["seguimiento"].texto == "AB123" }
            pastilla("enviado.")
            cuando("enviado") { de("pedidos")[0]["estado"].texto == "enviado" && de("pedidos")[0]["historial"].lista!!.size == 2 }
            pastilla("actualizar.")
            pastilla("ver 2 movimientos.")
            esperar("admitido en la oficina")
            captura("143-envios")

            abrirDelMenu("coleccionables")
            tocarIcono("nuevo coleccionable")
            escribir("nombre de la pieza.", "dragón dorado")
            escribir("valor de mercado, en euros.", "120")
            escribir("set.", "Base")
            escribir("número.", "4")
            // Bajo el teclado no se puede tocar: antes, hasta el final del formulario.
            ui.onAllNodes(androidx.compose.ui.test.SemanticsMatcher.keyIsDefined(SemanticsProperties.VerticalScrollAxisRange)).onLast().performSemanticsAction(SemanticsActions.ScrollBy) { it(0f, 5000f) }
            pastilla("mint.")
            captura("144-pieza-nueva")
            guardar()
            cuando("pieza") { de("collectibles").singleOrNull()["value"].toString() == "120" && de("collectibles")[0]["carta"]["estado"].texto == "Mint" && de("collectibleCategories").size == 2 }
            captura("145-coleccionables")
            pastilla("cartas.")
            esperar("dragón dorado")
            captura("146-coleccion")
        }
    }

    // Empleo: un puesto, el horario y una cita que sale en el calendario; y las etiquetas, con renombrar.
    @Test
    fun empleo() {
        entrar()
        abrirApp {
            acceder()
            fun laboral() = nube.datos["agendaLaboral"]
            fun escribir(donde: String, que: String) {
                ui.waitUntilAtLeastOneExists(hasContentDescription(donde), 10_000)
                ui.onNodeWithContentDescription(donde).performScrollTo().performTextInput(que)
            }
            fun guardar() { tocar("guardar."); ui.waitUntilDoesNotExist(hasText("guardar."), 10_000) }
            abrirDelMenu("empleo")
            tocar("nuevo empleo.")
            escribir("empresa.", "Librería Central")
            escribir("cargo.", "librera")
            pastilla("presencial.")
            guardar()
            cuando("empleo") { nube.datos["entries"].lista.orEmpty().any { it["type"].texto == "work" && it["title"].texto == "Librería Central" && it["status"].texto == "Trabajo actual" } }
            bajarA(hasText("cambiar horario."))
            tocar("cambiar horario.")
            captura("150-horario")
            guardar()
            cuando("horario") { laboral()["horario"].objeto.orEmpty().keys == setOf("1", "2", "3", "4", "5") }
            tocarIcono("nueva cita de trabajo")
            escribir("qué.", "inventario")
            pastilla("de.")
            tocar("elegir.")
            Thread.sleep(500)
            captura("151-cita")
            guardar()
            cuando("cita") { laboral()["citas"].lista.orEmpty().singleOrNull()["ini"].texto == "09:00" }
            captura("152-empleo")
            abrirDelMenu("etiquetas")
            tocar("#equipo")
            tocarIcono("opciones de la etiqueta")
            captura("153-etiqueta")
            atras()
            tocarIcono("volver")
            tocar("/fútbol")
            tocarIcono("opciones de la etiqueta")
            tocar("renombrar.")
            ui.waitUntilAtLeastOneExists(hasContentDescription("nuevo nombre."), 10_000)
            ui.onNodeWithContentDescription("nuevo nombre.").performTextReplacement("equipo/sala")
            guardar()
            cuando("renombrada") { nube.datos["entries"].lista!!.first { it["id"].texto == "e1" }["tags"].lista!!.map { it.texto } == listOf("equipo/sala") }
            esperar("#equipo/sala")
        }
    }

    // Panorama: una lista con dos tareas y una subtarea, a hoy, marcar con lo de dentro y borrar con «deshacer.».
    @Test
    fun panorama() {
        entrar()
        abrirApp {
            acceder()
            fun lista() = nube.datos["listasPanorama"].lista?.firstOrNull()
            fun tareas() = lista()["tareas"].lista.orEmpty()
            abrirDelMenu("panorama")
            esperar("a tener en cuenta.")
            captura("160-panorama")
            bajarA(hasText("las tarjetas elegibles, en la web."))
            tocar("+ nueva lista.")
            ui.waitUntilAtLeastOneExists(hasContentDescription("nombre de la lista."), 10_000)
            ui.onNodeWithContentDescription("nombre de la lista.").performTextInput("Mudanza")
            pastilla("menta.")
            tocar("guardar.")
            ui.waitUntilDoesNotExist(hasText("guardar."), 10_000)
            bajarA(hasText("las tarjetas elegibles, en la web."))
            ui.waitUntilAtLeastOneExists(hasContentDescription("añadir a Mudanza."), 10_000)
            fun anadir(t: String) {
                ui.onNodeWithContentDescription("añadir a Mudanza.").performTextInput(t)
                ui.onNodeWithContentDescription("añadir a Mudanza.").performImeAction()
            }
            anadir("cajas")
            cuando("primera tarea") { tareas().size == 1 }
            anadir("camión")
            cuando("segunda tarea") { tareas().map { it["texto"].texto } == listOf("cajas", "camión") }
            tocarIcono("opciones de cajas")
            tocar("+ subtarea.")
            esperar("dentro de «cajas».")
            anadir("cinta")
            cuando("subtarea") { tareas()[0]["hijos"].lista.orEmpty().size == 1 }
            // Con el campo vacío, «siguiente» vuelve al final de la lista y luego cierra el teclado.
            repeat(2) { ui.onNodeWithContentDescription("añadir a Mudanza.").performImeAction(); ui.waitForIdle() }
            Thread.sleep(700)
            bajarA(hasText("las tarjetas elegibles, en la web."))
            tocarIcono("opciones de camión")
            tocar("a hoy.")
            cuando("en el plan") { nube.datos["dayPlanner"]["days"].objeto.orEmpty().values.flatMap { it.lista.orEmpty() }.any { it["title"].texto == "Mudanza: camión" } }
            captura("161-lista")
            tocarIcono("marcar cajas")
            tocar("marcar también su subtarea.")
            cuando("marcadas") { tareas()[0]["hecha"].booleano == true && tareas()[0]["hijos"].lista!![0]["hecha"].booleano == true }
            tocarIcono("opciones de cajas")
            tocar("borrar.")
            cuando("borrada") { tareas().size == 1 }
            captura("162-deshacer")
            tocar("deshacer.")
            cuando("repuesta") { tareas().map { it["texto"].texto } == listOf("cajas", "camión") }
        }
    }

    // Profesorado: dar la clase de hoy y la atrasada, una nota y una entrega; y conexiones, que solo se miran.
    @Test
    fun profesorado() {
        entrar()
        abrirApp {
            acceder()
            fun profe() = nube.datos["profesorado"]
            fun hecha(id: String) = profe()["sesiones"].lista!!.first { it["id"].texto == id }["hecha"].booleano
            abrirDelMenu("profesorado")
            esperar("una tarea no se pudo dar.")
            captura("170-profesorado")
            tocar("una tarea no se pudo dar.")
            tocar("ya está.")
            cuando("la atrasada") { hecha("s1") == true }
            bajarA(hasContentDescription("marcar oraciones simples"))
            tocarIcono("marcar oraciones simples")
            cuando("la de hoy") { hecha("s2") == true }
            quieto(ui.onAllNodesWithText("nota de la clase.").onFirst()).performClick()
            ui.waitUntilAtLeastOneExists(hasContentDescription("cómo fue, qué repetir, quién faltó."), 10_000)
            ui.onNodeWithContentDescription("cómo fue, qué repetir, quién faltó.").performTextInput("bien")
            tocar("guardar.")
            cuando("nota") { profe()["notasDia"]["c1|$hoy"].texto == "bien" }
            ui.waitUntilDoesNotExist(hasText("guardar."), 10_000)
            captura("171-dia")
            bajarA(hasText("el cuadrante entero, en la web."))
            quieto(ui.onAllNodesWithText("1º eso a.").onLast()).performClick()
            tocar("redacción")
            tocarIcono("marcar Bruno")
            cuando("entregado") { profe()["clases"].lista!![0]["deberes"].lista!![0]["entregados"]["a2"].booleano == true }
            captura("172-clase")
            atras()

            abrirDelMenu("conexiones")
            esperar("relacionados.")
            captura("173-conexiones")
        }
    }

    // Inversiones: una cuenta nueva, una compra con su precio del momento, el plan, el mes y el objetivo.
    @Test
    fun inversiones() {
        entrar()
        abrirApp {
            acceder()
            fun cuenta() = nube.datos["financeProfile"]["investmentAccounts"].lista?.lastOrNull()
            fun posicion() = cuenta()["posiciones"].lista?.firstOrNull()
            fun escribir(donde: String, que: String) {
                ui.waitUntilAtLeastOneExists(hasContentDescription(donde), 15_000)
                ui.onNodeWithContentDescription(donde).performScrollTo().performTextInput(que)
            }
            fun guardar(boton: String = "guardar.") { tocar(boton); ui.waitUntilDoesNotExist(hasText(boton), 15_000) }
            abrirDelMenu("finanzas")
            ui.waitUntilAtLeastOneExists(hasText("2196,40", substring = true), 60_000)
            bajarA(hasText("+ inversión."))
            tocar("+ inversión.")
            escribir("Trade Republic, MyInvestor.", "cripto")
            guardar("crear la cuenta.")
            cuando("cuenta") { cuenta()["name"].texto == "cripto" }
            esperar("cuenta de inversión.")
            tocar("+ compra o venta.")
            escribir("bitcoin, VWCE, un isin.", "bitco")
            ui.waitUntilAtLeastOneExists(hasText("Bitcoin"), 15_000)
            tocar("Bitcoin")
            escribir("cantidad.", "0,5")
            escribir("precio por unidad.", "40.000")
            captura("190-compra")
            guardar()
            cuando("compra") { posicion()["operaciones"].lista?.singleOrNull()["precio"].toString() == "40000" }
            esperar("Bitcoin")
            ui.waitUntilAtLeastOneExists(hasText("+5000,00", substring = true), 20_000)
            cuando("la cuenta vale lo de hoy") { ui.onAllNodesWithText("25.000,00", substring = true).fetchSemanticsNodes().size >= 2 }
            captura("191-inversion")
            quieto(ui.onAllNodesWithText("Bitcoin").onFirst()).performClick()
            esperar("el plan.")
            tocar("cambiar.")
            escribir("por qué la tienes.", "a largo plazo")
            guardar()
            cuando("plan") { posicion()["plan"]["motivo"].texto == "a largo plazo" }
            captura("192-posicion")
            atras()
            esperar("cuenta de inversión.")
            bajarA(hasText("cuenta en tu patrimonio."))
            tocarIcono("cuenta en tu patrimonio.")
            cuando("fuera del patrimonio") { cuenta()["enPatrimonio"].booleano == false }
            captura("193-cuenta")
            atras()
            esperar("resumen.")
            tocar("resumen.")
            bajarA(hasText("camino al objetivo."))
            tocar("cambiar.")
            ui.waitUntilAtLeastOneExists(hasContentDescription("inversión."), 15_000)
            Thread.sleep(700)
            escribir("inversión.", "1.500,50")
            guardar()
            cuando("objetivo") { nube.datos["financeProfile"]["investedTarget"].toString() == "1500.5" && nube.datos["financeProfile"]["cashTarget"].toString() == "5000" }
            captura("194-objetivo")
        }
    }

    // Propuestas: un evento que se aplica solo, un gasto que se valida, un borrado que se descarta y deshacer.
    @Test
    fun propuestas() {
        nube.bandeja = listOf("""{"id":"p1","creado":"1","op":{"tipo":"evento","titulo":"taller de cerámica","fecha":"$hoy","hora":"19:00"}}""",
            """{"id":"p2","creado":"2","op":{"tipo":"movimiento","type":"expense","fecha":"$hoy","cuenta":"bancos","importe":7.5,"concepto":"barro"}}""",
            """{"id":"p3","creado":"3","op":{"tipo":"borrar","coleccion":"tarea","id":"t1","resumen":"regar las plantas"}}""",
            """{"id":"p4","creado":"4","op":{"tipo":"receta","nombre":"lentejas"}}""")
        entrar()
        abrirApp {
            acceder()
            fun evento() = nube.datos["entries"].lista!!.any { it["id"].texto == "ia_p1" }
            cuando("evento solo") { evento() }
            abrirDelMenu("propuestas")
            esperar("2 esperan tu visto bueno.")
            cuando("fila borrada") { nube.bandeja.size == 3 }
            captura("180-propuestas")
            quieto(ui.onAllNodesWithText("validar.").onFirst()).performClick()
            cuando("gasto") { movimientos().any { it["id"].texto == "ia_p2" } }
            esperar("una espera tu visto bueno.")
            quieto(ui.onAllNodesWithText("descartar.").onLast()).performClick()
            esperar("nada esperando.")
            cuando("en el historial") { nube.datos["registroConector"].lista!!.size == 3 }
            assertTrue(dia("$hoy").any { it["id"].texto == "t1" })
            bajarA(hasText("evento «taller de cerámica» hoy a las 19:00."))
            quieto(ui.onAllNodesWithText("deshacer.").onLast()).performClick()
            cuando("deshecho") { !evento() }
            captura("181-historial")
            cuando("solo queda la receta") { nube.bandeja.size == 1 }
        }
    }

    /// Los widgets, pintados como los pinta el escritorio, en claro y en oscuro.
    @Test
    fun widgets() {
        val inst = InstrumentationRegistry.getInstrumentation()
        val carpeta = InstrumentationRegistry.getArguments().getString("additionalTestOutputDir")?.let { File(it) } ?: inst.targetContext.getExternalFilesDir(null)!!
        val datos = DatosWidget.de(DocumentoBitacora(nube.datos))
        for (noche in listOf(false, true)) {
            val conf = Configuration(inst.targetContext.resources.configuration)
            conf.uiMode = (conf.uiMode and Configuration.UI_MODE_NIGHT_MASK.inv()) or if (noche) Configuration.UI_MODE_NIGHT_YES else Configuration.UI_MODE_NIGHT_NO
            val c = inst.targetContext.createConfigurationContext(conf)
            val d = c.resources.displayMetrics.density
            inst.runOnMainSync {
                val lienzo = Bitmap.createBitmap((340 * d).toInt(), (700 * d).toInt(), Bitmap.Config.ARGB_8888)
                val dibujo = Canvas(lienzo)
                dibujo.drawColor(if (noche) 0xFF35506B.toInt() else 0xFF9DB4CC.toInt())
                var y = 10 * d
                for ((vistas, alto) in listOf(Widgets.hoy(c, datos, "", 5) to 226, Widgets.semana(c, datos, "") to 120, Widgets.rapido(c) to 80, Widgets.semana(c, null, "bloqueada.") to 80, Widgets.hoy(c, datos, "", 2) to 130)) {
                    val v = vistas.apply(c, FrameLayout(c))
                    val w = (320 * d).toInt()
                    val h = (alto * d).toInt()
                    v.measure(View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(h, View.MeasureSpec.EXACTLY))
                    v.layout(0, 0, w, h)
                    dibujo.save()
                    dibujo.translate(10 * d, y)
                    v.draw(dibujo)
                    dibujo.restore()
                    y += h + 12 * d
                }
                carpeta.mkdirs()
                File(carpeta, if (noche) "61-widgets-oscuro.png" else "60-widgets.png").outputStream().use { lienzo.compress(Bitmap.CompressFormat.PNG, 90, it) }
            }
        }
    }

    /// Sin esperar a que la app esté quieta: lo que se ve encima es del sistema.
    private fun capturaSola(nombre: String) {
        val inst = InstrumentationRegistry.getInstrumentation()
        val carpeta = InstrumentationRegistry.getArguments().getString("additionalTestOutputDir")?.let { File(it) } ?: inst.targetContext.getExternalFilesDir(null)!!
        inst.uiAutomation.takeScreenshot()?.let { b -> File(carpeta, "$nombre.png").outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 90, it) } }
    }
}
