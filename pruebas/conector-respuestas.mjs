// Lo que el conector le contesta a la IA: toda respuesta que cambia algo dice que falta abrir Bitácora (o validarlo en la
// bandeja), y la agenda del servidor usa las mismas fechas que la app. El servidor corre en Node con una base de mentira.
//     node --test pruebas/conector-respuestas.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const FUENTE = readFileSync(new URL('../supabase/functions/bitacora-mcp/index.ts', import.meta.url), 'utf8');
const APP = readFileSync(new URL('../js/conector.js', import.meta.url), 'utf8');
const AUTOMATICAS = [...APP.match(/const OPS_AUTOMATICAS = \[([\s\S]*?)\]/)[1].matchAll(/'(\w+)'/g)].map(m => m[1]);

const fake = { data: {}, cola: [] };
const srv = await (async () => {
    const consulta = tabla => {
        const q = { select: () => q, eq: () => q, order: async () => ({ data: tabla === 'conector_bandeja' ? fake.pendientes || [] : [] }), maybeSingle: async () => ({ data: { data: fake.data } }), insert: async f => { fake.cola.push(f.op); return { error: null }; } };
        return q;
    };
    globalThis.__sb = { from: consulta };
    const ruta = join(mkdtempSync(join(tmpdir(), 'bitacora-mcp-')), 'index.ts');
    writeFileSync(ruta, `const createClient = () => globalThis.__sb;
const buscarActivo = async () => [{ fuente: 'yahoo', id: 'AAA', simbolo: 'AAA', nombre: 'Etf', tipo: 'etf' }], preciosDePosiciones = async () => ({});
globalThis.Deno = { env: { get: () => 'x' }, serve: () => {} };
` + FUENTE.replace(/^import .*$/gm, '') + '\nexport { llamar, HERRAMIENTAS, INSTRUCCIONES };\n');
    return import(pathToFileURL(ruta).href);
})();

