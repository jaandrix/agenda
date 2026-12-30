package es.appbitacora.app.nucleo

import android.content.Context

// Lo que es de este móvil y no viaja a la nube: apariencia, apartados más abiertos y el borrador de apuntar.
class Preferencias(contexto: Context) {
    private val p = contexto.getSharedPreferences("ajustes", Context.MODE_PRIVATE)

    var apariencia: String
        get() = p.getString("apariencia", null) ?: "sistema"
        set(v) = p.edit().putString("apariencia", v).apply()

    /// Tapa las cifras de Finanzas solo en este móvil.
    var taparCifras: Boolean
        get() = p.getBoolean("taparCifras", false)
        set(v) = p.edit().putBoolean("taparCifras", v).apply()

    fun contarVisita(vista: String) = p.edit().putInt("visita.$vista", visitas(vista) + 1).apply()
    private fun visitas(vista: String) = p.getInt("visita.$vista", 0)

    /// De más a menos abiertos; sin visitas no salen.
    fun masUsados(): List<String> = p.all.keys.filter { it.startsWith("visita.") }.map { it.removePrefix("visita.") }.sortedByDescending { visitas(it) }

    /// Lo escrito en apuntar sin terminar, tres días.
    fun borrador(uid: String, ahora: Long = System.currentTimeMillis()): String =
        if (ahora - p.getLong("borradorEn.$uid", 0) < 3 * 86_400_000L) p.getString("borrador.$uid", null) ?: "" else ""

    fun guardarBorrador(uid: String, texto: String) {
        if (texto.isBlank()) p.edit().remove("borrador.$uid").remove("borradorEn.$uid").apply()
        else p.edit().putString("borrador.$uid", texto).putLong("borradorEn.$uid", System.currentTimeMillis()).apply()
    }

    /// Al salir de la cuenta: no queda nada suyo; la apariencia es del móvil y se queda.
    fun olvidar(uid: String) {
        val e = p.edit().remove("borrador.$uid").remove("borradorEn.$uid")
        p.all.keys.filter { it.startsWith("visita.") }.forEach { e.remove(it) }
        e.apply()
    }
}
