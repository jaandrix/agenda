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

    /// Los avisos de eventos de este móvil: apagados de entrada, que quien ya recibe los de la web los tendría dos veces.
    var avisosEventos: Boolean
        get() = p.getBoolean("avisosEventos", false)
        set(v) = p.edit().putBoolean("avisosEventos", v).apply()

    /// Los últimos precios de las inversiones (`bitacora-precios` en la web).
    var precios: String?
        get() = p.getString("precios", null)
        set(v) = p.edit().putString("precios", v).apply()

    /// La cuenta abierta: los widgets leen su copia sin arrancar la app.
    var uid: String?
        get() = p.getString("uid", null)
        set(v) = p.edit().putString("uid", v).apply()

    /// Asignaturas recogidas en Estudios.
    var estudiosPlegadas: Set<String>
        get() = p.getStringSet("estudiosPlegadas", null).orEmpty().toSet()
        set(v) = p.edit().putStringSet("estudiosPlegadas", v).apply()

    /// Pedir la huella al abrir.
    var bloqueo: Boolean
        get() = p.getBoolean("bloqueo", false)
        set(v) = p.edit().putBoolean("bloqueo", v).apply()

    data class VistaOcio(val orden: String, val filtro: String, val plataforma: String)

    /// Orden y filtro de cada pestaña de Ocio.
    fun ocio(tipo: String) = VistaOcio(p.getString("ocio.orden.$tipo", null) ?: "recientes", p.getString("ocio.filtro.$tipo", null) ?: "todos", p.getString("ocio.plataforma.$tipo", null) ?: "")
    fun guardarOcio(tipo: String, v: VistaOcio) = p.edit().putString("ocio.orden.$tipo", v.orden).putString("ocio.filtro.$tipo", v.filtro).putString("ocio.plataforma.$tipo", v.plataforma).apply()

    /// Entradas a las que ya se les ha buscado portada.
    var portadasIntentadas: Set<String>
        get() = p.getStringSet("ocio.portadas", null).orEmpty().toSet()
        set(v) = p.edit().putStringSet("ocio.portadas", v).apply()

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
        val e = p.edit().remove("borrador.$uid").remove("borradorEn.$uid").remove("avisosEventos").remove("bloqueo").remove("uid").remove("estudiosPlegadas").remove("precios")
        p.all.keys.filter { it.startsWith("visita.") || it.startsWith("ocio.") }.forEach { e.remove(it) }
        e.apply()
    }
}
