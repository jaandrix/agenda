// Entrar: cuándo se pide el segundo paso y qué se guarda en un ordenador ajeno.
//     node --test pruebas/acceso.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const leer = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const almacen = () => { const m = {}; Object.defineProperties(m, { getItem: { value: k => m[k] ?? null }, setItem: { value: (k, v) => { m[k] = String(v); } }, removeItem: { value: k => { delete m[k]; } }, clear: { value: () => Object.keys(m).forEach(k => delete m[k]) } }); return m; };

test('el código se pide solo con un factor verificado y una sesión de un paso', () => {
    const nucleo = leer('js/nucleo.js');
    const ctx = vm.createContext({ atob });
    vm.runInContext(nucleo.match(/const factorVerificado[\s\S]*?const segundoPasoPendiente = .*\n/)[0] + ';globalThis.falta = segundoPasoPendiente; globalThis.limpio = ' + nucleo.match(/const codigoLimpio = (.*;)/)[1], ctx);
    const jwt = o => 'x.' + Buffer.from(JSON.stringify(o)).toString('base64url') + '.x';
    const f = (status, factor_type = 'totp') => ({ factors: [{ id: 'f', status, factor_type }] });
    assert.equal(ctx.falta({ access_token: jwt({ aal: 'aal1' }), user: f('verified') }), true);
    assert.equal(ctx.falta({ access_token: jwt({ aal: 'aal2' }), user: f('verified') }), false);
    assert.equal(ctx.falta({ access_token: jwt({ aal: 'aal1' }), user: f('unverified') }), false, 'a medias no cuenta');
    assert.equal(ctx.falta({ access_token: jwt({ aal: 'aal1' }), user: {} }), false);
    assert.equal(ctx.falta({ access_token: 'roto', user: f('verified') }), true, 'ante la duda, se pide');
    assert.equal(ctx.falta(null), false);
    assert.equal(ctx.limpio(' 123 456 '), '123456');
});

function navegador(sesion = almacen()) {
    const casa = almacen(), oyentes = {};
    const ctx = { sessionStorage: sesion, setInterval: () => 1, clearInterval() {}, addEventListener: (e, f) => { oyentes[e] = f; }, removeEventListener: e => { delete oyentes[e]; } };
    ctx.window = ctx;
    vm.createContext(ctx);
    Object.defineProperty(ctx, 'localStorage', { configurable: true, enumerable: true, get: () => casa });
    vm.runInContext(leer('app/index.html').match(/<script>\n\s*\/\/ «este no es mi ordenador\.»([\s\S]*?)<\/script>/)[0].replace(/<\/?script>/g, ''), ctx);
    return { ctx, casa, sesion, oyentes };
}
test('ordenador ajeno: lo que se guarda va a la ventana y al quitarlo vuelve a lo de siempre', () => {
    const { ctx, casa, sesion, oyentes } = navegador();
    casa.setItem('de-la-casa', '1');
    ctx.bitacoraAjeno.poner(true);
    vm.runInContext(`localStorage.setItem('sb-x-auth-token', 'y')`, ctx);
    assert.deepEqual(Object.keys(casa), ['de-la-casa']);
    assert.equal(sesion.getItem('sb-x-auth-token'), 'y');
    assert.ok(oyentes.pagehide && oyentes.beforeunload);
    ctx.bitacoraAjeno.poner(false);
    assert.equal(vm.runInContext(`localStorage.getItem('de-la-casa')`, ctx), '1');
    assert.ok(!ctx.bitacoraAjeno.activo() && !oyentes.beforeunload);
});
test('ordenador ajeno: recargar sigue; una ventana reabierta más tarde se vacía', () => {
    const s = almacen(); s.setItem('bitacora-ajeno', Date.now() - 5000); s.setItem('sb-x-auth-token', 'y');
    assert.equal(navegador(s).ctx.bitacoraAjeno.activo(), true); assert.equal(s.getItem('sb-x-auth-token'), 'y');
    s.setItem('bitacora-ajeno', Date.now() - 600000);
    assert.equal(navegador(s).ctx.bitacoraAjeno.activo(), false); assert.equal(Object.keys(s).length, 0);
});
