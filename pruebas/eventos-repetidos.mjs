// Eventos que se repiten, con hora de fin y con varios avisos: la app y las funciones del servidor, con datos inventados.
//     node --test pruebas/eventos-repetidos.mjs
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { cargarApp } from './finanzas.mjs';
import * as srv from '../supabase/functions/_shared/repeticion.ts';
import { antelaciones, avisoQueToca, avisosEventos } from '../supabase/functions/avisos-diarios/eventos.ts';
import { calendario } from '../supabase/functions/calendario-feed/ics.ts';

process.env.TZ = 'Europe/Madrid';
const { ctx, run } = cargarApp();
run(`{
    const Real = Date;
    globalThis.__ahora = Real.now();
    Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(__ahora); } static now() { return __ahora; } };
}`);
const reloj = local => { ctx.__ahora = new Date(local).getTime(); };
const poner = lista => { ctx.__lista = JSON.stringify(lista); run('entries = JSON.parse(__lista); filteredEntries = [...entries];'); };
const deApp = c => JSON.parse(run(`JSON.stringify(${c})`) ?? 'null');
const ids = f => deApp(`getDayAllEntries('${f}').map(e => e.id)`);
run(`saveData = async () => {}; showToast = () => {}; render = () => {}; closeModal = () => {}; currentView = 'planner';`);
const ev = (id, date, repite, mas = {}) => ({ id, type: 'event', title: id, date, repite, ...mas });
const dias = (e, desde, hasta) => { ctx.__e = JSON.stringify(e); return deApp(`repiteEntre(JSON.parse(__e), '${desde}', '${hasta}').map(x => x.date)`); };

const SERIES = [
    ev('diaria', '2026-12-30', { cada: 'dia', hasta: '2027-01-02' }),
    ev('lmx', '2026-12-28', { cada: 'semana', dias: [1, 3], salvo: ['2027-01-04'] }),
    ev('sinDias', '2026-12-29', { cada: 'semana' }),
    ev('mes31', '2026-10-31', { cada: 'mes' }),
    ev('mes31corrida', '2027-02-28', { cada: 'mes', ancla: '2027-01-31' }),
    ev('mes30', '2026-11-30', { cada: 'mes', hasta: '2027-04-30' }),
    ev('bisiesto', '2024-02-29', { cada: 'anio' }),
    ev('anual', '2026-03-15', { cada: 'anio', salvo: ['2028-03-15'] }),
    ev('rara', '2026-03-15', { cada: 'quincena' }),
];

