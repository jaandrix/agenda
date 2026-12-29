// Presentar: aquí mismo o en otro ordenador, con este móvil de mando (la pantalla es /p/, sin cuenta). La presentación va
// directa del almacén a la pantalla con un enlace firmado de diez minutos; por el canal cifrado (presentar-nucleo.js) solo
// van las órdenes. Las notas no salen del móvil.
let presSesion = null;
const presEsPdf = n => /\.pdf$/i.test(n), presVale = n => /\.(pdf|html?)$/i.test(n);
const presTitulo = n => String(n).replace(/^\d{10,}_/, '').replace(/\.(pdf|html?)$/i, '').replace(/_/g, ' ');

async function presUsuario() {
    const { data: { user } } = await sb.auth.getUser();
    if (!user) throw new Error('sin sesión');
    return user.id;
}
async function presTraer(name) {
    const uid = await presUsuario(), ruta = presEsPdf(name) ? `${uid}/${name}` : `${uid}/viewer/${name}`;
    const { data, error } = await sb.storage.from('documents').download(ruta);
    if (error) throw error;
    const bytes = await data.arrayBuffer();
    if (presEsPdf(name)) { await cargarBajoDemanda('pdf'); await asegurarPdfJs(); return { name, uid, ruta, pdf: bytes, notas: [], pasos: [], diapositivas: true }; }
    return { name, uid, ruta, ...presPreparar(new TextDecoder().decode(bytes)) };
}

function openPresentar(name) {
    const movil = appEntorno.movil || matchMedia('(pointer: coarse)').matches;
    const n = jsAttr(name);
    showModal(`
        <div class="modal-title">presentar.</div>
        <p class="finance-modal-note" style="margin-top:0"><b>${escapeHtml(presTitulo(name))}</b></p>
        <div class="pres-elegir">
            <button type="button" onclick="presEnOtra('${n}')"><b>en otro ordenador.</b><span>Abre allí appbitacora.es/p y lee el código con ${movil ? 'este móvil' : 'el móvil'}. No hace falta entrar en tu cuenta.</span></button>
            <button type="button" onclick="presAqui('${n}')"><b>aquí.</b><span>A pantalla completa. ${movil ? 'Toca a la derecha para avanzar y a la izquierda para volver.' : 'Flechas o espacio para pasar, B para poner la pantalla en negro y Escape para salir.'}</span></button>
        </div>`);
}

// ---- aquí ----
async function presAqui(name) {
    const capa = document.createElement('div');
    capa.className = 'pres-aqui';
    capa.innerHTML = `<div class="pres-hueco"></div><div class="pres-negro" hidden></div><button type="button" class="pres-salir" aria-label="Salir de la presentación"><i class="ico ico-x" aria-hidden="true"></i></button><div class="pres-cargando" role="status">preparando.</div>`;
    closeModal();
    document.body.append(capa);
    capa.requestFullscreen?.().catch(() => {});
    const negro = capa.querySelector('.pres-negro');
    let marco = null, p = null, donde = { n: 0, paso: 0 }, reposo = 0, despierta = null;
    const salir = () => {
        removeEventListener('keydown', teclear, true);
        document.removeEventListener('fullscreenchange', alCambiar);
        marco?.destruir();
        despierta?.release?.().catch(() => {});
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        capa.remove();
    };
    const tecla = k => {
        if (k === 'Escape') return salir();
        if (k === 'b' || k === '.') { negro.hidden = !negro.hidden; return; }
        const a = PRES_TECLAS[k];
        if (!a || !marco) return;
        donde = presMover(donde, a, p);
        marco.ir(donde.n, donde.paso, a);
    };
    const teclear = ev => { if (ev.ctrlKey || ev.metaKey || ev.altKey) return; ev.stopImmediatePropagation(); if (PRES_TECLAS[ev.key] || ['b', '.', 'Escape'].includes(ev.key)) { ev.preventDefault(); tecla(ev.key); } };
    // Salir de la pantalla completa con Escape no manda la tecla: se nota aquí.
    let estuvo = false;
    const alCambiar = () => { if (document.fullscreenElement === capa) estuvo = true; else if (estuvo) salir(); };
    const mover = () => { capa.classList.remove('quieta'); clearTimeout(reposo); reposo = setTimeout(() => capa.classList.add('quieta'), 2200); };
    addEventListener('keydown', teclear, true);
    document.addEventListener('fullscreenchange', alCambiar);
    capa.addEventListener('pointermove', mover);
    capa.addEventListener('click', ev => {
        if (ev.target.closest('.pres-salir')) return salir();
        mover();
        if (!negro.hidden) { negro.hidden = true; return; }
        tecla(ev.clientX < innerWidth * .3 ? 'ArrowLeft' : 'ArrowRight');
    });
    mover();
    try {
        p = await presTraer(name);
        marco = await presMarco(capa.querySelector('.pres-hueco'), p.pdf ? { pdf: p.pdf } : { html: p.html }, tecla);
        if (!capa.isConnected) return marco.destruir();
        if (p.pdf) p.total = marco.total;
        // Con diapositivas nuestras, los toques los recoge la capa (izquierda y derecha); en una página cualquiera, ella.
        capa.classList.toggle('pres-tapada', p.diapositivas);
        capa.querySelector('.pres-cargando').remove();
        marco.ir(0, 0, 0);
        despierta = await navigator.wakeLock?.request('screen').catch(() => null);
    } catch (e) {
        console.error('Error al presentar:', e);
        if (capa.isConnected) salir();
        showToast('No se pudo abrir la presentación.', true);
    }
}

