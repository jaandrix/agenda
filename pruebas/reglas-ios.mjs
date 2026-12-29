// Las reglas de la web que la app nativa calcula también en Swift: los eventos que se repiten y sus avisos, los cobros, la semana de mínimos, las cartas y deshacer lo del conector. Los casos salen
// de js/ y ReglasWebTests.swift comprueba que Swift da lo mismo con ios/BitacoraApp/BitacoraNativeTests/CasosReglas.json.
// Datos inventados.
//     node --test pruebas/reglas-ios.mjs            comprueba que el archivo está al día
//     node pruebas/reglas-ios.mjs --escribir        lo vuelve a sacar si cambia una regla en la web
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { readFileSync, writeFileSync } from 'node:fs';
import { cargarApp } from './finanzas.mjs';

process.env.TZ = 'Europe/Madrid';
const HOY = '2026-12-28';
const { ctx, run } = cargarApp();
ctx.__ahora = new Date(`${HOY}T12:00:00`).getTime();
run(`{
    const Real = Date;
    Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(__ahora); } static now() { return __ahora; } };
}`);
const deApp = (codigo, dato) => { ctx.__d = JSON.stringify(dato ?? null); return JSON.parse(run(`(() => { const d = JSON.parse(__d); return JSON.stringify(${codigo}) ?? 'null'; })()`)); };

const ev = (id, date, repite, mas = {}) => ({ id, type: 'event', title: id, date, repite, ...mas });
const SERIES = [
    ev('diaria', '2026-12-30', { cada: 'dia', hasta: '2027-01-02' }),
    ev('lmx', '2026-12-28', { cada: 'semana', dias: [1, 3], salvo: ['2027-01-04'] }),
    ev('sinDias', '2026-12-29', { cada: 'semana' }),
    ev('finde', '2026-12-27', { cada: 'semana', dias: [0, 6] }),
    ev('todos', '2026-12-27', { cada: 'semana', dias: [0, 1, 2, 3, 4, 5, 6] }),
    ev('mes31', '2026-10-31', { cada: 'mes' }),
    ev('mes31corrida', '2027-02-28', { cada: 'mes', ancla: '2027-01-31' }),
    ev('mes30', '2026-11-30', { cada: 'mes', hasta: '2027-04-30' }),
    ev('bisiesto', '2024-02-29', { cada: 'anio' }),
    ev('anual', '2026-03-15', { cada: 'anio', salvo: ['2027-03-15'] }),
    ev('acabada', '2026-11-02', { cada: 'semana', hasta: '2026-11-30' }),
    ev('ultimoDia', '2027-01-02', { cada: 'dia', hasta: '2027-01-02' }),
    ev('cambioDeHora', '2027-03-27', { cada: 'dia', hasta: '2027-03-29' }),
    ev('rara', '2026-03-15', { cada: 'quincena' }),
];
const AVISOS = [{}, { sinAviso: true }, { avisos: [] }, { avisos: [1440, 0, 60, 60] }, { avisos: [10080, 10] }, { avisos: [-5, 20000] }, { avisos: ['30'] }, { avisos: [15], sinAviso: true }];

const cobro = (id, c, mas = {}) => ({ id, type: 'subscription', title: id, amount: 0, renewalDay: 0, cobro: c, ...mas });
const COBROS = [
    { id: 'mensual', type: 'subscription', title: 'mensual', amount: 9.99, renewalDay: 31 },
    { id: 'texto', type: 'fixed_expense', title: 'texto', amount: '29.90', renewalDay: '15' },
    cobro('anual', { cada: 12, importe: 120, dia: 31, mes: '2026-02' }),
    cobro('trimestre', { cada: 3, importe: 45.6, dia: 30, mes: '2026-11' }, { type: 'fixed_expense' }),
    cobro('bimestral', { cada: '2', importe: '-10', dia: 0, mes: '2027-01', vigilar: true }),
    cobro('bienal', { cada: 24, importe: 30, dia: 5, mes: '2027-06' }),
    cobro('cinco', { cada: 5, importe: 7, dia: 28, mes: '2026-12' }),
    cobro('deBaja', { cada: 12, importe: 50, dia: 5, mes: '2027-03' }, { active: false, bajas: [{ desde: '2026-12-01' }] }),
    cobro('deAlta', { cada: 6, importe: 50, dia: 5, mes: '2027-01' }, { altaDesde: '2027-02-01' }),
    cobro('editadaEnUnaAppAntigua', { cada: 12, importe: 80, dia: 10, mes: '2027-05' }, { amount: 3, renewalDay: 4 }),
    cobro('mesRoto', { cada: 12, importe: 120, dia: 5, mes: '2027-13' }),
    cobro('demasiado', { cada: 121, importe: 120, dia: 5, mes: '2027-01' }),
];

