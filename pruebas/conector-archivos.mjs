// subir_archivo y la letra pequeña de documento: el servidor del conector en Node, con un almacén de mentira.
//     node --test pruebas/conector-archivos.mjs
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const disco = new Map(), cola = [];
const almacen = {
    list: async ruta => { const vistos = new Map(); for (const [k, v] of disco) if (k.startsWith(ruta + '/')) { const [n, ...mas] = k.slice(ruta.length + 1).split('/'); vistos.set(n, mas.length ? { name: n, id: null } : { name: n, id: 'x', metadata: { size: v.falso || v.length } }); } return { data: [...vistos.values()], error: null }; },
    upload: async (ruta, b, o) => { if (disco.has(ruta) && !o.upsert) return { error: { message: 'existe' } }; disco.set(ruta, b); return { error: null }; },
    download: async ruta => disco.has(ruta) ? { data: { arrayBuffer: async () => disco.get(ruta).slice().buffer }, error: null } : { data: null, error: {} },
    remove: async rutas => { rutas.forEach(r => disco.delete(r)); return { error: null }; },
    createSignedUploadUrl: async ruta => ({ data: { signedUrl: 'https://almacen.test/' + ruta + '?token=t' }, error: null }),
};
globalThis.__sbA = { storage: { from: () => almacen }, from: () => { const q = { select: () => q, eq: () => q, order: async () => ({ data: [] }), maybeSingle: async () => ({ data: { data: {} } }), insert: async f => { cola.push(f.op); return { error: null }; } }; return q; } };
const ruta = join(mkdtempSync(join(tmpdir(), 'bitacora-arch-')), 'index.ts');
writeFileSync(ruta, `const createClient = () => globalThis.__sbA; const buscarActivo = async () => [], preciosDePosiciones = async () => ({});
globalThis.Deno = { env: { get: () => 'x' }, serve: () => {} };
` + readFileSync(new URL('../supabase/functions/bitacora-mcp/index.ts', import.meta.url), 'utf8').replace(/^import .*$/gm, '') + '\nexport { llamar };\n');
const { llamar } = await import(pathToFileURL(ruta).href);
const U = 'usuario-1', sube = (a, escribe = true) => llamar(U, 'subir_archivo', a, escribe);
const rutas = () => [...disco.keys()], texto = r => new TextDecoder().decode(disco.get(r)), id = t => t.match(/subida "([^"]+)"/)[1];
beforeEach(() => { disco.clear(); cola.length = 0; });

test('una presentación va entera a los HTML de Documentos y cuenta sus diapositivas', async () => {
    const r = await sube({ nombre: 'Presentación de Ética.html', contenido: '<!-- <section class="diapositiva"> --><section class="diapositiva">uno</section>\n<section id="b" class=\'oscura diapositiva\'>dos</section>' });
    assert.equal(rutas().length, 1);
    assert.match(rutas()[0], /^usuario-1\/viewer\/\d{13}_Presentacion_de_Etica\.html$/);
    assert.match(r, /2 diapositivas/); assert.match(r, /appbitacora\.es\/p/); assert.equal(cola.length, 0);
});
test('por partes: no aparece hasta que están todas, en orden y sin restos', async () => {
    const s = id(await sube({ nombre: 'a.md', contenido: 'uno ', partes: 3 }));
    assert.match(await sube({ subida: s, parte: 3, contenido: 'tres' }), /Faltan: 2/);
    assert.ok(rutas().every(r => r.includes('/subidas/')));
    assert.match(await sube({ subida: s, parte: 2, contenido: 'dós ' }), /Guardado en Documentos/);
    assert.equal(rutas().length, 1); assert.equal(texto(rutas()[0]), 'uno dós tres');
    await assert.rejects(sube({ subida: s, parte: 1, contenido: 'x' }), /no existe/);
});
test('con enlace: solo se da por guardado si ha llegado y es lo que dice ser', async () => {
    const r = await sube({ nombre: 'contrato.pdf', enlace: true }), s = id(r), donde = `${U}/subidas/${s}/entero`;
    assert.match(r, /curl -X PUT/);
    await assert.rejects(sube({ subida: s, terminado: true }), /no ha llegado/);
    disco.set(donde, new TextEncoder().encode('<html>no soy un pdf'));
    await assert.rejects(sube({ subida: s, terminado: true }), /no es un archivo \.pdf/);
    disco.set(donde, new TextEncoder().encode('%PDF-1.7 bien'));
    assert.match(await sube({ subida: s, terminado: true }), /Guardado/);
    assert.match(rutas().join(), /^usuario-1\/\d{13}_contrato\.pdf$/);
});
test('ni rutas raras, ni otras extensiones, ni otra cuenta, ni solo lectura, ni sin sitio', async () => {
    await sube({ nombre: '../../otro/viewer/..x.html', contenido: 'a' });
    assert.match(rutas()[0], /^usuario-1\/viewer\/\d{13}_x\.html$/);
    for (const nombre of ['malo.exe', 'sin', '', 'a.zip']) await assert.rejects(sube({ nombre, contenido: 'a' }), /extensiones/);
    for (const subida of ['../usuario-2', 'abcdefgh-' + 'a'.repeat(32), 'x/../../y']) await assert.rejects(sube({ subida, parte: 1, contenido: 'a' }), /no existe/);
    await assert.rejects(sube({ nombre: 'a.txt', contenido: 'a' }, false), /solo lectura/);
    await assert.rejects(sube({ nombre: 'a.txt' }), /Falta el contenido/);
    await assert.rejects(sube({ nombre: 'a.png', contenido: '¿¿', base64: true }), /base64/);
    disco.set(`${U}/1_grande.pdf`, { falso: 400 * 1024 * 1024 });
    await assert.rejects(sube({ nombre: 'a.txt', contenido: 'a' }), /lleno/);
});
test('lo que quedó a medias hace días se limpia al empezar otra subida', async () => {
    const vieja = `${(Date.now() - 3 * 864e5).toString(36)}-${'a'.repeat(32)}`;
    disco.set(`${U}/subidas/${vieja}/p01`, new Uint8Array(3));
    await sube({ nombre: 'a.txt', contenido: 'a', partes: 2 });
    assert.ok(!rutas().some(r => r.includes(vieja)));
});
test('la letra pequeña: sin la frase del documento, el plazo no entra', async () => {
    const r = await llamar(U, 'documento', { titulo: 'Alquiler', tipo: 'contrato', archivo: '1700000000000_alquiler.pdf', plazos: [
        { que: 'Avisar para que no se renueve', fecha: '2027-06-01', cita: 'con treinta días de antelación', pagina: 3 }, { que: 'Inventado', fecha: '2027-01-01' }, { que: 'Permanencia', fecha: 'en un año', cita: 'permanencia de doce meses' }] });
    const { datos } = cola[0];
    assert.equal(datos.plazos.length, 2); assert.equal(datos.plazos[1].fecha, ''); assert.equal(datos.archivo, '1700000000000_alquiler.pdf');
    assert.match(r, /1 sin frase/); assert.match(r, /no los apuntes tú/);
});
