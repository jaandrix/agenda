// El lector de PDF con Chrome de verdad: sin parpadeo al pasar página, tope de píxeles, gestos, la página en la que se
// quedó y la tarjeta de repaso desde una frase. El PDF se fabrica aquí. Necesita red (pdf.js y pdf-lib vienen del CDN).
//    node --test pruebas/pdf.mjs
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { abrirChrome, pausa, servir } from './navegador.mjs';

const srv = await servir(), chrome = await abrirChrome(), raiz = `http://127.0.0.1:${srv.address().port}/app/`;
const ev = await chrome.pagina(raiz + '?movil', 390, 844, true);
after(() => { srv.close(); setTimeout(() => process.exit(), 100).unref(); });

const abrir = opts => ev(async o => {
    if (!window.__pdf) {
        await cargarPdfLib();
        const d = await PDFLib.PDFDocument.create(), f = await d.embedFont('Helvetica');
        for (let i = 1; i <= 5; i++) { const p = d.addPage([595, 842]); p.drawRectangle({ x: 0, y: 0, width: 595, height: 842, color: PDFLib.rgb(.8, .9, 1) }); p.drawText(`Pagina ${i}: la celula guarda energia.`, { x: 60, y: 700, size: 22, font: f }); }
        window.__pdf = await d.save();
    }
    await openPdfViewer('1700000000000_apuntes.pdf', { bytes: new Uint8Array(window.__pdf), ...o });
}, opts || {});
const estado = () => ev(() => { const s = document.getElementById('pdf-studio-stage'), h = pdfPaginaEl(pdfEstudio.pagina).getBoundingClientRect(); return { pagina: pdfEstudio.pagina, pintada: pdfEstudio.pintada, escala: pdfEstudio.escala, ancho: h.width, izq: h.left, arriba: h.top, visto: s.clientWidth, x: s.getBoundingClientRect().left, y: s.getBoundingClientRect().top, listas: pdfEstudio.listas.size }; });
const hasta = async (fn, ms = 6000) => { for (let t = 0; t < ms; t += 80) { if (await ev(fn)) return true; await pausa(80); } return false; };

test('en el móvil la página entra a lo ancho y nunca se queda en blanco al pasar', async () => {
    await abrir();
    const e = await estado();
    assert.ok(e.ancho <= e.visto && e.ancho > e.visto * .8, `ocupa ${e.ancho} de ${e.visto}`);
    const r = await ev(async () => {
        let vacios = 0, tomas = 0, seguir = true;
        const mirar = () => {
            const m = document.getElementById('pdf-studio-stage').getBoundingClientRect(), p = document.elementFromPoint(m.left + m.width / 2, m.top + m.height * .35)?.closest('.pdf-pagina'), c = p?.querySelector('.pdf-hoja');
            tomas++;
            if (p && (!c?.width || c.getContext('2d').getImageData(c.width >> 1, c.height >> 1, 1, 1).data[0] > 230)) vacios++;
            if (seguir) requestAnimationFrame(mirar);
        };
        requestAnimationFrame(mirar);
        for (const p of [2, 5, 1, 4, 3]) await pdfEstudioPintarPagina(p);
        seguir = false;
        return { vacios, tomas };
    });
    assert.ok(r.tomas > 0); assert.equal(r.vacios, 0);
});

test('si se pide otra página antes de acabar, manda la última', async () => {
    await ev(() => Promise.all([2, 4, 1, 5].map(p => pdfEstudioPintarPagina(p))));
    const e = await estado();
    assert.equal(e.pagina, 5); assert.equal(e.pintada, 5);
});

test('a mucho zoom no se pasa del tope de píxeles y solo se guardan las que se ven y las de al lado', async () => {
    assert.ok(await ev(() => { const d = pdfDensidad(595 * 4, 842 * 4, 3); return 595 * 4 * 842 * 4 * d * d <= PDF_MAX_PIXELES * 1.001; }));
    assert.equal(await ev(() => pdfDensidad(300, 400, 2)), 2);
    await ev(() => pdfEstudioPintarPagina(3)); await pausa(400);
    assert.ok((await estado()).listas <= 5);
    assert.ok(await ev(() => document.querySelectorAll('.pdf-hoja').length <= 5));
});

