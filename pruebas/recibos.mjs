// Cada recibo con su cargo: qué se lee de una factura y qué movimiento se propone. Con la app real en Node.
//     node --test pruebas/recibos.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { cargarApp } from './finanzas.mjs';

const { ctx, run } = cargarApp();
vm.runInContext(readFileSync(new URL('../js/bajo-demanda/recibos.js', import.meta.url), 'utf8'), ctx);
run(`saveData = async () => {}; showToast = () => {}; recibosPintar = () => {};`);
const j = c => JSON.parse(run(`JSON.stringify(${c})`) ?? 'null');
const leer = t => { ctx.__t = t; return j('reciboLeer(__t)'); };
const movs = l => { ctx.__m = JSON.stringify(l); run(`financePro.transactions = JSON.parse(__m)`); };
const busca = (t, clave = 'k') => { ctx.__t = t; ctx.__k = clave; return j('reciboCandidatos(reciboLeer(__t), __k).map(c => c.t.id)'); };
const FACTURA = 'FACTURA 2026/00123\nLeroy Merlin España\nFecha: 03/12/2026\nBase 40,50  IVA 21,00 %  8,51\nSubtotal 40,50\nTOTAL A PAGAR 49,01 €';

test('lee importes, sabe cuál es el total y no confunde fechas ni porcentajes', () => {
    const l = leer(FACTURA);
    assert.deepEqual(l.importes, { 4050: false, 851: false, 4901: true });
    assert.deepEqual(l.fechas, ['2026-12-03']);
    assert.deepEqual(Object.keys(leer('Total 1.234,56 y 1,234.56 el 12.05.2026 y 12.05.26').importes), ['123456']);
    assert.deepEqual(leer('3 de diciembre de 2026, 4 ene. 2026, Aug 5, 2026, 2026-02-01').fechas.sort(), ['2026-01-04', '2026-02-01', '2026-08-05', '2026-12-03']);
});
test('propone el cargo por importe con fecha o nombre, el mejor primero', () => {
    movs([{ id: 'lejos', type: 'expense', amount: 49.01, date: '2026-03-01', note: 'Otra cosa', account: 'a' }, { id: 'cerca', type: 'expense', amount: 49.01, date: '2026-12-06', note: 'Compra varia', account: 'a' }, { id: 'si', type: 'expense', amount: 49.01, date: '2026-12-04', note: 'LEROY MERLIN ZGZ', account: 'a' }, { id: 'otro', type: 'expense', amount: 49.02, date: '2026-12-04', note: 'LEROY MERLIN', account: 'a' }, { id: 'tr', type: 'transfer', amount: 49.01, date: '2026-12-04', account: 'a' }]);
    assert.deepEqual(busca(FACTURA), ['si', 'cerca']);
});
test('un importe suelto que no es el total necesita fecha y nombre', () => {
    movs([{ id: 'x', type: 'expense', amount: 8.51, date: '2026-12-20', note: 'Panadería', account: 'a' }]);
    assert.deepEqual(busca(FACTURA), []);
});
test('lo rechazado no vuelve, y lo que ya tiene recibo tampoco', async () => {
    movs([{ id: 'si', type: 'expense', amount: 49.01, date: '2026-12-04', note: 'LEROY MERLIN', account: 'a' }]);
    run(`recibos = { cola: [{ clave: 'k', candidatos: reciboCandidatos(reciboLeer(__t), 'k') }] }`);
    await run(`reciboNoEs(0, 'si')`);
    assert.deepEqual(busca(FACTURA), []);
    assert.deepEqual(busca(FACTURA, 'otro archivo'), ['si']);
    run(`financePro.transactions[0].recibo = 'a.pdf'`);
    assert.deepEqual(busca(FACTURA, 'otro archivo'), []);
});
test('al renombrar o borrar el archivo, el movimiento se entera', async () => {
    run(`financePro.transactions[0].recibo = 'a.pdf'; entries = []`);
    await run(`documentoCambiado('a.pdf', 'b.pdf')`); assert.equal(j('financePro.transactions[0].recibo'), 'b.pdf');
    await run(`documentoCambiado('b.pdf', '')`); assert.equal(j('financePro.transactions[0].recibo'), null);
});
