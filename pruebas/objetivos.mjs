// Objetivos que cuenta la app sola: node --test pruebas/objetivos.mjs
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { cargarApp } from './finanzas.mjs';

const { run } = cargarApp();
const preparar = extra => run(`
    entries = [
        { id: 'l1', type: 'book', title: 'Uno', status: 'Completado', endDate: '2026-03-01' },
        { id: 'l2', type: 'book', title: 'Dos', status: 'Completado', endDate: '2025-12-31' },
        { id: 'l3', type: 'book', title: 'Tres', status: 'Leyendo', endDate: '' },
        { id: 'l4', type: 'book', title: 'Cuatro', status: 'Completado', endDate: '' },
        { id: 'l5', type: 'book', title: 'Cinco', status: 'Completado', endDate: '2027-01-02' },
        { id: 's1', type: 'series', title: 'Vista', status: 'Completada', endDate: '2026-05-01' },
        { id: 's2', type: 'series', title: 'Dejada', status: 'Abandonada', endDate: '2026-05-01' },
        { id: 'p1', type: 'movie', title: 'Peli', date: '2026-02-02' }, { id: 'p2', type: 'movie', title: 'Pendiente', status: 'Por ver', date: '' },
    ];
    habits = [{ id: 'h1', texto: 'Andar', activo: true, completadas: { '2026-01-01': true, '2026-01-02': true, '2025-01-02': true, '2026-01-03': false } }];
    financePro = { enabled: true, accounts: { bancos: { name: 'Banco', balance0: 1000 } }, categories: [], categoryBudgets: {}, rules: [], programados: [], transactions: [
        { id: 't1', type: 'income', amount: 500, account: 'bancos', date: '2026-04-01' }, { id: 't2', type: 'expense', amount: 200, account: 'bancos', date: '2026-04-02' }, { id: 't3', type: 'income', amount: 90, account: 'bancos', date: '2025-04-02' }] };
    financeProfile = { ...financeProfile, invested: 0, emergency: 0, investmentAccounts: [] }; financeSaldosCache = null;
    ${extra || ''}`);
const mide = (auto, meta = 10, mas = {}) => JSON.parse(run(`JSON.stringify(objetivoMedida(${JSON.stringify({ type: 'goal', goalType: 'numeric', targetValue: meta, status: 'Pendiente', auto, ...mas })}))`));
const ANIO = { desde: '2026-01-01', hasta: '2026-12-31' };

test('cuenta lo terminado dentro del periodo y dice lo que no tiene fecha', () => {
    preparar();
    const m = mide({ fuente: 'libros', ...ANIO });
    assert.deepEqual([m.actual, m.pct, m.sinFecha], [1, 10, 1]);
    assert.equal(mide({ fuente: 'libros', desde: '' }).actual, 4);
    assert.equal(mide({ fuente: 'series', ...ANIO }).actual, 1);
    assert.equal(mide({ fuente: 'peliculas', ...ANIO }).actual, 1);
    assert.equal(mide({ fuente: 'rutina', ref: 'h1', ...ANIO }).actual, 2);
});
test('el dinero sale de las mismas cifras que Finanzas', () => {
    preparar();
    assert.equal(mide({ fuente: 'patrimonio', desde: '' }, 5000).actual, run('patrimonioOperativo()'));
    assert.equal(mide({ fuente: 'cuenta', ref: 'pro:bancos', desde: '' }, 5000).actual, 1390);
    assert.equal(mide({ fuente: 'ahorro', ...ANIO }, 1000).actual, 300);
});
test('una rutina o una cuenta borradas no ponen el objetivo a cero ni lo completan', () => {
    preparar();
    assert.deepEqual([mide({ fuente: 'rutina', ref: 'no', desde: '' }, 5, { currentValue: 4 }).perdido, mide({ fuente: 'cuenta', ref: 'pro:no', desde: '' }, 5, { currentValue: 4 }).actual], [true, 4]);
});
test('al llegar se completa solo; reabierto, no vuelve a completarse con la misma meta', () => {
    preparar(`entries.push({ id: 'g', type: 'goal', title: 'Leer', goalType: 'numeric', targetValue: 1, status: 'Pendiente', auto: { fuente: 'libros', desde: '2026-01-01', hasta: '2026-12-31' } });`);
    assert.equal(run('objetivosRevisar()'), true);
    assert.deepEqual(run(`[objetivoPorId('g').status, objetivoPorId('g').currentValue, objetivoPorId('g').completadoEn === todayISO()].join()`), 'Completado,1,true');
    run(`entries = entries.filter(e => e.id !== 'l1'); objetivosRevisar()`);
    assert.equal(run(`objetivoPorId('g').status`), 'Completado');
    preparar(`entries.push({ id: 'g', type: 'goal', title: 'Leer', goalType: 'numeric', targetValue: 1, status: 'Completado', auto: { fuente: 'libros', desde: '2026-01-01', hasta: '2026-12-31' } }); objetivoReabrir(objetivoPorId('g')); objetivosRevisar();`);
    assert.equal(run(`objetivoPorId('g').status`), 'En progreso');
    run(`objetivosRevisar()`);
    assert.equal(run('objetivosRevisar()'), false);
});
test('los objetivos de antes se siguen viendo, con su porcentaje', () => {
    preparar();
    assert.equal(mide(undefined, 20, { currentValue: 7 }).pct, 35);
    assert.equal(mide(undefined, undefined, { goalType: 'simple', targetValue: undefined, milestones: [{ text: 'a', done: true }, { text: 'b' }, { text: 'c' }] }).pct, 33);
    assert.equal(mide(undefined, undefined, { goalType: 'simple', targetValue: undefined, status: 'Completado' }).pct, 100);
    preparar(`entries.push({ id: 'v', type: 'goal', title: '<b>x', term: 'long', goalType: 'simple', status: 'Pendiente' }, { id: 'w', type: 'goal', title: 'raro', goalType: 'numeric', status: 'En progreso', auto: { fuente: 'noexiste' } });`);
    const html = run('renderGoals()');
    assert.ok(html.includes('&lt;b&gt;x') && html.includes('raro') && !html.includes('NaN') && !html.includes('undefined'));
});
