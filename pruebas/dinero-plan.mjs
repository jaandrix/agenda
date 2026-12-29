// Cobros cada varios meses, el mes ya comprometido, lo que cuesta un plan, los precios en horas de trabajo y el ensayo
// del mes. Todo con datos inventados y el reloj fijado.
//     node --test pruebas/dinero-plan.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { cargarApp } from './finanzas.mjs';
import { cargarMotor } from './finanzas-ios.mjs';

const { ctx, run } = cargarApp();
const RELOJ = `{ const Real = Date; globalThis.__ahora = Real.now();
    Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(__ahora); } static now() { return __ahora; } }; }`;
run(RELOJ);
for (const f of ['coste-plan', 'ensayo-mes']) vm.runInContext(readFileSync(new URL(`../js/bajo-demanda/${f}.js`, import.meta.url), 'utf8'), ctx, { filename: f });
run(`__guardados = 0; saveData = async () => { __guardados++; }; showToast = () => {}; render = () => {}; repintarTrasModal = () => {};`);
const deApp = c => JSON.parse(run(`JSON.stringify(${c})`) ?? 'null');
const estado = (dia, entradas, movs = [], extra = {}) => {
    ctx.__ahora = new Date(dia + 'T10:00:00').getTime();
    ctx.__d = JSON.stringify({ entradas, movs, extra });
    run(`__vaciar({ bancos: __s = JSON.parse(__d).extra.saldo || 0 }); financeProfile = { ...financeProfileVacio(), ...(JSON.parse(__d).extra.perfil || {}) };
        entries = JSON.parse(__d).entradas; filteredEntries = [...entries]; financePro.transactions = JSON.parse(__d).movs; financePro.programados = JSON.parse(__d).extra.programados || []; invalidarCachesDerivadas();`);
};
const sub = (id, cobro, mas = {}) => ({ id, type: 'subscription', title: id, active: true, proAccount: 'bancos', ...(cobro ? { amount: 0, renewalDay: 0, vigilar: false, cobro } : {}), ...mas });
const gasto = (id, date, amount, note, mas = {}) => ({ id, type: 'expense', account: 'bancos', date, amount, note, ...mas });
const cobros = (a, b) => deApp(`cobrosEntre('${a}', '${b}').map(x => [x.e.id, x.fecha, x.importe])`);
const ANUAL = { cada: 12, importe: 120, dia: 15, mes: '2026-03' };

test('un cobro anual sale una vez al año, también al cambiar de año', () => {
    estado('2026-01-01', [sub('seguro', ANUAL)]);
    assert.deepEqual(cobros('2026-01-01', '2028-12-31'), [['seguro', '2026-03-15', 120], ['seguro', '2027-03-15', 120], ['seguro', '2028-03-15', 120]]);
    let dias = 0;
    for (let i = 0; i < 365; i++) {
        const f = run(`asistSumar('2026-01-01', ${i})`);
        const l = deApp(`getRecurringCalendarEntries('${f}').filter(e => e._recurringPayment).map(e => [e.date, e.amount])`);
        if (l.length) { dias++; assert.deepEqual(l, [['2026-03-15', 120]]); }
    }
    assert.equal(dias, 1);
});

test('trimestral que cruza el año, con el mes de referencia por delante o por detrás', () => {
    for (const mes of ['2026-11', '2027-02', '2025-02', '2030-05']) {
        estado('2026-10-20', [sub('gas', { cada: 3, importe: 30, dia: 10, mes })]);
        assert.deepEqual(cobros('2026-10-20', '2027-06-30').map(x => x[1]), ['2026-11-10', '2027-02-10', '2027-05-10'], mes);
    }
});

test('los meses cortos cobran el último día sin perder el 31', () => {
    estado('2026-12-01', [sub('luz', { cada: 2, importe: 40, dia: 31, mes: '2026-12' })]);
    assert.deepEqual(cobros('2026-12-01', '2028-04-30').map(x => x[1]), ['2026-12-31', '2027-02-28', '2027-04-30', '2027-06-30', '2027-08-31', '2027-10-31', '2027-12-31', '2028-02-29', '2028-04-30']);
});

