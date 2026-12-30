// La campanita y la lista de Documentos, en un Chrome de verdad: node --test pruebas/avisos.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { abrirChrome, pausa, servir } from './navegador.mjs';
let ev, srv;
after(() => { srv.close(); setTimeout(() => process.exit(), 100).unref(); });
before(async () => {
    srv = await servir();
    const ch = await abrirChrome();
    ev = await ch.pagina(`http://127.0.0.1:${srv.address().port}/app/`, 1280, 860, false);
    // El navegador de pruebas pide movimiento reducido: aquí se prueba lo contrario.
    await ev(() => {
        const de = window.matchMedia.bind(window);
        window.matchMedia = q => /reduced-motion/.test(q) ? { matches: false, addEventListener() {}, removeEventListener() {} } : de(q);
        const hoy = todayISO(); entries = entries.filter(e => e.type !== 'event');
        for (let i = 0; i < 4; i++) entries.push({ id: 'av' + i, type: 'event', title: 'Aviso ' + i, date: hoy, tags: [] });
        updateNotifBadge();
    });
});
const estado = () => ev(() => { const p = document.getElementById('notif-panel'); return { abierto: p.classList.contains('open'), visible: getComputedStyle(p).display !== 'none', filas: p.querySelectorAll('.notif-item').length, numero: document.getElementById('notif-badge').hidden ? 0 : +document.getElementById('notif-badge').textContent, clase: p.className }; });

test('abrir, cerrar y volver a abrir sin esperar', async () => {
    assert.ok((await estado()).numero >= 4);
    await ev(() => toggleNotifPanel()); await pausa(500);
    const a = await estado(); assert.ok(a.abierto && a.visible && a.filas >= 4); assert.equal(a.numero, 0);
    await ev(() => toggleNotifPanel());
    const b = await estado(); assert.equal(b.abierto, false); assert.equal(b.visible, true, 'sale, no desaparece de golpe');
    await pausa(400); assert.equal((await estado()).visible, false);
    await ev(() => { toggleNotifPanel(); toggleNotifPanel(); toggleNotifPanel(); }); await pausa(500);
    const c = await estado(); assert.ok(c.abierto && c.visible); assert.doesNotMatch(c.clase, /cerrando/);
    assert.equal(await ev(() => getComputedStyle(document.getElementById('notif-panel')).opacity), '1');
});
test('quitar uno, dos seguidos, todos y deshacer', async () => {
    const n = (await estado()).filas;
    await ev(() => document.querySelectorAll('#notif-panel .notif-item-quitar')[1].click());
    assert.equal((await estado()).filas, n, 'primero sale'); await pausa(600);
    assert.equal((await estado()).filas, n - 1);
    await ev(() => { const b = document.querySelectorAll('#notif-panel .notif-item-quitar'); b[0].click(); b[1].click(); }); await pausa(700);
    assert.equal((await estado()).filas, n - 3, 'dos seguidos quitan los dos');
    await ev(() => document.querySelector('.notif-quitar-todos').click()); await pausa(900);
    assert.equal((await estado()).filas, 0); assert.ok(await ev(() => !!document.querySelector('#notif-panel .notif-empty')));
    assert.ok((await estado()).abierto, 'quitar no cierra el panel');
    await ev(() => document.querySelector('.toast-boton').click()); await pausa(500);
    assert.equal((await estado()).filas, n - 3);
});
test('Documentos no se vacía al entrar ni al recargar la lista', async () => {
    const r = await ev(async () => {
        const hoy = new Date().toISOString(), l = [{ name: '1700000000000_a.pdf', id: '1', created_at: hoy, metadata: { size: 9 } }];
        let espera = 250; docsListar = c => new Promise(ok => setTimeout(() => ok(/viewer/.test(c) ? [] : l.slice()), espera));
        documents = []; viewerFiles = []; docsCargados = false; localStorage.removeItem(docsAlmacen());
        switchView('documents'); const primera = document.getElementById('doc-list').textContent.trim();
        await new Promise(r => setTimeout(r, 700));
        const caja = document.getElementById('doc-list'); let toques = 0; const o = new MutationObserver(() => toques++); o.observe(caja, { childList: true, subtree: true });
        await loadDocuments(); await new Promise(r => setTimeout(r, 50)); const sinCambios = toques;
        render(); const trasPintar = document.querySelectorAll('#doc-list .docs2-archivo').length;
        // Como si se abriera la app de nuevo: sale de lo guardado en el dispositivo.
        documents = []; viewerFiles = []; docsCargados = false; render(); const alAbrir = document.querySelectorAll('#doc-list .docs2-archivo').length;
        await new Promise(r => setTimeout(r, 400));
        docsListar = async () => { throw new Error('sin red'); }; await loadDocuments();
        return { primera, sinCambios, trasPintar, alAbrir, sinRed: document.querySelectorAll('#doc-list .docs2-archivo').length };
    });
    assert.match(r.primera, /cargando/); assert.deepEqual([r.sinCambios, r.trasPintar, r.alAbrir, r.sinRed], [0, 1, 1, 1]);
});
