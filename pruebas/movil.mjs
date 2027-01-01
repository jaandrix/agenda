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
        const filas = () => [...document.querySelectorAll('#m-menu section:not(.m-mtarjeta-ajustes) :is(.m-mfila-txt, .m-caja > span)')].map(x => x.textContent);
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
    assert.deepEqual(r.corto, ['plan', 'notas', 'finanzas', 'estudios', 'avisos', 'ajustes', 'más apartados']);
    assert.ok(r.mas >= 26, String(r.mas));
    assert.deepEqual(r.barra, ['calendar', 'planner', 'compra', 'notes', 'finances', 'studies']);
    assert.match(r.foco, /m-mfila/);
    const e = await tel(async () => { mobileMenuAlternarMas(); await new Promise(ok => setTimeout(ok, 300)); return document.querySelectorAll('#m-menu :is(.m-mfila, .m-caja)').length; });
    await captura(tel, 'menu-corto');
    assert.ok(e < 12);
    assert.ok(await tel(async () => { await ponerMenuCorto(false); const n = document.querySelectorAll('#m-menu :is(.m-mfila, .m-caja)').length; toggleMenuMovil(); return n; }) > 20);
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

test('buscar en el móvil: mismo motor que el ordenador y cada resultado abre lo suyo', async () => {
    const r = await tel(async () => {
        const t = ms => new Promise(ok => setTimeout(ok, ms)), salida = {};
        entries.push({ id: 'b_libro', type: 'book', title: 'Película de papel', status: 'Leyendo', tags: [] });
        entries.push({ id: 'b_med', type: 'event', eventType: 'salud', title: 'Dentista del centro', date: todayISO(), time: '10:00' });
        links.push({ id: 'b_link', title: 'Recetas de otoño', url: 'https://ejemplo.es' });
        notes.push({ id: 'b_carta', suelta: true, content: 'secreto-carta para dentro de un año', carta: { hasta: '2030-01-01' } });
        toggleMenuMovil(); await t(400);
        document.querySelector('.m-menu-buscar').click(); await t(500);
        const buscar = q => { document.getElementById('buscar-texto').value = q; pintarBuscar(); return [...document.querySelectorAll('.buscar-tit')].map(x => x.textContent); };
        salida.medico = buscar('medico'); salida.sinTilde = buscar('pelicula de'); salida.carta = buscar('secreto-carta'); salida.apartado = buscar('finanzas');
        const abrir = async (q, titulo) => { if (!document.getElementById('buscar-texto')) { openBuscar(); await t(300); } buscar(q); buscarAbrir(buscarLista.findIndex(c => c.titulo === titulo)); await t(500); const x = document.querySelector('#modal-container .modal-sheet')?.innerText || ''; const d = [currentView, x, document.querySelector('#modal-container input')?.value || '']; return d; };
        salida.evento = await abrir('medico', 'Dentista del centro');
        history.back(); await t(500); salida.trasAtras = [modalEnPantalla(), mobileMenuAbierto];
        salida.enlace = await abrir('otoño', 'Recetas de otoño');
        closeModal(); await t(300);
        salida.pendiente = await abrir('cita en el taller', 'Pedir cita en el taller');
        salida.senalada = document.querySelector('.recien-buscada')?.textContent || '';
        openBuscar(); await t(400); buscar('mercadona');
        return salida;
    });
    await pausa(200);
    await captura(tel, 'buscar');
    assert.ok(r.medico.includes('Dentista del centro'), r.medico.join());
    assert.ok(r.sinTilde.includes('Película de papel'), r.sinTilde.join());
    assert.deepEqual(r.carta, []);
    assert.equal(r.apartado[0], 'finanzas');
    assert.match(r.evento[1], /Dentista del centro/);
    assert.deepEqual(r.trasAtras, [false, false]);
    assert.equal(r.enlace[0], 'links'); assert.match(r.enlace[1] + r.enlace[2], /Recetas de otoño|ejemplo/);
    assert.equal(r.pendiente[0], 'planner'); assert.match(r.senalada, /taller/);
});

