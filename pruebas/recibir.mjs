// «Compartir» desde otra app en Android: node --test pruebas/recibir.mjs (abre Chrome para la parte de la app).
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { abrirChrome, servir } from './navegador.mjs';

const leer = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const srv = await servir(), chrome = await abrirChrome();
after(() => { srv.close(); setTimeout(() => process.exit(), 100).unref(); });

const compartir = async campos => {
    const oyentes = {}, ctx = { self: { addEventListener: (t, f) => { oyentes[t] = f; }, location: { origin: 'https://ejemplo.es' }, clients: {} }, URL, URLSearchParams, caches: {}, fetch: () => { throw new Error('ha ido a la red'); }, Response: { redirect: (u, s) => ({ u, s }) } };
    vm.runInNewContext(leer('service-worker.js'), ctx);
    let r = null;
    oyentes.fetch({ request: { method: 'POST', url: 'https://ejemplo.es/app/recibir', formData: async () => new Map(Object.entries(campos)) }, respondWith: p => { r = p; } });
    return r;
};

test('el manifest ofrece «compartir» y lo compartido llega detrás de la almohadilla, sin pasar por la red', async () => {
    const st = JSON.parse(leer('manifest.json')).share_target;
    assert.deepEqual([new URL(st.action, 'https://ejemplo.es/manifest.json').pathname, st.method, st.params], ['/app/recibir', 'POST', { title: 'title', text: 'text', url: 'url' }]);
    const r = await compartir({ title: 'Una receta & más', url: 'https://ejemplo.org/a?b=1#c' });
    assert.equal(r.s, 303);
    const u = new URL(r.u);
    assert.equal(u.search, '');
    assert.equal(new URLSearchParams(u.hash.slice(9)).get('title'), 'Una receta & más');
});

test('se abre apuntar. con lo recibido como borrador, sin crear nada y sin dejarlo en la dirección', async () => {
    const { u } = await compartir({ title: 'Cena con Marta <img src=x onerror=alert(1)>', text: 'viernes a las 21:00', url: 'https://ejemplo.org/sitio' });
    const ev = await chrome.pagina(`http://127.0.0.1:${srv.address().port}/app/?movil${new URL(u).hash}`, 390, 700, true);
    const r = await ev(async () => {
        for (let i = 0; i < 30 && !document.getElementById('apuntar-texto'); i++) await new Promise(ok => setTimeout(ok, 200));
        return { texto: document.getElementById('apuntar-texto')?.value, hash: location.hash, pendiente: localStorage.getItem('bitacora-recibido'), eventos: entries.filter(e => /Marta <img/.test(e.title)).length, img: !!document.querySelector('#apuntar-vista img') };
    });
    if (process.env.CAPTURAS) await ev.captura(`${process.env.CAPTURAS}/recibir.png`);
    assert.equal(r.texto, 'Cena con Marta <img src=x onerror=alert(1)> viernes a las 21:00 https://ejemplo.org/sitio');
    assert.deepEqual([r.hash, r.pendiente, r.eventos, r.img], ['', null, 0, false]);
});
