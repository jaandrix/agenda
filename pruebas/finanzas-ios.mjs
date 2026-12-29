// Finanzas de la app nativa (MotorFinanzas.swift): el mismo código de la web, cargado como en JavaScriptCore (con
// finanzas-entorno.js, los archivos de MotorFinanzas.archivos y finanzas-puente.js), da lo mismo que la web completa.
// Importar pasa por la diferencia que la app convierte en operaciones (CambioFinanzas): aquí se aplica igual que en
// Swift (aplicar), y el resultado tiene que ser el de importar en la web.
//     node --test pruebas/finanzas-ios.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { cargarApp } from './finanzas.mjs';

const raiz = new URL('..', import.meta.url);
const carpeta = new URL('ios/BitacoraApp/BitacoraNative/Features/Finanzas/', raiz);
const leer = u => readFileSync(u, 'utf8');
const archivos = [...leer(new URL('MotorFinanzas.swift', carpeta)).match(/static let archivos = \[([^\]]+)\]/)[1].matchAll(/"([\w-]+)"/g)].map(m => m[1]);

export function cargarMotor() {
    const ctx = {};
    vm.createContext(ctx);
    // JavaScriptCore no tiene structuredClone ni TextDecoder: el entorno los pone.
    vm.runInContext('delete globalThis.structuredClone;', ctx);
    vm.runInContext(leer(new URL('finanzas-entorno.js', carpeta)), ctx);
    archivos.forEach(f => vm.runInContext(leer(new URL(`js/${f}.js`, raiz)), ctx, { filename: f }));
    vm.runInContext(leer(new URL('finanzas-puente.js', carpeta)), ctx);
    return c => vm.runInContext(c, ctx);
}

// Lo mismo que ClaveImportacion.claves en Swift.
const clavesDe = t => {
    if (!t || typeof t.date !== 'string' || !Number.isFinite(Number(t.amount))) return [];
    const nota = t.bankNote ?? t.note ?? '', cifra = String(Number(t.amount));
    return [t.account && `${t.account}|${t.date}|${cifra}|${nota}`, t.transferTo && `${t.transferTo}|${t.date}|${cifra}|${nota}`, t.claveImport, t.claveImport2].filter(Boolean);
};

// Lo mismo que CambioFinanzas.aplicar en Swift.
export function aplicar(estado, c) {
    const pro = estado.financePro;
    const lista = pro.transactions;
    for (const id of c.movimientos.quitar) { const i = lista.findIndex(t => String(t.id) === id); if (i >= 0) lista.splice(i, 1); }
    const veces = () => { const v = {}; lista.forEach(t => clavesDe(t).forEach(k => { v[k] = (v[k] || 0) + 1; })); return v; };
    for (const x of c.movimientos.cambiar) {
        const t = lista.find(t => String(t.id) === x.id);
        if (!t) {
            if (x.siFalta && !lista.some(y => String(y.id) === String(x.siFalta.id)) && !clavesDe(x.siFalta).some(k => veces()[k])) lista.push(x.siFalta);
            continue;
        }
        Object.assign(t, x.poner);
        x.quitar.forEach(k => delete t[k]);
    }
    for (const x of c.movimientos.anadir) {
        if (lista.some(y => String(y.id) === String(x.t.id))) continue;
        if (x.claves) { const v = veces(); if (x.claves.some((k, i) => (v[k] || 0) > x.veces[i])) continue; }
        lista.push(x.t);
    }
    Object.entries(c.pro).forEach(([k, v]) => { if (v === null) delete pro[k]; else pro[k] = v; });
    Object.entries(c.perfil).forEach(([k, v]) => { if (v === null) delete estado.financeProfile[k]; else estado.financeProfile[k] = v; });
    const ent = estado.entries;
    for (const id of c.entradas.quitar) { const i = ent.findIndex(e => String(e.id) === id); if (i >= 0) ent.splice(i, 1); }
    for (const x of c.entradas.cambiar) { const e = ent.find(e => String(e.id) === x.id); if (e) { Object.assign(e, x.poner); x.quitar.forEach(k => delete e[k]); } }
    for (const e of c.entradas.anadir) if (!ent.some(y => String(y.id) === String(e.id))) ent.push(e);
}

