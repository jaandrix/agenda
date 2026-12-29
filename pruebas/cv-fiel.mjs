// Un CV adaptado que no inventa: el servidor del conector deja fuera lo que no sale del perfil.
//     node --test pruebas/cv-fiel.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ruta = join(mkdtempSync(join(tmpdir(), 'bitacora-cv-')), 'index.ts');
writeFileSync(ruta, `const createClient = () => ({}); const buscarActivo = async () => [], preciosDePosiciones = async () => ({});
globalThis.Deno = { env: { get: () => 'x' }, serve: () => {} };
` + readFileSync(new URL('../supabase/functions/bitacora-mcp/index.ts', import.meta.url), 'utf8').replace(/^import .*$/gm, '') + '\nexport { cvFiel };\n');
const { cvFiel } = await import(pathToFileURL(ruta).href);
const data = { perfilLaboral: { nombre: 'A', habilidades: ['Excel', 'Atención al cliente', 'C++'] }, entries: [{ id: 'w1', type: 'work', title: 'Dependiente', cvFunciones: 'Atendí a clientes en caja.\nRepuse 300 productos al día.', cvAprendido: 'Formé a dos compañeros nuevos.' }] };
const cv = x => cvFiel(x, data), con = frases => cv({ empleos: [{ id: 'w1', frases }] });

test('una frase adaptada se guarda con la suya, en su sitio', () => {
    const r = con([{ texto: 'Atención directa al público y cobro', original: 'Atendí a clientes en caja' }, { texto: 'Formación de personal nuevo', original: 'formé a dos compañeros nuevos.' }]);
    assert.deepEqual(r.fuera, []);
    assert.equal(r.cv.empleos[0].funciones, 'Atención directa al público y cobro'); assert.equal(r.cv.empleos[0].logros, 'Formación de personal nuevo');
    assert.equal(r.cv.empleos[0].frases[0].original, 'Atendí a clientes en caja.');
});
test('fuera lo que no tiene origen, un origen inventado o una cifra nueva', () => {
    const r = con([{ texto: 'Dirigí un equipo' }, { texto: 'Dirigí un equipo', original: 'Dirigí un equipo de ventas' }, { texto: 'Repuse 500 productos al día', original: 'Repuse 300 productos al día.' }, { texto: 'Reposición de 300 productos diarios', original: 'Repuse 300 productos al día.' }, { texto: 'x', original: 'a' }]);
    assert.equal(r.cv.empleos[0].frases.length, 1); assert.equal(r.fuera.length, 4);
});
test('si no queda ninguna, el empleo va como está en el perfil', () => {
    assert.deepEqual(con([{ texto: 'Inventado', original: 'nada' }]).cv.empleos, []);
    assert.deepEqual(cv({ empleos: [{ id: 'w9', frases: [] }] }).cv.empleos, []);
});
test('la forma antigua solo vale si repite lo que ya dice', () => {
    const r = cv({ empleos: [{ id: 'w1', funciones: 'Atendí a clientes en caja.\nLideré la tienda.' }] });
    assert.equal(r.cv.empleos[0].funciones, 'Atendí a clientes en caja.'); assert.equal(r.fuera.length, 1);
});
test('habilidades y resumen, solo con lo que hay', () => {
    const r = cv({ habilidades: ['excel', 'Python', 'C++', 'Atención al cliente'], resumen: 'Con 12 años de experiencia', titular: 'Dependiente' });
    assert.deepEqual(r.cv.habilidades, ['excel', 'C++', 'Atención al cliente']);
    assert.equal(r.cv.resumen, ''); assert.equal(r.cv.titular, 'Dependiente'); assert.equal(r.fuera.length, 2);
    assert.doesNotThrow(() => cvFiel({ empleos: 'x', habilidades: null }, {}));
});
