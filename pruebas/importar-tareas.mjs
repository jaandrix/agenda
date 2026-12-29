// Traer tareas de Todoist y TickTick (js/bajo-demanda/importar-tareas.js), con archivos inventados:
// node --test pruebas/importar-tareas.mjs. La lanza también comprobar.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { cargarApp } from './finanzas.mjs';

const { ctx, run } = cargarApp();
vm.runInContext(readFileSync(new URL('../js/bajo-demanda/importar-tareas.js', import.meta.url), 'utf8'), ctx);
run(`showToast = () => {}; globalThis.__deshacer = null; showToastConDeshacer = (m, f) => { __deshacer = f; }; saveData = async () => true; closeModal = switchView = render = repintarTrasModal = () => {};
    dayPlanner = { days: {}, backlog: [{ id: 'mia', title: 'mía', done: false }] }; recurringTasks = [];`);
const js = c => JSON.parse(run(`JSON.stringify(${c})`));
const hoy = run('currentPlannerDayKey()'), dia = n => run(`(() => { const d = new Date('${hoy}T12:00:00'); d.setDate(d.getDate() + ${n}); return isoLocal(d); })()`);

const TODOIST = `\uFEFFTYPE,CONTENT,DESCRIPTION,PRIORITY,INDENT,AUTHOR,RESPONSIBLE,DATE,DATE_LANG,TIMEZONE,DURATION,DURATION_UNIT,meta,DEADLINE,DEADLINE_LANG,IS_COLLAPSED
section,Casa,,,,,,,,,,,,,,
task,"Pintar, y lijar <b>",dos manos,1,1,Ada (1),,${dia(5)} 18:30,es,Europe/Madrid,45,minute,,${dia(9)},es,
task,Comprar brocha,,4,2,Ada (1),,,es,,,None,,,,
note,mirar en la ferretería,,,,Ada (1),,,,,,,,,,
task,Regar,,3,1,Ada (1),,cada lunes,es,,,None,,,,
task,Water plants,,2,1,Ada (1),,every day at 9:00,en,,,None,,,,
task,Raro,,4,1,Ada (1),,every 3rd friday starting jan 5,en,,,None,,,,
task,Vieja,,4,1,Ada (1),,2020-02-03,es,,,None,,,,
task,Igual,,4,1,Ada (1),,,es,,,None,,,,
task,Igual,,4,1,Ada (1),,,es,,,None,,,,
`;
const TICKTICK = `"Date: 2026-12-01+0000"
"Version: 7.1"
"Status: 
0 Normal
1 Completed
2 Archived"
"Folder Name","List Name","Title","Kind","Tags","Content","Is Check list","Start Date","Due Date","Reminder","Repeat","Priority","Status","Created Time","Completed Time","Order","Timezone","Is All Day","Is Floating","Column Name","Column Order","View Mode","taskId","parentId"
"","Trabajo","Informe","TEXT","oficina, año","primera línea","N","${dia(3)}T23:00:00+0000","${dia(3)}T23:00:00+0000","","","5","0","2026-11-01T10:00:00+0000","","1","Europe/Madrid","true","false","","","list","10",""
"","Trabajo","Reunión","TEXT","","","N","${dia(4)}T08:30:00+0000","${dia(4)}T09:30:00+0000","","","0","0","2026-11-01T10:00:00+0000","","1","UTC","false","false","","","list","11",""
"","Trabajo","Gráfico","TEXT","","","N","","","","","0","0","2026-11-01T10:00:00+0000","","1","Europe/Madrid","","false","","","list","12","10"
"","Casa","Maleta","CHECKLIST","","▫cargador
▪abrigo","Y","","","","","1","0","2026-11-01T10:00:00+0000","","1","Europe/Madrid","","false","","","list","13",""
"","Casa","Basura","TEXT","","","N","${dia(1)}T19:00:00+0000","","","RRULE:FREQ=WEEKLY;INTERVAL=1;BYDAY=TU,TH","0","0","2026-11-01T10:00:00+0000","","1","UTC","false","false","","","list","14",""
"","Casa","Primer lunes","TEXT","","","N","${dia(1)}T19:00:00+0000","","","RRULE:FREQ=MONTHLY;BYDAY=1MO","0","0","2026-11-01T10:00:00+0000","","1","UTC","false","false","","","list","15",""
"","Casa","Hecha","TEXT","","","N","","","","","0","2","2026-11-01T10:00:00+0000","","1","Europe/Madrid","","false","","","list","16",""
`;
const traer = async (texto, nombre) => { ctx.__t = texto; ctx.__n = nombre; run(`(() => { const r = importarTareasCsv(__t, __n); if (r.error) throw new Error(r.error); importarTareasPreparar(r.tareas, r.saltadas); })()`); return js('importarTareas'); };