const extracto = f => readFileSync(new URL(`pruebas/extractos/${f}`, raiz), 'utf8');
const REVOLUT = ['revolut-1.csv', 'revolut-2.csv', 'revolut-3.csv'].map(extracto);
const IBERCAJA = JSON.parse(extracto('ibercaja-1.json'));
const numero = t => +String(t).replace(',', '.');
const aperturaRevolut = () => { const c = REVOLUT[0].trim().split('\n')[1].split(','); return +(+c[9] - +c[5]).toFixed(2); };
const aperturaIbercaja = () => { const u = IBERCAJA[IBERCAJA.length - 1]; return +(numero(u[7]) - numero(u[6])).toFixed(2); };
const base = () => ({
    financePro: { enabled: true, accounts: { efectivo: { name: 'Efectivo', balance0: 0 }, bancos: { name: 'Ibercaja', balance0: aperturaIbercaja() }, online: { name: 'Revolut', balance0: aperturaRevolut() } }, categories: [], transactions: [], categoryBudgets: {}, rules: [], programados: [] },
    financeProfile: {}, entries: [],
});

function importarEnMotor(run, estado, datos, cuenta) {
    run(`__fin.cargar(${JSON.stringify(JSON.stringify(estado.financePro))}, ${JSON.stringify(JSON.stringify(estado.entries))}, ${JSON.stringify(JSON.stringify(estado.financeProfile))}, null)`);
    const texto = typeof datos === 'string' ? datos : JSON.stringify(datos);
    const vista = JSON.parse(run(`__fin.importarPreparar(${JSON.stringify(texto)}, ${JSON.stringify(cuenta)})`));
    const r = JSON.parse(run('__fin.importarEjecutar()'));
    if (r.cambios) aplicar(estado, r.cambios);
    return { vista, ...r.resultado };
}

const resumen = txs => JSON.stringify(txs.map(t => [t.account, t.transferTo || '', t.date, t.type, t.amount, t.note || '', !!t.pendiente]).sort());

test('importar en el iPhone da lo mismo que en la web', () => {
    const run = cargarMotor();
    const estado = base();
    REVOLUT.forEach(e => importarEnMotor(run, estado, e, 'online'));
    importarEnMotor(run, estado, IBERCAJA, 'bancos');
    const web = cargarApp();
    web.run(`__vaciar(${JSON.stringify({ online: aperturaRevolut(), bancos: aperturaIbercaja() })})`);
    REVOLUT.forEach(e => { web.ctx.__datos = e; web.run(`__importar(__datos, 'online')`); });
    web.ctx.__datos = IBERCAJA; web.run(`__importar(__datos, 'bancos')`);
    assert.equal(resumen(estado.financePro.transactions), resumen(JSON.parse(web.run('JSON.stringify(financePro.transactions)'))));
});

test('reimportar en el iPhone no añade nada y cuadra con el saldo', () => {
    const run = cargarMotor();
    const estado = base();
    assert.equal(importarEnMotor(run, estado, REVOLUT[0], 'online').cuadre.cuadra, true);
    const r = importarEnMotor(run, estado, REVOLUT[0], 'online');
    assert.equal(r.nuevos, 0);
    assert.equal(importarEnMotor(run, estado, IBERCAJA, 'bancos').cuadre.cuadra, true);
    assert.equal(importarEnMotor(run, estado, IBERCAJA, 'bancos').nuevos, 0);
});

