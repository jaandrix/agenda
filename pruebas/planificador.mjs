// Planificador, rutinas, notas y estudios: el código real de la app en Node, con el reloj puesto a mano y datos inventados.
//     node --test pruebas/planificador.mjs
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { cargarApp } from './finanzas.mjs';

process.env.TZ = 'Europe/Madrid';
const { ctx, run } = cargarApp();
run(`{
    const Real = Date;
    globalThis.__ahora = Real.now();
    Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(__ahora); } static now() { return __ahora; } };
}`);
const reloj = local => { ctx.__ahora = new Date(local).getTime(); };
const deApp = c => JSON.parse(run(`JSON.stringify(${c})`) ?? 'null');
run(`globalThis.__guardados = 0; saveData = async () => { __guardados++; }; showToast = () => {}; showToastConDeshacer = (m, f) => { globalThis.__deshacer = f; }; render = () => {}; renderMobileShell = () => {}; closeModal = () => {}; currentView = 'planner';
    entries = []; filteredEntries = []; habits = []; notes = []; recurringTasks = []; servicios = {}; agendaLaboral = null;`);
const bajoDemanda = f => run(readFileSync(new URL(`../js/bajo-demanda/${f}.js`, import.meta.url), 'utf8'));
const planner = (days, backlog = [], mas = {}) => { ctx.__p = JSON.stringify({ days, backlog, ...mas }); run('dayPlanner = JSON.parse(__p)'); };

test('la duración es opcional: sin ella no queda clave, y sobrevive a pasar a hoy y a rehacer la tarea de un trabajo', async () => {
    reloj('2026-12-28T10:00:00');
    assert.deepEqual(deApp(`duracionPoner({ id: 'a' }, '')`), { id: 'a' });
    assert.deepEqual(deApp(`duracionPoner({ id: 'a' }, '45')`), { id: 'a', duracion: 45 });
    assert.deepEqual(deApp(`duracionPoner({ id: 'a', duracion: 45 }, 'x')`), { id: 'a' });
    assert.equal(run('duracionTexto(90)'), '1 h 30 min');
    assert.equal(run('duracionTexto(120)'), '2 h');
    planner({}, [{ id: 'b1', title: 'Con', done: false, duracion: 30 }, { id: 'b2', title: 'Sin', done: false }]);
    await run(`scheduleBacklogTaskToday('b1')`);
    await run(`scheduleBacklogTaskToday('b2')`);
    assert.deepEqual(deApp(`dayPlanner.days['2026-12-28'].map(t => t.duracion ?? null)`), [30, null]);
    run(`studies = { subjects: [{ id: 's', name: 'Historia', exams: [], assignments: [{ id: 'w', title: 'Ensayo', date: '2026-12-30' }] }], schedule: {}, quickNotes: [] };
        syncAssignmentPlannerItem(studies.subjects[0], studies.subjects[0].assignments[0]);
        findLinkedPlannerItem('w').duracion = 60;
        syncAssignmentPlannerItem(studies.subjects[0], studies.subjects[0].assignments[0]);`);
    assert.equal(run(`findLinkedPlannerItem('w').duracion`), 60);
});

