// Presentar en otro ordenador con el móvil de mando: dos ventanas de Chrome, la pantalla (/p/) y la app. El canal y el
// almacén son de mentira; el cifrado, las notas, los pasos y el marco, los de verdad. Necesita red (qrcode y pdf.js).
//    node --test pruebas/presentar.mjs
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { abrirChrome, almacen, CANAL, pausa, servir } from './navegador.mjs';

const srv = await servir(), chrome = await abrirChrome(), raiz = `http://127.0.0.1:${srv.address().port}`;
const movil = await chrome.pagina(raiz + '/app/?movil', 390, 844, true);
const pantalla = await chrome.pagina(raiz + '/p/', 1280, 800, false);
after(() => { srv.close(); setTimeout(() => process.exit(), 100).unref(); });
const hasta = async (ev, fn, ms = 5000) => { for (let t = 0; t < ms; t += 80) { if (await ev(fn).catch(() => false)) return true; await pausa(80); } return false; };
const cap = async (ev, n) => { if (process.env.CAPTURAS) await ev.captura(`${process.env.CAPTURAS}/${n}.png`); };

const HTML = `<!doctype html><html><head><title>x</title><style>body{background:#12233A;color:#fff;font-family:Arial}.diapositiva{display:flex;flex-direction:column;justify-content:center;padding:120px;font-size:64px}h1{font-size:140px;margin:0}.clara{background:#EDF1F6;color:#12233A}</style></head><body>
<!-- SECRETO en un comentario -->
<section class="diapositiva"><h1>La célula</h1><p data-paso>guarda energía</p><p data-paso>y la reparte</p><aside class="notas">SECRETO uno: saludar.</aside></section>
<section class="diapositiva clara"><h1>Mitocondria</h1><aside class="notas">SECRETO dos.</aside></section>
<section class="diapositiva"><h1>Fin</h1></section>
<script>try { parent.document.title = 'robado'; } catch (e) { document.title = 'aislado'; }</script></body></html>`;
for (const v of [movil, pantalla]) await v(() => { const e = console.error; window.__err = []; console.error = (...a) => { window.__err.push(a.map(String).join(' ')); e(...a); }; addEventListener('securitypolicyviolation', v => window.__err.push('csp ' + v.blockedURI + ' ' + v.violatedDirective)); });
const UID = '00000000-0000-4000-8000-000000000001', NOMBRE = '1700000000000_La_celula.html';

await movil(async (canal, uid, nombre, html) => {
    (0, eval)(canal);
    sb.channel = n => canalFingido.channel(n); sb.removeChannel = c => canalFingido.removeChannel(c);
    window.__disco = new Map([[`${uid}/viewer/${nombre}`, html]]); window.__firmados = []; window.__quitados = []; window.confirm = () => true;
    sb.storage.from = () => ({
        download: async r => window.__disco.has(r) ? { data: new Blob([window.__disco.get(r)]), error: null } : { data: null, error: new Error('no está') },
        upload: async (r, b) => { window.__disco.set(r, new Uint8Array(await b.arrayBuffer())); return { error: null }; },
        createSignedUrl: async r => { window.__firmados.push(r); await new Promise(ok => setTimeout(ok, 500)); return { data: { signedUrl: `${SUPABASE_URL}/storage/v1/object/sign/documents/${r}?token=t` }, error: null }; },
        remove: async r => { window.__quitados.push(...r); return { error: null }; },
        list: async r => ({ data: [...window.__disco.keys()].filter(k => k.startsWith(r + '/') && !k.slice(r.length + 1).includes('/')).map(k => ({ id: 'x', name: k.slice(r.length + 1), created_at: '2026-12-01T10:00:00Z' })), error: null }),
    });
}, CANAL, UID, NOMBRE, HTML);
// Lo que la app sube tiene que poder bajarlo la pantalla.
const pasar = async () => { for (const r of await movil(() => window.__firmados)) if (!almacen.has('documents/' + r)) almacen.set('documents/' + r, Buffer.from(await movil(async x => { const b = window.__disco.get(x); return typeof b === 'string' ? btoa(unescape(encodeURIComponent(b))) : presB64(b); }, r), 'base64')); };
let pasando = true;
(async () => { while (pasando) { await pasar().catch(() => {}); await pausa(40); } })();
after(() => { pasando = false; });
const marco = () => pantalla(() => ({ donde: document.getElementById('hueco').innerHTML.slice(0, 40), srcdoc: document.querySelector('#hueco iframe')?.srcdoc || '', negro: !document.getElementById('negro').hidden, sala: !document.getElementById('sala').hidden }));
const codigo = () => pantalla(() => document.getElementById('codigo').textContent.replace(/ /g, ''));

test('la pantalla enseña un código nuevo y un QR, sin cuenta', async () => {
    assert.ok(await hasta(pantalla, () => !document.getElementById('qr').hidden));
    assert.match(await codigo(), /^[A-HJ-NP-Z2-9]{12}$/);
    await cap(pantalla, '1-espera');
});

