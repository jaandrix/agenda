// ============================================================
//  APUNTAR (el + de la barra del móvil y el rayo del escritorio)
//  Una línea que entiende lo que escribes, aunque sean varias cosas en una
//  frase, y enseña qué va a crear con cada una antes de guardarlo:
//    «gimnasio mañana a las 19»          → tarea del planificador
//    «dentista el jueves a las 5 y el viernes cena con Marta en La Pepita»
//                                        → dos eventos (salud y social, con lugar)
//    «café 2,40 €», «gasté 30 en gasolina en efectivo» → gasto con categoría
//    «comprar pan y leche», «se ha acabado el aceite»  → lista de la compra
//    «cumple de Ana el 3 de mayo»        → cumpleaños
//    «examen de estadística el 20», «entregar el trabajo de psicología el 25»
//                                        → examen / entrega en su asignatura
//    «gimnasio todos los lunes y jueves a las 19» → tarea que se repite
//    «clase de inglés los martes a las 18»       → horario de clases
//    «viaje a Lisboa del 3 al 7 de noviembre»    → viaje
//  Los tipos nuevos se crean con el aplicador del conector (aplicarOpConector),
//  así hacen lo mismo que si se lo pidieras a Claude y se pueden deshacer.
// ============================================================
let apuntarFechaBase = null;
// Lo que se va a apuntar (una o varias cosas) y el tipo elegido a mano en cada una.
let apuntarItems = [];
let apuntarElegidos = {};

const APUNTAR_DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const APUNTAR_DIAS_RE = '(domingos?|lunes|martes|miercoles|jueves|viernes|sabados?)';
const APUNTAR_DIA_CLAVE = { lunes: 'lun', martes: 'mar', miercoles: 'mie', jueves: 'jue', viernes: 'vie', sabado: 'sab', domingo: 'dom' };

function apuntarNorm(t) { return stripAccents(String(t || '').toLowerCase()); }

// Lectura por fases (12-12): primero se arregla la frase (abreviaturas, faltas en las palabras clave, «15 mayo»),
// después la primera palabra puede decir el tipo y luego se van quitando fecha, hora, importe...: lo que queda es el
// título. Las sustituciones buscan en el texto normalizado y cambian el original en el mismo sitio (misma longitud).
function apuntarSustituir(s, re, fn) {
    const nn = apuntarNorm(s);
    if (nn.length !== s.length) return s;
    let salida = '', ultimo = 0;
    for (const m of nn.matchAll(re)) {
        salida += s.slice(ultimo, m.index) + fn(m, s.slice(m.index, m.index + m[0].length));
        ultimo = m.index + m[0].length;
    }
    return salida + s.slice(ultimo);
}
// Distancia entre dos palabras contando una letra cambiada, de más, de menos o dos letras al revés (Damerau).
function apuntarDistancia(a, b) {
    const d = [];
    for (let i = 0; i <= a.length; i++) { d[i] = [i]; }
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
}
// Una palabra mal escrita que se parece a una de la lista (misma primera letra; una falta, o dos en las largas).
// Las cortas no se corrigen: «tarta» no es «tarea» ni «manzana» es «mañana».
function apuntarParecida(w, lista, prohibidas) {
    if (w.length < 5 || prohibidas.has(w)) return '';
    for (const k of lista) {
        if (k.length < 6 || k[0] !== w[0] || Math.abs(k.length - w.length) > 2) continue;
        if (apuntarDistancia(w, k) <= (k.length >= 9 ? 2 : 1)) return k;
    }
    return '';
}
const APUNTAR_CORREGIR = { cumpleanos: 'cumpleaños', examen: 'examen', reunion: 'reunión', recuperacion: 'recuperación', miercoles: 'miércoles',
    septiembre: 'septiembre', octubre: 'octubre', noviembre: 'noviembre', diciembre: 'diciembre', febrero: 'febrero', dentista: 'dentista', pelicula: 'película',
    vacaciones: 'vacaciones', entrevista: 'entrevista', concierto: 'concierto' };
// Palabras que existen y se parecen a una clave: no se tocan.
const APUNTAR_NO_CORREGIR = new Set(['entrega', 'entregas', 'entrego', 'entregue', 'entregado', 'entregada', 'examenes', 'dentistas', 'peliculas', 'conciertos', 'entrevistas',
    'entrenar', 'entrena', 'entreno', 'entrene', 'entrenas', 'cumplo', 'cumpla', 'cumpli', 'cumplen', 'cumplir', 'trabaja', 'trabaje', 'trabajar', 'eventual', 'clasico', 'clasica', 'cumbre', 'reunir', 'reunio']);