test('lo que cabe resta eventos, clases y tareas con hora, solo desde ahora, y no inventa lo que no tiene duración', () => {
    bajoDemanda('dia');
    reloj('2026-12-28T10:00:00');
    run(`studies = { subjects: [], schedule: { lun: [{ time: '12:00', endTime: '13:30', subject: 'Historia' }] }, quickNotes: [] };
        entries = [
            { id: 'e1', type: 'event', title: 'Dentista', date: '2026-12-28', time: '16:00', endTime: '16:45' },
            { id: 'e2', type: 'event', title: 'Café', date: '2026-12-28', time: '18:00' },
            { id: 'e3', type: 'event', title: 'Cumple de Nora', date: '2026-12-28' },
            { id: 'e4', type: 'event', title: 'Guardia', date: '2026-12-28', time: '22:00', endTime: '02:00' },
            { id: 'e5', type: 'subscription', title: 'Música', renewalDay: 28, amount: 5 },
        ];`);
    planner({ '2026-12-28': [
        { id: 'a', title: 'Llamar', time: '14:00', duracion: 30, done: false }, { id: 'b', title: 'Ya está', time: '11:00', duracion: 60, done: true },
        { id: 'c', title: 'Informe', time: '', duracion: 90, done: false }, { id: 'd', title: 'Ordenar', time: '', done: false },
        { id: 'e', title: 'dentista', time: '16:00', duracion: 200, done: false },
    ] });
    const d = deApp(`huecosDelDia('2026-12-28', plannerVisibles(0), [480, 1380], 600)`);
    assert.deepEqual(d.huecos.map(h => [h.ini, h.fin]), [[600, 720], [810, 840], [870, 960], [1005, 1080], [1140, 1320]]);
    assert.equal(d.libre, 120 + 30 + 90 + 75 + 180);
    assert.deepEqual([d.piden, d.conDuracion, d.sinDuracion], [90, 1, 1]);
    assert.deepEqual(d.sinHora, ['Cumple de Nora']);
    assert.deepEqual(d.ocupado.filter(o => o.supuesta).map(o => o.titulo), ['Café']);
    assert.equal(deApp(`huecosDelDia('2026-12-28', [], [480, 1380], 1500)`).libre, 0);
});

test('notas sueltas: se editan cualquier día, conviven con la diaria, salen en el buscador y la vacía no se queda', async () => {
    reloj('2026-12-28T10:00:00');
    run(`pintarNota = () => {}; notes = [{ id: 'd1', date: '2026-12-20', content: 'Un día cualquiera', createdAt: '2026-12-20T20:00:00Z' }]; openNotaSuelta();`);
    assert.equal(run('notes.length'), 2);
    run('closeNoteDetail()');
    assert.equal(run('notes.length'), 1);
    run(`openNotaSuelta(); globalThis.__s = notes.find(n => n.suelta).id; autoSaveNote(__s, 'Medidas de la mesa: 120 x 80'); autoSaveNoteTitle(__s, 'Mesa del salón'); clearTimeout(noteSaveTimer); clearTimeout(noteTitleTimer); closeNoteDetail();`);
    reloj('2027-01-15T10:00:00');
    run(`editarNota(__s)`);
    assert.equal(run('notaEditando === __s'), true);
    run(`autoSaveNote(__s, 'Medidas: 140 x 80'); clearTimeout(noteSaveTimer); autoSaveNote('d1', 'cambiada'); clearTimeout(noteSaveTimer);`);
    assert.equal(run(`notes.find(n => n.id === __s).content`), 'Medidas: 140 x 80');
    assert.equal(run(`notes.find(n => n.id === 'd1').content`), 'Un día cualquiera');
    run('notaEditando = null');
    const html = run('renderNotes()');
    assert.ok(html.indexOf('sueltas.') > 0 && html.indexOf('Mesa del salón') < html.indexOf('Un día cualquiera'));
    assert.match(run('renderMobileNotes()'), /Mesa del salón/);
    assert.deepEqual(deApp(`searchEntriesForPalette('mesa del').filter(r => r.kind === 'note').map(r => r.text)`), ['Mesa del salón']);
    assert.ok(deApp(`barraCandidatos(null).filter(c => c.tipo === 'nota').map(c => c.titulo)`).includes('Mesa del salón'));
    run(`autoSaveNote('nada', 'x'); openWriteNote();`);
    assert.equal(run(`notes.filter(n => n.date === '2027-01-15').length`), 1);
    await run(`eliminarNotaSuelta(__s)`);
    assert.equal(run(`notes.some(n => n.suelta)`), false);
    await run('__deshacer()');
    assert.equal(run(`notes.find(n => n.suelta).title`), 'Mesa del salón');
});

