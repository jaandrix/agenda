// La versión móvil, también en el navegador del teléfono, con la app real y datos inventados.
//
//    node --test pruebas/movil.mjs        (CAPTURAS=carpeta guarda una imagen de cada pantalla)
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { abrirChrome, pausa, servir } from './navegador.mjs';

const srv = await servir(), chrome = await abrirChrome(), url = `http://127.0.0.1:${srv.address().port}/app/`;
const tel = await chrome.pagina(url + '?telefono', 390, 700, true);
after(() => { srv.close(); setTimeout(() => process.exit(), 100).unref(); });
const captura = (ev, nombre) => process.env.CAPTURAS ? ev.captura(`${process.env.CAPTURAS}/${nombre}.png`) : null;

test('en el navegador del teléfono sale la versión móvil, con zoom y sin decir que está instalada', async () => {
    const e = await tel(() => ({
        modo: appEntorno.modo, movil: isMobileStandaloneMode(), instalada: appInstalada(), barra: !!document.querySelector('.m-tabbar')?.offsetHeight,
        abajo: Math.round(document.querySelector('.m-tabbar').getBoundingClientRect().bottom) === innerHeight, viewport: document.querySelector('meta[name=viewport]').content,
        tacto: getComputedStyle(document.getElementById('mobile-shell')).touchAction, arrastre: getComputedStyle(document.getElementById('mobile-shell')).overscrollBehaviorY,
    }));
    assert.deepEqual([e.modo, e.movil, e.instalada, e.barra, e.abajo], ['browser', true, false, true, true]);
    assert.doesNotMatch(e.viewport, /user-scalable/);
    assert.match(e.tacto, /pinch-zoom|manipulation/);
    assert.equal(e.arrastre, 'none');
    await captura(tel, 'navegador-inicio');
});

test('atrás del navegador vuelve a la pantalla anterior y cierra primero lo que esté abierto', async () => {
    const r = await tel(async () => {
        const t = ms => new Promise(ok => setTimeout(ok, ms)), pasos = [];
        mobileIr('notes'); await t(100); mobileIr('finances'); await t(100);
        openApuntar(); await t(400);
        history.back(); await t(500); pasos.push(currentView, !!modalEnPantalla());
        history.back(); await t(300); pasos.push(currentView);
        toggleMenuMovil(); await t(400); history.back(); await t(400); pasos.push(currentView, mobileMenuAbierto);
        history.back(); await t(300); pasos.push(currentView);
        return pasos;
    });
    assert.deepEqual(r, ['finances', false, 'notes', 'notes', false, 'calendar']);
});

test('tableta, ordenador y versión clásica siguen como estaban', async () => {
    for (const [ancho, alto, tactil] of [[768, 1024, true], [1440, 900, false]]) {
        const ev = await chrome.pagina(url, ancho, alto, tactil);
        assert.equal(await ev(() => isMobileStandaloneMode()), false, `${ancho} x ${alto}`);
        if (tactil) {
            await ev(() => { localStorage.setItem('bitacora-version-clasica', '1'); });
            const clasica = await chrome.pagina(url, 390, 700, true);
            assert.deepEqual(await clasica(() => [isMobileStandaloneMode(), appEntorno.telefono, /usar la versión móvil/.test(renderSettings())]), [false, true, true]);
            await clasica(() => localStorage.removeItem('bitacora-version-clasica'));
        }
    }
});

test('menú corto: solo en cuentas que empiezan de cero, y se amplía desde el propio menú', async () => {
    const r = await tel(async () => {
        const t = ms => new Promise(ok => setTimeout(ok, ms));
        const filas = () => [...document.querySelectorAll('#m-menu section:not(.m-mtarjeta-ajustes) .m-mfila-txt')].map(x => x.textContent);
        const antes = filas().length;
        const guardado = { entries, notes, tx: financePro.transactions, bienvenida };
        // Con datos, la bienvenida no recorta nada.
        bienvenida = null; openBienvenida(); await terminarBienvenida(); await t(400);
        const conDatos = !!configApartados().menuCorto;
        // De cero, sí.
        entries = []; notes = []; financePro.transactions = []; bienvenida = null; apartadosConfig = null;
        openBienvenida(); bienvenidaBorrador.perfil = 'estudiante'; await terminarBienvenida(); await t(400);
        entries = guardado.entries; notes = guardado.notes; financePro.transactions = guardado.tx;
        toggleMenuMovil(); await t(400);
        const corto = filas();
        mobileMenuAlternarMas();
        const mas = filas().length;
        mobileMenuMover('compra', true);
        return { antes, conDatos, corto, mas, barra: barraPrincipales(), foco: document.activeElement.className };
    });
    await pausa(300);
    await captura(tel, 'menu-corto-abierto');
    assert.equal(r.conDatos, false);
    assert.ok(r.antes > 20);
    assert.deepEqual(r.corto, ['inicio', 'planificador', 'notas', 'finanzas', 'estudios', 'avisos', 'ajustes', 'más apartados']);
    assert.ok(r.mas >= 26, String(r.mas));
    assert.deepEqual(r.barra, ['calendar', 'planner', 'compra', 'notes', 'finances', 'studies']);
    assert.match(r.foco, /m-mfila/);
    const e = await tel(async () => { mobileMenuAlternarMas(); await new Promise(ok => setTimeout(ok, 300)); return document.querySelectorAll('#m-menu .m-mfila').length; });
    await captura(tel, 'menu-corto');
    assert.ok(e < 12);
    assert.ok(await tel(async () => { await ponerMenuCorto(false); const n = document.querySelectorAll('#m-menu .m-mfila').length; toggleMenuMovil(); return n; }) > 20);
});
