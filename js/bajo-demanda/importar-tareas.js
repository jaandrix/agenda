// ---- traer tareas de Todoist y TickTick (28-12) ----
// Todoist: el CSV de «exportar a CSV» de cada proyecto (columnas en su ayuda, «format a csv file to import into
// todoist»). TickTick: la copia de seguridad de su web; no documenta el archivo, así que se buscan las columnas por
// nombre. Lo que no se entiende (una fecha, una repetición) se queda escrito en la nota; no se inventa.
// Las claves de lo ya traído van en dayPlanner.importadas: sin ellas, una tarea hecha y archivada volvería al repetir.
let importarTareas = null;

function openImportarTareas(origen) {
    const deTodoist = origen === 'todoist';
    importarTareas = null;
    openSheet({ mode: 'detalle', content: `
        <div class="modal-title">traer de ${deTodoist ? 'todoist' : 'ticktick'}.<button class="modal-close" onclick="closeModal()" aria-label="Cerrar"><i class="ico ico-x" aria-hidden="true"></i></button></div>
        <p class="finance-modal-note" style="margin-top:0">${deTodoist
            ? 'En Todoist, desde el ordenador: abre un proyecto, menú de los tres puntos, importar y exportar, exportar a CSV. Sale un archivo por proyecto y puedes elegir varios a la vez.'
            : 'En la web de TickTick: ajustes, copia de seguridad, generar copia. Si no se reconoce, pon TickTick en inglés y vuelve a generarla.'}</p>
        <input type="file" id="importar-tareas-archivo" accept=".csv,text/csv" multiple hidden onchange="importarTareasLeer(this)">
        <button class="btn-secondary" onclick="document.getElementById('importar-tareas-archivo').click()">elegir archivo.</button>
        <div id="importar-tareas-vista" style="margin-top:14px" aria-live="polite"></div>` });
}

async function importarTareasLeer(input) {
    const archivos = [...(input.files || [])], vista = document.getElementById('importar-tareas-vista');
    input.value = '';
    const todas = [];
    let saltadas = 0;
    for (const f of archivos) {
        const r = importarTareasCsv(await f.text(), f.name);
        if (r.error) { if (vista) vista.innerHTML = `<p class="vengo-aviso" role="alert">${escapeHtml(f.name)}: ${r.error}</p>`; return; }
        todas.push(...r.tareas);
        saltadas += r.saltadas;
    }
    importarTareasPreparar(todas, saltadas);
    importarTareasPintar();
}

function importarTareasCsv(texto, nombre = '') {
    const filas = parseCsv(texto.replace(/^\uFEFF/, ''));
    const norm = c => String(c || '').trim().toLowerCase();
    const todoist = filas.findIndex(f => f.some(c => norm(c) === 'type') && f.some(c => norm(c) === 'content'));
    // TickTick pone unas líneas con la fecha y los estados antes de la cabecera.
    const ticktick = filas.findIndex(f => f.some(c => norm(c) === 'title') && f.some(c => norm(c) === 'list name'));
    const i = todoist >= 0 ? todoist : ticktick;
    if (i < 0) return { error: 'no parece una exportación de Todoist ni de TickTick.' };
    const cab = filas[i].map(norm);
    const datos = filas.slice(i + 1).map(f => k => { const j = cab.indexOf(k); return j < 0 ? '' : String(f[j] ?? '').trim(); });
    return todoist >= 0 ? importarDeTodoist(datos, nombre.replace(/\.csv$/i, '').replace(/\s*\[\d+\]$/, '')) : importarDeTickTick(datos);
}