test('semana de mínimos: aparta y para sin mover nada, no rompe rachas y todo vuelve solo al acabar', () => {
    reloj('2026-12-28T10:00:00');
    const dias = Object.fromEntries(['2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'].map(d => [d, true]));
    planner({ '2026-12-28': [{ id: 'a', title: 'Entregar', done: false, fechaLimite: '2026-12-30' }, { id: 'b', title: 'Limpiar', done: false }], '2026-12-29': [{ id: 'c', title: 'Recados', time: '10:00', done: false }] },
        [{ id: 'x', title: 'Algún día', done: false }]);
    ctx.__h = JSON.stringify([{ id: 'h1', texto: 'Correr', activo: true, completadas: dias }, { id: 'h2', texto: 'Leer', activo: true, completadas: dias },
        { id: 'h3', texto: 'Nadar', activo: true, frecuencia: { tipo: 'semana', veces: 2 }, completadas: { '2026-12-15': true, '2026-12-17': true, '2026-12-22': true, '2026-12-24': true } }]);
    run(`habits = JSON.parse(__h); recurringTasks = [{ id: 'r', texto: 'Regar', activo: true, frecuencia: 'diaria', completadas: {} }];`);
    assert.deepEqual(deApp(`minimosPropuestos('2026-12-31').tareas`), ['a']);
    run(`minimosAplicar('2026-12-28', '2026-12-31', { tareas: ['a'], recurrentes: [], rutinas: ['h2'], sinDia: false })`);
    assert.deepEqual(deApp(`[plannerVisibles(0).map(t => t.id), plannerVisibles(1).map(t => t.id), backlogVisibles().length, recurringTasksDueToday().length, plannerItemsForOffset(0).length]`), [['a'], [], 0, 0, 2]);
    assert.deepEqual(deApp(`migratePlannerData(JSON.parse(JSON.stringify(dayPlanner))).minimos.hasta`), '2026-12-31');
    assert.match(run('renderPlanner()'), /mínimos hasta el/);
    // Se cierra la app a medias y no se vuelve a abrir hasta después del final.
    reloj('2027-01-02T10:00:00');
    const hoy = deApp(`plannerVisibles(0).map(t => [t.id, !!t.arrastrado, 'apartada' in t])`);
    assert.deepEqual(hoy.sort(), [['a', true, false], ['b', false, false], ['c', false, false]]);
    assert.equal(run('backlogVisibles().length'), 1);
    assert.equal(run('minimosPeriodo()'), null);
    run(`habits[0].completadas['2027-01-01'] = true`);
    assert.equal(run('habitStreak(habits[0])'), 6);
    assert.equal(run('habitStreak(habits[1])'), 0);
    assert.equal(run('habitStreak(habits[2])'), 2);
    run(`habits[2].completadas['2027-01-05'] = habits[2].completadas['2027-01-06'] = true`);
    assert.equal(run(`habitStreak(habits[2], '2027-01-07')`), 3);
    assert.equal(run(`habitMejorRacha(habits[2], '2027-01-07')`), 3);
});

test('semana de mínimos: terminar antes lo devuelve todo ya y conserva los días ya parados', () => {
    reloj('2026-12-28T10:00:00');
    planner({ '2026-12-28': [{ id: 'b', title: 'Limpiar', done: false }] });
    run(`habits = [{ id: 'h1', texto: 'Correr', activo: true, completadas: { '2026-12-27': true } }]; recurringTasks = []; minimosAplicar('2026-12-28', '2027-01-03', {})`);
    // Al llegar otra versión sin \`minimos\`, el aviso sigue saliendo de las marcas.
    assert.equal(run(`(() => { const m = dayPlanner.minimos; delete dayPlanner.minimos; const p = minimosPeriodo().hasta; dayPlanner.minimos = m; return p; })()`), '2027-01-03');
    reloj('2026-12-30T10:00:00');
    assert.equal(run('plannerVisibles(0).length'), 0);
    run('minimosTerminar()');
    assert.deepEqual(deApp(`plannerVisibles(0).map(t => [t.id, !!t.arrastrado])`), [['b', false]]);
    assert.deepEqual(deApp(`habits[0].pausas.map(p => [p.desde, p.hasta])`), [['2026-12-28', '2026-12-29']]);
    run(`habits[0].completadas['2026-12-30'] = true`);
    assert.equal(run('habitStreak(habits[0])'), 2);
    assert.equal(run('minimosPeriodo()'), null);
});