test('las cuatro pestañas, la búsqueda y el gestor salen sin errores', () => {
    const run = cargarMotor();
    const estado = base();
    REVOLUT.forEach(e => importarEnMotor(run, estado, e, 'online'));
    estado.entries.push({ id: 'sub_1', type: 'subscription', title: 'Netflix', amount: 12.99, renewalDay: 3, active: true });
    run(`__fin.cargar(${JSON.stringify(JSON.stringify(estado.financePro))}, ${JSON.stringify(JSON.stringify(estado.entries))}, '{}', null)`);
    for (const tab of ['cuentas', 'movimientos', 'planificacion', 'resumen']) {
        const m = JSON.parse(run(`__fin.pestana('${tab}', '{"rango":"6m","n":30}')`));
        assert.ok(m && typeof m === 'object', tab);
    }
    const cuentas = JSON.parse(run(`__fin.pestana('cuentas', '{"rango":"all"}')`));
    assert.equal(cuentas.cuentas.find(c => c.id === 'online').saldo, run(`financeProAccountBalance('online')`));
    // 3.2: la flecha de cada cuenta (60 días): -1, 0 o 1, y el cambio con dos decimales.
    cuentas.cuentas.forEach(c => { assert.ok([-1, 0, 1].includes(c.tendencia), c.id); assert.equal(typeof c.cambio60, 'number'); });
    assert.ok(JSON.parse(run(`__fin.buscar('{"search":"a"}')`)).total > 0);
    assert.equal(JSON.parse(run('__fin.gestor()')).activas.length, 1);
    const baja = JSON.parse(run(`__fin.suscripcion('sub_1', 'baja')`));
    assert.equal(baja.cambios.entradas.cambiar[0].poner.active, false);
    // Escritura incremental: el motor se queda con la baja hasta que vuelve el documento.
    assert.equal(JSON.parse(run('__fin.gestor()')).activas.length, 0);
    assert.equal(run('__fin.cambio()'), true);
    // Si la operación no llegó a la cola, el documento de antes manda.
    const doc = c => `__fin.cargar(${JSON.stringify(JSON.stringify(estado.financePro))}, ${JSON.stringify(JSON.stringify(estado.entries))}, '{}', null, ${c})`;
    assert.equal(run(doc(true)), 'nuevo');
    assert.equal(JSON.parse(run('__fin.gestor()')).activas.length, 1);
    // Y si llega lo mismo que ya hay, no se recalcula nada.
    assert.equal(run(doc(true)), 'igual');
    aplicar(estado, baja.cambios);
    run(`__fin.suscripcion('sub_1', 'baja')`);
    assert.equal(run(doc(true)), 'igual', 'la vuelta de la propia escritura es lo mismo');
});

test('preparar Finanzas es idempotente', () => {
    const run = cargarMotor();
    const estado = base();
    importarEnMotor(run, estado, REVOLUT[0], 'online');
    estado.entries.push({ id: 'sub_1', type: 'subscription', title: 'Netflix', amount: 12.99, renewalDay: 1, active: true, proAccount: 'online' });
    const cargar = () => run(`__fin.cargar(${JSON.stringify(JSON.stringify(estado.financePro))}, ${JSON.stringify(JSON.stringify(estado.entries))}, ${JSON.stringify(JSON.stringify(estado.financeProfile))}, null)`);
    cargar();
    const p = JSON.parse(run('__fin.preparar()'));
    if (p.cambios) aplicar(estado, p.cambios);
    cargar();
    const otra = JSON.parse(run('__fin.preparar()'));
    assert.equal(otra.cambios, null);
});

test('editar en el iPhone un movimiento importado no lo duplica al reimportar', () => {
    const run = cargarMotor();
    const estado = base();
    importarEnMotor(run, estado, REVOLUT[0], 'online');
    const t = estado.financePro.transactions.find(x => x.type === 'expense' && !x.pendiente);
    const notaBanco = t.note;
    const cargar = () => run(`__fin.cargar(${JSON.stringify(JSON.stringify(estado.financePro))}, ${JSON.stringify(JSON.stringify(estado.entries))}, '{}', null)`);
    cargar();
    const d = JSON.parse(run(`__fin.movimientoDatos(${JSON.stringify(String(t.id))}, '')`));
    assert.equal(d.existe, true);
    const r = JSON.parse(run(`__fin.guardarMovimiento(${JSON.stringify(JSON.stringify({ ...d, id: String(t.id), nota: 'otra cosa', viaje: true }))})`));
    aplicar(estado, r.cambios);
    const e = estado.financePro.transactions.find(x => x.id === t.id);
    assert.equal(e.note, 'otra cosa');
    assert.equal(e.bankNote, notaBanco);
    assert.equal(e.viaje, true);
    assert.equal(importarEnMotor(run, estado, REVOLUT[0], 'online').nuevos, 0);
    cargar();
    const b = JSON.parse(run(`__fin.borrarMovimiento(${JSON.stringify(String(t.id))})`));
    assert.deepEqual(b.cambios.movimientos.quitar, [String(t.id)]);
});

