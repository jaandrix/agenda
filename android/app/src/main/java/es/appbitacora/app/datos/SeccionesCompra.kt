package es.appbitacora.app.datos

import java.text.Normalizer

// COMPRA_SECCIONES, compraClave y compraSeccion (js/compra.js): la web no guarda la sección en el producto, la deduce del
// texto y de lo aprendido (`aprendido[compraClave]`).
object SeccionesCompra {
    private val reglas = listOf(
        Triple("aperitivo", "aperitivos y dulces.", Regex("""\b(almendra|nuez|nueces|avellana|quesito|gusanito|risko|turron|polvoron|mantecado|crocan|lacasito|chuche|huesito|patatas? (?:fritas|de bolsa|de jamon|jamon|serrano|sabor|onduladas|campesinas|lisas|al punto de sal|chips)|chips|nachos|doritos|snack|ganchito|palomita|maiz frito|frutos secos|cacahuet|pipas|pistacho|anacardo|chicle|caramelo|golosina|gominola|regaliz|chocolatina|bombon|tortitas? (?:de maiz|de arroz|campestre)|aceitunas?|encurtido|pepinillo|banderilla)""")),
        Triple("fruta", "frutas y verduras.", Regex("""\b(repollo|remolacha|ciruela|albaricoque|papaya|granada|higos?\b|nispero|caqui|pomelo|moras\b|nabos?\b|rabano|habas\b|endivia|escarola|manzan|platan|naranj|mandarin|limon|lima\b|pera\b|peras\b|uvas?\b|fres|kiwi|melon|sandi|pina\b|mango|aguacate|tomate(?! frito)|lechug|cebolla|ajo\b|ajos\b|patata|zanahori|pimiento|calabac|calabaza|berenjen|pepino|brocoli|coliflor|espinac|acelga|champin|seta|fruta|verdura|ensalad|canonigo|rucula|perejil|cilantro|albahaca|puerro|apio|judias? verdes?|alcachof|esparrago|boniato|melocoton|nectarina|cereza|arandano|frambuesa)""")),
        Triple("fresco", "carne y pescado.", Regex("""\b(salami|sobrasada|morcilla|butifarra|pate\b|trucha|rodaballo|rape\b|lenguado|emperador|anchoa|arenque|cabracho|bonito\b|codorni|perdiz|pato\b|rinon|callos|sesos|molleja|pollo|pavo|ternera|cerdo|solomillo|lomo|costilla|secreto|presa|pluma|chuleta|entrecot|cordero|conejo|pechuga|muslo|alitas?|carne|filete|hamburgues|albondiga|salchich|chorizo|jamon|fuet|salchichon|mortadela|bacon|beicon|panceta|pescado|salmon|merluza|bacalao|dorada|lubina|sardina|boqueron|gamba|langostino|calamar|sepia|pulpo|mejill|almeja)""")),
        Triple("lacteo", "lácteos y huevos.", Regex("""\b(postres? lacteos?|leche(?! de avena| de soja| de almendra)|yogur|queso|roquefort|mozzarella|mantequilla|margarina|nata|huevo|kefir|batido|natillas|flan|cuajada|requeson)""")),
        Triple("pan", "panadería.", Regex("""\b(ensaimada|tortitas\b|colines|reganas|tortillas? de (?:trigo|maiz)|berlina|churro|pan\b|panes|barra|baguette|bocadillo|chapata|hogaza|bollo|bolleria|croissant|cruasan|magdalen|napolitana|donut|tostad|biscote|bizcocho|galleta|picos\b|rosquilla)""")),
        Triple("despensa", "pasta, arroz y conservas.", Regex("""\b(judias blancas|maiz en lata|cornflakes|nocilla|comino|tomillo|romero|laurel|canela|azafran|bicarbonato|gelatina|colorante|arroz|pasta|macarr|espagu|tallarin|fideo|lenteja|garbanzo|alubia|judion|harina|azucar|sal\b|aceite|vinagre|atun|sardinas en lata|conserva|tomate frito|tomate triturado|salsa|ketchup|mayonesa|mostaza|especia|pimienta|pimenton|oregano|caldo|pastilla de caldo|sopa|pure|cafe|te\b|infusion|manzanilla|cacao|cereal|avena|muesli|miel|mermelada|chocolate|crema de cacao|levadura|pan rallado|maiz dulce)""")),
        Triple("congelado", "congelados.", Regex("""\b(san jacobo|congelad|helado|pizza|nugget|croqueta|empanadilla|guisantes|varitas|lasana)""")),
        Triple("bebida", "bebidas.", Regex("""\b(whisky|ron\b|ginebra|vodka|licor|mosto|sangria|bitter|vermu|brandy|agua|refresco|coca.?cola|fanta|aquarius|zumo|nectar|cerveza|vino|cava|sidra|bebida|tonica|gaseosa|leche de (?:avena|soja|almendra)|bebida vegetal|isotonica|energetica)""")),
        Triple("limpieza", "limpieza y hogar.", Regex("""\b(desinfectante|guantes|quitamanchas|abrillantador|antical|pastillas? para el (?:inodoro|vater|wc)|escoba|recogedor|pinzas|detergente|suavizante|lejia|friegasuelos|lavavajillas|fregona|mopa|bayeta|estropajo|papel de cocina|papel higienico|servilleta|bolsas? de basura|basura|limpia|limpiador|quitagrasas|ambientador|insecticida|pilas?\b|bombilla|papel de aluminio|film|vela)""")),
        Triple("higiene", "higiene.", Regex("""\b(papel de vater|espuma de afeitar|panuelos|alcohol\b|gasas?\b|tiritas?\b|locion|champu|acondicionador|gel\b|jabon|pasta de dientes|dentifrico|cepillo|desodorante|compresa|tampon|crema|cuchilla|maquinilla|algodon|bastoncillo|colonia|toallitas|panal|protector solar|enjuague)""")),
    )
    private val caldo = Regex("""\b(caldo|sopa|cubito|pastilla de caldo|crema de verduras)\b""")
    private val acentos = Regex("\\p{Mn}+")
    private val cantidad = Regex("""^\s*\d+(?:[.,]\d+)?\s*(?:kg|g|l|ml|uds?|paquetes?|botes?|latas?|docenas?|x)?\s+""")
    private val raros = Regex("[^a-z0-9ñ ]+")
    private val espacios = Regex("\\s+")
    private val plural = Regex("(?:es|s)\$")

    /// En el orden en que se recorre la tienda.
    val todas: List<Pair<String, String>> = reglas.map { it.first to it.second } + ("otros" to "otros.")

    private fun plano(t: String) = Normalizer.normalize(t.lowercase(), Normalizer.Form.NFD).replace(acentos, "")

    /// El mismo producto escrito de otra forma: sin cantidad delante, acentos ni plural.
    fun clave(t: String): String = plano(t).replace(cantidad, "").replace(raros, " ").replace(espacios, " ").trim()
        .split(" ").joinToString(" ") { if (it.length > 4) it.replace(plural, "") else it }

    fun deducir(t: String): String {
        val p = plano(t)
        return if (caldo.containsMatchIn(p)) "despensa" else reglas.firstOrNull { it.third.containsMatchIn(p) }?.first ?: "otros"
    }

    /// Lo aprendido manda; `guardada` es la que escribían versiones viejas de la app del iPhone.
    fun de(texto: String, guardada: String?, aprendido: Map<String, String>): String {
        fun vale(s: String?) = s != null && todas.any { it.first == s }
        aprendido[clave(texto)]?.takeIf(::vale)?.let { return it }
        val d = deducir(texto)
        return if (d == "otros" && vale(guardada)) guardada!! else d
    }
}