const APUNTAR_MESES_CORTOS = { ene: 'enero', feb: 'febrero', mar: 'marzo', abr: 'abril', may: 'mayo', jun: 'junio', jul: 'julio', ago: 'agosto', sep: 'septiembre', sept: 'septiembre', set: 'septiembre', oct: 'octubre', nov: 'noviembre', dic: 'diciembre' };
const APUNTAR_DIAS_ABREV = { lun: 'lunes', mie: 'miércoles', mier: 'miércoles', jue: 'jueves', vie: 'viernes', sab: 'sábado', dom: 'domingo' };
function apuntarPreparar(texto) {
    let s = String(texto || '');
    // Lo escrito deprisa: «mañ», «mñn», «x la tarde», «q», «tb», «17hs», «12e».
    s = s.replace(/(?<![\p{L}\d])(?:mñn|mñna|mñana|mañna|mañ)(?![\p{L}\d])/giu, 'mañana');
    s = apuntarSustituir(s, /\bx\s+(?=la\s+(?:manana|tarde|noche)\b)/g, () => 'por ');
    s = apuntarSustituir(s, /\bxa\b/g, () => 'para');
    s = apuntarSustituir(s, /\bq\b(?=\s+[a-z])/g, () => 'que');
    s = apuntarSustituir(s, /\b(?:tb|tmb|tmbn|tambn)\b/g, () => 'también');
    s = apuntarSustituir(s, /(\d)\s*(?:hs|hrs|hr)\b/g, m => m[1] + 'h');
    s = apuntarSustituir(s, /(\d)e(?=\s|$|[,;.])/g, m => m[1] + ' €');
    // «el vie», «el próximo jue», «12 dic», «15 mayo» (sin «de»).
    s = apuntarSustituir(s, /\b(el|este|proximo|los|cada|hasta el)\s+(lun|mie|mier|jue|vie|sab|dom)\b\.?/g, m => `${m[1]} ${APUNTAR_DIAS_ABREV[m[2]]}`);
    s = apuntarSustituir(s, /\b(\d{1,2})\s*(?:de\s+)?(ene|feb|mar|abr|may|jun|jul|ago|sept|sep|set|oct|nov|dic)\b\.?(?!\d)/g, m => `${m[1]} de ${APUNTAR_MESES_CORTOS[m[2]]}`);
    s = apuntarSustituir(s, /\b(\d{1,2})\s+(?=(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\b)/g, m => `${m[1]} de `);
    // Faltas en las palabras que deciden algo: «exmen», «cumpleanos», «reunon», «setiembre».
    const claves = Object.keys(APUNTAR_CORREGIR);
    s = apuntarSustituir(s, /[a-z]+/g, (m, original) => {
        if (APUNTAR_CORREGIR[m[0]]) return original === m[0] ? APUNTAR_CORREGIR[m[0]] : original;
        if (m.index > 1 && /[A-ZÁÉÍÓÚÑ]/.test(original[0])) return original;
        const k = apuntarParecida(m[0], claves, APUNTAR_NO_CORREGIR);
        return k ? APUNTAR_CORREGIR[k] : original;
    });
    return s;
}

// La primera palabra manda (12-12): «tarea …», «evento …», «gasto …», «cumple …», «examen …», «viaje …», «serie …».
// [tipo, se quita del título, palabra con la que se repite en cada cosa de «tareas: a, b»]. Las que no se quitan
// las recoge después su propia regla («cumple de», «examen de», «clase de», «comprar»).
const APUNTAR_PALABRA_TIPO = {
    tarea: ['tarea', true], evento: ['evento', true], cita: ['evento', false], gasto: ['gasto', true], ingreso: ['gasto', true, 'ingreso'], compra: ['compra', true],
    cumple: ['cumple', false], cumpleanos: ['cumple', false], examen: ['examen', false], parcial: ['examen', false], recuperacion: ['examen', false],
    trabajo: ['trabajo', false], entrega: ['trabajo', false], entregar: ['trabajo', false], clase: ['clase', false], viaje: ['viaje', true], recurrente: ['recurrente', true],
    libro: ['libro', true], serie: ['serie', true], peli: ['peli', true], pelicula: ['peli', true], juego: ['juego', true], videojuego: ['juego', true],
};
const APUNTAR_FALTAS_TIPO = { taera: 'tarea', trea: 'tarea', tera: 'tarea', tarae: 'tarea', terea: 'tarea', gsto: 'gasto', gatso: 'gasto', viage: 'viaje', vieje: 'viaje', vaije: 'viaje',
    lirbo: 'libro', seire: 'serie', calse: 'clase', clsae: 'clase', cumpel: 'cumple', cmple: 'cumple', exam: 'examen' };
function apuntarPalabraTipo(w) {
    const t = APUNTAR_PALABRA_TIPO;
    w = APUNTAR_FALTAS_TIPO[w] || w;
    const k = t[w] ? w : t[w.slice(0, -1)] && w.endsWith('s') ? w.slice(0, -1) : t[w.slice(0, -2)] && w.endsWith('es') ? w.slice(0, -2)
        : apuntarParecida(w, Object.keys(t), APUNTAR_NO_CORREGIR);
    return k ? { clave: k, tipo: t[k][0], quita: t[k][1], ingreso: t[k][2] === 'ingreso' } : null;
}
const APUNTAR_PRIMERA_PRE = '(\\s*(?:(?:nuev[oa]s?|otr[oa]|anade|anadir|apunta|apuntar|apuntame|crea|crear|pon|poner|ponme)\\s+)?(?:(?:un|una|el|la)\\s+)?)';
const APUNTAR_PRIMERA_RE = [
    new RegExp(`^${APUNTAR_PRIMERA_PRE}()([a-z]+)(\\s*[:,.\\-]\\s*|\\s+)(?=\\S)`),
    new RegExp(`^${APUNTAR_PRIMERA_PRE}((?:hoy|pasado\\s+manana|manana|esta\\s+(?:manana|tarde|noche)|el\\s+(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo))\\s*,?\\s+)([a-z]+)(\\s*[:,.\\-]\\s*|\\s+)(?=\\S)`),
];
// Devuelve el tipo que dice la primera palabra (o la segunda, tras «mañana», «hoy», «el viernes») y el texto sin ella.
function apuntarPrimeraPalabra(resto) {
    const nn = apuntarNorm(resto);
    for (const re of APUNTAR_PRIMERA_RE) {
        const m = nn.match(re);
        if (!m) continue;
        const p = apuntarPalabraTipo(m[3]);
        if (!p) continue;
        const despues = nn.slice(m[0].length);
        if (APUNTAR_OCIO[p.tipo]) {
            // «juego al pádel», «peli con Marta el viernes»: no es Ocio. Ni con algo delante («un juego de mesa»).
            if (m[1].trim() || m[2] || /^(?:con|en|al|a|contra|hoy|manana|esta|este|por\s+la|el\s+(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo|finde)\b)\b/.test(despues)) continue;
        }
        const ini = m[1].length, palabraIni = ini + m[2].length, palabraFin = palabraIni + m[3].length;
        let texto = ' ' + resto.slice(ini, palabraIni) + (p.quita ? '' : resto.slice(palabraIni, palabraFin) + ' ') + resto.slice(m[0].length);
        if (p.tipo === 'viaje') texto = texto.replace(/^(\s*)(?:a|para|en)\s+/i, '$1');
        return { ...p, texto };
    }
    return null;
}

// Lee fecha, hora, importe y de qué se trata, y deja el resto como título.
// Entiende, entre otras: «ayer», «en 3 días», «dentro de 2 semanas», «la
// semana que viene», «el finde», «15/10/2026», «del 3 al 7 de noviembre»,
// «a las 7 de la tarde», «a la una», «19h», «7 pm», «a mediodía», «8 menos
// cuarto», «de 18 a 20», «esta tarde», «mañana por la mañana», «todos los
// lunes», «los martes y jueves», «cada 15 días», «gasté 12 en el cine»,
// «me han pagado 50», «en efectivo», «cumple de Ana», «examen de
// estadística», «entregar el trabajo de psicología», «clase de inglés»,
// «viaje a Lisboa», «se ha acabado el aceite», «recuérdame…», «nota: …».
const APUNTAR_NUMEROS = { una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, quince: 15, veinte: 20 };
const APUNTAR_MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const APUNTAR_MESES_RE = '(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)';
// El año tras una fecha: «de 2027», «/27». «el 5 de enero de 10:00 a 10:30» no es el año 10.
const APUNTAR_ANIO_RE = '(?:\\s*(?:\\/|-|de\\s+(?!\\d{1,2}(?:\\s*[:h]|[.,]\\d|\\s+(?:a|hasta)\\s)))(\\d{4}|\\d{2}))?';
const APUNTAR_CANTIDADES_RE = '(\\d{1,2}|un|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|quince)';
// Días con nombre que caen siempre en la misma fecha: [mes, día].
const APUNTAR_SENALADOS = { reyes: [0, 6], 'ano nuevo': [0, 1], 'san valentin': [1, 14], nochebuena: [11, 24], navidad: [11, 25], nochevieja: [11, 31] };
// Lo que se compra pero no va en la lista del súper: es algo que hacer.
const APUNTAR_NO_SUPER = /^\s*(?:(?:\d+|un|una|unos|unas|dos|tres|cuatro|los|las|el|la)\s+)?(?:billetes?|entradas?|vuelos?|pasajes?|abonos?)\b/;
// «leche, huevos, pan de molde y yogures» sin «comprar» delante: si todo son productos del súper, es la lista. El
// intérprete corre también en el iPhone sin js/compra.js, así que lleva los suyos.
const APUNTAR_SUPER = new RegExp('^(?:(?:\\d+|un|una|unos|unas|dos|tres|cuatro|media)\\s+)?(?:(?:kilos?|litros?|paquetes?|botes?|latas?|bolsas?|barras?|botellas?|docena)\\s+de\\s+)?(?:' + [
    'leche', 'huevos?', 'pan', 'yogur(?:es)?', 'queso', 'mantequilla', 'jamon', 'pavo', 'pollo', 'carne', 'ternera', 'cerdo', 'pescado', 'salmon', 'merluza', 'atun', 'gambas',
    'arroz', 'pasta', 'macarrones', 'espaguetis', 'lentejas', 'garbanzos', 'alubias', 'judias', 'harina', 'azucar', 'sal', 'aceite', 'vinagre', 'tomates?', 'lechuga', 'cebollas?', 'ajos?', 'patatas?',
    'zanahorias?', 'pimientos?', 'pepinos?', 'calabacin(?:es)?', 'berenjenas?', 'champinones', 'espinacas', 'brocoli', 'aguacates?', 'manzanas?', 'platanos?', 'naranjas?', 'limones', 'limon', 'peras?', 'uvas',
    'fresas', 'melon', 'sandia', 'kiwis?', 'cereales', 'galletas', 'cafe', 'te', 'cacao', 'chocolate', 'agua', 'zumo', 'refrescos?', 'cervezas?', 'vino', 'hielo', 'pizzas?', 'nata', 'mayonesa', 'ketchup',
    'papel (?:higienico|de cocina)', 'servilletas', 'detergente', 'lavavajillas', 'suavizante', 'lejia', 'champu', 'gel', 'jabon', 'pasta de dientes', 'panales', 'compresas', 'pilas', 'pienso', 'turron',
].join('|') + ')\\b(?!\\s+con\\b)');
function apuntarEsListaSuper(t) {
    const cosas = apuntarNorm(t).split(/\s*,\s*|\s+y\s+/).map(x => x.trim()).filter(Boolean);
    return cosas.length >= 2 && cosas.every(x => x.split(/\s+/).length <= 5 && APUNTAR_SUPER.test(x));
}
// Citas que son evento aunque sean mañana, y su tipo de evento.
const APUNTAR_EVENTOS = [
    [/\b(medico|medica|dentista|consulta|revision|analisis|fisio|psicologo|psicologa|vacuna|hospital|urgencias|oculista|ginecolog)/, 'salud'],
    [/\b(cine|pelicula)\b/, 'cine'], [/\bteatro\b/, 'teatro'], [/\b(concierto|festival)\b/, 'concierto'],
    [/\b(partido|carrera|maraton|torneo)\b/, 'deportes'],
    [/\b(reunion|entrevista|presentacion|congreso|formacion|curso)\b/, 'trabajo'],
    [/\b(cena|comida con|almuerzo|desayuno con|quedada|quedar con|quedo con|boda|bautizo|comunion|fiesta|cumple(?:anos)? de .+ y)\b/, 'social'],
    [/\b(vuelo|tren|autobus a|ave a)\b/, 'viajes'],
];
// Categoría de un gasto por lo que dice el concepto (se busca entre las
// categorías del usuario por su nombre).
const APUNTAR_CATEGORIAS = [
    [/\b(super|supermercado|mercadona|lidl|carrefour|dia\b|aldi|alcampo|eroski|consum|hipercor|compra\b|fruteria|carniceria|panaderia)/, /comida|alimenta|super|compra/],
    [/\b(restaurante|cena|comida|almuerzo|desayuno|bar\b|cafe|cana|canas|copas?|menu|pizza|burger|kebab|sushi|tapas|vermut|glovo|uber eats|just eat)/, /restaur|comer fuera|bares|ocio|comida/],
    [/\b(gasolina|gasoil|diesel|taxi|cabify|uber|bus|autobus|metro|tren|renfe|parking|aparcamiento|peaje|bici|patinete|billete)/, /transport|coche|movil|gasolina/],
    [/\b(farmacia|medico|dentista|fisio|gimnasio|gym|psicolog|optica|seguro medico)/, /salud|deporte|cuidado/],
    [/\b(cine|concierto|entradas?|teatro|museo|libro|videojuego|netflix|spotify|hbo|disney|steam|playstation)/, /ocio|cultura|suscrip|entreten/],
    [/\b(ropa|zapatillas|zara|primark|camiseta|pantalon|abrigo|zapatos)/, /ropa|compras|moda/],
    [/\b(luz|agua|gas\b|internet|fibra|movil|telefono|alquiler|comunidad|hipoteca)/, /casa|hogar|vivienda|factura|suministro/],
    [/\b(regalo|regalos)\b/, /regalo/],
];

function apuntarFechaDe(base, k) { const d = new Date(base); d.setDate(d.getDate() + k); return isoLocal(d); }

// Importes dichos con palabras («veinticinco euros», «ciento veinte euros»):
// se pasan a cifras antes de leer el importe, igual que si se hubieran
// escrito con números. Solo delante de euros, € o pavos, para no tocar
// «tres cosas» ni títulos con números.
const APUNTAR_CIFRAS = {
    cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9,
    diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19,
    veinte: 20, veintiun: 21, veintiuno: 21, veintiuna: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25,
    veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60,
    setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100, doscientos: 200, doscientas: 200, trescientos: 300,
    trescientas: 300, cuatrocientos: 400, cuatrocientas: 400, quinientos: 500, quinientas: 500, seiscientos: 600,
    seiscientas: 600, setecientos: 700, setecientas: 700, ochocientos: 800, ochocientas: 800, novecientos: 900, novecientas: 900, mil: 1000,
};
const APUNTAR_CIFRAS_RE = new RegExp(`\\b((?:(?:${Object.keys(APUNTAR_CIFRAS).sort((a, b) => b.length - a.length).join('|')})(?:\\s+y\\s+|\\s+))+)(?=(?:euros?|€|eur|pavos)\\b|€)`, 'g');

function apuntarCifraDe(palabras) {
    let total = 0, actual = 0;
    palabras.split(/\s+/).filter(p => p && p !== 'y').forEach(p => {
        const v = APUNTAR_CIFRAS[p];
        if (v === 1000) { total += (actual || 1) * 1000; actual = 0; }
        else actual += v;
    });
    return total + actual;
}

function apuntarCifrasEscritas(texto) {
    const norm = apuntarNorm(texto);
    if (norm.length !== texto.length) return texto;
    let salida = texto, desfase = 0;
    for (const m of norm.matchAll(APUNTAR_CIFRAS_RE)) {
        const cifra = String(apuntarCifraDe(m[1].trim())) + ' ';
        const ini = m.index + desfase;
        salida = salida.slice(0, ini) + cifra + salida.slice(ini + m[1].length);
        desfase += cifra.length - m[1].length;
    }
    return salida;
}

// «nota PE 3: revisar rúbrica» es una nota aunque no lleve los dos puntos detrás de «nota» («nota media» no).
const APUNTAR_NOTA_SIN_PUNTOS = /^\s*nota\s+(?!(?:de|del|media|final|minima|maxima)\b)(?=\S)/;
// «1.500,50 €» se leía como 500,50: los miles se quitan antes de interpretar.
function apuntarSinMiles(t) { return t.replace(/(?<![\d.,])(\d{1,3}(?:\.\d{3})+)(?=(?:,\d{1,2})?(?![\d.]))/g, m => m.replace(/\./g, '')); }

// Lo dictado escribe los días con letras: «el día veinte» pasa a «el día 20» (las horas ya las entiende el motor).
const APUNTAR_DICTADO = ['uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince',
    'dieciseis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidos', 'veintitres', 'veinticuatro', 'veinticinco',
    'veintiseis', 'veintisiete', 'veintiocho', 'veintinueve', 'treinta', 'treinta y uno'];
function apuntarDictado(t) {
    return t.replace(/\b(el\s+(?:d[ií]a\s+)?|d[ií]a\s+)(treinta y uno|[a-záéíóúñ]+)(?=\b)/gi, (m, pre, num) => {
        const i = APUNTAR_DICTADO.indexOf(stripAccents(num.toLowerCase()).replace('veintiun', 'veintiuno').replace(/^un$/, 'uno').replace(/^primero$/, 'uno'));
        return i >= 0 ? pre + (i + 1) : m;
    });
}
// «gasté 12 en gasolina y 30 en comida»: dos gastos, no uno de 12 con «y 30 en comida» en el concepto.
function apuntarVariosImportes(texto) {
    const imp = '\\d+(?:[.,]\\d{1,2})?\\s*(?:€|eur(?:os)?|pavos)?';
    const re = new RegExp(`(${imp}\\s+(?:en|de)\\s+[^;\\n]+?)\\s+y\\s+(?=${imp}\\s+(?:en|de)\\s)`, 'gi');
    const verbo = (texto.match(/^\s*((?:me\s+)?(?:gast[eé]|pagu[eé]|he\s+gastado|he\s+pagado|gasto|pago))/i) || [])[1] || 'gasto';
    return texto.replace(re, `$1; ${verbo} `);
}

// Validadores (P0 de la 0.17 y P1 de la 0.19, antes solo en la app nativa): lo que no se debe guardar nunca. El motor
// corre lo que no existe («31 de febrero» daba el 3 de marzo) y crearía algo con «cancela la cita». Devuelve el motivo,
// o '' si se puede apuntar.
function apuntarExiste(d, m, y) { const f = new Date(y, m, d, 12); return m >= 0 && m <= 11 && f.getMonth() === m && f.getDate() === d; }
function apuntarValidar(t, r) {
    t = apuntarPreparar(t);
    const n = apuntarNorm(t).trim();
    const diaDe = iso => Number(String(iso || '').slice(8, 10));
    if (/^(?:cancela|anula|borra|elimina|mueve|pospon|aplaza|retrasa|adelanta)\b/.test(n)
        || /^(?:cambia|quita)\s+(?:la|el|lo|mi|las|los)\s+(?:cita|evento|tarea|reunion|cena|comida|quedada|de)\b/.test(n)) return 'apuntar solo crea cosas: para cambiar o borrar algo, búscalo y ábrelo';
    if (/\?\s*$/.test(n) || /^¿/.test(n)) return 'eso es una pregunta: búscala en la barra';
    const rc = r.recurrencia;
    if (rc && rc.frecuencia === 'intervalo' && !(rc.cada >= 1)) return 'cada cuántos días: tiene que ser 1 o más';
    if (rc && rc.frecuencia === 'mensual' && !(rc.diaMes >= 1 && rc.diaMes <= 31)) return `el día ${rc.diaMes} no existe en ningún mes`;
    if (r.fechaDicha && !rc) {
        const meses = APUNTAR_MESES.join('|');
        const mesDe = x => /^\d+$/.test(x) ? Number(x) - 1 : APUNTAR_MESES.indexOf(x);
        if (r.fechaFin) {
            const g = n.match(/\bdel?\s+(\d{1,2})\b[\s\S]*?\b(?:al|hasta el)\s+(\d{1,2})\b/);
            if (g && (diaDe(r.fecha) !== Number(g[1]) || diaDe(r.fechaFin) !== Number(g[2]))) return 'esa fecha no existe';
            const dias = (new Date(r.fechaFin + 'T12:00:00') - new Date(r.fecha + 'T12:00:00')) / 864e5;
            if (dias < 0 || dias > 120) return 'la fecha de fin va antes que la de inicio';
        } else {
            // «tema 3 de 17 a 19» no es una fecha: con «de», el mes va con letras.
            const f = n.match(new RegExp(`\\b(\\d{1,2})\\s*(?:\\/|-(?=\\s*\\d{1,2}\\s*-\\s*\\d{2})|de\\s+(?=(?:${meses})\\b))(\\d{1,2}|${meses})${APUNTAR_ANIO_RE}\\b`));
            if (f) {
                const d = Number(f[1]), m = mesDe(f[2]), y = f[3] ? Number(f[3].length === 2 ? '20' + f[3] : f[3]) : null;
                if (!apuntarExiste(d, m, y != null ? y : 2024)) return m >= 0 && m <= 11 && d >= 1 ? `el ${d} de ${APUNTAR_MESES[m]} no existe` : 'esa fecha no existe';
                if (y == null && d === 29 && m === 1 && !String(r.fecha).endsWith('-02-29')) return `el 29 de febrero no existe en ${String(r.fecha).slice(0, 4)}`;
            } else {
                const e = n.match(/\bel\s+(?:dia\s+)?(\d{1,2})\b/) || n.match(/\b(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo)\s+(?:dia\s+)?(\d{1,2})\b(?!\s*(?:[:.,]\d|h\b))/);
                if (e && diaDe(r.fecha) !== Number(e[1])) return Number(e[1]) >= 1 && Number(e[1]) <= 31 ? `ese mes no tiene día ${Number(e[1])}` : `el día ${Number(e[1])} no existe`;
            }
        }
    }
    // Solo una fecha, una hora o un importe no es nada que apuntar.
    if (!r.titulo && (r.importe == null || /^[\s\d.,€+]*(?:eur(?:os)?|pavos)?\s*$/.test(n))) return r.importe != null ? 'falta en qué' : 'falta qué es';
    // Lo que no apunta nada: dice lo que ya no hay que hacer. «no olvidar…» sí se apunta.
    if (!/^no\s+(?:te\s+)?olvid/.test(n) && /^(?:ya\s+no|no\s+(?:hay|tengo|tenemos|voy|vamos|quedamos|hace\s+falta|necesito|compres|comprar|hagas|vayas|tienes|habra))\b/.test(n))
        return 'eso dice lo que no hay que hacer: apunta lo que sí, o búscalo para borrarlo';
    // «examen de química» sin esa asignatura: avisa en vez de crear un evento con ese nombre.
    if (!r.asignatura && typeof studies !== 'undefined' && (studies?.subjects || []).length) {
        const m = n.match(/^(?:examen|parcial|final|recuperacion|entrega(?:r)?\s+(?:el\s+|la\s+)?(?:trabajo|practica))\s+(?:de\s+|del\s+)?([a-z0-9ñ][a-z0-9ñ ]*?)(?=\s+(?:el|la|para|a|en|mañana|pasado|hoy|este|esta|proximo|que)\b|$)/);
        // apuntarNorm conserva la longitud: el nombre se recorta del texto original, con sus tildes.
        if (m) return `no tienes ninguna asignatura «${t.trim().substr(n.indexOf(m[1]), m[1].trim().length)}»: créala en estudios o escríbelo sin «${n.split(' ')[0]}»`;
    }
    return '';
}

function interpretarApunte(texto) {
    let resto = apuntarCifrasEscritas(' ' + apuntarSinMiles(String(texto || '').trim()) + ' ');
    const r = { fecha: apuntarFechaBase || todayISO(), fechaDicha: false, fechaFin: '', anioDicho: false, hora: '', horaFin: '', importe: null, ingreso: false, comprar: false, nota: false, titulo: '', recurrencia: null, cumple: false, estudio: null, clase: false, viaje: false, eventoTipo: '', lugar: '', cuenta: '', categoria: '', forzado: '', conGente: false };
    const quitar = (re) => { const m = apuntarNorm(resto).match(re); if (!m) return null; resto = resto.slice(0, m.index) + ' ' + resto.slice(m.index + m[0].length); return m; };

    quitar(/^\s*(?:y\s+)?(?:ademas|tambien|luego|despues|y|e)\s*,?\s+/);
    // La primera palabra dice qué es: «evento hoy comida con Lali a las 13:30», «serie Los hombres de Paco»,
    // «cumple Marta 15 de mayo». También «leer el libro …», «viendo serie …».
    const OCIO_PALABRA = { serie: 'serie', peli: 'peli', pelicula: 'peli', libro: 'libro', videojuego: 'juego', juego: 'juego' };
    const primera = apuntarPrimeraPalabra(resto);
    let dineroDicho = false;
    if (primera) {
        resto = primera.texto;
        r.forzado = primera.tipo;
        if (primera.tipo === 'gasto') { dineroDicho = true; r.ingreso = primera.ingreso; }
        if (primera.tipo === 'compra') r.comprar = true;
        if (primera.tipo === 'viaje') r.viaje = true;
    }
    const dicho = !primera && (quitar(/^\s*(?:ver|empezar|acabar|terminar)\s+(?:la\s+)?(serie|peli|pelicula)\s+(?=\S)/) || quitar(/^\s*leer\s+(?:el\s+)?(libro)\s+(?=\S)/) || quitar(/^\s*jugar\s+(?:al?\s+)?(videojuego|juego)\s+(?=\S)/)
        // 3.4: «viendo serie Pluribus», «estoy leyendo el libro …», «jugando al juego …».
        || quitar(/^\s*(?:estoy\s+)?viendo\s+(?:la\s+)?(serie|peli|pelicula)\s+(?=\S)/) || quitar(/^\s*(?:estoy\s+)?leyendo\s+(?:el\s+)?(libro)\s+(?=\S)/) || quitar(/^\s*(?:estoy\s+)?jugando\s+(?:al?\s+)?(videojuego|juego)\s+(?=\S)/));
    if (dicho) r.forzado = OCIO_PALABRA[dicho[1]];
    // De Ocio solo interesa el título, tal cual (en «El día de mañana» no hay fecha).
    if (APUNTAR_OCIO[r.forzado]) {
        const ti = resto.replace(/\s+/g, ' ').trim();
        r.titulo = ti.charAt(0).toUpperCase() + ti.slice(1);
        return apuntarConTexto(r, texto);
    }
    resto = apuntarPreparar(resto);
    const n = apuntarNorm(resto);
    // Qué es: prefijos que no forman parte del título.
    if (quitar(/^\s*(?:nota|idea|apunte|apuntar que)\s*:\s*/) || quitar(APUNTAR_NOTA_SIN_PUNTOS)) r.nota = true;
    quitar(/^\s*(?:recuerdame|recordarme|recordar|acuerdate de|no olvidar|no olvides|no te olvides de|tengo que|hay que|debo|apunta|apuntar|anota)\s+(?:que\s+)?/);
    if (quitar(/^\s*(?:anade|anadir|pon|apunta)?\s*(?:a|en)\s+la\s+(?:lista\s+de\s+la\s+)?compra\s*:?\s*/) || quitar(/\s+(?:a|en)\s+la\s+(?:lista\s+de\s+la\s+)?compra\s*$/)) r.comprar = true;
    // Lo que falta en casa va a la compra.
    if (quitar(/^\s*(?:falta|faltan|se (?:ha|han) acabado|se acabo|se acabaron|no (?:queda|quedan|hay)|queda poco|quedan pocos|quedan pocas|necesito|necesitamos)\s+(?:de\s+)?/)) r.comprar = true;

    // «Laura me ha hecho un bizum de 15»: entra dinero, y es de Laura.
    if (/\d/.test(n) && quitar(/\bme\s+(?:(?:ha|han)\s+(?:hecho|mandado|enviado|pasado)|hizo|hicieron|mando|mandaron|envio|enviaron|paso|pasaron)\s+(?:(?=ayer\b|hoy\b)\S+\s+)?un\s+bizum\b(?:\s+de\s+(?=\d))?/)) {
        const cuandoFue = (n.match(/\bbizum\b/) && n.match(/\b(?:hizo|hicieron|mando|mandaron|envio|enviaron|paso|pasaron)\s+(ayer|hoy)\s+un\b/) || [])[1];
        if (cuandoFue) resto = resto.trimEnd() + ' ' + cuandoFue + ' ';
        dineroDicho = true; r.ingreso = true;
        resto = /^\s*(?:por\s|de\s|el\s|ayer\b|hoy\b|[\d,.;]|$)/.test(apuntarNorm(resto)) ? ' Bizum ' + resto.trim() + ' ' : ' Bizum de ' + resto.trim() + ' ';
    }
    let m = quitar(/[+]?\s*(\d+(?:[.,]\d{1,2})?)\s*(?:€|eur(?:os)?\b|pavos\b)/) || quitar(/€\s*(\d+(?:[.,]\d{1,2})?)/);
    if (!m && (m = quitar(/\b(?:gaste|he gastado|pague|he pagado|me ha costado|me costo|cuesta|costo|cobre|he cobrado|me han pagado|me pagan|me ingresan|me han ingresado|me han cobrado|me cobraron|me han devuelto|me devolvieron|ingrese|ingreso de|bizum de)\s+(\d+(?:[.,]\d{1,2})?)\b/))) {
        resto = ' ' + m[0].replace(/\s*\d+(?:[.,]\d{1,2})?\s*$/, '') + ' ' + resto;
    }
    // «gasto 30 gasolina», «ingreso nómina 1500», «pagar alquiler 800 el 1»: la palabra de delante ya dice que
    // el número es dinero, aunque no lleve €. Se salta el que va tras «el», «día» o «a las» (es fecha u hora).
    if (!m && (dineroDicho || /^\s*(?:gasto|ingreso|pagar|cobrar|nomina)\b/.test(apuntarNorm(resto)))) {
        m = quitar(/(?<!\b(?:el|dias?|las|del|al|y)\s)\b(\d+(?:[.,]\d{1,2})?)\b(?!\s*(?::|h\b|de\s+[a-z]+\b(?<=enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)))/);
        if (m) quitar(/^\s*(?:gasto|ingreso)\b\s*(?:de\s+)?/);
    }
    // «café 1,80», «Netflix 13,99 cada mes»: con coma y dos decimales es dinero, salvo una medida, una nota o una hora.
    if (!m && !r.nota && !/\b(?:examen|parcial|nota|media)\b/.test(n)) {
        const dec = apuntarNorm(resto).match(/(?<![\d.,:/])(?<!\b(?:las?|sobre|hacia|desde)\s)(\d+),(\d{2})(?![\d.,:/]|\s*(?:kg|kilos?|gr?|gramos|l|litros?|ml|cl|km|kilometros|m|metros?|cm|mm|h|horas?|min|minutos|%|grados|puntos)(?![a-z]))/);
        const comoHora = dec && Number(dec[1]) < 24 && Number(dec[2]) < 60 && /\b(?:reunion|entrevista|clase|cita|partido|vuelo|tren|medico|dentista)\b/.test(n);
        if (dec && !comoHora) m = quitar(/(?<![\d.,:/])(?<!\b(?:las?|sobre|hacia|desde)\s)(\d+,\d{2})(?![\d.,:/]|\s*(?:kg|kilos?|gr?|gramos|l|litros?|ml|cl|km|kilometros|m|metros?|cm|mm|h|horas?|min|minutos|%|grados|puntos)(?![a-z]))/);
    }
    if (m) { r.importe = Number(m[1].replace(',', '.')); r.ingreso = r.ingreso || /^\s*\+/.test(m[0]) || /\b(cobre|he cobrado|cobro|cobrar|ingres|nomina|me pagan|me han pagado|me ingresan|me devolvi|me han devuelto|devolucion)/.test(n); }
    if (r.importe != null) {
        quitar(/^\s*(?:gaste|he gastado|pague|he pagado|me ha costado|me costo|cobre|he cobrado|me han pagado|me pagan|me ingresan|me han ingresado|me han cobrado|me cobraron|me han devuelto|me devolvieron|ingrese)\b/);
        if (quitar(/\b(?:en|con|pagado en|pague en)\s+(?:efectivo|metalico|cash|billetes)\b/)) r.cuenta = 'efectivo';
        else if (quitar(/\b(?:con|en)\s+(?:la\s+)?(?:tarjeta|visa|bizum)\b/)) r.cuenta = 'tarjeta';
    }

    // Lo que se repite: «todos los días», «todos los lunes», «los martes y
    // jueves», «cada 15 días», «el día 5 de cada mes». Va antes que las
    // fechas, que si no se quedarían con el «lunes».
    const dias = '(?:domingos?|lunes|martes|miercoles|jueves|viernes|sabados?)';
    const sueltaDia = x => APUNTAR_DIAS.find(d => d === x || d + 's' === x) || '';
    let momento = '', diaIntervalo = '', ordinal = null;
    // El modelo solo repite a diario, por días de la semana, cada tantos días o un día del mes. Lo demás («el primer lunes
    // de cada mes», «cada dos meses», «cada año») se apunta una vez, se dice en la vista previa y queda en sus notas.
    if ((m = quitar(new RegExp(`\\b(?:el\\s+)?(primer|segundo|tercer|cuarto|ultimo)\\s+(${dias})\\s+(de\\s+cada\\s+mes|de\\s+mes|del\\s+mes)\\b`)))) {
        ordinal = { cual: m[1], dia: APUNTAR_DIAS.indexOf(sueltaDia(m[2])) };
        if (m[3] !== 'del mes') r.sinRepetir = `el ${m[1].replace('ultimo', 'último')} ${m[2].replace('miercoles', 'miércoles').replace('sabado', 'sábado')} de cada mes`;
    }
    else if (quitar(/\b(?:el\s+)?ultimo\s+dia\s+de(?:\s+cada)?\s+mes\b/)) r.recurrencia = { frecuencia: 'mensual', diaMes: 31 };
    else if ((m = quitar(/\b(?:los\s+)?(?:dias?\s+)?(\d{1,2}(?:\s*,\s*\d{1,2})*\s+y\s+\d{1,2})\s+de\s+cada\s+mes\b/))) r.sinRepetir = `los días ${m[1]} de cada mes`;
    else if ((m = quitar(new RegExp(`\\bcada\\s+(?:${APUNTAR_CANTIDADES_RE}\\s+(?:meses|anos)|ano|trimestre|semestre)\\b|\\b(?:todos los anos|anualmente)\\b`)))) r.sinRepetir = m[0].trim().replace(/\bano(s?)\b/, 'año$1');
    else if (r.importe == null && (m = quitar(new RegExp(`\\b(?:cada\\s+(?:${APUNTAR_CANTIDADES_RE}\\s+)?semanas?|todas\\s+las\\s+semanas|semanalmente)\\b`)))) {
        const cada = !m[1] ? 1 : /^\d+$/.test(m[1]) ? Number(m[1]) : APUNTAR_NUMEROS[m[1]] || 1;
        r.recurrencia = { frecuencia: 'intervalo', cada: cada * 7 };
        const md = quitar(new RegExp(`\\b(?:el|los|cada|todos los)\\s+(${dias})\\b`));
        if (md) diaIntervalo = sueltaDia(md[1]);
    }
    else if ((m = quitar(/\b(?:todas\s+las\s+(mananas|tardes|noches)|cada\s+(manana|tarde|noche))\b/))) { r.recurrencia = { frecuencia: 'diaria' }; momento = (m[1] || m[2]).replace(/s$/, ''); }
    else if (r.importe == null && !/\b(?:viaje|vacaciones|escapada)\b/.test(n) && (m = quitar(new RegExp(`(?<!\\bel\\s)\\b(?:(?:de|los)\\s+)?(${dias})\\s+a\\s+(${dias})\\b`)))) {
        const a = APUNTAR_DIAS.indexOf(sueltaDia(m[1])), b = APUNTAR_DIAS.indexOf(sueltaDia(m[2]));
        r.recurrencia = { frecuencia: 'semanal', dias: Array.from({ length: (b - a + 7) % 7 + 1 }, (_, k) => APUNTAR_DIAS[(a + k) % 7]) };
    }
    else if (quitar(/\b(?:todos los dias|cada dia|a diario|diariamente)\b/)) r.recurrencia = { frecuencia: 'diaria' };
    else if ((m = quitar(new RegExp(`\\b(?:todos los|cada|los)\\s+(${dias}(?:\\s*(?:,|y)\\s*(?:los\\s+)?${dias})*)\\b`)))
        // «clase de inglés martes y jueves a las 18»: en una clase, los días sin «el» delante ya son su horario.
        || (/\bclases?\b/.test(n) && (m = quitar(new RegExp(`(?<!\\bel\\s)\\b(${dias}(?:\\s*(?:,|y)\\s*${dias})*)\\b`))))
        // «gimnasio lunes, miércoles y viernes a las 7»: varios días seguidos sin «el» también se repiten.
        || (r.importe == null && (m = quitar(new RegExp(`(?<!\\b(?:el|este|proximo|pasado|del|al)\\s)\\b(${dias}(?:\\s*(?:,|y)\\s*${dias})+)\\b(?!\\s+(?:que\\s+viene|pasado|proximo|\\d{1,2}\\b(?!\\s*[:.h])))`))))) {
        const lista = m[1].split(/\s*(?:,|y)\s*(?:los\s+)?/).map(x => x.replace(/s$/, '')).map(x => x === 'lune' ? 'lunes' : x === 'marte' ? 'martes' : x === 'miercole' ? 'miercoles' : x === 'jueve' ? 'jueves' : x === 'vierne' ? 'viernes' : x);
        r.recurrencia = { frecuencia: 'semanal', dias: [...new Set(lista.filter(x => APUNTAR_DIAS.includes(x)))] };
    } else if ((m = quitar(/\bcada\s+(\d{1,2}|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|quince|veinte)\s+dias\b/))) r.recurrencia = { frecuencia: 'intervalo', cada: /^\d+$/.test(m[1]) ? Number(m[1]) : APUNTAR_NUMEROS[m[1]] };
    else if ((m = quitar(/\b(?:el\s+)?(?:dia\s+)?(\d{1,2})\s+de\s+cada\s+mes\b/))) r.recurrencia = { frecuencia: 'mensual', diaMes: Number(m[1]) };
    else if (quitar(/\b(?:cada mes|todos los meses|mensualmente)\b/)) r.recurrencia = { frecuencia: 'mensual', diaMes: new Date().getDate() };

    // De qué se trata (se quita del texto lo que solo dice el tipo).
    // Cumpleaños: «cumple de Marta el 15», «Marta cumple el 3», «el 8 cumple mi madre», «Marta cumple 30 años el 15
    // de mayo» (de ahí sale el año en que nació), «Lucía nació el 14 de marzo de 1995». No lo es «felicitar a Marta
    // por su cumple» (tarea) ni «fiesta de cumple de Ana» (evento), salvo que empiece por «cumple».
    const nc = apuntarNorm(resto);
    const cumpleOtra = r.forzado !== 'cumple' && (/^\s*(?:felicitar|regalar|comprar|llamar|preparar|organizar|buscar|pedir|reservar|mandar|enviar|escribir|hacer|mirar|pensar|celebrar|ir)\b/.test(nc)
        || /\b(?:fiesta|celebracion|cena|comida|merienda|regalo|tarta|tarjeta|sorpresa|quedada)\s+(?:(?:de|del|por|para)\s+)?(?:(?:el|su|mi|tu)\s+)?(?:cumple|cumpleanos)\b/.test(nc));
    let edad = 0;
    if (!cumpleOtra) {
        if ((m = quitar(/\bcumple\s+(?:(\d{1,3})\s+)?anos\b/) || quitar(/\bcumple\s+(3[2-9]|[4-9]\d|1[01]\d)(?=\s+(?:el|hoy|manana|pasado)\b)/))) { r.cumple = true; edad = Number(m[1] || 0); }
        if (quitar(/\b(?:es\s+)?(?:el\s+)?(?:cumple|cumpleanos)\b\s*(?:(?:de|del)\s+)?/)) r.cumple = true;
        else if (quitar(/\b(?:naci[oa]|nacido|nacida|fecha\s+de\s+nacimiento(?:\s+de)?|nacimiento\s+de)\b/)) r.cumple = true;
        if (r.cumple && !edad && (m = quitar(/\b(?:que\s+)?(?:cumple\s+)?(\d{1,3})\s+anos\b/))) edad = Number(m[1]);
    }
    // Lo que dice que es un examen, una entrega o una clase se marca en vez de quitarse: si al final no lo es
    // («tarea Entregar TFG v2», «Preparar clase 2ºB»), se queda en el título tal cual.
    const marcar = (re) => { const mm = apuntarNorm(resto).match(re); if (!mm) return null; resto = resto.slice(0, mm.index) + '\u0001' + resto.slice(mm.index, mm.index + mm[0].length) + '\u0002' + resto.slice(mm.index + mm[0].length); return mm; };
    if ((m = marcar(/\b(examen|parcial|final|recuperacion|global|oral)\s+(?:de\s+|del\s+)?/))) r.estudio = { lista: 'exams', clase: m[1] };
    else if ((m = marcar(/\b(?:entregar|entrega(?:\s+de)?)\s+(?:el\s+|la\s+)?/))) r.estudio = { lista: 'assignments', clase: 'trabajo' };
    else if (/\b(trabajo|practica|ensayo|proyecto|memoria|informe)\s+de\s+/.test(apuntarNorm(resto)) && /\b(entreg|para el|hasta el)\b/.test(n)) r.estudio = { lista: 'assignments', clase: 'trabajo' };
    else if (r.forzado === 'trabajo' && marcar(/\b(?:trabajos?|practicas?)\s+(?:de\s+(?!\d)|del\s+)?/)) r.estudio = { lista: 'assignments', clase: 'trabajo' };
    if (r.importe == null && marcar(/\bclases?\s+(?:de\s+)?(?=\S)/)) r.clase = true;
    if (quitar(/\b(?:viaje|viajo|me voy de viaje|me voy|escapada|vacaciones)\s+(?:a|para|en)\s+/)) r.viaje = true;
    const nn = apuntarNorm(resto);
    for (const [re, tipo] of APUNTAR_EVENTOS) if (re.test(nn)) { r.eventoTipo = tipo; break; }
    const accion = /^\s*(?:pedir|llamar|reservar|mandar|enviar|escribir|pagar|preparar|revisar|mirar|buscar|cancelar|confirmar|comprar|cambiar|anular)\b/.test(nn);
    if (accion) r.eventoTipo = '';
    // Quedar con alguien («café con Marta», «con mis padres») también es una cita.
    r.conGente = !accion && (/\bcon\s+[A-ZÁÉÍÓÚÑ]/.test(String(texto || '')) || /\bcon\s+(?:mi|mis|el|la|los|las)\s+(?:amig|famil|padres|madre|padre|novi|pareja|prim|compa|abuel|herman|tio|tia|jefe|equipo)/.test(nn));

    const base = new Date(todayISO() + 'T12:00:00');
    const dia = k => { r.fecha = apuntarFechaDe(base, k); r.fechaDicha = true; };
    const fechaDe = (d, mes, anio) => {
        const f = new Date(anio != null ? anio : base.getFullYear(), mes, d, 12);
        if (anio == null && isoLocal(f) < todayISO()) f.setFullYear(f.getFullYear() + 1);
        return f;
    };
    // Momento del día (se usa como hora si no se dice otra).
    if ((m = quitar(/\b(?:por|de)\s+la\s+(manana|tarde|noche)\b/))) momento = m[1];
    else if ((m = quitar(/\besta\s+(manana|tarde|noche)\b/))) { momento = m[1]; dia(0); }
    else if (quitar(/\b(?:a|al)\s+medio\s?dia\b/)) momento = 'mediodia';

    // «antes del viernes», «antes del 15»: ese día. Desde la 3.5 es la fecha límite de una tarea sin día (r.limite).
    const antesDe = /\bantes\s+del?\s+(?=(?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)\b)|\bantes\s+del\s+(?=\d)/i;
    if (antesDe.test(resto)) { r.limite = true; resto = resto.replace(antesDe, ' el '); }
    // Del 3 al 7 de noviembre / del 3/11 al 7/11: fecha y fecha de fin. Sin mes, «temas del 3 al 5» no son días.
    const rangoSinFechas = /\b(?:temas?|capitulos?|paginas?|pags?|ejercicios?|lecciones?|unidades?|preguntas?)\s+del?\s+\d{1,2}\s+(?:al|hasta el)\s+\d{1,2}\b(?!\s*(?:\/|de\s))/.test(n);
    if (!rangoSinFechas && (m = quitar(new RegExp(`\\bdel?\\s+(\\d{1,2})(?:\\s*(?:\\/|de\\s+)(\\d{1,2}|${APUNTAR_MESES_RE.slice(1, -1)}))?\\s+(?:al|hasta el)\\s+(\\d{1,2})(?:\\s*(?:\\/|de\\s+)(\\d{1,2}|${APUNTAR_MESES_RE.slice(1, -1)}))?\\b`)))) {
        const mesDe = x => /^\d+$/.test(x) ? Number(x) - 1 : APUNTAR_MESES.indexOf(x);
        const d1 = Number(m[1]), d2 = Number(m[3]), cruza = d2 < d1;
        let ini, fin;
        if (m[4]) {
            const mesFin = mesDe(m[4]);
            ini = fechaDe(d1, m[2] ? mesDe(m[2]) : mesFin - (cruza && !m[2] ? 1 : 0));
            fin = new Date(ini.getFullYear() + (mesFin < ini.getMonth() ? 1 : 0), mesFin, d2, 12);
        } else {
            // Sin mes («del 3 al 7», «del 28 al 2»): el próximo día de inicio, este mes o el siguiente.
            const hoyD = new Date(todayISO() + 'T12:00:00');
            ini = new Date(hoyD.getFullYear(), hoyD.getMonth() + (d1 < hoyD.getDate() ? 1 : 0), d1, 12);
            fin = new Date(ini.getFullYear(), ini.getMonth() + (cruza ? 1 : 0), d2, 12);
        }
        r.fecha = isoLocal(ini); r.fechaFin = isoLocal(fin); r.fechaDicha = true;
    }
    else if (ordinal) {
        const delMes = k => {
            const p = new Date(base.getFullYear(), base.getMonth() + k, 1, 12), u = new Date(base.getFullYear(), base.getMonth() + k + 1, 0, 12);
            if (ordinal.cual === 'ultimo') u.setDate(u.getDate() - (u.getDay() - ordinal.dia + 7) % 7);
            else p.setDate(1 + (ordinal.dia - p.getDay() + 7) % 7 + 7 * ['primer', 'segundo', 'tercer', 'cuarto'].indexOf(ordinal.cual));
            return isoLocal(ordinal.cual === 'ultimo' ? u : p);
        };
        r.fecha = delMes(0) >= todayISO() ? delMes(0) : delMes(1); r.fechaDicha = true;
    }
    else if (/^los días/.test(r.sinRepetir || '')) {
        const cuales = r.sinRepetir.match(/\d+/g).map(Number).filter(d => d >= 1 && d <= 28).sort((a, b) => a - b);
        const sig = cuales.find(d => d >= base.getDate());
        if (cuales.length) { r.fecha = isoLocal(new Date(base.getFullYear(), base.getMonth() + (sig ? 0 : 1), sig || cuales[0], 12)); r.fechaDicha = true; }
    }
    else if (diaIntervalo) dia((APUNTAR_DIAS.indexOf(diaIntervalo) - base.getDay() + 7) % 7);
    else if (quitar(/\banteayer\b/)) dia(-2);
    else if (quitar(/\bayer\b/)) dia(-1);
    // «el viernes pasado», «hace tres días»: ya fue.
    else if ((m = quitar(/\b(?:el\s+)?(?:pasado\s+(domingo|lunes|martes|miercoles|jueves|viernes|sabado)|(domingo|lunes|martes|miercoles|jueves|viernes|sabado)\s+pasado(?!\s+manana))\b/))) dia(-((base.getDay() - APUNTAR_DIAS.indexOf(m[1] || m[2]) + 7) % 7 || 7));
    else if ((m = quitar(new RegExp(`\\bhace\\s+${APUNTAR_CANTIDADES_RE}\\s+(dias?|semanas?)\\b`)))) dia(-(/^\d+$/.test(m[1]) ? Number(m[1]) : APUNTAR_NUMEROS[m[1]] || 1) * (m[2].startsWith('semana') ? 7 : 1));
    else if (quitar(/\bpasado\s+manana\b/)) dia(2);
    else if (quitar(/\bmanana\b/)) dia(1);
    else if (quitar(/\bhoy\b/)) dia(0);
    else if ((m = quitar(/\b(?:en|dentro\s+de)\s+(\d{1,2}|un|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|quince)\s+(dias?|semanas?|mes(?:es)?)\b/))) {
        const cant = /^\d+$/.test(m[1]) ? Number(m[1]) : (APUNTAR_NUMEROS[m[1]] || 1);
        if (m[2].startsWith('mes')) { const d = new Date(base); d.setMonth(d.getMonth() + cant); r.fecha = isoLocal(d); r.fechaDicha = true; }
        else dia(cant * (m[2].startsWith('semana') ? 7 : 1));
    }
    else if (quitar(/\b(?:la\s+)?(?:semana\s+que\s+viene|proxima\s+semana|siguiente\s+semana)\b/)) dia(((1 - base.getDay() + 7) % 7) || 7);
    else if (quitar(/\b(?:este|el)\s+(?:finde|fin\s+de\s+semana)\b/)) dia((6 - base.getDay() + 7) % 7);
    else if (quitar(/\b(?:a\s+)?final(?:es)?\s+de\s+mes\b/)) { const d = new Date(base.getFullYear(), base.getMonth() + 1, 0, 12); r.fecha = isoLocal(d); r.fechaDicha = true; }
    else if (!r.recurrencia && (m = quitar(new RegExp(`\\b(?:el\\s+)?(?:proximo\\s+)?(domingo|lunes|martes|miercoles|jueves|viernes|sabado)(\\s+que\\s+viene|\\s+proximo)?(?:\\s+(?:dia\\s+)?(\\d{1,2})(?:\\s+de\\s+${APUNTAR_MESES_RE})?(?!\\d|\\s*(?:[:.,]\\d|h\\b|am\\b|pm\\b|de\\s+la\\b|(?:a|y)\\s+\\d)))?\\b`)))) {
        // «el viernes 13»: manda el número; el nombre del día solo lo acompaña.
        if (m[3]) {
            const d = m[4] ? fechaDe(Number(m[3]), APUNTAR_MESES.indexOf(m[4])) : new Date(base.getFullYear(), base.getMonth(), Number(m[3]), 12);
            if (isoLocal(d) < todayISO()) d.setMonth(d.getMonth() + 1);
            r.fecha = isoLocal(d); r.fechaDicha = true;
        } else {
            const objetivo = APUNTAR_DIAS.indexOf(m[1]);
            let k = (objetivo - base.getDay() + 7) % 7; if (k === 0) k = 7;
            dia(k);
        }
    } else if ((m = quitar(new RegExp(`\\b(?:el\\s+(?:dia\\s+)?)?(\\d{1,2})\\s*(?:\\/|-(?=\\s*\\d{1,2}\\s*-\\s*\\d{2})|de\\s+(?=(?:${APUNTAR_MESES_RE.slice(1, -1)})))(\\d{1,2}|${APUNTAR_MESES_RE.slice(1, -1)})${APUNTAR_ANIO_RE}\\b`)))) {
        const mes = /^\d+$/.test(m[2]) ? Number(m[2]) - 1 : APUNTAR_MESES.indexOf(m[2]);
        const anio = m[3] ? Number(m[3].length === 2 ? '20' + m[3] : m[3]) : null;
        r.anioDicho = anio != null;
        r.fecha = isoLocal(fechaDe(Number(m[1]), mes, anio)); r.fechaDicha = true;
    } else if ((m = quitar(/\bel\s+(?:dia\s+)?(\d{1,2})\b/))) {
        const d = new Date(base.getFullYear(), base.getMonth(), Number(m[1]), 12);
        if (isoLocal(d) < todayISO()) d.setMonth(d.getMonth() + 1);
        r.fecha = isoLocal(d); r.fechaDicha = true;
    }
    // «el día de reyes», «para nochevieja»: la fecha del calendario. «cena de nochevieja» también, y se queda en el título.
    else if (!r.comprar && !r.recurrencia && ((m = quitar(/\b(?:(?:el\s+)?dia\s+de\s+(?:la\s+)?(reyes|navidad|ano\s+nuevo|san\s+valentin|nochebuena|nochevieja)|(?:en|para|por)\s+(reyes|nochebuena|nochevieja))\b/))
        || (r.eventoTipo && (m = apuntarNorm(resto).match(/\b(nochebuena|nochevieja)\b/))))) {
        const [mes, d] = APUNTAR_SENALADOS[(m[1] || m[2]).replace(/\s+/g, ' ')];
        r.fecha = isoLocal(fechaDe(d, mes)); r.fechaDicha = true;
    }
    // «en febrero», «el mes que viene»: sin día dicho va al primero del mes, como tarea. Un viaje, un cumpleaños o un examen
    // sí necesitan el día, y un gasto no se manda al futuro.
    else if (!r.viaje && !r.cumple && !r.estudio && !r.comprar && !r.recurrencia && r.importe == null
        && (m = quitar(new RegExp(`\\b(?:en\\s+(?:el\\s+mes\\s+de\\s+)?${APUNTAR_MESES_RE}(?:\\s+(?:de\\s+|del\\s+)?(\\d{4}))?|(?:el\\s+)?(?:mes\\s+que\\s+viene|proximo\\s+mes|mes\\s+proximo))\\b`)))) {
        const mes = m[1] ? APUNTAR_MESES.indexOf(m[1]) : base.getMonth() + 1;
        const d = new Date(m[2] ? Number(m[2]) : base.getFullYear() + (m[1] && mes < base.getMonth() ? 1 : 0), mes, 1, 12);
        r.fecha = isoLocal(d) < todayISO() ? todayISO() : isoLocal(d); r.fechaDicha = true; r.soloMes = true;
    }

    // Hora: «a las 19», «a la una y media», «19:30», «19h», «7 pm», «8 menos
    // cuarto», «de 18 a 20» (empieza y acaba), «sobre las 8».
    const num = '(\\d{1,2}|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)';
    // Los minutos van pegados con punto o coma («16.30», «16,30h»): con espacio, «PE 3, 16:30» daba las 3:16.
    // El final puede ir con guion si lleva minutos («9:00-14:00»).
    const colaHora = `(?:(?:\\s*:\\s*|[.,]|\\s*h\\s*)(\\d{2})|\\s+y\\s+(media|cuarto)|\\s+menos\\s+(cuarto|\\d{1,2}))?(?:\\s*(am|pm|h\\b|de la (?:manana|tarde|noche|madrugada)))?(?:\\s+(?:a|hasta)\\s+(?:las?\\s+)?(\\d{1,2})(?:[:.](\\d{2}))?|\\s*-\\s*(\\d{1,2})[:.](\\d{2}))?`;
    const reHora = new RegExp(`\\b(?:de|desde)?\\s*(?:a|sobre|hacia)?\\s*(?:las?\\s+)?${num}${colaHora}`);
    // Con «a las …» delante manda esa hora: en «PE 3 hoy a las 16,30h» la suelta tomaba el 3.
    const reHoraMarcada = new RegExp(`\\b(?:(?:de|desde)\\s+)?(?:a|sobre|hacia|de|desde)\\s+(?:las?\\s+)?${num}${colaHora}`);
    // Si no, la que tiene forma de hora («16h», «16:30», «7 pm») antes que un número suelto: «PE 3 16h».
    const reHoraForma = new RegExp(`\\b(\\d{1,2})(?=\\s*:\\s*\\d{2}|[.,]\\d{2}|\\s*h(?:\\b|\\d{2})|\\s*(?:am|pm)\\b)${colaHora}`);
    const leerHora = mm => {
        let h = /^\d+$/.test(mm[1]) ? Number(mm[1]) : APUNTAR_NUMEROS[mm[1]];
        let min = mm[2] ? Number(mm[2]) : mm[3] === 'media' ? 30 : mm[3] === 'cuarto' ? 15 : 0;
        const dicha = h;
        if (mm[4]) { h -= 1; min = 60 - (mm[4] === 'cuarto' ? 15 : Number(mm[4])); if (h < 0) h = 23; }
        const suf = mm[5] || '';
        // «a la una», «a las 5» a secas casi siempre es por la tarde.
        // Y de 8 a 11, si el plan es de noche: «cena con Marta a las nueve».
        const deNoche = !suf && !momento && dicha >= 8 && dicha <= 11 && /\b(?:cena|cenar|cenamos|ceno|copas?|fiesta|concierto|discoteca|teatro|cine)\b/.test(n);
        // «a las 7 salgo a correr» es por la mañana.
        const deManana = !suf && !momento && dicha >= 5 && dicha <= 7 && /\b(?:correr|madrugar|madrugo|amanecer|desayun\w*|levant\w*|despert\w*)\b/.test(n);
        const tarde = !deManana && (/pm|tarde|noche/.test(suf) || (!suf && /tarde|noche/.test(momento)) || (!suf && !momento && !mm[2] && dicha >= 1 && dicha <= 7) || deNoche);
        if (tarde && h < 12) h += 12;
        if (/am|madrugada|manana/.test(suf) && h === 12) h = 0;
        return h < 24 && min < 60 ? `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}` : '';
    };
    const marcaHora = /\b(?:a|sobre|hacia|desde)\s+(?:las?\s+)?(?:\d|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)|\bde\s+\d{1,2}\s+a\s+\d|\b\d{1,2}\s*(?:[:.]\d{2}|h\b|am\b|pm\b)/;
    const nr = apuntarNorm(resto);
    if (marcaHora.test(nr) && (m = quitar(reHoraMarcada.test(nr) ? reHoraMarcada : reHoraForma.test(nr) ? reHoraForma : reHora)) &&/\d|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce/.test(m[0])) {
        r.hora = leerHora(m);
        if ((m[6] || m[8]) && r.hora) {
            let h2 = Number(m[6] || m[8]);
            const min2 = Number(m[7] || m[9] || 0), ini = Number(r.hora.slice(0, 2)) * 60 + Number(r.hora.slice(3));
            // «de 6 a 8» de la tarde acaba a las 20; «de 22:00 a 6:00» acaba a las 6 del día siguiente.
            if (h2 * 60 + min2 <= ini && h2 + 12 < 24 && (h2 + 12) * 60 + min2 > ini) h2 += 12;
            if (h2 < 24 && min2 < 60) r.horaFin = `${String(h2).padStart(2, '0')}:${String(min2).padStart(2, '0')}`;
        }
    }
    if (!r.hora && momento) r.hora = { manana: '09:00', mediodia: '14:00', tarde: '17:00', noche: '21:00' }[momento];

    if (/^\s*(?:comprar|compra)\b/.test(apuntarNorm(resto))) { r.comprar = true; resto = resto.replace(/^\s*(?:comprar|compra)\b\s*:?/i, ''); }
    else if (!r.forzado && !r.nota && !r.fechaDicha && !r.hora && r.importe == null && !r.recurrencia && apuntarEsListaSuper(resto)) r.comprar = true;
    if (r.comprar && /\bcomprar\b/.test(apuntarNorm(texto)) && APUNTAR_NO_SUPER.test(apuntarNorm(resto))) {
        r.comprar = false;
        r.forzado = r.importe == null ? 'tarea' : '';
        if (r.importe == null) resto = ' Comprar ' + resto.trim() + ' ';
    }
    if (r.comprar) quitar(/^\s*(?:anade|anadir|pon|poner|mete|meter|apunta)\s+/);
    if (r.importe != null) quitar(/^\s*(?:(?:en|de|del|por)\s+)+(?:el\s+|la\s+|los\s+|las\s+)?/);
    // «el viernes pasado pagué 80 € en…»: sin la fecha delante, el verbo vuelve a sobrar.
    if (r.importe != null && r.fechaDicha && quitar(/^\s*(?:gaste|he gastado|me he gastado|pague|he pagado|cobre|he cobrado)\s+(?=\S)/)) quitar(/^\s*(?:en|de|por)\s+(?:el\s+|la\s+|los\s+|las\s+)?/);
    // «pagar 1.200 € de alquiler»: sin el importe quedaba «Pagar de alquiler».
    if (r.importe != null) resto = resto.replace(/^(\s*pagar)\s+(?:de|del|en)\s+/i, '$1 ');

    // El lugar de un evento: «en La Pepita», «en el Palacio de Deportes».
    if (!r.comprar && r.importe == null) {
        const lm = resto.match(/\s(?:en|al|a la)\s+((?:el|la|los|las)\s+)?([A-ZÁÉÍÓÚÑ][\wáéíóúñü'’.-]*(?:\s+(?:de(?:l)?\s+(?:la\s+)?)?[A-ZÁÉÍÓÚÑ0-9][\wáéíóúñü'’.-]*)*)/);
        if (lm && (r.eventoTipo || r.fechaDicha || r.hora)) { r.lugar = ((lm[1] || '') + lm[2]).trim(); resto = resto.replace(lm[0], ' '); }
    }
    const limpiar = (s, sinArticulo) => {
        // Lo quitado entre comas dejaba «Cena, , con Marta».
        const t = s.replace(/\s+/g, ' ').replace(/\s+([,;:])/g, '$1').replace(/([,;:])(?:\s*[,;:])+/g, '$1').replace(/^[\s,.;:-]+|[\s,.;:-]+$/g, '').replace(/^(?:el|la|los|las)\s+(?=\S)/i, m2 => (sinArticulo ? '' : m2)).replace(/\s+(?:a|el|en|para|de|y|con)$/i, '').trim();
        const t2 = r.comprar ? t.replace(/^(?:el|la|los|las|un|una|unos|unas|algo de|mas)\s+/i, '') : t;
        return t2.charAt(0).toUpperCase() + t2.slice(1);
    };
    r.titulo = limpiar(resto.replace(/\u0001[^\u0002]*\u0002/g, ' '), r.estudio || r.importe != null);
    // «mañana pedir cita en el oculista»: con la fecha ya fuera, el título empieza por un verbo y es una tarea.
    if (/^(?:pedir|llamar|reservar|mandar|enviar|escribir|pagar|preparar|revisar|mirar|buscar|cancelar|confirmar|cambiar|anular|felicitar)\b/.test(apuntarNorm(r.titulo))) { r.eventoTipo = ''; r.conGente = false; }
    if (r.estudio && typeof studies !== 'undefined') r.asignatura = apuntarAsignatura(r.titulo);
    const esEstudio = r.estudio && r.asignatura && r.fechaDicha && apartadoVisible('studies');
    const esClase = r.clase && r.recurrencia?.dias?.length && r.hora;
    if (r.forzado === 'tarea' || r.forzado === 'evento' || (r.estudio && !esEstudio) || (r.clase && !esClase)) r.titulo = limpiar(resto.replace(/[\u0001\u0002]/g, ''), r.importe != null);
    if (r.cumple) {
        r.titulo = limpiar(r.titulo.replace(/^(?:es|de|del)\s+/i, '').replace(/(?:\s+(?:es|que|el|la|de|del|a[ñn]os))+$/i, ''));
        if (edad > 0 && edad < 120 && r.fechaDicha && !r.anioDicho) r.nacimiento = `${Number(r.fecha.slice(0, 4)) - edad}${r.fecha.slice(4)}`;
    }
    // Lo que se repite ciertos días empieza el primero que toca.
    if (r.recurrencia?.dias?.length && !r.fechaDicha) {
        const k = Math.min(...r.recurrencia.dias.map(d => (APUNTAR_DIAS.indexOf(d) - base.getDay() + 7) % 7));
        r.fecha = apuntarFechaDe(base, k);
    }

    // Categoría y cuenta de un gasto.
    if (r.importe != null && !r.ingreso && typeof financePro !== 'undefined') {
        const tn = apuntarNorm(r.titulo);
        for (const [re, nombre] of APUNTAR_CATEGORIAS) {
            if (!re.test(tn)) continue;
            const cat = (financePro.categories || []).find(c => c.type === 'expense' && nombre.test(apuntarNorm(c.name)));
            if (cat) { r.categoria = cat.id; break; }
        }
    }
    return apuntarConTexto(r, texto);
}

