// Calendarios suscritos: a qué direcciones va la función calendario-ics y cómo se pinta lo descargado.
//     node --test pruebas/calendario-ics.mjs
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { cargarApp } from './finanzas.mjs';
import { destinoPublico, ipPublica } from '../supabase/functions/calendario-ics/destino.ts';

test('solo se va a direcciones de internet', async () => {
    const va = (u, ips) => destinoPublico(new URL(u), ips && (async (h, t) => ips.filter(x => x.includes(':') === (t === 'AAAA'))));
    for (const u of ['https://93.184.215.14/a.ics', 'https://[2a00:1450:4003:80f::200e]/a.ics']) assert.equal(await va(u), true, u);
    for (const u of ['https://localhost/', 'https://LOCALHOST./', 'https://algo.internal/', 'https://algo.internal./', 'https://impresora.local/', 'https://127.0.0.1/', 'https://2130706433/', 'https://0x7f.1/', 'https://[::1]/']) assert.equal(await va(u, ['93.184.215.14']), false, u);
    assert.equal(await va('https://ejemplo.es/a.ics', ['93.184.215.14', '2a00:1450:4003:80f::200e']), true);
    assert.equal(await va('https://ejemplo.es/a.ics', ['93.184.215.14', '10.0.0.1']), false);
    assert.equal(await va('https://ejemplo.es/a.ics', []), false);
    assert.equal(await destinoPublico(new URL('https://ejemplo.es/a.ics'), async () => { throw new Error('sin DNS'); }), false);
});

test('los rangos reservados no cuentan como internet, se escriban como se escriban', () => {
    for (const ip of ['0.0.0.0', '10.1.2.3', '100.64.0.1', '127.0.0.1', '169.254.1.1', '172.16.0.1', '192.168.1.1', '198.18.0.1', '224.0.0.1', '255.255.255.255', '1.2.3', '1.2.3.999',
        '::', '::1', '0:0:0:0:0:0:0:1', 'fe80::1', 'fec0::1', 'fc00::1', 'fd12:3456::1', 'ff02::1', '2001:db8::1', '2002:a00:1::', '64:ff9b::a00:1', '::ffff:10.0.0.1', '::ffff:a00:1', '::10.0.0.1', 'no:vale', '1::2::3', '::ffff:1.2.3.999']) assert.equal(ipPublica(ip), false, ip);
    for (const ip of ['8.8.8.8', '172.15.0.1', '172.32.0.1', '100.63.0.1', '2606:4700::1111', '::ffff:8.8.8.8', '64:ff9b::808:808']) assert.equal(ipPublica(ip), true, ip);
});

const almacen = {};
const { ctx, run } = cargarApp({ localStorage: { getItem: k => almacen[k] ?? null, setItem: (k, v) => { almacen[k] = String(v); }, removeItem: k => { delete almacen[k]; } } });
vm.runInContext(readFileSync(new URL('../js/bajo-demanda/calendarios.js', import.meta.url), 'utf8'), ctx);
const deApp = c => JSON.parse(run(`JSON.stringify(${c})`) ?? 'null');
run(`saveData = async () => {}; showToast = () => {}; render = () => {}; repintarTrasModal = () => {}; entries = []; servicios = { ciudad: 'x' };`);

test('lo suscrito se ve en su día, aparte de lo tuyo, y se puede ocultar', async () => {
    const f = n => deApp(`servMasDias(todayISO(), ${n})`), c = s => s.replace(/-/g, '');
    ctx.__ics = ['BEGIN:VCALENDAR', 'X-WR-CALNAME:Liga', `BEGIN:VEVENT\r\nUID:a\r\nDTSTART:${c(f(2))}T100000\r\nDTEND:${c(f(2))}T110000\r\nSUMMARY:<b>Partido</b>\r\nEND:VEVENT`,
        `BEGIN:VEVENT\r\nUID:b\r\nDTSTART;VALUE=DATE:${c(f(-200))}\r\nSUMMARY:Antiguo\r\nEND:VEVENT`, 'END:VCALENDAR'].join('\r\n');
    run(`descargarIcs = async () => ({ ics: __ics }); calPrefPoner({ suscritos: [{ id: 'c1', url: 'https://ejemplo.es/a.ics', nombre: 'Liga', color: 'red;x' }] });`);
    assert.deepEqual(deApp(`capasDelDia('${f(2)}')`), []);
    assert.deepEqual(await run(`suscritosBajar(calSuscritos())`).then(x => x.length), 0);
    assert.deepEqual(deApp(`capasDelDia('${f(2)}').map(e => [e.id, e.title, e.time, e.endTime])`), [['sus_c1_0', '<b>Partido</b>', '10:00', '11:00']]);
    assert.equal(deApp(`suscritoLeer(calSuscritos()[0]).ev.length`), 1);
    assert.deepEqual(deApp(`getDayAllEntries('${f(2)}')`), []);
    assert.equal(deApp('entries.length'), 0);
    const html = run(`renderDayEntryRows(capasDelDia('${f(2)}'), '${f(2)}')`);
    assert.ok(html.includes('&lt;b&gt;Partido') && !html.includes('red;x') && !html.includes('dia-quitar'));
    run(`descargarIcs = async () => ({ error: 'no' })`);
    assert.equal(await run(`suscritosBajar(calSuscritos())`).then(x => x.length), 1);
    assert.equal(deApp(`capasDelDia('${f(2)}').length`), 1);
    run(`suscritoCambiar('c1', { oculto: true })`);
    assert.deepEqual(deApp(`capasDelDia('${f(2)}')`), []);
    assert.equal(deApp('servicios.ciudad'), 'x');
});
