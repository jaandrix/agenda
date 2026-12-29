// Lo que comparten la pantalla (p/index.html) y el mando (presentar.js): el canal cifrado entre los dos y el marco que
// pinta la presentación. No usa nada del resto de la app: la página pública carga solo este archivo.
//
// El código del QR (60 bits al azar, uno por sesión) nunca sale de los dos aparatos: de él salen el nombre del canal y la
// clave de los saludos. Con el primer saludo se acuerda otra clave (ECDH), así que quien fotografíe el QR después de
// emparejar no puede leer ni mandar nada. Supabase solo reenvía mensajes cifrados; no se guarda ninguno.
const PRES_LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function presCodigoNuevo() {
    return Array.from(crypto.getRandomValues(new Uint8Array(12)), b => PRES_LETRAS[b & 31]).join('');
}
function presLimpiarCodigo(t) {
    const c = String(t || '').toUpperCase().replace(/^.*PRESENTAR=/, '').replace(/[^A-Z0-9]/g, '');
    return c.length === 12 && [...c].every(l => PRES_LETRAS.includes(l)) ? c : '';
}
const presCodigoBonito = c => c.replace(/(.{4})(?=.)/g, '$1 ');
const presB64 = b => { let s = ''; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s); };
const presDeB64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));

// rol 'pantalla' espera a un solo mando; rol 'mando' saluda. alMensaje recibe lo del otro; alEstado, 'unido' o 'fuera'.
async function presCanal(sb, codigo, rol, { alMensaje, alEstado }) {
    const texto = new TextEncoder();
    const base = await crypto.subtle.importKey('raw', texto.encode(codigo), 'PBKDF2', false, ['deriveBits', 'deriveKey']);
    const id = [...new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: texto.encode('bitacora-canal'), iterations: 200000 }, base, 128))].map(b => b.toString(16).padStart(2, '0')).join('');
    const claveSaludo = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: texto.encode('bitacora-saludo'), iterations: 200000 }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    const par = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']);
    const mia = presB64(await crypto.subtle.exportKey('raw', par.publicKey));
    let clave = null, otra = '', enviados = 0, recibidos = 0, cerrado = false, reloj = 0, turno = Promise.resolve();
    const otroRol = rol === 'mando' ? 'pantalla' : 'mando';
    const cifrar = async (k, dato) => {
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: texto.encode(rol) }, k, texto.encode(JSON.stringify(dato)));
        return { iv: presB64(iv), c: presB64(c) };
    };
    // El rol va autenticado: nadie puede devolverle a uno sus propios mensajes.
    const abrir = async (k, m) => JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: presDeB64(m.iv), additionalData: texto.encode(otroRol) }, k, presDeB64(m.c))));
    const acordar = async publica => {
        const p = await crypto.subtle.importKey('raw', presDeB64(publica), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
        otra = publica;
        clave = await crypto.subtle.deriveKey({ name: 'ECDH', public: p }, par.privateKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    };
    const canal = sb.channel(`presentar-${id}`, { config: { broadcast: { self: false, ack: false } } });
    const mandar = (event, payload) => canal.send({ type: 'broadcast', event, payload });
    const saludar = async () => { if (!cerrado) mandar('saludo', await cifrar(claveSaludo, { mia })); };
    const recibirSaludo = async m => {
        const { mia: suya } = await abrir(claveSaludo, m);
        if (rol === 'pantalla') {
            if (!clave) { await acordar(suya); await saludar(); alEstado('unido'); }
            else if (otra === suya) await saludar();
        } else if (!clave) { await acordar(suya); clearInterval(reloj); alEstado('unido'); }
    };
    const recibirMensaje = async m => {
        if (!clave) return;
        const { n, d } = await abrir(clave, m);
        // Un mensaje grabado y repetido lleva un número ya visto.
        if (!(n > recibidos)) return;
        recibidos = n;
        alMensaje(d);
    };
    const enCola = f => ({ payload }) => { turno = turno.then(() => cerrado ? null : f(payload)).catch(() => {}); };
    canal.on('broadcast', { event: 'saludo' }, enCola(recibirSaludo)).on('broadcast', { event: 'm' }, enCola(recibirMensaje));
    let salida = Promise.resolve();
    canal.subscribe(estado => {
        if (cerrado) return;
        if (estado === 'SUBSCRIBED') {
            if (rol === 'mando' && !clave) { saludar(); clearInterval(reloj); reloj = setInterval(saludar, 1500); }
            else if (clave) alEstado('unido');
            else alEstado('listo');
        } else if (estado === 'CHANNEL_ERROR' || estado === 'TIMED_OUT' || estado === 'CLOSED') alEstado('fuera');
    });
    return {
        enviar(d) { salida = salida.then(async () => { if (clave && !cerrado) await mandar('m', await cifrar(clave, { n: ++enviados, d })); }).catch(() => {}); return salida; },
        unido: () => !!clave,
        cerrar() { cerrado = true; clearInterval(reloj); sb.removeChannel(canal); },
    };
}

// ---- la presentación ----
const PRES_SECCION = 'section.diapositiva, section.slide', PRES_NOTAS = 'aside.notas, aside.notes';
const PRES_ANCHO = 1920, PRES_ALTO = 1080;
// Separa las notas del resto. Lo que va a la pantalla ya no las lleva.
function presPreparar(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const secciones = [...doc.querySelectorAll(PRES_SECCION)].filter(s => !s.parentElement.closest(PRES_SECCION));
    const notas = secciones.map(s => [...s.querySelectorAll(PRES_NOTAS)].map(n => n.textContent.replace(/[ \t]+/g, ' ').replace(/\n\s*/g, '\n').trim()).join('\n\n'));
    doc.querySelectorAll(PRES_NOTAS).forEach(n => n.remove());
    // Los comentarios tampoco: a veces la IA deja ahí el guion.
    const w = doc.createTreeWalker(doc, NodeFilter.SHOW_COMMENT), fuera = [];
    while (w.nextNode()) fuera.push(w.currentNode);
    fuera.forEach(c => c.remove());
    return { html: '<!DOCTYPE html>' + doc.documentElement.outerHTML, notas, total: Math.max(1, secciones.length), pasos: secciones.map(s => s.querySelectorAll('[data-paso]').length), diapositivas: secciones.length > 0 };
}
// Va dentro del marco, que no comparte origen con la página: solo hablan con mensajes.
function presGuion(seccion, ancho, alto) {
    const lista = [...document.querySelectorAll(seccion)].filter(s => !s.parentElement.closest(seccion));
    let escenario = null;
    if (lista.length) {
        const css = document.createElement('style');
        css.textContent = `html,body{margin:0!important;padding:0!important;width:100%!important;height:100%!important;max-width:none!important;overflow:hidden!important}
            #pres-escenario{position:fixed;left:50%;top:50%;width:${ancho}px;height:${alto}px;transform-origin:0 0}
            #pres-escenario>*{position:absolute!important;left:0!important;top:0!important;width:${ancho}px!important;height:${alto}px!important;min-height:0!important;max-width:none!important;max-height:none!important;margin:0!important;box-sizing:border-box!important;overflow:hidden!important;visibility:hidden!important;pointer-events:none}
            #pres-escenario>.activa{visibility:visible!important;pointer-events:auto}
            #pres-escenario>:not(.activa) *{visibility:hidden!important}
            #pres-escenario [data-paso]{transition:opacity .25s ease}
            #pres-escenario [data-paso]:not(.pres-dado){opacity:0!important}`;
        document.head.append(css);
        escenario = document.createElement('div');
        escenario.id = 'pres-escenario';
        document.body.append(escenario);
        lista.forEach(s => { s.classList.remove('activa'); escenario.append(s); });
        const medir = () => { const k = Math.min(innerWidth / ancho, innerHeight / alto); escenario.style.transform = `scale(${k}) translate(-50%,-50%)`; };
        addEventListener('resize', medir);
        medir();
    }
    addEventListener('message', ev => {
        if (ev.source !== parent || !ev.data || !ev.data.pres) return;
        const { n, paso, avanza } = ev.data.pres;
        if (escenario) {
            lista.forEach((s, i) => { s.classList.toggle('activa', i === n); [...s.querySelectorAll('[data-paso]')].forEach((p, j) => p.classList.toggle('pres-dado', i < n || (i === n && j < paso))); });
        } else if (avanza) {
            // Una página cualquiera: si es más alta que la pantalla se recorre; si trae sus propias teclas, se le pasan.
            const r = document.scrollingElement;
            if (r.scrollHeight > innerHeight + 8) scrollBy({ top: innerHeight * .85 * avanza, behavior: 'smooth' });
            else { const key = avanza > 0 ? 'ArrowRight' : 'ArrowLeft'; document.dispatchEvent(new KeyboardEvent('keydown', { key, code: key, keyCode: avanza > 0 ? 39 : 37, bubbles: true })); }
        }
    });
    addEventListener('keydown', ev => { if (ev.isTrusted) { parent.postMessage({ presTecla: ev.key }, '*'); if (escenario) { ev.preventDefault(); ev.stopImmediatePropagation(); } } }, true);
    addEventListener('click', ev => { if (escenario && !ev.target.closest('a,button,input,video,audio')) parent.postMessage({ presTecla: ' ' }, '*'); });
    parent.postMessage({ presListo: true }, '*');
}

// Pinta una presentación en un hueco. { html } ya preparado por presPreparar, o { pdf: bytes } con pdf.js cargado.
async function presMarco(hueco, { html, pdf }, alTeclear) {
    hueco.replaceChildren();
    if (pdf) {
        const data = new Uint8Array(pdf), tarea = pdfjsLib.getDocument({ data, isEvalSupported: false }), doc = await tarea.promise;
        let pase = 0, n = 0, vivo = true;
        const listas = new Map();
        const pagina = i => {
            const clave = `${i}@${hueco.clientWidth}x${hueco.clientHeight}`;
            if (!listas.has(clave)) listas.set(clave, (async () => {
                const p = await doc.getPage(i + 1), v = p.getViewport({ scale: 1 });
                const k = Math.min(hueco.clientWidth / v.width, hueco.clientHeight / v.height) || 1, d = Math.min(devicePixelRatio || 1, 2, Math.sqrt(6e6 / (v.width * v.height * k * k)));
                const vp = p.getViewport({ scale: k * d }), c = document.createElement('canvas');
                c.width = Math.max(1, Math.floor(vp.width)); c.height = Math.max(1, Math.floor(vp.height));
                c.style.width = Math.floor(v.width * k) + 'px'; c.style.height = Math.floor(v.height * k) + 'px';
                await p.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
                return c;
            })());
            return listas.get(clave);
        };
        const pintar = async () => {
            const este = ++pase, c = await pagina(n);
            if (este !== pase || !vivo) return;
            hueco.replaceChildren(c);
            const cerca = [n, n + 1, n - 1].map(i => `${i}@${hueco.clientWidth}x${hueco.clientHeight}`);
            for (const k of listas.keys()) if (!cerca.includes(k)) listas.delete(k);
            if (n + 1 < doc.numPages) pagina(n + 1).catch(() => {});
        };
        const alMedir = () => pintar();
        addEventListener('resize', alMedir);
        return { total: doc.numPages, pasos: [], ir(i) { n = Math.max(0, Math.min(doc.numPages - 1, i)); return pintar(); }, destruir() { vivo = false; removeEventListener('resize', alMedir); listas.clear(); tarea.destroy(); hueco.replaceChildren(); } };
    }
    const marco = document.createElement('iframe');
    // Sin allow-same-origin: lo que traiga la presentación no puede tocar ni la sesión ni los datos.
    marco.setAttribute('sandbox', 'allow-scripts');
    marco.setAttribute('title', 'presentación');
    marco.style.cssText = 'width:100%;height:100%;border:0;display:block;background:#fff';
    const guion = `<script>(${presGuion})(${JSON.stringify(PRES_SECCION)},${PRES_ANCHO},${PRES_ALTO})<\/script>`;
    const corte = html.toLowerCase().lastIndexOf('</body>');
    marco.srcdoc = corte < 0 ? html + guion : html.slice(0, corte) + guion + html.slice(corte);
    let listo;
    const espera = new Promise(ok => { listo = ok; });
    const oir = ev => {
        if (ev.source !== marco.contentWindow || !ev.data) return;
        if (ev.data.presListo) listo();
        else if (typeof ev.data.presTecla === 'string' && alTeclear) alTeclear(ev.data.presTecla);
    };
    addEventListener('message', oir);
    hueco.append(marco);
    await Promise.race([espera, new Promise(ok => setTimeout(ok, 8000))]);
    let antes = 0;
    return { ir(n, paso = 0, avanza = Math.sign(n - antes)) { antes = n; marco.contentWindow?.postMessage({ pres: { n, paso, avanza } }, '*'); }, destruir() { removeEventListener('message', oir); hueco.replaceChildren(); } };
}
// Dónde se va al pulsar siguiente o anterior: primero los pasos de la diapositiva, luego la de al lado.
function presMover({ n, paso }, avanza, { total, pasos = [], diapositivas = true }) {
    if (!diapositivas) return { n: 0, paso: 0 };
    if (avanza > 0) return paso < (pasos[n] || 0) ? { n, paso: paso + 1 } : n < total - 1 ? { n: n + 1, paso: 0 } : { n, paso };
    return paso > 0 ? { n, paso: paso - 1 } : n > 0 ? { n: n - 1, paso: pasos[n - 1] || 0 } : { n, paso };
}
const PRES_TECLAS = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ' ': 1, Enter: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1, Backspace: -1 };