test('semana de mínimos: ponerla en un dispositivo y marcar o añadir tareas en otro no pierde nada', () => {
    reloj('2026-12-28T10:00:00');
    const base = { days: { '2026-12-28': [{ id: 'a', title: 'A', done: false }, { id: 'b', title: 'B', done: false }] }, backlog: [] };
    planner(base.days);
    run(`minimosAplicar('2026-12-28', '2027-01-03', { tareas: ['a'] })`);
    const local = deApp('dayPlanner'), nube = structuredClone(base);
    nube.days['2026-12-28'][0].done = true;
    nube.days['2026-12-28'].push({ id: 'n', title: 'Nueva', done: false });
    ctx.__f = JSON.stringify([base, local, nube]);
    const r = deApp(`fusionarTresBandas(...JSON.parse(__f).map(v => PREPARAR_FUSION.dayPlanner(v)))`);
    assert.deepEqual(r.days['2026-12-28'].map(t => [t.id, !!t.done, !!t.apartada]).sort(), [['a', true, false], ['b', false, true], ['n', false, false]]);
    assert.equal(r.minimos.hasta, '2027-01-03');
});

test('modo una cosa: primero lo que está en marcha, «luego.» lo deja para después y se marca de verdad', () => {
    reloj('2026-12-28T10:00:00');
    run(`habits = []; recurringTasks = [{ id: 'r', texto: 'Regar', activo: true, frecuencia: 'diaria', completadas: {} }]; entries = [{ id: 'e', type: 'event', title: 'Dentista', date: '2026-12-28', time: '10:40', endTime: '11:00' }]; unaSaltadas = [];`);
    planner({ '2026-12-28': [{ id: 'a', title: 'Informe', time: '09:30', done: false }, { id: 'b', title: 'Alta', time: '', prioridad: 'alta', done: false }, { id: 'c', title: 'Baja', time: '', prioridad: 'baja', done: false }, { id: 'd', title: 'Tarde', time: '18:00', done: false }] });
    const cola = () => deApp(`(({ actual, siguiente }) => [actual?.title, siguiente?.title])(unaCosaCola())`);
    assert.deepEqual(cola(), ['Informe', 'Dentista']);
    run(`unaLuego('a')`);
    assert.equal(cola()[0], 'Alta');
    run(`unaHecha('b', false)`);
    assert.equal(run(`plannerItemsForOffset(0).find(t => t.id === 'b').done`), true);
    assert.equal(cola()[0], 'Baja');
    reloj('2026-12-28T10:45:00');
    assert.equal(cola()[0], 'Dentista');
    reloj('2026-12-28T11:05:00');
    run(`unaHecha('c', false)`);
    assert.deepEqual(cola(), ['Regar', 'Tarde']);
    run(`unaHecha('r', true); unaHecha('d', false); unaHecha('a', false)`);
    assert.equal(run('unaCosaCola().actual'), null);
});

test('cierre tranquilo: mueve solo lo elegido, no toca las entregas y se deshace', () => {
    reloj('2026-12-28T22:00:00');
    planner({ '2026-12-28': [{ id: 'a', title: 'A', time: '10:00', arrastrado: true, fechaPrevista: '2026-12-27', done: false }, { id: 'b', title: 'B', time: '11:00', proyectoTareaId: 't', done: false }, { id: 'c', title: 'C', done: false }, { id: 'l', title: 'Entrega', linkedAssignmentId: 'w', done: false }] });
    const antes = deApp('dayPlanner.days["2026-12-28"]');
    run(`globalThis.__antes = cierreMover({ a: 'manana', b: 'sindia', c: 'dejar', l: 'manana' })`);
    assert.deepEqual(deApp(`plannerItemsForOffset(0).map(t => t.id)`), ['c', 'l']);
    assert.deepEqual(deApp(`plannerItemsForOffset(1)`), [{ id: 'a', title: 'A', time: '10:00', done: false }]);
    assert.deepEqual(deApp(`dayPlanner.backlog`), [{ id: 'b', title: 'B', proyectoTareaId: 't', done: false }]);
    run('cierreDeshacer(__antes)');
    assert.deepEqual(deApp(`plannerItemsForOffset(0)`).sort((x, y) => x.id.localeCompare(y.id)), antes);
    assert.deepEqual(deApp(`[plannerItemsForOffset(1).length, dayPlanner.backlog.length]`), [0, 0]);
});

