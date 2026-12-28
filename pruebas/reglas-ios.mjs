// Las reglas de la web que la app nativa calcula también en Swift: los eventos que se repiten y sus avisos. Los casos salen
// de js/ y ReglasWebTests.swift comprueba que Swift da lo mismo con ios/BitacoraApp/BitacoraNativeTests/CasosReglas.json.
// Datos inventados.
//     node --test pruebas/reglas-ios.mjs            comprueba que el archivo está al día
//     node pruebas/reglas-ios.mjs --escribir        lo vuelve a sacar si cambia una regla en la web
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { readFileSync, writeFileSync } from 'node:fs';
import { cargarApp } from './finanzas.mjs';

process.env.TZ = 'Europe/Madrid';
const HOY = '2026-12-28';
const { ctx, run } = cargarApp();
ctx.__ahora = new Date(`${HOY}T12:00:00`).getTime();
run(`{
    const Real = Date;
    Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(__ahora); } static now() { return __ahora; } };
}`);
const deApp = (codigo, dato) => { ctx.__d = JSON.stringify(dato ?? null); return JSON.parse(run(`(() => { const d = JSON.parse(__d); return JSON.stringify(${codigo}) ?? 'null'; })()`)); };

const ev = (id, date, repite, mas = {}) => ({ id, type: 'event', title: id, date, repite, ...mas });
const SERIES = [
    ev('diaria', '2026-12-30', { cada: 'dia', hasta: '2027-01-02' }),
    ev('lmx', '2026-12-28', { cada: 'semana', dias: [1, 3], salvo: ['2027-01-04'] }),
    ev('sinDias', '2026-12-29', { cada: 'semana' }),
    ev('finde', '2026-12-27', { cada: 'semana', dias: [0, 6] }),
    ev('todos', '2026-12-27', { cada: 'semana', dias: [0, 1, 2, 3, 4, 5, 6] }),
    ev('mes31', '2026-10-31', { cada: 'mes' }),
    ev('mes31corrida', '2027-02-28', { cada: 'mes', ancla: '2027-01-31' }),
    ev('mes30', '2026-11-30', { cada: 'mes', hasta: '2027-04-30' }),
    ev('bisiesto', '2024-02-29', { cada: 'anio' }),
    ev('anual', '2026-03-15', { cada: 'anio', salvo: ['2027-03-15'] }),
    ev('acabada', '2026-11-02', { cada: 'semana', hasta: '2026-11-30' }),
    ev('ultimoDia', '2027-01-02', { cada: 'dia', hasta: '2027-01-02' }),
    ev('cambioDeHora', '2027-03-27', { cada: 'dia', hasta: '2027-03-29' }),
    ev('rara', '2026-03-15', { cada: 'quincena' }),
];
const AVISOS = [{}, { sinAviso: true }, { avisos: [] }, { avisos: [1440, 0, 60, 60] }, { avisos: [10080, 10] }, { avisos: [-5, 20000] }, { avisos: ['30'] }, { avisos: [15], sinAviso: true }];

export function casos() {
    const c = { hoy: HOY };
    c.series = SERIES.map(e => ({
        e, texto: e.repite.cada === 'quincena' ? '' : deApp('repiteTexto(d)', e),
        dias: deApp(`repiteEntre(d, '2026-12-01', '2028-03-01', 900).map(x => ({ id: x.id, date: x.date }))`, e),
        enLista: deApp('eventoEnLista(d).date', e),
        // Soltar su primer día y el siguiente, que son los dos caminos de serieSoltarDia.
        soltar: [e.date, deApp(`repiteEntre(d, servMasDias(d.date, 1), '', 1)[0]?.date || null`, e)].filter(Boolean).map(fecha => ({
            fecha, queda: deApp(`(() => { entries = [d.e]; serieSoltarDia(d.e.id, d.fecha); return entries; })()`, { e, fecha }),
        })),
    }));
    c.avisos = AVISOS.map(e => ({ e, minutos: deApp('avisosDeEvento(d)', e) }));
    return c;
}

const ARCHIVO = new URL('../ios/BitacoraApp/BitacoraNativeTests/CasosReglas.json', import.meta.url);
const texto = () => JSON.stringify(casos(), null, 1) + '\n';
if (process.argv.includes('--escribir')) writeFileSync(ARCHIVO, texto());
else test('CasosReglas.json es lo que calcula la web (si no: node pruebas/reglas-ios.mjs --escribir)', () => {
    assert.deepEqual(JSON.parse(readFileSync(ARCHIVO, 'utf8')), JSON.parse(texto()));
});
