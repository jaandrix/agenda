// Calendario, planificador y fechas: el código real de la app en Node, con el reloj puesto a mano y datos inventados.
//     node --test pruebas/calendario.mjs
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { cargarApp } from './finanzas.mjs';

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
run(`saveData = async () => {}; showToast = () => {}; render = () => {}; currentView = 'planner';`);

const VIAJE = { id: 'v', type: 'travel', title: 'Escapada', startDate: '2026-12-29', endDate: '2027-01-02' };

test('un viaje sale todos sus días, también al cambiar de año', () => {
    reloj('2026-12-26T10:00:00');
    poner([VIAJE, { id: 'v1', type: 'travel', title: 'Sin vuelta', startDate: '2026-12-30' }]);
    const dias = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'];
    assert.deepEqual(dias.map(ids), [[], ['v'], ['v', 'v1'], ['v'], ['v'], ['v'], []]);
    const porDia = (a, b) => deApp(`Object.fromEntries(Object.entries(buildEntriesByDate(${a}${b ? ', ' + b : ''})).map(([f, l]) => [f, l.map(e => e.id)]))`);
    const conViaje = o => Object.keys(o).filter(f => o[f].includes('v')).sort();
    assert.deepEqual(conViaje(porDia(2026)), dias.slice(1, 4));
    assert.deepEqual(conViaje(porDia(2027)), dias.slice(4, 6));
    assert.deepEqual(conViaje(porDia(2026, 2027)), dias.slice(1, 6));
});

test('el índice por día da lo mismo que preguntar día a día, y que mirar las entradas una a una', () => {
    reloj('2026-12-26T10:00:00');
    let s = 7;
    const azar = n => (s = (s * 1103515245 + 12345) % 2147483648) % n;
    const fecha = () => `${2026 + azar(2)}-${String(1 + azar(12)).padStart(2, '0')}-${String(1 + azar(28)).padStart(2, '0')}`;
    const tipos = ['event', 'event', 'birthday', 'travel', 'work', 'subscription', 'fixed_expense', 'project', 'book', 'goal', 'document'];
    poner(Array.from({ length: 600 }, (_, i) => {
        const type = tipos[azar(tipos.length)], a = fecha(), b = fecha();
        const e = { id: 'e' + i, type, title: 'cosa ' + i };
        if (type === 'birthday') return { ...e, date: '1990' + a.slice(4), birthDate: '1990' + a.slice(4) };
        if (type === 'travel' || type === 'work') return { ...e, startDate: a < b ? a : b, endDate: azar(4) ? (a < b ? b : a) : '' };
        if (type === 'subscription' || type === 'fixed_expense') return { ...e, date: a, amount: 5, renewalDay: 1 + azar(31), active: azar(5) > 0 };
        return { ...e, date: azar(9) ? a : '', startDate: azar(9) ? undefined : b };
    }));
    const mal = deApp(`(() => {
        const ix = indiceEntradas(), mal = [];
        for (const d = new Date(2026, 0, 1, 12); d.getFullYear() < 2028; d.setDate(d.getDate() + 1)) {
            const f = isoLocal(d), con = getDayAllEntries(f, ix).map(e => e.id), sin = getDayAllEntries(f).map(e => e.id);
            const aMano = entries.filter(e => !NON_CALENDAR_TYPES.includes(e.type) && !isCalendarLogEntry(e) && (
                e.type === 'birthday' ? e.birthDate.slice(5) === f.slice(5) || e.date === f
                : e.type === 'travel' && e.endDate > e.startDate ? e.startDate <= f && f <= e.endDate
                : e.date === f || e.startDate === f)).map(e => e.id);
            if (JSON.stringify(con) !== JSON.stringify(sin) || JSON.stringify(con.slice(0, aMano.length)) !== JSON.stringify(aMano)) mal.push(f);
        }
        return mal;
    })()`);
    assert.deepEqual(mal, []);
});