// La semana de mínimos: días hechos desde un mes atrás, con una pausa que acaba ayer, que sigue hoy o que empieza mañana.
const hechas = (...dias) => Object.fromEntries(dias.map(d => [`2026-12-${String(d).padStart(2, '0')}`, true]));
const pausa = (desde, hasta) => [{ id: 'p', desde: `2026-12-${desde}`, hasta: `2026-12-${hasta}` }];
const rutina = (id, completadas, pausas, frecuencia = { tipo: 'diaria' }) => ({ id, texto: id, activo: true, completadas, frecuencia, ...(pausas ? { pausas } : {}) });
const RUTINAS = [
    rutina('sinPausa', hechas(19, 20, 26, 27)),
    rutina('acabaAyer', hechas(19, 20, 21), pausa('22', '27')),
    rutina('conHueco', hechas(19, 21), pausa('22', '27')),
    rutina('hoyParada', hechas(26, 27), pausa('28', '30')),
    rutina('desdeManana', hechas(26, 27, 28), pausa('29', '31')),
    rutina('hechaEnPausa', hechas(20, 21, 23, 24), pausa('22', '27')),
    rutina('algunosDias', hechas(18, 21), pausa('24', '26'), { tipo: 'dias', dias: [1, 5] }),
    rutina('porSemana', hechas(7, 9, 14, 16), pausa('22', '24'), { tipo: 'semana', veces: 2 }),
    rutina('porSemanaSinPausa', hechas(7, 9, 14, 16), null, { tipo: 'semana', veces: 2 }),
];
const recurrente = (id, mas) => ({ id, texto: id, activo: true, frecuencia: 'diaria', completadas: {}, ...mas });
const RECURRENTES = [
    recurrente('normal', {}), recurrente('parada', { pausas: pausa('28', '28') }), recurrente('paradaHecha', { pausas: pausa('20', '31'), completadas: hechas(28) }),
    recurrente('yaPaso', { pausas: pausa('20', '27') }), recurrente('atrasada', { frecuencia: 'semanal', diasSemana: [0], sinAmontonar: true, pausas: pausa('27', '28') }),
];
const tarea = (id, mas = {}) => ({ id, title: id, time: '', notes: '', done: false, ...mas });
const ap = (desde, hasta) => ({ apartada: { desde: `2026-12-${desde}`, hasta: `2026-12-${hasta}` } });
const PLAN = {
    days: {
        '2026-12-26': [tarea('atrasada'), tarea('volvioHoy', ap('24', '27')), tarea('sigueApartada', ap('24', '30')), tarea('yaVeniaDeAntes', { ...ap('26', '27'), arrastrado: true }), tarea('empezoDespues', ap('27', '27'))],
        '2026-12-28': [tarea('deHoy'), tarea('apartadaHoy', ap('28', '28')), tarea('hechaApartada', { ...ap('28', '30'), done: true }), tarea('desdeManana', ap('29', '30'))],
        '2026-12-29': [tarea('deManana'), tarea('mananaApartada', ap('28', '29')), tarea('mananaLibre', ap('27', '28'))],
    },
    backlog: [tarea('sinDia'), tarea('sinDiaApartada', ap('28', '31')), tarea('sinDiaVuelve', ap('20', '27'))],
};
const CARTAS = {
    entries: [{ id: 'v1', type: 'travel', title: 'costa', startDate: '2026-12-20', endDate: '2026-12-28' }, { id: 'v2', type: 'travel', title: 'sierra', startDate: '2026-12-27' },
        { id: 'g1', type: 'goal', title: 'leer', status: 'Completado' }, { id: 'g2', type: 'goal', title: 'correr', status: 'En progreso' }],
    studies: { subjects: [{ id: 's', name: 'Historia', exams: [{ id: 'x1', grade: '4,9' }, { id: 'x2', grade: '5,0' }, { id: 'x3', grade: 7 }, { id: 'x4' }] }] },
    notes: [
        ...['2027-02-28', '2026-12-29', '2026-12-28', '2026-12-01'].map(hasta => ({ hasta })),
        ...[['viaje', 'v1'], ['viaje', 'v2'], ['viaje', 'borrado'], ['objetivo', 'g1'], ['objetivo', 'g2'], ['examen', 'x1'], ['examen', 'x2'], ['examen', 'x3'], ['examen', 'x4']]
            .map(([tipo, id]) => ({ cuando: { tipo, id, nombre: id } })),
    ].map((c, i) => ({ id: 'n' + i, suelta: true, date: '', content: '', createdAt: '2026-12-01T10:00:00.000Z', carta: { texto: 'secreto', cerrada: '2026-12-01T10:00:00.000Z', ...c } })),
};

