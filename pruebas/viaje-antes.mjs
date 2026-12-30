// «Antes de irte»: lo que reúne de las fechas de un viaje y lo que cambia cada botón, con su deshacer. Datos inventados.
//     node --test pruebas/viaje-antes.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { cargarApp } from './finanzas.mjs';

const { ctx, run } = cargarApp();
run(`{ const Real = Date; globalThis.__ahora = Real.now();
    Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(__ahora); } static now() { return __ahora; } }; }`);
vm.runInContext(readFileSync(new URL('../js/bajo-demanda/viaje-antes.js', import.meta.url), 'utf8'), ctx);
run(`__guardados = 0; saveData = async () => { __guardados++; }; showToast = () => {}; showToastConDeshacer = (m, fn) => { __deshacer = fn; }; render = () => {}; repintarTrasModal = () => {}; irteRepintar = () => {};`);
const j = c => JSON.parse(run(`JSON.stringify(${c})`) ?? 'null');

// Lunes 2 de marzo de 2026; el viaje, del jueves 5 al domingo 8.
function preparar(hoy = '2026-03-02', viaje = {}) {
    ctx.__ahora = new Date(hoy + 'T10:00:00').getTime();
    ctx.__v = JSON.stringify({ id: 'v', type: 'travel', title: 'Oporto', startDate: '2026-03-05', endDate: '2026-03-08', ...viaje });
    run(`__vaciar({}); blurFinances = false; irteViajeId = 'v'; apartadosConfig = { ...(apartadosConfig || {}), perfil: 'ambos' };
        entries = [JSON.parse(__v)]; studies = { subjects: [], schedule: {} }; dayPlanner = { days: {}, backlog: [] }; habits = []; recurringTasks = []; pedidos = []; agendaLaboral = null; listaCompra = null; financePro.programados = [];
        filteredEntries = [...entries]; invalidarCachesDerivadas();`);
}
const grupos = () => { run('invalidarCachesDerivadas()'); return Object.fromEntries(j(`irteGrupos(getTrip('v')).map(g => [g.id, g.lineas.map(l => [l.titulo, l.meta || ''])])`)); };
const pulsar = (grupo, linea, accion) => run(`irteGrupos(getTrip('v')).find(g => g.id === '${grupo}').lineas[${linea}].acciones[${accion}][1]()`);

test('sin nada en esas fechas, no sale ningún grupo', () => {
    preparar();
    assert.deepEqual(grupos(), {});
    preparar('2026-03-02', { endDate: '' });
    assert.deepEqual(grupos(), {}, 'un viaje de un día');
});

test('un evento que se repite sale una vez, con sus días; lo de fuera no sale', () => {
    preparar();
    run(`entries.push({ id: 'c', type: 'event', title: 'Coro', date: '2026-02-05', time: '20:00', repite: { cada: 'dia' } }, { id: 'f', type: 'event', title: 'Fuera', date: '2026-03-09' }, { id: 'd', type: 'event', title: 'Vuelo', date: '2026-03-05', time: '09:00', endTime: '10:00' });`);
    const g = grupos();
    assert.deepEqual(Object.keys(g), ['eventos']);
    assert.equal(g.eventos.length, 2);
    assert.match(g.eventos.find(l => l[0] === 'Coro')[1], /^jue 5 mar a las 20:00, .* y 1 más$/);
    assert.match(g.eventos.find(l => l[0] === 'Vuelo')[1], /de 09:00 a 10:00, el día que sales$/);
});

test('exámenes y entregas sin nota, y las clases del horario', () => {
    preparar();
    run(`studies.subjects = [{ id: 's', name: 'Química', exams: [{ id: 'x', title: 'Parcial', date: '2026-03-06', grade: '' }, { id: 'y', title: 'Ya puesto', date: '2026-03-06', grade: 7 }], assignments: [{ id: 'a', title: 'Informe', date: '2026-03-08' }, { id: 'b', title: 'Hecho', date: '2026-03-08', done: true }] }];
        studies.schedule = { viernes: [], [STUDIES_DAY_KEYS_BY_JS_DAY[5]]: [{ time: '09:00', endTime: '11:00', subject: 'Química' }] };`);
    const g = grupos();
    assert.deepEqual(g.entregas.map(l => l[0]), ['examen: Parcial', 'entrega: Informe']);
    assert.deepEqual(g.clases, [['Química', '1 clase: vie 6 mar de 09:00 a 11:00']]);
});

test('mover una tarea: antes de salir o a la vuelta, y deshacer la deja como estaba', () => {
    preparar();
    run(`dayPlanner.days['2026-03-06'] = [{ id: 't', title: 'Llamar', arrastrado: true, fechaPrevista: '2026-03-04' }, { id: 'h', title: 'Hecha', done: true }];`);
    const antes = j('dayPlanner.days');
    assert.equal(grupos().tareas.length, 1);
    pulsar('tareas', 0, 0);
    assert.deepEqual(j(`dayPlanner.days['2026-03-04']`), [{ id: 't', title: 'Llamar', arrastrado: false }]);
    run('__deshacer()');
    assert.deepEqual(j(`dayPlanner.days['2026-03-06'].find(t => t.id === 't')`), antes['2026-03-06'][0]);
    pulsar('tareas', 0, 1);
    assert.equal(run(`dayPlanner.days['2026-03-09'][0].id`), 't');
    assert.equal(grupos().tareas, undefined);
});

