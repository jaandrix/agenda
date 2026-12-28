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

// ------------------------------------------------------------
//  SEMANA DE MÍNIMOS. Tú eliges los días y lo imprescindible; el resto se aparta con una marca en cada cosa
//  (tareaApartada y enPausa, en planificador.js), así que nada cambia de sitio ni se puede perder.
// ------------------------------------------------------------
let minimosForm = null;

function minimosTareasEntre(hasta) {
    resetDayPlannerIfNeeded();
    return Object.keys(dayPlanner.days).filter(k => k <= hasta).sort().flatMap(k => dayPlanner.days[k].filter(t => !t.done).map(t => ({ t, k })));
}
const minimosRutinas = () => habits.filter(h => h.activo !== false);
const minimosRecurrentes = () => recurringTasks.filter(t => t.activo);

// Marcado de entrada: lo que vence esos días, las entregas de Estudios y lo que solo toca una vez al mes.
function minimosPropuestos(hasta) {
    return {
        tareas: minimosTareasEntre(hasta).filter(({ t }) => t.linkedAssignmentId || (t.fechaLimite && t.fechaLimite <= hasta)).map(({ t }) => t.id),
        recurrentes: minimosRecurrentes().filter(t => t.frecuencia === 'mensual').map(t => t.id),
    };
}

// `dejar` es lo imprescindible: { tareas, recurrentes, rutinas (ids), sinDia (true los deja a la vista) }.
function minimosAplicar(desde, hasta, dejar) {
    minimosTerminar();
    const id = 'min_' + Date.now(), quedan = l => new Set(l || []);
    const tareas = quedan(dejar.tareas), recurrentes = quedan(dejar.recurrentes), rutinas = quedan(dejar.rutinas);
    minimosTareasEntre(hasta).forEach(({ t }) => { if (!tareas.has(t.id)) t.apartada = { desde, hasta }; });
    if (!dejar.sinDia) dayPlanner.backlog.forEach(t => { if (!t.done) t.apartada = { desde, hasta }; });
    const pausar = x => { x.pausas = [...(x.pausas || []), { id, desde, hasta }]; };
    minimosRecurrentes().filter(t => !recurrentes.has(t.id)).forEach(pausar);
    minimosRutinas().filter(h => !rutinas.has(h.id)).forEach(pausar);
    dayPlanner.minimos = { id, desde, hasta };
}

// Las pausas ya pasadas se quedan: son las que dicen que esos días no rompen la racha.
function minimosQuitarPausa(x, hoy = currentPlannerDayKey()) {
    if (!x.pausas) return;
    const ayer = servMasDias(hoy, -1);
    x.pausas = x.pausas.map(p => p.hasta < hoy ? p : { ...p, hasta: ayer }).filter(p => p.desde <= p.hasta);
    if (!x.pausas.length) delete x.pausas;
}
function minimosTodasLasTareas() { return [...Object.values(dayPlanner.days).flat(), ...dayPlanner.backlog]; }
function minimosTerminar() {
    resetDayPlannerIfNeeded();
    minimosTodasLasTareas().forEach(t => { delete t.apartada; });
    [...recurringTasks, ...habits].forEach(x => minimosQuitarPausa(x));
    delete dayPlanner.minimos;
}

async function minimosGuardar(mensaje, deshacer) {
    closeModal();
    render();
    if (deshacer) showToastConDeshacer(mensaje, deshacer); else showToast(mensaje);
    try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
}

function minimosFila(tipo, id, titulo, sub, marcada) {
    return `<label class="minimos-fila"><input type="checkbox" class="planner-item-check" data-tipo="${tipo}" data-id="${escapeHtml(id)}" ${marcada ? 'checked' : ''}><span>${escapeHtml(titulo)}${sub ? ` <small>${escapeHtml(sub)}</small>` : ''}</span></label>`;
}

function renderMinimosLista() {
    const f = minimosForm, on = (tipo, id) => f[tipo].has(id);
    const grupo = (titulo, filas) => filas.length ? `<div class="minimos-grupo">${titulo}</div>${filas.join('')}` : '';
    const nSin = dayPlanner.backlog.filter(t => !t.done).length;
    const html = grupo('tareas.', minimosTareasEntre(f.hasta).map(({ t, k }) => minimosFila('tareas', t.id, t.title, `${fechaEs(k, { weekday: 'short', day: 'numeric' })}${t.fechaLimite ? `, límite el ${fechaEs(t.fechaLimite, { day: 'numeric', month: 'short' })}` : ''}`, on('tareas', t.id))))
        + grupo('recurrentes.', minimosRecurrentes().map(t => minimosFila('recurrentes', t.id, t.texto, '', on('recurrentes', t.id))))
        + grupo('rutinas.', minimosRutinas().map(h => minimosFila('rutinas', h.id, h.texto, '', on('rutinas', h.id))))
        + (nSin ? grupo('pendientes sin día.', [minimosFila('sinDia', 'todos', 'dejarlos a la vista', String(nSin), on('sinDia', 'todos'))]) : '');
    return html || '<p class="cabe-linea">no hay nada que apartar esos días.</p>';
}

