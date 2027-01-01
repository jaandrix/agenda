package es.appbitacora.app.nucleo

import android.app.Activity
import android.app.KeyguardManager
import android.content.Context
import android.hardware.biometrics.BiometricManager.Authenticators
import android.hardware.biometrics.BiometricPrompt
import android.os.Build
import android.os.CancellationSignal
import androidx.activity.compose.LocalActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember

// Biometria.swift: la huella o la cara, y si fallan, el PIN del móvil. Solo abre una sesión que ya es válida aquí.
object Huella {
    /// Sin PIN ni patrón en el móvil no hay con qué bloquear.
    fun disponible(c: Context): Boolean = c.getSystemService(KeyguardManager::class.java)?.isDeviceSecure == true
}

/// Para pedir la huella: motivo y qué hacer con el resultado.
@Composable
fun recordarHuella(): (String, (Boolean) -> Unit) -> Unit {
    val actividad = LocalActivity.current
    val espera = remember { arrayOfNulls<(Boolean) -> Unit>(1) }
    val clasica = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        val f = espera[0]
        espera[0] = null
        f?.invoke(r.resultCode == Activity.RESULT_OK)
    }
    return remember(actividad) {
        { motivo, alFinal ->
            if (actividad == null) alFinal(false)
            else if (Build.VERSION.SDK_INT >= 30) {
                BiometricPrompt.Builder(actividad).setTitle("bitácora.").setSubtitle(motivo)
                    .setAllowedAuthenticators(Authenticators.BIOMETRIC_WEAK or Authenticators.DEVICE_CREDENTIAL).build()
                    .authenticate(CancellationSignal(), actividad.mainExecutor, object : BiometricPrompt.AuthenticationCallback() {
                        override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult?) = alFinal(true)
                        override fun onAuthenticationError(errorCode: Int, errString: CharSequence?) = alFinal(false)
                    })
            } else {
                @Suppress("DEPRECATION")
                val i = actividad.getSystemService(KeyguardManager::class.java)?.createConfirmDeviceCredentialIntent("bitácora.", motivo)
                if (i == null) alFinal(false) else { espera[0] = alFinal; clasica.launch(i) }
            }
        }
    }
}
