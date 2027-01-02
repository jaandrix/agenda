// El mar del día (01-01-2027): abajo del todo, unido al fondo, cada cosa con hora es una ola a su hora y el sol va por
// la hora que es. En el ordenador ocupa el pie de la ventana, también por debajo de la barra lateral; en el móvil es el
// fondo de la barra de pestañas. Entero, solo en el inicio.

// El color dice de qué parte de tu vida es cada cosa: tu día (azul), tu casa (verde), lo que construyes (ámbar) y tu
// gente y tu tiempo (coral). Los valores, en css/mar.css.
const AMBITOS = [
    { id: 'dia', nombre: 'cada día', vistas: ['planner', 'habits', 'notes', 'finances'] },
    { id: 'casa', nombre: 'tu casa', vistas: ['compra', 'documents', 'actualizaciones', 'links', 'transporte', 'vault'] },
    { id: 'obra', nombre: 'lo que construyes', vistas: ['studies', 'estudiar', 'universidad', 'work', 'projects', 'goals', 'profesorado'] },
    { id: 'gente', nombre: 'tu gente y tu tiempo', vistas: ['events', 'friends', 'culture', 'travels', 'collectibles'] },
    { id: 'app', nombre: 'la app', vistas: [] },
];
const AMBITO_EVENTO = { estudios: 'obra', trabajo: 'obra', hogar: 'casa', salud: 'dia', otro: 'dia' };
function ambitoDe(x) {
    if (x.type === 'birthday' || x.type === 'travel') return 'gente';
    if (x.type === 'work' || /^lab_/.test(x.id || '') || x.linkedKind) return 'obra';
    if (x.type === 'event') return x._sus ? 'dia' : AMBITO_EVENTO[x.eventType || 'otro'] || 'gente';
    if (x.linkedAssignmentId || x.proyectoTareaId || x.temaId) return 'obra';
    if (/^desc_/.test(x.id || '')) return 'casa';
    return 'dia';
}

// Lo que tiene hora ese día, en orden. Lo apuntado como evento y como tarea cuenta una vez, como tarea (se puede marcar).
function marCosas(iso) {
    const dia = currentPlannerDayKey(), offset = Math.round((new Date(iso + 'T12:00:00') - new Date(dia + 'T12:00:00')) / 864e5);
    const tareas = (Array.isArray(dayPlanner.days?.[iso]) ? dayPlanner.days[iso] : []).filter(it => !tareaApartada(it, iso));
    const clave = (t, h) => `${String(t || '').trim().toLowerCase()}|${h || ''}`, ya = new Set(tareas.map(it => clave(it.title, it.time)));
    const ahora = new Date(), hhmm = `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`, hoy = todayISO();
    const eventos = [...getDayAllEntries(iso), ...capasDelDia(iso)].filter(e => e.type !== 'work' && e.type !== 'tarea' && !e._recurringPayment && !isCalendarLogEntry(e))
        .map(e => ({ e, hora: e.time || e.startTime || '' })).filter(x => /^\d/.test(x.hora) && !ya.has(clave(x.e.title, x.hora)))
        .map(({ e, hora }) => ({ id: e.id, hora, titulo: e.type === 'birthday' ? 'cumpleaños de ' + e.title : e.title || '', ambito: ambitoDe(e), hecha: iso < hoy || (iso === hoy && (e.endTime > hora ? e.endTime : hora) < hhmm) }));
    return [...eventos, ...tareas.filter(it => /^\d/.test(it.time || '')).map(it => ({ id: it.id, hora: it.time, titulo: it.title || '', ambito: ambitoDe(it), hecha: !!it.done, tarea: true, offset }))]
        .map(x => { const [h, m] = x.hora.split(':').map(Number); return { ...x, hora: x.hora.padStart(5, '0'), t: h + (m || 0) / 60 }; }).sort((a, b) => a.t - b.t);
}

