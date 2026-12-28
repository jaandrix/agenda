// Lo que la planificación de comidas dice de cada día: solo lo apuntado, y nada que no cambie la cena. Datos inventados.
//     node --test pruebas/despensa-dia.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cargarApp } from './finanzas.mjs';

const { ctx, run } = cargarApp();
const j = c => JSON.parse(run(`JSON.stringify(${c})`) ?? 'null');
// Miércoles 11 de marzo de 2026.
const DIA = '2026-03-11';
function preparar(entradas = [], js = '') {
    ctx.__e = JSON.stringify(entradas);
    run(`__vaciar({}); apartadosConfig = { ...(apartadosConfig || {}), perfil: 'ambos' }; entries = JSON.parse(__e); filteredEntries = [...entries];
        studies = { subjects: [], schedule: {} }; agendaLaboral = null; listaCompra = null; dayPlanner = { days: {}, backlog: [] }; ${js}; invalidarCachesDerivadas();`);
}
const cond = (dia = DIA) => j(`compraCondiciones('${dia}')`);
const ev = (title, time, endTime) => ({ id: 'e' + title, type: 'event', title, date: DIA, time, endTime });

test('un día sin nada, o con cosas que no tocan la cena, no dice nada', () => {
    preparar();
    assert.deepEqual(cond(), []);
    preparar([ev('Dentista', '10:30', '11:00'), ev('Comidilla de prensa', '12:00'), ev('Todo el día', '')]);
    assert.deepEqual(cond(), []);
});

test('planes por la noche, los que acaban tarde o de madrugada y las comidas fuera, por orden de hora', () => {
    preparar([ev('Concierto', '21:00', '00:30'), ev('Reunión', '18:00', '20:30'), ev('Comida con el equipo', '14:00'), ev('Fiesta', '17:00', '02:00')]);
    assert.deepEqual(cond(), ['Comida con el equipo, a las 14:00', 'Fiesta, de 17:00 a 02:00', 'Reunión, de 18:00 a 20:30', 'Concierto, de 21:00 a 00:30']);
});

test('un viaje: el día que sales, los de en medio y el que vuelves', () => {
    preparar([{ id: 'v', type: 'travel', title: 'Oporto', startDate: '2026-03-10', endDate: '2026-03-12' }]);
    assert.deepEqual([cond('2026-03-10'), cond(), cond('2026-03-12'), cond('2026-03-13')], [['sales de viaje: Oporto'], ['de viaje: Oporto'], ['vuelves de viaje: Oporto'], []]);
});

test('clases y turnos solo si se meten en la noche; un examen, el día de antes', () => {
    preparar([{ id: 'w', type: 'work', company: 'Tienda', startDate: '2026-01-01' }], `
        studies.schedule = { [STUDIES_DAY_KEYS_BY_JS_DAY[3]]: [{ time: '09:00', endTime: '11:00', subject: 'Álgebra' }, { time: '18:30', endTime: '20:30', subject: 'Física' }] };
        studies.subjects = [{ id: 's', name: 'Física', assignments: [], exams: [{ id: 'x', title: 'Final', date: '2026-03-12', time: '09:00', grade: '' }] }];
        agendaLaboral = { enPrincipal: true, horario: { 3: { ini: '14:00', fin: '22:00' }, 4: { ini: '08:00', fin: '15:00' } }, citas: [] };`);
    assert.deepEqual(cond(), ['trabajo de 14:00 a 22:00', 'clase de Física hasta las 20:30', 'examen de Física al día siguiente, a las 09:00']);
    assert.deepEqual(cond('2026-03-12'), []);
});

test('pintar la semana lo enseña escapado, no toca los datos y no lo dice de los días pasados', () => {
    preparar([{ ...ev('<b>cena</b>', '21:00'), date: run('todayISO()') }, { ...ev('cena vieja', '21:00'), id: 'vieja', date: run(`compraSumarDias(todayISO(), -7)`) }], 'compraPlanLunes = null');
    const antes = j('entries'), html = run('renderCompraPlan()');
    assert.ok(html.includes('&lt;b&gt;cena&lt;/b&gt;, a las 21:00.'));
    run(`compraPlanLunes = compraSumarDias(compraPlanSemana()[0], -7)`);
    assert.ok(!run('renderCompraPlan()').includes('cena vieja'));
    assert.deepEqual(j('entries'), antes);
});
