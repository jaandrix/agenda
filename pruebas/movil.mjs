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

test('«cuéntame tu semana.» enseña cada cosa, deja cambiarla y la crea solo al confirmar', async () => {
    const r = await tel(async () => {
        const t = ms => new Promise(ok => setTimeout(ok, ms)), antes = entries.length;
        bienvenida = null; openBienvenida(); await t(300);
        bienvenidaPaso = BIENVENIDA_PASOS.indexOf('semana'); bienvenidaRepintar();
        const vacio = document.getElementById('bv-seguir').textContent;
        const campo = document.querySelector('#bienvenida textarea');
        campo.value = 'el martes dentista a las 5, comprar pan y leche, cena con marta el viernes a las 9 y 12 euros de gasolina';
        bienvenidaEscribir();
        const vista = [...document.querySelectorAll('#bienvenida .apuntar-resumen')].map(x => x.textContent);
        return { vacio, vista, seguir: document.getElementById('bv-seguir').textContent, sinCrear: entries.length === antes, antes };
    });
    await pausa(200);
    await captura(tel, 'bienvenida-semana');
    assert.equal(r.vacio, 'ahora no →');
    assert.equal(r.seguir, 'apuntar y seguir →');
    assert.equal(r.vista.length, 4, r.vista.join(' | '));
    assert.equal(r.sinCrear, true);
    const e = await tel(async antes => {
        // La cena, como tarea en vez de evento.
        apuntarElegidos[2] = 'nota'; pintarVistaApunteYa();
        await bienvenidaApuntar();
        const paso = BIENVENIDA_PASOS[bienvenidaPaso], hechas = [...bienvenidaBorrador.apuntado];
        bienvenidaIr(-1);
        const otra = document.querySelector('#bienvenida textarea').value;
        bienvenidaPaso = 4; await terminarBienvenida();
        return { paso, hechas, otra, dentista: entries.slice(antes).map(x => x.title), nota: notes.some(n => /marta/i.test(n.content)), gasto: financePro.transactions.at(-1).amount };
    }, r.antes);
    assert.equal(e.paso, 'contigo'); assert.equal(e.hechas.length, 4, e.hechas.join(' | ')); assert.equal(e.otra, '');
    assert.deepEqual(e.dentista, ['Dentista']); assert.equal(e.nota, true); assert.equal(e.gasto, 12);
});
