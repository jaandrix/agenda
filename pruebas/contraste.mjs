// Contraste de cada texto en cada vista y tema, en ordenador y en móvil instalado, con la app real y datos inventados.
//
//    node pruebas/contraste.mjs [ordenador|movil] [--detalle]
//
// Falla si algún texto que informa baja de 4,5 (3 si es grande). Necesita Chrome o Edge (CHROME_PATH si no lo encuentra)
// y Node 22. Tarda algo más de un minuto. No se mide lo que va sobre imagen o degradado, ni lo que está oculto.
import { abrirChrome, servir } from './navegador.mjs';

const TEMAS = ['asfalto', 'papel', 'acuarela', 'pizarra', 'oliva', 'fundador'];
const VISTAS = 'calendar home planner compra habits notes events finances work studies estudiar universidad profesorado documents goals projects links culture friends travels actualizaciones transporte collectibles tags graph avisos bandeja suggestions settings'.split(' ');
// Sin medir: los días de otro mes (apagados, no se pulsan) y el centro de Conexiones (su fondo es un círculo del SVG).
const SIN_MEDIR = '.vt-interior > div:not([class]) > span, .conexiones-centro-texto';

function medir(sinMedir) {
    const lienzo = window.__lienzo ||= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    // El navegador traduce cualquier color (color-mix, oklab, srgb...) a rgba pintándolo en un punto.
    const memo = window.__colores ||= new Map();
    const rgba = c => { let v = memo.get(c); if (!v) { lienzo.clearRect(0, 0, 1, 1); lienzo.fillStyle = '#000'; lienzo.fillStyle = c; lienzo.fillRect(0, 0, 1, 1); const d = lienzo.getImageData(0, 0, 1, 1).data; memo.set(c, v = [d[0], d[1], d[2], d[3] / 255]); } return [...v]; };
    const sobre = (a, b) => [0, 1, 2].map(i => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
    const luz = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
    const contraste = (a, b) => { const x = luz(a), y = luz(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
    const hex = c => '#' + c.slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
    const raiz = document.getElementById(document.body.classList.contains('mobile-standalone') ? 'mobile-shell' : 'app');
    const salida = [], vistos = new Set(), w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
        const texto = w.currentNode.textContent.trim(), e = w.currentNode.parentElement;
        if (!texto || vistos.has(e) || e.closest('script,style,option,[inert],.m-menu-dormido,[disabled],[aria-disabled=true],[aria-hidden=true],' + sinMedir)) continue;
        vistos.add(e);
        const r = e.getBoundingClientRect(), s = getComputedStyle(e);
        if (r.width <= 1 || r.height <= 1 || s.visibility === 'hidden') continue;
        let opaco = 1, dibujo = false; const capas = [];
        for (let x = e; x; x = x.parentElement) {
            const c = getComputedStyle(x), fondo = rgba(c.backgroundColor);
            opaco *= +c.opacity;
            if (c.backgroundImage !== 'none') dibujo = true;
            capas.push(fondo);
            if (fondo[3] > .996 || dibujo) break;
        }
        // Opacidad casi nula: sale al pasar el ratón o al desplazarse.
        if (dibujo || opaco < .06) continue;
        const fondo = capas.reverse().reduce((b, c) => sobre(c, b), [255, 255, 255, 1]);
        const tinta = rgba(e instanceof SVGElement ? s.fill : s.color); tinta[3] *= opaco;
        const px = parseFloat(s.fontSize), grande = px >= 24 || (px >= 18.66 && +s.fontWeight >= 700);
        const valor = contraste(sobre(tinta, fondo), fondo);
        const clases = x => String(x.className?.baseVal ?? x.className).trim();
        if (valor < (grande ? 3 : 4.5)) salida.push({ valor: Math.floor(valor * 100) / 100, px, colores: hex(sobre(tinta, fondo)) + ' sobre ' + hex(fondo), texto: texto.slice(0, 40), sel: e.tagName.toLowerCase() + (clases(e) ? '.' + clases(e).replace(/\s+/g, '.') : ' < ' + clases(e.parentElement).slice(0, 60)) });
    }
    return salida;
}

const args = process.argv.slice(2), detalle = args.includes('--detalle');
const modos = ['ordenador', 'movil'].filter(m => !args.some(a => !a.startsWith('--')) || args.includes(m));
const srv = await servir(), chrome = await abrirChrome(), inicio = Date.now(), grupos = new Map(), rotas = [];

for (const modo of modos) {
    const movil = modo === 'movil';
    const ev = await chrome.pagina(`http://127.0.0.1:${srv.address().port}/app/${movil ? '?movil' : ''}`, movil ? 390 : 1440, movil ? 844 : 900, movil);
    for (const vista of VISTAS) {
        const abierta = await ev(async (v, m) => {
            closeModal();
            if (m) mobileIr(v); else performSwitchView(v);
            await new Promise(r => setTimeout(r, 420));
            return currentView === v;
        }, vista, movil).catch(e => { rotas.push(`${modo}, ${vista}: ${e.message.split('\n')[0]}`); return true; });
        if (!abierta) rotas.push(`${modo}, ${vista}: no se abre`);
        for (const tema of TEMAS) {
            const lista = await ev(`async t => {
                // Papel y los temas en grises pintan alguna vista de otra manera: hay que volver a pintar, no solo cambiar la clase.
                const antes = temaEnGrises() + '' + temaPapelNativo();
                localStorage.setItem('bitacora_theme', t); aplicarClasesTema(t);
                if (antes !== temaEnGrises() + '' + temaPapelNativo()) { render(); await new Promise(r => setTimeout(r, 160)); }
                return (${medir})(${JSON.stringify(SIN_MEDIR)});
            }`, tema);
            for (const x of lista) {
                const clave = `${modo} ${x.sel}`, g = grupos.get(clave) || { modo, ...x, temas: new Map(), vistas: new Set() };
                g.valor = Math.min(g.valor, x.valor); if (x.valor < (g.temas.get(tema)?.valor ?? 99)) g.temas.set(tema, x); g.vistas.add(vista);
                grupos.set(clave, g);
            }
        }
    }
}

const lista = [...grupos.values()].sort((a, b) => a.valor - b.valor);
for (const g of detalle ? lista : lista.slice(0, 40)) console.log(`${g.valor.toFixed(2)}  ${g.modo}  ${g.sel}  «${g.texto}» ${g.px}px  ${[...g.temas].map(([t, x]) => `${t} ${x.valor.toFixed(2)}${detalle ? ` (${x.colores})` : ''}`).join(', ')}  en ${[...g.vistas].slice(0, 4).join(', ')}${g.vistas.size > 4 ? '…' : ''}`);
rotas.forEach(r => console.log('error ' + r));
console.log(`${VISTAS.length} vistas, ${TEMAS.length} temas, ${modos.join(' y ')}: ${lista.length} textos por debajo de lo que se lee bien (${((Date.now() - inicio) / 1000).toFixed(0)} s).`);
process.exit(lista.length || rotas.length ? 1 : 0);
