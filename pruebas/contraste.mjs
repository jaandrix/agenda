// Contraste de cada texto en cada vista y tema, en ordenador y en móvil instalado, con la app real y datos inventados.
//
//    node pruebas/contraste.mjs [ordenador|movil] [--detalle]
//
// Falla si algún texto que informa baja de 4,5 (3 si es grande). Necesita Chrome o Edge (CHROME_PATH si no lo encuentra)
// y Node 22. Tarda algo más de un minuto. No se mide lo que va sobre imagen o degradado, ni lo que está oculto.
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';

const RAIZ = join(import.meta.dirname, '..');
const TEMAS = ['asfalto', 'papel', 'acuarela', 'pizarra', 'oliva', 'fundador'];
const VISTAS = 'calendar home planner compra habits notes events finances work studies estudiar universidad profesorado documents goals projects links culture friends travels actualizaciones transporte collectibles tags graph avisos bandeja suggestions settings'.split(' ');
// Sin medir: los días de otro mes (apagados, no se pulsan) y el centro de Conexiones (su fondo es un círculo del SVG).
const SIN_MEDIR = '.vt-interior > div:not([class]) > span, .conexiones-centro-texto';

const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.json': 'application/json' };

// Sesión y nube de mentira: nada sale de este ordenador.
const FINGIDA = `(function () {
    const fija = new Date(); fija.setHours(17, 5, 0, 0);
    const Real = Date, base = fija.getTime(), t0 = Real.now();
    window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(base + Real.now() - t0); } static now() { return base + Real.now() - t0; } };
    if (/movil/.test(location.search)) { const mm = window.matchMedia.bind(window); window.matchMedia = q => /standalone/.test(q) ? { matches: true, media: q, addEventListener() { }, removeEventListener() { }, addListener() { }, removeListener() { } } : mm(q); }
    const usuario = { id: '00000000-0000-4000-8000-000000000001', email: 'demo@ejemplo.es', user_metadata: { nombre: 'Lucía' }, created_at: '2026-09-01T10:00:00Z' };
    const sesion = { user: usuario, access_token: 'x', expires_at: 4102444800 };
    const nube = {};
    const cadena = res => { const p = new Proxy(function () { }, { get: (t, k) => k === 'then' ? (a, b) => Promise.resolve(res()).then(a, b) : k === 'catch' || k === 'finally' ? f => Promise.resolve(res())[k](f) : () => p, apply: () => p }); return p; };
    window.supabase = { createClient: () => ({
        auth: {
            getSession: async () => ({ data: { session: sesion }, error: null }), getUser: async () => ({ data: { user: usuario }, error: null }),
            onAuthStateChange: fn => { setTimeout(() => fn('INITIAL_SESSION', sesion), 0); return { data: { subscription: { unsubscribe() { } } } }; },
            refreshSession: async () => ({ data: { session: sesion }, error: null }), signOut: async () => ({ error: null }), updateUser: async () => ({ data: { user: usuario }, error: null }),
        },
        from: t => cadena(() => t === 'bitacora' ? { data: { data: JSON.parse(JSON.stringify(nube)) }, error: null } : { data: [], error: null }),
        rpc: (n, a) => cadena(() => { if (/bitacora/.test(n)) { Object.assign(nube, JSON.parse(JSON.stringify(a.p_patch))); return { data: true, error: null }; } return { data: null, error: null }; }),
        functions: { invoke: async () => ({ data: null, error: { message: 'demo' } }) },
        storage: { from: () => cadena(() => ({ data: null, error: null })) },
        channel: () => cadena(() => ({})), removeChannel() { }, removeAllChannels() { },
    }) };
})();`;

// Va como función para no pelear con las barras de las expresiones regulares dentro de un texto.
function preparar() {
    bienvenida = { hecha: true, perfil: 'ambos' };
    userName = 'Lucía';
    financePro.enabled = true;
    cargarEjemplo('ambos');
    const dia = n => { const x = new Date(); x.setDate(x.getDate() + n); return isoLocal(x); };
    const hoy = dayPlanner.days[todayISO()] = dayPlanner.days[todayISO()] || [];
    hoy.unshift({ id: 'ct_1', time: '08:00', title: 'Correr 5 km', notes: '', done: true, hechaEn: Date.now() - 864e5 }, { id: 'ct_2', time: '16:00', title: 'Repasar el tema 4', notes: '', done: false }, { id: 'ct_3', time: '21:00', title: 'Llamar a casa', notes: '', done: false });
    dayPlanner.backlog.push({ id: 'ct_4', title: 'Pedir cita en el taller', notes: '', done: false });
    financePro.accounts.bancos.balance0 = 1480;
    for (let m = 6; m >= 0; m--) [[1, 'income', 1350, 'cat_sueldo', 'Nómina'], [3, 'expense', 450, 'cat_vivienda', 'Alquiler'], [11, 'expense', 52.3, 'cat_comida', 'Mercadona']].forEach(([d, type, amount, category, note], i) => {
        const x = new Date(); x.setDate(d); x.setMonth(x.getMonth() - m);
        if (x <= new Date()) financePro.transactions.push({ id: `ct_m${m}${i}`, date: isoLocal(x), account: 'bancos', type, amount, category, note, manual: true });
    });
    habits.push({ id: 'ct_h', texto: 'Estirar 10 minutos', activo: true, momento: 'noche', completadas: { [dia(-1)]: true, [dia(-2)]: true } });
    entries.push({ id: 'ct_p', type: 'event', title: 'Cena de equipo', date: dia(-2), time: '21:00', location: 'La Tasca', eventType: 'social' });
    filteredEntries = [...entries];
    studies.subjects.push({ id: 'ct_s', name: 'Estadística', color: '#7A94C7', creditos: 6, exams: [{ id: 'ct_x', title: 'Final', date: dia(35), time: '10:00', grade: '', weight: '60', done: false }], assignments: [] });
    studies.schedule = { lun: [{ time: '09:00', endTime: '11:00', subject: 'Estadística' }], mar: [{ time: '10:00', endTime: '12:00', subject: 'Estadística' }], mie: [], jue: [{ time: '11:30', endTime: '13:00', subject: 'Estadística' }], vie: [], sab: [], dom: [] };
    if (typeof invalidarCachesDerivadas === 'function') invalidarCachesDerivadas();
    saveData = async () => true;
    const s = document.createElement('style');
    s.textContent = '*,*::before,*::after{transition:none!important;animation-duration:1ms!important;animation-delay:0s!important}';
    document.head.append(s);
}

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