test('borrar no pregunta, «deshacer.» lo devuelve y la papelera lo recupera', async () => {
    const r = await tel(async () => {
        const t = ms => new Promise(ok => setTimeout(ok, ms)), s = {};
        closeModal(); await t(400);
        window.confirm = () => { throw new Error('ha preguntado'); };
        await switchView('calendar'); openEntryDetail('b_med'); await t(300);
        await deleteEntry('b_med'); await t(500);
        s.aviso = document.getElementById('toast').innerText; s.fuera = !entradaPorId('b_med');
        document.querySelector('#toast button').click(); await t(300);
        s.vuelve = !!entradaPorId('b_med'); s.vacia = papelera.length;
        await deleteEntry('b_med'); await deleteHabit('ct_h'); const id = studies.subjects.find(x => x.id === 'ct_s').id; openSubjectDetail(id); await t(200);
        await removeSubjectItem(id, 'exams', 0); s.examenes = document.getElementById('studies-block-exams-ct_s').querySelectorAll('input').length;
        document.querySelector('#toast button').click(); await t(300); s.examenesTras = document.getElementById('studies-block-exams-ct_s').querySelectorAll('input').length;
        await deleteFinanceProTransaction(financePro.transactions[0].id);
        openPapelera(); await t(700);
        s.filas = document.querySelectorAll('.papelera-fila').length;
        return s;
    });
    await captura(tel, 'papelera');
    const f = await tel(async () => {
        const t = ms => new Promise(ok => setTimeout(ok, ms));
        [...document.querySelectorAll('.papelera-fila')].find(x => /Estirar/.test(x.innerText)).querySelector('button').click(); await t(300);
        const s = [habits.some(h => h.id === 'ct_h'), document.querySelectorAll('.papelera-fila').length];
        let preguntas = 0; window.confirm = () => (preguntas++, true);
        await papeleraVaciar(); return [...s, preguntas, papelera.length];
    });
    assert.match(r.aviso, /Borrado: Dentista del centro\.\s+deshacer\./);
    assert.deepEqual([r.fuera, r.vuelve, r.vacia, r.filas], [true, true, 0, 3]);
    assert.ok(r.examenesTras > r.examenes);
    assert.deepEqual(f, [true, 2, 1, 0]);
});

test('traer tareas de Todoist: vista previa antes de crear y «deshacer.»', async () => {
    const r = await tel(async () => {
        const t = ms => new Promise(ok => setTimeout(ok, ms)), n = () => dayPlanner.backlog.length;
        openVengoDe(); await t(300);
        [...document.querySelectorAll('.vengo-fila')].find(x => /Todoist/.test(x.innerText)).querySelector('button').click(); await t(900);
        const d = new DataTransfer(), campo = document.getElementById('importar-tareas-archivo'), antes = n();
        d.items.add(new File(['TYPE,CONTENT,PRIORITY,INDENT,DATE\ntask,Renovar el DNI <i>,1,1,\ntask,Pedir cita,4,2,\ntask,Cambiar las sábanas,4,1,every monday\ntask,Devolver los libros,3,1,2020-01-08\n'], 'Casa.csv', { type: 'text/csv' }));
        campo.files = d.files; campo.dispatchEvent(new Event('change')); await t(400);
        return { filas: [...document.querySelectorAll('.importar-fila')].map(x => x.innerText.replace(/\s+/g, ' ')), boton: document.getElementById('importar-tareas-boton').textContent, creadas: n() - antes, inyectado: !!document.querySelector('.importar-fila i') };
    });
    await captura(tel, 'importar');
    const f = await tel(async () => {
        const t = ms => new Promise(ok => setTimeout(ok, ms)), antes = dayPlanner.backlog.length;
        document.getElementById('importar-tareas-boton').click(); await t(600);
        const hechas = dayPlanner.backlog.length - antes;
        document.querySelector('#toast button').click(); await t(300);
        return [hechas, dayPlanner.backlog.length - antes, currentView];
    });
    assert.equal(r.filas.length, 3); assert.match(r.filas[0], /Renovar el DNI <i> sin día, Casa, prioridad alta, 1 subtarea/); assert.match(r.filas[1], /los lunes/);
    assert.deepEqual([r.boton, r.creadas, r.inyectado], ['traer 3.', 0, false]);
    assert.deepEqual(f, [2, 0, 'planner']);
});