// El año en que nació: dicho («de 1995», si ya pasó) o sacado de la edad («cumple 30 años»).
function apuntarNacimiento(r) {
    if (r.nacimiento) return r.nacimiento;
    return r.anioDicho && Number(r.fecha.slice(0, 4)) < new Date().getFullYear() ? r.fecha : '';
}

// El texto de cada cosa va con ella, sin verse al copiarla ni al pasarla a JSON, para validarla al describirla.
function apuntarConTexto(r, texto) { Object.defineProperty(r, 'textoDicho', { value: String(texto || ''), enumerable: false }); return r; }

// La asignatura que nombra el texto (por sus palabras), entre las del curso.
function apuntarAsignatura(texto) {
    const lista = (typeof asignaturasEnCurso === 'function' ? asignaturasEnCurso() : null) || studies?.subjects || [];
    const tn = ' ' + apuntarNorm(texto) + ' ';
    let mejor = null, nota = 0;
    lista.forEach(s => {
        const palabras = apuntarNorm(s.name).split(/[^a-z0-9ñ]+/).filter(p => p.length > 3);
        if (!palabras.length) return;
        const dentro = palabras.filter(p => tn.includes(' ' + p) || tn.includes(p.slice(0, Math.max(5, p.length - 2)))).length;
        const v = dentro / palabras.length + (tn.includes(apuntarNorm(s.name)) ? 1 : 0);
        if (dentro && v > nota) { nota = v; mejor = s; }
    });
    return mejor;
}

