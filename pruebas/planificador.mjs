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