// Las fechas de Todoist llegan como las escribió la persona, en su idioma.
const IMPORTAR_INGLES = [[/\bevery\s*day\b|\bdaily\b/, 'cada dia'], [/\bevery\s*week\b|\bweekly\b/, 'cada semana'], [/\bevery\s*month\b|\bmonthly\b/, 'cada mes'], [/\bevery other day\b/, 'cada 2 dias'], [/\bevery (\d+) days\b/, 'cada $1 dias'], [/\bevery\b/, 'cada'], [/\btoday\b/, 'hoy'], [/\btomorrow\b/, 'mañana'], [/\bat\b/, 'a las'],
    ...['monday lunes', 'tuesday martes', 'wednesday miercoles', 'thursday jueves', 'friday viernes', 'saturday sabado', 'sunday domingo'].map(p => { const [a, b] = p.split(' '); return [new RegExp(`\\b${a}\\b|\\b${a.slice(0, 3)}\\b`), b]; })];
const IMPORTAR_MESES = { jan: 1, ene: 1, feb: 2, mar: 3, apr: 4, abr: 4, may: 5, jun: 6, jul: 7, aug: 8, ago: 8, sep: 9, oct: 10, nov: 11, dec: 12, dic: 12 };
function importarFechaTexto(crudo) {
    const s = apuntarNorm(crudo).trim();
    if (!s) return {};
    let hora = (/\b([01]?\d|2[0-3]):([0-5]\d)\s*(am|pm)?\b/.exec(s) || []);
    hora = hora[0] ? `${String((Number(hora[1]) % (hora[3] ? 12 : 24)) + (hora[3] === 'pm' ? 12 : 0)).padStart(2, '0')}:${hora[2]}` : '';
    const iso = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(s);
    if (iso) return { fecha: iso[0], hora };
    const mes = /\b(?:(\d{1,2})\s+(?:de\s+)?([a-z]{3})[a-z]*\.?|([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?!:))(?:,?\s+(?:de\s+)?(\d{4}))?(?!\d|:)/.exec(s);
    const repite = /\b(every|cada|todos|todas|daily|weekly|monthly|a diario)\b/.test(s);
    if (mes && !repite && IMPORTAR_MESES[mes[2] || mes[3]]) {
        const m = IMPORTAR_MESES[mes[2] || mes[3]], d = Number(mes[1] || mes[4]);
        let a = Number(mes[5]) || new Date().getFullYear();
        const f = () => `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        // Sin año, la próxima vez que toque (Todoist lo escribe así cuando es este año o el que viene).
        if (!mes[5] && f() < todayISO() && Date.now() - new Date(f() + 'T12:00:00') > 180 * 864e5) a++;
        return isoLocal(new Date(f() + 'T12:00:00')) === f() ? { fecha: f(), hora } : { duda: crudo };
    }
    const es = IMPORTAR_INGLES.reduce((t, [re, x]) => t.replace(new RegExp(re.source, 'g'), x), s);
    // Con palabras de más («every 3rd friday starting jan 5») se podría leer a medias: solo vale si se entiende entero.
    const r = interpretarApunte('zzz ' + es);
    if (apuntarNorm(r.titulo).replace(/[^a-z0-9]/g, '') !== 'zzz') return { duda: crudo };
    if (repite) return r.recurrencia ? { repite: importarRecurrencia(r.recurrencia, r.fechaDicha ? r.fecha : ''), hora: r.hora } : { duda: crudo };
    return r.fechaDicha ? { fecha: r.fecha, hora: r.hora } : { duda: crudo };
}
function importarRecurrencia(rc, desde) {
    if (rc.frecuencia === 'semanal') return { frecuencia: 'semanal', diasSemana: (rc.dias || []).map(d => APUNTAR_DIAS.indexOf(d)).filter(x => x >= 0) };
    if (rc.frecuencia === 'mensual') return { frecuencia: 'mensual', diaMes: rc.diaMes };
    if (rc.frecuencia === 'intervalo') return { frecuencia: 'intervalo', intervaloDias: Math.max(2, rc.cada || 2), intervaloInicio: desde || todayISO() };
    return { frecuencia: 'diaria' };
}

function importarDeTodoist(filas, lista) {
    const tareas = [], camino = [];
    filas.forEach(v => {
        const tipo = v('type').toLowerCase();
        if (tipo === 'note' && tareas.length) { const t = tareas[tareas.length - 1]; if (v('content')) t.notas.push(v('content')); return; }
        if (tipo !== 'task' || !v('content')) return;
        const nivel = Math.max(1, Number(v('indent')) || 1);
        const t = {
            origen: 'todoist', titulo: v('content').replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '$1 $2'), notas: v('description') ? [v('description')] : [], lista,
            prioridad: { 1: 'alta', 2: 'media', 3: 'baja' }[v('priority')] || '', ...importarFechaTexto(v('date')), subtareas: [], padre: nivel > 1 ? camino[nivel - 2] || null : null,
        };
        const min = Number(v('duration'));
        if (min > 0 && /minute/i.test(v('duration_unit'))) t.duracion = min;
        const limite = importarFechaTexto(v('deadline'));
        if (limite.fecha) t.limite = limite.fecha;
        t.clave = ['todoist', lista, t.padre?.titulo || '', t.titulo, v('date')].join('|');
        camino.length = nivel - 1;
        camino[nivel - 1] = t;
        tareas.push(t);
    });
    return { tareas: importarColgar(tareas), saltadas: 0 };
}

// Una subtarea con su propia fecha se queda como tarea suelta; las demás cuelgan de la de arriba del todo.
function importarColgar(tareas) {
    const raiz = t => { let r = t, n = 0; while (r.padre && n++ < 20) r = r.padre; return r; };
    return tareas.filter(t => {
        if (!t.padre) return true;
        if (t.fecha || t.repite || t.duda) { t.notas.push(`era parte de «${t.padre.titulo}»`); return true; }
        raiz(t).subtareas.push({ texto: t.titulo, hecha: false });
        if (t.notas.length) raiz(t).notas.push(`${t.titulo}: ${t.notas.join(' ')}`);
        return false;
    });
}

// Las fechas van en UTC; el día y la hora son los de la zona de la tarea.
function importarFechaZona(crudo, zona, todoElDia) {
    const d = new Date(crudo.replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));
    if (!crudo || isNaN(d)) return {};
    let p;
    const partes = z => Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: z, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map(x => [x.type, x.value]));
    try { p = partes(zona || undefined); } catch (e) { p = partes(undefined); }
    return { fecha: `${p.year}-${p.month}-${p.day}`, hora: todoElDia ? '' : `${p.hour}:${p.minute}` };
}
function importarRRule(crudo, fecha) {
    const r = Object.fromEntries(crudo.replace(/^RRULE:/i, '').toUpperCase().split(';').map(x => x.split('=')));
    const cada = Number(r.INTERVAL) || 1, sobra = Object.keys(r).filter(k => !['FREQ', 'INTERVAL', 'BYDAY', 'BYMONTHDAY', 'WKST', 'TT_SKIP'].includes(k));
    const dias = (r.BYDAY || '').split(',').filter(Boolean).map(d => ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'].indexOf(d));
    if (sobra.length || dias.includes(-1)) return null;
    const dia = fecha ? new Date(fecha + 'T12:00:00') : null;
    if (r.FREQ === 'DAILY' && !dias.length) return cada === 1 ? { frecuencia: 'diaria' } : { frecuencia: 'intervalo', intervaloDias: cada, intervaloInicio: fecha || todayISO() };
    if (r.FREQ === 'WEEKLY' && cada === 1 && (dias.length || dia)) return { frecuencia: 'semanal', diasSemana: dias.length ? dias : [dia.getDay()] };
    if (r.FREQ === 'WEEKLY' && dias.length <= 1 && fecha) return { frecuencia: 'intervalo', intervaloDias: cada * 7, intervaloInicio: fecha };
    const mes = Number(r.BYMONTHDAY) || (r.BYMONTHDAY ? 0 : dia?.getDate());
    if (r.FREQ === 'MONTHLY' && cada === 1 && !dias.length && mes > 0) return { frecuencia: 'mensual', diaMes: mes };
    return null;
}

function importarDeTickTick(filas) {
    let saltadas = 0;
    const porId = new Map(), tareas = [];
    filas.forEach(v => {
        const titulo = v('title');
        // 0 sin hacer; las hechas y las archivadas no se traen.
        if (v('status') && v('status') !== '0') { saltadas++; return; }
        if (!titulo || v('kind').toUpperCase() === 'NOTE') { saltadas++; return; }
        const f = importarFechaZona(v('start date') || v('due date'), v('timezone'), /^true$/i.test(v('is all day')));
        const t = { origen: 'ticktick', titulo, notas: [], lista: v('list name'), prioridad: { 5: 'alta', 3: 'media', 1: 'baja' }[v('priority')] || '', fecha: f.fecha, hora: f.hora || '', subtareas: [], padreId: v('parentid') };
        const suelto = [];
        // Los puntos de una lista van en el contenido, uno por línea con un cuadrado delante. Solo se dan por hechos los
        // rellenos (▪) cuando en esa misma tarea también los hay vacíos (▫): TickTick no documenta la diferencia.
        const distingue = v('content').includes('▫');
        v('content').split(/\r?\n/).forEach(l => { const m = /^\s*([▫▪])\s*(.+)$/.exec(l); if (m) t.subtareas.push({ texto: m[2].trim(), hecha: distingue && m[1] === '▪' }); else if (l.trim()) suelto.push(l.trim()); });
        if (suelto.length) t.notas.push(suelto.join('\n'));
        if (v('tags')) t.notas.push(v('tags').split(',').map(x => '#' + x.trim()).join(' '));
        if (v('repeat')) { const r = importarRRule(v('repeat'), t.fecha); if (r) t.repite = r; else t.seRepetia = v('repeat').replace(/^RRULE:/i, ''); }
        t.clave = 'ticktick|' + (v('taskid') ? [v('taskid'), v('created time')] : [t.lista, titulo, v('created time'), v('due date')]).join('|');
        if (v('taskid')) porId.set(v('taskid'), t);
        tareas.push(t);
    });
    tareas.forEach(t => { const p = porId.get(t.padreId); if (p && p !== t) t.padre = p; });
    return { tareas: importarColgar(tareas), saltadas };
}

const importarHuella = s => { let h = 5381, g = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h = (h * 33) ^ c; g = (g * 31) ^ c; } return (h >>> 0).toString(36) + (g >>> 0).toString(36); };
function importarTareasPreparar(tareas, saltadas = 0) {
    const ya = dayPlanner.importadas || {}, veces = new Map(), hoy = currentPlannerDayKey();
    tareas.forEach(t => {
        // Dos iguales en el mismo archivo son dos tareas.
        const n = (veces.get(t.clave) || 0) + 1;
        veces.set(t.clave, n);
        t.huella = importarHuella(t.clave + (n > 1 ? '#' + n : ''));
        t.repetida = !!ya[t.huella];
        t.elegida = !t.repetida;
        t.atrasada = !!t.fecha && !t.repite && t.fecha < hoy;
    });
    importarTareas = { tareas, saltadas };
}
function importarTareasDonde(t) {
    if (t.repite) return `se repite ${t.repite.frecuencia === 'diaria' ? 'cada día' : t.repite.frecuencia === 'semanal' ? 'los ' + t.repite.diasSemana.map(d => APUNTAR_DIAS[d]).join(', ') : t.repite.frecuencia === 'mensual' ? `el día ${t.repite.diaMes} de cada mes` : `cada ${t.repite.intervaloDias} días`}${t.hora ? ' a las ' + t.hora : ''}`;
    if (t.atrasada) return `sin día, era para el ${apuntarFechaTexto(t.fecha)}`;
    if (t.fecha) return apuntarFechaTexto(t.fecha) + (t.hora ? ' a las ' + t.hora : '');
    return t.duda ? `sin día, no entiendo «${t.duda}»` : 'sin día';
}
function importarTareasPintar() {
    const vista = document.getElementById('importar-tareas-vista');
    if (!vista || !importarTareas) return;
    const { tareas, saltadas } = importarTareas, nuevas = tareas.filter(t => !t.repetida), n = nuevas.filter(t => t.elegida).length, ya = tareas.length - nuevas.length;
    vista.innerHTML = `<p class="finance-modal-note">${[`${nuevas.length} ${nuevas.length === 1 ? 'tarea nueva' : 'tareas nuevas'}`, ya ? `${ya} ya ${ya === 1 ? 'traída' : 'traídas'}` : '', saltadas ? `${saltadas} hechas, archivadas o notas, que no se traen` : ''].filter(Boolean).join(', ')}.</p>
        ${nuevas.map(t => `<label class="importar-fila"><input type="checkbox" ${t.elegida ? 'checked' : ''} onchange="importarTareas.tareas[${tareas.indexOf(t)}].elegida=this.checked;importarTareasContar()"><span><b>${escapeHtml(t.titulo)}</b><small>${escapeHtml([importarTareasDonde(t), t.lista, t.prioridad ? 'prioridad ' + t.prioridad : '', t.subtareas.length ? `${t.subtareas.length} ${t.subtareas.length === 1 ? 'subtarea' : 'subtareas'}` : ''].filter(Boolean).join(', '))}</small></span></label>`).join('')}
        ${nuevas.length ? `<button id="importar-tareas-boton" class="btn-modal-primary" style="margin-top:16px" onclick="importarTareasCrear(this)">traer ${n}.</button>` : ''}`;
}
function importarTareasContar() {
    const b = document.getElementById('importar-tareas-boton'), n = importarTareas.tareas.filter(t => t.elegida && !t.repetida).length;
    if (b) { b.textContent = `traer ${n}.`; b.disabled = !n; }
}

async function importarTareasCrear(boton) {
    const elegidas = (importarTareas?.tareas || []).filter(t => t.elegida && !t.repetida);
    if (!elegidas.length) return;
    if (boton) boton.disabled = true;
    importarTareas = null;
    const claves = ['dayPlanner', 'recurringTasks'], antes = papeleraFoto(claves);
    dayPlanner.importadas = { ...(dayPlanner.importadas || {}) };
    const pendientes = [];
    elegidas.forEach(t => {
        // El id sale de la huella: si dos dispositivos traen el mismo archivo, la fusión ve la misma tarea.
        const id = 'imp_' + t.huella, notas = [...t.notas];
        if (t.duda) notas.push(`fecha en Todoist: ${t.duda}`);
        if (t.seRepetia) notas.push(`en TickTick se repetía: ${t.seRepetia}`);
        if (t.atrasada) notas.push(`era para el ${apuntarFechaTexto(t.fecha)}`);
        if (t.lista) notas.push(`de «${t.lista}»`);
        dayPlanner.importadas[t.huella] = 1;
        if (t.repite) {
            recurringTasks.push({ id, activo: true, completadas: {}, creada: currentPlannerDayKey(), texto: t.titulo, ...t.repite, ...(t.hora ? { hora: t.hora } : {}) });
            return;
        }
        const it = { id, title: t.titulo, notes: notas.join('\n'), done: false };
        if (t.prioridad) it.prioridad = t.prioridad;
        if (t.duracion) duracionPoner(it, t.duracion);
        if (t.limite) plazoPoner(it, t.limite);
        if (t.subtareas.length) it.subtasks = t.subtareas.map((s, k) => ({ id: `${id}_${k}`, text: s.texto, done: s.hecha }));
        if (t.fecha && !t.atrasada) (dayPlanner.days[t.fecha] = Array.isArray(dayPlanner.days[t.fecha]) ? dayPlanner.days[t.fecha] : []).push({ ...it, time: t.hora || '' });
        else pendientes.push(it);
    });
    dayPlanner.backlog = [...(dayPlanner.backlog || []), ...pendientes];
    const parche = parcheDeFotos(antes, papeleraFoto(claves));
    closeModal();
    switchView('planner');
    render();
    showToastConDeshacer(`${elegidas.length} ${elegidas.length === 1 ? 'tarea traída' : 'tareas traídas'}.`, async () => {
        deshacerParche({ parche });
        repintarTrasModal();
        try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
    });
    try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
}