// «te quedan cuatro cosas.»: las tareas sin hacer y los eventos de hoy que no han empezado o siguen.
const MAR_NUMEROS = ['', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez'];
function marQuedan() {
    const hoy = todayISO(), tareas = plannerVisibles(0), hhmm = new Date().toTimeString().slice(0, 5);
    const rec = recurringTasksDueToday(), recHechas = rec.filter(t => t.completadas?.[currentPlannerDayKey()]).length;
    const ya = new Set(tareas.map(t => String(t.title || '').trim().toLowerCase()));
    const eventos = getDayAllEntries(hoy).filter(e => e.type === 'event' && !isCalendarLogEntry(e) && !ya.has(String(e.title || '').trim().toLowerCase()));
    const n = tareas.filter(t => !t.done).length + rec.length - recHechas + eventos.filter(e => !e.time || (e.endTime > e.time ? e.endTime : e.time) >= hhmm).length;
    if (n) return `te queda${n === 1 ? '' : 'n'} ${MAR_NUMEROS[n] || n} ${n === 1 ? 'cosa' : 'cosas'}.`;
    return tareas.length + rec.length + eventos.length ? 'ya está todo hecho.' : 'el día está despejado.';
}

// Las olas. `cosas` con su hora decimal; cada una levanta la superficie sin que varias juntas se amontonen (se combinan,
// no se suman). `x0` y `x1`, de dónde a dónde va el día.
function marTrazar({ ancho, alto, x0, x1, nivel, cresta, ladera, cosas, paso }) {
    const de = Math.min(7, ...cosas.map(c => Math.floor(c.t))), a = Math.max(22, ...cosas.map(c => Math.ceil(c.t)));
    const x = t => x0 + (Math.min(a, Math.max(de, t)) - de) / (a - de) * (x1 - x0);
    let ultimo = -Infinity;
    const puntos = cosas.map(c => { const px = Math.max(x(c.t), ultimo + 15); ultimo = px; return px; });
    // Si al apartarlas se salen por la derecha, se corren todas lo justo.
    for (let i = puntos.length - 1, tope = x1; i >= 0 && puntos[i] > tope; i--, tope -= 15) puntos[i] = tope;
    const y = X => nivel + (cresta / 7) * Math.sin(X / (ladera * 3.5)) - cresta * (1 - puntos.reduce((p, q) => p * (1 - Math.exp(-((X - q) ** 2) / (ladera * ladera))), 1));
    const ola = (base, amp, largo, fase) => X => base - amp * Math.sin(X / largo + fase);
    const d = f => { let s = ''; for (let X = -paso; X <= ancho + paso; X += paso) s += `${s ? 'L' : 'M'}${X} ${f(X).toFixed(1)}`; return `${s}L${ancho + paso} ${alto}L${-paso} ${alto}Z`; };
    return { x, y, puntos, d, ola };
}

function marSol(m, r, hoy) {
    if (!hoy) return '';
    const ya = new Date(), t = ya.getHours() + ya.getMinutes() / 60, X = m.x(t);
    return `<circle class="mar-sol${t < 7 || t >= 21 ? ' luna' : ''}" cx="${X.toFixed(1)}" cy="${(m.y(X) - r * .42).toFixed(1)}" r="${r}"/>`;
}

// ---- móvil: el fondo de la barra de pestañas ----
function marMovil(iso) {
    const ancho = Math.round(innerWidth), alto = 218, cosas = marCosas(iso);
    const m = marTrazar({ ancho, alto, x0: 26, x1: ancho - 26, nivel: 84, cresta: 32, ladera: 18, cosas, paso: 3 });
    let libre = -99;
    const marcas = cosas.map((c, i) => {
        const X = m.puntos[i], Y = m.y(X), rotulo = X - libre >= 24; if (rotulo) libre = X;
        return `${rotulo ? `<text x="${X.toFixed(1)}" y="${(Y - 13).toFixed(1)}">${Number(c.hora.slice(0, 2))}</text>` : ''}<circle class="mar-punto a-${c.ambito}${c.hecha ? ' hecha' : ''}" cx="${X.toFixed(1)}" cy="${Y.toFixed(1)}" r="5.5"/>`;
    }).join('');
    return `<div class="m-mar" aria-hidden="true"><svg width="${ancho}" height="${alto}" viewBox="0 0 ${ancho} ${alto}">${marSol(m, 11, iso === todayISO())}<path class="mar-fondo" d="${m.d(m.y)}"/><path class="mar-agua" d="${m.d(m.y)}"/><path class="mar-agua dos" d="${m.d(m.ola(116, 6, 52, 1))}"/><path class="mar-agua tres" d="${m.d(m.ola(150, 5, 44, 3))}"/>${marcas}</svg></div>`;
}

// ---- ordenador: el pie de la ventana ----
// Con sitio debajo del calendario va alto y con los nombres encima; sin él (ventana baja, semana, día) se queda bajo y los
// nombres van en una línea. Los que no caben salen al pasar el ratón o con el teclado, igual que los demás y en lugar
// de los que pisarían.
const MAR_LADO = 62;
function marTurno(capa, cosa) {
    const x = cosa?.classList.contains('callada') ? parseFloat(cosa.style.left) : NaN;
    capa.querySelectorAll('.mar-cosa:not(.callada)').forEach(c => c.classList.toggle('cede', Math.abs(parseFloat(c.style.left) - x) < MAR_LADO * 2 - 6));
}
// Fuera del inicio no se quita: se hunde (`.mar-calma`) y queda una línea de agua al pie, para volver a subir desde ahí.
let marHtml = '', marBajo = false, marAncho = 0, marReloj = null;
function marPintar() {
    const app = document.getElementById('app');
    if (!app) return;
    const en = !mobileStandaloneActive && innerWidth > 768, calma = currentView !== 'calendar', nuevo = !document.getElementById('mar');
    app.classList.toggle('con-mar', en);
    clearTimeout(marReloj);
    if (!en) { document.getElementById('mar')?.remove(); document.getElementById('mar-cosas')?.remove(); marHtml = ''; return; }
    if (calma) app.classList.add('mar-calma');
    if (calma && !nuevo && marAncho === innerWidth) return;
    if (!calma) marReloj = setTimeout(() => { if (!document.hidden) marPintar(); }, 60000);
    const main = document.getElementById('main'), cuerpo = document.querySelector('#content .cal-cuerpo'), caja = document.getElementById('content');
    if (!cuerpo && !calma) return;
    const iso = todayISO(), ancho = innerWidth, izq = main.getBoundingClientRect().left, cosas = marCosas(iso);
    const bajo = calma ? marBajo : cuerpo.getBoundingClientRect().bottom + caja.scrollTop > innerHeight - 196;
    marBajo = bajo; marAncho = ancho;
    const alto = bajo ? 102 : 204, dentro = Math.max(0, (ancho - izq - 1120) / 2);
    const m = marTrazar({ ancho, alto, x0: izq + 60 + dentro, x1: ancho - 70 - dentro, nivel: bajo ? 30 : 104, cresta: bajo ? 9 : 28, ladera: bajo ? 36 : 49, cosas, paso: 6 });
    // Nombres sin pisarse: primero lo que queda por hacer, de lo más próximo a lo más lejano.
    const puestos = [], conNombre = new Set();
    [...cosas.keys()].sort((a, b) => cosas[a].hecha - cosas[b].hecha || a - b).forEach(i => { if (puestos.every(q => Math.abs(q - m.puntos[i]) >= MAR_LADO * 2 - 6)) { puestos.push(m.puntos[i]); conNombre.add(i); } });
    const svg = `<svg width="${ancho}" height="${alto}" viewBox="0 0 ${ancho} ${alto}">${marSol(m, bajo ? 11 : 15, true)}<path class="mar-fondo" d="${m.d(m.y)}"/><path class="mar-agua" d="${m.d(m.y)}"/><path class="mar-agua dos" d="${m.d(m.ola(alto * (bajo ? .55 : .68), 7, 120, 1))}"/><path class="mar-agua tres" d="${m.d(m.ola(alto * (bajo ? .76 : .84), 6, 95, 3))}"/></svg>`;
    const botones = cosas.map((c, i) => {
        const X = m.puntos[i], abrir = c.tarea ? `openAddPlannerItem('${jsAttr(c.id)}', ${c.offset})` : `openEntryDetail('${jsAttr(c.id)}')`;
        return `<div class="mar-cosa a-${c.ambito}${c.hecha ? ' hecha' : ''}${conNombre.has(i) ? '' : ' callada'}" style="left:${(X - izq).toFixed(1)}px;bottom:${(alto - m.y(X)).toFixed(1)}px">
            <button type="button" class="mar-nombre" onclick="${abrir}"><b>${escapeHtml(c.hora)}</b><span>${escapeHtml(c.titulo)}</span></button>
            ${c.tarea ? `<button type="button" class="mar-marca" role="checkbox" aria-checked="${c.hecha}" aria-label="${escapeHtml(c.titulo)}: hecha" title="${c.hecha ? 'desmarcar.' : 'marcar como hecha.'}" onclick="marMarcar(this, '${jsAttr(c.id)}', ${c.offset})"></button>` : `<button type="button" class="mar-marca" tabindex="-1" aria-hidden="true" onclick="${abrir}"></button>`}
        </div>`;
    }).join('');
    const html = svg + botones;
    if (html === marHtml && !nuevo) { if (!calma) app.classList.remove('mar-calma'); return; }
    marHtml = html;
    const pieza = (id, padre, antes) => document.getElementById(id) || padre.insertBefore(Object.assign(document.createElement('div'), { id }), antes);
    const fondo = pieza('mar', app, app.firstChild), capa = pieza('mar-cosas', main, document.getElementById('barra-apuntar'));
    fondo.innerHTML = svg; capa.innerHTML = botones;
    if (!capa.dataset.turno) {
        capa.dataset.turno = '1';
        for (const t of ['mouseover', 'focusin']) capa.addEventListener(t, e => marTurno(capa, e.target.closest('.mar-cosa')));
        for (const t of ['mouseout', 'focusout']) capa.addEventListener(t, e => marTurno(capa, e.relatedTarget?.closest?.('.mar-cosa')));
    }
    app.classList.toggle('mar-bajo', bajo);
    // Lo que el calendario deja libre abajo para las olas y sus nombres, contando con la barra de apuntar si está fija.
    const barra = document.getElementById('barra-apuntar');
    app.style.setProperty('--mar-escala', bajo ? .17 : .12);
    app.style.setProperty('--mar-hueco', `${Math.max(0, 122 - (barra?.classList.contains('fija') ? barra.offsetHeight : 0))}px`);
    if (calma) return;
    // La primera vez también sube desde la calma.
    if (nuevo) { app.classList.add('mar-calma'); void fondo.offsetHeight; }
    app.classList.remove('mar-calma');
}
function marMarcar(boton, id, offset) {
    const on = boton.getAttribute('aria-checked') !== 'true';
    boton.setAttribute('aria-checked', String(on));
    boton.closest('.mar-cosa').classList.toggle('hecha', on);
    togglePlannerItemDone(id, offset);
}
let marEspera = 0;
window.addEventListener('resize', () => { clearTimeout(marEspera); marEspera = setTimeout(() => { if (mobileStandaloneActive) { if (currentView === 'calendar') renderMobileShell(); } else if (document.getElementById('app')?.classList.contains('con-mar')) marPintar(); }, 120); });
