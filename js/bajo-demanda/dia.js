// ============================================================
//  HERRAMIENTAS DEL DÍA (se bajan la primera vez que se abre una, desde el menú «···» del planificador)
//  Ninguna decide por ti ni se abre sola: enseñan lo que ya hay y solo cambian algo con su botón.
// ============================================================

// ------------------------------------------------------------
//  LO QUE CABE. Horas libres de un día, restando lo que ya tiene hora. Es información, no un plan.
// ------------------------------------------------------------
const CABE_FRANJA = 'bitacora-cabe-franja';
const CABE_SIN_FIN = 60;
let cabeOffset = 0;

function cabeFranja() {
    try {
        const [ini, fin] = JSON.parse(localStorage.getItem(CABE_FRANJA) || '[]');
        if (horarioMin(ini) != null && horarioMin(fin) > horarioMin(ini)) return [ini, fin];
    } catch (_) { /* sin almacenamiento */ }
    return ['08:00', '23:00'];
}
const cabeHora = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

// Lo que ocupa cada cosa con hora. Lo que acaba antes de empezar acaba al día siguiente; lo que no dice cuándo acaba
// cuenta una hora y sale marcado, para que se sepa que es una suposición.
function cabeOcupado(fecha, tareas) {
    const ocupado = [], sinHora = [];
    const poner = (titulo, ini, fin, dura) => {
        const a = horarioMin(ini);
        if (a == null) return false;
        let b = dura ? a + dura : horarioMin(fin);
        const supuesta = b == null || b === a;
        if (supuesta) b = a + CABE_SIN_FIN; else if (b < a) b += 1440;
        ocupado.push({ titulo, ini: a, fin: b, supuesta });
        return true;
    };
    getDayAllEntries(fecha).forEach(e => {
        if (e._recurringPayment || e.type === 'birthday' || String(e.id).startsWith('srv_')) return;
        const varios = e.endDate && e.endDate !== (e.date || e.startDate);
        const titulo = e.title || (e.type === 'work' ? e.company || 'trabajo' : e.destination) || 'sin título';
        if ((varios && e.type !== 'work') || !poner(titulo, e.time || e.startTime, e.endTime)) sinHora.push(titulo);
    });
    const jsDia = new Date(fecha + 'T12:00:00').getDay();
    if (!festivoDe(fecha)) {
        if (apartadoVisible('studies')) (studies.schedule?.[STUDIES_DAY_KEYS_BY_JS_DAY[jsDia]] || []).forEach(b => poner(b.subject || 'clase', b.time, b.endTime));
        if (apartadoVisible('profesorado') && !(profesorado?.festivos || []).includes(fecha)) (profesorado?.clases || []).forEach(c => (c.horario || []).filter(h => Number(h.dia) === jsDia).forEach(h => poner(c.nombre || 'clase', h.inicio, h.fin)));
    }
    // Un evento apuntado también como tarea (mismo título y hora) se cuenta una vez.
    const clave = (t, m) => `${String(t).trim().toLowerCase()}|${m}`;
    const ya = new Set(ocupado.map(o => clave(o.titulo, o.ini)));
    tareas.filter(t => t.time && !ya.has(clave(t.title, horarioMin(t.time)))).forEach(t => poner(t.title, t.time, '', duracionDe(t)));
    return { ocupado: ocupado.sort((a, b) => a.ini - b.ini || a.fin - b.fin), sinHora };
}

// Puro: con la fecha, las tareas de ese día, la franja en minutos y la hora de ahora (null si no es hoy).
function huecosDelDia(fecha, tareas, [desde, hasta], ahora = null) {
    const vivas = tareas.filter(t => !t.done);
    const { ocupado, sinHora } = cabeOcupado(fecha, vivas);
    const huecos = [];
    let cursor = ahora == null ? desde : Math.max(desde, ahora);
    ocupado.forEach(o => {
        if (o.ini > cursor) huecos.push({ ini: cursor, fin: Math.min(o.ini, hasta) });
        cursor = Math.max(cursor, o.fin);
    });
    if (cursor < hasta) huecos.push({ ini: cursor, fin: hasta });
    const utiles = huecos.filter(h => h.fin - h.ini >= 5);
    const sueltas = vivas.filter(t => !t.time);
    return {
        ocupado, sinHora, huecos: utiles,
        libre: utiles.reduce((s, h) => s + h.fin - h.ini, 0),
        piden: sueltas.reduce((s, t) => s + duracionDe(t), 0),
        conDuracion: sueltas.filter(duracionDe).length,
        sinDuracion: sueltas.filter(t => !duracionDe(t)).length,
    };
}