// Una frase con varias cosas se parte donde empieza otra: una línea, un
// «;», un punto, o una coma o «y» seguida de una fecha o de un verbo de los
// que abren algo nuevo. «comprar pan, leche y huevos» o «cena con Marta y
// Pablo el viernes» siguen siendo una sola cosa.
const APUNTAR_ARRANQUE = new RegExp('^(?:' + [
    'hoy', 'manana', 'pasado manana', 'esta (?:manana|tarde|noche)', 'el (?:lunes|martes|miercoles|jueves|viernes|sabado|domingo|finde|fin de semana|dia \\d|\\d)', 'este (?:finde|fin de semana|lunes|martes|miercoles|jueves|viernes|sabado|domingo)',
    'la semana que viene', 'en \\d+ dias', 'dentro de', 'todos los', 'cada ', 'los (?:lunes|martes|miercoles|jueves|viernes|sabados|domingos)',
    'comprar', 'compra ', 'falta', 'se (?:ha|han) acabado', 'no queda', 'gaste', 'he gastado', 'pague', 'he pagado', 'cobre', 'me han pagado', 'me pagan',
    'cumple', 'examen', 'parcial', 'entregar', 'entrega', 'clase', 'viaje', 'vuelo', 'reunion', 'cita', 'cena', 'comida', 'quedada', 'quedar', 'medico', 'dentista',
    'recuerdame', 'tengo que', 'hay que', 'llamar', 'escribir', 'mandar', 'enviar', 'pedir', 'reservar', 'pagar', 'ir a', 'ir al', 'nota:', 'idea:',
].join('|') + ')\\b');

