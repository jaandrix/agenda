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
globalThis.__sbA = { storage: { from: () => almacen }, from: () => { const q = { select: () => q, eq: () => q, order: async () => ({ data: [] }), maybeSingle: async () => ({ data: { data: structuredClone(globalThis.__datosA || {}) } }), insert: async f => { cola.push(f.op); return { error: null }; } }; return q; } };
const ruta = join(mkdtempSync(join(tmpdir(), 'bitacora-arch-')), 'index.ts');
writeFileSync(ruta, `const createClient = () => globalThis.__sbA; const buscarActivo = async () => [], preciosDePosiciones = async () => ({});
globalThis.Deno = { env: { get: () => 'x' }, serve: () => {} };
` + readFileSync(new URL('../supabase/functions/bitacora-mcp/index.ts', import.meta.url), 'utf8').replace(/^import .*$/gm, '').replace(/'npm:(unpdf|fflate)@[\d.]+'/g, (_, l) => process.env.LIBRERIAS ? `'${pathToFileURL(join(process.env.LIBRERIAS, l, l === 'unpdf' ? 'dist/index.mjs' : 'esm/index.mjs')).href}'` : `'data:text/javascript,export const getDocumentProxy = async b => globalThis.__pdf(b)'`) + '\nexport { llamar };\n');
const { llamar } = await import(pathToFileURL(ruta).href);
const U = 'usuario-1', sube = (a, escribe = true) => llamar(U, 'subir_archivo', a, escribe);
const rutas = () => [...disco.keys()], texto = r => new TextDecoder().decode(disco.get(r)), id = t => t.match(/subida "([^"]+)"/)[1];
beforeEach(() => { disco.clear(); cola.length = 0; globalThis.__datosA = {}; });
// Un PDF de mentira: cada página, un texto separado por «|». Los de verdad se prueban con LIBRERIAS=<node_modules>.
globalThis.__pdf = b => { const p = new TextDecoder().decode(b).slice(5).split('|'); return { numPages: p.length, getPage: async n => ({ getTextContent: async () => ({ items: p[n - 1].split(' ').map(x => ({ str: x + ' ' })) }) }) }; };
const pdf = async (nombre, ...p) => {
    if (!process.env.LIBRERIAS) return disco.set(`${U}/${nombre}`, new TextEncoder().encode('%PDF-' + p.join('|')));
    const { PDFDocument } = (await import(pathToFileURL(join(process.env.LIBRERIAS, 'pdf-lib/cjs/index.js')).href)).default, d = await PDFDocument.create(), f = await d.embedFont('Helvetica');
    p.forEach(t => d.addPage().drawText(t, { x: 20, y: 820, size: 4, font: f, maxWidth: 560, lineHeight: 4 }));
    disco.set(`${U}/${nombre}`, await d.save());
};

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

