import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

const raiz = new URL('..', import.meta.url).pathname.replace(/^\/(?:([A-Za-z]:))/, '$1');
const carpetaJs = join(raiz, 'js');
// Los de js/bajo-demanda no van en index.html (se cargan al abrirlos, cargarBajoDemanda en nucleo.js), pero se
// revisan igual: sintaxis y nombres repetidos con el resto.
const archivosJs = [...readdirSync(carpetaJs).filter(f => f.endsWith('.js')), ...readdirSync(join(carpetaJs, 'bajo-demanda')).filter(f => f.endsWith('.js')).map(f => 'bajo-demanda/' + f)].sort();
const fallos = [];

for (const archivo of archivosJs) {
    const ruta = join(carpetaJs, archivo);
    const resultado = spawnSync(process.execPath, ['--check', ruta], { encoding: 'utf8' });
    if (resultado.status !== 0) fallos.push(`sintaxis en js/${archivo}: ${(resultado.stderr || resultado.stdout).trim()}`);
}

function sinLiterales(codigo) {
    let salida = '', estado = 'codigo';
    for (let i = 0; i < codigo.length; i++) {
        const c = codigo[i], n = codigo[i + 1];
        if (estado === 'codigo') {
            if (c === '/' && n === '/') { salida += '  '; i++; estado = 'linea'; }
            else if (c === '/' && n === '*') { salida += '  '; i++; estado = 'bloque'; }
            else if (c === "'" || c === '"' || c === '`') { salida += ' '; estado = c; }
            else salida += c;
        } else if (estado === 'linea') {
            salida += c === '\n' ? '\n' : ' ';
            if (c === '\n') estado = 'codigo';
        } else if (estado === 'bloque') {
            if (c === '*' && n === '/') { salida += '  '; i++; estado = 'codigo'; }
            else salida += c === '\n' ? '\n' : ' ';
        } else {
            if (c === '\\') { salida += '  '; i++; }
            else if (c === estado) { salida += ' '; estado = 'codigo'; }
            else salida += c === '\n' ? '\n' : ' ';
        }
    }
    return salida;
}

const globales = new Map();
for (const archivo of archivosJs) {
    const lineas = sinLiterales(readFileSync(join(carpetaJs, archivo), 'utf8')).split(/\r?\n/);
    let profundidad = 0;
    for (let i = 0; i < lineas.length; i++) {
        const linea = lineas[i];
        if (profundidad === 0) {
            const declaracion = linea.match(/^\s*(?:async\s+)?(?:function|class)\s+([A-Za-z_$][\w$]*)/);
            if (declaracion) registrar(declaracion[1], archivo, i + 1);
            const variable = linea.match(/^\s*(?:let|const)\s+(.+)/);
            if (variable) {
                let texto = variable[1];
                let anidado = balanceDeclaracion(texto);
                while ((anidado > 0 || !texto.includes(';')) && i + 1 < lineas.length) {
                    const siguiente = lineas[++i].trim();
                    texto += ' ' + siguiente;
                    anidado += balanceDeclaracion(siguiente);
                }
                nombresDeclaracion(texto).forEach(nombre => registrar(nombre, archivo, i + 1));
            }
        }
        profundidad += (linea.match(/{/g) || []).length - (linea.match(/}/g) || []).length;
    }
}

function balanceDeclaracion(texto) {
    return (texto.match(/[({\[]/g) || []).length - (texto.match(/[)}\]]/g) || []).length;
}

function nombresDeclaracion(texto) {
    const nombres = [];
    let inicio = 0, anidado = 0;
    for (let i = 0; i <= texto.length; i++) {
        const c = texto[i];
        if (c === '(' || c === '[' || c === '{') anidado++;
        else if (c === ')' || c === ']' || c === '}') anidado--;
        if ((c === ',' && anidado === 0) || i === texto.length) {
            const nombre = texto.slice(inicio, i).trim().match(/^([A-Za-z_$][\w$]*)/);
            if (nombre) nombres.push(nombre[1]);
            inicio = i + 1;
        }
    }
    return nombres;
}