test('deslizar pasa página, y con la hoja ampliada no', async () => {
    const e = await estado(), y = e.y + 300;
    await ev.dedos([[320, y]], [[200, y]], [[80, y]], []);
    assert.ok(await hasta(() => pdfEstudio.pintada === 4), 'a la siguiente');
    await ev.dedos([[80, y]], [[200, y]], [[320, y]], []);
    assert.ok(await hasta(() => pdfEstudio.pintada === 3), 'a la anterior');
});

test('doble toque amplía sobre el punto tocado y el segundo la devuelve', async () => {
    const e = await estado(), x = 250, y = e.y + 220, fx = (x - e.izq) / e.ancho, fy = (y - e.arriba) / e.ancho;
    await ev.dedos([[x, y]], [], [[x, y]], []);
    assert.ok(await hasta(() => pdfPaginaEl(3).getBoundingClientRect().width > 600));
    await pausa(150);
    const g = await estado();
    assert.ok(Math.abs(g.izq + fx * g.ancho - x) < 4, `se mueve ${g.izq + fx * g.ancho - x} a lo ancho`);
    assert.ok(Math.abs(g.arriba + fy * g.ancho - y) < 4, `se mueve ${g.arriba + fy * g.ancho - y} a lo alto`);
    await ev.dedos([[300, y]], [[200, y]], [[60, y]], []); await pausa(300);
    assert.equal((await estado()).pagina, 3, 'ampliada, deslizar mueve la hoja');
    await pausa(400);
    await ev.dedos([[x, y]], [], [[x, y]], []);
    assert.ok(await hasta(() => pdfPaginaEl(3).getBoundingClientRect().width < 390));
});

test('el pellizco amplía', async () => {
    await pausa(300);
    const e = await estado(), y = e.y + 250;
    await ev.dedos([[170, y], [220, y]], [[130, y], [260, y]], [[95, y], [295, y]], []);
    assert.ok(await hasta(() => pdfEstudio.escala > 1.2 && !document.getElementById('pdf-canvas-wrap').style.transform));
    assert.ok((await estado()).escala > e.escala * 2);
});

test('vuelve a la página en la que se quedó', async () => {
    await ev(() => { closeModal(); }); await pausa(300);
    await abrir();
    assert.equal((await estado()).pagina, 3);
});

test('deslizando con la rueda se pasa de una página a otra sin pulsar nada', async () => {
    await ev(() => pdfEstudioPintarPagina(1)); await pausa(150);
    const vistas = await ev(async () => {
        const st = document.getElementById('pdf-studio-stage'), l = [];
        for (let i = 0; i < 60 && pdfEstudio.pagina < 5; i++) { st.scrollTop += 90; await new Promise(r => setTimeout(r, 40)); if (l.at(-1) !== pdfEstudio.pagina) l.push(pdfEstudio.pagina); }
        return { l, num: document.getElementById('pdf-pag-num').value };
    });
    assert.deepEqual(vistas.l, [1, 2, 3, 4, 5]); assert.equal(vistas.num, '5');
    assert.ok(await hasta(() => !!pdfPaginaEl(5).querySelector('.pdf-hoja')));
    assert.ok(await ev(() => !pdfPaginaEl(1).firstChild), 'la primera ya no ocupa memoria');
});