test('más opciones: ajustar saldo, reglas, categorías, dividir y volver a una foto', () => {
    const run = cargarMotor();
    const estado = base();
    importarEnMotor(run, estado, REVOLUT[0], 'online');
    const cargar = () => run(`__fin.cargar(${JSON.stringify(JSON.stringify(estado.financePro))}, ${JSON.stringify(JSON.stringify(estado.entries))}, '{}', null)`);
    const accion = (n, d) => { cargar(); const r = JSON.parse(run(`__fin.accion(${JSON.stringify(n)}, ${JSON.stringify(JSON.stringify(d))})`)); if (r.cambios) aplicar(estado, r.cambios); return r; };
    cargar();
    const foto = JSON.parse(run('__fin.foto()'));
    const g = JSON.parse(run('__fin.gestion()'));
    assert.equal(g.cuentas.length, 3);
    const r = accion('ajustarSaldo', { cuenta: 'online', saldo: '1000' });
    assert.match(r.resultado, /Saldo ajustado/);
    cargar();
    assert.equal(Math.round(run(`financeProAccountBalance('online')`) * 100) / 100, 1000);
    accion('regla', { texto: 'Top-up', cuenta: 'bancos' });
    assert.equal(estado.financePro.rules.length, 1);
    accion('categoria', { nombre: 'Bar', tipo: 'expense', color: '#ef4444' });
    assert.ok(estado.financePro.categories.some(c => c.name === 'Bar'));
    accion('volver', { foto });
    assert.equal(estado.financePro.transactions.length, foto.financePro.transactions.length);
    assert.equal(estado.financePro.rules.length, 0);
});

test('un cuadre que no cuadra se arregla fijando el saldo de partida', () => {
    const run = cargarMotor();
    const estado = base();
    estado.financePro.accounts.online.balance0 = aperturaRevolut() + 50;
    const r = importarEnMotor(run, estado, REVOLUT[0], 'online');
    assert.equal(r.cuadre.cuadra, false);
    assert.ok(r.cuadre.detalle);
    run(`__fin.cargar(${JSON.stringify(JSON.stringify(estado.financePro))}, '[]', '{}', null)`);
    const f = JSON.parse(run(`__fin.accion('cuadreFijar', '{}')`));
    aplicar(estado, f.cambios);
    assert.equal(Math.round(estado.financePro.accounts.online.balance0 * 100) / 100, aperturaRevolut());
});

test('presupuestos en el móvil: borrador, cifras y una sola escritura de budgetPlans[mes]', () => {
    const run = cargarMotor();
    const mes = run('financeMonthKey()');
    const pro = { transactions: [{ id: 'a', type: 'expense', amount: 30, account: 'bancos', date: mes + '-02', category: 'cat_comida' }] };
    const perfil = { budgetPlans: { [mes]: { salary: 1500, contributions: 0, allocations: [{ id: 'x1', label: 'súper', amount: 200, categoryId: 'cat_comida', raro: 7 }] } } };
    const ent = [{ id: 's1', type: 'subscription', title: 'Netflix', amount: 12.99, renewalDay: 3, active: true }];
    run(`__fin.cargar(${JSON.stringify(JSON.stringify(pro))}, ${JSON.stringify(JSON.stringify(ent))}, ${JSON.stringify(JSON.stringify(perfil))}, null)`);
    const d = JSON.parse(run(`__fin.presupuestoDatos('')`));
    assert.equal(d.vista.categorias.cat_comida.gastado, 30);
    d.borrador.allocations[0].amount = 250;
    d.borrador.allocations = d.borrador.allocations.filter(a => !a.auto);
    const v = JSON.parse(run(`__fin.presupuestoModelo('${mes}', ${JSON.stringify(JSON.stringify(d.borrador))})`));
    assert.equal(v.sinAsignar, 1250);
    const g = JSON.parse(run(`__fin.guardarPresupuesto('${mes}', ${JSON.stringify(JSON.stringify(d.borrador))})`));
    assert.deepEqual(Object.keys(g.cambios.perfil), ['budgetPlans']);
    const plan = g.cambios.perfil.budgetPlans[mes];
    assert.equal(plan.allocations[0].raro, 7, 'conserva lo que la app no conoce');
    assert.equal(plan.autoQuitadas.subscription, true, 'quitar la automática no la vuelve a poner');
    // La misma cifra que la web con ese plan.
    assert.equal(JSON.parse(run(`__fin.pestana('planificacion')`)).categorias[0].planned, 250);
});