test('no se cobra antes del alta ni durante una baja', () => {
    estado('2026-01-01', [sub('a', ANUAL, { altaDesde: '2026-03-16' })]);
    assert.deepEqual(cobros('2026-01-01', '2027-12-31').map(x => x[1]), ['2027-03-15']);
    assert.equal(run(`cobroProximo(entries[0], '2026-01-01')`), '2027-03-15');
    estado('2026-01-01', [sub('b', ANUAL, { bajas: [{ desde: '2027-01-10', hasta: '2027-09-01' }] })]);
    assert.deepEqual(cobros('2026-01-01', '2028-12-31').map(x => x[1]), ['2026-03-15', '2028-03-15']);
    estado('2026-03-01', [sub('c', ANUAL, { active: false, bajas: [{ desde: '2026-02-01' }] })]);
    assert.deepEqual(cobros('2026-03-01', '2028-12-31'), []);
});

test('presupuesto: el cobro anual pesa entero en su mes, y el equivalente al mes es la doceava parte', () => {
    estado('2026-03-01', [sub('seguro', ANUAL), sub('tele', null, { amount: 10, renewalDay: 5 })]);
    assert.deepEqual(deApp(`['2026-02', '2026-03', '2026-04', '2027-03'].map(m => budgetAutoResumen('subscription', m))`),
        [{ total: 10, n: 1, apartar: 10 }, { total: 130, n: 2, apartar: 10 }, { total: 10, n: 1, apartar: 10 }, { total: 130, n: 2, apartar: 10 }]);
    assert.equal(run('financeRecurringTotal()'), 20);
    assert.deepEqual(deApp(`['2026-02', '2026-03'].map(m => recurrenteEstadoMes(entries[0], m))`), ['no', 'pronto']);
});

test('el cargo del banco se reconoce solo en su mes, y deja de estar pendiente', () => {
    estado('2026-03-20', [sub('Seguro Norte', ANUAL)]);
    assert.equal(run('suscripcionesPorCobrarMes()'), 120);
    const buscar = (f, imp) => deApp(`financeProBuscarRecurrente({ id: 'x', type: 'expense', account: 'bancos', date: '${f}', amount: ${imp}, note: 'SEGURO NORTE SA' })`);
    const hecho = buscar('2026-03-16', 131);
    assert.ok(hecho, 'una subida del 9 % se reconoce');
    assert.equal(buscar('2026-06-15', 120), null);
    estado('2026-03-20', [sub('Seguro Norte', ANUAL)], [gasto('t', '2026-03-16', 131, 'x', { recurringEntryId: 'Seguro Norte', cicloMes: '2026-03' })]);
    assert.equal(run('suscripcionesPorCobrarMes()'), 0);
    assert.equal(run(`suscripcionesPrevistas(400)[0].faltan`), 360);
});

test('no se genera ningún cargo de más al abrir la app un año entero', () => {
    estado('2026-01-02', [sub('seguro', ANUAL, { altaDesde: '2026-01-01' })]);
    for (let m = 1; m <= 12; m++) { ctx.__ahora = new Date(2026, m - 1, 28, 10).getTime(); run('prepararFinanzas()'); }
    assert.ok(deApp('financePro.transactions').length <= 1);
});

test('editada desde una app antigua manda la periodicidad, y las cifras mensuales se quitan', () => {
    estado('2026-03-01', [sub('seguro', ANUAL, { amount: 120, renewalDay: 15, vigilar: true })]);
    assert.equal(run('cobroDe(entries[0]).cada'), 12);
    assert.equal(run('cobrosNormalizar()'), true);
    assert.deepEqual(deApp('[entries[0].amount, entries[0].renewalDay, entries[0].vigilar]'), [0, 0, false]);
    assert.equal(run('cobrosNormalizar()'), false);
    estado('2026-03-01', [sub('roto', { cada: 12, importe: 50 })]);
    assert.equal(run('suscripcionesPorCobrarMes()'), 0, 'un dato roto no cobra nada');
});

