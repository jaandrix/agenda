package es.appbitacora.app.pantallas.ajustes

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import es.appbitacora.app.datos.Apartados
import es.appbitacora.app.datos.AvisosAutomaticos
import es.appbitacora.app.datos.DocumentoBitacora
import es.appbitacora.app.datos.Operacion
import es.appbitacora.app.datos.OperacionAjuste
import es.appbitacora.app.datos.get
import es.appbitacora.app.datos.texto
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.CabeceraPagina
import es.appbitacora.app.diseno.Chips
import es.appbitacora.app.diseno.EtiquetaSeccion
import es.appbitacora.app.diseno.FilaValor
import es.appbitacora.app.diseno.Interruptor
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.Medida
import es.appbitacora.app.diseno.Separador
import es.appbitacora.app.diseno.TonoCapsula
import es.appbitacora.app.diseno.tarjeta

// AjustesView.swift, con lo que es de este móvil y los apartados. Conexiones, invitar, tus datos y borrar la cuenta siguen en
// la web: se llega desde el último botón.
@Composable
fun AjustesPantalla(doc: DocumentoBitacora, correo: String?, apariencia: String, ponerApariencia: (String) -> Unit, bloqueo: Boolean, conPin: Boolean,
                    ponerBloqueo: (Boolean) -> Unit, hacer: (Operacion) -> Unit, avisos: () -> Unit, web: () -> Unit, salir: () -> Unit, volver: () -> Unit) {
    val visibles = remember(doc) { Apartados.opcionales.associate { it.first to Apartados.visible(it.first, doc) } }
    val perfil = doc.valor("apartadosConfig")["perfil"].texto ?: "ambos"
    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = Medida.margen, end = Medida.margen, top = Medida.xs, bottom = Medida.reservaBarra + Medida.xl),
        verticalArrangement = Arrangement.spacedBy(Medida.entreTarjetas),
    ) {
        item { CabeceraPagina("ajustes.", correo, volver) }
        item { EtiquetaSeccion("este móvil.") }
        item {
            Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
                Text("apariencia.", style = Letra.cuerpoFuerte, color = Lienzo.tinta)
                Chips(listOf("sistema" to "sistema.", "claro" to "claro.", "oscuro" to "oscuro."), apariencia, elegir = ponerApariencia)
                Separador()
                Interruptor("pedir la huella al abrir.", if (conPin) "o la cara, o el pin del móvil. tu cuenta sigue con su contraseña." else "pon antes un pin o una huella en los ajustes de android.",
                    bloqueo, ponerBloqueo)
                Separador()
                val n = AvisosAutomaticos.apagados(doc).size
                FilaValor("avisos.", if (n == 0) "todos" else if (n == 1) "1 apagado" else "$n apagados", alTocar = avisos)
            }
        }
        item { EtiquetaSeccion("eres.") }
        item {
            Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
                Chips(Apartados.perfiles, perfil) { hacer(OperacionAjuste.Perfil(it)) }
                Text("estudiante quita empleo; trabajo quita estudios y sus avisos. abajo lo cambias uno a uno.", style = Letra.pie, color = Lienzo.tintaSecundaria)
            }
        }
        item { EtiquetaSeccion("apartados opcionales.") }
        item {
            Column(Modifier.tarjeta(), verticalArrangement = Arrangement.spacedBy(Medida.s)) {
                Apartados.opcionales.forEachIndexed { i, (vista, titulo, texto) ->
                    if (i > 0) Separador()
                    Interruptor(titulo, texto, visibles[vista] == true) { hacer(OperacionAjuste.PonerApartado(vista, it)) }
                }
            }
        }
        item { Text("ocultar un apartado no borra nada: vuelve con sus datos al encenderlo.", style = Letra.pie, color = Lienzo.tintaSecundaria, modifier = Modifier.padding(horizontal = Medida.xs)) }
        item {
            Column(Modifier.padding(top = Medida.s), verticalArrangement = Arrangement.spacedBy(Medida.xs)) {
                BotonCapsula("más ajustes en la web.", TonoCapsula.BLANCO, ancho = true, alTocar = web)
                BotonCapsula("salir de este móvil.", TonoCapsula.BLANCO, ancho = true, alTocar = salir)
            }
        }
    }
}
