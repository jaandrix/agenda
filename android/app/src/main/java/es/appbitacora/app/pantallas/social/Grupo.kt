package es.appbitacora.app.pantallas.social

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import es.appbitacora.app.datos.CuentasSocial
import es.appbitacora.app.datos.DatosSocial
import es.appbitacora.app.datos.Fechas
import es.appbitacora.app.datos.GastoSocial
import es.appbitacora.app.datos.GrupoSocial
import es.appbitacora.app.datos.MiembroSocial
import es.appbitacora.app.datos.PagoSocial
import es.appbitacora.app.datos.ParteSocial
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.CabeceraPagina
import es.appbitacora.app.diseno.CampoTexto
import es.appbitacora.app.diseno.Chips
import es.appbitacora.app.diseno.ChipsVarios
import es.appbitacora.app.diseno.Confirmar
import es.appbitacora.app.diseno.ElegirFecha
import es.appbitacora.app.diseno.Enlace
import es.appbitacora.app.diseno.EstadoVacio
import es.appbitacora.app.diseno.EtiquetaSeccion
import es.appbitacora.app.diseno.FilaValor
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.Segmento
import es.appbitacora.app.diseno.Separador
import es.appbitacora.app.diseno.TonoCapsula
import es.appbitacora.app.diseno.pulsable
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.diseno.tarjetaOscura
import es.appbitacora.app.nucleo.EstadoSocial
import es.appbitacora.app.pantallas.HojaGuardar
import java.math.BigDecimal
import java.util.UUID

private fun nuevoId() = UUID.randomUUID().toString()

