// El recorrido de una cuenta de inversión: el cálculo, la ficha y el conector de punta a punta, con cifras inventadas.
//     node --test pruebas/libro-inversion.mjs
import { strict as assert } from 'node:assert';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { cargarApp } from './finanzas.mjs';
import { copia } from '../scripts/libro-servidor.mjs';
import * as L from '../supabase/functions/_shared/libro-inversion.js';

const ev = (fecha, tipo, importe, x) => ({ fecha, tipo, importe, fuente: 'prueba', ...x });
// Dos fondos, un cambio de cartera que pasa por un monetario, comisión e intereses.
export const LIBRO = {
    eventos: [
        ev('2026-07-01', 'ingreso', 800), ev('2026-07-08', 'compra', 780, { fondo: 'Indie Global', isin: 'AA01', participaciones: 78, precio: 10 }),
        ev('2026-08-01', 'ingreso', 130), ev('2026-08-31', 'interes', 0.5), ev('2026-08-31', 'retencion', 0.1), ev('2026-09-01', 'ingreso', 130), ev('2026-09-05', 'comision', 2.4),
        ev('2026-10-02', 'traspaso_sale', 800, { fondo: 'Indie Global', isin: 'AA01', participaciones: 78, grupo: 'ida' }), ev('2026-10-05', 'traspaso_entra', 800, { fondo: 'Monetario', isin: 'MM01', participaciones: 8, grupo: 'ida' }),
        ev('2026-10-12', 'traspaso_sale', 801, { fondo: 'Monetario', isin: 'MM01', participaciones: 8, grupo: 'vuelta' }),
        ev('2026-10-16', 'traspaso_entra', 600, { fondo: 'Rock Acciones', isin: 'RR01', participaciones: 60, grupo: 'vuelta' }), ev('2026-10-16', 'traspaso_entra', 198, { fondo: 'Rock Bonos', isin: 'RR02', participaciones: 20, grupo: 'vuelta' }),
        ev('2026-11-03', 'compra', 200, { fondo: 'Rock Acciones', isin: 'RR01', participaciones: 20, precio: 10, efectivo_despues: 78 })
    ],
    fotos: [{ fecha: '2026-11-30', total: 1100, efectivo: 78, detalle: [{ fondo: 'Rock Acciones', isin: 'RR01', valor: 822 }, { fondo: 'Rock Bonos', isin: 'RR02', valor: 200 }], fuente: 'informe' }],
    cambios: [{ desde: '2026-10-01', hasta: '2026-10-31', de: 'Indie', a: 'Rock', sin_cambio: 810 }]
};
const limpio = () => L.invLibroLimpiar(LIBRO, 't').libro;
const ENVIOS = [['2026-06-30', 800], ['2026-07-31', 130], ['2026-08-31', 130]].map(([fecha, importe]) => ({ fecha, importe }));