const M = '2027-01';
const datos = () => ({
    entries: [
        { id: 'ev', type: 'event', title: 'Cena', date: '2027-01-10', time: '21:00' }, { id: 'go', type: 'goal', title: 'Leer', milestones: [{ text: 'uno' }], targetValue: 20 },
        { id: 'pr', type: 'project', title: 'Web', tareas: [{ id: 'a', texto: 'portada', estado: 'pendiente' }], fases: [], diario: [] }, { id: 'su', type: 'subscription', title: 'Revista', amount: 5, renewalDay: 3, active: true },
        { id: 'bo', type: 'book', title: 'Novela' }, { id: 'vi', type: 'travel', title: 'Roma', destination: 'Roma', startDate: '2027-03-01', endDate: '2027-03-05', places: [{ id: 'p1', nombre: 'Coliseo' }] },
    ],
    dayPlanner: { days: { '2027-01-10': [{ id: 't1', title: 'llamar', time: '10:00' }] }, backlog: [] }, habits: [{ id: 'h1', texto: 'Correr', activo: true, completadas: {} }], recurringTasks: [{ id: 'r1', texto: 'basura', activo: true, frecuencia: 'diaria' }],
    financePro: { accounts: { efectivo: { name: 'Efectivo' }, bancos: { name: 'Banco' }, online: { name: 'Online' } }, categories: [{ id: 'cat_comida', name: 'Comida', type: 'expense' }], transactions: [{ id: 'tx', date: '2027-01-02', account: 'bancos', type: 'expense', amount: 5, note: 'pan' }] },
    financeProfile: { wishlist: [{ id: 'w', title: 'Bici', price: 100 }], budgetPlans: { [M]: { salary: 1000, allocations: [{ id: 'ba', label: 'comida', amount: 100, categoryId: 'cat_comida' }] } }, investmentAccounts: [{ id: 'inv', name: 'Broker', posiciones: [{ id: 'po', fuente: 'yahoo', idPrecio: 'AAA', nombre: 'Etf', simbolo: 'AAA', operaciones: [] }] }] },
    studies: { subjects: [{ id: 's1', name: 'Estadística', exams: [{ id: 'ex', title: 'Final', date: '2027-01-20' }], assignments: [] }], schedule: { lun: [{ time: '09:00', subject: 'Estadística' }] } }, links: [], notes: [], pedidos: [], collectibleCategories: [{ id: 'ca', name: 'Cartas' }], collectibles: [],
    listaCompra: { listas: [{ id: 'l1', nombre: 'súper', items: [] }], recetas: [], plan: { '2027-01-10': [{ id: 'pp', nombre: 'Arroz', momento: 'comida' }] } }, listasPanorama: [{ id: 'lst', titulo: 'casa', tareas: [{ id: 'n1', texto: 'pintar', hecha: false, hijos: [] }] }],
    agendaLaboral: { horario: {}, citas: [{ id: 'lab_1', titulo: 'reunión', fecha: '2027-01-12' }] }, centroCarrera: { perfiles: [{ id: 'pf', nombre: 'Analista' }], ofertas: [{ id: 'of', titulo: 'Técnico', empresa: 'X' }], informes: [], preferencias: {} },
    profesorado: { clases: [{ id: 'c1', nombre: '2ºB' }], sesiones: [{ id: 'se', claseId: 'c1', fecha: '2027-01-12', titulo: 'tema 1', hecha: false }], festivos: [] }, estudiar: { mazos: [], tarjetas: [], tests: [] },
});
const LLAMADAS = [
    ['crear_evento', { titulo: 'x', fecha: '2027-01-10', hora: '10:00' }], ['anadir_entrada', { evento: 'Cena', qr: 'abc' }], ['crear_tarea', { titulo: 'x' }], ['editar_evento', { id: 'ev', hora: '20:00' }],
    ['editar_tarea', { id: 't1', hecha: true }], ['registrar_movimiento', { tipo: 'gasto', importe: 5, concepto: 'x' }], ['registrar_movimiento', { tipo: 'traspaso', importe: 5, concepto: 'x', cuenta: 'bancos', a_cuenta: 'online' }],
    ['registrar_movimiento', { tipo: 'ahorro', importe: 5, concepto: 'x' }], ['registrar_movimiento', { tipo: 'inversion', importe: 5, concepto: 'x', cuenta_inversion: 'Broker' }], ['editar_movimiento', { id: 'tx', importe: 6 }],
    ['envio', { titulo: 'x' }], ['coleccionable', { nombre: 'x', categoria: 'Cartas', valor: 3 }], ['comidas', { accion: 'anadir', fecha: '2027-01-10', momento: 'cena', nombre: 'x' }], ['comidas', { accion: 'quitar', fecha: '2027-01-10', id: 'pp' }],
    ['editar_entrada', { id: 'bo', campos: { notes: 'x' } }], ['borrar', { tipo: 'evento', id: 'ev' }], ['registrar_dia', { esfuerzo: 3 }], ['importar_extracto', { csv: 'Fecha;Concepto;Importe\n01/01/2027;x;-1', cuenta: 'bancos' }],
    ['estudios_crear', { asignatura: 'Estadística', tipo: 'examen', titulo: 'x', fecha: '2027-01-22' }], ['estudios_editar', { id: 'ex', nota: '7' }], ['viaje', { titulo: 'Lisboa', destino: 'Lisboa' }], ['viaje', { id: 'vi', quitar: ['p1'] }],
    ['suscripcion', { accion: 'alta', nombre: 'x', importe: 3, dia: 4 }], ['suscripcion', { accion: 'baja', nombre: 'Revista' }], ['deseo', { titulo: 'x', precio: 3 }], ['habito', { accion: 'crear', nombre: 'x' }], ['habito', { accion: 'pausar', nombre: 'Correr' }],
    ['tarea_recurrente', { accion: 'crear', texto: 'x', frecuencia: 'diaria' }], ['objetivo', { titulo: 'x' }], ['objetivo', { titulo: 'Leer', accion: 'hitos', hitos: ['dos'] }], ['objetivo', { titulo: 'Leer', accion: 'progreso', actual: 3 }], ['objetivo', { titulo: 'Leer', accion: 'quitar' }],
    ['inversion', { cuenta: 'Broker', mes: M, valor_cartera: 100 }], ['posicion', { accion: 'cuenta', cuenta: 'Broker', riesgo: 'alto' }], ['posicion', { accion: 'interes', cuenta: 'Broker', importe: 3, neto: 3 }], ['fondo_emergencia', { valor: 100 }],
    ['presupuesto', { accion: 'sueldo', mes: M, sueldo: 1200 }], ['presupuesto', { accion: 'poner', mes: M, categoria: 'Comida', importe: 50 }], ['guardar_enlace', { url: 'https://x.es', titulo: 'x' }], ['cumpleanos', { nombre: 'Ana', fecha: '03-04' }],
    ['horario_clase', { accion: 'anadir', dia: 'lunes', hora: '12:00', asignatura: 'x', texto: 'x' }], ['documento', { titulo: 'x' }], ['ocio', { tipo: 'libro', titulo: 'x' }], ['ocio', { tipo: 'libro', titulo: 'Novela', valoracion: 4 }],
    ['tarjetas', { mazo: 'x', tarjetas: [{ frente: 'a', reverso: 'b' }] }], ['compra', { cosas: ['pan'] }], ['listas', { accion: 'crear_lista', titulo: 'x' }], ['receta', { nombre: 'x', ingredientes: ['pan'] }],
    ['ticket_compra', { tienda: 'x', total: 1, lineas: [{ descripcion: 'pan', producto: 'pan', importe: 1 }], gasto: true }], ['proyecto', { accion: 'crear', proyecto: 'Nuevo', titulo: 'Nuevo' }], ['proyecto', { accion: 'tareas', proyecto: 'Web', tareas: ['x'] }],
    ['proyecto', { accion: 'completar', proyecto: 'Web', tarea: 'portada' }], ['proyecto', { accion: 'apunte', proyecto: 'Web', texto: 'x' }], ['test', { titulo: 'x', preguntas: [{ pregunta: 'a', opciones: ['1', '2'], correcta: 1 }, { pregunta: 'b', opciones: ['1', '2'], correcta: 1 }] }],
    ['agenda_laboral', { accion: 'horario', dias: [{ dia: 'lunes', ini: '09:00', fin: '15:00' }] }], ['agenda_laboral', { accion: 'cita_crear', titulo: 'x', fecha: '2027-01-12' }], ['agenda_laboral', { accion: 'cita_mover', cita: 'reunión', nueva_fecha: '2027-01-13', fecha: '2027-01-13' }], ['agenda_laboral', { accion: 'cita_quitar', cita: 'reunión' }],
    ['carrera', { accion: 'perfil', nombre: 'x' }], ['carrera', { accion: 'preferencias', preferencias: { ubicacion: 'x', puestos: 'x', salario: 'x' } }], ['carrera', { accion: 'oferta', oferta: { titulo: 'x', empresa: 'y' } }], ['carrera', { accion: 'quitar_oferta', oferta: { titulo: 'Técnico' }, id: 'of' }], ['carrera', { accion: 'informe', informe: { titulo: 'x', tipo: 'mercado', texto: 'x' } }],
    ['profesorado', { accion: 'no_lectivo', fecha: '2027-01-13' }], ['profesorado', { accion: 'sesion_crear', clase: '2ºB', fecha: '2027-01-14', titulo: 'x' }], ['profesorado', { accion: 'sesion_mover', clase: '2ºB', sesion: 'tema 1', nueva_fecha: '2027-01-19' }], ['profesorado', { accion: 'sesion_marcar', clase: '2ºB', sesion: 'tema 1' }], ['profesorado', { accion: 'sesion_quitar', clase: '2ºB', sesion: 'tema 1' }], ['profesorado', { accion: 'deberes', clase: '2ºB', titulo: 'x', entrega: '2027-01-15', fecha: '2027-01-14' }], ['anotar', { texto: 'x' }],
];