test('elegir desde el código: la presentación llega a la pantalla sin las notas', async () => {
    const c = await codigo();
    await movil(x => presElegir(x), c);
    assert.ok(await hasta(movil, () => document.querySelector('#pres-lista button')));
    await cap(movil, '2-elegir');
    await movil(() => document.querySelector('#pres-lista button').click());
    assert.ok(await hasta(pantalla, () => document.querySelector('#hueco iframe') && !document.getElementById('sala').hidden), JSON.stringify([await pantalla(() => [document.getElementById('estado').textContent, window.pedidos, window.__err]), await movil(() => [document.getElementById('pres-estado')?.textContent, window.__firmados, window.__err]), [...almacen.keys()]]));
    assert.ok(await hasta(movil, () => presSesion?.lista), 'lista');
    const m = await marco();
    assert.match(m.srcdoc, /Mitocondria/); assert.doesNotMatch(m.srcdoc, /SECRETO/);
    for (const b of almacen.values()) assert.doesNotMatch(b.toString(), /SECRETO/);
    assert.doesNotMatch(JSON.stringify(await pantalla(() => window.oido)), /SECRETO|celula|storage|token=/, 'por el canal todo va cifrado');
    assert.ok(await hasta(movil, () => window.__quitados.length === 1), 'la copia se borra del almacén');
    assert.match(await movil(() => document.getElementById('pres-notas').textContent), /SECRETO uno/);
    await pausa(400);
    assert.notEqual(await pantalla(() => document.title), 'robado');
    await cap(movil, '3-mando'); await cap(pantalla, '4-pantalla');
});

test('siguiente enseña los pasos y luego pasa de diapositiva; volver los recorre al revés', async () => {
    const va = async (a, n, paso) => { await movil(x => presPulsar(x), a); assert.deepEqual(await movil(() => presSesion.donde), { n, paso }); };
    const [caja, dentro] = await movil(() => ['.pres-sigue-hueco', '#pres-sigue iframe'].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.top, r.height, r.width].map(Math.round); }));
    assert.deepEqual(dentro, caja, 'la vista previa llena su recuadro, sin salirse');
    await va(1, 0, 1); await va(1, 0, 2); await va(1, 1, 0); await va(1, 2, 0); await va(1, 2, 0); await va(-1, 1, 0); await va(-1, 0, 2); await va(1, 1, 0);
    assert.match(await movil(() => document.getElementById('pres-notas').textContent), /SECRETO dos/);
    await pausa(500); await cap(pantalla, '5-segunda'); await cap(movil, '6-mando-dos');
});

test('el teclado de la pantalla también vale y el móvil se entera', async () => {
    await pantalla.tecla('ArrowLeft', 'ArrowLeft', 37);
    assert.ok(await hasta(movil, () => presSesion.donde.n === 0 && presSesion.donde.paso === 2));
    await movil(() => presNegro());
    assert.ok(await hasta(pantalla, () => !document.getElementById('negro').hidden));
    await movil(() => presPulsar(1));
    assert.ok(await hasta(pantalla, () => document.getElementById('negro').hidden));
});

test('un segundo móvil con el mismo código ni manda ni entra', async () => {
    const antes = await pantalla(() => document.getElementById('hueco').childElementCount);
    const r = await movil(async c => {
        const dicho = [];
        const x = await presCanal(sb, c, 'mando', { alMensaje: d => dicho.push(d), alEstado: e => dicho.push(e) });
        await new Promise(r => setTimeout(r, 2200));
        await x.enviar({ t: 'fin' }); await new Promise(r => setTimeout(r, 300));
        const unido = x.unido(); x.cerrar();
        return { unido, dicho };
    }, await codigo());
    assert.equal(r.unido, false); assert.ok(!r.dicho.includes('unido'));
    assert.equal(await pantalla(() => document.getElementById('hueco').childElementCount), antes);
    assert.equal(await movil(() => presSesion.unido), true);
});

test('terminar vacía la pantalla y el código cambia', async () => {
    const viejo = await codigo();
    await movil(() => presTerminar());
    assert.ok(await hasta(pantalla, () => document.getElementById('sala').hidden && !document.querySelector('#hueco iframe') && !document.getElementById('qr').hidden));
    assert.notEqual(await codigo(), viejo);
    assert.equal(await movil(() => !!document.getElementById('pres-mando-capa')), false);
});

test('un PDF también, y la pantalla no pide nada que no sea de Bitácora', async () => {
    await movil(async uid => {
        await cargarPdfLib();
        const d = await PDFLib.PDFDocument.create(); for (let i = 0; i < 3; i++) d.addPage([960, 540]).drawText('Hoja ' + (i + 1), { x: 80, y: 260, size: 80 });
        window.__disco.set(`${uid}/1700000000001_Informe.pdf`, await d.save());
    }, UID);
    await movil((c, n) => presConectar(c, n), await codigo(), '1700000000001_Informe.pdf');
    assert.ok(await hasta(pantalla, () => document.querySelector('#hueco canvas')), 'se pinta');
    assert.ok(await hasta(movil, () => presSesion?.lista && presSesion.total === 3));
    await movil(() => presPulsar(1)); await pausa(500);
    assert.equal(await movil(() => document.getElementById('pres-cuenta').textContent), '2 de 3');
    await cap(pantalla, '7-pdf'); await cap(movil, '8-mando-pdf');
    assert.ok((await pantalla(() => window.pedidos)).every(u => u.startsWith('https://avdqtnukgbejorieuunj.supabase.co/storage/v1/object/sign/')));
    await movil(() => presTerminar());
});

test('aquí mismo: tocar a la derecha avanza, a la izquierda vuelve', async () => {
    await movil(n => presAqui(n), NOMBRE);
    assert.ok(await hasta(movil, () => document.querySelector('.pres-aqui iframe') && !document.querySelector('.pres-cargando')));
    await cap(movil, '9-aqui');
    await movil(() => document.querySelector('.pres-salir').click());
    assert.equal(await movil(() => !!document.querySelector('.pres-aqui')), false);
});