test('Todoist: fechas, prioridad, subtareas, comentarios, repeticiones y lo que no se entiende, a la nota', async () => {
    const v = await traer(TODOIST, 'Casa [123].csv');
    assert.equal(v.tareas.length, 7);
    await run('importarTareasCrear()');
    const [pintar] = js(`dayPlanner.days['${dia(5)}']`);
    assert.deepEqual([pintar.title, pintar.time, pintar.prioridad, pintar.duracion, pintar.fechaLimite], ['Pintar, y lijar <b>', '18:30', 'alta', 45, dia(9)]);
    assert.deepEqual(pintar.subtasks.map(s => [s.text, s.done]), [['Comprar brocha', false]]);
    assert.match(pintar.notes, /dos manos/); assert.match(pintar.notes, /ferretería/); assert.match(pintar.notes, /de «Casa»/);
    assert.deepEqual(js('recurringTasks').map(t => [t.texto, t.frecuencia, t.diasSemana, t.hora]), [['Regar', 'semanal', [1], undefined], ['Water plants', 'diaria', undefined, '09:00']]);
    const sin = js('dayPlanner.backlog');
    assert.deepEqual(sin.map(t => t.title), ['mía', 'Raro', 'Vieja', 'Igual', 'Igual']);
    assert.match(sin[1].notes, /every 3rd friday starting jan 5/);
    assert.match(sin[2].notes, /era para el/);
});

test('repetir el mismo archivo no duplica, ni aunque la tarea ya se hiciera y se archivara', async () => {
    run(`dayPlanner.backlog = dayPlanner.backlog.filter(t => t.title !== 'Raro')`);
    const antes = js('dayPlanner');
    assert.equal((await traer(TODOIST, 'Casa [123].csv')).tareas.filter(t => !t.repetida).length, 0);
    await run('importarTareasCrear()');
    assert.deepEqual(js('dayPlanner'), antes);
});

test('TickTick: día en su zona, subtareas por su padre, listas, repeticiones y sin las hechas', async () => {
    const v = await traer(TICKTICK, 'copia.csv');
    assert.equal(v.saltadas, 1);
    const antes = js('[dayPlanner, recurringTasks]');
    await run('importarTareasCrear()');
    const [informe, reunion] = js(`dayPlanner.days['${dia(4)}']`);
    assert.deepEqual([informe.title, informe.time, informe.prioridad, informe.subtasks[0].text], ['Informe', '', 'alta', 'Gráfico']);
    assert.match(informe.notes, /#oficina #año/);
    assert.deepEqual([reunion.title, reunion.time], ['Reunión', '08:30']);
    assert.deepEqual(js(`dayPlanner.backlog.find(t => t.title === 'Maleta').subtasks`).map(s => [s.text, s.done]), [['cargador', false], ['abrigo', true]]);
    assert.deepEqual(js(`recurringTasks.find(t => t.texto === 'Basura')`).diasSemana, [2, 4]);
    assert.match(js(`dayPlanner.days['${dia(1)}']`)[0].notes, /BYDAY=1MO/);
    await run('__deshacer()');
    const tras = js('[dayPlanner, recurringTasks]');
    [antes, tras].forEach(([p]) => Object.keys(p.days).forEach(d => { if (!p.days[d].length) delete p.days[d]; }));
    assert.deepEqual(tras, antes);
});

test('otro archivo cualquiera se rechaza y dos dispositivos que traen lo mismo no lo duplican', async () => {
    assert.match(js(`importarTareasCsv('a,b\\n1,2')`).error, /no parece/);
    run(`dayPlanner = { days: {}, backlog: [] }; recurringTasks = []; globalThis.__base = clonarDatos(dayPlanner)`);
    await traer(TODOIST, 'Casa.csv'); await run('importarTareasCrear()');
    const a = js('dayPlanner');
    ctx.__a = a;
    const r = js(`fundirBloque('dayPlanner', __base, dayPlanner, clonarDatos(__a))`);
    assert.equal(r.backlog.length, a.backlog.length);
    assert.equal(Object.keys(r.importadas).length, Object.keys(a.importadas).length);
});
