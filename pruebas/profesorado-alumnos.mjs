// Los datos de los alumnos: iniciales al añadirlos y borrado de fin de curso sin tocar el temario.
//     node --test pruebas/profesorado-alumnos.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { cargarApp } from './finanzas.mjs';

const { ctx, run } = cargarApp();
for (const f of ['profesorado', 'profesorado-aula']) vm.runInContext(readFileSync(new URL(`../js/bajo-demanda/${f}.js`, import.meta.url), 'utf8'), ctx, { filename: f });

test('iniciales: conserva los números de lista y numera las que se repiten', () => {
    assert.equal(run(`profeIniciales('García López, Ana\\nGil Lara Andrés\\n\\n12 Ñíguez Óscar', ['G. L. A.'])`), 'G. L. A. (2)\nG. L. A. (3)\n12 Ñ. Ó.');
    assert.equal(run(`profeIniciales('M. S. P.')`), 'M. S. P.', 'las que ya son iniciales se quedan igual');
});
test('borrar los datos de alumnos deja el resto del cuadrante como estaba', () => {
    run(`profesorado = { clases: [{ id: 'c1', nombre: '2ºB', color: '#111', dias: [1], horario: [{ dia: 1, ini: '09:00' }], evaluaciones: [{ id: 'e1', nombre: 'examen', max: 10 }], alumnos: [{ id: 'a1', nombre: 'A. B.', observaciones: 'x' }], calificaciones: { e1: { a1: 7 } }, deberes: [{ id: 'd1', titulo: 'pág. 3', entrega: '2027-01-10', entregados: { a1: true } }] }], sesiones: [{ id: 's1', claseId: 'c1', fecha: '2027-01-10', titulo: 'tema 1', hecha: true }], festivos: ['2027-01-06'], curso: { fin: '2027-06-20' } };
        globalThis.antes = JSON.parse(JSON.stringify(profesorado)); profeQuitarDatosAlumnos(profeClase('c1'));`);
    const [a, d] = [run('JSON.stringify(antes)'), run('JSON.stringify(profesorado)')].map(JSON.parse);
    assert.ok(!JSON.stringify(d).includes('a1') && !JSON.stringify(d).includes('A. B.'));
    a.clases[0].alumnos = []; a.clases[0].calificaciones = {}; a.clases[0].deberes[0].entregados = {};
    assert.deepEqual(d, a);
});