// SocialGrupoView.swift: tu saldo, los gastos por día y cómo saldar con el mínimo de pagos.
@Composable
fun GrupoPantalla(estado: EstadoSocial, d: DatosSocial, g: GrupoSocial, volver: () -> Unit) {
    var vista by rememberSaveable { mutableStateOf("gastos") }
    var gasto by remember { mutableStateOf<GastoSocial?>(null) }
    var nuevo by remember { mutableStateOf(false) }
    var editar by remember { mutableStateOf(false) }
    var pide by remember { mutableStateOf<String?>(null) }
    var pago by remember { mutableStateOf<PagoSocial?>(null) }
    val t = remember(g, d.yo) { CuentasSocial.totales(g, d.yo) }
    val mi = CuentasSocial.miMiembro(g, d.yo)?.id
    fun nombre(id: String?) = CuentasSocial.nombre(g, id, d)
    val dias = remember(g) { g.gastos.groupBy { it.fecha }.toSortedMap(reverseOrder()).toList() }
    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = Medida.margen, end = Medida.margen, top = Medida.xs, bottom = Medida.reservaBarra + Medida.xl),
        verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas),
    ) {
        item { CabeceraPagina(g.nombre.lowercase() + ".", listOf(g.descripcion, CuentasSocial.cuenta(g.miembros.size, "persona", "personas")).filter { it.isNotBlank() }.joinToString(", ") + ".", volver) { Enlace("editar.") { editar = true } } }
        item {
            Column(Modifier.tarjetaOscura(), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
                Text("mi saldo, " + CuentasSocial.textoSaldo(t.saldo), style = Letra.detalle, color = Lienzo.sobreOscuroSuave)
                Text(CuentasSocial.dinero(t.saldo, signo = true), style = Letra.numeroGrande, color = Lienzo.sobreOscuro)
                Row(horizontalArrangement = Arrangement.spacedBy(Medida.l)) {
                    listOf("mis gastos." to t.mio, "total del grupo." to t.total).forEach { (r, c) ->
                        Column { Text(r, style = Letra.pie, color = Lienzo.sobreOscuroSuave); Text(CuentasSocial.dinero(c), style = Letra.numero, color = Lienzo.sobreOscuro) }
                    }
                }
            }
        }
        item { BotonCapsula("apuntar un gasto.", TonoCapsula.NARANJA, ancho = true) { nuevo = true } }
        item { Segmento(listOf("gastos" to "gastos.", "saldos" to "saldos."), vista) { vista = it } }
        if (vista == "gastos") {
            if (dias.isEmpty()) item { Column(Modifier.tarjeta()) { EstadoVacio("apunta el primer gasto y las cuentas salen solas.", "finanzas") } }
            items(dias, key = { it.first }) { (dia, lista) ->
                Column(verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
                    EtiquetaSeccion((Fechas.desdeIso(dia)?.let(Fechas::corta) ?: dia) + ".")
                    Column(Modifier.tarjeta(relleno = Medida.s)) {
                        lista.forEachIndexed { n, x ->
                            if (n > 0) Separador()
                            val quien = nombre(x.pagadoPor)
                            val detalle = if (x.tipo == "transferencia") "de $quien a ${nombre(x.reparto.firstOrNull()?.miembro)}"
                            else listOfNotNull((if (x.tipo == "ingreso") "recibido por " else "pagado por ") + if (quien == "tú") "ti" else quien, x.categoria,
                                x.reparto.firstOrNull { it.miembro == mi }?.let { "tu parte ${CuentasSocial.dinero(it.centimos)}" }).joinToString(", ")
                            Row(Modifier.fillMaxWidth().pulsable(0.98f) { gasto = x }.padding(vertical = Medida.xs), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
                                Column(Modifier.weight(1f)) {
                                    Text(x.titulo, style = Letra.cuerpoFuerte, color = Lienzo.tinta, maxLines = 2, overflow = TextOverflow.Ellipsis)
                                    Text(detalle, style = Letra.pie, color = Lienzo.tintaSecundaria)
                                }
                                Text(CuentasSocial.dinero(if (x.tipo == "ingreso") -x.centimos else x.centimos), style = Letra.numero, color = if (x.tipo == "transferencia") Lienzo.tintaSecundaria else Lienzo.tinta)
                            }
                        }
                    }
                }
            }
        } else {
            item(key = "saldos") {
                val s = CuentasSocial.saldos(g)
                Column(Modifier.tarjeta(relleno = Medida.s)) {
                    g.miembros.forEachIndexed { n, m ->
                        if (n > 0) Separador()
                        Row(Modifier.fillMaxWidth().defaultMinSize(minHeight = Medida.toque), verticalAlignment = Alignment.CenterVertically) {
                            Text(nombre(m.id), style = Letra.cuerpoFuerte, color = Lienzo.tinta, modifier = Modifier.weight(1f))
                            Text(CuentasSocial.dinero(s[m.id] ?: 0, signo = true), style = Letra.numero, color = tonoSaldo(s[m.id] ?: 0))
                        }
                    }
                }
            }
            item { EtiquetaSeccion("cómo saldar.") }
            item(key = "saldar") {
                val pagos = CuentasSocial.comoSaldar(g)
                Column(Modifier.tarjeta(relleno = Medida.s)) {
                    if (pagos.isEmpty()) EstadoVacio("todo saldado.", "finanzas")
                    pagos.forEachIndexed { n, p ->
                        if (n > 0) Separador()
                        Row(Modifier.fillMaxWidth().padding(vertical = Medida.xs), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
                            Column(Modifier.weight(1f)) {
                                Text(if (p.de == mi) "tú pagas a ${nombre(p.a)}." else if (p.a == mi) "${nombre(p.de)} te paga." else "${nombre(p.de)} paga a ${nombre(p.a)}.", style = Letra.cuerpo, color = Lienzo.tinta)
                                Text(CuentasSocial.dinero(p.centimos), style = Letra.numero, color = Lienzo.tinta)
                            }
                            BotonCapsula("pagado.", TonoCapsula.CLARO, activo = !estado.ocupado) { pago = p }
                        }
                    }
                }
            }
        }
        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Medida.l, Alignment.CenterHorizontally)) {
                Enlace("salir del grupo.", Lienzo.tintaSecundaria) { pide = "salir" }
                if (g.creadorId == d.yo) Enlace("borrar el grupo.", Lienzo.negativo) { pide = "borrar" }
            }
        }
    }
    if (nuevo) EditorGasto(estado, d, g, null) { nuevo = false }
    gasto?.let { x -> androidx.compose.runtime.key(x.id) { EditorGasto(estado, d, g, x) { gasto = null } } }
    if (editar) EditorGrupo(estado, d, g) { editar = false }
    when (pide) {
        "salir" -> Confirmar("¿salir del grupo?", "si apareces en algún gasto, seguirás saliendo con tu nombre para que las cuentas cuadren.", si = "salir.", alCancelar = { pide = null }) {
            pide = null; estado.lanzar("no se pudo salir del grupo.") { it.salirGrupo(g.id) }
        }
        "borrar" -> Confirmar("¿borrar el grupo?", "se borran todos sus gastos para todos sus miembros.", si = "borrar.", alCancelar = { pide = null }) {
            pide = null; estado.lanzar("no se pudo borrar el grupo.") { it.borrarGrupo(g.id) }
        }
    }
    pago?.let { p ->
        val id = remember(p) { nuevoId() }
        Confirmar("¿${nombre(p.de)} ya ${if (p.de == mi) "has" else "ha"} pagado ${CuentasSocial.dinero(p.centimos)} a ${if (p.a == mi) "ti" else nombre(p.a)}?", si = "pagado.", alCancelar = { pago = null }) {
            pago = null
            val x = GastoSocial(id, "transferencia", "Pago para saldar", p.centimos, p.de, "importes", listOf(ParteSocial(p.a, p.centimos)), Fechas.dia().toString(), null)
            estado.lanzar("no se pudo apuntar el pago.") { it.guardarGasto(g.id, x, true) }
        }
    }
}