test('cada tipo de repetición cae en sus días', () => {
    const [diaria, lmx, sinDias, mes31, corrida, , bisiesto] = SERIES;
    assert.deepEqual(dias(diaria, '2026-12-01', '2027-12-31'), ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
    assert.deepEqual(dias(lmx, '2026-12-28', '2027-01-13'), ['2026-12-28', '2026-12-30', '2027-01-06', '2027-01-11', '2027-01-13']);
    assert.deepEqual(dias(sinDias, '2027-01-01', '2027-01-15'), ['2027-01-05', '2027-01-12']);
    assert.deepEqual(dias(mes31, '2027-01-01', '2027-05-31'), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31']);
    assert.deepEqual(dias(corrida, '2027-02-01', '2027-04-30'), ['2027-02-28', '2027-03-31', '2027-04-30']);
    assert.deepEqual(dias(bisiesto, '2027-01-01', '2028-12-31'), ['2027-02-28', '2028-02-29']);
});

test('el servidor y la app calculan los mismos días', () => {
    ctx.__s = JSON.stringify(SERIES);
    for (let f = '2023-12-28'; f < '2029-01-05'; f = srv.sumarDiasIso(f, 1)) {
        assert.deepEqual(SERIES.map(e => srv.repiteToca(e, f)), deApp(`JSON.parse(__s).map(e => repiteToca(e, '${f}'))`), f);
    }
});

test('se guarda un solo evento y sale en sus días, con y sin índice', () => {
    reloj('2026-12-28T10:00:00');
    poner(SERIES);
    assert.deepEqual(ids('2026-12-30'), ['diaria', 'lmx@2026-12-30', 'mes30@2026-12-30']);
    assert.deepEqual(ids('2027-01-04'), []);
    assert.deepEqual(deApp(`(() => { const ix = indiceEntradas(), mal = []; for (let i = 0; i < 500; i++) { const f = servMasDias('2026-10-01', i); if (JSON.stringify(getDayAllEntries(f, ix)) !== JSON.stringify(getDayAllEntries(f))) mal.push(f); } return mal; })()`), []);
    assert.equal(deApp('entries.length'), SERIES.length);
    assert.equal(deApp(`entradaPorId('lmx@2026-12-30').date`), '2026-12-30');
    assert.equal(deApp(`entradaPorId('lmx@2027-01-04') || null`), null);
    assert.equal(deApp(`entradaPorId('lmx').id`), 'lmx');
});

test('borrar solo un día lo quita de la serie; el primero la hace empezar en el siguiente', async () => {
    reloj('2026-12-28T10:00:00');
    poner(SERIES);
    await run(`borrarDeSerie('lmx@2026-12-30', 'dia')`);
    assert.deepEqual(ids('2026-12-30'), ['diaria', 'mes30@2026-12-30']);
    await run(`borrarDeSerie('lmx', 'dia')`);
    assert.equal(deApp(`entries.find(e => e.id === 'lmx').date`), '2027-01-06');
    await run(`borrarDeSerie('mes31', 'dia')`);
    await run(`borrarDeSerie('mes31', 'dia')`);
    assert.deepEqual(deApp(`(({ date, repite }) => ({ date, repite }))(entries.find(e => e.id === 'mes31'))`), { date: '2026-12-31', repite: { cada: 'mes', ancla: '2026-10-31' } });
    await run(`borrarDeSerie('bisiesto', 'dia')`);
    assert.equal(deApp(`entries.find(e => e.id === 'bisiesto').date`), '2025-02-28');
    assert.equal(deApp(`repiteToca(entries.find(e => e.id === 'bisiesto'), '2028-02-29')`), true);
});

test('quitar el último día que queda se lleva la serie, y borrar la serie se lleva también sus días sueltos', async () => {
    reloj('2026-12-28T10:00:00');
    poner([ev('a', '2027-01-01', { cada: 'dia', hasta: '2027-01-02' }), ev('b', '2027-01-01', { cada: 'dia' }), ev('b2', '2027-01-03', undefined, { serieId: 'b' })]);
    await run(`borrarDeSerie('a@2027-01-02', 'dia')`);
    await run(`borrarDeSerie('a', 'dia')`);
    assert.equal(deApp(`entries.some(e => e.id === 'a')`), false);
    await run(`borrarDeSerie('b@2027-01-05', 'serie')`);
    assert.equal(deApp('entries.length'), 0);
});

test('avisa si se pisa con otro, sin contar el mismo evento ni lo que solo se toca', () => {
    reloj('2026-12-28T10:00:00');
    poner([ev('reunion', '2026-12-29', undefined, { time: '10:00', endTime: '11:00' }), ev('sinfin', '2026-12-29', undefined, { time: '18:00' }), ev('noche', '2026-12-29', undefined, { time: '23:00', endTime: '01:00' }),
        { id: 'cumple', type: 'birthday', title: 'Ana', birthDate: '1990-12-29', date: '1990-12-29' }]);
    const choca = (time, endTime, mas = {}) => { ctx.__e = JSON.stringify({ id: 'nuevo', type: 'event', date: '2026-12-29', time, endTime, ...mas }); return deApp('eventoQueSePisa(JSON.parse(__e))?.otro.id || null'); };
    assert.equal(choca('10:30'), 'reunion');
    assert.equal(choca('09:00', '10:01'), 'reunion');
    assert.equal(choca('09:00', '10:00'), null);
    assert.equal(choca('11:00', '12:00'), null);
    assert.equal(choca('18:00'), 'sinfin');
    assert.equal(choca('17:00', '19:00'), 'sinfin');
    assert.equal(choca('23:30'), 'noche');
    assert.equal(choca(''), null);
    assert.equal(choca('10:30', '', { id: 'reunion' }), null);
    assert.equal(choca('10:30', '', { date: '2026-12-22' }), null);
    assert.equal(choca('10:30', '', { date: '2026-12-22', repite: { cada: 'semana' } }), 'reunion');
    ctx.__e = JSON.stringify({ id: 'nuevo', type: 'event', date: '2026-12-22', time: '10:30', repite: { cada: 'semana' } });
    assert.equal(run('avisoSePisa(JSON.parse(__e))'), 'Guardado. Se pisa con «reunion», de 10:00 a 11:00, el 29 de diciembre');
});

test('los avisos: el de siempre si no se elige nada, y el servidor los lee igual que la app', () => {
    for (const [e, l] of [[{}, [60]], [{ sinAviso: true }, []], [{ sinAviso: true, avisos: [10] }, []], [{ avisos: [1440, 0, 10, 10] }, [0, 10, 1440]], [{ avisos: [] }, [60]], [{ avisos: 'x' }, [60]], [{ avisos: [-5, 99999, '10'] }, [60]]]) {
        ctx.__e = JSON.stringify(e);
        assert.deepEqual(deApp('avisosDeEvento(JSON.parse(__e))'), l);
        assert.deepEqual(antelaciones(e), l);
    }
});

test('con una pasada cada cinco minutos, cada aviso sale una sola vez y a su hora', () => {
    const data = { entries: [ev('r', '2027-01-04', { cada: 'semana', dias: [1] }, { time: '09:30', avisos: [0, 10, 60, 1440] })] };
    const vistos = new Map();
    for (let t = new Date('2027-01-09T00:02:00Z').getTime(); t < new Date('2027-01-12T00:00:00Z').getTime(); t += 5 * 60e3)
        for (const a of avisosEventos(data, String, new Date(t))) if (!vistos.has(a.clave)) vistos.set(a.clave, [new Date(t).toISOString().slice(5, 16), a.texto]);
    assert.deepEqual([...vistos], [
        ['evento:r:2027-01-11T09:30:1440', ['01-10T08:32', 'Mañana, a las 09:30.']],
        ['evento:r:2027-01-11T09:30', ['01-11T07:32', 'Empieza en una hora, a las 09:30.']],
        ['evento:r:2027-01-11T09:30:10', ['01-11T08:22', 'Empieza en 8 minutos, a las 09:30.']],
        ['evento:r:2027-01-11T09:30:0', ['01-11T08:32', 'Empieza ahora, a las 09:30.']],
    ]);
});

test('un evento de los de antes avisa como antes, y uno apuntado tarde no dice «mañana»', () => {
    assert.deepEqual([61, 60, 30, 1, 0].map(m => avisoQueToca({}, m)), [null, 60, 60, 60, null]);
    assert.deepEqual([1440, 1412, 1400, 600].map(m => avisoQueToca({ avisos: [1440] }, m)), [1440, 1440, null, null]);
});

test('el .ics lleva la regla de la serie, y no pierde las que empezaron hace tiempo', () => {
    const vevent = e => calendario({ entries: [e] }, '2026-12-28').replace(/\r\n /g, '').split('\r\n').filter(l => /^(RRULE|EXDATE|DTEND)/.test(l));
    assert.deepEqual(vevent({ ...SERIES[1], time: '09:00', endTime: '10:00' }), ['DTEND;TZID=Europe/Madrid:20261228T100000', 'RRULE:FREQ=WEEKLY;BYDAY=MO,WE', 'EXDATE;TZID=Europe/Madrid:20270104T090000']);
    assert.ok(vevent(SERIES[3]).includes('RRULE:FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1'));
    assert.ok(vevent(SERIES[6]).includes('RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=28,29;BYSETPOS=-1'));
    assert.ok(vevent(SERIES[0]).includes('RRULE:FREQ=DAILY;UNTIL=20270102'));
    assert.ok(vevent({ ...SERIES[0], time: '09:00' }).includes('RRULE:FREQ=DAILY;UNTIL=20270102T225959Z'));
    assert.equal(vevent({ ...SERIES[0], date: '2020-01-01', repite: { cada: 'dia', hasta: '2020-02-01' } }).length, 0);
    assert.ok(vevent({ id: 'n', type: 'event', date: '2026-12-31', time: '22:00', endTime: '01:30' }).includes('DTEND;TZID=Europe/Madrid:20270101T013000'));
    // Lo que se importa de un .ics propio vuelve a dar los mismos días.
    ctx.__ics = calendario({ entries: [SERIES[1]] }, '2026-12-28');
    assert.ok(deApp('icsAEventos(__ics).length') > 0);
});