test('gastos del mes por categoría: sin neutros ni traspasos, de más a menos y con el mes anterior', () => {
    const run = cargarMotor();
    const mes = run('financeMonthKey()'), prev = run(`longtermMonthOffset('${mes}', -1)`);
    const tx = (id, type, amount, date, extra = {}) => ({ id, type, amount, account: 'bancos', date, ...extra });
    const pro = { transactions: [
        tx('a', 'expense', 30, mes + '-02', { category: 'cat_comida' }), tx('b', 'expense', 60, mes + '-03', { category: 'cat_ocio' }),
        tx('c', 'expense', 20, mes + '-03', { category: 'cat_comida' }), tx('d', 'expense', 40, prev + '-03', { category: 'cat_comida' }),
        tx('e', 'expense', 500, mes + '-04', { ahorro: true }), tx('f', 'transfer', 300, mes + '-04', { transferTo: 'online' }),
        tx('g', 'expense', 100, mes + '-05', { category: 'cat_inversion_gasto' }), tx('h', 'income', 999, mes + '-05', { category: 'cat_sueldo' }) ] };
    run(`__fin.cargar(${JSON.stringify(JSON.stringify(pro))}, '[]', '{}', null)`);
    const r = JSON.parse(run(`__fin.gastosMes('')`));
    assert.deepEqual(r.categorias.map(c => [c.id, c.total, c.anterior]), [['cat_ocio', 60, 0], ['cat_comida', 50, 40]]);
    assert.equal(r.total, 110);
    assert.equal(r.totalAnterior, 40);
    assert.equal(r.categorias.find(c => c.id === 'cat_comida').icono, 'food');
});

test('objetivo, inversión desde y ficha de inversión en el iPhone', () => {
    const run = cargarMotor();
    const mes = run('financeMonthKey()'), prev = run(`longtermMonthOffset('${mes}', -1)`);
    const perfil = { investmentAccounts: [{ id: 'inv1', name: 'Indexado', contributions: [{ month: prev, amount: 100, value: 1050, guardado: true }] }] };
    run(`__fin.cargar('{}', '[]', ${JSON.stringify(JSON.stringify(perfil))}, null)`);
    const o = JSON.parse(run(`__fin.guardarObjetivo('{"cuentas":"5000","emergencia":3000,"inversion":-4}')`));
    assert.equal(o.cambios.perfil.cashTarget, 5000);
    assert.equal(o.cambios.perfil.investedTarget, 0);
    const desde = JSON.parse(run(`__fin.inversionDesde('2026-03-01')`));
    assert.equal(desde.cambios.perfil.inversionDesde, '2026-03-01');
    const d = JSON.parse(run(`__fin.inversionDatos('inv1', '')`));
    assert.equal(d.mes, mes);
    assert.equal(d.aportacion, 100, 'hereda la aportación del mes anterior');
    assert.equal(d.valorMes, null, 'el valor no se hereda');
    assert.equal(d.proyeccion.length, 5);
    const btc = JSON.parse(run(`(() => { const a = invCuenta('inv1'); a.riesgo = 'alto'; const s = __fin.inversionDatos('inv1', ''); delete a.riesgo; return s; })()`));
    assert.equal(btc.caracter, 'volatil');
    assert.deepEqual(btc.proyeccion, [], 'lo que sube y baja no lleva proyección');
    assert.throws(() => run(`__fin.inversionGuardarMes('inv1', '${mes}', '100', '')`), /valor de la cuenta/);
    const g = JSON.parse(run(`__fin.inversionGuardarMes('inv1', '${mes}', '100', '1180,5')`));
    const acc = g.cambios.perfil.investmentAccounts[0];
    assert.equal(acc.contributions.find(c => c.month === mes).value, 1180.5);
    assert.equal(JSON.parse(run(`__fin.inversionDatos('inv1', '')`)).estado.startsWith('guardado'), true);
});