test('el formulario: guardar sin tocar no cambia el día 31, y pasar a mensual no deja restos', () => {
    estado('2026-12-01', [sub('luz', { cada: 2, importe: 40, dia: 31, mes: '2026-12' })]);
    const f = (previa, datos) => deApp(`(() => { const e = {}; const falta = cobroDesdeFormulario(e, ${previa}, ${JSON.stringify(datos)}); return { falta, ...e }; })()`);
    assert.deepEqual(f('entries[0]', { importe: 40, cada: 2, proximo: '2027-02-28', vigilar: false }).cobro, { cada: 2, importe: 40, dia: 31, mes: '2027-02' });
    assert.equal(f('entries[0]', { importe: 40, cada: 2, proximo: '2027-02-20', vigilar: false }).cobro.dia, 20);
    assert.deepEqual(f('entries[0]', { importe: 9, cada: 1, dia: 4, vigilar: true, aviso: 3 }), { falta: '', avisoCobro: 3, amount: 9, renewalDay: 4, vigilar: true });
    assert.match(f('null', { importe: 9, cada: 12, proximo: '' }).falta, /próximo cobro/);
    assert.match(f('null', { importe: 9, cada: 0, proximo: '2027-01-01' }).falta, /cada cuántos meses/);
});

test('avisar antes: solo dentro de los días elegidos y si no ha llegado ya', () => {
    const e = sub('seguro', ANUAL, { avisoCobro: 7 });
    const avisa = (dia, movs) => { estado(dia, [e], movs); return deApp('cobrosPorAvisar().map(x => x.faltan)'); };
    assert.deepEqual(avisa('2026-03-07'), []);
    assert.deepEqual(avisa('2026-03-08'), [7]);
    assert.deepEqual(avisa('2026-03-15'), [0]);
    assert.deepEqual(avisa('2026-03-16'), []);
    assert.deepEqual(avisa('2026-03-14', [gasto('t', '2026-03-13', 120, 'x', { recurringEntryId: 'seguro', cicloMes: '2026-03' })]), []);
    estado('2026-12-29', [sub('enero', { cada: 12, importe: 60, dia: 2, mes: '2027-01' }, { avisoCobro: 7 })]);
    assert.deepEqual(deApp('cobrosPorAvisar().map(x => x.fecha)'), ['2027-01-02']);
});

test('conector: cambiar el importe de una anual sigue siendo anual', () => {
    estado('2026-03-01', [sub('seguro', ANUAL)]);
    assert.deepEqual(deApp('cobroAdaptarCambio(entries[0], { amount: 150, title: "x" })'), { title: 'x', cobro: { ...ANUAL, importe: 150 } });
    assert.deepEqual(deApp('cobroAdaptarCambio(entries[0], { active: false })'), { active: false });
});

test('las pantallas se pintan con cobros de varios meses', () => {
    estado('2026-03-10', [sub('seguro', ANUAL), sub('tele', null, { amount: 10, renewalDay: 5 }), sub('gas', { cada: 3, importe: 30, dia: 31, mes: '2026-04' }, { type: 'fixed_expense' })]);
    for (const c of ['renderGestorSuscripciones()', 'finResPanelSuscripciones()', 'renderFinanzasResumen()', 'cobroCampos(entries[0])', 'cobroCampos(null)']) {
        const h = run(c);
        assert.doesNotMatch(h, /undefined|NaN|Infinity|Invalid/, c);
    }
    assert.match(run('renderGestorSuscripciones()'), /cada año, el 15 mar, 10,00\u00a0€ al mes/);
});