// Tipos que la persona cambió a mano para un título corto («gym» → evento): se recuerdan en este dispositivo.
// En el iPhone nativo (sin localStorage) no hay.
const APUNTAR_ALIAS_TIPOS = ['tarea', 'evento', 'compra', 'nota'];
const apuntarClaveAlias = () => 'bitacora-apuntar-tipos-' + (typeof copiaUid !== 'undefined' ? copiaUid || '' : '');
let apuntarAliasCache = null;
function apuntarAlias() {
    if (!apuntarAliasCache) {
        try { apuntarAliasCache = typeof localStorage !== 'undefined' ? JSON.parse(localStorage.getItem(apuntarClaveAlias()) || '{}') || {} : {}; }
        catch (_) { apuntarAliasCache = {}; }
    }
    return apuntarAliasCache;
}
function apuntarAliasClave(r) {
    const k = apuntarNorm(r.titulo).replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ').trim();
    return k && k.split(' ').length <= 4 ? k : '';
}
function apuntarAliasDe(r) {
    const k = apuntarAliasClave(r);
    const t = k && apuntarAlias()[k];
    return t && APUNTAR_ALIAS_TIPOS.includes(t) && (t !== 'compra' || apartadoVisible('compra')) ? t : '';
}
function apuntarRecordarTipo(r, elegido) {
    const k = apuntarAliasClave(r);
    if (!k || !elegido) return;
    const a = apuntarAlias();
    delete a[k];
    if (APUNTAR_ALIAS_TIPOS.includes(elegido) && apuntarTipo(r) !== elegido) a[k] = elegido;
    const claves = Object.keys(a);
    if (claves.length > 80) delete a[claves[0]];
    try { localStorage.setItem(apuntarClaveAlias(), JSON.stringify(a)); } catch (_) { /* sin almacenamiento */ }
}

function apuntarAnclado(t) {
    const r = interpretarApunte(t);
    return !!(r.fechaDicha || r.hora || r.recurrencia || r.importe != null);
}

function apuntarConImporte(t) { return interpretarApunte(t).importe != null; }
function apuntarConFecha(t) {
    const r = interpretarApunte(t);
    return !!(r.fechaDicha || r.recurrencia);
}

// Tras «Dr.», «Sra.», «Avda.» o una inicial («J. R. R. Tolkien») el punto no acaba la frase.
const APUNTAR_ABREVIATURA = /(?:^|[^a-z0-9])(?:dr|dra|sr|sra|srta|sres|av|avda|pl|pza|num|tel|ud|uds|sta|sto|prof|profa|dpto|aprox|[a-z])$/;
function apuntarTieneTitulo(t) { return !!interpretarApunte(t).titulo; }

function apuntarTrocear(texto) {
    const conLineas = apuntarVariosImportes(apuntarDictado(String(texto || '')))
        .replace(/([.!?])\s+(?=\S)/g, (m, p, i, todo) => p === '.' && APUNTAR_ABREVIATURA.test(apuntarNorm(todo.slice(Math.max(0, i - 6), i))) ? m : p + '\n');
    const piezas = conLineas.split(/\n+|;\s*/).map(x => x.trim()).filter(Boolean);
    // La coma de «1,80» no separa nada.
    const SEP = /\s*(?:(?<!\d),|,(?!\d))\s*(?:y\s+)?|\s+y\s+(?:luego\s+|despu[eé]s\s+|tambi[eé]n\s+|adem[aá]s\s+)?|\s+(?:luego|despu[eé]s|adem[aá]s|tambi[eé]n)\s+/gi;
    const salida = [];
    piezas.forEach(p => {
        // Una nota va entera, con sus comas.
        if (/^\s*(?:nota|idea|apunte|apuntar que)\s*:/.test(apuntarNorm(p)) || APUNTAR_NOTA_SIN_PUNTOS.test(apuntarNorm(p))) { salida.push(p); return; }
        // «tareas: llamar al banco, pedir cita»: el tipo de delante vale para cada cosa. «compra: …» es una sola lista.
        // Con comas («Tarea, a, b»), cada trozo es una cosa; lo que solo dice cuándo va con el de antes.
        const cabTipo = p.match(/^\s*([A-Za-zÁÉÍÓÚáéíóúÑñ]+)\s*[:,]\s*(?=\S)/);
        const pt = cabTipo && apuntarPalabraTipo(apuntarNorm(cabTipo[1]));
        if (pt && pt.tipo !== 'compra') {
            const palabra = pt.ingreso ? 'ingreso' : APUNTAR_OCIO[pt.tipo] ? pt.tipo : pt.clave === 'cita' ? 'cita' : pt.tipo;
            const resto = p.slice(cabTipo[0].length);
            if (APUNTAR_OCIO[pt.tipo]) { resto.split(/\s*,\s*|\s+y\s+/).filter(x => x.trim()).forEach(x => salida.push(`${palabra} ${x.trim()}`)); return; }
            const partes = [];
            resto.split(/\s*,\s*/).filter(x => x.trim()).forEach(x => {
                if (partes.length && !apuntarTieneTitulo(x)) partes[partes.length - 1] += ', ' + x;
                else partes.push(x);
            });
            partes.forEach(x => apuntarTrocear(x).forEach(y => salida.push(`${palabra} ${y}`)));
            return;
        }
        // «mañana: llamar al banco, pedir cita y comprar sellos»: el día de delante vale para todo lo que sigue.
        const cab = p.match(/^([^:]{2,30}):\s+(?=\S)/);
        const rc = cab && interpretarApunte(cab[1]);
        const comun = rc && !rc.titulo && (rc.fechaDicha || rc.hora) ? cab[1].trim() : '';
        if (comun) {
            const antes = salida.length;
            apuntarTrocear(p.slice(cab[0].length)).forEach(x => salida.push(`${x} ${comun}`));
            if (salida.length > antes) return;
        }
        const trozos = p.split(SEP);
        const sep = p.match(SEP) || [];
        let actual = trozos[0];
        for (let k = 1; k < trozos.length; k++) {
            const sig = trozos[k];
            const largo = sig.trim().split(/\s+/).length >= 2;
            const ns = apuntarNorm(sig).replace(/^(?:y|e)\s+/, '');
            // «comprar pan y 12 euros de gasolina»: un importe con su concepto empieza otra cosa.
            const arranca = largo && (APUNTAR_ARRANQUE.test(ns) || /^\d+(?:[.,]\d{1,2})?\s*(?:€|euros?\b|eur\b|pavos\b)\s*(?:de|en)\s+\S/.test(ns));
            // «mañana dentista a las 10 y por la tarde recoger el traje»: otra cosa, el mismo día.
            if (actual.trim() && /^(?:a\s+las?\s+\S+|por\s+la\s+(?:tarde|noche))\s+\S/.test(ns) && apuntarTieneTitulo(actual) && apuntarTieneTitulo(sig)) {
                const ra = interpretarApunte(actual), rs = interpretarApunte(sig);
                if (ra.hora && rs.hora && !rs.fechaDicha && !ra.recurrencia && !/^(?:horas?|h)$/i.test(rs.titulo)) {
                    salida.push(actual.trim());
                    const [y, mm, d] = ra.fecha.split('-');
                    const comoSeDijo = (apuntarPreparar(actual).match(/(?:pasado\s+)?mañana(?!\p{L})/iu) || [])[0];
                    actual = (ra.fechaDicha ? (comoSeDijo && !/\b(?:por|de)\s+la\s+mañana/i.test(actual) ? comoSeDijo : `el ${Number(d)}/${Number(mm)}/${y}`) + ' ' : '') + sig.trim();
                    continue;
                }
            }
            // También si cada trozo tiene su propia fecha, hora, repetición o
            // importe («examen el 28 a las 9, gimnasio todos los lunes a las 19»).
            // Salvo que siga una lista («los lunes y jueves», «el 3 y 5»).
            const sigue = /^(?:y\s+)?(?:los\s+)?(?:lunes|martes|miercoles|jueves|viernes|sabados?|domingos?)\b|^(?:y\s+)?\d/.test(apuntarNorm(sig));
            // Con una «y» no basta la hora: «comida con Lali y Paco a las 13:30» es una sola cosa.
            const conY = !/,|;/.test(sep[k - 1] || '');
            const anclado = conY ? apuntarConFecha(actual) && apuntarConFecha(sig) || apuntarConImporte(actual) && apuntarConImporte(sig) : apuntarAnclado(actual) && apuntarAnclado(sig);
            // Lo que solo dice cuándo («cena con Marta, el viernes, a las 9») va con lo de antes.
            if (actual.trim() && (arranca || (largo && !sigue && anclado)) && apuntarTieneTitulo(actual) && apuntarTieneTitulo(sig)) { salida.push(actual.trim()); actual = sig; }
            else actual += (sep[k - 1] || ' ') + sig;
        }
        if (actual.trim()) salida.push(actual.trim().replace(/^(?:y|e)\s+/i, ''));
    });
    // Un trozo sin nada que apuntar («dentista mañana. a las 5») se junta con el de antes, o con el siguiente si va primero.
    const juntas = [];
    salida.map(t => t.replace(/[.\s]+$/, '')).filter(Boolean).forEach(t => {
        if (juntas.length && !apuntarTieneTitulo(t)) juntas[juntas.length - 1] += ' ' + t;
        else juntas.push(t);
    });
    if (juntas.length > 1 && !apuntarTieneTitulo(juntas[0])) juntas.splice(0, 2, juntas[0] + ' ' + juntas[1]);
    return juntas.slice(0, 12);
}