test('repartir el temario: hacia atrás desde el examen, sin tocar nada hasta aplicarlo, se repite sin duplicar y se deshace', () => {
    bajoDemanda('estudiar');
    reloj('2026-12-28T10:00:00');
    const reparto = (n, o) => deApp(`temarioReparto(${JSON.stringify(Array.from({ length: n }, (_, i) => i + 1))}, ${JSON.stringify({ desde: '2026-12-28', ...o })})`);
    // Más días que temas: el último cae justo antes del repaso y se espacian hacia atrás.
    assert.deepEqual(reparto(3, { examen: '2027-01-04', repaso: 1 }), [{ fecha: '2026-12-29', temas: [1] }, { fecha: '2026-12-31', temas: [2] }, { fecha: '2027-01-02', temas: [3] }]);
    // Más temas que días, sin fines de semana.
    const denso = reparto(10, { examen: '2027-01-04', sinDias: [0, 6] });
    assert.deepEqual(denso.map(d => d.fecha), ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01']);
    assert.deepEqual(denso.flatMap(d => d.temas), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    assert.ok(denso.every(d => d.temas.length === 2));
    assert.deepEqual(reparto(2, { examen: '2026-12-29', repaso: 3 }), []);

    planner({ '2026-12-28': [{ id: 'x', title: 'Otra', done: false }] });
    run(`studies = { subjects: [{ id: 's', name: 'Historia', assignments: [], exams: [{ id: 'ex', title: 'Final', date: '2027-01-04' }] }], schedule: {}, quickNotes: [] };
        estudiar = { temas: [{ id: 't1', asignaturaId: 's', nombre: 'Roma' }, { id: 't2', asignaturaId: 's', nombre: 'Grecia' }, { id: 't3', asignaturaId: 's', nombre: 'Egipto', hecho: true }] };`);
    const html = run(`(() => { openRepartirTemario('s'); return renderReparto(); })()`);
    assert.match(html, /Roma/);
    assert.doesNotMatch(html, /Egipto/);
    assert.equal(run(`repartoTareas('ex').length`), 0);
    run(`globalThis.__d = repartoPoner(repartoCalculo().dias, 'ex', 'Historia', '60')`);
    assert.equal(run(`repartoTareas('ex').length`), 2);
    run(`globalThis.__d2 = repartoPoner(repartoCalculo().dias, 'ex', 'Historia', '')`);
    assert.equal(run(`repartoTareas('ex').length`), 2);
    run(`__d2()`);
    assert.deepEqual(deApp(`repartoTareas('ex').map(t => t.duracion)`), [60, 60]);
    run(`dayPlanner.days['2026-12-28'].push({ id: 'p', title: 'estudiar: Roma', temaId: 't1', examenId: 'ex', done: false }); togglePlannerItemDone('p', 0)`);
    assert.equal(run(`estudiar.temas[0].hecho`), true);
    run(`__d()`);
    assert.equal(run(`plannerItemsForOffset(0).some(t => t.id === 'x')`), true);
});

test('las rutinas acaban el día a las 4:00: a la 1:30 aún se marca ayer, y la racha y las bolitas van con él', () => {
    run(`currentView = 'habits'; habits = [{ id: 'h', texto: 'Leer', activo: true, completadas: { '2026-12-26': true, '2026-12-27': true } }]; recurringTasks = [];`);
    reloj('2026-12-29T01:30:00');
    run(`repintarRutina = () => {}; toggleHabitToday('h')`);
    assert.deepEqual(deApp(`Object.keys(habits[0].completadas).sort()`), ['2026-12-26', '2026-12-27', '2026-12-28']);
    assert.equal(run('habitStreak(habits[0])'), 3);
    assert.deepEqual(deApp('rutinasResumenHoy()'), { total: 1, hechas: 1 });
    assert.match(run('renderRutina(habits[0])'), /on  hoy"[^>]*'2026-12-28'/);
    assert.doesNotMatch(run('renderRutina(habits[0])'), /2026-12-29/);
    reloj('2026-12-29T04:00:00');
    assert.deepEqual(deApp('rutinasResumenHoy()'), { total: 1, hechas: 0 });
    assert.equal(run('habitStreak(habits[0])'), 3);
    run(`currentView = 'planner'`);
});

test('hoy en papel: junta eventos, clases, tareas y rutinas del día, escapa los textos y la semana son siete bandas', () => {
    bajoDemanda('papel');
    reloj('2026-12-28T10:00:00');
    run(`studies = { subjects: [], schedule: { lun: [{ time: '12:00', endTime: '13:30', subject: 'Historia' }] }, quickNotes: [] }; recurringTasks = [];
        entries = [{ id: 'e1', type: 'event', title: 'Dentista <b>', date: '2026-12-28', time: '16:00', endTime: '16:45' }, { id: 'e2', type: 'event', title: 'Comida', date: '2026-12-30', time: '14:00' }];
        habits = [{ id: 'h', texto: 'Leer', activo: true, completadas: {} }];`);
    planner({ '2026-12-28': [{ id: 'a', title: 'Llamar', time: '09:00', duracion: 30, done: false }, { id: 'b', title: 'Ya hecha', time: '', done: true }] });
    assert.deepEqual(deApp(`papelCosas('2026-12-28').map(c => [c.hora, c.titulo, !!c.casilla])`), [['09:00', 'Llamar', true], ['12:00', 'Historia', false], ['16:00', 'Dentista <b>', false]]);
    const dia = run(`papelDia('2026-12-28')`);
    assert.match(dia, /Dentista &lt;b&gt;/);
    assert.match(dia, /Leer/);
    const semana = run(`papelSemana('2026-12-28')`);
    assert.equal(semana.split('papel-banda').length - 1, 7);
    assert.match(semana, /Comida/);
});

test('carta con llave: cerrada no enseña el texto en ningún sitio, se abre por fecha, examen, viaje u objetivo, y no pierde nada', async () => {
    bajoDemanda('carta');
    reloj('2026-12-28T10:00:00');
    run(`entries = [{ id: 'v', type: 'travel', title: 'Oporto', startDate: '2027-01-02', endDate: '2027-01-05' }, { id: 'g', type: 'goal', title: 'Correr 10 km', status: 'Pendiente' }];
        studies = { subjects: [{ id: 's', name: 'Historia', assignments: [], exams: [{ id: 'ex', title: 'Final', date: '2027-01-10', grade: '' }, { id: 'viejo', title: 'Parcial', grade: '7,5' }] }], schedule: {}, quickNotes: [] };
        notes = ['a', 'b', 'c', 'd'].map(id => ({ id, suelta: true, date: '', title: 'Para luego', content: 'secreto ' + id, createdAt: '2026-12-20T10:00:00Z', updatedAt: '2026-12-20T10:00:00Z' }));`);
    assert.deepEqual(deApp(`cartaMotivos().map(m => m.id)`), ['ex', 'v', 'g']);
    run(`const __m = Object.fromEntries(cartaMotivos().map(m => [m.tipo, m]));
        cartaCerrar(notes[0], { hasta: '2027-01-03' }); cartaCerrar(notes[1], { cuando: __m.examen }); cartaCerrar(notes[2], { cuando: __m.viaje }); cartaCerrar(notes[3], { cuando: __m.objetivo });`);
    assert.equal(run('notasSueltas().length'), 4);
    assert.doesNotMatch(run(`renderNotes() + renderMobileNotes() + notes.map(renderNoteDetail).join('')`), /secreto/);
    assert.match(run('renderNoteDetail(notes[1])'), /No es un cifrado/);
    assert.equal(run(`searchEntriesForPalette('secreto').length`), 0);
    run(`autoSaveNote('a', 'pisada'); editarNota('a')`);
    assert.equal(run('notes[0].carta.texto'), 'secreto a');
    assert.deepEqual(deApp('notes.map(cartaLista)'), [false, false, false, false]);
    run(`globalThis.confirm = () => false`);
    await run(`abrirCarta('a')`);
    assert.equal(run('cartaCerrada(notes[0])'), true);
    reloj('2027-01-06T10:00:00');
    run(`studies.subjects[0].exams[0].grade = '4,9'`);
    assert.deepEqual(deApp('notes.map(cartaLista)'), [true, false, true, false]);
    run(`studies.subjects[0].exams[0].grade = '5'; entries[1].status = 'Completado'`);
    assert.deepEqual(deApp('notes.map(cartaLista)'), [true, true, true, true]);
    await run(`abrirCarta('b')`);
    assert.deepEqual(deApp(`[notes[1].content, 'texto' in notes[1].carta, notaEditable(notes[1])]`), ['secreto b', false, true]);
});
