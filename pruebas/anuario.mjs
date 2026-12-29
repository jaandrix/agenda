// El anuario: qué entra de un año, qué no y qué empieza apagado. La composición del PDF se mira en el navegador.
//     node --test pruebas/anuario.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import vm from 'node:vm';
import { cargarApp } from './finanzas.mjs';

const { ctx, run } = cargarApp();
const leer = r => readFileSync(new URL('../' + r, import.meta.url), 'utf8');
run(`{ const Real = Date; globalThis.__ahora = new Real('2026-12-20T10:00:00').getTime();
    Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(__ahora); } static now() { return __ahora; } }; }`);
vm.runInContext(leer('js/bajo-demanda/anuario.js'), ctx);
// Node no trae DOMParser; el de verdad se usa en el navegador.
run(`anuTextoNota = h => String(h || '').replace(/<[^>]*>/g, ''); openSheet = () => {}; pintarAnuario = () => {}; __guardados = 0; saveData = async () => { __guardados++; };`);
const j = c => JSON.parse(run(`JSON.stringify(${c})`) ?? 'null');
function preparar(x = {}) {
    ctx.__x = JSON.stringify(x);
    run(`__vaciar({}); { const x = JSON.parse(__x); entries = x.entradas || []; filteredEntries = [...entries]; notes = x.notas || []; habits = x.rutinas || []; dailyEffort = x.dias || {}; studies = { subjects: x.asignaturas || [], schedule: {} }; financePro.transactions = x.movs || []; } invalidarCachesDerivadas(); openAnuario();`);
}
const datos = (a = 2026) => Object.fromEntries(j(`anuarioDatos(${a})`).map(g => [g.clave, g]));
const ev = (id, date, mas = {}) => ({ id, type: 'event', title: id, date, ...mas });

test('un año vacío no tiene grupos, y uno con una sola cosa tiene uno', () => {
    preparar();
    assert.deepEqual(datos(), {});
    preparar({ entradas: [ev('a', '2026-05-05')] });
    assert.deepEqual(Object.keys(datos()), ['planes']);
    assert.deepEqual(datos(2025), {});
});

test('fuera lo de otros años, lo que aún no ha pasado, el ejemplo, los registros y lo enlazado a Estudios', () => {
    preparar({ entradas: [ev('si', '2026-01-01'), ev('antes', '2025-12-31'), ev('luego', '2026-12-25'), ev('ejemplo_x', '2026-02-02'), ev('planner_done_1', '2026-02-02', { calendarLog: true }), ev('ex', '2026-02-02', { linkedItemId: 'x' })] });
    assert.deepEqual(datos().planes.items.map(i => i.id), ['si']);
});

test('lo que se repite sale una vez al mes con su cuenta, y quitarlo lo quita de todo el año', () => {
    preparar({ entradas: [ev('coro', '2026-10-07', { repite: { cada: 'semana' } }), ev('cena', '2026-11-01')] });
    const g = datos().planes;
    assert.deepEqual(g.items.filter(i => i.id === 'coro').map(i => i.veces), [4, 4, 3]);
    assert.equal(g.cifra, 12);
    run(`anuario.quitados.add('item:coro')`);
    assert.deepEqual(j(`anuElegidos(anuarioDatos(2026)).map(g => [g.clave, g.cifra, g.items.length])`), [['planes', 1, 1]]);
    run(`anuario.quitados.add('item:cena')`);
    assert.deepEqual(j('anuElegidos(anuarioDatos(2026))'), []);
});