test('posiciones, horizonte, riesgo y «todo tu dinero» en el iPhone (09-12)', () => {
    const run = cargarMotor();
    const mes = run('financeMonthKey()'), hoy = run('todayISO()');
    const pro = { accounts: { online: { name: 'Revolut', balance0: 1000 } }, transactions: [
        { id: 't1', date: mes + '-05', account: 'online', type: 'expense', amount: 303, note: 'Trade Republic, bitcoin', category: 'cat_inversion_gasto' }] };
    const perfil = { emergency: 300, investmentAccounts: [{ id: 'indie', name: 'Fondo INDIE', contributions: [{ month: mes, amount: 130, value: 1512.48, guardado: true }] }] };
    run(`__fin.cargar(${JSON.stringify(JSON.stringify(pro))}, '[]', ${JSON.stringify(JSON.stringify(perfil))}, null)`);
    const nueva = JSON.parse(run(`__fin.inversionCrear('Trade Republic', '')`));
    const tr = nueva.resultado;
    assert.ok(tr.startsWith('inv_'));
    assert.equal(nueva.cambios.perfil.investmentAccounts.length, 2);
    assert.throws(() => run(`__fin.inversionCrear('  ', '')`), /nombre/);
    assert.equal(JSON.parse(run(`__fin.inversionAjuste('${tr}', 'horizonte', 'largo')`)).cambios.perfil.investmentAccounts[1].horizonte, 'largo');
    run(`__fin.inversionAjuste('${tr}', 'riesgo', 'alto')`);
    const fuera = JSON.parse(run(`__fin.inversionAjuste('${tr}', 'enPatrimonio', 'false')`));
    assert.equal(fuera.cambios.perfil.investmentAccounts[1].enPatrimonio, false);
    assert.throws(() => run(`__fin.inversionOperacion('${tr}', 'null', '{}')`), /activo/);
    const activo = JSON.stringify({ fuente: 'coingecko', id: 'bitcoin', simbolo: 'BTC', nombre: 'Bitcoin', tipo: 'cripto' });
    assert.throws(() => run(`__fin.inversionOperacion('${tr}', ${JSON.stringify(activo)}, '{"tipo":"venta","cantidad":"1","precio":"10","fecha":"${hoy}"}')`), /tanta cantidad/);
    const op = JSON.parse(run(`__fin.inversionOperacion('${tr}', ${JSON.stringify(activo)}, '{"tipo":"compra","cantidad":"0,006827","precio":"43.787,72","comision":"4,06","fecha":"${hoy}"}')`));
    assert.equal(op.resultado, 'Compra apuntada.');
    const pos = JSON.parse(run(`__fin.inversionPosiciones('${tr}')`));
    assert.deepEqual([pos.horizonte, pos.riesgo, pos.enPatrimonio], ['largo', 'alto', false]);
    assert.equal(pos.posiciones.length, 1);
    const p = pos.posiciones[0];
    assert.equal(p.cantidad, 0.006827);
    assert.equal(p.coste, 303);
    assert.equal(p.precio, null, 'sin precio todavía cuenta a coste');
    assert.deepEqual(JSON.parse(run(`__fin.inversionPreciosPedir()`)), { cripto: ['bitcoin'], valores: [] });
    run(`financeProfile.investmentAccounts[1].diario = {}`);
    const precios = JSON.parse(run(`__fin.inversionPrecios('{"cripto":{"bitcoin":{"eur":45508,"cambio24h":3.4,"moneda":"EUR","en":"${hoy}T10:00:00Z"}}}')`));
    assert.ok(precios.cambios, 'la primera foto del día se guarda');
    assert.equal(precios.cambios.perfil.investmentAccounts[1].diario[hoy], 310.68);
    const otra = JSON.parse(run(`__fin.inversionPrecios('{"cripto":{"bitcoin":{"eur":46000,"cambio24h":1,"moneda":"EUR","en":"${hoy}T10:01:00Z"}}}')`));
    assert.equal(otra.cambios, null, 'el resto del día no se guarda en la nube');
    const c = JSON.parse(run(`__fin.pestana('cuentas', '{}')`)).patrimonio;
    assert.equal(c.inversiones.length, 2);
    const trC = c.inversiones.find(x => x.id === tr);
    assert.equal(trC.fuera, true);
    assert.equal(trC.vivo, true);
    assert.equal(trC.valor, 314.04);
    assert.match(trC.etiquetas, /largo plazo, riesgo alto, fuera del patrimonio/);
    assert.equal(c.fuera, 314.04);
    assert.equal(c.apartado, 300);
    assert.ok(c.patrimonio < c.total, 'el patrimonio no cuenta lo de fuera');
    const plan = JSON.parse(run(`__fin.inversionPlan('${tr}', '${p.id}', '{"motivo":"largo plazo","objetivo":"60.000","aportacion":"50","cada":"mes"}')`));
    assert.deepEqual(plan.cambios.perfil.investmentAccounts[1].posiciones[0].plan, { motivo: 'largo plazo', salida: '', objetivo: 60000, aportacion: 50, cada: 'mes' });
    const opId = JSON.parse(run(`__fin.inversionPosiciones('${tr}')`)).posiciones[0].operaciones[0].id;
    run(`__fin.inversionBorrarOperacion('${tr}', '${p.id}', '${opId}')`);
    assert.equal(JSON.parse(run(`__fin.inversionPosiciones('${tr}')`)).posiciones[0].operaciones.length, 0);
    run(`__fin.inversionBorrarPosicion('${tr}', '${p.id}')`);
    assert.equal(JSON.parse(run(`__fin.inversionPosiciones('${tr}')`)).posiciones.length, 0);
});