// ---- el mes ya comprometido ----
test('comprometido: cobros que faltan, programados y planes con precio, cada cosa una vez', () => {
    estado('2026-03-10', [
        sub('seguro', ANUAL), sub('tele', null, { amount: 10, renewalDay: 5 }), sub('abril', { ...ANUAL, mes: '2026-04' }),
        { id: 'cena', type: 'event', title: 'Cena', date: '2026-03-20', coste: { previsto: 50, gastos: ['g1'] } },
        { id: 'pasada', type: 'event', title: 'Pasada', date: '2026-03-09', coste: { previsto: 99 } },
        { id: 'abr', type: 'event', title: 'Abril', date: '2026-04-01', coste: { previsto: 99 } },
        { id: 'viaje', type: 'travel', title: 'Roma', startDate: '2026-03-30', endDate: '2026-04-03', expenses: [{ amount: 100 }], coste: { previsto: 400 } },
        { id: 'concierto', type: 'event', title: 'Concierto', date: '2026-03-25', coste: { previsto: 35 } },
        { id: 'sin', type: 'event', title: 'Sin precio', date: '2026-03-25' },
    ], [gasto('g1', '2026-03-02', 20, 'señal'), gasto('g2', '2026-03-03', 60, 'vuelo', { viaje: true, viajeId: 'viaje' })],
    { saldo: 1000, programados: [{ id: 'p1', date: '2026-03-25', amount: 35, note: 'entradas' }, { id: 'p2', date: '2026-04-02', amount: 500 }, { id: 'p3', date: '2026-03-28', amount: 12, note: 'taller' }] });
    const c = deApp('mesComprometido()');
    assert.deepEqual([c.totalCobros, c.totalProgramados, c.totalPlanes, c.total], [130, 47, 270, 447]);
    assert.deepEqual(c.planes.map(p => [p.texto, p.importe]), [['Cena', 30], ['Roma', 240]]);
    const p = deApp('asistPermitir(100)');
    assert.equal(+(p.saldo - p.resto - p.cargos - p.programado - p.planes).toFixed(2), +p.queda.toFixed(2));
    assert.equal(+(p.queda - 100).toFixed(2), +p.tras.toFixed(2));
    const h = run('renderMesComprometido(mesComprometido())');
    for (const t of ['seguro', 'tele', 'taller', 'Cena', 'Roma', 'aún no ha llegado']) assert.ok(h.includes(t), t);
});

test('el último día de diciembre no arrastra los cobros de enero', () => {
    estado('2026-12-31', [sub('ene', { cada: 12, importe: 80, dia: 1, mes: '2027-01' }), sub('dic', { cada: 12, importe: 20, dia: 31, mes: '2026-12' })]);
    assert.deepEqual(deApp('mesComprometido().cobros.map(x => [x.texto, x.importe])'), [['dic', 20]]);
});

// ---- lo que cuesta un plan ----
test('propone por fecha, concepto, lugar o importe, y no une nada sola', () => {
    estado('2026-03-21', [
        { id: 'ev', type: 'event', title: 'Concierto de Vetusta', place: 'Sala Mozart', date: '2026-03-20', coste: { previsto: 45 } },
        { id: 'otro', type: 'event', title: 'Otro', date: '2026-03-20', coste: { gastos: ['ajeno'] } }, sub('tele', null, { amount: 10, renewalDay: 20 }),
    ], [
        gasto('dia', '2026-03-20', 12, 'bar'), gasto('concepto', '2026-01-10', 45, 'entradas VETUSTA'), gasto('lugar', '2026-03-19', 5, 'parking mozart'), gasto('importe', '2026-03-05', 45, 'ticket'),
        gasto('nada', '2026-03-05', 8, 'pan'), gasto('ajeno', '2026-03-20', 9, 'x'), gasto('fijo', '2026-03-20', 10, 'tele', { recurringEntryId: 'tele' }), gasto('viaje', '2026-03-20', 7, 'x', { viaje: true }),
        { ...gasto('ingreso', '2026-03-20', 45, 'vetusta'), type: 'income' }, gasto('ahorro', '2026-03-20', 45, 'hucha', { ahorro: true }),
    ]);
    assert.deepEqual(deApp('planPropuestas(entries[0]).map(x => x.t.id)').sort(), ['concepto', 'dia', 'importe', 'lugar']);
    assert.deepEqual(deApp('planCoste(entries[0])').total, 0);
    const antes = run('JSON.stringify([financePro, entries])');
    run(`costePlanId = 'ev'; renderCostePlan()`);
    assert.equal(run('JSON.stringify([financePro, entries])'), antes);
    assert.equal(run('costePlanMarcados.size'), 0);
});