test('la copia del servidor es la misma que la de la app (node scripts/libro-servidor.mjs)', () => {
    assert.equal(readFileSync(new URL('../supabase/functions/_shared/libro-inversion.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n'), copia);
});

test('efectivo, coste por traspasos y cuadre', () => {
    const r = L.invLibroCalcular(limpio(), ENVIOS);
    assert.deepEqual(r.avisos, []);
    assert.equal(r.efectivo, 78);
    assert.equal(r.invertido, 980);
    assert.equal(r.ingresado, 1060);
    // Un traspaso no es una venta: lo que costó Indie (780) pasa entero a los dos fondos de Rock.
    assert.equal(r.ventas.length, 0);
    assert.equal(r.fondos.reduce((s, f) => s + Math.round(f.coste * 100), 0), 98000);
    assert.deepEqual(r.fondos.map(f => [f.nombre, f.participaciones, f.valor]), [['Rock Acciones', 80, 822], ['Rock Bonos', 20, 200]]);
});

test('un cambio de cartera separa la diferencia', () => {
    const [c] = L.invLibroCalcular(limpio()).cambios;
    assert.deepEqual([c.antes, c.despues, c.diferencia, c.intermedios, c.camino, c.dias, c.frenteASeguir, c.completo], [800, 798, -2, 1, -3, 14, -12, true]);
});

test('lo que no cuadra se dice una vez, con su importe y su fecha', () => {
    const l = limpio();
    l.eventos.find(e => e.tipo === 'comision').importe = 0.4;
    const r = L.invLibroCalcular(l, ENVIOS);
    assert.deepEqual(r.avisos.map(a => [a.fecha, a.euros]), [['2026-11-03', -2]]);
    assert.equal(r.efectivo, 78, 'manda la cifra real');
    assert.match(L.invLibroCalcular(limpio(), ENVIOS.slice(0, 2)).avisos[0].texto, /llegó más dinero/);
    const sinVuelta = limpio(); sinVuelta.eventos = sinVuelta.eventos.filter(e => e.grupo !== 'vuelta' || e.tipo !== 'traspaso_entra');
    assert.ok(L.invLibroCalcular(sinVuelta).avisos.some(a => /no consta que entrara/.test(a.texto)));
});

test('sin grupo, la entrada de otro día se empareja con su salida', () => {
    const { libro } = L.invLibroLimpiar({ eventos: [ev('2026-07-01', 'ingreso', 100), ev('2026-07-02', 'compra', 100, { fondo: 'A', participaciones: 10 }), ev('2026-08-01', 'traspaso_sale', 110, { fondo: 'A', participaciones: 10 }), ev('2026-08-06', 'traspaso_entra', 109.5, { fondo: 'B', participaciones: 5 })] }, 't');
    const r = L.invLibroCalcular(libro);
    assert.deepEqual(r.avisos, []);
    assert.deepEqual(r.fondos.map(f => [f.nombre, f.coste]), [['B', 100]]);
});

test('venta parcial por orden de compra, y datos que no valen', () => {
    const { libro, rechazos } = L.invLibroLimpiar({ eventos: [ev('2026-01-01', 'ingreso', 400), ev('2026-01-02', 'compra', 100, { fondo: 'A', participaciones: 10 }), ev('2026-02-02', 'compra', 200, { fondo: 'A', participaciones: 10 }), ev('2026-03-02', 'venta', 300, { fondo: 'A', participaciones: 15 }),
        ev('3 de mayo', 'ingreso', 1), ev('2026-05-03', 'compra', 5), ev('2026-05-03', 'ingreso', -5), ev('2026-05-03', 'regalo', 5)], fotos: [{ fecha: '2026-04-01', total: 10, fondos: 5, efectivo: 1 }] }, 't');
    assert.equal(libro.eventos.length, 4);
    assert.equal(rechazos.length, 5);
    assert.deepEqual(L.invLibroCalcular(libro).ventas.map(v => [v.adquisicion, v.ganancia]), [[200, 100]]);
});

test('el reparto sale del correo si no hay recorrido, y lo enviado después es efectivo', () => {
    const acc = { contributions: [{ month: '2026-11', amount: 150, value: 1100, correo: { valor: 1022, gananciasInicio: 42 } }, { month: '2026-12', amount: 130 }] };
    const r = L.invLibroReparto(acc, 1230, [...ENVIOS, { fecha: '2026-12-02', importe: 130 }]);
    assert.deepEqual([r.origen, r.efectivo, r.fondos, r.invertido, r.ganancia], ['correo', 208, 1022, 980, 42]);
    assert.equal(L.invLibroReparto({ contributions: [] }, 100, []), null);
});

const CUENTA = { id: 'inv1', name: 'Cartera Rock', horizonte: 'largo', riesgo: 'bajo', notes: 'Indie', contributions: [{ month: '2026-11', amount: 0, value: 1090, guardado: true }] };
const MOVS = ENVIOS.map((e, i) => ({ id: 'm' + i, date: e.fecha, type: 'expense', amount: e.importe, account: 'bancos', category: 'cat_inversion_gasto', note: 'inversion' }));

async function servidor() {
    const src = readFileSync(new URL('../supabase/functions/bitacora-mcp/index.ts', import.meta.url), 'utf8').replace(/^import .*$/gm, '') + '\nexport { llamar };\n';
    const ruta = join(mkdtempSync(join(tmpdir(), 'bitacora-mcp-')), 'index.ts'), cola = [];
    writeFileSync(ruta, `import { invLibroCalcular, invLibroLimpiar, invLibroPonerValores, invLibroReparto, invLibroUnir } from '${new URL('../supabase/functions/_shared/libro-inversion.js', import.meta.url).href}';
const createClient = () => globalThis.__sb; const buscarActivo = async () => null, preciosDePosiciones = async () => ({}); globalThis.Deno = { env: { get: () => 'x' }, serve: () => {} };\n` + src);
    const data = { financeProfile: { investmentAccounts: [structuredClone(CUENTA)] }, financePro: { accounts: {}, categories: [], transactions: MOVS } };
    globalThis.__sb = { from: t => { const q = { select: () => q, eq: () => q, order: async () => ({ data: [] }), maybeSingle: async () => ({ data: { data } }), insert: async f => { cola.push(f.op); return { error: null }; } }; return q; } };
    return { cola, ...(await import(pathToFileURL(ruta).href)) };
}

test('el conector lee, ensaya sin guardar, propone una sola vez, y la app lo aplica, lo enseña y lo deshace', async () => {
    const srv = await servidor(), pide = a => srv.llamar('u', 'libro_inversion', { cuenta: 'rock', ...a });
    const leido = await pide({ accion: 'leer' });
    assert.equal(leido.enviado_desde_sus_cuentas.length, 3);
    const ensayo = await pide({ accion: 'ensayar', ...LIBRO });
    assert.equal(srv.cola.length, 0);
    assert.equal(ensayo.cuadra, true, JSON.stringify(ensayo.descuadres));
    assert.match(ensayo.la_cuenta_quedaria.reparto.en_los_fondos, /^1\.?022,00/);
    const mal = await pide({ accion: 'proponer', eventos: [...LIBRO.eventos, ev('ayer mismo', 'ingreso', 3)] });
    assert.ok(mal.sin_proponer); assert.equal(srv.cola.length, 0);
    await pide({ accion: 'proponer', ...LIBRO, notas_cuenta: 'Cartera Rock de MyInvestor' });
    assert.equal(srv.cola.length, 1);

    const { ctx, run } = cargarApp({ hoy: '2026-12-15' });
    ctx.__op = JSON.stringify(srv.cola[0]); ctx.__acc = JSON.stringify(CUENTA); ctx.__movs = JSON.stringify(MOVS);
    const r = JSON.parse(run(`(() => {
        saveData = async () => {}; financePro.transactions = JSON.parse(__movs); financeProfile.investmentAccounts = [JSON.parse(__acc)]; invSincronizarMovimientos(); syncInvestedTotal();
        const antes = JSON.stringify(financeProfile.investmentAccounts), espera = opEspera(JSON.parse(__op));
        const lin = aplicarOpConector(JSON.parse(__op), 'b1'), acc = financeProfile.investmentAccounts[0];
        const valor = investmentAccountValue(acc), notas = acc.notes, html = invFichaHtml(acc), fiscal = invResumenFiscalDatos('2026');
        invSincronizarMovimientos(); const otra = investmentAccountValue(acc);
        openInvRecorrido('inv1');
        registroConector = [{ id: 'r1', ref: 'b1', deshacer: lin.deshacer, texto: lin.texto }];
        return JSON.stringify({ espera, valor, otra, notas, html, fiscal: [fiscal.ventas.length, fiscal.interesesPorCuenta[0].bruto, fiscal.interesesPorCuenta[0].retencion], texto: lin.texto, deshacer: lin.deshacer.antes, antes });
    })()`));
    assert.equal(r.espera, true);
    assert.equal(r.valor, 1100); assert.equal(r.otra, 1100, 'sincronizar los movimientos no pisa la cifra real');
    assert.equal(r.notas, 'Cartera Rock de MyInvestor');
    for (const t of ['qué hay dentro.', 'en los fondos.', 'efectivo, sin invertir.', 'de Indie a Rock.', 'todo cuadra.', 'costó ']) assert.ok(r.html.includes(t), t);
    assert.deepEqual(r.fiscal, [0, 0.5, 0.1]);
    assert.deepEqual([r.deshacer], JSON.parse(r.antes));
});
