// La herramienta viaje del conector de punta a punta: la función real del
// servidor (bitacora-mcp, con Supabase de mentira) encola las ops y la app
// real (js/) las aplica, las valida y las deshace.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { cargarApp } from './finanzas.mjs';

async function cargarServidor() {
    let src = readFileSync(new URL('../supabase/functions/bitacora-mcp/index.ts', import.meta.url), 'utf8');
    src = src.replace(/^import .*$/gm, '')
        + '\nexport { llamar, aplicarOp };\n';
    src = `const createClient = () => globalThis.__sb;
const buscarActivo = async () => null, preciosDePosiciones = async () => ({});
globalThis.Deno = { env: { get: () => 'x' }, serve: () => {} };
` + src;
    const ruta = join(mkdtempSync(join(tmpdir(), 'bitacora-mcp-')), 'index.ts');
    writeFileSync(ruta, src);
    const fake = { data: {}, cola: [] };
    const consulta = tabla => {
        const q = {
            select: () => q, eq: () => q, order: async () => ({ data: tabla === 'conector_bandeja' ? fake.cola.map((op, i) => ({ id: 'c' + i, op })) : [] }),
            maybeSingle: async () => ({ data: { data: fake.data } }),
            insert: async fila => { fake.cola.push(fila.op); return { error: null }; },
        };
        return q;
    };
    globalThis.__sb = { from: consulta };
    const mod = await import(pathToFileURL(ruta).href);
    return { fake, ...mod };
}