function cabeDatos() {
    const ahora = new Date(), fecha = currentPlannerDayKey(ahora, cabeOffset);
    const min = ahora.getHours() * 60 + ahora.getMinutes();
    const desde = cabeOffset ? null : min < 240 ? min + 1440 : min;
    return { fecha, ahora: desde, ...huecosDelDia(fecha, plannerVisibles(cabeOffset), cabeFranja().map(horarioMin), desde) };
}

function renderCabe() {
    const d = cabeDatos(), [ini, fin] = cabeFranja();
    const filas = [...d.huecos.map(h => ({ ...h, libre: true })), ...d.ocupado.filter(o => o.fin > (d.ahora ?? 0))].sort((a, b) => a.ini - b.ini || (a.libre ? 1 : -1));
    const quedan = d.libre - d.piden;
    const cosas = n => n === 1 ? 'una tarea' : `${n} tareas`;
    return `
        <div class="vista-seg" role="tablist" aria-label="día">${PLANNER_DAY_TABS.map(t => `<button role="tab" aria-selected="${cabeOffset === t.offset}" onclick="cabeOffset=${t.offset};pintarCabe()">${['hoy.', 'mañana.', 'pasado.'][t.offset]}</button>`).join('')}</div>
        <div class="cabe-cifra" aria-live="polite"><b>${d.libre ? duracionTexto(d.libre) : 'nada'}</b> <span>${d.libre ? (cabeOffset ? 'sin nada puesto.' : 'sin nada puesto de aquí al final del día.') : 'libre en tu franja.'}</span></div>
        ${d.conDuracion ? `<p class="cabe-linea">${cosas(d.conDuracion)} sin hora ${d.conDuracion === 1 ? 'pide' : 'piden'} ${duracionTexto(d.piden)}: ${quedan >= 0 ? (quedan ? `quedarían ${duracionTexto(quedan)}.` : 'lo justo.') : `faltan ${duracionTexto(-quedan)}.`}</p>` : ''}
        ${d.sinDuracion ? `<p class="cabe-linea">${cosas(d.sinDuracion)} sin hora no ${d.sinDuracion === 1 ? 'dice' : 'dicen'} cuánto ${d.sinDuracion === 1 ? 'dura' : 'duran'}, así que no ${d.sinDuracion === 1 ? 'está contada' : 'están contadas'}.</p>` : ''}
        ${d.sinHora.length ? `<p class="cabe-linea">sin hora, no se resta: ${escapeHtml(d.sinHora.join(', '))}.</p>` : ''}
        <ul class="cabe-lista">${filas.map(f => f.libre
            ? `<li class="cabe-libre"><span>${cabeHora(f.ini)} a ${cabeHora(f.fin)}</span><b>${duracionTexto(f.fin - f.ini)} libres</b></li>`
            : `<li><span>${cabeHora(f.ini)} a ${cabeHora(f.fin)}</span><em>${escapeHtml(f.titulo)}${f.supuesta ? ' <small>(sin hora de fin, cuenta 1 h)</small>' : ''}</em></li>`).join('')}</ul>
        <div class="cabe-franja"><label>mi día va de <input type="time" id="cabe-ini" class="modal-input" value="${ini}" onchange="cabeGuardarFranja()"></label><label>a <input type="time" id="cabe-fin" class="modal-input" value="${fin}" onchange="cabeGuardarFranja()"></label></div>`;
}

function cabeGuardarFranja() {
    const f = ['cabe-ini', 'cabe-fin'].map(id => document.getElementById(id)?.value || '');
    if (!f[0] || !f[1]) return;
    if (f[1] <= f[0]) { showToast('El final tiene que ser después del principio.', true); return; }
    try { localStorage.setItem(CABE_FRANJA, JSON.stringify(f)); } catch (_) { /* sin almacenamiento */ }
    pintarCabe();
}

function pintarCabe() {
    const c = document.getElementById('cabe-cuerpo');
    if (!c) return;
    const foco = document.activeElement?.id, pestana = document.activeElement?.getAttribute?.('role') === 'tab';
    c.innerHTML = renderCabe();
    if (foco) document.getElementById(foco)?.focus({ preventScroll: true });
    else if (pestana) c.querySelector('[role="tab"][aria-selected="true"]')?.focus({ preventScroll: true });
}

function openLoQueCabe() {
    cabeOffset = currentView === 'planner' ? plannerDayOffset : 0;
    openSheet({ mode: 'detalle', content: `
        <div class="modal-title">lo que cabe.</div>
        <p class="finance-modal-note">Lo que queda libre después de tus eventos, clases, trabajo y tareas con hora. Solo es para verlo: aquí no se coloca nada.</p>
        <div id="cabe-cuerpo">${renderCabe()}</div>` });
    enfocarSiTeclado(() => document.querySelector('#cabe-cuerpo [aria-selected="true"]'));
}
