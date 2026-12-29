// Los enlaces del conector: caducan al año (con aviso y renovación) y los de solo lectura no pueden cambiar nada.
//     node --test pruebas/conector-enlaces.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { cargarApp } from './finanzas.mjs';

const TOKEN = 'a1'.repeat(24), HASH = createHash('sha256').update(TOKEN).digest('hex');
const DIA = 86400000, enDias = n => new Date(Date.now() + n * DIA).toISOString();
const fake = { fila: null, cola: [] };
let servir;
const srv = await (async () => {
    const consulta = tabla => {
        const q = {
            select: () => q, eq: () => q, update: () => q, order: async () => ({ data: [] }), then: f => Promise.resolve({ error: null }).then(f),
            maybeSingle: async () => ({ data: tabla === 'conector_tokens' ? fake.fila : { data: { entries: [{ id: 'ev', type: 'event', title: 'Cena', date: '2027-01-10' }] } } }),
            insert: async f => { fake.cola.push(f); return { error: null }; },
        };
        return q;
    };
    globalThis.__sb = { from: consulta, rpc: async n => ({ data: n === 'tiene_acceso' ? true : null, error: null }) };
    globalThis.__servir = f => { servir = f; };
    const ruta = join(mkdtempSync(join(tmpdir(), 'bitacora-mcp-')), 'index.ts');
    writeFileSync(ruta, `const createClient = () => globalThis.__sb;
const buscarActivo = async () => [], preciosDePosiciones = async () => ({});
globalThis.Deno = { env: { get: () => 'x' }, serve: f => globalThis.__servir(f) };
` + readFileSync(new URL('../supabase/functions/bitacora-mcp/index.ts', import.meta.url), 'utf8').replace(/^import .*$/gm, '') + '\nexport { HERRAMIENTAS, faltaPermiso };\n');
    return import(pathToFileURL(ruta).href);
})();
const pedir = async (method, params = {}) => {
    const r = await servir(new Request('https://x.es/bitacora-mcp/' + TOKEN, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }));
    return { status: r.status, ...(await r.json()) };
};
const enlace = (mas = {}) => { fake.cola = []; fake.fila = { user_id: 'u', nombre: 'claude', permisos: ['leer', 'anadir', 'editar', 'dinero'], limite_minuto: 100000, limite_altas_dia: 100000, ...mas }; };

test('un enlace caducado no entra y dice cómo renovarlo; uno sin fecha sigue valiendo', async () => {
    enlace({ caduca: enDias(-1) });
    const r = await pedir('initialize');
    assert.equal(r.status, 401); assert.match(r.error.message, /caducado.*renovar un año/i);
    enlace();
    assert.equal((await pedir('initialize')).status, 200, 'sin la columna no caduca');
    enlace({ caduca: null });
    assert.equal((await pedir('tools/list')).status, 200);
});
test('avisa a la IA solo cuando quedan 30 días o menos', async () => {
    enlace({ caduca: enDias(12) });
    assert.match((await pedir('initialize')).result.instructions, /caduca el \d+ de \w+ de \d{4}/);
    enlace({ caduca: enDias(200) });
    assert.doesNotMatch((await pedir('initialize')).result.instructions, /Este enlace caduca/);
});
test('los enlaces de Siri, correo y BiblioTec siguen sin valer aquí', async () => {
    for (const nombre of ['siri', 'correo', 'bibliotec']) { enlace({ nombre }); assert.equal((await pedir('tools/list')).status, 401, nombre); }
});