test('unir, separar y el total; un gasto no vale para dos planes', () => {
    estado('2026-03-21', [{ id: 'a', type: 'event', title: 'A', date: '2026-03-20' }, { id: 'b', type: 'event', title: 'B', date: '2026-03-20' }], [gasto('1', '2026-03-20', 10.1, 'x'), gasto('2', '2026-03-20', 20.2, 'y')]);
    assert.equal(run(`planUnir(entries[0], ['1', '2', 'no-existe'])`), 2);
    assert.equal(run(`planUnir(entries[1], ['1'])`), false);
    assert.equal(run('planCoste(entries[0]).total'), 30.3);
    run(`planSeparar(entries[0], '1')`);
    assert.equal(run('planCoste(entries[0]).total'), 20.2);
    run(`planCambiarGasto('2', '9')`);
    assert.deepEqual(deApp('entries[0].coste'), { gastos: ['9'] });
    assert.equal(run('planCoste(entries[0]).total'), 0, 'si el movimiento ya no existe, no suma');
    run(`planSeparar(entries[0], '9')`);
    assert.equal(run(`'coste' in entries[0]`), false);
});

test('viaje: unir usa la marca de siempre y no cuenta dos veces', () => {
    estado('2026-03-21', [{ id: 'v', type: 'travel', title: 'Roma', destination: 'Roma', startDate: '2026-03-10', endDate: '2026-03-14', expenses: [{ amount: 15 }], coste: { previsto: 100 } }], [gasto('vuelo', '2026-01-10', 60, 'Vuelos Roma'), gasto('pizza', '2026-03-11', 12, 'pizzeria')]);
    assert.equal(run(`planUnir(entries[0], ['vuelo', 'pizza'])`), 2);
    const c = deApp('planCoste(entries[0])');
    assert.deepEqual([c.total, c.queda], [87, 13]);
    assert.equal(run(`financeProGastosDelViaje(entries[0]).length`), 2);
    run(`planSeparar(entries[0], 'vuelo')`);
    assert.equal(run('planCoste(entries[0]).total'), 27);
});

// ---- en horas de tu trabajo ----
test('horas de trabajo: apagado o sin datos no se enseña', () => {
    for (const v of [undefined, { activo: false, sueldo: 1300, horas: 40 }, { activo: true, sueldo: 1300 }, { activo: true, horas: 40 }, { activo: true, sueldo: 0, horas: 40 }]) {
        estado('2026-03-01', [], [], { perfil: { valorHora: v, wishlist: [{ id: 'w', title: 'x', price: 75 }] } });
        assert.equal(run('horasTrabajo(75)'), '');
        assert.doesNotMatch(run('renderWishlistSection()'), /de tu trabajo/);
    }
    // 1.300 € al mes a 40 h por semana son 173,33 h al mes: 7,50 € la hora.
    estado('2026-03-01', [], [], { perfil: { valorHora: { activo: true, sueldo: 1300, horas: 40 }, wishlist: [{ id: 'w', title: 'x', price: 75 }] } });
    assert.deepEqual(deApp('[75, 3.75, 11.25, 0.01, 0, 7500].map(horasTrabajo)'), ['10 h', '30 min', '1 h 30 min', 'menos de un minuto', '', '1000 h']);
    assert.match(run('renderWishlistSection()'), /10 h de tu trabajo/);
});