/// openGrupoGastos: nombre, descripción, amigos y gente sin cuenta. Quien ya está no se quita: cada uno sale por su cuenta.
@Composable
fun EditorGrupo(estado: EstadoSocial, d: DatosSocial, g: GrupoSocial?, cerrarHoja: () -> Unit) {
    val id = remember { g?.id ?: nuevoId() }
    // Un id fijo por persona mientras dura la hoja: repetir un guardado a medias no la mete dos veces.
    val ids = remember { mutableMapOf<String, String>() }
    fun idDe(clave: String) = ids.getOrPut(clave) { nuevoId() }
    var nombre by remember { mutableStateOf(g?.nombre ?: "") }
    var descripcion by remember { mutableStateOf(g?.descripcion ?: "") }
    var elegidos by remember { mutableStateOf(setOf<String>()) }
    var invitados by remember { mutableStateOf(listOf<String>()) }
    var invitado by remember { mutableStateOf("") }
    val libres = d.amigos.filter { a -> g?.miembros.orEmpty().none { it.userId == a.id } }
    // El que se ha escrito y no se ha pulsado «añadir.» también cuenta.
    val gente = invitados + listOf(invitado.trim()).filter { it.isNotEmpty() }
    val cambiado = nombre != (g?.nombre ?: "") || descripcion != (g?.descripcion ?: "") || elegidos.isNotEmpty() || gente.isNotEmpty()
    fun anadir() { if (invitado.isNotBlank()) { invitados = gente; invitado = "" } }
    HojaGuardar(if (g == null) "nuevo grupo." else "el grupo.", cambiado, nombre.isNotBlank(), null, {
        val nuevos = (if (g == null) listOf(MiembroSocial(idDe("yo"), d.yo, d.miNombre.ifBlank { "Yo" })) else emptyList()) +
            libres.filter { it.id in elegidos }.map { MiembroSocial(idDe("u" + it.id), it.id, it.nombre) } + gente.mapIndexed { n, x -> MiembroSocial(idDe("i$n$x"), null, x) }
        estado.hacer("no se pudo guardar el grupo.") { it.guardarGrupo(id, g == null, nombre.trim(), descripcion.trim(), nuevos) }
    }, cerrarHoja) {
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            CampoTexto(nombre, { nombre = it }, "viaje a lisboa, piso, cena…", estilo = Letra.tituloTarjeta)
            Separador()
            CampoTexto(descripcion, { descripcion = it }, "descripción, si hace falta.")
        }
        EtiquetaSeccion("quién está.")
        Text(if (g == null) "tú." else g.miembros.joinToString(", ") { CuentasSocial.nombre(g, it.id, d) } + ".", style = Letra.cuerpo, color = Lienzo.tinta)
        if (libres.isNotEmpty()) ChipsVarios(libres.map { it.id to it.nombre }, elegidos) { elegidos = if (it in elegidos) elegidos - it else elegidos + it }
        else if (d.amigos.isEmpty()) Text("aún no tienes amigos en bitácora. puedes añadir a gente sin cuenta aquí debajo.", style = Letra.pie, color = Lienzo.tintaSecundaria)
        EtiquetaSeccion("alguien sin bitácora.")
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            invitados.forEachIndexed { n, x ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(x, style = Letra.cuerpo, color = Lienzo.tinta, modifier = Modifier.weight(1f))
                    Box(Modifier.semantics { contentDescription = "quitar a $x" }) { Enlace("quitar.", Lienzo.tintaSecundaria) { invitados = invitados.filterIndexed { i, _ -> i != n } } }
                }
                Separador()
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                CampoTexto(invitado, { invitado = it }, "nombre.", Modifier.weight(1f), teclado = KeyboardOptions(capitalization = KeyboardCapitalization.Words, imeAction = ImeAction.Done), acciones = KeyboardActions(onDone = { anadir() }))
                if (invitado.isNotBlank()) Enlace("añadir.") { anadir() }
            }
        }
    }
}

