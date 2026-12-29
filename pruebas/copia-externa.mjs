// La copia semanal cifrada: lo que cifra el servidor lo abre el script de casa, y solo con la clave buena.
import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { createHash, generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import vm from 'node:vm';
import { cifrarCopia, huellaCopia } from '../supabase/functions/copia-externa/cifrar.ts';
import { abrirCopia } from '../scripts/copia/abrir.mjs';

const par = () => { const k = generateKeyPairSync('rsa', { modulusLength: 2048 }); return { pub: k.publicKey.export({ type: 'spki', format: 'der' }).toString('base64'), pem: k.privateKey.export({ type: 'pkcs8', format: 'pem' }) }; };
const datos = { entries: Array.from({ length: 9000 }, (_, i) => ({ id: 'e' + i, title: `Cena nº ${i} con Íñigo 🎸 ${Math.sin(i)}` })), notes: [{ content: 'ñandú secreto' }] };
const k = par(), copia = await cifrarCopia(datos, k.pub, '2026-12-28');

test('se cifra y se vuelve a abrir igual', () => assert.deepEqual(abrirCopia(copia, k.pem), datos));
test('no se lee nada sin la clave, ni con otra', () => {
    assert.ok(!/secreto|Cena/.test(copia));
    assert.throws(() => abrirCopia(copia, par().pem));
});
test('una copia tocada no se abre', () => {
    const c = JSON.parse(copia);
    assert.throws(() => abrirCopia(JSON.stringify({ ...c, fecha: '2026-12-21' }), k.pem));
    assert.throws(() => abrirCopia(JSON.stringify({ ...c, datos: c.datos.replace(/^..../, x => x === 'AAAA' ? 'BBBB' : 'AAAA') }), k.pem));
});

// Un Google de mentira para probar el script de Drive.
function google(token) {
    const archivos = [], props = {}; let reloj = 0;
    const carpeta = { getId: () => 'c', isTrashed: () => false, getFiles: () => { const l = archivos.filter(a => !a.fuera); return { hasNext: () => l.length > 0, next: () => l.shift() }; },
        createFile: (n, t) => { const a = { t, fuera: false, cuando: ++reloj, getName: () => n, getDateCreated: () => a.cuando, setTrashed: v => { a.fuera = v; }, getBlob: () => ({ getDataAsString: () => t }) }; archivos.push(a); return a; } };
    const c = vm.createContext({ PropertiesService: { getScriptProperties: () => ({ getProperty: x => props[x], setProperty: (x, v) => { props[x] = v; } }) }, DriveApp: { getFolderById: () => carpeta, createFolder: () => carpeta },
        ContentService: { MimeType: {}, createTextOutput: t => ({ setMimeType: () => t }) }, Utilities: { DigestAlgorithm: {}, Charset: {}, computeDigest: (_, t) => [...createHash('sha256').update(t).digest()].map(b => b > 127 ? b - 256 : b) } });
    vm.runInContext(readFileSync(new URL('../scripts/copia/drive.gs', import.meta.url), 'utf8').replace('PON_AQUI_EL_TOKEN', token), c);
    return { archivos, mandar: p => JSON.parse(c.doPost({ postData: { contents: JSON.stringify(p) } })) };
}
test('Drive guarda la copia, devuelve su huella y se queda con doce', async () => {
    const token = 'a'.repeat(64), g = google(token);
    for (let i = 0; i < 14; i++) assert.equal(g.mandar({ token, fecha: `2026-12-${10 + i}`, contenido: copia }).huella, await huellaCopia(copia));
    assert.equal(g.archivos.filter(a => !a.fuera).length, 12);
    assert.ok(g.archivos[0].fuera && !g.archivos[13].fuera);
});
test('Drive no guarda nada sin el token o si no es una copia', () => {
    const token = 'a'.repeat(64), g = google(token), sin = google('PON_AQUI_EL_TOKEN');
    assert.ok(g.mandar({ token: 'x', fecha: '2026-12-28', contenido: copia }).error);
    assert.ok(g.mandar({ token, fecha: '2026-12-28', contenido: '{"entries":[]}' }).error);
    assert.ok(sin.mandar({ token: 'PON_AQUI_EL_TOKEN', fecha: '2026-12-28', contenido: copia }).error);
    assert.equal(g.archivos.length + sin.archivos.length, 0);
});
test('preparar crea la clave fuera del repositorio y no la pisa', () => {
    const d = mkdtempSync(join(tmpdir(), 'copia-')), guion = new URL('../scripts/copia/preparar.mjs', import.meta.url), correr = a => execFileSync(process.execPath, [guion.pathname.replace(/^\/([a-z]:)/i, '$1'), a], { encoding: 'utf8', stdio: 'pipe' });
    try {
        correr(d);
        assert.deepEqual(readdirSync(d).sort(), ['ajustes.json', 'clave-privada-bitacora.pem', 'script-para-google.txt']);
        assert.ok(readFileSync(join(d, 'script-para-google.txt'), 'utf8').includes(JSON.parse(readFileSync(join(d, 'ajustes.json'), 'utf8')).token));
        assert.throws(() => correr(d));
        assert.throws(() => correr(decodeURIComponent(new URL('.', import.meta.url).pathname.replace(/^\/([a-z]:)/i, '$1'))));
    } finally { rmSync(d, { recursive: true, force: true }); }
});