// ---- ensayar el mes ----
test('ensayar el mes: cuenta bien y no toca ni guarda nada', () => {
    estado('2026-03-10', [sub('seguro', ANUAL), { id: 'v', type: 'event', title: 'Cena', date: '2026-03-20', coste: { previsto: 30 } }], [gasto('g', '2026-03-02', 20, 'x')], { saldo: 1000, programados: [{ id: 'p', date: '2026-03-25', amount: 40 }], perfil: { valorHora: { activo: true, sueldo: 1300, horas: 40 } } });
    run('finResFinDeMes()');
    const foto = () => run('JSON.stringify([financePro, financeProfile, entries])');
    const antes = foto(), guardados = run('__guardados');
    const campos = { 'ensayo-importe': { value: '' }, 'ensayo-texto': { value: '' }, 'ensayo-res': { innerHTML: '' } };
    ctx.__campos = campos;
    run(`document = { getElementById: id => __campos[id] || null }; openSheet = o => { __hoja = o; }; openEnsayoMes();`);
    const base = run('finResFinDeMes().fin');
    assert.equal(base, 1000 - 20 - 120 - 30 - 40);
    const anadir = (tipo, importe) => { run(`ensayoTipo = '${tipo}'`); campos['ensayo-importe'].value = importe; campos['ensayo-texto'].value = '<b>x</b>'; run('ensayoAnadir()'); };
    anadir('gasto', '200,50'); anadir('ingreso', '80');
    assert.equal(run('ensayoCalcular(ensayoLineas).final'), +(base - 120.5).toFixed(2));
    assert.ok(campos['ensayo-res'].innerHTML.includes('&lt;b&gt;x'));
    anadir('gasto', 'nada');
    assert.equal(run('ensayoLineas.length'), 2);
    run('ensayoQuitar(0)');
    assert.equal(run('ensayoCalcular(ensayoLineas).final'), base + 80);
    run('__hoja.onClosed()');
    assert.equal(run('ensayoLineas.length'), 0);
    assert.equal(foto(), antes);
    assert.equal(run('__guardados'), guardados);
    assert.doesNotMatch(readFileSync(new URL('../js/bajo-demanda/ensayo-mes.js', import.meta.url), 'utf8').replace(/\/\/.*/g, ''), /saveData|commitFinanceChange|localStorage|financePro\b|financeProfile/);
});

// ---- iPhone ----
test('el motor del iPhone enseña y edita una anual sin volverla mensual', () => {
    const m = cargarMotor();
    const e = [sub('seguro', ANUAL, { altaDesde: '2025-01-01' }), { id: 'v', type: 'travel', title: 'Roma', startDate: '2026-03-01', endDate: '2099-01-01', expenses: [{ amount: 5 }], coste: { previsto: 50 } }];
    m(`__fin.cargar(${JSON.stringify(JSON.stringify({ enabled: true, accounts: { bancos: { name: 'B', balance0: 100 } }, categories: [], transactions: [], rules: [], programados: [] }))}, ${JSON.stringify(JSON.stringify(e))}, '{}', null)`);
    const g = JSON.parse(m('__fin.gestor()'));
    assert.equal(g.activas[0].importe, 120);
    assert.equal(JSON.parse(m('__fin.permitir(10)')).planes, 45);
    const d = JSON.parse(m(`__fin.suscripcionDatos('seguro')`));
    assert.deepEqual([d.importe, d.dia], ['120', 15]);
    const r = m(`__fin.guardarSuscripcion(${JSON.stringify(JSON.stringify({ ...d, importe: '130' }))})`);
    assert.match(r, /"importe":130/);
    assert.match(r, /"cada":12/);
    assert.doesNotMatch(r, /"amount":130/);
});

// ---- servidor (sin desplegar): las dos funciones con la misma cuenta que la app ----
const servidor = async (nombre, exporta) => {
    const f = readFileSync(new URL(`../supabase/functions/${nombre}/index.ts`, import.meta.url), 'utf8');
    const ruta = join(mkdtempSync(join(tmpdir(), 'bitacora-srv-')), 'index.ts');
    writeFileSync(ruta, `const createClient = () => globalThis.__sbDinero, buscarActivo = async () => [], preciosDePosiciones = async () => ({});\nconst eventosDelDia = (l, d) => l.filter(e => e.type === 'event' && e.date === d);
globalThis.Deno = { env: { get: () => 'x' }, serve: () => {} };\n` + f.replace(/^import .*$/gm, '') + `\nexport { ${exporta} };\n`);
    return import(pathToFileURL(ruta).href);
};

