// La página /herramientas/extracto/ con el importador de la app: node --test pruebas/extracto.mjs
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const leer = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const html = leer('herramientas/extracto/index.html');
const ctx = { console, TextDecoder, setTimeout, clearTimeout, setInterval, addEventListener() {}, document: { addEventListener() {}, getElementById: () => null }, localStorage: { getItem: () => null, setItem() { throw Error('no debe guardar'); } }, navigator: {}, location: {} };
ctx.window = ctx;
vm.createContext(ctx);
// Los mismos scripts que carga la página y en su orden: si el importador pasa a necesitar otro, falla aquí.
for (const [, f] of html.matchAll(/<script defer src="\/([^"?]+)/g)) vm.runInContext(leer(f), ctx, { filename: f });
const resumir = datos => { ctx.datos = datos; return JSON.parse(vm.runInContext('JSON.stringify(resumirExtracto(financeProPrepararImport(datos)))', ctx)); };
const suma = l => Math.round(l.reduce((a, x) => a + (x.total ?? x.gastado), 0) * 100) / 100;

test('la página no puede enviar nada: CSP cerrada y sin contador', () => {
    const csp = html.match(/Content-Security-Policy" content="([^"]+)"/)[1];
    for (const d of ["default-src 'none'", "connect-src 'none'", "form-action 'none'", "script-src 'self'", "img-src 'self'", "base-uri 'none'"]) assert.ok(csp.split('; ').includes(d), d);
    assert.ok(html.indexOf('Content-Security-Policy') < html.search(/<(link|script|style)\b/), 'la CSP va antes de cargar nada');
    assert.ok(!/goatcounter|src="https?:|<form/i.test(html));
    assert.ok(!/fetch\(|sendBeacon|XMLHttp|WebSocket|localStorage|sessionStorage|indexedDB|location\s*[.=]|window\.open/.test(leer('herramientas/extracto/extracto.js')));
});

for (const f of ['revolut-1.csv', 'revolut-2.csv', 'revolut-3.csv', 'ibercaja-1.json']) test(`${f}: lo que entra menos lo que sale es lo que se mueve en el extracto`, () => {
    const datos = f.endsWith('.json') ? JSON.parse(leer('pruebas/extractos/' + f)) : leer('pruebas/extractos/' + f);
    const r = resumir(datos);
    ctx.datos = datos;
    const neto = vm.runInContext(`(() => { const i = financeProPrepararImport(datos), k = i.mapping.hasHeader ? i.rows[0].indexOf('Fee') : -1; return financeProFilasDelExtracto(i).filter(f => !f.fuera && f.date && Number.isFinite(f.val)).reduce((a, f) => a + f.val - (k >= 0 && f.estado !== 'pendiente' ? Math.abs(Number(i.rows[f.fila + 1][k])) || 0 : 0), 0); })()`, ctx);
    assert.ok(Math.abs(r.ingresado - r.gastado - r.movido - neto) < 0.011, `${r.ingresado} - ${r.gastado} - ${r.movido} no es ${neto}`);
    assert.ok(r.gastado > 0 && Math.abs(suma(r.categorias) - r.gastado) < 0.02 && Math.abs(suma(r.meses) - r.gastado) < 0.02);
});

test('el ejemplo: categorías, comercios repetidos y transferencias aparte', () => {
    const r = resumir(vm.runInContext('extractoDeEjemplo()', ctx));
    assert.deepEqual([r.desde, r.hasta, r.meses.length, r.movido, r.ingresado], ['2026-09-01', '2026-11-26', 3, 45, 3720]);
    const cat = Object.fromEntries(r.categorias.map(c => [c.nombre, c.total]));
    assert.equal(cat['Vivienda'], 1260);
    assert.ok(cat['Comida y bebida'] > 400 && cat['Salud'] === 29.4 && !cat['Sin clasificar'], JSON.stringify(cat));
    assert.equal(r.comercios.find(c => c.nombre === 'Mercadona').veces, 6);
});

test('otra moneda no se suma y lo anulado no cuenta', () => {
    const r = resumir('Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance\nCard Payment,Current,2026-01-02 10:00:00,2026-01-03 10:00:00,Zara,-20.00,0.50,EUR,COMPLETED,79.50\nCard Payment,Current,2026-01-04 10:00:00,2026-01-05 10:00:00,Lidl 0123,-10.00,0.00,EUR,COMPLETED,69.50\nCard Payment,Current,2026-01-05 10:00:00,,Lidl 0456,-5.00,0.00,EUR,REVERTED,\nCard Payment,Current,2026-01-06 10:00:00,2026-01-06 10:00:00,Shop,-7.00,0.00,GBP,COMPLETED,10.00');
    assert.deepEqual([r.gastado, r.fuera, r.otraMoneda, r.moneda, r.compras], [30.5, 1, 1, 'EUR', 2]);
});