// Qué se crearía con cada cosa, salvo que se elija otro tipo a mano.
function apuntarTipo(r, elegido) {
    if (elegido) return elegido;
    if (r.nota) return 'nota';
    // La primera palabra manda si ese tipo se puede crear: un examen necesita su asignatura y una clase sus días.
    if (r.forzado && !(r.forzado === 'compra' && r.importe != null)) {
        const f = r.forzado;
        const vale = APUNTAR_OCIO[f] ? apartadoVisible('culture') : f === 'compra' ? apartadoVisible('compra')
            : f === 'examen' || f === 'trabajo' ? !!r.asignatura && apartadoVisible('studies') : f === 'clase' ? !!r.recurrencia?.dias?.length && apartadoVisible('studies') : true;
        if (vale) return f;
    }
    if (r.viaje && r.fechaDicha) return 'viaje';
    if (r.cumple && r.fechaDicha) return 'cumple';
    if (r.clase && r.recurrencia?.dias?.length && r.hora) return 'clase';
    if (r.recurrencia && !r.clase && r.importe == null) return 'recurrente';
    if (r.estudio && r.asignatura && r.fechaDicha && apartadoVisible('studies')) return r.estudio.lista === 'exams' ? 'examen' : 'trabajo';
    if (r.importe != null) return 'gasto';
    const alias = apuntarAliasDe(r);
    if (alias) return alias;
    if (r.comprar && apartadoVisible('compra')) return 'compra';
    if ((r.limite || r.soloMes) && r.fechaDicha) return 'tarea';
    if ((r.eventoTipo || r.estudio || r.cumple || r.conGente) && (r.fechaDicha || r.hora)) return 'evento';
    // Con hora y sin un verbo delante («peluquería mañana a las 10») es una cita;
    // «llamar a Ana a las 5» o «estudiar a las 6» siguen siendo tareas.
    if (r.hora && !/^(?:ir\b|[a-zñ]{2,}(?:ar|er|ir)(?:me|te|se|le|lo|la|les|los)?\b)/.test(apuntarNorm(r.titulo))) return 'evento';
    const dias = Math.round((new Date(r.fecha + 'T12:00:00') - new Date(currentPlannerDayKey() + 'T12:00:00')) / 864e5);
    return dias >= 0 && dias <= 2 ? 'tarea' : 'evento';
}