const LECTURA = { permisos: ['leer', 'dinero'] };
test('solo lectura: no se ofrece ninguna herramienta ni acción que cambie algo', async () => {
    enlace();
    const todas = (await pedir('tools/list')).result.tools;
    enlace(LECTURA);
    const { tools } = (await pedir('tools/list')).result;
    assert.ok(tools.length > 5 && tools.length < todas.length);
    for (const h of tools) for (const accion of h.inputSchema?.properties?.accion?.enum || [undefined])
        assert.ok(!srv.faltaPermiso(LECTURA.permisos, h.name, accion ? { accion } : {}), `${h.name} ${accion}`);
    for (const n of ['crear_evento', 'editar_evento', 'borrar', 'registrar_movimiento', 'importar_extracto', 'posicion', 'anotar']) assert.ok(!tools.some(h => h.name === n), n);
    for (const n of ['agenda', 'buscar', 'finanzas', 'movimientos']) assert.ok(tools.some(h => h.name === n), n);
    assert.match((await pedir('initialize')).result.instructions, /SOLO LECTURA/);
    assert.deepEqual((await pedir('prompts/list')).result.prompts, []);
    assert.ok((await pedir('prompts/get', { name: 'planificar-semana' })).error);
});
test('solo lectura: aunque la IA llame a cualquier herramienta, a la bandeja no llega nada', async () => {
    enlace(LECTURA);
    for (const h of srv.HERRAMIENTAS) for (const accion of h.inputSchema?.properties?.accion?.enum || [undefined, 'crear', 'quitar']) {
        const args = { ...(accion ? { accion } : {}), id: 'ev', titulo: 'x', texto: 'x', nombre: 'x', fecha: '2027-01-10', tipo: 'evento', cosas: ['x'], importe: 1, valor: 1 };
        const r = await pedir('tools/call', { name: h.name, arguments: args });
        if (srv.faltaPermiso(LECTURA.permisos, h.name, args)) assert.ok(r.result.isError, `${h.name} ${accion}`);
    }
    assert.equal(fake.cola.length, 0);
    enlace();
    await pedir('tools/call', { name: 'crear_tarea', arguments: { titulo: 'x' } });
    assert.equal(fake.cola.length, 1, 'con el enlace normal sí llega');
});

test('la app avisa con 30 días, guarda la fecha y renueva sin cambiar el enlace', async () => {
    const { ctx, run } = cargarApp();
    const guardado = new Map();
    ctx.localStorage = { getItem: k => guardado.get(k) ?? null, setItem: (k, v) => guardado.set(k, String(v)), removeItem: k => guardado.delete(k) };
    ctx.__filas = [{ token_hash: HASH, nombre: 'claude', caduca: enDias(10) }, { token_hash: 'b', nombre: 'chatgpt', caduca: enDias(300) }, { token_hash: 'c', nombre: 'siri', caduca: enDias(2) }, { token_hash: 'd', nombre: 'viejo' }];
    run(`copiaUid = 'u1'; showToast = () => {}; repintarTrasModal = () => {}; refrescarBandeja = () => {}; cargarConectoresAjustes = () => {}; globalThis.__consultas = 0;
        globalThis.__sb = { from: () => ({ select: async () => { __consultas++; return { data: __filas, error: null }; } }), rpc: async (n, a) => { globalThis.__rpc = [n, a.p_hash]; __filas[0].caduca = new Date(Date.now() + 365 * 86400000).toISOString(); return { data: __filas[0].caduca, error: null }; } };`);
    const con = f => run(`(() => { const sb = __sb; return eval('(' + ${f} + ')'); })()`);
    await con('revisarCaducidadConector')(); await con('revisarCaducidadConector')();
    assert.equal(run('__consultas'), 1, 'una vez al día');
    assert.equal(run('conectoresPorCaducar().map(t => t.nombre).join()'), 'claude');
    assert.match(run('renderCaducidadConector()'), /caduca en 10 días.*renovar un año/s);
    ctx.__revisar = con('revisarCaducidadConector');
    await run(`(() => { const sb = __sb, revisarCaducidadConector = __revisar; return eval('(' + renovarConector + ')'); })()`)(HASH);
    assert.deepEqual([...run('__rpc')], ['renovar_conector', HASH]);
    assert.equal(run('conectoresPorCaducar().length'), 0);
});