private data class CamposGasto(val tipo: String, val titulo: String, val importe: String, val fecha: String, val pagadoPor: String, val para: String, val categoria: String, val modo: String, val valores: Map<String, String>)

private fun leer(v: Map<String, String>) = v.mapNotNull { (k, t) -> CuentasSocial.cifra(t)?.let { k to it } }.toMap()

/// openGastoCompartido: gasto, transferencia o ingreso, y a partes iguales, por partes o por importes.
@Composable
fun EditorGasto(estado: EstadoSocial, d: DatosSocial, g: GrupoSocial, x: GastoSocial?, cerrarHoja: () -> Unit) {
    val id = remember { x?.id ?: nuevoId() }
    val yo = CuentasSocial.miMiembro(g, d.yo)?.id ?: g.miembros.firstOrNull()?.id ?: ""
    val inicial = remember {
        val modo = if (x == null || x.tipo == "transferencia") "igual" else x.modo
        val v = if (x == null || x.tipo == "transferencia") g.miembros.associate { it.id to "1" }
        else x.reparto.associate { r -> r.miembro to if (modo == "importes") CuentasSocial.escrito(r.centimos) else r.partes?.let { BigDecimal.valueOf(it).stripTrailingZeros().toPlainString().replace('.', ',') } ?: "1" }
        CamposGasto(x?.tipo ?: "gasto", x?.titulo ?: "", x?.let { CuentasSocial.escrito(it.centimos) } ?: "", x?.fecha ?: Fechas.dia().toString(), x?.pagadoPor ?: yo,
            x?.takeIf { it.tipo == "transferencia" }?.reparto?.firstOrNull()?.miembro ?: g.miembros.firstOrNull { it.id != yo }?.id ?: "", x?.categoria ?: "", modo, v)
    }
    var c by remember { mutableStateOf(inicial) }
    var fecha by remember { mutableStateOf(false) }
    val transferencia = c.tipo == "transferencia"
    val centimos = CuentasSocial.centimos(c.importe) ?: 0
    val reparto = if (transferencia) listOf(ParteSocial(c.para, centimos)).filter { it.miembro.isNotEmpty() } else CuentasSocial.reparto(g.miembros, c.modo, leer(c.valores), centimos)
    val suma = reparto.sumOf { it.centimos }
    val falta = when {
        c.titulo.isBlank() && !transferencia -> "ponle un título."
        centimos <= 0 -> "escribe el importe."
        reparto.isEmpty() -> "elige para quién es."
        transferencia && c.para == c.pagadoPor -> "una transferencia va de una persona a otra."
        !transferencia && suma != centimos -> if (suma < centimos) "faltan ${CuentasSocial.dinero(centimos - suma)} por repartir." else "te pasas ${CuentasSocial.dinero(suma - centimos)}."
        else -> null
    }
    val gente = g.miembros.map { it.id to CuentasSocial.nombre(g, it.id, d) + "." }
    HojaGuardar(if (x == null) "nuevo gasto." else "el gasto.", c != inicial, falta == null, x?.let { "¿borrar «${it.titulo}» para todo el grupo?" to suspend { estado.hacer("no se pudo borrar.") { r -> r.borrarGasto(id) } } }, {
        val fila = GastoSocial(id, c.tipo, c.titulo.trim().ifEmpty { "Transferencia" }, centimos, c.pagadoPor, if (transferencia) "importes" else c.modo, reparto, c.fecha, c.categoria.takeIf { it.isNotEmpty() && !transferencia })
        estado.hacer("no se pudo guardar el gasto.") { it.guardarGasto(g.id, fila, x == null) }
    }, cerrarHoja) {
        Segmento(listOf("gasto" to "gasto.", "transferencia" to "transferencia.", "ingreso" to "ingreso."), c.tipo) { c = c.copy(tipo = it) }
        Column(Modifier.tarjeta(relleno = Medida.s)) {
            CampoTexto(c.titulo, { c = c.copy(titulo = it) }, "cena, gasolina, supermercado…", estilo = Letra.tituloTarjeta)
            Separador()
            CampoTexto(c.importe, { c = c.copy(importe = it) }, "importe en euros.", estilo = Letra.numero, teclado = KeyboardOptions(keyboardType = KeyboardType.Decimal))
            Separador()
            FilaValor("fecha.", Fechas.desdeIso(c.fecha)?.let(Fechas::corta) ?: c.fecha) { fecha = true }
        }
        EtiquetaSeccion(if (transferencia) "de." else if (c.tipo == "ingreso") "recibido por." else "pagado por.")
        Chips(gente, c.pagadoPor) { c = c.copy(pagadoPor = it) }
        if (transferencia) {
            EtiquetaSeccion("para.")
            Chips(gente, c.para) { c = c.copy(para = it) }
        } else {
            EtiquetaSeccion("para quién.")
            Segmento(listOf("igual" to "iguales.", "partes" to "por partes.", "importes" to "importes."), c.modo) { m ->
                // cambiarModoReparto: a importes, con lo que tocaba a cada uno; a los otros, marcado quien tenía algo.
                if (m != c.modo) c = c.copy(modo = m, valores = if (m == "importes") reparto.associate { it.miembro to CuentasSocial.escrito(it.centimos) } else leer(c.valores).filter { it.value.signum() > 0 }.mapValues { "1" })
            }
            Column(Modifier.tarjeta(relleno = Medida.s)) {
                g.miembros.forEachIndexed { n, m ->
                    if (n > 0) Separador()
                    val parte = reparto.firstOrNull { it.miembro == m.id }
                    val nom = CuentasSocial.nombre(g, m.id, d)
                    val fila = Modifier.fillMaxWidth().defaultMinSize(minHeight = Medida.toque)
                    if (c.modo == "igual") {
                        val on = m.id in c.valores
                        Row(verticalAlignment = Alignment.CenterVertically, modifier = fila.pulsable(0.98f) { c = c.copy(valores = if (on) c.valores - m.id else c.valores + (m.id to "1")) }
                            .semantics { contentDescription = if (on) "$nom, paga" else "$nom, no paga" }) {
                            Text(nom, style = if (on) Letra.cuerpoFuerte else Letra.cuerpo, color = if (on) Lienzo.tinta else Lienzo.tintaTerciaria, modifier = Modifier.weight(1f))
                            Text(if (on) CuentasSocial.dinero(parte?.centimos ?: 0) else "fuera.", style = Letra.numero, color = Lienzo.tintaSecundaria)
                        }
                    } else Row(fila, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Medida.s)) {
                        Text(nom, style = Letra.cuerpoFuerte, color = Lienzo.tinta, modifier = Modifier.weight(1f))
                        Box(Modifier.semantics { contentDescription = "lo de $nom" }) {
                            CampoTexto(c.valores[m.id] ?: "", { v -> c = c.copy(valores = if (v.isEmpty()) c.valores - m.id else c.valores + (m.id to v)) }, "0", Modifier.widthIn(max = 72.dp), estilo = Letra.numero, teclado = KeyboardOptions(keyboardType = KeyboardType.Decimal))
                        }
                        if (c.modo == "partes") Text(CuentasSocial.dinero(parte?.centimos ?: 0), style = Letra.numero, color = Lienzo.tintaSecundaria)
                    }
                }
            }
            EtiquetaSeccion("categoría.")
            Chips(CuentasSocial.categorias.map { it to "$it." }, c.categoria) { c = c.copy(categoria = if (c.categoria == it) "" else it) }
        }
        if (falta != null && c != inicial) Text(falta, style = Letra.pie, color = Lienzo.negativo)
        if (fecha) ElegirFecha(Fechas.desdeIso(c.fecha) ?: Fechas.dia(), { fecha = false }) { c = c.copy(fecha = it.toString()); fecha = false }
    }
}
