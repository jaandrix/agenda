// La app real en un Chrome sin ventana, con sesión, nube y datos inventados: nada sale de este ordenador. Lo usan
// contraste.mjs y teclado.mjs. Necesita Chrome o Edge (CHROME_PATH si no lo encuentra) y Node 22.
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';

const RAIZ = join(import.meta.dirname, '..');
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
        rpc: (n, a) => cadena(() => { if (/^leer_/.test(n)) return { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } }; if (/bitacora/.test(n)) { Object.assign(nube, JSON.parse(JSON.stringify(a.p_patch))); return { data: true, error: null }; } return { data: null, error: null }; }),
        functions: { invoke: async () => ({ data: null, error: { message: 'demo' } }) },
        storage: { from: () => cadena(() => ({ data: null, error: null })) },
        channel: () => cadena(() => ({})), removeChannel() { }, removeAllChannels() { },
    }) };
})();`;

// Va como función para no pelear con las barras de las expresiones regulares dentro de un texto.
export function preparar() {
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

function buscarChrome() {
    const pf = process.env.PROGRAMFILES || 'C:/Program Files', pf86 = process.env['PROGRAMFILES(X86)'] || 'C:/Program Files (x86)';
    return [process.env.CHROME_PATH, join(pf, 'Google/Chrome/Application/chrome.exe'), join(pf86, 'Google/Chrome/Application/chrome.exe'), join(pf86, 'Microsoft/Edge/Application/msedge.exe'),
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(r => r && existsSync(r));
}

// Lo que hay subido (ruta -> bytes) y el canal en directo de mentira, para presentar.mjs.
export const almacen = new Map();
export const CANAL = `window.canalFingido = { channel(nombre) { const b = new BroadcastChannel(nombre), oyen = {}; b.onmessage = e => (window.oido ||= []).push(e.data) && oyen[e.data.event]?.({ payload: e.data.payload });
    const c = { on(t, f, fn) { oyen[f.event] = fn; return c; }, subscribe(fn) { setTimeout(() => fn('SUBSCRIBED'), 30); return c; }, send: async m => { b.postMessage(m); return 'ok'; }, cierra() { b.close(); } }; return c; }, removeChannel(c) { c.cierra(); } };`;

export function servir() {
    const srv = http.createServer((q, s) => {
        const ruta = decodeURIComponent(new URL(q.url, 'http://x').pathname);
        if (ruta === '/app/') {
            const html = readFileSync(join(RAIZ, 'app/index.html'), 'utf8').replace(/^\uFEFF/, '').replace(/<script data-goatcounter[\s\S]*?<\/script>/, '')
                .replace(/<script\b[^>]*@supabase[^>]*><\/script>/, '').replace(/<head[^>]*>/, m => `${m}<script>${FINGIDA}</script>`);
            s.writeHead(200, { 'content-type': TIPOS['.html'] });
            return s.end(html);
        }
        // La pantalla de presentar, con el canal en directo cambiado por uno entre pestañas y el almacén, por esta misma web.
        if (ruta === '/p/') {
            const html = readFileSync(join(RAIZ, 'p/index.html'), 'utf8').replace(/<script\b[^>]*@supabase[^>]*><\/script>/, () => `<script>${CANAL}
window.supabase = { createClient: () => canalFingido }; const f = window.fetch; window.pedidos = []; window.fetch = (u, o) => { window.pedidos.push(String(u)); return f('/almacen' + String(u).split('/sign')[1], o); };</script>`)
                .replace('connect-src ', "connect-src 'self' ");
            s.writeHead(200, { 'content-type': TIPOS['.html'] });
            return s.end(html);
        }
        if (ruta.startsWith('/almacen/')) { const b = almacen.get(ruta.slice(9)); s.writeHead(b ? 200 : 404); return s.end(b); }
        const f = join(RAIZ, ruta);
        if ((ruta === '/service-worker.js' && !process.env.SW) || !f.startsWith(RAIZ) || !existsSync(f) || statSync(f).isDirectory()) { s.writeHead(404); return s.end(); }
        s.writeHead(200, { 'content-type': TIPOS[extname(f)] || 'application/octet-stream' });
        s.end(readFileSync(f));
    });
    return new Promise(ok => srv.listen(+process.env.PUERTO || 0, '127.0.0.1', () => ok(srv)));
}

export async function abrirChrome() {
    const exe = buscarChrome();
    if (!exe) { console.error('no encuentro Chrome ni Edge: ponlo en CHROME_PATH.'); process.exit(2); }
    const perfil = mkdtempSync(join(tmpdir(), 'bitacora-pruebas-'));
    const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${perfil}`, '--no-first-run', ...(process.env.BARRAS ? [] : ['--hide-scrollbars']), '--force-color-profile=srgb', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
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
            await orden('Emulation.setDeviceMetricsOverride', { width: ancho, height: alto, deviceScaleFactor: 1, mobile: movil, screenWidth: ancho, screenHeight: alto }, sessionId);
            await orden('Emulation.setTouchEmulationEnabled', { enabled: movil }, sessionId);
            await orden('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }, sessionId);
            await orden('Page.navigate', { url }, sessionId);
            const ev = async (fn, ...args) => {
                const r = await orden('Runtime.evaluate', { expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true }, sessionId);
                if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
                return r.result.value;
            };
            // Pulsaciones y clics de verdad (no eventos inventados desde la página): son los que deciden :focus-visible.
            ev.tecla = async (key, code, vk, text) => {
                await orden('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, text }, sessionId);
                await orden('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk }, sessionId);
                await pausa(120);
            };
            ev.clic = async (x, y) => {
                for (const type of ['mousePressed', 'mouseReleased']) await orden('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }, sessionId);
                await pausa(120);
            };
            // Dedos: cada paso es la lista de puntos que están tocando; la lista vacía los levanta.
            ev.dedos = async (...pasos) => {
                let antes = 0;
                for (const puntos of pasos) {
                    const type = !puntos.length ? 'touchEnd' : puntos.length > antes ? 'touchStart' : 'touchMove';
                    await orden('Input.dispatchTouchEvent', { type, touchPoints: puntos.map(([x, y], id) => ({ x, y, id })) }, sessionId);
                    antes = puntos.length;
                }
            };
            ev.captura = async ruta => writeFileSync(ruta, Buffer.from((await orden('Page.captureScreenshot', { format: 'png' }, sessionId)).data, 'base64'));
            // Lista cuando la app ha terminado de arrancar y ya tiene los datos inventados.
            for (let i = 0; i < 100 && !/\/p\/$/.test(url) && !await ev(() => (typeof appInitialized !== 'undefined' && appInitialized === true)).catch(() => false); i++) await pausa(150);
            // Sin sesión no hay app que probar, y las comprobaciones darían por bueno lo que no se ha pintado.
            if (/\/p\/$/.test(url)) return ev;
            if (!await ev(() => appInitialized === true && document.body.classList.contains('mobile-standalone') === /movil|telefono/.test(location.search) && !document.querySelector('#content .empty-title'))) throw new Error('la app no arranca con la sesión de mentira');
            await pausa(600);
            await ev(preparar);
            return ev;
        },
    };
}

export const pausa = ms => new Promise(ok => setTimeout(ok, ms));