// Deshacer con `parche` (js/conector.js): cómo estaba, cómo lo dejó la operación y cómo está ahora.
const ficha = (mas = {}) => ({ id: 'a', title: 'cena', date: '2026-12-28', time: '21:00', ...mas });
const PARCHES = [
    ['campo', ficha(), ficha({ title: 'ia' }), ficha({ title: 'ia', notes: 'mía' })],
    ['campoCambiado', ficha(), ficha({ title: 'ia', place: 'casa' }), ficha({ title: 'mía', place: 'casa' })],
    ['fechaYHoraJuntas', ficha(), ficha({ date: '2027-01-02', time: '20:00', title: 'ia' }), ficha({ date: '2027-01-02', time: '19:00', title: 'ia' })],
    ['campoQuitado', ficha({ place: 'casa' }), ficha(), ficha({ notes: 'mía' })],
    ['campoNuevo', ficha(), ficha({ endTime: '23:00' }), ficha({ endTime: '23:00' })],
    ['nulos', ficha({ nota: null }), ficha({ nota: 8 }), ficha({ nota: 8 })],
    ['numeros', { n: 5 }, { n: 7.5 }, { n: 7.5, otro: 1 }],
    ['objetoNuevo', { id: 'h', completadas: {} }, { id: 'h', completadas: { '2026-12-28': true }, cuentas: { '2026-12-28': 3 } }, { id: 'h', completadas: { '2026-12-28': true, '2026-12-27': true }, cuentas: { '2026-12-28': 3 } }],
    ['nuevoEnLista', [ficha()], [ficha(), { id: 'n', title: 'ia' }], [{ id: 'n', title: 'ia' }, ficha({ title: 'mía' }), { id: 'm' }]],
    ['nuevoConCosasMias', [], [{ id: 'l', titulo: 'ia', tareas: [{ id: 't', texto: 'x' }] }], [{ id: 'l', titulo: 'ia', tareas: [{ id: 't', texto: 'x' }, { id: 'mia', texto: 'mía' }] }]],
    ['quitadoDeLista', [{ id: 'x' }, ficha(), { id: 'z' }], [{ id: 'x' }, { id: 'z' }], [{ id: 'nueva' }, { id: 'x' }, { id: 'z' }]],
    ['cambiadoYBorrado', [ficha(), { id: 'z' }], [ficha({ title: 'ia' }), { id: 'z' }], [{ id: 'z' }]],
    ['orden', [{ id: '1' }, { id: '2' }, { id: '3' }], [{ id: '3' }, { id: '1' }, { id: '2' }], [{ id: '3' }, { id: 'mia' }, { id: '1' }, { id: '2' }]],
    ['sinId', [{ time: '09:00', subject: 'á "b"/c', 2: 1, 10: 2 }, 'suelto'], [{ time: '09:00', subject: 'á "b"/c', 2: 1, 10: 2 }, { time: '12:00', subject: 'ia' }, 'suelto', 'suelto', 4], [{ subject: 'á "b"/c', 10: 2, 2: 1, time: '09:00' }, { subject: 'ia', time: '12:00' }, 'suelto', 'suelto', 4, { time: '13:00' }]],
    ['porTexto', [{ text: 'uno', done: false }], [{ text: 'uno', done: true }, { text: 'uno', done: false }], [{ text: 'uno', done: true }, { text: 'uno', done: false }, { text: 'mío' }]],
    ['yaNoEsta', { a: [1], b: { c: 1 } }, { a: [1, 2], b: { c: 2 } }, {}],
];
const PLANES = [
    ['moverla', { days: { '2026-12-28': [tarea('a'), tarea('b')], '2026-12-29': [tarea('c')] }, backlog: [] }, { days: { '2026-12-28': [tarea('a')], '2026-12-29': [tarea('c'), tarea('b', { time: '12:00' })] }, backlog: [] },
        { days: { '2026-12-28': [tarea('a', { title: 'mía' })], '2026-12-29': [tarea('b', { time: '12:00', notes: 'mía' }), tarea('c')] }, backlog: [], minimos: { hasta: '2027-01-01' } }],
    ['arrastrada', { days: { '2026-12-28': [tarea('a')] }, backlog: [] }, { days: { '2026-12-28': [tarea('a', { title: 'ia' })] }, backlog: [] },
        { days: { '2026-12-28': [], '2026-12-29': [tarea('a', { title: 'ia', arrastrado: true, fechaPrevista: '2026-12-28' })] }, backlog: [tarea('m')] }],
    ['aPendientes', { days: { '2026-12-28': [tarea('a')] }, backlog: [tarea('m')] }, { days: { '2026-12-28': [] }, backlog: [tarea('a'), tarea('m')] }, { days: { '2026-12-28': [tarea('n')] }, backlog: [tarea('a'), tarea('m')] }],
];

