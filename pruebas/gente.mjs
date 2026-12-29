// «Tu gente»: de dónde salen las personas, cuándo se unen y cuándo se pregunta, y lo que se guarda. Datos inventados.
//     node --test pruebas/gente.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { cargarApp } from './finanzas.mjs';

const { ctx, run } = cargarApp();
run(`{ const Real = Date; globalThis.__ahora = new Real('2026-03-02T10:00:00').getTime();
    Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(__ahora); } static now() { return __ahora; } }; }`);
vm.runInContext(readFileSync(new URL('../js/bajo-demanda/gente.js', import.meta.url), 'utf8'), ctx);
run(`__guardados = 0; saveData = async () => { __guardados++; }; showToast = () => {}; showToastConDeshacer = (m, fn) => { __deshacer = fn; }; render = () => {}; pintarSocial = () => {}; openSheet = o => { __hoja = o.content; }; closeModal = () => {};`);
const j = c => JSON.parse(run(`JSON.stringify(${c})`) ?? 'null');
let n = 0;
const cumple = (title, birthDate, id = 'c' + n++) => ({ id, type: 'birthday', title, birthDate });
const viaje = (companions, id = 'v' + n++) => ({ id, type: 'travel', title: 'Viaje', companions, startDate: '2025-07-01', endDate: '2025-07-05' });
const ev = (title, date = '2026-01-10', id = 'e' + n++) => ({ id, type: 'event', title, date });
function preparar(entradas = [], notas = [], grupos = [], personas = null) {
    ctx.__x = JSON.stringify({ entradas, notas, grupos, personas });
    run(`__vaciar({}); blurFinances = false; socialYo = 'yo'; { const x = JSON.parse(__x); entries = x.entradas; filteredEntries = [...entries]; notes = x.notas; gruposGastos = x.grupos; perfilPersonal = x.personas ? { personas: x.personas } : null; } invalidarCachesDerivadas(); genteFicha = null; __guardados = 0;`);
}
const gente = () => j(`genteLista().map(p => ({ nombre: p.nombre, cumple: p.cumple?.birthDate || '', viajes: p.viajes.length, eventos: p.eventos.map(e => e.title), notas: p.notas.length, posibles: p.posibles.map(e => e.title || e.id), grupos: p.grupos.length }))`);
const de = nombre => gente().find(p => p.nombre === nombre);
const parejas = () => j('genteParecidas(genteLista()).map(x => x.map(p => p.nombre))');
const con = (nombre, js) => run(`{ const p = genteLista().find(x => x.nombre === '${nombre}'); ${js} }`);

test('sin datos no hay nadie; los planes y las notas no crean personas', () => {
    preparar([ev('Cena con Berta')], [{ id: 'n', title: 'Hablé con Berta', content: '' }]);
    assert.deepEqual(gente(), []);
    assert.match(run('renderGente()'), /aún no hay nadie/);
});

test('cumpleaños, viajes y planes con el mismo nombre, con o sin acentos, van a la misma ficha', () => {
    preparar([cumple('Cumpleaños de Íñigo', '1990-05-04'), viaje('iñigo, Marta y yo'), ev('Cañas con IÑIGO'), ev('Dentista')], [{ id: 'n', title: '', content: '<p>Llamar a Íñigo</p>' }]);
    assert.deepEqual(gente().map(p => p.nombre), ['Íñigo', 'Marta']);
    const p = de('Íñigo');
    assert.deepEqual([p.cumple, p.viajes, p.eventos, p.notas], ['1990-05-04', 1, ['Cañas con IÑIGO'], 1]);
});

test('lo que no es una persona no sale de los acompañantes', () => {
    preparar([viaje('solo'), viaje('amigos'), viaje('mis padres / la clase de 4'), viaje('Leo & Noa + 3 más')]);
    assert.deepEqual(gente().map(p => p.nombre), ['Leo', 'Noa']);
});