function buscarChrome() {
    const pf = process.env.PROGRAMFILES || 'C:/Program Files', pf86 = process.env['PROGRAMFILES(X86)'] || 'C:/Program Files (x86)';
    return [process.env.CHROME_PATH, join(pf, 'Google/Chrome/Application/chrome.exe'), join(pf86, 'Google/Chrome/Application/chrome.exe'), join(pf86, 'Microsoft/Edge/Application/msedge.exe'),
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(r => r && existsSync(r));
}

function servir() {
    const srv = http.createServer((q, s) => {
        const ruta = decodeURIComponent(new URL(q.url, 'http://x').pathname);
        if (ruta === '/app/') {
            const html = readFileSync(join(RAIZ, 'app/index.html'), 'utf8').replace(/^\uFEFF/, '').replace(/<script data-goatcounter[\s\S]*?<\/script>/, '')
                .replace(/<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase[^>]*><\/script>/, () => `<script>${FINGIDA}</script>`);
            s.writeHead(200, { 'content-type': TIPOS['.html'] });
            return s.end(html);
        }
        const f = join(RAIZ, ruta);
        if (ruta === '/service-worker.js' || !f.startsWith(RAIZ) || !existsSync(f) || statSync(f).isDirectory()) { s.writeHead(404); return s.end(); }
        s.writeHead(200, { 'content-type': TIPOS[extname(f)] || 'application/octet-stream' });
        s.end(readFileSync(f));
    });
    return new Promise(ok => srv.listen(+process.env.PUERTO || 0, '127.0.0.1', () => ok(srv)));
}

async function abrirChrome() {
    const exe = buscarChrome();
    if (!exe) { console.error('no encuentro Chrome ni Edge: ponlo en CHROME_PATH.'); process.exit(2); }
    const perfil = mkdtempSync(join(tmpdir(), 'bitacora-contraste-'));
    const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${perfil}`, '--no-first-run', '--hide-scrollbars', '--force-color-profile=srgb', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
    const cerrar = () => {
        if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { stdio: 'ignore' }); else proc.kill('SIGKILL');
        try { rmSync(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { }
    };
    process.once('exit', cerrar);
    const url = await new Promise((ok, mal) => { let b = ''; proc.stderr.on('data', d => { b += d; const m = /DevTools listening on (ws:\S+)/.exec(b); if (m) ok(m[1]); }); setTimeout(() => mal(new Error('Chrome no arranca')), 20000).unref(); });
    const ws = new WebSocket(url), espera = new Map(); let n = 0;
    await new Promise(ok => { ws.onopen = ok; });
    ws.onmessage = ev => { const m = JSON.parse(ev.data), p = espera.get(m.id); if (p) { espera.delete(m.id); m.error ? p[1](new Error(m.error.message)) : p[0](m.result); } };
    const orden = (method, params = {}, sessionId) => new Promise((ok, mal) => { espera.set(++n, [ok, mal]); ws.send(JSON.stringify({ id: n, method, params, sessionId })); });
    return {
        async pagina(url, ancho, alto, movil) {
            const { targetId } = await orden('Target.createTarget', { url: 'about:blank', newWindow: true });
            const { sessionId } = await orden('Target.attachToTarget', { targetId, flatten: true });
            await orden('Emulation.setDeviceMetricsOverride', { width: ancho, height: alto, deviceScaleFactor: 1, mobile: movil }, sessionId);
            await orden('Emulation.setTouchEmulationEnabled', { enabled: movil }, sessionId);
            await orden('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }, sessionId);
            await orden('Page.navigate', { url }, sessionId);
            return async (fn, ...args) => {
                const r = await orden('Runtime.evaluate', { expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true }, sessionId);
                if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
                return r.result.value;
            };
        },
    };
}

const pausa = ms => new Promise(ok => setTimeout(ok, ms));
const args = process.argv.slice(2), detalle = args.includes('--detalle');
const modos = ['ordenador', 'movil'].filter(m => !args.some(a => !a.startsWith('--')) || args.includes(m));
const srv = await servir(), chrome = await abrirChrome(), inicio = Date.now(), grupos = new Map(), rotas = [];

for (const modo of modos) {
    const movil = modo === 'movil';
    const ev = await chrome.pagina(`http://127.0.0.1:${srv.address().port}/app/${movil ? '?movil' : ''}`, movil ? 390 : 1440, movil ? 844 : 900, movil);
    for (let i = 0; i < 100 && !await ev(() => (typeof appInitialized !== 'undefined' && appInitialized === true)).catch(() => false); i++) await pausa(150);
    await pausa(600);
    await ev(preparar);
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
