// Modo cocina: una receta paso a paso, en letra grande y con la pantalla encendida. Los tiempos salen del propio texto
// de los pasos; aquí no se inventa ninguno.
let cocina = null, cocinaRelojes = [], cocinaTic = null, cocinaAudio = null, cocinaPantalla = null;

function cocinaPasos(texto) {
    const lineas = String(texto || '').split(/\n+/).map(l => l.replace(/^\s*(?:\d+\s*[.)]-?|[-•*])\s*/, '').trim()).filter(Boolean);
    return lineas.length === 1 ? lineas[0].split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑ¿¡])/).map(x => x.trim()).filter(Boolean) : lineas;
}

const COCINA_TIEMPO = /(?<![\p{L}\d])(?:(hora y media)|(tres cuartos de hora)|(media hora)|(cuarto de hora)|(\d+(?:[.,]\d+)?|una?|dos|tres)(?:\s*(?:-|–|a|o)\s*\d+(?:[.,]\d+)?)?\s*(horas?|h|minutos?|min|segundos?|seg)(?!\p{L})(?:\s+y\s+(?:(media)|(cuarto)|(\d+)\s*(?:minutos?|min))(?!\p{L}))?)/giu;
// De «10 a 12 minutos» avisa a los 10: mejor mirarlo antes de tiempo que después.
function cocinaTiempos(paso) {
    return [...String(paso).matchAll(COCINA_TIEMPO)].map(m => {
        if (m[1]) return { texto: m[0], seg: 5400 };
        if (m[2]) return { texto: m[0], seg: 2700 };
        if (m[3]) return { texto: m[0], seg: 1800 };
        if (m[4]) return { texto: m[0], seg: 900 };
        const n = { un: 1, una: 1, dos: 2, tres: 3 }[m[5].toLowerCase()] ?? parseFloat(m[5].replace(',', '.'));
        const u = /^h/i.test(m[6]) ? 3600 : /^m/i.test(m[6]) ? 60 : 1;
        return { texto: m[0], seg: Math.round(n * u + (m[7] ? u / 2 : m[8] ? u / 4 : m[9] ? Number(m[9]) * 60 : 0)) };
    }).filter(t => t.seg >= 10 && t.seg <= 86400);
}

function openCocina(id) {
    const r = compraReceta(id), pasos = cocinaPasos(r?.pasos);
    if (!r || !pasos.length) { showToast('Esta receta aún no tiene pasos.', true); return; }
    if (cocina?.id !== id) cocina = { id, paso: 0, listos: new Set() };
    cocina.nombre = r.nombre; cocina.ingredientes = r.ingredientes || []; cocina.pasos = pasos;
    cocina.paso = Math.min(cocina.paso, pasos.length);
    openSheet({ mode: 'editor', clase: 'hoja-cocina', content: '<div class="cocina" id="cocina"></div>', onClosed: cocinaSoltar });
    cocinaPintar();
    cocinaEncendida();
    document.addEventListener('visibilitychange', cocinaEncendida);
    document.addEventListener('keydown', cocinaTecla);
}
async function cocinaEncendida() {
    if (document.hidden || !document.getElementById('cocina')) return;
    try { cocinaPantalla = await navigator.wakeLock?.request('screen'); } catch (e) { /* sin batería o sin permiso: se cocina igual */ }
}
function cocinaSoltar() {
    document.removeEventListener('visibilitychange', cocinaEncendida);
    document.removeEventListener('keydown', cocinaTecla);
    cocinaPantalla?.release?.().catch(() => {}); cocinaPantalla = null;
}
function cocinaTecla(e) {
    if (!document.getElementById('cocina') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); cocinaIr(e.key === 'ArrowRight' ? 1 : -1); }
}
function cocinaIr(n) {
    const a = cocina.paso + n;
    if (a > cocina.pasos.length) { closeModal(); return; }
    cocina.paso = Math.max(0, a);
    cocinaPintar();
    document.querySelector('.hoja-cocina')?.scrollTo?.(0, 0);
}
function cocinaListo(i) { if (!cocina.listos.delete(i)) cocina.listos.add(i); cocinaPintar(); }

