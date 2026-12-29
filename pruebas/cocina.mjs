// Modo cocina: los pasos y los tiempos salen del texto de la receta, y «sacar del congelador» la noche antes.
//     node --test pruebas/cocina.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { cargarApp } from './finanzas.mjs';

const { ctx, run } = cargarApp();
vm.runInContext(readFileSync(new URL('../js/bajo-demanda/cocina.js', import.meta.url), 'utf8'), ctx);
run(`saveData = async () => {}; showToast = () => {}; render = () => {}; { const R = Date, a = new R('2026-12-20T10:00:00').getTime(); Date = class extends R { constructor(...x) { if (x.length) super(...x); else super(a); } static now() { return a; } }; }`);
const j = c => JSON.parse(run(`JSON.stringify(${c})`) ?? 'null');
const seg = t => { ctx.__t = t; return j('cocinaTiempos(__t).map(t => t.seg)'); };

test('los pasos, sin su número; un párrafo suelto se parte por frases', () => {
    ctx.__t = '1. Pica la cebolla.\n2) Sofríe 10 minutos.\n\n- Sirve.'; assert.deepEqual(j('cocinaPasos(__t)'), ['Pica la cebolla.', 'Sofríe 10 minutos.', 'Sirve.']);
    ctx.__t = 'Pica todo. Hornea a 180 grados. Sirve.'; assert.equal(j('cocinaPasos(__t)').length, 3);
    ctx.__t = '200 g de nata al cazo.\n2 huevos dentro.'; assert.deepEqual(j('cocinaPasos(__t)'), ['200 g de nata al cazo.', '2 huevos dentro.']);
    assert.deepEqual(j(`cocinaPasos('')`), []);
});
test('los tiempos que se dicen, y ninguno más', () => {
    for (const [t, s] of [['cuece 12 minutos', [720]], ['de 10 a 12 min', [600]], ['10-12 min.', [600]], ['1 hora y media', [5400]], ['hora y media de horno', [5400]], ['1 h y 20 minutos', [4800]], ['media hora', [1800]], ['un cuarto de hora', [900]], ['un minuto por lado', [60]], ['30 segundos', [30]], ['1,5 horas', [5400]], ['5 minutos, y luego 2 minutos más', [300, 120]], ['180 grados, 2 huevos, 3 hojas', []], ['10 minutos y 2 huevos', [600]], ['minutos antes', []]]) assert.deepEqual(seg(t), s, t);
});
test('sacar del congelador: una vez, detrás del plato, y si la borras no vuelve', () => {
    run(`dayPlanner.days = {}; datosCompra().plan = { '2026-12-23': [{ id: 'p1', nombre: 'Curry', descongelar: 'el pollo' }] }; compraDescongelar(); compraDescongelar();`);
    assert.deepEqual(j(`dayPlanner.days['2026-12-22'].map(t => [t.id, t.title, t.time])`), [['desc_p1', 'sacar del congelador: el pollo', '21:00']]);
    run(`compraMoverPlato('2026-12-23', 'p1', '2026-12-25'); compraDescongelar();`);
    assert.equal(j(`dayPlanner.days['2026-12-22'].length`), 0); assert.equal(j(`dayPlanner.days['2026-12-24'].length`), 1);
    run(`dayPlanner.days['2026-12-24'] = []; compraDescongelar();`); assert.equal(j(`dayPlanner.days['2026-12-24'].length`), 0);
    run(`datosCompra().plan['2026-12-25'][0].descongelar = 'las gambas'; compraDescongelar();`); assert.equal(j(`dayPlanner.days['2026-12-24'].length`), 1);
    run(`datosCompra().plan = {}; compraDescongelar();`); assert.equal(j(`dayPlanner.days['2026-12-24'].length`), 0);
});
test('para hoy ya no hay noche antes', () => {
    run(`dayPlanner.days = {}; datosCompra().plan = { '2026-12-20': [{ id: 'p2', nombre: 'Curry', descongelar: 'pollo' }] }; compraDescongelar();`);
    assert.deepEqual(j('Object.values(dayPlanner.days).flat()'), []);
});