function minimosLeer() {
    document.querySelectorAll('#minimos-lista input[data-tipo]').forEach(i => minimosForm[i.dataset.tipo][i.checked ? 'add' : 'delete'](i.dataset.id));
}
function minimosFechas() {
    minimosLeer();
    const desde = document.getElementById('minimos-desde').value, hasta = document.getElementById('minimos-hasta').value;
    if (!desde || !hasta) return;
    const antes = minimosForm.hasta;
    Object.assign(minimosForm, { desde, hasta });
    if (hasta > antes) minimosPropuestos(hasta).tareas.forEach(id => minimosForm.tareas.add(id));
    document.getElementById('minimos-lista').innerHTML = renderMinimosLista();
}

function openMinimos() {
    if (minimosPeriodo()) { openMinimosEnCurso(); return; }
    const hoy = currentPlannerDayKey(), hasta = servMasDias(hoy, 6), p = minimosPropuestos(hasta);
    minimosForm = { desde: hoy, hasta, tareas: new Set(p.tareas), recurrentes: new Set(p.recurrentes), rutinas: new Set(), sinDia: new Set() };
    openSheet({ mode: 'editor', content: `
        <div class="modal-title">semana de mínimos.</div>
        <p class="cabe-linea">Para unos días en los que solo puedes con lo justo. Marca lo imprescindible: el resto se aparta, las rutinas se paran sin romper la racha y, al acabar, todo vuelve solo.</p>
        <div class="minimos-fechas">
            <div><label class="modal-label" for="minimos-desde">Desde</label><input type="date" id="minimos-desde" class="modal-input" value="${hoy}" min="${hoy}" onchange="minimosFechas()"></div>
            <div><label class="modal-label" for="minimos-hasta">Hasta</label><input type="date" id="minimos-hasta" class="modal-input" value="${hasta}" min="${hoy}" onchange="minimosFechas()"></div>
        </div>
        <div class="modal-label">Lo imprescindible</div>
        <div id="minimos-lista">${renderMinimosLista()}</div>
        <p class="cabe-linea">Tus eventos, clases y citas no se tocan. Lo que apuntes durante esos días se ve como siempre.</p>
        <button class="btn-modal-primary" onclick="minimosEmpezar()">empezar.</button>` });
}

function minimosEmpezar() {
    minimosFechas();
    const { desde, hasta, tareas, recurrentes, rutinas, sinDia } = minimosForm;
    if (hasta < desde || desde < currentPlannerDayKey()) { showToast('Revisa las fechas: el final va después del principio.', true); return; }
    minimosAplicar(desde, hasta, { tareas, recurrentes, rutinas, sinDia: sinDia.has('todos') });
    minimosGuardar('Mínimos puestos.', () => { minimosTerminar(); minimosGuardar('Todo vuelve a su sitio.'); });
}

function openMinimosEnCurso() {
    const p = minimosPeriodo(), hoy = currentPlannerDayKey();
    if (!p) { closeModal(); return; }
    const viva = x => (x.pausas || []).some(q => q.hasta >= hoy);
    const fila = (tipo, id, titulo) => `<div class="minimos-fila"><span>${escapeHtml(titulo)}</span><button class="pl-enlace" onclick="minimosTraer('${tipo}','${jsAttr(id)}')" aria-label="traer ${escapeHtml(titulo)}">traer.</button></div>`;
    const grupo = (titulo, filas) => filas.length ? `<div class="minimos-grupo">${titulo}</div>${filas.join('')}` : '';
    const dia = iso => fechaEs(iso, { weekday: 'long', day: 'numeric', month: 'long' });
    openSheet({ mode: 'detalle', content: `
        <div class="modal-title">semana de mínimos.</div>
        <p class="cabe-linea">${p.desde > hoy ? `Empieza el ${dia(p.desde)} y acaba` : 'Acaba'} el ${dia(p.hasta)}. Al día siguiente vuelve todo solo, aunque no abras Bitácora.</p>
        ${grupo('tareas apartadas.', minimosTodasLasTareas().filter(t => t.apartada && !t.done).map(t => fila('tareas', t.id, t.title)))}
        ${grupo('recurrentes en pausa.', recurringTasks.filter(viva).map(t => fila('recurrentes', t.id, t.texto)))}
        ${grupo('rutinas en pausa.', habits.filter(viva).map(h => fila('rutinas', h.id, h.texto)))}
        <button class="btn-modal-primary" onclick="minimosAcabarYa()">terminar ya.</button>` });
    enfocarSiTeclado(() => document.querySelector('#modal-container .btn-modal-primary'));
}

function minimosAcabarYa() { minimosTerminar(); minimosGuardar('Todo vuelve a su sitio.'); }

async function minimosTraer(tipo, id) {
    if (tipo === 'tareas') minimosTodasLasTareas().filter(t => t.id === id).forEach(t => { delete t.apartada; });
    else (tipo === 'rutinas' ? habits : recurringTasks).filter(x => x.id === id).forEach(x => minimosQuitarPausa(x));
    openMinimosEnCurso();
    repintarTrasModal();
    try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
}
