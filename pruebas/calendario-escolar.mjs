// Los .ics y la página de /herramientas/calendario-escolar/: node --test pruebas/calendario-escolar.mjs
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CARPETA, ETAPAS, calendarios, suma, todos } from '../scripts/calendarios-ics.mjs';

const leer = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const cals = calendarios(), pagina = leer(CARPETA + 'index.html');

test('los .ics son los que salen de PROFE_CALENDARIOS (si no, node scripts/calendarios-ics.mjs)', () => {
    for (const { archivo, texto } of todos()) assert.equal(leer(archivo), texto, archivo);
});

test('.ics válidos: CRLF, líneas de 75 octetos, UID distintos y fechas en orden', () => {
    for (const { archivo, texto } of todos()) {
        assert.ok(!/[^\r]\n/.test(texto), archivo);
        for (const l of texto.split('\r\n')) assert.ok(Buffer.byteLength(l) <= 75, l);
        const evs = texto.replace(/\r\n /g, '').split('BEGIN:VEVENT').slice(1);
        const uids = evs.map(e => e.match(/UID:(.*)\r/)[1]);
        assert.equal(new Set(uids).size, uids.length);
        assert.equal(evs.length, (texto.match(/END:VEVENT/g) || []).length);
        for (const e of evs) assert.ok(e.match(/DTSTART;VALUE=DATE:(\d{8})/)[1] < e.match(/DTEND;VALUE=DATE:(\d{8})/)[1], e);
    }
});

// 176 es lo que fija el BOA de 12 de mayo de 2025 para infantil, primaria y ESO. Para bachillerato y FP dice 174 y 173, uno
// menos de los que salen de sus propias fechas de inicio (9 y 10 de septiembre): aquí mandan las fechas.
test('los días de clase cuadran con la resolución', () => {
    const c = cals['zaragoza-2026-27'], sin = new Set();
    for (const [a, b] of c.dias) for (let d = a; d <= b; d = suma(d, 1)) sin.add(d);
    const cuenta = desde => { let n = 0; for (let d = desde; d <= c.fin; d = suma(d, 1)) if (![0, 6].includes(new Date(d + 'T12:00:00Z').getUTCDay()) && !sin.has(d)) n++; return n; };
    assert.deepEqual([cuenta(c.inicio.eso), cuenta(c.inicio.bach), cuenta(c.inicio.fp)], [176, 175, 174]);
});

test('la página lleva las mismas fechas y enlaza los tres archivos', () => {
    const datos = JSON.parse(pagina.match(/<script type="application\/json" id="datos">([\s\S]*?)<\/script>/)[1]);
    const c = cals['zaragoza-2026-27'];
    assert.deepEqual(datos, { inicio: c.inicio, fin: c.fin, dias: c.dias.map(d => [d[0], d[1]]) });
    const filas = [...pagina.matchAll(/<tr data-dia="([\d-]+)\/([\d-]+)">/g)].map(m => [m[1], m[2]]);
    assert.deepEqual(filas, datos.dias);
    for (const [archivo] of Object.values(ETAPAS)) assert.ok(pagina.includes(`href="/${CARPETA}zaragoza-2026-27-${archivo}.ics"`), archivo);
});