function apuntarFechaTexto(iso) {
    const dias = Math.round((new Date(iso + 'T12:00:00') - new Date(todayISO() + 'T12:00:00')) / 864e5);
    if (dias === 0) return 'hoy';
    if (dias === 1) return 'mañana';
    if (dias === 2) return 'pasado mañana';
    if (dias === -1) return 'ayer';
    return new Date(iso + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short' }).replace('.', '');
}

const APUNTAR_TIPOS = [['tarea', 'tarea'], ['evento', 'evento'], ['gasto', 'gasto o ingreso'], ['compra', 'a la compra'], ['nota', 'nota'], ['cumple', 'cumpleaños'], ['examen', 'examen'], ['trabajo', 'trabajo o entrega'], ['recurrente', 'tarea que se repite'], ['clase', 'clase del horario'], ['viaje', 'viaje'], ['libro', 'libro'], ['serie', 'serie'], ['peli', 'película'], ['juego', 'videojuego']];
// Los tipos de Ocio y su entrada.
const APUNTAR_OCIO = { libro: 'book', serie: 'series', peli: 'movie', juego: 'game' };
const APUNTAR_DIAS_CORTOS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

function apuntarRecurrenciaTexto(rc) {
    if (!rc) return '';
    if (rc.frecuencia === 'diaria') return 'todos los días';
    if (rc.frecuencia === 'semanal') return 'cada ' + (rc.dias || []).map(d => APUNTAR_DIAS_CORTOS[APUNTAR_DIAS.indexOf(d)]).join(', ');
    if (rc.frecuencia === 'intervalo') return `cada ${rc.cada} días`;
    return `el día ${rc.diaMes} de cada mes${rc.diaMes > 28 ? ' (o el último, si el mes no llega)' : ''}`;
}

// Lo que se va a crear, en una línea, y si le falta algo para poder hacerlo o no se debe apuntar (apuntarValidar):
// así lo enseñan igual la hoja, la barra del escritorio y el iPhone.
function apuntarDescribir(r, tipo) {
    const fallo = r.textoDicho != null ? apuntarValidar(r.textoDicho, r) : '';
    const d = apuntarDescribirTipo(r, tipo);
    d.texto += apuntarSinRepeticion(r, tipo);
    if (fallo) d.falta = fallo;
    return d;
}
// Lo dicho de repetirse que no se va a guardar como repetición, para decirlo en la vista previa.
function apuntarSinRepeticion(r, tipo) {
    if (['nota', 'recurrente', 'clase', 'compra'].includes(tipo) || APUNTAR_OCIO[tipo]) return '';
    return r.sinRepetir ? `, solo una vez: «${escapeHtml(r.sinRepetir)}» no se puede repetir` : r.recurrencia && ['gasto', 'evento', 'tarea'].includes(tipo) ? ', solo una vez, no se repetirá' : '';
}
// «comprar pan» como tarea se llama «Comprar pan» (en la lista de la compra, «Pan»).
function apuntarTituloDe(r, tipo) {
    return r.comprar && tipo !== 'compra' && r.titulo && !/^comprar\b/i.test(r.titulo) ? 'Comprar ' + r.titulo.charAt(0).toLowerCase() + r.titulo.slice(1) : r.titulo;
}
function apuntarDescribirTipo(r, tipo) {
    if (apuntarTituloDe(r, tipo) !== r.titulo) r = { ...r, titulo: apuntarTituloDe(r, tipo) };
    const cuando = `${apuntarFechaTexto(r.fecha)}${r.hora ? ` a las ${r.hora}${r.horaFin ? '–' + r.horaFin : ''}` : ''}`;
    const tit = escapeHtml(r.titulo || '…');
    switch (tipo) {
        case 'gasto': return { texto: `${r.ingreso ? 'ingreso' : 'gasto'} de ${r.importe != null ? financeMoney(r.importe) : '—'}${r.titulo ? `, ${tit}` : ''}${r.categoria ? `, ${escapeHtml((financePro.categories.find(c => c.id === r.categoria)?.name || '').toLowerCase())}` : ''}${r.cuenta === 'efectivo' ? ', efectivo' : ''}${r.fechaDicha && r.fecha !== todayISO() ? ', ' + apuntarFechaTexto(r.fecha) : ''}`, falta: !(r.importe > 0) ? 'falta el importe' : '' };
        case 'compra': return { texto: `a la compra: ${tit}`, falta: r.titulo ? '' : 'falta qué comprar' };
        case 'nota': return { texto: `a la nota de hoy`, falta: '' };
        case 'cumple': return { texto: `cumpleaños de ${tit}, ${new Date(r.fecha + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}${apuntarNacimiento(r) ? ', nació en ' + apuntarNacimiento(r).slice(0, 4) : ''}`, falta: !r.fechaDicha ? 'falta el día' : !r.titulo ? 'falta de quién' : '' };
        case 'examen': case 'trabajo': return { texto: `${tipo === 'examen' ? (r.estudio?.clase && r.estudio.clase !== 'examen' ? 'examen ' + r.estudio.clase : 'examen') : 'entrega'} de ${escapeHtml((r.asignatura?.name || '?').toLowerCase())}, ${cuando}`, falta: !r.asignatura ? 'no encuentro la asignatura' : !r.fechaDicha ? 'falta la fecha' : '' };
        case 'recurrente': return { texto: `${tit}, ${apuntarRecurrenciaTexto(r.recurrencia) || 'todos los días'}${r.recurrencia?.frecuencia === 'intervalo' && r.fechaDicha && r.fecha !== todayISO() ? ' desde ' + apuntarFechaTexto(r.fecha) : ''}${r.hora ? ' a las ' + r.hora : ''}`, falta: !r.titulo ? 'falta qué hacer' : r.sinRepetir && !r.recurrencia ? `«${escapeHtml(r.sinRepetir)}» no se puede repetir` : '' };
        case 'clase': return { texto: `clase de ${tit}, ${apuntarRecurrenciaTexto(r.recurrencia)} a las ${r.hora || '?'}`, falta: !r.recurrencia?.dias?.length ? 'faltan los días' : !r.hora ? 'falta la hora' : '' };
        case 'viaje': return { texto: `viaje a ${tit}, ${apuntarFechaTexto(r.fecha)}${r.fechaFin ? ' → ' + apuntarFechaTexto(r.fechaFin) : ''}`, falta: !r.titulo ? 'falta el destino' : !r.fechaDicha ? 'falta cuándo' : '' };
        case 'libro': case 'serie': case 'peli': case 'juego': return { texto: `${{ libro: 'libro', serie: 'serie', peli: 'película', juego: 'videojuego' }[tipo]} para ocio: ${tit}`, falta: r.titulo ? '' : 'falta el título' };
        case 'evento': return { texto: `evento, ${cuando}${r.lugar ? ', ' + escapeHtml(r.lugar) : ''}, ${tit}`, falta: r.titulo ? '' : 'falta qué es' };
        default:
            if (r.limite && r.fechaDicha) return { texto: `tarea sin día, fecha límite ${cuando}, ${tit}`, falta: r.titulo ? '' : 'falta qué es' };
            return { texto: `tarea, ${cuando}${r.hora ? '' : ', sin hora'}, ${tit}${r.lugar ? ' en ' + escapeHtml(r.lugar) : ''}`, falta: r.titulo ? '' : 'falta qué es' };
    }
}

function apuntarAnalizar() {
    const texto = document.getElementById('apuntar-texto')?.value || '';
    apuntarItems = apuntarTrocear(texto).map(t => ({ texto: t, r: interpretarApunte(t) }));
}

let apuntarPintando = 0;
function pintarVistaApunte() {
    cancelAnimationFrame(apuntarPintando);
    apuntarPintando = requestAnimationFrame(pintarVistaApunteYa);
}

function pintarVistaApunteYa() {
    const caja = document.getElementById('apuntar-vista');
    if (!caja) return;
    if (/^\s*busca(?:r|me)?\s*:/i.test(document.getElementById('apuntar-texto')?.value || '')) { apuntarItems = []; caja.innerHTML = '<span class="apuntar-pista">Al pulsar «apuntar.» se busca en todo lo tuyo. No se crea nada.</span>'; return; }
    apuntarAnalizar();
    if (!apuntarItems.length) {
        caja.innerHTML = APUNTAR_PISTA;
        return;
    }
    const tipos = APUNTAR_TIPOS.filter(([k]) => (k !== 'compra' || apartadoVisible('compra')) && (!['examen', 'trabajo', 'clase'].includes(k) || apartadoVisible('studies')) && (!APUNTAR_OCIO[k] || apartadoVisible('culture')));
    caja.innerHTML = `${apuntarItems.length > 1 ? `<div class="apuntar-varias">${apuntarItems.length} cosas.</div>` : ''}${apuntarItems.map((it, k) => {
        const tipo = apuntarTipo(it.r, apuntarElegidos[k]);
        const d = apuntarDescribir(it.r, tipo);
        const nada = !apuntarElegidos[k] && tipo === 'tarea' && !it.r.fechaDicha && !it.r.hora && it.r.importe == null && !it.r.comprar && !it.r.nota && !it.r.estudio && !it.r.cumple;
        return `<div class="apuntar-item ${d.falta ? 'incompleto' : ''}">
            <i class="apuntar-item-ico">${APUNTAR_ICONOS[APUNTAR_ICONO_DE[tipo] || 'tarea']}</i>
            <div class="apuntar-item-cuerpo">
                <div class="apuntar-resumen">${d.texto}</div>
                ${d.falta ? `<small class="apuntar-falta">${d.falta}.</small>` : nada ? '<small class="apuntar-falta">Sin fecha ni hora: irá como tarea para hoy.</small>' : ''}
            </div>
            <select class="apuntar-item-tipo" aria-label="Cambiar el tipo" onchange="apuntarElegidos[${k}]=this.value;pintarVistaApunte()">${tipos.map(([v, t]) => `<option value="${v}" ${v === tipo ? 'selected' : ''}>${t}</option>`).join('')}</select>
        </div>`;
    }).join('')}`;
}

// Va plegada y debajo del campo: abierta encima, en el móvil dejaba el campo fuera de la vista.
// La primera vez, cómo escribir para que acierte el tipo. Se guarda en el dispositivo que ya se vio (al cerrarla o al
// apuntar algo); «cómo escribir.» la vuelve a enseñar.
const APUNTAR_AYUDA_CLAVE = 'bitacora-apuntar-ayuda-vista';
const APUNTAR_AYUDA = `<details class="apuntar-ayuda">
    <summary>cómo escribir para que acierte.</summary>
    <p>Si empiezas por el tipo, no hay duda: «tarea llamar al banco», «evento cena el viernes», «gasto 12 café», «cumple Marta 15 de mayo», «examen de física el 20», «viaje Lisboa del 3 al 7», «serie The Office».</p>
    <p>La fecha y la hora, donde quieras: «mañana a las 5», «el viernes», «15/05», «de 18 a 20».</p>
    <p>Varias cosas a la vez: sepáralas con un punto, un punto y coma o en otra línea. «tareas: a, b, c» las hace todas tareas.</p>
    <p>Si se equivoca, cambia el tipo en su desplegable: con lo corto, se acordará la próxima vez.</p>
    <button class="m-enlace" onclick="apuntarCerrarAyuda()">entendido.</button>
</details>`;
function apuntarAyudaYaVista() { try { return localStorage.getItem(APUNTAR_AYUDA_CLAVE) === '1'; } catch (_) { return true; } }
function apuntarCerrarAyuda() {
    try { localStorage.setItem(APUNTAR_AYUDA_CLAVE, '1'); } catch (_) { /* sin almacenamiento */ }
    document.querySelector('.apuntar-ayuda')?.remove();
    enfocarSiTeclado(() => document.getElementById('apuntar-texto'));
}
function apuntarVerAyuda() {
    if (!document.querySelector('.apuntar-ayuda')) document.getElementById('apuntar-texto')?.insertAdjacentHTML('afterend', APUNTAR_AYUDA);
    const ayuda = document.querySelector('.apuntar-ayuda');
    if (ayuda) { ayuda.open = true; ayuda.scrollIntoView({ block: 'nearest' }); }
}

const APUNTAR_PISTA = '<span class="apuntar-pista">Escribe como hablas: «cena con Marta el viernes a las 9», «serie Los hombres de Paco», «gasté 12 en gasolina».</span>';
const APUNTAR_ICONO_DE = { tarea: 'tarea', evento: 'evento', gasto: 'gasto', compra: 'compra', nota: 'nota', cumple: 'cumple', examen: 'examen', trabajo: 'tarea', recurrente: 'rutina', clase: 'ocio', viaje: 'viaje', libro: 'ocio', serie: 'ocio', peli: 'ocio', juego: 'ocio' };

// Lo que se escribe en «apuntar.» se guarda en el dispositivo hasta apuntarlo: si iOS cierra la app o se toca
// fuera, al volver sigue ahí. Solo en este dispositivo, nunca en la nube, y caduca a los tres días.
const apuntarClaveBorrador = () => 'bitacora-apuntar-borrador-' + (copiaUid || '');
let apuntarBorradorTemporizador = null;
function apuntarGuardarBorrador(texto) {
    clearTimeout(apuntarBorradorTemporizador);
    apuntarBorradorTemporizador = setTimeout(() => {
        try {
            if (texto.trim()) localStorage.setItem(apuntarClaveBorrador(), JSON.stringify({ texto, actualizado: Date.now() }));
            else localStorage.removeItem(apuntarClaveBorrador());
        } catch (_) { /* sin almacenamiento */ }
    }, 200);
}
function apuntarLeerBorrador() {
    try {
        const b = JSON.parse(localStorage.getItem(apuntarClaveBorrador()) || 'null');
        if (b?.texto && Date.now() - b.actualizado < 3 * 864e5) return b.texto;
        localStorage.removeItem(apuntarClaveBorrador());
    } catch (_) { /* sin almacenamiento */ }
    return '';
}
function apuntarDescartarBorrador() {
    clearTimeout(apuntarBorradorTemporizador);
    try { localStorage.removeItem(apuntarClaveBorrador()); } catch (_) { /* sin almacenamiento */ }
    const t = document.getElementById('apuntar-texto');
    if (t) t.value = '';
    document.querySelector('.apuntar-borrador')?.remove();
    apuntarElegidos = {};
    pintarVistaApunteYa();
}

// La primera apertura de la sesión era con diferencia la peor (medido con la CPU 4x: 317 ms de peor fotograma frente a 17
// de las siguientes): compilar el código, resolver los estilos y dibujar las letras por primera vez. Se hace una vez, sin
// verse, mientras aún está la pantalla de carga. Prefabricar la hoja no compensa: crear su HTML cuesta unos 5 ms.
function calentarApuntar() {
    if (modalEnPantalla() || document.getElementById('apuntar-texto')) return;
    try {
        const caja = document.createElement('div');
        caja.id = 'calentar-apuntar';
        caja.setAttribute('aria-hidden', 'true');
        caja.style.cssText = 'position:fixed;inset:0;opacity:0;pointer-events:none;z-index:-1;overflow:hidden';
        caja.innerHTML = `<div class="modal-overlay"><div class="modal-sheet hoja-apuntar">${apuntarHtml(null, '')}<div class="apuntar-vista"></div></div></div>`;
        document.body.appendChild(caja);
        void caja.offsetHeight;
        apuntarTrocear('cena con marta mañana a las 9 y gasté 12 en gasolina').forEach(interpretarApunte);
        setTimeout(() => caja.remove(), 350);
    } catch (e) { console.error(e); }
}

function apuntarHtml(fecha, borrador) {
    const accesos = [
        ['tarea.', 'tarea', `closeModal();plannerDayOffset=${Math.min(2, Math.max(0, Math.round((new Date((fecha || todayISO()) + 'T12:00:00') - new Date(currentPlannerDayKey() + 'T12:00:00')) / 864e5)))};openAddPlannerItem()`],
        ['evento.', 'evento', `closeModal();openNewEntry('event');${fecha ? `setTimeout(()=>{const f=document.getElementById('modal-date');if(f)f.value='${fecha}'},60)` : ''}`],
        ['gasto.', 'gasto', 'closeModal();openFinanceProQuickCaptureModal()'],
        ['nota.', 'nota', 'closeModal();openWriteNote()'],
        ...(apartadoVisible('compra') ? [['compra.', 'compra', "closeModal();(mobileStandaloneActive?mobileIr:switchView)('compra')"]] : []),
        ['rutina.', 'rutina', 'closeModal();openAddHabit()'],
        ['ocio.', 'ocio', "closeModal();openNewEntry('book')"],
        ['viaje.', 'viaje', "closeModal();openNewEntry('travel')"],
    ];
    return `
        <div class="modal-title">apuntar${fecha && fecha !== todayISO() ? ` para ${apuntarFechaTexto(fecha)}` : ''}.<button class="modal-close" onclick="closeModal()" aria-label="Cerrar"><i class='ico ico-x' aria-hidden=true></i></button></div>
        <textarea id="apuntar-texto" class="modal-input apuntar-texto" rows="2" placeholder="dentista mañana a las 5 y comprar pan..." oninput="apuntarElegidos={};pintarVistaApunte();apuntarGuardarBorrador(this.value)" onkeydown="if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();guardarApunte()}">${escapeHtml(borrador)}</textarea>
        ${apuntarAyudaYaVista() ? '' : APUNTAR_AYUDA}
        ${borrador ? '<div class="apuntar-borrador">Lo que dejaste a medias. <button class="m-enlace" onclick="apuntarDescartarBorrador()">descartar.</button></div>' : ''}
        <div id="apuntar-vista" class="apuntar-vista">${borrador ? '' : APUNTAR_PISTA}</div>
        <button class="btn-modal-primary" onclick="guardarApunte()">apuntar.</button>
        <div class="apuntar-o">o elige qué quieres apuntar</div>
        <div class="apuntar-rejilla">${accesos.map(([t, icono, accion]) => `<button onclick="${accion}"><i>${APUNTAR_ICONOS[icono]}</i><span>${t}</span></button>`).join('')}</div>
        <button class="m-enlace apuntar-todos" onclick="closeModal();window._dayPrefillDate=apuntarFechaBase;openCommandPalette('create');window._dayPrefillDate=apuntarFechaBase">todos los tipos.</button>
        ${apuntesRecientes.length ? `<button class="m-enlace apuntar-todos" onclick="openApuntesRecientes()">lo último que apuntaste.</button>` : ''}
        <button class="m-enlace apuntar-todos" onclick="apuntarVerAyuda()">cómo escribir.</button>
    `;
}

function openApuntar(fecha) {
    apuntarFechaBase = fecha || null;
    const borrador = apuntarLeerBorrador();
    apuntarElegidos = {};
    apuntarItems = [];
    document.getElementById('calentar-apuntar')?.remove();
    openSheet({ content: apuntarHtml(fecha, borrador), mode: 'apuntar' });
    // Lo último apuntado ya no se enseña solo al acabar de subir la hoja: al aparecer, la hoja crecía y se recortaba
    // (un tirón en cada apertura). Ahora es un enlace, y la hoja tiene su altura desde el primer fotograma.
    if (borrador) pintarVistaApunteYa();
    enfocarSiTeclado(() => document.getElementById('apuntar-texto'));
}

// Crea una cosa. Devuelve { aviso, hecho } o { error }.
function apuntarCrear(texto, r, tipo) {
    const fallo = apuntarValidar(texto, r);
    if (fallo) return { error: fallo };
    if (apuntarTituloDe(r, tipo) !== r.titulo) r = { ...r, titulo: apuntarTituloDe(r, tipo) };
    const id = p => `${p}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const conector = (op, prefijo) => {
        const ref = id(prefijo);
        const l = aplicarOpSegura(op, ref);
        if (!l || l.origen === 'fallido') return { error: 'no se pudo apuntar' };
        registrarLineaConector(l, 'apuntar');
        return { aviso: l.resumen.charAt(0).toUpperCase() + l.resumen.slice(1), hecho: { tipo: 'conector', ref } };
    };
    if (tipo === 'gasto') {
        if (!(r.importe > 0)) return { error: 'falta el importe' };
        const ultima = [...(financePro.transactions || [])].reverse().find(t => t.manual && t.account)?.account;
        const cuenta = r.cuenta === 'efectivo' && FINANCE_PRO_ACCOUNT_KEYS.includes('efectivo') ? 'efectivo' : FINANCE_PRO_ACCOUNT_KEYS.includes(ultima) ? ultima : FINANCE_PRO_ACCOUNT_KEYS.includes('bancos') ? 'bancos' : FINANCE_PRO_ACCOUNT_KEYS[0];
        const txId = id('ptx_q');
        financePro.transactions.push({ id: txId, date: r.fechaDicha ? r.fecha : todayISO(), hora: financeProHoraAhora(r.fechaDicha ? r.fecha : todayISO()), account: cuenta, type: r.ingreso ? 'income' : 'expense', amount: r.importe, note: r.titulo || undefined, category: r.categoria || undefined, needsReview: !r.categoria, manual: true });
        return { aviso: `${r.ingreso ? 'Ingreso' : 'Gasto'} de ${financeMoney(r.importe)} en ${financePro.accounts[cuenta]?.name || cuenta}${r.categoria ? '' : '. Ponle categoría en Finanzas'}`, hecho: { tipo: 'gasto', txId } };
    }
    if (tipo === 'compra') {
        const lista = compraListaActual();
        const cosas = (r.titulo || texto).split(/\n|,(?!\d)|\s+y\s+/).map(x => x.trim()).filter(Boolean);
        cosas.forEach(c => compraAnadir(c, true));
        return { aviso: `A la compra: ${cosas.join(', ').toLowerCase()}`, hecho: { tipo: 'compra', listaId: lista.id, textos: cosas.map(c => compraInterpretar(c).texto) } };
    }
    if (tipo === 'nota') {
        const hoy = todayISO();
        let nota = notes.find(x => x.date === hoy);
        if (!nota) { nota = { id: 'note_' + Date.now(), date: hoy, content: '', createdAt: new Date().toISOString() }; notes.push(nota); }
        const anadido = (r.nota ? texto.replace(/^\s*(?:(?:nota|idea|apunte|apuntar que)\s*:|nota\s)\s*/i, '') : texto).trim();
        nota.content = [nota.content, anadido].filter(Boolean).join('\n\n');
        return { aviso: 'A la nota de hoy', hecho: { tipo: 'nota', notaId: nota.id, texto: anadido } };
    }
    if (tipo === 'cumple') {
        if (!r.titulo) return { error: 'falta de quién es' };
        const nace = apuntarNacimiento(r) || `2000-${r.fecha.slice(5)}`;
        return conector({ tipo: 'entrada_crear', entryType: 'birthday', datos: { title: r.titulo, firstName: r.titulo, lastName: '', birthDate: nace, date: nace, sinAnio: !apuntarNacimiento(r) || undefined, tags: [] } }, 'ap_cumple');
    }
    if (tipo === 'examen' || tipo === 'trabajo') {
        const asig = r.asignatura || apuntarAsignatura(r.titulo);
        if (!asig) return { error: 'no encuentro la asignatura' };
        const lista = tipo === 'examen' ? 'exams' : 'assignments';
        const titulo = tipo === 'examen' ? (r.estudio?.clase && r.estudio.clase !== 'examen' ? 'Examen ' + r.estudio.clase : 'Examen') : (r.titulo && apuntarNorm(r.titulo) !== apuntarNorm(asig.name) ? r.titulo : 'Entrega');
        return conector({ tipo: 'estudio_crear', subjectId: asig.id, lista, item: { title: titulo, date: r.fecha, time: r.hora || '' } }, 'ap_est');
    }
    if (tipo === 'recurrente') {
        if (!r.titulo) return { error: 'falta qué hacer' };
        if (r.sinRepetir && !r.recurrencia) return { error: `«${r.sinRepetir}» no se puede repetir` };
        const rc = r.recurrencia || { frecuencia: 'diaria' };
        const datos = { texto: r.titulo, frecuencia: rc.frecuencia };
        if (rc.frecuencia === 'semanal') datos.diasSemana = (rc.dias || []).map(d => APUNTAR_DIAS.indexOf(d)).filter(x => x >= 0);
        if (rc.frecuencia === 'mensual') datos.diaMes = rc.diaMes;
        if (rc.frecuencia === 'intervalo') { datos.intervaloDias = Math.max(2, rc.cada || 2); datos.intervaloInicio = r.fechaDicha ? r.fecha : todayISO(); }
        if (r.hora) datos.hora = r.hora;
        return conector({ tipo: 'tarea_recurrente', accion: 'crear', datos }, 'ap_rec');
    }
    if (tipo === 'clase') {
        const dias = r.recurrencia?.dias || [];
        if (!dias.length || !r.hora) return { error: !dias.length ? 'faltan los días' : 'falta la hora' };
        const res = dias.map(d => conector({ tipo: 'clase', accion: 'anadir', dia: APUNTAR_DIA_CLAVE[d], hora: r.hora, texto: r.titulo }, 'ap_clase'));
        const bien = res.filter(x => !x.error);
        if (!bien.length) return { error: 'ya estaba en el horario' };
        return { aviso: `Clase de ${r.titulo.toLowerCase()} ${apuntarRecurrenciaTexto(r.recurrencia)} a las ${r.hora}`, hecho: { tipo: 'conector', refs: bien.map(x => x.hecho.ref) } };
    }
    if (APUNTAR_OCIO[tipo]) {
        if (!r.titulo) return { error: 'falta el título' };
        const hoy = todayISO();
        const entryType = APUNTAR_OCIO[tipo];
        // 3.4: si ya está en Ocio («viendo serie The Office» con la serie ya apuntada), se pone en marcha en vez de repetirla.
        const plano = t => stripAccents(String(t || '').toLowerCase()).replace(/[^a-z0-9]+/g, ' ').trim();
        const ya = entries.find(e => e.type === entryType && plano(e.title) === plano(r.titulo));
        if (ya && entryType !== 'movie') {
            const enMarcha = { book: 'Leyendo', series: 'Viendo', game: 'Jugando' }[entryType];
            return conector({ tipo: 'ocio', id: ya.id, entryType, titulo: ya.title, datos: { status: enMarcha, endDate: '', ...(ya.startDate ? {} : { startDate: hoy, date: hoy }) } }, 'ap_ocio');
        }
        const datos = entryType === 'movie' ? { date: hoy, rating: 0, notes: '' } : { status: { book: 'Leyendo', series: 'Viendo', game: 'Jugando' }[entryType], startDate: hoy, date: hoy, endDate: '', rating: 0 };
        return conector({ tipo: 'ocio', entryType, titulo: r.titulo, datos }, 'ap_ocio');
    }
    if (tipo === 'viaje') {
        if (!r.titulo) return { error: 'falta el destino' };
        const destino = r.titulo;
        return conector({ tipo: 'entrada_crear', entryType: 'travel', datos: { title: 'Viaje a ' + destino, destination: destino, startDate: r.fecha, endDate: r.fechaFin || r.fecha, date: r.fecha, tags: [] } }, 'ap_viaje');
    }
    if (!r.titulo) return { error: 'falta qué es' };
    const dias = Math.round((new Date(r.fecha + 'T12:00:00') - new Date(currentPlannerDayKey() + 'T12:00:00')) / 864e5);
    // «entregar el informe antes del viernes»: sin día, con el viernes de fecha límite.
    if (tipo === 'tarea' && r.limite && r.fechaDicha) {
        const tareaId = id('backlog');
        dayPlanner.backlog.unshift(plazoPoner({ id: tareaId, title: r.lugar ? `${r.titulo} en ${r.lugar}` : r.titulo, notes: '', done: false }, r.fecha, r.hora));
        return { aviso: `Tarea sin día, fecha límite ${apuntarFechaTexto(r.fecha)}${r.hora ? ' a las ' + r.hora : ''}`, hecho: { tipo: 'tarea', tareaId } };
    }
    if (tipo === 'tarea' && dias >= 0) {
        const tareaId = id('planner');
        // Más allá de pasado mañana va al día que toca, como las entregas de Estudios (antes se creaba un evento).
        const lista = dias <= 2 ? plannerItemsForOffset(dias) : (dayPlanner.days[r.fecha] = Array.isArray(dayPlanner.days[r.fecha]) ? dayPlanner.days[r.fecha] : []);
        // La tarea no tiene campo de lugar: va en el título («Echar gasolina en PV»). Antes se perdía (05-11).
        lista.push({ id: tareaId, time: r.hora, title: r.lugar ? `${r.titulo} en ${r.lugar}` : r.titulo, notes: r.sinRepetir || '', done: false });
        return { aviso: `Tarea para ${apuntarFechaTexto(r.fecha)}${r.hora ? ' a las ' + r.hora : ''}`, hecho: { tipo: 'tarea', tareaId } };
    }
    const eventoId = id('evt');
    const eventType = r.eventoTipo || (r.estudio ? 'estudios' : 'otro');
    entries.push({ id: eventoId, type: 'event', categoryId: getCategoryIdForType('event'), tags: [], eventType, title: r.titulo, date: r.fecha, time: r.hora, place: r.lugar || '', notes: [r.horaFin ? `hasta las ${r.horaFin}` : '', r.sinRepetir].filter(Boolean).join(', ') });
    filteredEntries = [...entries];
    const cuandoTxt = apuntarFechaTexto(r.fecha);
    return { aviso: `Evento ${/^(hoy|mañana|pasado mañana|ayer)$/.test(cuandoTxt) ? '' : 'el '}${cuandoTxt}${r.hora ? ' a las ' + r.hora : ''}`, hecho: { tipo: 'evento', eventoId } };
}

let apuntarGuardando = false;
async function guardarApunte() {
    // Dos toques o dos intro seguidos creaban dos copias antes de terminar el primer guardado (auditoría M-01).
    if (apuntarGuardando) return;
    const textoEl = document.getElementById('apuntar-texto');
    if (!textoEl?.value.trim()) { showToast('Escribe qué quieres apuntar', true); return; }
    // «busca: cena» también vale aquí, como en la barra del ordenador.
    if (/^\s*busca(?:r|me)?\s*:/i.test(textoEl.value)) { const q = textoEl.value.replace(/^[^:]*:\s*/, ''); apuntarDescartarBorrador(); openBuscar(q); return; }
    apuntarGuardando = true;
    try { await guardarApunteYa(textoEl); } finally { apuntarGuardando = false; }
}
async function guardarApunteYa(textoEl) {
    apuntarAnalizar();
    const hechos = [], fallos = [];
    apuntarItems.forEach((it, k) => {
        const tipo = apuntarTipo(it.r, apuntarElegidos[k]);
        const res = apuntarCrear(it.texto, it.r, tipo);
        if (res.error) { fallos.push(`«${it.texto}»: ${res.error}`); return; }
        apuntarRegistrar(it.texto, tipo, res.aviso, res.hecho);
        apuntarRecordarTipo(it.r, apuntarElegidos[k]);
        hechos.push({ tipo, aviso: res.aviso });
    });
    if (!hechos.length) { showToast(fallos[0] ? fallos[0].charAt(0).toUpperCase() + fallos[0].slice(1) : 'No he podido apuntarlo', true); return; }
    clearTimeout(apuntarBorradorTemporizador);
    try { localStorage.setItem(APUNTAR_AYUDA_CLAVE, '1'); } catch (_) { /* sin almacenamiento */ }
    closeModal();
    invalidarCachesDerivadas();
    // Repinta al acabar de cerrarse la hoja, no durante la animación (auditoría M-03).
    repintarTrasModal();
    haptico(fallos.length ? 'aviso' : 'exito');
    if (hechos.length === 1 && !fallos.length) showToast(hechos[0].aviso);
    else showToast(`${hechos.length} ${hechos.length === 1 ? 'cosa apuntada' : 'cosas apuntadas'}: ${hechos.map(h => (APUNTAR_TIPO_NOMBRE[h.tipo] || h.tipo)).join(', ')}${fallos.length ? `. Sin apuntar: ${fallos.join('; ')}` : '.'}`, !!fallos.length);
    // El borrador se quita cuando el guardado ha ido bien: si falla, sigue para recuperarlo (auditoría M-02).
    try {
        await saveData();
        try { localStorage.removeItem(apuntarClaveBorrador()); } catch (_) { /* sin almacenamiento */ }
    } catch (e) { console.error(e); showToast('No se pudo guardar en la nube: lo escrito sigue en apuntar.', true); }
}

// ---- registro de lo apuntado: revisar, deshacer o cambiar de tipo ----
const APUNTES_MAX = 40;
const APUNTAR_TIPO_NOMBRE = { tarea: 'tarea', evento: 'evento', gasto: 'gasto', compra: 'compra', nota: 'nota', cumple: 'cumpleaños', examen: 'examen', trabajo: 'entrega', recurrente: 'tarea que se repite', clase: 'clase', viaje: 'viaje', libro: 'libro', serie: 'serie', peli: 'película', juego: 'videojuego' };

function apuntarRegistrar(texto, tipo, resumen, deshacer) {
    apuntesRecientes = [{ id: 'apn_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), cuando: new Date().toISOString(), texto: String(texto || '').trim(), tipo, resumen, deshacer }, ...apuntesRecientes].slice(0, APUNTES_MAX);
}

function apuntarFilaRegistro(a) {
    const cuando = new Date(a.cuando);
    const hoy = isoLocal(cuando) === todayISO();
    return `<div class="apuntar-reg">
        <div class="apuntar-reg-txt"><b>${escapeHtml(a.texto)}</b><small>${escapeHtml(APUNTAR_TIPO_NOMBRE[a.tipo] || a.tipo)}, ${hoy ? cuando.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) : cuando.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}${a.deshecho ? ', deshecho' : ''}</small></div>
        ${a.deshecho ? '' : `<button class="profe-chip" onclick="cambiarApunte('${a.id}')" title="Deshacerlo y volver a escribirlo">cambiar.</button><button class="profe-chip" onclick="deshacerApunte('${a.id}')">deshacer.</button>`}
    </div>`;
}

function openApuntesRecientes() {
    showModal(`
        <div class="modal-title">lo que has apuntado.</div>
        <p class="finance-modal-note" style="margin-top:0">Lo último que apuntaste con el + o el rayo, en cualquier dispositivo. <b>deshacer.</b> lo borra de donde se guardó; <b>cambiar.</b> lo borra y te lo deja escrito para elegir otro tipo.</p>
        ${apuntesRecientes.map(apuntarFilaRegistro).join('') || '<div class="finance-empty-line">Nada todavía.</div>'}
    `);
}

// Quita lo que creó el apunte. Devuelve false si ya no existe.
function apuntarQuitar(dh) {
    if (!dh) return false;
    if (dh.tipo === 'tarea') {
        resetDayPlannerIfNeeded();
        let ok = false;
        Object.keys(dayPlanner.days || {}).forEach(k => { const antes = (dayPlanner.days[k] || []).length; dayPlanner.days[k] = (dayPlanner.days[k] || []).filter(i => i.id !== dh.tareaId); ok = ok || dayPlanner.days[k].length !== antes; });
        const enBacklog = (dayPlanner.backlog || []).length;
        dayPlanner.backlog = (dayPlanner.backlog || []).filter(i => i.id !== dh.tareaId);
        return ok || dayPlanner.backlog.length !== enBacklog;
    }
    if (dh.tipo === 'evento') {
        const antes = entries.length;
        entries = entries.filter(e => e.id !== dh.eventoId);
        filteredEntries = [...entries];
        return entries.length !== antes;
    }
    if (dh.tipo === 'gasto') {
        const antes = financePro.transactions.length;
        financePro.transactions = financePro.transactions.filter(t => t.id !== dh.txId);
        return financePro.transactions.length !== antes;
    }
    if (dh.tipo === 'compra') {
        const l = datosCompra().listas.find(x => x.id === dh.listaId);
        if (!l) return false;
        const fuera = new Set((dh.textos || []).map(t => t.toLowerCase()));
        const antes = l.items.length;
        l.items = l.items.filter(i => i.hecho || !fuera.has(i.texto.toLowerCase()));
        return l.items.length !== antes;
    }
    if (dh.tipo === 'nota') {
        const n = notes.find(x => x.id === dh.notaId);
        if (!n || !dh.texto) return false;
        const i = n.content.lastIndexOf(dh.texto);
        if (i < 0) return false;
        n.content = (n.content.slice(0, i) + n.content.slice(i + dh.texto.length)).replace(/\n{3,}/g, '\n\n').trim();
        return true;
    }
    return false;
}

async function deshacerApunte(id) {
    const a = apuntesRecientes.find(x => x.id === id);
    if (!a || a.deshecho) return;
    if (a.deshacer?.tipo === 'conector') {
        for (const ref of (a.deshacer.refs || [a.deshacer.ref])) await deshacerConector(ref, true);
        a.deshecho = true;
        closeModal();
        render();
        return;
    }
    const ok = apuntarQuitar(a.deshacer);
    a.deshecho = true;
    invalidarCachesDerivadas();
    closeModal();
    render();
    showToast(ok ? 'Deshecho' : 'Ya no estaba: lo habrías borrado o cambiado antes');
    try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
}

async function cambiarApunte(id) {
    const a = apuntesRecientes.find(x => x.id === id);
    if (!a || a.deshecho) return;
    if (a.deshacer?.tipo === 'conector') { for (const ref of (a.deshacer.refs || [a.deshacer.ref])) await deshacerConector(ref, true); }
    else apuntarQuitar(a.deshacer);
    a.deshecho = true;
    invalidarCachesDerivadas();
    render();
    openApuntar();
    const t = document.getElementById('apuntar-texto');
    if (t) { t.value = a.texto; pintarVistaApunte(); }
    saveData().catch(e => console.error(e));
}

const APUNTAR_ICONOS = {
    cumple: '<svg viewBox="0 0 100 100" fill="currentColor"><path d="M46 6h8l4 12a8 8 0 1 1-16 0z"/><rect x="44" y="30" width="12" height="18" rx="3"/><path d="M12 54a8 8 0 0 1 8-8h60a8 8 0 0 1 8 8v12c-6 0-8 6-13 6s-7-6-13-6-8 6-13 6-7-6-13-6-8 6-13 6-7-6-12-6z"/><path d="M12 74c6 0 8 6 13 6s7-6 13-6 8 6 13 6 7-6 13-6 8 6 13 6 7-6 11-6v20H12z"/></svg>',
    examen: '<svg viewBox="0 0 100 100" fill="currentColor" fill-rule="evenodd"><path d="M20 6h60a8 8 0 0 1 8 8v72a8 8 0 0 1-8 8H20a8 8 0 0 1-8-8V14a8 8 0 0 1 8-8zm8 18v10h44V24zm0 20v10h28V44zm6 34 24-24 8 8-24 24-14 2z"/></svg>',
    tarea: '<svg viewBox="0 0 100 100" fill="currentColor"><circle cx="17" cy="22" r="9"/><rect x="34" y="16" width="58" height="12" rx="6"/><circle cx="17" cy="50" r="9"/><rect x="34" y="44" width="46" height="12" rx="6"/><circle cx="17" cy="78" r="9"/><rect x="34" y="72" width="52" height="12" rx="6"/></svg>',
    evento: '<svg viewBox="0 0 100 100" fill="currentColor" fill-rule="evenodd"><path d="M24 8h12v10h28V8h12v10h6a10 10 0 0 1 10 10v54a10 10 0 0 1-10 10H18A10 10 0 0 1 8 82V28a10 10 0 0 1 10-10h6zM20 40v40h60V40z"/><rect x="30" y="50" width="16" height="16" rx="4"/></svg>',
    gasto: '<svg viewBox="0 0 100 100" fill="currentColor" fill-rule="evenodd"><path d="M50 6a44 44 0 1 1 0 88 44 44 0 0 1 0-88zM30 38v11h40V38zm0 16v11h40V54z"/></svg>',
    nota: '<svg viewBox="0 0 100 100" fill="currentColor" fill-rule="evenodd"><path d="M18 6h48l22 22v56a10 10 0 0 1-10 10H18A10 10 0 0 1 8 84V16A10 10 0 0 1 18 6zm6 40v10h52V46zm0 20v10h40V66zM60 10v24h24z"/></svg>',
    compra: '<svg viewBox="0 0 100 100" fill="currentColor"><path d="M6 12h16l12 50h48l10-36H32l-3-14z"/><circle cx="40" cy="82" r="8"/><circle cx="76" cy="82" r="8"/></svg>',
    rutina: '<svg viewBox="0 0 100 100" fill="currentColor" fill-rule="evenodd"><path d="M50 6a44 44 0 1 1 0 88 44 44 0 0 1 0-88zm0 14a30 30 0 1 0 0 60 30 30 0 0 0 0-60z"/><circle cx="50" cy="50" r="12"/></svg>',
    ocio: '<svg viewBox="0 0 100 100" fill="currentColor"><path d="M10 14h34a10 10 0 0 1 10 10v66a8 8 0 0 0-8-8H10zM90 14H62a8 8 0 0 0-8 8v68a8 8 0 0 1 8-8h28z"/></svg>',
    viaje: '<svg viewBox="0 0 100 100" fill="currentColor"><path d="M50 4l10 34 32 14v10L58 52 54 80l10 8v8L50 90l-14 6v-8l10-8-4-28-34 10V52l32-14z"/></svg>',
};

// ---- lo que se comparte desde otra app en Android (28-12) ----
// El service worker lo deja en «#recibir&…». Se quita de la dirección y espera aquí por si antes hay que entrar en la
// cuenta. Se abre como borrador: nada se crea hasta pulsar «apuntar.».
function apuntarTextoRecibido(p) {
    const [titulo, texto, enlace] = ['title', 'text', 'url'].map(k => (p.get(k) || '').trim());
    const cuerpo = [texto, enlace && !texto.includes(enlace) ? enlace : ''].filter(Boolean).join(' ');
    // Muchas apps repiten el título al principio del texto.
    return (titulo && !cuerpo.includes(titulo) ? `${titulo} ${cuerpo}` : cuerpo || titulo).trim().slice(0, 4000);
}
if (typeof location !== 'undefined' && String(location.hash || '').startsWith('#recibir&')) {
    const recibido = apuntarTextoRecibido(new URLSearchParams(location.hash.slice(9)));
    history.replaceState(history.state, '', location.pathname + location.search);
    try { if (recibido) localStorage.setItem('bitacora-recibido', JSON.stringify({ texto: recibido, cuando: Date.now() })); } catch (e) { /* sin almacenamiento */ }
}
function apuntarRecibido(intentos = 0) {
    let r = null;
    try { r = JSON.parse(localStorage.getItem('bitacora-recibido') || 'null'); } catch (e) { return; }
    if (!r?.texto) return;
    if (modalEnPantalla() && intentos < 120) { setTimeout(() => apuntarRecibido(intentos + 1), 1000); return; }
    try {
        localStorage.removeItem('bitacora-recibido');
        if (Date.now() - r.cuando > 864e5) return;
        const antes = apuntarLeerBorrador();
        localStorage.setItem(apuntarClaveBorrador(), JSON.stringify({ texto: antes && !antes.includes(r.texto) ? `${antes}\n${r.texto}` : r.texto, actualizado: Date.now() }));
    } catch (e) { return; }
    openApuntar();
}
