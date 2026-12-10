package es.appbitacora.app.pantallas

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import es.appbitacora.app.datos.CategoriaEvento
import es.appbitacora.app.datos.EventoDia
import es.appbitacora.app.diseno.CasillaMarcar
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.Puntito
import es.appbitacora.app.diseno.TipoPunto
import es.appbitacora.app.diseno.tarjeta
import es.appbitacora.app.diseno.tarjetaTipo

// PiezasInicio.swift: FilaTareaInicio y FilaEventoInicio. Las usan Inicio y Calendario.

/// Una tarea del día en su tarjeta blanca: casilla a la izquierda (solo marca), título y hora pequeña a la derecha.
@Composable
fun FilaTarea(hora: String?, titulo: String, notas: String, hecha: Boolean, arrastrada: Boolean = false, marcar: () -> Unit) {
    val detalle = buildList {
        if (arrastrada && !hecha) add("de antes.")
        if (notas.isNotEmpty()) add(notas)
    }.joinToString(", ").ifEmpty { null }
    Row(
        Modifier.tarjeta(relleno = Medida.xxs, radio = Medida.radioFila).padding(end = Medida.s - Medida.xxs),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        CasillaMarcar(hecha, marcar)
        Column(Modifier.weight(1f).defaultMinSize(minHeight = Medida.toque), verticalArrangement = Arrangement.Center) {
            Text(titulo, style = Letra.cuerpoFuerte, color = if (hecha) Lienzo.tintaTerciaria else Lienzo.tinta, maxLines = 2,
                overflow = TextOverflow.Ellipsis, textDecoration = if (hecha) TextDecoration.LineThrough else null)
            if (detalle != null) {
                Text(detalle, style = Letra.pie, color = if (arrastrada && !hecha) Lienzo.naranjaProfundo else Lienzo.tintaSecundaria,
                    maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
        Spacer(Modifier.width(Medida.xs))
        if (hora != null) Text(hora, style = Letra.hora, color = Lienzo.tintaSecundaria)
    }
}

/// Un evento: con categoría, su símbolo en el color del tipo; sin ella, el puntito. Tarjeta rellena del pastel del tipo.
@Composable
fun FilaEvento(evento: EventoDia, suave: Boolean = false) {
    val tipo = if (suave) TipoPunto.OTRO else TipoPunto.de(evento.tipo)
    val tinta = tipo.tintaRelleno
    val simbolo = CategoriaEvento.imagenFila(evento.tipoEvento)
    Row(
        Modifier.tarjetaTipo(tipo, relleno = Medida.xxs, radio = Medida.radioFila).padding(end = Medida.s - Medida.xxs),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(Medida.toque), contentAlignment = Alignment.Center) {
            Box(
                Modifier.size(Medida.iconoPequeno)
                    .clip(RoundedCornerShape(Medida.concentrico(16f, 8f)))
                    .background(if (tipo.relleno == null) Color.Transparent else Lienzo.sobreRelleno),
                contentAlignment = Alignment.Center,
            ) {
                val color = if (suave) Lienzo.tintaTerciaria else TipoPunto.de(evento.tipo).color
                if (simbolo != null) {
                    Icon(painterResource(simbolo), contentDescription = CategoriaEvento.nombre(evento.tipoEvento), tint = color,
                        modifier = Modifier.size(14.dp))
                } else {
                    Puntito(color, 8.dp)
                }
            }
        }
        Column(Modifier.weight(1f).defaultMinSize(minHeight = Medida.toque).padding(vertical = 4.dp), verticalArrangement = Arrangement.Center) {
            Text(evento.titulo, style = Letra.cuerpoFuerte, color = if (suave) Lienzo.tintaSecundaria else Lienzo.tinta, maxLines = 2,
                overflow = TextOverflow.Ellipsis)
            if (evento.meta.isNotEmpty()) Text(evento.meta, style = Letra.pie, color = tinta, maxLines = 2, overflow = TextOverflow.Ellipsis)
        }
        Spacer(Modifier.width(Medida.xs))
        if (evento.hora != null) Text(evento.hora, style = Letra.hora, color = tinta)
    }
}

@Composable
fun AnchoCompleto(contenido: @Composable () -> Unit) {
    Box(Modifier.fillMaxWidth()) { contenido() }
}
