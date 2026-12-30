package es.appbitacora.app.datos

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

// Bloque F: ponerPerfil y ponerApartado (Operaciones.swift), los interruptores de avisos (OperacionesAjustes.swift) y los
// cumpleaños (FichaCumpleOp en AvisosView.swift).
@Serializable
sealed class OperacionAjuste : Operacion() {
    abstract fun aplicar(valores: Valores): Cambios

    @Serializable
    @SerialName("ponerPerfil")
    data class Perfil(val perfil: String) : OperacionAjuste() {
        override val claves get() = listOf("apartadosConfig")
        override fun aplicar(valores: Valores): Cambios {
            val cfg = valores["apartadosConfig"].objeto ?: JsonObject(emptyMap())
            if (Apartados.perfiles.none { it.first == perfil } || cfg["perfil"].texto == perfil) return emptyMap()
            return mapOf("apartadosConfig" to cfg.con("perfil" to js(perfil)))
        }
    }

    @Serializable
    @SerialName("ponerApartado")
    data class PonerApartado(val vista: String, val visible: Boolean) : OperacionAjuste() {
        override val claves get() = listOf("apartadosConfig")
        override fun aplicar(valores: Valores): Cambios {
            val cfg = valores["apartadosConfig"].objeto ?: JsonObject(emptyMap())
            val op = cfg["opcionales"].objeto ?: JsonObject(emptyMap())
            if (Apartados.opcionales.none { it.first == vista } || op[vista].booleano == visible) return emptyMap()
            return mapOf("apartadosConfig" to cfg.con("opcionales" to op.con(vista to js(visible))))
        }
    }

    /// Apagado se guarda `false`; encendido, la clave se quita.
    @Serializable
    @SerialName("ajusteAviso")
    data class AvisoAutomatico(val tipo: String, val activo: Boolean) : OperacionAjuste() {
        override val claves get() = listOf("preferenciasAvisos")
        override fun aplicar(valores: Valores): Cambios {
            val p = valores["preferenciasAvisos"].objeto ?: JsonObject(emptyMap())
            if (AvisosAutomaticos.lista.none { it.first == tipo }) return emptyMap()
            val nuevo = AvisosAutomaticos.poner(p, tipo, activo)
            return if (nuevo == p) emptyMap() else mapOf("preferenciasAvisos" to nuevo)
        }
    }

    /// Crea o cambia un cumpleaños. Sin el año, 2000 y `sinAnio`, como la web; lo demás de la ficha se conserva.
    @Serializable
    @SerialName("fichaCumple")
    data class FichaCumple(val id: String, val nombre: String, val fecha: String, val sinAnio: Boolean, val notas: String) : OperacionAjuste() {
        override val claves get() = listOf("entries")
        override fun aplicar(valores: Valores): Cambios {
            val n = nombre.trim().take(120)
            if (n.isEmpty() || Fechas.desdeIso(fecha) == null) return emptyMap()
            val f = js(if (sinAnio) "2000" + fecha.drop(4) else fecha)
            val lista = valores["entries"].lista.orEmpty()
            val i = lista.indexOfFirst { it["id"].comoId == id }
            val antes = if (i >= 0) lista[i].objeto?.takeIf { it["type"].texto == "birthday" } ?: return emptyMap()
            else objeto("id" to js(id), "type" to js("birthday"), "categoryId" to js("cat_general"), "tags" to JsonArray(emptyList()), "lastName" to js(""))
            var e = antes.con("title" to js(n), "firstName" to js(n), "birthDate" to f, "date" to f, "notes" to js(notas.take(2000)))
            e = if (sinAnio) e.con("sinAnio" to js(true)) else e.sin("sinAnio")
            if (e == antes) return emptyMap()
            return mapOf("entries" to JsonArray(if (i >= 0) lista.toMutableList<JsonElement>().also { it[i] = e } else lista + e))
        }
    }
}