test('con el viaje empezado mira desde hoy y no ofrece «antes de salir»', () => {
    preparar('2026-03-06');
    run(`dayPlanner.days['2026-03-05'] = [{ id: 'a', title: 'De ayer' }]; dayPlanner.days['2026-03-07'] = [{ id: 'b', title: 'De mañana' }];`);
    assert.deepEqual(grupos().tareas.map(l => l[0]), ['De mañana']);
    assert.equal(run(`irteGrupos(getTrip('v')).find(g => g.id === 'tareas').lineas[0].acciones.length`), 1);
    assert.equal(run(`viajeSePrepara(getTrip('v'))`), true);
    ctx.__ahora = new Date('2026-03-09T10:00:00').getTime();
    assert.equal(run(`viajeSePrepara(getTrip('v'))`), false);
});

test('parar una rutina durante el viaje: no toca esos días, no rompe lo demás y se quita', () => {
    preparar();
    run(`habits = [{ id: 'r', texto: 'Regar', activo: true, completadas: {}, pausas: [{ id: 'otra', desde: '2026-04-01', hasta: '2026-04-07' }] }];`);
    assert.deepEqual(grupos().rutinas, [['Regar', '4 días']]);
    pulsar('rutinas', 0, 0);
    assert.equal(run(`rutinaToca(habits[0], '2026-03-04')`), true);
    assert.equal(run(`rutinaToca(habits[0], '2026-03-06')`), false);
    assert.equal(run(`rutinaToca(habits[0], '2026-03-09')`), true);
    assert.equal(grupos().rutinas[0][1], 'en pausa del 5 mar al 8 mar');
    pulsar('rutinas', 0, 0);
    assert.deepEqual(j('habits[0].pausas.map(p => p.id)'), ['otra']);
});

test('la pausa sigue al viaje si cambian sus fechas, y lo ya pasado no se toca', () => {
    preparar();
    run(`habits = [{ id: 'r', texto: 'Regar', activo: true, completadas: {}, pausas: [{ id: 'otra', desde: '2026-04-01', hasta: '2026-04-07' }] }];`);
    pulsar('rutinas', 0, 0);
    const pausa = (ini, fin) => { run(`entries[0].startDate = '${ini}'; entries[0].endDate = '${fin}'; ajustarPausasDeViajes();`); return j(`habits[0].pausas.map(p => [p.desde, p.hasta])`); };
    assert.deepEqual(pausa('2026-03-10', '2026-03-12'), [['2026-04-01', '2026-04-07'], ['2026-03-10', '2026-03-12']]);
    ctx.__ahora = new Date('2026-03-11T10:00:00').getTime();
    assert.deepEqual(pausa('2026-03-09', '2026-03-14')[1], ['2026-03-10', '2026-03-14'], 'empezada: solo se alarga');
    run(`__viaje = entries.pop(); ajustarPausasDeViajes();`);
    assert.equal(run(`rutinaToca(habits[0], '2026-03-13')`), true, 'viaje borrado');
    ctx.__ahora = new Date('2026-03-20T10:00:00').getTime();
    run(`entries.push(__viaje)`);
    assert.deepEqual(pausa('2026-03-01', '2026-03-02')[1], ['2026-03-10', '2026-03-10'], 'ya pasada');
});

test('la pausa de un viaje no se confunde con la semana de mínimos', () => {
    preparar('2026-03-06');
    run(`habits = [{ id: 'r', texto: 'Regar', activo: true, completadas: {} }];`);
    pulsar('rutinas', 0, 0);
    run('__deshacer()');
    assert.equal(j('habits[0].pausas ?? null'), null);
});

test('platos, envíos, cobros y documentos; con las cifras ocultas no hay importe', () => {
    preparar();
    run(`datosCompra().plan = { '2026-03-06': [{ id: 'p', momento: 'cena', nombre: 'Lentejas' }] };
        pedidos = [{ id: 'e1', titulo: 'Botas', estado: 'transito', fechaEstimada: '2026-03-07' }, { id: 'e2', titulo: 'Llegó', estado: 'entregado' }, { id: 'e3', titulo: 'Tarde', estado: 'transito', fechaEstimada: '2026-03-20' }];
        entries.push({ id: 's', type: 'subscription', title: 'Filmin', active: true, amount: 10, renewalDay: 6 }, { id: 'dni', type: 'document', title: 'DNI', date: '2026-03-08' }, { id: 'pas', type: 'document', title: 'Pasaporte', date: '2027-03-08' });`);
    let g = grupos();
    assert.deepEqual(g.envios.map(l => l[0]), ['Botas']);
    assert.deepEqual(g.documentos.map(l => l[0]), ['DNI']);
    assert.match(g.cobros[0][1], /10,00/);
    run('blurFinances = true');
    assert.equal(grupos().cobros[0][1], 'vie 6 mar');
    pulsar('platos', 0, 0);
    assert.deepEqual(j('listaCompra.plan'), {});
    run('__deshacer()');
    assert.equal(run(`listaCompra.plan['2026-03-06'][0].nombre`), 'Lentejas');
});

test('mirar no guarda ni cambia nada, y lo escrito por la persona se escapa', () => {
    preparar();
    run(`dayPlanner.days['2026-03-06'] = [{ id: 't', title: '<img src=x onerror=alert(1)>' }]; __guardados = 0;`);
    const antes = j('[dayPlanner, entries, habits, listaCompra]'), html = run('renderAntesDeIrte()');
    assert.ok(!html.includes('<img'));
    assert.deepEqual(j('[dayPlanner, entries, habits, listaCompra]'), antes);
    assert.equal(run('__guardados'), 0);
});