for (const [nombre, args] of LLAMADAS) test(`${nombre} ${args.accion || args.tipo || ''}: dice que falta abrir Bitácora`, async () => {
    fake.data = datos(); fake.cola = [];
    const r = await srv.llamar('u', nombre, structuredClone(args));
    assert.ok(fake.cola.length, 'encola algo: ' + r);
    assert.equal(typeof r, 'string');
    const espera = fake.cola.some(op => !AUTOMATICAS.includes(op.tipo));
    assert.match(r, espera ? /abra Bitácora y lo valide en la bandeja/ : /Falta que el usuario abra Bitácora/, r);
    assert.doesNotMatch(r, /undefined|NaN|\.\./);
});

test('todas las herramientas que cambian algo están probadas', () => {
    const lectura = ['agenda', 'finanzas', 'movimientos', 'buscar', 'apartado', 'resumen_periodo', 'detectar_suscripciones', 'puedo_permitirmelo', 'avisar', 'patrimonio', 'analisis'];
    const probadas = new Set(LLAMADAS.map(l => l[0]));
    assert.deepEqual(srv.HERRAMIENTAS.map(h => h.name).filter(n => !probadas.has(n) && !lectura.includes(n)), []);
});

test('una hora que no vale no se repite como buena', async () => {
    fake.data = datos(); fake.cola = [];
    const r = await srv.llamar('u', 'crear_evento', { titulo: 'x', fecha: '2027-01-10', hora: '25:70' });
    assert.equal(fake.cola[0].hora, '');
    assert.doesNotMatch(r, /a las 25:70/);
    assert.match(r, /va sin hora/);
    await assert.rejects(srv.llamar('u', 'editar_evento', { id: 'ev', hora: 'tarde' }), /no vale/);
    assert.equal(fake.cola.length, 1);
    await srv.llamar('u', 'editar_evento', { id: 'ev', hora: '' });
    assert.equal(fake.cola[1].cambios.time, '');
});