test('la fila «avisos» del menú dice cuántos hay sin ver', async () => {
    const r = await tel(async () => {
        const cuenta = () => [...document.querySelectorAll('#m-menu :is(.m-mfila, .m-caja)')].find(x => /^avisos/.test(x.querySelector('.m-mfila-txt, span').textContent))?.querySelector('.m-mfila-cuenta')?.textContent || '';
        const t = ms => new Promise(ok => setTimeout(ok, ms));
        closeModal(); await t(400);
        if (mobileMenuAbierto) { toggleMenuMovil(); await t(400); }
        entries.push({ id: 'evt_aviso', type: 'event', title: 'Dentista', date: todayISO(), time: '23:59', tags: [] });
        toggleMenuMovil(); await t(400);
        const antes = cuenta(), items = computeNotifItems(), sin = items.filter(i => !avisosEstado().vistos.has(i.clave)).length;
        avisosMarcarVistos(items); toggleMenuMovil(); await t(400); toggleMenuMovil(); await t(400);
        const despues = cuenta(); toggleMenuMovil(); await t(400);
        return { antes, sin, despues };
    });
    assert.ok(r.sin > 0); assert.equal(r.antes, String(r.sin)); assert.equal(r.despues, '');
});

test('con las cifras ocultas no queda ningún importe a la vista, tampoco en las ventanas, y el ojo las devuelve', async () => {
    const r = await tel(async () => {
        const t = ms => new Promise(ok => setTimeout(ok, ms));
        const vistos = raiz => { const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT), l = []; while (w.nextNode()) { const x = w.currentNode, p = x.parentElement; if (/\d\s?€/.test(x.nodeValue) && !p.closest('option, script') && (p.closest('svg') ? getComputedStyle(p).fill : getComputedStyle(p).color) !== 'rgba(0, 0, 0, 0)') l.push(x.nodeValue.trim()); } return l; };
        closeModal(); await t(400);
        blurFinances = true; currentView = 'finances'; const fuera = [];
        for (const p of ['cuentas', 'movimientos', 'planificacion', 'resumen']) { financeTab = p; render(); await t(150); fuera.push(...vistos(document.getElementById('mobile-shell'))); }
        openFinanceProAllTxModal(); await t(400);
        const ventana = vistos(document.getElementById('modal-container')), tapadas = document.querySelectorAll('#modal-container .cifra').length;
        closeModal(); await t(400);
        document.querySelector('.m-ojo').click(); await t(200);
        return { fuera, ventana, tapadas, ocultas: document.body.classList.contains('cifras-ocultas'), blur: blurFinances };
    });
    assert.deepEqual([r.fuera, r.ventana, r.ocultas, r.blur], [[], [], false, false]);
    assert.ok(r.tapadas > 0);
});

test('en el historial de la bandeja, un texto largo no pisa la fecha', async () => {
    const r = await tel(async () => {
        const largo = 'corregido el movimiento de la compra del sábado en el supermercado, con su categoría, su cuenta y la nota que faltaba';
        registroConector.unshift({ id: 'ct_l1', cuando: new Date().toISOString(), resumen: largo, origen: 'validado', deshacer: { tipo: 'x' } }, { id: 'ct_l2', cuando: new Date().toISOString(), resumen: 'tarea. comprar pan', origen: 'auto' });
        mobileIr('bandeja'); await new Promise(ok => setTimeout(ok, 600));
        return [...document.querySelectorAll('#mobile-shell .bandeja-hist-fila')].slice(0, 2).map(f => [...f.children].map(x => { const c = document.createRange(); c.selectNodeContents(x); const b = c.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; }).filter(b => b[2] > b[0]));
    });
    await captura(tel, 'bandeja-historial');
    assert.equal(r.length, 2); assert.equal(r[0].length, 4);
    for (const f of r) f.forEach((a, i) => f.slice(i + 1).forEach(b => assert.ok(a[2] <= b[0] + 1 || b[2] <= a[0] + 1 || a[3] <= b[1] + 1 || b[3] <= a[1] + 1, JSON.stringify([a, b]))));
    assert.ok(r[0].every(b => b[2] <= 390));
});
