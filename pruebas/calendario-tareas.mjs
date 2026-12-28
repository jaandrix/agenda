// Las tareas del planificador en el calendario, con datos inventados.
//     node --test pruebas/calendario-tareas.mjs
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { cargarApp } from './finanzas.mjs';

process.env.TZ = 'Europe/Madrid';
const { ctx, run } = cargarApp();
run(`{
    const Real = Date;
    globalThis.__ahora = new Real('2026-12-28T10:00:00').getTime();
    Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(__ahora); } static now() { return __ahora; } };
}
saveData = async () => {}; showToast = () => {}; render = () => {}; closeModal = () => {}; repintarMarcar = () => {}; currentView = 'calendar'; mobileStandaloneActive = false;`);
const deApp = c => JSON.parse(run(`JSON.stringify(${c})`) ?? 'null');
const dia = f => deApp(`capasDelDia('${f}').map(e => [e.title, e.time, e._tarea.offset, e._tarea.hecha])`);
run(`servicios = {}; entries = [{ id: 'e1', type: 'event', title: 'Dentista', date: '2026-12-30', time: '10:00' }, { id: 'e2', type: 'event', title: 'Entrega: ensayo', date: '2026-12-30', linkedKind: 'assignments', linkedItemId: 'tr1' }];
dayPlanner = { days: {
    '2026-12-27': [{ id: 'v', title: 'Vieja' }], '2026-12-28': [{ id: 'a', title: 'Hoy', time: '09:00', done: true }],
    '2026-12-30': [{ id: 'b', title: '<i>Llamar</i>' }, { id: 'c', title: 'dentista ', time: '10:00' }, { id: 'd', title: 'trabajo pendiente. ensayo', linkedAssignmentId: 'tr1' }],
}, backlog: [{ id: 'x', title: 'Sin día' }] };`);

test('apagadas si no se eligen; al encenderlas, cada una en su día y sin repetir lo que ya es un evento', () => {
    assert.deepEqual(dia('2026-12-28'), []);
    run(`calPrefPoner({ tareas: true })`);
    assert.deepEqual(dia('2026-12-27'), []);
    assert.deepEqual(dia('2026-12-28'), [['Hoy', '09:00', 0, true]]);
    assert.deepEqual(dia('2026-12-30'), [['<i>Llamar</i>', '', 2, false]]);
    assert.deepEqual(deApp(`getDayAllEntries('2026-12-30').map(e => e.id)`), ['e1', 'e2']);
    run(`mobileStandaloneActive = true`);
    assert.deepEqual(dia('2026-12-28'), []);
    run(`mobileStandaloneActive = false`);
});

test('de madrugada el día del planificador es el anterior y se marca la tarea que toca', () => {
    ctx.__ahora = new Date('2026-12-31T02:00:00').getTime();
    assert.deepEqual(dia('2026-12-30').map(x => x[2]), [0]);
    ctx.__ahora = new Date('2026-12-28T10:00:00').getTime();
    run(`togglePlannerItemDone('b', capasDelDia('2026-12-30')[0]._tarea.offset)`);
    assert.equal(deApp(`dayPlanner.days['2026-12-30'][0].done`), true);
});

test('se pinta en la página del día, la tarjeta y los títulos, escapada y con su casilla', () => {
    for (const f of ['renderDayEntryRows', 'renderDayEntryCards', 'renderCalTitulos']) {
        const html = run(`${f}(capasDelDia('2026-12-30'), '2026-12-30')`);
        assert.ok(html.includes('&lt;i&gt;Llamar') && html.includes('es-tarea hecha') && !/<i>Llamar|undefined/.test(html), f);
    }
    assert.match(run(`renderDayEntryRows(capasDelDia('2026-12-30'), '2026-12-30')`), /role="checkbox" aria-checked="true"/);
});