function registrar(nombre, archivo, linea) {
    const lugares = globales.get(nombre) || [];
    lugares.push(`js/${archivo}:${linea}`);
    globales.set(nombre, lugares);
}

for (const [nombre, lugares] of globales) {
    const archivos = new Set(lugares.map(l => l.split(':')[0]));
    if (archivos.size > 1) fallos.push(`global repetido ${nombre}: ${lugares.join(', ')}`);
}

const html = readFileSync(join(raiz, 'app', 'index.html'), 'utf8');
// Solo los .js y .css propios: iconos, manifiesto e imágenes llevan su propia versión.
const versiones = [...html.matchAll(/(?:src|href)="(?:js\/[^"?]+\.js|styles\.css|css\/[^"?]+\.css)\?v=([^"'&\s>]+)/g)].map(m => m[1]);
// La pantalla de presentar comparte presentar-nucleo.js con la app: con versiones distintas podrían no entenderse.
for (const f of ['p/index.html', 'p/m/index.html']) for (const v of [...readFileSync(join(raiz, f), 'utf8').matchAll(/\?v=(\d{8}-\w+)/g)].map(m => m[1])) if (v !== versiones[0]) fallos.push(`${f} lleva ?v=${v} y la app ${versiones[0]}`);
if (new Set(versiones).size > 1) fallos.push(`valores ?v= distintos en index.html: ${[...new Set(versiones)].join(', ')}`);

// El service worker sirve su copia de cada ?v=: sin subirlo, lo nuevo no llega a quien ya tiene la app (pasó con cuatro commits seguidos).
const git = (...args) => spawnSync('git', ['-C', raiz, ...args], { encoding: 'utf8' });
const cambiados = git('diff', '--name-only', 'origin/main', '--', 'js', 'styles.css', 'css').stdout.trim();
const versionSubida = (git('show', 'origin/main:app/index.html').stdout ? git('show', 'origin/main:app/index.html') : git('show', 'origin/main:index.html')).stdout.match(/styles\.css\?v=([^"'&\s>]+)/)?.[1];
// Un «:has(...) > *» se revisa entero en cada cambio de la página: uno solo costaba 130 ms por cambio, en cualquier pantalla (28-12).
for (const f of ['styles.css', ...git('ls-files', 'css').stdout.trim().split('\n').filter(x => x.endsWith('.css'))]) {
    const css = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    // Una llave de más anula sin avisar la regla siguiente (pasó en comun.css, 29-12).
    let nivel = 0; const limpio = css.replace(/"[^"\n]*"|'[^'\n]*'/g, '""');
    for (const c of limpio) { if (c === '{') nivel++; else if (c === '}' && --nivel < 0) break; }
    if (nivel) fallos.push(`${f}: las llaves no cuadran (${nivel < 0 ? 'sobra una de cierre' : 'falta cerrar'})`);
    for (const trozo of css.split('{')) {
        const sel = trozo.slice(Math.max(trozo.lastIndexOf('}'), trozo.lastIndexOf(';')) + 1).trim();
        if (sel.includes(':has(') && (sel.endsWith('> *') || /> :not\([^()]*\)$/.test(sel))) fallos.push(`${f}: «${sel.slice(0, 90)}» acaba en cualquier elemento después de :has(); usa una clase`);
    }
}
if (cambiados && versionSubida === versiones[0]) fallos.push(`hay cambios en js/ o styles.css sin subir ?v= en index.html (sigue en ${versionSubida})`);

// Conserva `/` como separador lógico: una barra invertida es parte del nombre en POSIX y hacía que macOS considerase
// inexistentes todos los scripts aunque estuvieran versionados. Para acceder al disco, reparte los segmentos con join.
const enlazados = [...html.matchAll(/<script\b[^>]*\bsrc=["'](js\/[^"'?]+\.js)(?:\?[^"']*)?["'][^>]*>/gi)].map(m => m[1].replaceAll('\\', '/'));
for (const src of enlazados) if (!existsSync(join(raiz, ...src.split('/')))) fallos.push(`script enlazado inexistente: ${src}`);
// La portada (index.html de la raíz) carga los suyos aparte: landing.js solo hace falta allí.
const htmlPortada = readFileSync(join(raiz, 'index.html'), 'utf8');
const enlazadosPortada = [...htmlPortada.matchAll(/<script\b[^>]*\bsrc=["'](js\/[^"'?]+\.js)(?:\?[^"']*)?["'][^>]*>/gi)].map(m => m[1]);
const conjuntoEnlazados = new Set([...enlazados, ...enlazadosPortada].map(src => src.toLowerCase()));
const swTexto = readFileSync(join(raiz, 'service-worker.js'), 'utf8');
const nucleoTexto = readFileSync(join(carpetaJs, 'nucleo.js'), 'utf8');
for (const archivo of archivosJs.filter(a => a.startsWith('bajo-demanda/'))) {
    const nombre = archivo.slice(13, -3);
    if (!swTexto.includes(`'${nombre}'`)) fallos.push(`js/${archivo} no está en BAJO_DEMANDA de service-worker.js (sin conexión fallaría)`);
    if (!nucleoTexto.includes(`'${nombre}'`)) fallos.push(`js/${archivo} no está en BAJO_DEMANDA de nucleo.js`);
}
for (const archivo of archivosJs) if (!archivo.startsWith('bajo-demanda/') && !conjuntoEnlazados.has(`js/${archivo}`.toLowerCase())) fallos.push(`js/${archivo} no está enlazado en index.html`);

// Las tandas, a la vez: una detrás de otra tardaban el doble. Finanzas del iPhone usa este mismo código (MotorFinanzas):
// si un cambio aquí rompe la app nativa, se ve antes de subir.
const TANDAS = [['los recibos y el modo cocina', ['recibos.mjs', 'cocina.mjs']], ['Finanzas', ['finanzas.mjs', 'libro-inversion.mjs']], ['los objetivos', ['objetivos.mjs', 'objetivos-ios.mjs']], ['el dinero de cada plan', ['dinero-plan.mjs']], ['Finanzas del iPhone', ['finanzas-ios.mjs']], ['apuntar', ['apuntar.mjs', 'apuntar-p0.mjs']],
    ['los archivos del conector', ['conector-archivos.mjs', 'letra.mjs', 'cv-fiel.mjs']], ['sincronizar', ['sincronizar.mjs', 'concurrencia-ios.mjs']], ['calendario', ['calendario.mjs', 'eventos-repetidos.mjs', 'calendario-ics.mjs', 'calendario-tareas.mjs']], ['el planificador y las notas', ['planificador.mjs']], ['la papelera', ['papelera.mjs', 'importar-tareas.mjs', 'recibir.mjs']], ['el conector', readdirSync(join(raiz, 'pruebas')).filter(f => /^conector-.*\.mjs$/.test(f))], ['lo que se publica y el alta', ['publicado.mjs', 'alta.mjs', 'acceso.mjs', 'profesorado-alumnos.mjs', 'nota-necesaria.mjs', 'calendario-escolar.mjs', 'paginas.mjs', 'extracto.mjs']], ['la copia cifrada', ['copia-externa.mjs']], ['viajes, despensa, tu gente y el anuario', ['viaje-antes.mjs', 'despensa-dia.mjs', 'gente.mjs', 'gente-ios.mjs', 'anuario.mjs']]];
await Promise.all(TANDAS.map(([nombre, archivos]) => new Promise(ok => {
    let salida = '';
    const p = spawn(process.execPath, ['--test', ...archivos.map(a => join(raiz, 'pruebas', a))]);
    p.stdout.on('data', d => { salida += d; });
    p.stderr.on('data', d => { salida += d; });
    p.on('close', codigo => { if (codigo !== 0) fallos.push(`las pruebas de ${nombre} no pasan (node --test ${archivos.map(a => 'pruebas/' + a).join(' ')}):\n${salida.trim().slice(-1500)}`); ok(); });
})));

// Con la política de seguridad en una etiqueta meta, Chrome no se adelanta a pedir los scripts: sin defer bajan de uno en uno.
for (const m of html.matchAll(/<script\b[^>]*\bsrc=[^>]*>/g)) if (!/\b(defer|async)\b/.test(m[0])) fallos.push(`script sin defer en app/index.html: ${m[0].slice(0, 90)}`);
// Un PDF de otra persona no puede ejecutar código (CVE-2024-4367).
for (const archivo of archivosJs) for (const m of readFileSync(join(carpetaJs, archivo), 'utf8').matchAll(/getDocument\([^)]*\)/g)) if (!m[0].includes('isEvalSupported: false')) fallos.push(`js/${archivo}: getDocument sin isEvalSupported: false`);

// La guía (js/bajo-demanda/guia.js) y las novedades (NOVEDADES en landing.js) se actualizan a mano y se quedaban atrás.
// No es un fallo (un arreglo pequeño no cambia la guía), solo un aviso con la sección que quizá toque revisar.
const SECCION_GUIA = {
    'listas.js': 'resumen', 'resumen.js': 'resumen', 'planificador.js': 'planificador', 'calendario.js': 'home', 'compra.js': 'compra',
    'notas-objetivos.js': 'notas y objetivos', 'objetivos.js': 'objetivos', 'metodo.js': 'objetivos', 'eventos.js': 'eventos', 'finanzas.js': 'finanzas',
    'finanzas-pro.js': 'finanzas', 'finanzas-resumen.js': 'finanzas', 'finanzas-salud.js': 'finanzas', 'presupuesto.js': 'finanzas',
    'suscripciones.js': 'finanzas', 'inversion.js': 'finanzas', 'libro-inversion.js': 'finanzas', 'trabajo-estudios.js': 'trabajo y estudios', 'agenda-laboral.js': 'trabajo',
    'cv.js': 'trabajo', 'universidad.js': 'universidad', 'estudiar.js': 'estudiar', 'test.js': 'estudiar', 'profesorado.js': 'profesorado',
    'profesorado-aula.js': 'profesorado', 'documentos.js': 'documentos', 'proyecto.js': 'proyectos', 'enlaces-proyectos.js': 'enlaces y proyectos',
    'ocio.js': 'ocio', 'viajes.js': 'viajes', 'actualizaciones.js': 'actualizaciones', 'coleccionables.js': 'coleccionables',
    'social.js': 'amigos', 'conexiones.js': 'conexiones', 'ajustes.js': 'ajustes', 'apuntar.js': 'crear', 'barra.js': 'crear',
};
const avisos = [];
const tocadosJs = git('diff', '--name-only', 'origin/main', '--', 'js').stdout.trim().split('\n').filter(Boolean).map(f => f.split('/').pop());
if (!tocadosJs.includes('guia.js')) {
    const secciones = [...new Set(tocadosJs.map(f => SECCION_GUIA[f]).filter(Boolean))];
    if (secciones.length) avisos.push(`cambia ${tocadosJs.filter(f => SECCION_GUIA[f]).join(', ')} y la guía no: mira si hay que tocar ${secciones.map(s => `«${s}»`).join(', ')} en GUIA (js/bajo-demanda/guia.js)`);
}
const nuevosJs = git('diff', '--name-only', '--diff-filter=A', 'origin/main', '--', 'js').stdout.trim();
if (nuevosJs && !tocadosJs.includes('landing.js')) avisos.push(`archivos nuevos en js/ (${nuevosJs.split('\n').join(', ')}) sin tocar NOVEDADES en landing.js`);
avisos.forEach(a => console.warn(`Aviso: ${a}.`));

if (fallos.length) {
    console.error(`Comprobación fallida: ${fallos.length} problema(s).`);
    fallos.forEach(f => console.error(`- ${f}`));
    process.exit(1);
}

console.log(`Comprobación correcta: ${archivosJs.length} archivos JavaScript, sintaxis, globales, versiones y enlaces revisados.`);