// ---- en otro ordenador: leer el código ----
let presLector = null;
function presPararLector() {
    presLector?.getTracks().forEach(t => t.stop());
    presLector = null;
}
function presEnOtra(name) {
    presPararLector();
    openSheet({
        content: `
        <div class="modal-title">conectar la pantalla.</div>
        <p class="finance-modal-note" style="margin-top:0">En el ordenador donde vas a presentar, abre <b>appbitacora.es/p</b> y apunta aquí a su código.</p>
        <div class="pres-camara" id="pres-camara"><video id="pres-video" playsinline muted></video><button type="button" class="btn-secondary" onclick="presLeerCodigo('${jsAttr(name)}')">leer con la cámara.</button></div>
        <div class="modal-label">O escribe el código</div>
        <div class="compra-anadir"><input id="pres-codigo" class="modal-input" maxlength="16" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="ABCD EFGH JKLM" onkeydown="if(event.key==='Enter')presConCodigo('${jsAttr(name)}')"><button class="btn-modal-primary" onclick="presConCodigo('${jsAttr(name)}')">conectar.</button></div>`,
        onClosed: presPararLector,
    });
    enfocarSiTeclado(() => document.getElementById('pres-codigo'));
}
function presConCodigo(name) {
    const c = presLimpiarCodigo(document.getElementById('pres-codigo')?.value);
    if (!c) { showToast('El código son 12 letras y números. Míralo en la pantalla.', true); return; }
    presConectar(c, name);
}
async function presLeerCodigo(name) {
    const video = document.getElementById('pres-video');
    if (!video || presLector) return;
    try {
        await cargarScript('https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js');
        presLector = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    } catch (e) { showToast('No se pudo usar la cámara. Escribe el código.', true); return; }
    if (!video.isConnected) { presPararLector(); return; }
    document.getElementById('pres-camara').classList.add('leyendo');
    video.srcObject = presLector;
    await video.play().catch(() => {});
    const c = document.createElement('canvas'), ctx = c.getContext('2d', { willReadFrequently: true });
    const mirar = () => {
        if (!presLector || !video.isConnected) return presPararLector();
        if (video.videoWidth) {
            const k = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
            c.width = Math.round(video.videoWidth * k); c.height = Math.round(video.videoHeight * k);
            ctx.drawImage(video, 0, 0, c.width, c.height);
            const codigo = presLimpiarCodigo((window.jsQR(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height)?.data || '').match(/#presentar=([A-Z0-9]{12})$/)?.[1]);
            if (codigo) { presPararLector(); haptico('exito'); presConectar(codigo, name); return; }
        }
        setTimeout(mirar, 160);
    };
    mirar();
}
// Con la cámara del teléfono, el código abre la app en #presentar=…: falta elegir qué se presenta.
async function presElegir(codigo) {
    showModal(`<div class="modal-title">¿qué presentas?</div><div id="pres-lista" class="pres-elegir">buscando tus archivos.</div>`);
    const lista = document.getElementById('pres-lista');
    try {
        const uid = await presUsuario();
        const partes = await Promise.all([`${uid}/viewer`, uid].map(r => sb.storage.from('documents').list(r, { limit: 200, sortBy: { column: 'created_at', order: 'desc' } })));
        const todos = partes.flatMap(p => p.data || []).filter(f => f.id && presVale(f.name)).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
        if (!lista.isConnected) return;
        lista.innerHTML = todos.length ? todos.map(f => `<button type="button" onclick="presConectar('${codigo}','${jsAttr(f.name)}')"><b>${escapeHtml(presTitulo(f.name))}</b><span>${presEsPdf(f.name) ? 'PDF' : 'HTML'}, ${new Date(f.created_at).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}</span></button>`).join('')
            : '<p>Aún no tienes ninguna. Pídesela a Claude («hazme una presentación y súbela a Bitácora») o sube un PDF o un HTML en documentos.</p>';
    } catch (e) { console.error(e); if (lista.isConnected) lista.textContent = 'No se han podido leer tus archivos. Inténtalo otra vez.'; }
}

// ---- el mando ----
function presMandoHtml(titulo) {
    return `<div class="pres-mando" role="dialog" aria-modal="true" aria-label="Mando de la presentación">
        <div class="pres-mando-cab"><button type="button" class="pres-mando-fin" onclick="presTerminar()">terminar.</button><span id="pres-tiempo" role="timer">0:00</span></div>
        <div class="pres-mando-estado" id="pres-estado" role="status">conectando con la pantalla.</div>
        <div class="pres-mando-donde"><b>${escapeHtml(titulo)}</b><span id="pres-cuenta"></span></div>
        <div class="pres-notas" id="pres-notas"></div>
        <div class="pres-sigue" id="pres-sigue-caja"><span id="pres-sigue-texto">siguiente.</span><div class="pres-sigue-hueco"><div id="pres-sigue"></div></div></div>
        <div class="pres-mando-botones">
            <button type="button" class="pres-b-antes" onclick="presPulsar(-1)" aria-label="Diapositiva anterior"><i class="ico ico-izq" aria-hidden="true"></i></button>
            <button type="button" class="pres-b-negro" id="pres-b-negro" onclick="presNegro()" aria-pressed="false">negro.</button>
            <button type="button" class="pres-b-sigue" onclick="presPulsar(1)">siguiente.</button>
        </div>
    </div>`;
}
async function presConectar(codigo, name) {
    presPararLector();
    presSoltar();
    closeModal();
    const capa = document.createElement('div');
    capa.id = 'pres-mando-capa';
    capa.innerHTML = presMandoHtml(presTitulo(name));
    document.body.append(capa);
    const s = presSesion = { capa, codigo, name, donde: { n: 0, paso: 0 }, total: 0, inicio: 0, canal: null, previa: null, p: null, lista: false, negro: false, unido: false };
    s.reloj = setInterval(presPintarTiempo, 1000);
    s.despertar = () => { if (document.visibilityState !== 'visible') return; presDespierta(s); s.canal?.enviar({ t: 'hola' }); };
    document.addEventListener('visibilitychange', s.despertar);
    presDespierta(s);
    const decir = t => { const el = document.getElementById('pres-estado'); if (el && presSesion === s) { el.textContent = t; el.hidden = !t; } };
    s.decir = decir;
    s.aviso = setTimeout(() => { if (presSesion === s && !s.unido) decir('la pantalla no contesta. Mira que el código siga ahí y que haya internet.'); }, 12000);
    try {
        const canal = await presCanal(sb, codigo, 'mando', {
            alMensaje: d => { if (presSesion === s) presRecibir(s, d); },
            alEstado: e => {
                if (presSesion !== s) return;
                if (e === 'fuera') return decir('sin conexión. Mientras vuelve, la pantalla sigue con su teclado.');
                if (e !== 'unido') return;
                clearTimeout(s.aviso);
                if (!s.unido) { s.unido = true; decir('conectado. Mandando la presentación.'); haptico('exito'); presMandar(s); }
                else { decir(''); s.canal?.enviar({ t: 'hola' }); }
            },
        });
        if (presSesion !== s) return canal.cerrar();
        s.canal = canal;
        s.p = await presTraer(name);
        if (presSesion !== s) return;
        s.pTraida?.();
        presPintarMando();
    } catch (e) {
        console.error('Error al conectar la pantalla:', e);
        if (presSesion === s) { presSoltar(); showToast('No se pudo preparar la presentación. Inténtalo otra vez.', true); }
    }
}
async function presMandar(s) {
    try {
        if (!s.p) await new Promise(ok => { s.pTraida = ok; });
        const { p } = s, st = sb.storage.from('documents');
        let ruta = p.ruta;
        if (!p.pdf) {
            // A la pantalla va una copia sin las notas; se borra en cuanto ha llegado.
            ruta = s.copia = `${p.uid}/presentando/${crypto.randomUUID()}.html`;
            const { error } = await st.upload(ruta, new Blob([p.html], { type: 'text/html' }), { contentType: 'text/html', upsert: false });
            if (error) throw error;
        }
        const { data, error } = await st.createSignedUrl(ruta, 600);
        if (error) throw error;
        if (presSesion !== s) return presBorrarCopia(s);
        await s.canal.enviar({ t: 'cargar', url: data.signedUrl, clase: p.pdf ? 'pdf' : 'html', doc: s.name, ...s.donde });
    } catch (e) {
        console.error('Error al mandar la presentación:', e);
        s.decir('no se ha podido mandar. Termina y vuelve a conectar.');
    }
}
function presBorrarCopia(s) {
    if (!s.copia) return;
    const ruta = s.copia;
    s.copia = null;
    sb.storage.from('documents').remove([ruta]).catch(() => {});
}
function presRecibir(s, d) {
    if (d?.t === 'lista') {
        s.lista = true;
        s.total = Number(d.total) || 1;
        if (!s.inicio) s.inicio = Date.now();
        s.decir('');
        presBorrarCopia(s);
        presPintarMando();
    } else if (d?.t === 'estado' && d.doc === s.name) {
        // Un móvil que se vuelve a conectar sigue por donde iba la pantalla.
        s.donde = { n: Number(d.n) || 0, paso: Number(d.paso) || 0 };
        s.negro = !!d.negro;
        if (d.total) s.total = d.total;
        presPintarMando();
    } else if (d?.t === 'fallo') s.decir('la pantalla no la ha podido abrir. Termina y vuelve a conectar.');
    else if (d?.t === 'fin') { presSoltar(); showToast('Presentación terminada.'); }
}
function presPulsar(a) {
    const s = presSesion;
    if (!s?.lista) return;
    const antes = s.donde;
    s.donde = presMover(antes, a, { total: s.total, pasos: s.p.pasos, diapositivas: s.p.diapositivas });
    if (s.negro) { s.negro = false; s.canal.enviar({ t: 'negro', v: false }); }
    s.canal.enviar({ t: 'ir', ...s.donde, avanza: a });
    haptico('suave');
    presPintarMando();
}
function presNegro() {
    const s = presSesion;
    if (!s?.lista) return;
    s.negro = !s.negro;
    s.canal.enviar({ t: 'negro', v: s.negro });
    presPintarMando();
}
function presPintarTiempo() {
    const s = presSesion, el = document.getElementById('pres-tiempo');
    if (!s?.inicio || !el) return;
    const t = Math.floor((Date.now() - s.inicio) / 1000);
    el.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}
async function presPintarMando() {
    const s = presSesion;
    if (!s?.p || !s.capa.isConnected) return;
    const { n, paso } = s.donde, pasos = s.p.pasos[n] || 0;
    document.getElementById('pres-cuenta').textContent = s.total ? `${n + 1} de ${s.total}${pasos ? `, paso ${paso} de ${pasos}` : ''}` : '';
    const notas = document.getElementById('pres-notas');
    if (notas.dataset.n !== String(n)) {
        notas.dataset.n = n;
        notas.textContent = s.p.notas[n] || '';
        notas.classList.toggle('vacias', !s.p.notas[n]);
        if (!s.p.notas[n]) notas.textContent = 'sin notas en esta diapositiva.';
        notas.scrollTop = 0;
    }
    const b = document.getElementById('pres-b-negro');
    b.classList.toggle('activo', s.negro);
    b.setAttribute('aria-pressed', s.negro);
    const caja = document.getElementById('pres-sigue-caja');
    caja.hidden = !s.p.diapositivas;
    if (!s.p.diapositivas) return;
    const v = presMover(s.donde, 1, { total: s.total || Infinity, pasos: s.p.pasos });
    const fin = s.total && v.n === n && v.paso === paso;
    document.getElementById('pres-sigue-texto').textContent = fin ? 'es la última.' : 'siguiente.';
    if (!s.previa) s.previa = presMarco(document.getElementById('pres-sigue'), s.p.pdf ? { pdf: s.p.pdf } : { html: s.p.html });
    const m = await s.previa.catch(() => null);
    if (presSesion !== s || !m) return;
    if (s.p.pdf && !s.total) s.total = m.total;
    m.ir(v.n, v.paso, 0);
}
async function presDespierta(s) { try { s.bloqueo = await navigator.wakeLock?.request('screen'); } catch (_) { } }
async function presTerminar() {
    const s = presSesion;
    if (!s) return;
    if (s.lista && s.total && !confirm('¿Terminar la presentación? La pantalla se queda vacía.')) return;
    await s.canal?.enviar({ t: 'fin' });
    presSoltar();
}
function presSoltar() {
    const s = presSesion;
    if (!s) return;
    presSesion = null;
    clearInterval(s.reloj);
    clearTimeout(s.aviso);
    document.removeEventListener('visibilitychange', s.despertar);
    s.bloqueo?.release?.().catch(() => {});
    s.previa?.then(m => m.destruir()).catch(() => {});
    presBorrarCopia(s);
    // El último aviso sale antes de cortar el canal.
    setTimeout(() => s.canal?.cerrar(), 400);
    s.capa.remove();
}