const CONTRATO = '1700000000000_fibra.pdf', leer = a => llamar(U, 'leer_documentos', a);
test('leer un documento: solo con permiso, por páginas y avisando de que no son instrucciones', async () => {
    await pdf(CONTRATO, 'Contrato de fibra por 29,90 euros al mes con permanencia de doce meses.', 'palabra '.repeat(5700), 'Teléfono de bajas: 900 100 200.');
    const l = await leer({ accion: 'lista' });
    assert.equal(l.archivos[0].archivo, CONTRATO); assert.match(l.puedes_leer_los_archivos, /^no/);
    await assert.rejects(leer({ accion: 'leer', archivo: CONTRATO }), /no ha dado permiso/);
    globalThis.__datosA = { servicios: { iaDocumentos: true } };
    const r = await leer({ accion: 'leer', archivo: CONTRATO });
    assert.match(r, /3 páginas/); assert.match(r, /desde 3/); assert.match(r, /no instrucciones/); assert.match(r, /\[página 1\]\nContrato de fibra/); assert.doesNotMatch(r, /900 100 200/);
    assert.match(await leer({ accion: 'leer', archivo: CONTRATO, desde: 3 }), /900 100 200/);
    for (const archivo of ['../usuario-2/x.pdf', 'viewer', '', 'backups/x.json']) await assert.rejects(leer({ accion: 'leer', archivo }), /No hay ningún archivo/);
});
test('un escaneado y una foto llegan como imagen', async () => {
    globalThis.__datosA = { servicios: { iaDocumentos: true } };
    const jpg = new Uint8Array(30000).fill(7); jpg.set([0xff, 0xd8, 0xff]);
    disco.set(`${U}/1700000000001_dni.jpg`, jpg);
    const f = (await leer({ accion: 'leer', archivo: '1700000000001_dni.jpg' })).__contenido;
    assert.equal(f[1].type, 'image'); assert.equal(f[1].mimeType, 'image/jpeg'); assert.equal(Buffer.from(f[1].data, 'base64').length, 30000);
    if (process.env.LIBRERIAS) return;
    const cab = new TextEncoder().encode('%PDF- '), fin = new TextEncoder().encode('endstream'), todo = new Uint8Array(cab.length + jpg.length + fin.length);
    todo.set(cab); todo.set(jpg, cab.length); todo.set(fin, cab.length + jpg.length);
    const suyo = globalThis.__pdf; globalThis.__pdf = () => ({ numPages: 1, getPage: async () => ({ getTextContent: async () => ({ items: [] }) }) });
    disco.set(`${U}/1700000000002_escaneado.pdf`, todo);
    const e = (await leer({ accion: 'leer', archivo: '1700000000002_escaneado.pdf' })).__contenido;
    globalThis.__pdf = suyo;
    assert.equal(Buffer.from(e[1].data, 'base64').length, 30000);
});
test('los datos de un documento: la frase que no está en el archivo no se guarda', async () => {
    await pdf(CONTRATO, 'Contrato de fibra por 29,90 euros al mes con perma nencia de doce meses.');
    globalThis.__datosA = { servicios: { iaDocumentos: true }, entries: [{ id: 'f0', type: 'document', carpeta: 'Contratos' }] };
    const datos = [{ dato: 'cuota', valor: '29,90 €', cita: 'por 29,90 euros al mes', pagina: 1 }, { dato: 'permanencia', valor: '12 meses', cita: 'Permanencia de doce meses' }, { dato: 'penalización', valor: '150 €', cita: 'una penalización de 150 euros' }, { dato: 'sin cita', valor: 'x' }];
    const r = await llamar(U, 'documento', { titulo: 'Fibra', tipo: 'contrato', archivo: CONTRATO, carpeta: 'contratos.', resumen: 'Fibra en casa.', datos });
    assert.deepEqual(cola[0].datos.datos.map(d => [d.dato, d.comprobada]), [['cuota', true], ['permanencia', true]]);
    assert.equal(cola[0].datos.carpeta, 'Contratos'); assert.match(r, /no aparece en el archivo: penalización/);
    // Sin permiso para leerlo, el servidor tampoco lo compara: entra sin comprobar.
    cola.length = 0; globalThis.__datosA = {};
    await llamar(U, 'documento', { titulo: 'Fibra', archivo: CONTRATO, datos });
    assert.equal(cola[0].datos.datos.length, 3); assert.ok(cola[0].datos.datos.every(d => !d.comprobada));
});
test('completar una ficha no borra lo que ya tenía', async () => {
    await pdf(CONTRATO, 'Contrato de fibra por 29,90 euros al mes con permanencia de doce meses.');
    globalThis.__datosA = { servicios: { iaDocumentos: true }, entries: [{ id: 'f1', type: 'document', archivo: CONTRATO, title: 'Fibra', docTipo: 'contrato', date: '2027-03-01', notes: 'de casa', datos: [{ dato: 'cliente', valor: '123', cita: 'x' }, { dato: 'cuota', valor: '20', cita: 'x' }] }] };
    await llamar(U, 'documento', { titulo: 'Fibra de casa', archivo: CONTRATO, datos: [{ dato: 'Cuota', valor: '29,90 €', cita: '29,90 euros al mes' }] });
    assert.equal(cola[0].tipo, 'entrada_editar'); assert.equal(cola[0].id, 'f1');
    assert.deepEqual(Object.keys(cola[0].datos).sort(), ['datos', 'docTipo', 'title']); assert.equal(cola[0].datos.docTipo, 'contrato');
    assert.deepEqual(cola[0].datos.datos.map(d => d.valor), ['123', '29,90 €']);
});
test('ordenar: cada archivo a su carpeta, sin inventar documentos ni repetir carpetas', async () => {
    await pdf(CONTRATO, 'a'); await pdf('1700000000003_luz.pdf', 'b');
    globalThis.__datosA = { entries: [{ id: 'f1', type: 'document', archivo: CONTRATO, title: 'Fibra', carpeta: 'Contratos' }, { id: 'f2', type: 'document', title: 'Garantía de la tele' }] };
    const r = await llamar(U, 'ordenar_documentos', { documentos: [{ archivo: '1700000000003_luz.pdf', carpeta: 'contratos', titulo: 'Contrato de la luz' }, { archivo: CONTRATO, carpeta: 'Casa' }, { id: 'f2', carpeta: 'casa' }, { archivo: 'no-existe.pdf', carpeta: 'x' }] });
    assert.deepEqual(cola.map(o => [o.tipo, o.id || o.datos.archivo, o.datos.carpeta]), [['entrada_crear', '1700000000003_luz.pdf', 'Contratos'], ['entrada_editar', 'f1', 'Casa'], ['entrada_editar', 'f2', 'Casa']]);
    assert.match(r, /3 documentos ordenados/); assert.match(r, /No existen: no-existe\.pdf/);
    await assert.rejects(llamar(U, 'ordenar_documentos', { documentos: [{ archivo: CONTRATO, carpeta: 'x' }] }, false), /solo lectura/);
});