function cocinaPintar() {
    const c = document.getElementById('cocina');
    if (!c) return;
    const { paso, pasos, ingredientes, listos } = cocina, texto = paso ? pasos[paso - 1] : '', tiempos = paso ? cocinaTiempos(texto) : [];
    c.innerHTML = `
        <div class="cocina-cab"><b>${escapeHtml(cocina.nombre)}.</b><span>${paso ? `paso ${paso} de ${pasos.length}.` : 'antes de empezar.'}</span></div>
        ${paso ? `<p class="cocina-paso" aria-live="polite">${escapeHtml(texto)}</p>
            ${tiempos.length ? `<div class="cocina-tiempos">${tiempos.map((t, i) => `<button type="button" class="btn-secondary" onclick="cocinaPoner(${i})">avisar en ${escapeHtml(t.texto.replace(/\s+/g, ' '))}.</button>`).join('')}</div>` : ''}`
        : ingredientes.length ? `<div class="cocina-ingredientes">${ingredientes.map((x, i) => `<button type="button" class="${listos.has(i) ? 'listo' : ''}" aria-pressed="${listos.has(i)}" onclick="cocinaListo(${i})"><i aria-hidden="true"></i><span>${escapeHtml([x.cantidad, x.texto].filter(Boolean).join(' '))}</span></button>`).join('')}</div>`
        : '<p class="cocina-paso">Prepara lo que vayas a usar.</p>'}
        <div id="cocina-relojes"></div>
        <div class="cocina-pie"><button type="button" class="btn-secondary" onclick="cocinaIr(-1)" ${paso ? '' : 'disabled'}>anterior.</button><button type="button" class="btn-modal-primary" onclick="cocinaIr(1)">${paso === pasos.length ? 'terminar.' : paso ? 'siguiente.' : 'empezar.'}</button></div>`;
    cocinaPintarRelojes();
}

// ---------- relojes ----------
function cocinaPoner(i) {
    const t = cocinaTiempos(cocina.pasos[cocina.paso - 1])[i];
    if (!t) return;
    // El sonido solo se puede preparar dentro de un toque.
    try { cocinaAudio = cocinaAudio || new (window.AudioContext || window.webkitAudioContext)(); cocinaAudio.resume?.(); } catch (e) { cocinaAudio = null; }
    cocinaRelojes.push({ id: Date.now() + i, receta: cocina.id, nombre: `${cocina.nombre}, paso ${cocina.paso}`, fin: Date.now() + t.seg * 1000 });
    if (!cocinaTic) cocinaTic = setInterval(cocinaMirar, 500);
    cocinaPintarRelojes();
}
function cocinaQuitar(id) { cocinaRelojes = cocinaRelojes.filter(r => r.id !== id); cocinaPintarRelojes(); }
const cocinaResta = ms => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, d = n => String(n).padStart(2, '0'); return h ? `${h}:${d(m)}:${d(s % 60)}` : `${m}:${d(s % 60)}`; };
function cocinaMirar() {
    const ya = cocinaRelojes.filter(r => r.fin <= Date.now());
    if (ya.length) {
        cocinaRelojes = cocinaRelojes.filter(r => !ya.includes(r));
        ya.forEach(r => avisoVivo('se acabó el tiempo.', r.nombre, () => openCocina(r.receta), null, { dura: 20000, bien: true }));
        cocinaSonar();
        try { navigator.vibrate?.([300, 150, 300]); } catch (e) { /* sin vibración */ }
    }
    if (!cocinaRelojes.length) { clearInterval(cocinaTic); cocinaTic = null; }
    cocinaPintarRelojes();
}
function cocinaPintarRelojes() {
    const c = document.getElementById('cocina-relojes');
    if (c) c.innerHTML = cocinaRelojes.map(r => `<div class="cocina-reloj"><b>${cocinaResta(r.fin - Date.now())}</b><span>${escapeHtml(r.nombre)}</span><button type="button" class="m-mini" onclick="cocinaQuitar(${r.id})" aria-label="Quitar el aviso"><i class="ico ico-x" aria-hidden="true"></i></button></div>`).join('');
}
function cocinaSonar() {
    if (!cocinaAudio) return;
    try {
        [0, .35, .7].forEach(s => {
            const o = cocinaAudio.createOscillator(), g = cocinaAudio.createGain(), t = cocinaAudio.currentTime + s;
            o.frequency.value = 880; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.3, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .28);
            o.connect(g).connect(cocinaAudio.destination); o.start(t); o.stop(t + .3);
        });
    } catch (e) { /* el aviso se ve igual */ }
}