test('el dinero y las notas empiezan apagados; las cartas cerradas no salen ni encendiéndolas', () => {
    preparar({ notas: [{ id: 'n', date: '2026-03-03', title: 'Mía', content: 'hola' }, { id: 'c', date: '2026-03-04', title: 'Carta', content: 'x', carta: { hasta: '2030-01-01' } }],
        movs: [{ id: 't', type: 'expense', amount: 20, date: '2026-03-03', account: 'bancos' }, { id: 'tr', type: 'expense', transfer: true, amount: 500, date: '2026-03-03', account: 'bancos' }] });
    const g = datos();
    assert.deepEqual(g.notas.items.map(i => i.id), ['n']);
    assert.equal(g.dinero.items.find(i => i.id === 'din_gas').importe, 20);
    assert.deepEqual(j('anuElegidos(anuarioDatos(2026))'), []);
});

test('rutinas, días valorados, estudios y ocio con medias estrellas', () => {
    preparar({ rutinas: [{ id: 'h', texto: 'Leer', completadas: { '2026-01-01': true, '2026-01-02': false, '2025-01-01': true } }], dias: { '2026-01-01': 4, '2025-01-01': 2 },
        asignaturas: [{ id: 's', name: 'Física', exams: [{ id: 'x', title: 'Final', date: '2026-06-01', grade: 8.5 }, { id: 'y', title: 'Sin nota', date: '2026-06-02', grade: '' }], assignments: [] }],
        entradas: [{ id: 'l', type: 'book', title: 'Nada', author: 'Laforet', rating: 4, ratingMedia: 4.5, endDate: '2026-02-01' }, { id: 'm', type: 'book', title: 'A medias' }] });
    const g = datos();
    assert.deepEqual([g.rutinas.items[0].dias, g.esfuerzo.cifra, g.estudios.items.map(i => i.valor)], [1, 1, ['8,5']]);
    assert.deepEqual(g.ocio.items.map(i => i.meta), ['1 feb, 4,5 de 5']);
});

test('mirar un año no guarda ni cambia nada', () => {
    preparar({ entradas: [ev('a', '2026-05-05')] });
    const antes = j('[entries, notes, habits, financePro.transactions]');
    run('__guardados = 0; anuElegidos(anuarioDatos(2026))');
    assert.deepEqual(j('[entries, notes, habits, financePro.transactions]'), antes);
    assert.equal(run('__guardados'), 0);
});

test('las tres letras del PDF están donde las pide', () => {
    const codigo = leer('js/bajo-demanda/anuario.js');
    for (const f of ['Regular', 'SemiBold', 'ExtraBold']) { assert.ok(codigo.includes(`'${f}'`)); assert.ok(statSync(new URL(`../css/fuentes/Poppins-${f}.ttf`, import.meta.url)).size > 1e5); }
});

test('la carta náutica: tres cosas o más, siempre la misma isla y dentro de la hoja', () => {
    const libro = n => ({ id: 'l' + n, type: 'book', title: 'Libro ' + n, endDate: `2026-0${n}-10`, rating: n });
    preparar({ entradas: [libro(1), libro(2)] }); assert.equal(datos().carta, undefined);
    preparar({ entradas: [libro(3), libro(1), libro(2), { id: 'v', type: 'travel', title: 'Viena', startDate: '2026-02-01', endDate: '2026-02-04' }] });
    assert.equal(datos().carta.cifra, 4);
    assert.deepEqual(j('anuCarta(anuarioDatos(2026)).map(i => i.tipo + i.texto)'), ['libroLibro 1', 'viajeViena', 'libroLibro 2', 'libroLibro 3']);
    assert.deepEqual(j(`anuIsla('Dune', 8)`), j(`anuIsla(' dune', 8)`)); assert.notDeepEqual(j(`anuIsla('Dune', 8)`), j(`anuIsla('Emma', 8)`));
    assert.ok(j(`anuIsla('Dune', 8)`).every(([x, y]) => Math.hypot(x, y) <= 8.001));
    const s = j(`anuSitios(Array.from({ length: 15 }, (_, i) => ({ texto: 'n' + i, dia: '2026-01-01', radio: 10 })), 17, 40, 114, 148)`);
    assert.ok(s.every(i => i.x > 17 && i.x < 131 && i.y > 40 && i.y + 10 < 188), JSON.stringify(s));
});