test('avisos-diarios: avisa a los días elegidos, una vez por cobro, y vigila solo en su mes', async () => {
    const s = await servidor('avisos-diarios', 'calcularAvisos, avisoSemana');
    const datos = { entries: [sub('Seguro', { ...ANUAL, vigilar: true }, { avisoCobro: 7 })], financePro: { transactions: [] } };
    const claves = dia => s.calcularAvisos(datos, dia, 0).map(a => a.clave);
    assert.deepEqual(claves('2026-03-07'), []);
    assert.deepEqual(claves('2026-03-08'), ['cobro:Seguro:2026-03-15']);
    assert.deepEqual(claves('2026-03-10'), ['cobro:Seguro:2026-03-15']);
    assert.deepEqual(claves('2026-03-18'), ['aportacion:Seguro:2026-03']);
    assert.deepEqual(claves('2026-06-18'), []);
    assert.match(s.avisoSemana(datos, '2026-03-14').texto, /1 cargo \(120/);
    assert.equal(s.avisoSemana(datos, '2026-06-14'), null);
});

test('bitacora-mcp: alta anual, cambio que la respeta y vuelta a mensual, aplicados en la app', async () => {
    const cola = [], datos = { entries: [] };
    const q = { select: () => q, eq: () => q, order: async () => ({ data: [] }), maybeSingle: async () => ({ data: { data: datos } }), insert: async f => { cola.push(f.op); return { error: null }; } };
    globalThis.__sbDinero = { from: () => q };
    const s = await servidor('bitacora-mcp', 'llamar');
    const pedir = async a => { cola.length = 0; const r = await s.llamar('u', 'suscripcion', a); return { r, op: cola[0] }; };
    await assert.rejects(pedir({ accion: 'alta', nombre: 'Seguro', importe: 120, cada_meses: 12 }), /proximo_cobro/);
    const alta = await pedir({ accion: 'alta', nombre: 'Seguro', importe: 120, cada_meses: 12, proximo_cobro: '2027-03-15', avisar_dias_antes: 7 });
    assert.deepEqual([alta.op.datos.amount, alta.op.datos.renewalDay, alta.op.datos.cobro, alta.op.datos.avisoCobro], [0, 0, { cada: 12, importe: 120, dia: 15, mes: '2027-03' }, 7]);
    assert.match(alta.r, /cada año/);
    datos.entries = [{ id: 's', type: 'subscription', active: true, ...alta.op.datos }];
    const sube = await pedir({ accion: 'cambiar', nombre: 'Seguro', importe: 150 });
    assert.deepEqual(sube.op.datos, { amount: 0, renewalDay: 0, vigilar: false, cobro: { cada: 12, importe: 150, dia: 15, mes: '2027-03' } });
    const mensual = await pedir({ accion: 'cambiar', nombre: 'Seguro', cada_meses: 1, importe: 11, dia: 4 });
    assert.deepEqual(mensual.op.datos, { amount: 11, renewalDay: 4, vigilar: false, cobro: null });
    estado('2027-01-10', datos.entries);
    ctx.__op = JSON.stringify(mensual.op);
    run('aplicarOpConector(JSON.parse(__op))');
    assert.deepEqual(deApp('cobroDe(entries[0])'), { cada: 1, importe: 11, dia: 4, mes: null, vigilar: false });
});

test('dos dispositivos: cambiar de mensual a anual y al revés se funde sin mezclar', () => {
    const fundir = (base, local, nube) => { ctx.__f = JSON.stringify([base, local, nube]); return deApp('fusionarTresBandas(...JSON.parse(__f))'); };
    const anual = sub('s', ANUAL), mensual = { id: 's', type: 'subscription', title: 's', active: true, proAccount: 'bancos', amount: 10, renewalDay: 5, vigilar: false };
    assert.deepEqual(fundir([anual], [mensual], [{ ...anual, title: 'otro' }]), [{ ...mensual, title: 'otro' }]);
    assert.deepEqual(fundir([mensual], [anual], [{ ...mensual, title: 'otro' }]), [{ ...anual, title: 'otro' }]);
    const ev = { id: 'e', type: 'event', coste: { previsto: 5, gastos: ['a'] } };
    assert.deepEqual(fundir([ev], [{ ...ev, coste: { previsto: 5, gastos: ['a', 'b'] } }], [{ ...ev, coste: { previsto: 9, gastos: ['a', 'c'] } }])[0].coste.gastos.sort(), ['a', 'b', 'c']);
});
