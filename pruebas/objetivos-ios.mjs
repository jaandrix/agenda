// Objetivos del iPhone (objetivos-puente.js): el mismo js/objetivos.js de la web, en el contexto de Finanzas. Las funciones
// copiadas tienen que ser iguales, y lo que se guarda son solo los campos que cambian.
//     node --test pruebas/objetivos-ios.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const leer = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const IOS = 'ios/BitacoraApp/BitacoraNative/Features/';
const archivos = [...leer(IOS + 'Finanzas/MotorFinanzas.swift').match(/static let archivos = \[([^\]]+)\]/)[1].matchAll(/"([\w-]+)"/g)].map(m => `js/${m[1]}.js`);
const puente = leer('ios/BitacoraApp/BitacoraNative/Features/Objetivos/objetivos-puente.js');
const hoy = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
const anio = hoy.slice(0, 4);

function motor(entries, { habits = [], notes = [], studies = null, estudiar = null } = {}) {
    const ctx = vm.createContext({}), run = c => vm.runInContext(c, ctx);
    [IOS + 'Finanzas/finanzas-entorno.js', ...archivos, IOS + 'Finanzas/finanzas-puente.js'].forEach(a => run(leer(a)));
    run(puente);
    run(`__fin.cargar(${JSON.stringify(JSON.stringify({ accounts: { bancos: { name: 'Banco', balance0: 500 } }, transactions: [], categories: [] }))}, ${JSON.stringify(JSON.stringify(entries))}, null, null, false)`);
    const f = (n, ...a) => JSON.parse(run(`__fin.${n}(${a.map(x => JSON.stringify(x)).join(',')})`));
    const datos = () => f('objetivosDatos', JSON.stringify(habits), JSON.stringify(notes), studies && JSON.stringify(studies), estudiar && JSON.stringify(estudiar));
    return { f, datos, run };
}
const libro = (n, fecha) => ({ id: 'b' + n, type: 'book', title: 'Libro ' + n, status: 'Completado', endDate: fecha });
const meta = (id, auto, targetValue, mas = {}) => ({ id, type: 'goal', title: id, goalType: 'numeric', targetValue, currentValue: 0, status: 'Pendiente', term: 'short', milestones: [], auto, ...mas });

test('las funciones copiadas son las de la web', () => {
    const copia = puente.slice(puente.indexOf('// copiadas-inicio'), puente.indexOf('// copiadas-fin')).split(/^\/\/ (js\/[\w-]+\.js)$/m).slice(1);
    let n = 0;
    for (let i = 0; i < copia.length; i += 2) {
        const web = leer(copia[i]).split('\n').map(l => l.trim()).join('\n');
        for (const f of copia[i + 1].trim().split(/\n(?=function |const )/)) { n++; assert.ok(web.includes(f.split('\n').map(l => l.trim()).join('\n')), `${copia[i]}: ${f.split('\n')[0]}`); }
    }
    assert.ok(n >= 12, String(n));
});

test('cuenta libros, dinero y rutinas, y avisa cuando uno llega', () => {
    const habits = [{ id: 'h1', texto: 'Leer', activo: true, completadas: { [hoy]: true } }];
    const m = motor([libro(1, hoy), libro(2, hoy), libro(3, '2020-01-01'),
        meta('g1', { fuente: 'libros', desde: anio + '-01-01' }, 4), meta('g2', { fuente: 'libros', desde: anio + '-01-01' }, 2),
        meta('g3', { fuente: 'patrimonio', desde: '' }, 1000), meta('g4', { fuente: 'racha', desde: '', ref: 'h1' }, 10)], { habits });
    const r = m.datos(), g = id => r.objetivos.find(x => x.id === id);
    assert.deepEqual([g('g1').pct, g('g1').avance, g('g1').llega, g('g1').contado.length], [50, '2 de 4 libros, faltan 2.', false, 2]);
    assert.deepEqual([g('g2').pct, g('g2').llega], [100, true]);
    assert.deepEqual([g('g3').pct, g('g3').dinero, g('g3').grupo], [50, true, 'dinero']);
    assert.equal(g('g4').pct, 10);
    assert.equal(g('g4').cuenta, 'una racha («Leer»)');
    assert.ok(r.fuentes.find(f => f.id === 'rutina').refs.length === 1);
    assert.equal(m.run('__fin.cambio()'), false, 'mirar no cambia nada');
});

test('marcar, volver a abrir y fijar dan solo los campos que cambian', () => {
    const m = motor([libro(1, hoy), meta('g', { fuente: 'libros', desde: '' }, 1, { status: 'En progreso', mandala: { pilares: [] } })]);
    m.datos();
    const hecho = m.f('objetivosCambiar', 'g', 'conseguir');
    assert.deepEqual(hecho, { poner: { currentValue: 1, status: 'Completado', completadoEn: hoy }, quitar: [] });
    assert.deepEqual(m.f('objetivosCambiar', 'g', 'fijar'), { poner: { fijado: true }, quitar: [] });
    const dos = motor([libro(1, hoy), meta('g', { fuente: 'libros', desde: '' }, 1, { ...hecho.poner })]);
    dos.datos();
    const abierto = dos.f('objetivosCambiar', 'g', 'abrir');
    assert.deepEqual(abierto.quitar, ['completadoEn']);
    assert.deepEqual(abierto.poner.auto, { fuente: 'libros', desde: '', reabierto: 1 });
});

test('crear uno automático propone el nombre; editarlo no toca lo demás', () => {
    const m = motor([libro(1, hoy), meta('g', { fuente: 'libros', desde: '' }, 5, { mandala: { pilares: [] }, milestones: [{ text: 'a', done: true }] })]);
    m.datos();
    const b = { modo: 'auto', fuente: 'libros', desde: anio + '-01-01', meta: '10', plazo: 'long' };
    assert.deepEqual(m.f('objetivosVista', JSON.stringify(b)), { titulo: `Leer 10 libros en ${anio}`, nota: 'Ahora mismo llevas 1 libro, un 10 %.' });
    const c = m.f('objetivosGuardar', JSON.stringify(b));
    assert.equal(c.poner.title, `Leer 10 libros en ${anio}`);
    assert.deepEqual([c.poner.auto, c.poner.currentValue, c.poner.status, c.poner.term], [{ fuente: 'libros', desde: anio + '-01-01', hasta: anio + '-12-31' }, 1, 'En progreso', 'long']);
    const e = m.f('objetivosGuardar', JSON.stringify({ ...b, id: 'g', titulo: 'g', desde: '', meta: '6', plazo: 'short' }));
    assert.deepEqual(Object.keys(e.poner).sort(), ['currentValue', 'notes', 'status', 'targetValue', 'unit']);
    assert.throws(() => m.f('objetivosGuardar', JSON.stringify({ ...b, meta: '0' })), /mayor que cero/);
});