export function casos() {
    const c = { hoy: HOY };
    c.series = SERIES.map(e => ({
        e, texto: e.repite.cada === 'quincena' ? '' : deApp('repiteTexto(d)', e),
        dias: deApp(`repiteEntre(d, '2026-12-01', '2028-03-01', 900).map(x => ({ id: x.id, date: x.date }))`, e),
        enLista: deApp('eventoEnLista(d).date', e),
        // Soltar su primer día y el siguiente, que son los dos caminos de serieSoltarDia.
        soltar: [e.date, deApp(`repiteEntre(d, servMasDias(d.date, 1), '', 1)[0]?.date || null`, e)].filter(Boolean).map(fecha => ({
            fecha, queda: deApp(`(() => { entries = [d.e]; serieSoltarDia(d.e.id, d.fecha); return entries; })()`, { e, fecha }),
        })),
    }));
    c.avisos = AVISOS.map(e => ({ e, minutos: deApp('avisosDeEvento(d)', e) }));
    c.cobros = COBROS.map(e => ({
        e, ...deApp('(({ cada, importe, dia }) => ({ cada, importe, dia }))(cobroDe(d))', e),
        proximo: deApp('cobroProximo(d, todayISO())', e),
        // Los días en que sale en el calendario en dos años y medio.
        calendario: deApp(`(() => { const r = []; for (let f = '2026-12-01'; f < '2029-06-01'; f = servMasDias(f, 1)) getRecurringCalendarEntries(f, [d], []).filter(x => x._recurringPayment).forEach(x => r.push([f, x.amount])); return r; })()`, e),
    }));
    c.rutinas = RUTINAS.map(h => ({ h, toca: deApp('rutinaToca(d, rutinaHoy())', h), racha: deApp('habitStreak(d)', h) }));
    c.recurrentes = RECURRENTES.map(t => ({ t, toca: deApp('isRecurringTaskDueToday(d)', t) }));
    const ve = n => deApp(`(() => { dayPlanner = d; const l = plannerVisibles(${n}); return l.map(t => ({ id: t.id, atrasada: !!t.arrastrado })).sort((a, b) => a.id < b.id ? -1 : 1); })()`, PLAN);
    c.plan = { dayPlanner: PLAN, hoy: ve(0), manana: ve(1), sinDia: deApp('(() => { dayPlanner = d; resetDayPlannerIfNeeded(); return backlogVisibles(); })()', PLAN) };
    c.cartas = { ...CARTAS, textos: deApp('(() => { entries = d.entries; studies = d.studies; return d.notes.map(cartaTexto); })()', CARTAS) };
    c.parches = PARCHES.map(([id, antes, despues, ahora]) => ({ id, ahora,
        ...deApp('(() => { const parche = parcheConector(d.antes, d.despues), ctx = { saltado: false }, queda = revertirParche(clonarDatos(parche), d.ahora, ctx); return { parche, queda, saltado: ctx.saltado }; })()', { antes, despues, ahora }) }));
    c.planes = PLANES.map(([id, antes, despues, ahora]) => ({ id, ahora,
        ...deApp('(() => { const parche = parcheConector(plannerEnLista(d.antes), plannerEnLista(d.despues)), ctx = { saltado: false }; dayPlanner = d.ahora; const queda = plannerDesdeLista(revertirParche(clonarDatos(parche), plannerEnLista(dayPlanner), ctx)); return { parche, queda, saltado: ctx.saltado }; })()', { antes, despues, ahora }) }));
    return c;
}

const ARCHIVO = new URL('../ios/BitacoraApp/BitacoraNativeTests/CasosReglas.json', import.meta.url);
const texto = () => JSON.stringify(casos(), null, 1) + '\n';
if (process.argv.includes('--escribir')) writeFileSync(ARCHIVO, texto());
else test('CasosReglas.json es lo que calcula la web (si no: node pruebas/reglas-ios.mjs --escribir)', () => {
    assert.deepEqual(JSON.parse(readFileSync(ARCHIVO, 'utf8')), JSON.parse(texto()));
});
