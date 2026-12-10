import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cargarApp } from './finanzas.mjs';

test('conector: borrar, cambiar, coleccionable y plato se aplican y se deshacen', async () => {
    const app = cargarApp();
    const r = (code) => app.run(code);
    r(`entries = [{ id: 'v1', type: 'travel', title: 'Roma', date: '2026-12-20' }, { id: 'c1', type: 'birthday', title: 'Ana', date: '1990-05-03', birthDate: '1990-05-03' }];
       habits = [{ id: 'h1', texto: 'Leer', activo: true, completadas: {} }];
       links = [{ id: 'l1', title: 'Doc', url: 'https://x.es' }];
       collectibleCategories = [{ id: 'cat1', name: 'Cartas' }]; collectibles = [];
       listaCompra = { listas: [], historial: [], recetas: [{ id: 'rec1', nombre: 'Lentejas', ingredientes: [{ texto: 'lentejas', cantidad: '200 g' }] }], plan: {} };
       registroConector = []; saveData = async () => {};`);

    const b = r(`aplicarOpConector({ tipo: 'borrar', coleccion: 'enlace', id: 'l1', resumen: 'enlace Doc' }, 'o1')`);
    assert.ok(b && b.deshacer, 'borrar enlace da línea con deshacer');
    assert.equal(r('links.length'), 0);

    const h = r(`aplicarOpConector({ tipo: 'cambiar', coleccion: 'habito', id: 'h1', cambios: { texto: 'Leer 20 min', objetivoDia: 20 }, resumen: 'rutina Leer' }, 'o2')`);
    assert.equal(r('habits[0].texto'), 'Leer 20 min');
    const c = r(`aplicarOpConector({ tipo: 'cambiar', coleccion: 'entrada', id: 'c1', cambios: { date: '2000-05-03', birthDate: '2000-05-03', sinAnio: true }, resumen: 'Ana' }, 'o3')`);
    assert.equal(r('entries[1].sinAnio'), true);

    r(`aplicarOpConector({ tipo: 'coleccionable', nombre: 'Charizard', categoria: 'cat1', valor: 50 }, 'o4')`);
    assert.equal(r('collectibles.length'), 1);
    r(`aplicarOpConector({ tipo: 'plato', accion: 'anadir', fecha: '2026-12-11', momento: 'cena', nombre: '', receta: 'rec1', ingredientes: [] }, 'o5')`);
    assert.equal(r(`listaCompra.plan['2026-12-11'][0].nombre`), 'Lentejas');
    assert.equal(r(`listaCompra.plan['2026-12-11'][0].recetaId`), 'rec1');
    r(`aplicarOpConector({ tipo: 'plato', accion: 'anadir', fecha: '2026-12-12', momento: 'comida', nombre: 'Arroz', ingredientes: ['200 g arroz', 'tomate'] }, 'o6')`);
    assert.equal(r(`listaCompra.plan['2026-12-12'][0].ingredientes.length`), 2);

    // Las líneas se registran al aplicar la bandeja; aquí se meten a mano para deshacer.
    r(`registroConector = [${['o1', 'o2', 'o3', 'o4', 'o5', 'o6'].map(x => `{ id: '${x}' }`).join(',')}];`);
    const lineas = { o1: b, o2: h, o3: c };
    for (const [id, l] of Object.entries(lineas)) r(`Object.assign(registroConector.find(x => x.id === '${id}'), ${JSON.stringify(l)}, { id: '${id}' })`);
    for (const id of Object.keys(lineas)) await r(`deshacerConector('${id}', true)`);
    assert.equal(r('links.length'), 1, 'el enlace vuelve');
    assert.equal(r('habits[0].texto'), 'Leer');
    assert.equal(r('"objetivoDia" in habits[0]'), false, 'el campo nuevo se quita al deshacer');
    assert.equal(r('entries[1].date'), '1990-05-03');
    assert.equal(r('"sinAnio" in entries[1]'), false);
});
