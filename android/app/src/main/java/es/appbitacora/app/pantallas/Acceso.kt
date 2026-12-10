package es.appbitacora.app.pantallas

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import es.appbitacora.app.diseno.BotonCapsula
import es.appbitacora.app.diseno.Hueco
import es.appbitacora.app.diseno.Letra
import es.appbitacora.app.diseno.Lienzo
import es.appbitacora.app.diseno.LogoB
import es.appbitacora.app.diseno.Medida

// Acceso con correo y contraseña, como la pantalla de entrada de la nativa de iPhone.
@Composable
fun AccesoPantalla(entrando: Boolean, error: String?, entrar: (String, String) -> Unit) {
    var correo by rememberSaveable { mutableStateOf("") }
    var clave by rememberSaveable { mutableStateOf("") }
    val listo = correo.contains("@") && clave.isNotEmpty() && !entrando
    Box(Modifier.fillMaxSize().background(Lienzo.fondo).safeDrawingPadding().imePadding(), contentAlignment = Alignment.Center) {
        Column(Modifier.fillMaxWidth().padding(horizontal = Medida.xl), horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(Medida.s)) {
            LogoB(64.dp)
            Hueco(Medida.xs)
            Text("bitácora.", style = Letra.titulo, color = Lienzo.tinta)
            Text("entra con tu cuenta.", style = Letra.cuerpo, color = Lienzo.tintaSecundaria)
            Hueco(Medida.m)
            Campo(correo, { correo = it }, "correo.", KeyboardType.Email, ImeAction.Next)
            Campo(clave, { clave = it }, "contraseña.", KeyboardType.Password, ImeAction.Go, secreto = true) { if (listo) entrar(correo, clave) }
            if (error != null) Text(error, style = Letra.detalle, color = Lienzo.negativo)
            Hueco(Medida.xs)
            BotonCapsula(if (entrando) "entrando…" else "entrar.", ancho = true, activo = listo) { entrar(correo, clave) }
        }
    }
}

@Composable
private fun Campo(valor: String, cambiar: (String) -> Unit, pista: String, teclado: KeyboardType, accion: ImeAction,
                  secreto: Boolean = false, alTerminar: () -> Unit = {}) {
    BasicTextField(
        value = valor,
        onValueChange = cambiar,
        singleLine = true,
        textStyle = Letra.cuerpo.copy(color = Lienzo.tinta),
        cursorBrush = SolidColor(Lienzo.naranja),
        visualTransformation = if (secreto) PasswordVisualTransformation() else VisualTransformation.None,
        keyboardOptions = KeyboardOptions(keyboardType = teclado, imeAction = accion, autoCorrectEnabled = false),
        keyboardActions = KeyboardActions(onGo = { alTerminar() }),
        modifier = Modifier.fillMaxWidth(),
        decorationBox = { interior ->
            Box(Modifier.fillMaxWidth().height(Medida.alturaControl).clip(RoundedCornerShape(Medida.radioControl))
                .background(Lienzo.tarjeta).padding(horizontal = Medida.m), contentAlignment = Alignment.CenterStart) {
                if (valor.isEmpty()) Text(pista, style = Letra.cuerpo, color = Lienzo.tintaTerciaria)
                interior()
            }
        },
    )
}
