// Teclado y nombres accesibles, con la app real, datos inventados y pulsaciones de verdad.
//
//    node --test pruebas/teclado.mjs
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { abrirChrome, pausa, servir } from './navegador.mjs';

const srv = await servir(), chrome = await abrirChrome(), url = `http://127.0.0.1:${srv.address().port}/app/`;
const ev = await chrome.pagina(url, 1440, 900, false);
after(() => { srv.close(); setTimeout(() => process.exit(), 100).unref(); });

const INTRO = ['Enter', 'Enter', 13, '\r'], ESPACIO = [' ', 'Space', 32, ' '], TAB = ['Tab', 'Tab', 9];
const estado = () => ev(() => ({
    vista: currentView, barra: document.activeElement?.id === 'barra-texto', buscador: !!document.getElementById('command-palette-overlay'),
    modal: !!document.getElementById('modal-container').innerHTML.trim(), foco: document.activeElement?.id || document.activeElement?.className || document.activeElement?.tagName,
}));
const limpiar = async vista => {
    await ev(async v => {
        document.getElementById('command-palette-overlay')?.remove(); document.getElementById('logout-confirm-overlay')?.remove(); document.body.classList.remove('cp-blur');
        closeModal(); await new Promise(r => setTimeout(r, 300)); performSwitchView(v); await new Promise(r => setTimeout(r, 400)); document.activeElement?.blur();
    }, vista);
};
// Como quien llega con el tabulador: el foco se pone tras una pulsación de teclado, así no cuenta como de ratón.
const enfocarConTeclado = async sel => { await ev.tecla(...TAB); await ev(s => document.querySelector(s).focus(), sel); };

test('«saltar al contenido.» es la primera parada del tabulador y lleva a #content', async () => {
    await limpiar('notes');
    await ev.tecla(...TAB);
    assert.equal((await estado()).foco, 'saltar-contenido');
    await ev.tecla(...INTRO);
    const e = await estado();
    assert.equal(e.foco, 'content'); assert.equal(e.buscador, false);
});

test('Intro en un botón enfocado con el teclado pulsa el botón, no abre el buscador', async () => {
    await limpiar('notes');
    await enfocarConTeclado('#help-btn');
    await ev.tecla(...INTRO); await pausa(300);
    const e = await estado();
    assert.equal(e.buscador, false); assert.equal(e.modal, true, 'la ayuda se abre');
});

test('Espacio en un botón enfocado con el teclado no abre la barra de apuntar', async () => {
    await limpiar('notes');
    await enfocarConTeclado('#help-btn');
    await ev.tecla(...ESPACIO); await pausa(300);
    const e = await estado();
    assert.equal(e.barra, false); assert.equal(e.modal, true);
});

test('sin foco en un control, Intro abre el buscador y Espacio la barra', async () => {
    await limpiar('notes');
    await ev.tecla(...INTRO);
    assert.equal((await estado()).buscador, true);
    await limpiar('notes');
    await ev.tecla(...ESPACIO);
    assert.equal((await estado()).barra, true);
});

test('tras pulsar un botón con el ratón, Espacio sigue abriendo la barra', async () => {
    await limpiar('notes');
    const c = await ev(() => { const r = document.getElementById('notif-bell-btn').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    await ev.clic(...c); await ev.clic(...c);
    assert.equal((await estado()).foco, 'notif-bell-btn');
    await ev.tecla(...ESPACIO);
    assert.equal((await estado()).barra, true);
});

test('al cerrar sesión, Intro sobre «no.» no la cierra', async () => {
    await limpiar('notes');
    await ev(() => { window.__cerrada = false; confirmLogout = () => { window.__cerrada = true; closeLogoutConfirm(); }; openLogoutConfirm(); });
    await enfocarConTeclado('#logout-confirm-overlay .btn-secondary');
    await ev.tecla(...INTRO); await pausa(300);
    assert.deepEqual(await ev(() => [window.__cerrada, !!document.getElementById('logout-confirm-overlay')]), [false, false]);
});

test('los interruptores dicen si están encendidos y no pierden el foco al cambiar', async () => {
    await limpiar('avisos');
    const sel = '.avisos-tipo:nth-child(2) .finance-pro-switch';
    const lee = () => ev(s => { const b = document.querySelector(s); return [b.getAttribute('role'), b.getAttribute('aria-checked'), document.activeElement === b]; }, sel);
    const [rol, antes] = await lee();
    assert.equal(rol, 'switch');
    await enfocarConTeclado(sel);
    await ev.tecla(...ESPACIO);
    assert.deepEqual(await lee(), ['switch', antes === 'true' ? 'false' : 'true', true]);
});

test('todos los interruptores llevan su papel y su estado', async () => {
    for (const vista of ['avisos', 'settings', 'work']) {
        await limpiar(vista);
        assert.deepEqual(await ev(() => [...document.querySelectorAll('#content .finance-pro-switch')].filter(b => b.getAttribute('role') !== 'switch' || !/^(true|false)$/.test(b.getAttribute('aria-checked')) || !b.getAttribute('aria-label')).map(b => b.outerHTML.slice(0, 120))), [], vista);
    }
});

test('los campos tienen nombre propio y no solo el texto de ejemplo', async () => {
    const sinNombre = donde => ev(d => [...document.querySelectorAll(`${d} :is(input:not([type=hidden]), select, textarea)`)].filter(c => c.getClientRects().length && !c.labels?.length && !c.getAttribute('aria-label') && !c.getAttribute('aria-labelledby') && !c.title).map(c => c.id || c.outerHTML.slice(0, 90)), donde);
    const mal = {};
    for (const v of ['compra', 'events', 'estudiar', 'documents', 'friends', 'transporte', 'collectibles', 'tags', 'suggestions', 'settings', 'travels', 'links', 'notes']) { await limpiar(v); const s = await sinNombre('#content'); if (s.length) mal[v] = s; }
    await limpiar('events'); await ev(() => openNewEntry('event')); await pausa(500);
    const s = await sinNombre('#modal-container'); if (s.length) mal.evento = s;
    assert.deepEqual(mal, {});
});

test('en el navegador se puede ampliar; en la app instalada, tamaño fijo, y los campos no bajan de 16 px', async () => {
    const viewport = e => e(() => document.querySelector('meta[name=viewport]').content);
    const chicos = e => e(() => [...document.querySelectorAll('input:not([type=checkbox]):not([type=radio]), select, textarea')].filter(c => c.getClientRects().length && parseFloat(getComputedStyle(c).fontSize) < 16).map(c => c.id || c.className));
    const web = await chrome.pagina(url + '?telefono', 390, 844, true), app = await chrome.pagina(url + '?movil', 390, 844, true);
    assert.doesNotMatch(await viewport(web), /user-scalable|maximum-scale/);
    assert.match(await viewport(app), /user-scalable=no/);
    for (const v of ['events', 'documents', 'compra', 'settings', 'travels']) {
        await web(async x => { performSwitchView(x); await new Promise(r => setTimeout(r, 400)); }, v);
        assert.deepEqual(await chicos(web), [], v);
    }
    // El interruptor conserva su forma dentro de las páginas del móvil, que dan un alto mínimo a los botones.
    const alto = await app(async () => { mobileIr('avisos'); await new Promise(r => setTimeout(r, 500)); const r = document.querySelector('#mobile-shell .finance-pro-switch').getBoundingClientRect(); return r.width / r.height; });
    assert.ok(Math.abs(alto - 44 / 24) < 0.05, `proporción ${alto}`);
});