test('dos personas con el mismo nombre y distinto cumpleaños no se juntan, y un plan con ese nombre se pregunta', () => {
    preparar([cumple('Ana', '1990-05-04', 'a1'), cumple('Ana', '1985-11-20', 'a2'), ev('Cine con Ana')]);
    assert.deepEqual(gente().map(p => [p.nombre, p.eventos, p.posibles]), [['Ana', [], ['Cine con Ana']], ['Ana', [], ['Cine con Ana']]]);
    assert.deepEqual(parejas(), []);
    run(`{ const p = genteLista().find(x => x.cumple.id === 'a2'); genteMarcar(p, p.posibles[0].id, true); }`);
    assert.deepEqual(j(`genteLista().find(x => x.cumple.id === 'a2').eventos.map(e => e.title)`), ['Cine con Ana']);
    assert.equal(run('genteLista().length'), 2);
});

test('«Ana» y «Ana García» no se unen solas: se pregunta, y la respuesta se recuerda', () => {
    preparar([cumple('Ana García', '1990-05-04'), viaje('Ana'), ev('Cena con Ana García')]);
    assert.deepEqual(gente().map(p => p.nombre), ['Ana', 'Ana García']);
    assert.deepEqual(de('Ana').eventos, []);
    assert.deepEqual(parejas(), [['Ana', 'Ana García']]);
    const antes = j('perfilPersonal');
    run(`{ const [a, b] = genteParecidas(genteLista())[0]; genteDistintas(a, b); }`);
    assert.deepEqual(parejas(), []);
    run('__deshacer()');
    assert.deepEqual(j('perfilPersonal?.personas ?? null'), antes?.personas ?? null);
    run(`{ const [a, b] = genteParecidas(genteLista())[0]; genteUnir(a, b); }`);
    assert.deepEqual(gente().map(p => [p.nombre, p.cumple, p.viajes, p.eventos]), [['Ana García', '1990-05-04', 1, ['Cena con Ana García']]]);
    run('__deshacer()');
    assert.equal(run('genteLista().length'), 2);
});

test('lo dudoso queda de posible: otro apellido, solo el nombre de pila o una palabra que es un nombre', () => {
    preparar([cumple('Pablo', '1991-01-01'), cumple('Luz', '1992-02-02'), cumple('Eva Sanz', '1993-03-03'),
        ev('Boda de Pablo Ruiz'), ev('Pagar la luz'), ev('Café con Luz'), ev('Paseo con Eva'), ev('Evaristo en concierto')]);
    assert.deepEqual([de('Pablo').eventos, de('Pablo').posibles], [[], ['Boda de Pablo Ruiz']]);
    assert.deepEqual([de('Luz').eventos, de('Luz').posibles], [['Café con Luz'], ['Pagar la luz']]);
    assert.deepEqual([de('Eva Sanz').eventos, de('Eva Sanz').posibles], [[], ['Paseo con Eva']]);
    con('Luz', `genteMarcar(p, p.posibles[0].id, false)`);
    assert.deepEqual(de('Luz').posibles, []);
});

test('las cartas cerradas no se leen', () => {
    preparar([cumple('Nora', '1990-01-01')], [{ id: 'n', title: 'Para Nora', content: 'x', carta: { hasta: '2030-01-01' } }]);
    assert.equal(de('Nora').notas, 0);
});

test('las cuentas salen de los grupos por el nombre, sin guardar la cuenta de nadie', () => {
    const g = { id: 'g', nombre: 'piso', miembros: [{ id: 'm1', nombre: 'Yo mismo', user_id: 'yo' }, { id: 'm2', nombre: 'Marcos', user_id: 'uid-de-marcos' }],
        gastos: [{ id: 'x', tipo: 'gasto', importe: 20, pagado_por: 'm1', reparto: [{ miembro: 'm1', importe: 10 }, { miembro: 'm2', importe: 10 }] }] };
    preparar([cumple('Marcos', '1990-01-01')], [], [g]);
    assert.deepEqual(gente().map(p => [p.nombre, p.grupos]), [['Marcos', 1]]);
    assert.equal(run('genteCuentas(genteLista()[0])[0].centimos'), 1000);
    con('Marcos', `genteRegalo(p, 'x', 'marcar'); genteMarcar(p, 'nada', false)`);
    assert.ok(!run('JSON.stringify(perfilPersonal)').includes('uid-de-marcos'));
    assert.equal(run('gruposGastos[0].miembros.length'), 2);
});