test('buscar marca solo la palabra, sin tildes ni mayúsculas, y salta de una a otra', async () => {
    const r = await ev(async () => {
        await pdfEstudioPintarPagina(2);
        await pdfEstudioBuscar('CÉLULA');
        const m = document.querySelector('.pdf-buscar-marca.actual'), t = m.closest('.pdf-pagina').querySelector('.pdf-texto-capa span').getBoundingClientRect(), b = m.getBoundingClientRect();
        const primera = { pagina: pdfEstudio.pagina, cuenta: document.getElementById('pdf-buscar-cuenta').textContent, parte: b.width / t.width, dentro: b.left > t.left + t.width * .2 && b.right < t.right };
        await pdfEstudioSiguienteCoincidencia(1);
        const segunda = { pagina: pdfEstudio.pagina, cuenta: document.getElementById('pdf-buscar-cuenta').textContent };
        await pdfEstudioBuscar('energia. nada'); const nada = document.getElementById('pdf-buscar-cuenta').textContent;
        await pdfEstudioBuscar('');
        return { primera, segunda, nada, quedan: document.querySelectorAll('.pdf-buscar-marca').length };
    });
    assert.equal(r.primera.pagina, 2); assert.equal(r.primera.cuenta, '2 de 5'); assert.ok(r.primera.dentro);
    assert.ok(r.primera.parte > .1 && r.primera.parte < .3, `ocupa ${r.primera.parte} del renglón`);
    assert.deepEqual(r.segunda, { pagina: 3, cuenta: '3 de 5' });
    assert.equal(r.nada, 'no aparece'); assert.equal(r.quedan, 0);
    assert.deepEqual(await ev(() => { const x = pdfIndiceTexto([{ str: 'En  suministros Hér' }, { str: 'co', hasEOL: true }, { str: 'fin' }]); return [x.texto, pdfApariciones(x, 'herco'), x.mapa[pdfApariciones(x, 'herco')[0]]]; }), ['en suministros herco fin', [15], [0, 16]]);
});

test('anotar en una página, girar el PDF y cerrar', async () => {
    const r = await ev(async () => {
        await pdfEstudioPintarPagina(3);
        pdfEstudio.anotaciones[3] = [{ tipo: 'lapiz', puntos: [[.1, .1], [.5, .5]] }];
        pdfEstudioAlternarAnotar();
        const c = pdfPaginaEl(3).querySelector('.pdf-anotar-canvas'), hay = c.classList.contains('activa') && c.width > 0;
        pdfAnotarDeshacer(); pdfEstudioAlternarAnotar();
        const quitado = !pdfPaginaEl(3).querySelector('.pdf-anotar-canvas');
        await pdfEditarGirar();
        const g = pdfPaginaEl(3).getBoundingClientRect(), otra = pdfPaginaEl(2).getBoundingClientRect();
        return { hay, quitado, girada: g.width > g.height, igual: otra.width < otra.height, pagina: pdfEstudio.pagina, x: !!document.querySelector('.pdf-studio > .modal-close[aria-label="cerrar"]') };
    });
    assert.deepEqual(r, { hay: true, quitado: true, girada: true, igual: true, pagina: 3, x: true });
    await ev(() => cerrarPdfEstudio()); await pausa(500);
    assert.ok(await ev(() => pdfEstudio === null), 'al cerrar se suelta todo');
    await abrir();
});

test('una frase seleccionada se hace tarjeta con su página', async () => {
    assert.ok(await hasta(() => document.querySelector('[data-pag="3"] .pdf-texto-capa span')?.textContent.includes('Pagina 3')));
    const botón = await ev(async () => {
        const r = document.createRange(); r.selectNodeContents(document.querySelector('[data-pag="3"] .pdf-texto-capa span'));
        getSelection().removeAllRanges(); getSelection().addRange(r);
        await new Promise(r => setTimeout(r, 400));
        return !document.getElementById('pdf-seleccion').hidden;
    });
    assert.ok(botón, 'sale «hacer tarjeta de repaso.»');
    if (process.env.CAPTURA) await ev.captura(process.env.CAPTURA);
    const t = await ev(async () => {
        await pdfHacerTarjeta(); await new Promise(r => setTimeout(r, 300));
        document.getElementById('est-pdf-frente').value = '¿Qué guarda la célula?';
        window.openPdfViewer = (n, o) => { window.__abierto = [n, o]; };
        await guardarEstTarjetaDePdf();
        return { t: estudiar.tarjetas.at(-1), m: estudiar.mazos.at(-1).nombre, a: window.__abierto };
    });
    assert.match(t.t.reverso, /Pagina 3: la celula/); assert.deepEqual(t.t.fuente, { doc: '1700000000000_apuntes.pdf', pagina: 3 });
    assert.equal(t.m, 'apuntes'); assert.deepEqual(t.a, ['1700000000000_apuntes.pdf', { pagina: 3 }]);
});
