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