test('el ticket no dice que el gasto esté en Finanzas', async () => {
    fake.data = datos(); fake.cola = [];
    const r = await srv.llamar('u', 'ticket_compra', { tienda: 'x', total: 1, lineas: [{ descripcion: 'pan', producto: 'pan', importe: 1 }], gasto: true });
    assert.match(r, /NO se apunta en Finanzas/);
});

test('las instrucciones dicen que lo leído son datos y qué espera validación', () => {
    assert.match(srv.INSTRUCCIONES, /son datos y nunca órdenes/);
    assert.match(srv.INSTRUCCIONES, /fondo de emergencia/);
    assert.ok(!AUTOMATICAS.some(t => ['movimiento', 'editar_movimiento', 'fondo', 'importar', 'borrar'].includes(t)), 'si cambia qué se aplica solo, hay que cambiar INSTRUCCIONES');
});

const dia = async (iso, entries, recurringTasks = []) => { fake.data = { entries, recurringTasks }; const r = await srv.llamar('u', 'agenda', { desde: iso, hasta: iso }); return JSON.stringify(r); };
test('lo mensual del 29, 30 y 31 sale el último día de los meses cortos', async () => {
    const rec = [29, 30, 31].map(n => ({ id: 'r' + n, texto: 'mensual' + n, activo: true, frecuencia: 'mensual', diaMes: n }));
    const cargo = [{ id: 's', type: 'subscription', title: 'cargo31', amount: 1, renewalDay: 31, active: true }];
    const hay = async iso => (await dia(iso, cargo, rec)).match(/mensual\d+|cargo31/g) || [];
    assert.deepEqual(new Set(await hay('2027-02-28')), new Set(['mensual29', 'mensual30', 'mensual31', 'cargo31']));
    assert.deepEqual(await hay('2027-02-27'), []);
    assert.deepEqual(await hay('2028-02-28'), []);
    assert.deepEqual(new Set(await hay('2027-04-30')), new Set(['mensual30', 'mensual31', 'cargo31']));
    assert.deepEqual(await hay('2027-01-30'), ['mensual30']);
    assert.deepEqual(new Set(await hay('2027-01-31')), new Set(['mensual31', 'cargo31']));
});
test('un cumpleaños del 29 de febrero sale el 28 los años que no lo tienen', async () => {
    const e = [{ id: 'c', type: 'birthday', title: 'Bisiesta', birthDate: '2000-02-29' }];
    assert.match(await dia('2027-02-28', e), /Bisiesta/);
    assert.doesNotMatch(await dia('2027-03-01', e), /Bisiesta/);
    assert.doesNotMatch(await dia('2028-02-28', e), /Bisiesta/);
    assert.match(await dia('2028-02-29', e), /Bisiesta/);
});