test('una serie cuenta una vez, con su última y su próxima', () => {
    preparar([cumple('Leo', '1990-01-01'), { ...ev('Café con Leo', '2026-02-03'), repite: { cada: 'semana' } }]);
    assert.deepEqual(j(`(p => { const x = gentePlanes(p); return [x.pasados.map(y => y.f), x.futuros.map(y => y.f)]; })(genteLista()[0])`), [['2026-02-24'], ['2026-03-03']]);
});

test('mirar no guarda ni cambia nada; lo escrito se escapa', () => {
    preparar([cumple('<img src=x>', '1990-01-01'), viaje('<b>Eva</b>'), ev('Cena con Eva')], [{ id: 'n', title: 'Eva', content: '' }]);
    const antes = j('[entries, notes, perfilPersonal]');
    const html = run(`renderGente() + genteLista().map(p => { genteFicha = p.clave; return renderPersona(); }).join('')`);
    assert.ok(!/<img|<b>Eva/.test(html));
    assert.deepEqual(j('[entries, notes, perfilPersonal]'), antes);
    assert.equal(run('__guardados'), 0);
});

test('lo que cada dispositivo añade a una persona sobrevive a la fusión', () => {
    const base = { cumple: '1990-01-01', personas: [{ id: 'p1', nombre: 'Eva', regalos: [{ id: 'r1', texto: 'libro' }] }] };
    const movil = structuredClone(base), pc = structuredClone(base);
    movil.personas[0].regalos.push({ id: 'r2', texto: 'té' }); movil.personas.push({ id: 'p2', nombre: 'Leo' });
    pc.personas[0].gustos = 'los cómics'; pc.personas.push({ id: 'p3', nombre: 'Noa' });
    ctx.__f = JSON.stringify([base, movil, pc]);
    const r = j(`fusionarTresBandas(...JSON.parse(__f))`);
    assert.deepEqual(r.personas.map(p => p.id).sort(), ['p1', 'p2', 'p3']);
    const eva = r.personas.find(p => p.id === 'p1');
    assert.deepEqual([eva.gustos, eva.regalos.map(x => x.id).sort()], ['los cómics', ['r1', 'r2']]);
});

test('la misma persona tocada a la vez en dos dispositivos sigue siendo una', () => {
    const tocar = js => { preparar([cumple('Eva', '1990-01-01', 'ceva')]); con('Eva', js); return j('perfilPersonal'); };
    const a = tocar(`genteMarcar(p, 'x1', false)`), b = tocar(`genteMarcar(p, 'x2', true)`);
    ctx.__f = JSON.stringify([null, a, b]);
    const r = j('fusionarTresBandas(...JSON.parse(__f))');
    assert.equal(r.personas.length, 1);
});

test('con cientos de personas y miles de planes, la lista sale al momento', () => {
    const l = [];
    for (let i = 0; i < 300; i++) l.push(cumple(`Persona${String.fromCharCode(97 + i % 26)}${String.fromCharCode(97 + (i / 26 | 0))} Prueba`, '1990-01-01'));
    for (let i = 0; i < 4000; i++) l.push(ev('Comida del trabajo con mucha gente ' + i));
    // La mejor de tres: en una máquina cargada, una sola medida mide a las demás pruebas.
    const tiempos = [0, 1, 2].map(() => { preparar(l); const t = performance.now(); run('genteLista()'); return performance.now() - t; });
    assert.ok(Math.min(...tiempos) < 700, `${tiempos.map(Math.round).join(', ')} ms`);
});