test('conector: todo lo de dentro de un viaje se apunta, se edita, se quita por la bandeja y se deshace', async () => {
    const srv = await cargarServidor();
    const viaje = { id: 'v1', type: 'travel', title: 'Roma', destination: 'Roma', startDate: '2027-03-01', endDate: '2027-03-05', date: '2027-03-01', notes: '',
        expenses: [{ description: 'Museo', amount: 20 }, { description: 'Cena', amount: 35 }],
        transportes: [{ id: 'tr_1', tipo: 'avion', origen: 'Madrid', destino: 'Roma', numero: 'IB123', salida: '2027-03-01T08:00' }],
        alojamientos: [{ id: 'al_1', nombre: 'Hotel Sol', entrada: '2027-03-01' }],
        itinerario: [{ id: 'it_1', dia: '2027-03-02', titulo: 'Coliseo' }],
        places: [{ id: 'place_1', nombre: 'Trastevere', visitado: false }],
        listas: [{ id: 'lista_1', nombre: 'Maleta', items: [{ id: 'item_1', texto: 'Cargador', hecho: false }] }] };
    srv.fake.data = { entries: [structuredClone(viaje)] };

    // Lo que ve la IA: los gastos antiguos llevan id por posición.
    const leido = await srv.llamar('u', 'apartado', { nombre: 'viajes' });
    assert.deepEqual(leido.viajes[0].expenses.map(g => g.id), ['gasto_0', 'gasto_1']);

    // Una llamada que edita el viaje y cada tipo de cosa de dentro.
    const r = await srv.llamar('u', 'viaje', {
        id: 'v1', titulo: 'Roma en marzo', fecha_fin: '2027-03-06', notas: 'Llevar adaptador',
        transportes: [{ id: 'tr_1', asiento: '12A' }, { tipo: 'tren', origen: 'Roma', destino: 'Florencia', salida: '2027-03-04T10:00' }],
        alojamientos: [{ id: 'al_1', reserva: 'ABC123' }],
        itinerario: [{ id: 'it_1', hora: '9:30' }, { dia: '2027-03-03', titulo: 'Vaticano', lugar: 'Ciudad del Vaticano' }],
        lugares: [{ id: 'place_1', visitado: true }, { nombre: 'Pantheon' }],
        listas: [{ id: 'lista_1', items: [{ id: 'item_1', hecho: true }, { texto: 'Pasaporte' }] }, { nombre: 'Antes de salir', items: [{ texto: 'Regar plantas' }] }],
        gastos: [{ id: 'gasto_1', importe: 40 }, { concepto: 'Taxi', importe: 25 }],
        quitar: ['gasto_0', 'item_1', 'place_1'],
    });
    assert.match(r, /Cambiado el viaje/);
    assert.match(r, /bandeja/, 'lo que se quita avisa de que queda en la bandeja');
    const ops = srv.fake.cola;
    assert.deepEqual(ops.map(o => o.tipo), ['entrada_editar', 'borrar', 'borrar', 'borrar']);
    assert.ok(ops.slice(1).every(o => o.coleccion === 'viaje' && o.viajeId === 'v1'));
    const d = ops[0].datos;
    assert.equal(d.title, 'Roma en marzo');
    assert.equal(d.transportes.find(x => x.id === 'tr_1').asiento, '12A');
    assert.equal(d.transportes.find(x => x.id === 'tr_1').numero, 'IB123', 'corregir no pisa lo demás');
    assert.equal(d.itinerario.find(x => x.id === 'it_1').hora, '09:30');
    assert.equal(d.places.find(x => x.id === 'place_1').visitado, true);
    assert.equal(d.listas.length, 2);
    assert.equal(d.listas[0].items.find(x => x.id === 'item_1').hecho, true);
    assert.deepEqual(d.expenses.map(g => [g.id, g.description, g.amount]).slice(0, 2), [['gasto_0', 'Museo', 20], ['gasto_1', 'Cena', 40]]);
    assert.equal(d.expenses.length, 3);

    // Un id que no existe se rechaza en vez de crear algo nuevo.
    await assert.rejects(srv.llamar('u', 'viaje', { id: 'v1', lugares: [{ id: 'place_x', visitado: true }] }), /No encuentro/);
    await assert.rejects(srv.llamar('u', 'viaje', { id: 'v1', quitar: ['nada'] }), /No encuentro/);

    // Las lecturas ven el borrado pendiente, como el resto de borrados.
    const conPendientes = await srv.llamar('u', 'apartado', { nombre: 'viajes' });
    assert.ok(!conPendientes.viajes[0].places.some(p => p.id === 'place_1'));

    // En la app: la edición se aplica sola; los borrados, al validarlos.
    const app = cargarApp();
    const run = c => app.run(c);
    const json = c => JSON.parse(app.run(`JSON.stringify(${c})`));
    run(`entries = ${JSON.stringify([viaje])}; registroConector = []; saveData = async () => {};`);
    run(`globalThis.__l0 = aplicarOpConector(${JSON.stringify(ops[0])}, 'r0')`);
    assert.equal(run(`entries[0].title`), 'Roma en marzo');
    assert.equal(run(`entries[0].alojamientos[0].reserva`), 'ABC123');
    assert.equal(run(`entries[0].listas[1].nombre`), 'Antes de salir');
    assert.equal(run(`OPS_AUTOMATICAS.includes('entrada_editar') && !OPS_AUTOMATICAS.includes('borrar')`), true);
    ops.slice(1).forEach((o, i) => run(`globalThis.__l${i + 1} = aplicarOpConector(${JSON.stringify(o)}, 'r${i + 1}')`));
    assert.deepEqual(json(`entries[0].expenses.map(g => g.description)`), ['Cena', 'Taxi']);
    assert.deepEqual(json(`entries[0].listas[0].items.map(x => x.texto)`), ['Pasaporte']);
    assert.deepEqual(json(`entries[0].places.map(x => x.nombre)`), ['Pantheon']);

    // Deshacer, de lo último a lo primero, deja el viaje como estaba.
    run(`registroConector = [0, 1, 2, 3].map(i => ({ ...globalThis['__l' + i], id: 'r' + i }))`);
    for (const id of ['r3', 'r2', 'r1', 'r0']) await run(`deshacerConector('${id}', true)`);
    assert.deepEqual(json(`entries[0].places.map(x => x.id)`), ['place_1']);
    assert.equal(run(`entries[0].places[0].visitado`), false);
    assert.deepEqual(json(`entries[0].expenses.map(g => g.description)`), ['Museo', 'Cena']);
    assert.equal(run(`entries[0].title`), 'Roma');
    assert.equal(run(`entries[0].listas.length`), 1);
    assert.equal(run(`entries[0].listas[0].items[0].hecho`), false);

    // Un viaje nuevo trae ya sus listas y lugares.
    srv.fake.cola.length = 0;
    srv.fake.data = { entries: [] };
    await srv.llamar('u', 'viaje', { destino: 'Lisboa', fecha_inicio: '2027-05-01', lugares: [{ nombre: 'Belém' }], listas: [{ nombre: 'Maleta', items: [{ texto: 'Gafas' }] }], gastos: [{ concepto: 'Tranvía', importe: 3 }] });
    const nuevo = srv.fake.cola[0];
    assert.equal(nuevo.tipo, 'entrada_crear');
    assert.equal(nuevo.datos.places[0].nombre, 'Belém');
    assert.equal(nuevo.datos.listas[0].items[0].hecho, false);
    assert.ok(nuevo.datos.expenses[0].id, 'los gastos nuevos llevan id');
});