test('el resumen dice de qué tipo es cada suscripción o gasto fijo (para «al año»)', () => {
    const run = cargarMotor();
    const ent = [{ id: 's1', type: 'subscription', title: 'Netflix', amount: 12.99, renewalDay: 3, active: true }, { id: 'f1', type: 'fixed_expense', title: 'Alquiler', amount: 500, renewalDay: 1, active: true }];
    run(`__fin.cargar('{}', ${JSON.stringify(JSON.stringify(ent))}, '{}', null)`);
    const r = JSON.parse(run(`__fin.pestana('resumen', '{}')`));
    assert.deepEqual(r.suscripciones.map(s => s.tipo).sort(), ['fixed_expense', 'subscription']);
});

test('salud de Finanzas en el iPhone: una lectura y escrituras como cambios', () => {
    const run = cargarMotor();
    const hoy = run('todayISO()'), ayer = run(`financeProSumarDias('${hoy}', -1)`);
    const pro = { transactions: [
        { id: 'c', date: ayer, account: 'online', type: 'expense', amount: 30, note: 'Tienda pedido', category: 'cat_compras' },
        { id: 'r', date: hoy, account: 'online', type: 'income', amount: 30, note: 'Tienda refund' },
        { id: 'b', date: hoy, account: 'online', type: 'income', amount: 12, note: 'Bizum de Ana' }] };
    run(`__fin.cargar(${JSON.stringify(JSON.stringify(pro))}, '[]', '{"emergency":300}', null)`);
    const s = JSON.parse(run(`__fin.salud('{}')`));
    assert.deepEqual(s.propuestas.map(p => [p.propuesta, p.id, p.con.id]), [['reembolso', 'r', 'c']]);
    assert.deepEqual(s.porRevisar.map(p => [p.id, p.bizum]), [['b', true]]);
    assert.equal(s.reparto.pasos.length, 5);
    assert.equal(s.colchones.fondo, 300);
    const r = JSON.parse(run(`__fin.saludAccion('propuestas', '{"tipo":"reembolso"}')`));
    assert.deepEqual(r.cambios.movimientos.cambiar.map(x => [x.id, x.poner.reembolsoDe]), [['r', 'c']]);
    assert.equal(JSON.parse(run(`__fin.salud('{}')`)).propuestas.length, 0, 'el estado se queda ya cambiado');
    assert.throws(() => run(`__fin.saludAccion('resolver', '{"id":"nada","como":"bien"}')`), /ya no está/);
});