test('Panorama: un viaje de varios días cuenta una vez, y en curso no se anuncia como próximo', () => {
    reloj('2026-12-30T10:00:00');
    poner([VIAJE]);
    const html = run('renderPanoramaTarjetas()');
    assert.ok(!/undefined|NaN/.test(html));
    const semana = html.slice(html.indexOf('pano-semana'));
    assert.match(semana.slice(semana.indexOf('pano-cifras')), /^pano-cifras"><span class="pano-cifra "><b>1<\/b><small>evento</);
    assert.ok(html.includes('Nada en los próximos 30 días.'));
});

test('la hora propuesta para una tarea pasa a la hora siguiente y no salta de día', () => {
    const hora = t => run(`plannerHoraRedonda(new Date('2026-12-26T${t}:00'))`);
    assert.deepEqual(['10:55', '10:56', '10:59', '09:00', '23:54', '23:58', '00:01'].map(hora), ['10:55', '11:00', '11:00', '09:00', '23:55', '23:55', '00:05']);
});

test('de madrugada, las recurrentes son las del día del planificador', async () => {
    run(`recurringTasks = [
        { id: 'sab', title: 'Regar', frecuencia: 'semanal', diasSemana: [6], activo: true, completadas: {}, creada: '2026-12-01' },
        { id: 'dom', title: 'Lavar', frecuencia: 'semanal', diasSemana: [0], activo: true, completadas: {}, creada: '2026-12-01' }]`);
    reloj('2026-12-27T01:10:00');
    assert.equal(run('currentPlannerDayKey()'), '2026-12-26');
    const queToca = deApp('recurringTasksDueToday().map(t => t.id)');
    assert.ok(queToca.includes('sab'));
    assert.ok(!deApp(`isRecurringTaskDueToday(recurringTasks[1])`));
    await run(`toggleRecurringTaskDoneToday('sab')`);
    assert.deepEqual(Object.keys(deApp('recurringTasks[0].completadas')), ['2026-12-26']);
    reloj('2026-12-27T04:30:00');
    assert.ok(deApp(`isRecurringTaskDueToday(recurringTasks[1])`));
    run('recurringTasks = []');
});

test('una recurrente mensual del 31 toca el último día de los meses cortos', () => {
    const toca = (dia, f) => run(`!!isRecurringTaskDueToday({ frecuencia: 'mensual', diaMes: ${dia}, activo: true, completadas: {}, creada: '2026-01-01' }, '${f}')`);
    assert.ok(toca(31, '2027-02-28') && toca(31, '2027-04-30') && toca(31, '2027-03-31') && toca(30, '2028-02-29'));
    assert.ok(!toca(31, '2027-03-30') && !toca(31, '2028-02-28') && !toca(15, '2027-02-28'));
});

test('cumpleaños: 29 de febrero, edad del año que se mira y orden por lo que falta', () => {
    reloj('2026-12-28T10:00:00');
    const cumple = (id, birthDate, sinAnio) => ({ id, type: 'birthday', title: id, birthDate, date: birthDate, sinAnio });
    poner([cumple('bisiesto', '2000-02-29'), cumple('enero', '1996-01-02'), cumple('diciembre', '1990-12-30'), cumple('hoy', '2001-12-28')]);
    assert.ok(ids('2027-02-28').includes('bisiesto') && !ids('2027-03-01').includes('bisiesto'));
    assert.ok(ids('2028-02-29').includes('bisiesto') && !ids('2028-02-28').includes('bisiesto'));
    const ficha = f => run(`renderDayEntryRows(getDayAllEntries('${f}'), '${f}')`);
    assert.match(ficha('2027-01-02'), /31 años/);
    assert.match(ficha('2026-12-30'), /36 años/);
    assert.deepEqual(deApp(`getBirthdaysInRange('week').map(b => b.id)`), ['hoy', 'diciembre', 'enero']);
    assert.deepEqual(deApp(`getBirthdaysInRange('year').map(b => b.id)`), ['hoy', 'diciembre', 'enero', 'bisiesto']);
    const semana = deApp(`Object.entries(buildEntriesByDate(2026, 2027)).filter(([, l]) => l.some(e => e.id === 'enero')).map(x => x[0]).sort()`);
    assert.deepEqual(semana, ['2026-01-02', '2027-01-02']);
});

test('el calendario del ordenador pasa al mes nuevo si se miraba el de hoy, y si no se queda', () => {
    const mira = (a, m, sel) => run(`calYear = ${a}; calMonth = ${m}; calSelectedDate = '${sel}'`);
    const donde = () => deApp('[calYear, calMonth, calSelectedDate]');
    reloj('2026-12-31T23:50:00'); run('calSeguirHoy()'); mira(2026, 11, '2026-12-31');
    reloj('2027-01-01T00:10:00'); run('calSeguirHoy()');
    assert.deepEqual(donde(), [2027, 0, '2027-01-01']);
    mira(2027, 4, '2027-05-10');
    reloj('2027-01-02T00:10:00'); run('calSeguirHoy()');
    assert.deepEqual(donde(), [2027, 4, '2027-05-10']);
});

test('los días cotizados cuentan bien con un cambio de hora por medio', () => {
    assert.equal(run(`countCotizationDays('2026-03-01', '2026-03-31')`), 31);
    assert.equal(run(`countCotizationDays('2026-10-01', '2026-10-31')`), 31);
    assert.equal(run(`saludDias('2026-04-02', '2026-03-26')`), 7);
});

const ics = (...lineas) => ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:prueba', 'SUMMARY:Cosa', ...lineas, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
const leer = (...lineas) => { ctx.__ics = ics(...lineas); return deApp('icsAEventos(__ics)'); };
const fechas = (...l) => leer(...l).map(e => e.date);

test('.ics: el aviso de un evento no pisa su descripción', () => {
    const [e] = leer('DTSTART:20270110T100000', 'DTEND:20270110T110000', 'DESCRIPTION:Llevar el informe', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:This is an event reminder', 'END:VALARM');
    assert.equal(e.notes, 'Llevar el informe');
    assert.equal(e.endTime, '11:00');
});

test('.ics: repeticiones por día del mes, por orden y anuales', () => {
    reloj('2026-12-26T10:00:00');
    assert.deepEqual(fechas('DTSTART;VALUE=DATE:20270112', 'RRULE:FREQ=MONTHLY;BYDAY=2TU;COUNT=4'), ['2027-01-12', '2027-02-09', '2027-03-09', '2027-04-13']);
    assert.deepEqual(fechas('DTSTART;VALUE=DATE:20270129', 'RRULE:FREQ=MONTHLY;BYDAY=-1FR;COUNT=3'), ['2027-01-29', '2027-02-26', '2027-03-26']);
    assert.deepEqual(fechas('DTSTART;VALUE=DATE:20270129', 'RRULE:FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1;COUNT=3'), ['2027-01-29', '2027-02-26', '2027-03-31']);
    assert.deepEqual(fechas('DTSTART;VALUE=DATE:20270131', 'RRULE:FREQ=MONTHLY;BYMONTHDAY=-1;COUNT=3'), ['2027-01-31', '2027-02-28', '2027-03-31']);
    assert.deepEqual(fechas('DTSTART;VALUE=DATE:20270115', 'RRULE:FREQ=MONTHLY;COUNT=3'), ['2027-01-15', '2027-02-15', '2027-03-15']);
    assert.deepEqual(fechas('DTSTART;VALUE=DATE:20240229', 'RRULE:FREQ=YEARLY'), ['2024-02-29']);
    assert.deepEqual(fechas('DTSTART;VALUE=DATE:20250310', 'RRULE:FREQ=YEARLY'), ['2025-03-10', '2026-03-10', '2027-03-10']);
    assert.deepEqual(fechas('DTSTART;VALUE=DATE:20270104', 'RRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=4', 'EXDATE;VALUE=DATE:20270106'), ['2027-01-04', '2027-01-11', '2027-01-13']);
    assert.deepEqual(fechas('DTSTART;VALUE=DATE:20270108', 'RRULE:FREQ=DAILY;BYDAY=MO,TU,WE,TH,FR;COUNT=3'), ['2027-01-08', '2027-01-11', '2027-01-12']);
});

test('.ics: una repetición antigua llega hasta hoy y más allá', () => {
    reloj('2026-12-26T10:00:00');
    const f = fechas('DTSTART;VALUE=DATE:20150105', 'RRULE:FREQ=WEEKLY');
    assert.equal(f.length, 400);
    assert.equal(f.at(-1), '2027-12-20');
    assert.ok(f.includes('2026-12-28'));
    const diaria = fechas('DTSTART;VALUE=DATE:20200101', 'RRULE:FREQ=DAILY');
    assert.equal(diaria.length, 400);
    assert.ok(diaria.includes('2026-12-27'));
    assert.deepEqual(fechas('DTSTART;VALUE=DATE:20150105', 'RRULE:FREQ=WEEKLY;COUNT=2'), ['2015-01-05', '2015-01-12']);
});

test('.ics: los eventos de varios días ocupan todos, y una noche, solo uno', () => {
    assert.deepEqual(fechas('DTSTART;VALUE=DATE:20270108', 'DTEND;VALUE=DATE:20270111'), ['2027-01-08', '2027-01-09', '2027-01-10']);
    assert.deepEqual(fechas('DTSTART;VALUE=DATE:20270108', 'DTEND;VALUE=DATE:20270109'), ['2027-01-08']);
    const noche = leer('DTSTART:20270108T220000', 'DTEND:20270109T060000');
    assert.deepEqual(noche.map(e => [e.date, e.time, e.endTime]), [['2027-01-08', '22:00', '06:00']]);
    const congreso = leer('DTSTART:20270108T090000', 'DTEND:20270110T140000');
    assert.deepEqual(congreso.map(e => [e.date, e.time, e.endTime]), [['2027-01-08', '09:00', ''], ['2027-01-09', '', ''], ['2027-01-10', '', '']]);
    assert.match(congreso[0].notes, /Hasta el 10 ene 2027 a las 14:00/);
    assert.equal(leer('DTSTART;VALUE=DATE:20270101', 'DTEND;VALUE=DATE:20270601').length, 1);
});

test('.ics: al importar, dos cosas con el mismo título y distinta hora son dos', async () => {
    const importar = async lista => { ctx.__c = JSON.stringify(lista); run('window._icsCandidatos = JSON.parse(__c); window._icsSoloFuturos = false;'); await run('confirmarImportIcs()'); return deApp('entries.length'); };
    poner([]);
    const a = { title: 'Clase', date: '2027-01-08', time: '09:00', endTime: '', place: '', notes: '', icsId: 'a|2027-01-08' };
    assert.equal(await importar([a, { ...a, time: '17:00', icsId: 'b|2027-01-08' }]), 2);
    assert.equal(await importar([a, { ...a, time: '', icsId: 'c|2027-01-08' }]), 2);
});

test('un examen se apunta en el calendario como estudios, también si venía como «otro»', () => {
    poner([{ id: 'evt_ex1', type: 'event', eventType: 'otro', title: 'x', date: '2027-01-10', linkedItemId: 'ex1' }]);
    run(`syncExamCalendarEvent({ id: 's', name: 'Química' }, 'exams', { id: 'ex1', title: 'Parcial', date: '2027-01-12' });
         syncExamCalendarEvent({ id: 's', name: 'Química' }, 'exams', { id: 'ex2', title: 'Final', date: '2027-01-20' })`);
    assert.deepEqual(deApp('entries.map(e => [e.id, e.eventType, e.date])').sort(), [['evt_ex1', 'estudios', '2027-01-12'], ['evt_ex2', 'estudios', '2027-01-20']]);
});

test('las fechas con formateador compartido dan el mismo texto que antes', () => {
    const iguales = deApp(`['2026-12-27', '2026-03-01', '2028-02-29', '2027-01-05'].map(f => {
        const d = new Date(f + 'T12:00:00'), larga = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }, corta = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' };
        return formatNoteFecha(f, true) === d.toLocaleDateString('es-ES', larga).replace(',', '').toLowerCase() + '.'
            && formatNoteFecha(f) === d.toLocaleDateString('es-ES', corta).replace(/[.,]/g, '').toLowerCase()
            && fechaEs(f, { month: 'long', year: 'numeric' }) === d.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
    })`);
    assert.deepEqual(iguales, [true, true, true, true]);
    assert.equal(run(`fechaEs('', { day: 'numeric' })`), 'Invalid Date');
});

test('las cuentas conjuntas usan la sesión de la app', () => {
    run(`copiaUid = 'yo'`);
    const [mio, sin] = deApp(`[conjuntaMiembroActual({ miembros: [{ user_id: 'otra', nombre: 'Ana' }, { user_id: 'yo', nombre: 'Leo' }] })?.nombre, conjuntaMiembroActual({ miembros: [{ user_id: null }] })]`);
    assert.equal(mio, 'Leo');
    assert.equal(sin, null);
    run('copiaUid = null');
    assert.equal(run(`conjuntaMiembroActual({ miembros: [{ user_id: null }] })`), null);
});

test('sin ciudad elegida no sale el tiempo de ninguna, y se puede elegir', () => {
    run(`ciudadTiempo = null; tiempoActual = { clave: '41.649,-0.889', hora: Date.now(), temp: 14, sensacion: 11, code: 0, esDia: true, dias: [] };`);
    const html = run('renderTiempoWidget()');
    assert.ok(html.includes('sin-ciudad') && html.includes('openTiempo()') && !html.includes('14°'));
    assert.match(run('renderTiempoModal()'), /Elige tu ciudad.*tiempo-ciudad-input" value=""/s);
    assert.equal(run(`tuDiaTiempo('2026-12-01')`), null);
    run(`ciudadTiempo = { nombre: 'Soria', lat: 41.76, lon: -2.46 }; tiempoActual.clave = tiempoClave();`);
    assert.ok(run('renderTiempoWidget()').includes('14°'));
    run('ciudadTiempo = null; tiempoActual = null;');
});

test('«hoy.» solo hace falta si se mira otra fecha', () => {
    reloj('2026-12-30T10:00:00');
    const enHoy = (modo, f) => run(`calViewMode = '${modo}'; selectCalDate('${f}'); calEnHoy()`);
    assert.deepEqual([enHoy('month', '2026-12-01'), enHoy('month', '2027-01-01'), enHoy('month', '2025-12-30')], [true, false, false]);
    assert.deepEqual([enHoy('week', '2027-01-03'), enHoy('week', '2026-12-28'), enHoy('week', '2027-01-04'), enHoy('week', '2026-12-27')], [true, true, false, false]);
    assert.deepEqual([enHoy('day', '2026-12-30'), enHoy('day', '2026-12-29')], [true, false]);
    run(`conTransicion = (t, f) => f(); calIrHoy()`);
    assert.equal(run('calEnHoy()'), true);
    run(`calViewMode = 'month'`);
});

test('los exámenes y entregas viejos pasan de «otro» a «estudios» una vez, y nada más', () => {
    const e = (id, kind, item, mas = {}) => ({ id, type: 'event', eventType: 'otro', title: 'Examen: ' + id, date: '2026-11-01', linkedKind: kind, linkedItemId: item, ...mas });
    run(`servicios = {}; studies = { ...studies, subjects: [{ id: 's', name: 'Física', exams: [{ id: 'x1' }], assignments: [{ id: 't1' }] }] };`);
    poner([e('a', 'exams', 'x1'), e('b', 'assignments', 't1'), e('borrado', 'exams', 'zz'), e('cruzado', 'exams', 't1'), e('suelto'), e('social', 'exams', 'x1', { eventType: 'social' })]);
    assert.equal(run('examenesAEstudios()'), true);
    assert.deepEqual(deApp('entries.map(e => e.eventType)'), ['estudios', 'estudios', 'otro', 'otro', 'otro', 'social']);
    run(`entries[0].eventType = 'otro'`);
    assert.equal(run('examenesAEstudios()'), false);
    assert.equal(deApp('entries[0].eventType'), 'otro');
});