test('0.27: «salud.» propone la fecha de la recarga en los traspasos viejos y solo la cambia al aceptar', () => {
    const run = cargarMotor();
    const pro = { transactions: [
        // Emparejado antes de acb8a46: fecha de Ibercaja (3 días después) y la clave de Revolut en claveImport.
        { id: 'v', date: '2026-09-30', account: 'bancos', type: 'transfer', transferTo: 'online', amount: 50, note: 'Revolut**1185*', bankNote: 'Revolut**1185*', claveImport: 'online|2026-09-27|50|Top-up by *1185' },
        // Ya con la fecha buena (claveImport2 ocupada): no se toca.
        { id: 'n', date: '2026-10-02', account: 'bancos', type: 'transfer', transferTo: 'online', amount: 20, note: 'x', claveImport: 'online|2026-10-02|20|Top-up', claveImport2: 'bancos|2026-10-04|20|x' },
        // Demasiado lejos: no es la misma operación.
        { id: 'l', date: '2026-10-20', account: 'bancos', type: 'transfer', transferTo: 'online', amount: 10, note: 'y', claveImport: 'online|2026-10-01|10|Top-up' }] };
    run(`__fin.cargar(${JSON.stringify(JSON.stringify(pro))}, '[]', '{}', null)`);
    const s = JSON.parse(run(`__fin.salud('{}')`));
    assert.deepEqual(s.fechasTraspaso.map(x => x.id), ['v']);
    const r = JSON.parse(run(`__fin.saludAccion('fechaTraspaso', '{"ids":["v"]}')`));
    const c = r.cambios.movimientos.cambiar.find(x => x.id === 'v');
    assert.equal(c.poner.date, '2026-09-27');
    assert.equal(c.poner.claveImport2, 'bancos|2026-09-30|50|Revolut**1185*');
    assert.equal(JSON.parse(run(`__fin.salud('{}')`)).fechasTraspaso.length, 0);
});

test('F-07: en el iPhone, una fila que se unió a un apunte borrado en otro dispositivo entra igual, y un traspaso no se duplica por la otra cuenta', () => {
    const run = cargarMotor();
    const estado = { financePro: { enabled: true, accounts: { efectivo: { name: 'Efectivo', balance0: 0 }, bancos: { name: 'Ibercaja', balance0: 0 }, online: { name: 'Revolut', balance0: 0 } }, categories: [], transactions: [{ id: 'm1', date: '2026-11-10', account: 'bancos', type: 'expense', amount: 5, note: 'parking', manual: true }], categoryBudgets: {}, rules: [], programados: [] }, financeProfile: {}, entries: [] };
    run(`__fin.cargar(${JSON.stringify(JSON.stringify(estado.financePro))}, '[]', '{}', null)`);
    run(`__fin.importarPreparar(${JSON.stringify('Fecha,Concepto,Importe\n10/11/2026,Zaragoza ApParca,-5.00')}, 'bancos')`);
    const r = JSON.parse(run(`__fin.importarEjecutar()`));
    assert.ok(r.cambios.movimientos.cambiar[0].siFalta, 'lo unido viaja entero');
    const nube = { ...estado, financePro: { ...estado.financePro, transactions: [] } };
    aplicar(nube, r.cambios);
    assert.deepEqual(nube.financePro.transactions.map(t => [t.id, t.bankNote]), [['m1', 'Zaragoza ApParca']]);
});
