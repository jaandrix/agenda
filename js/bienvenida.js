// ============================================================
//  BIENVENIDA Y PREGUNTA DE LOS 7 DÍAS
//  - Bienvenida: seis pasos la primera vez que entra una cuenta nueva
//    (nombre, perfil, apartados, primera tarea, llevarla contigo, listo).
//    Se marca en `bienvenida` (sincronizado) para no repetirla en otro
//    dispositivo. Las cuentas legado no la ven: ya conocen la app.
// ============================================================
const BIENVENIDA_PASOS = ['hola', 'perfil', 'apartados', 'primero', 'contigo', 'listo'];
let bienvenidaPaso = 0;
let bienvenidaBorrador = null;

// Quien crea la cuenta desde la portada de un público (/estudiantes/, /trabajo/...) encuentra ese perfil ya marcado.
// Se guarda porque al confirmar el correo la app se abre con otra dirección. /finanzas/ no dice si estudia o trabaja.
const PERFIL_DE_PORTADA = { estudiantes: 'estudiante', profes: 'trabajador', trabajo: 'trabajador' };
(function guardarPerfilDelAlta() {
    const q = new URLSearchParams(location.search);
    const perfil = q.has('alta') && PERFIL_DE_PORTADA[q.get('perfil')];
    if (perfil) { try { localStorage.setItem('bitacora-alta-perfil', perfil); } catch (e) { /* sin almacenamiento */ } }
})();

function comprobarBienvenida() {
    if (bienvenida || !cuentaActual || cuentaActual.estado === 'legado' || modoSinConexion || cuentaActual.sinRed) return;
    openBienvenida();
}

function openBienvenida() {
    const cfg = configApartados();
    let delAlta = null;
    try { delAlta = localStorage.getItem('bitacora-alta-perfil'); } catch (e) { /* sin almacenamiento */ }
    if (delAlta && !apartadosConfig?.perfil) cfg.perfil = delAlta;
    bienvenidaBorrador = { nombre: (nombrePublico || userName || '').trim(), perfil: cfg.perfil, opcionales: { ...cfg.opcionales }, tarea: '', ejemplo: false };
    bienvenidaPaso = 0;
    showModal(`<div class="bienvenida" id="bienvenida">${renderBienvenidaPaso()}</div>`);
    document.querySelector('#modal-container .modal-sheet')?.classList.add('bienvenida-sheet');
}
function esDispositivo() {
    const ua = navigator.userAgent;
    if (/iphone|ipad|ipod/i.test(ua)) return 'ios';
    if (/android/i.test(ua)) return 'android';
    return 'ordenador';
}

function renderBienvenidaPaso() {
    const b = bienvenidaBorrador;
    const paso = BIENVENIDA_PASOS[bienvenidaPaso];
    let cuerpo = '';
    if (paso === 'hola') {
        cuerpo = `
            <div class="bienvenida-marca">bitácora.</div>
            <h2>tu vida, en un solo sitio.</h2>
            <p>Tu calendario, tus tareas, tus finanzas, tus estudios y tus planes, conectados entre sí: lo que apuntas en un sitio aparece donde hace falta. Sin anuncios.</p>
            <div class="bienvenida-promesas"><span>sin anuncios.</span><span>tus datos son tuyos.</span><span>exportas todo cuando quieras.</span></div>
            <label class="bienvenida-label" for="bv-nombre">¿cómo te llamas?</label>
            <input id="bv-nombre" class="modal-input" value="${escapeHtml(b.nombre)}" placeholder="Tu nombre" autocomplete="given-name" onkeydown="if(event.key==='Enter')bienvenidaIr(1)">`;
    } else if (paso === 'perfil') {
        cuerpo = `
            <h2>${b.nombre ? `${escapeHtml(b.nombre.split(' ')[0])}, ¿qué te describe?` : '¿qué te describe?'}</h2>
            <p>Bitácora se adapta: enseña lo que vas a usar y esconde lo demás. Lo puedes cambiar cuando quieras en Ajustes.</p>
            <div class="bienvenida-opciones">${PERFILES.map(p => `
                <button class="bienvenida-opcion ${b.perfil === p.id ? 'activa' : ''}" onclick="bienvenidaBorrador.perfil='${p.id}';if('${p.id}'!=='trabajador')bienvenidaBorrador.opcionales.universidad=bienvenidaBorrador.opcionales.universidad||false;bienvenidaRepintar()">
                    <b>${p.id === 'estudiante' ? 'estudio.' : p.id === 'trabajador' ? 'trabajo.' : 'las dos cosas.'}</b><span>${p.texto}</span>
                </button>`).join('')}</div>`;
    } else if (paso === 'apartados') {
        const opcionales = APARTADOS_OPCIONALES.filter(o => o.view !== 'studies' && o.view !== 'work' && !(o.view === 'universidad' && b.perfil === 'trabajador'));
        cuerpo = `
            <h2>elige qué quieres ver.</h2>
            <p>Siempre tienes calendario, planificador, rutinas, notas, eventos, finanzas, ocio, viajes y social. Estos son opcionales:</p>
            <div class="bienvenida-lista">${opcionales.map(o => `
                <label class="bienvenida-fila">
                    <span><b>${o.titulo}</b><small>${o.texto}</small></span>
                    <button class="finance-pro-switch ${b.opcionales[o.view] ? 'on' : ''}" role="switch" aria-checked="${!!b.opcionales[o.view]}" onclick="event.preventDefault();bienvenidaBorrador.opcionales['${o.view}']=!bienvenidaBorrador.opcionales['${o.view}'];bienvenidaRepintar()" aria-label="${o.titulo}"><span class="finance-pro-switch-knob"></span></button>
                </label>`).join('')}</div>`;
    } else if (paso === 'primero') {
        cuerpo = `
            <h2>apunta lo primero.</h2>
            <p>¿Qué tienes que hacer hoy? Lo pondremos en tu planificador. Es la forma más rápida de empezar a usar Bitácora.</p>
            <input id="bv-tarea" class="modal-input" value="${escapeHtml(b.tarea)}" placeholder="Llamar al dentista, entregar la práctica..." onkeydown="if(event.key==='Enter')bienvenidaIr(1)">
            <div class="bienvenida-pista">Más tarde, <b>apuntar</b> (el botón «+ apuntar.», el + del móvil o la tecla espacio en el ordenador) te deja apuntar cualquier cosa desde cualquier sitio.</div>`;
    } else if (paso === 'contigo') {
        const disp = esDispositivo();
        const instalada = appInstalada();
        const instrucciones = {
            ios: 'En Safari, pulsa <b>Compartir</b> (el cuadrado con la flecha) y elige <b>Añadir a pantalla de inicio</b>. Ábrela desde ese icono: tendrás Bitácora como una app más y podrás recibir avisos.',
            android: 'En Chrome, abre el menú <b>⋮</b> y elige <b>Instalar aplicación</b> (o «Añadir a pantalla de inicio»).',
            ordenador: 'En Chrome o Edge, pulsa el icono de <b>instalar</b> de la barra de direcciones. Bitácora se abrirá en su propia ventana y la puedes anclar a la barra de tareas como cualquier programa.',
        }[disp];
        cuerpo = `
            <h2>llévala contigo.</h2>
            <p>Bitácora funciona en el ordenador y en el móvil, con los mismos datos al momento.</p>
            <div class="bienvenida-bloque">
                <b>${instalada ? 'ya la tienes instalada.' : disp === 'ordenador' ? 'instálala en el ordenador.' : 'ponla en tu pantalla de inicio.'}</b>
                ${instalada ? '<span>Perfecto: así se abre como una app más.</span>' : `<span>${instrucciones}</span>`}
                ${!instalada && disp === 'ordenador' ? '<button class="btn-secondary" style="width:auto;margin-top:10px" onclick="handlePwaInstallClick()">instalar bitácora.</button>' : ''}
            </div>
            <div class="bienvenida-bloque">
                <b>activa los avisos.</b>
                <span>Un resumen cada mañana y un aviso una hora antes de cada evento.${disp === 'ios' && !instalada ? ' En iPhone, los avisos solo funcionan con Bitácora añadida a la pantalla de inicio.' : ''}</span>
                ${disp === 'ios' && !instalada ? '' : '<button class="btn-secondary" style="width:auto;margin-top:10px" onclick="enablePushNotifications().then(ok => { if (ok) showToast(\'Avisos activados\'); })">activar avisos.</button>'}
            </div>`;
    } else {
        cuerpo = `
            <h2>todo listo.</h2>
            <p>Ya puedes empezar.</p>
            <div class="bienvenida-bloque">
                <b>¿quieres verla con una semana de ejemplo?</b>
                <span>Una cena, un viaje, unos gastos y un examen inventados, para ver desde ya cómo se conecta todo. Se quita cuando quieras con «empezar con lo mío.» y solo se borra el ejemplo.</span>
                <div class="bienvenida-ejemplo">
                    <button type="button" class="profe-chip ${b.ejemplo ? '' : 'activa'}" onclick="bienvenidaBorrador.ejemplo=false;bienvenidaRepintar()">no, empiezo vacía.</button>
                    <button type="button" class="profe-chip ${b.ejemplo ? 'activa' : ''}" onclick="bienvenidaBorrador.ejemplo=true;bienvenidaRepintar()">sí, enséñamela.</button>
                </div>
            </div>
            <div class="bienvenida-bloque">
                <b>¿por dónde sigo?</b>
                <span>Añade tus eventos y clases, prueba Social para dividir gastos con tus amigos y, si usas Claude o ChatGPT, conéctalos en Bandeja para apuntar cosas hablando.</span>
            </div>
            <button class="btn-secondary" style="width:auto" onclick="terminarBienvenida(true)">abrir la guía.</button>`;
    }
    const ultimo = bienvenidaPaso === BIENVENIDA_PASOS.length - 1;
    return `
        <div class="bienvenida-progreso">${BIENVENIDA_PASOS.map((_, i) => `<span class="${i <= bienvenidaPaso ? 'hecho' : ''}"></span>`).join('')}</div>
        <div class="bienvenida-cuerpo">${cuerpo}</div>
        <div class="bienvenida-nav">
            ${bienvenidaPaso ? '<button class="btn-secondary" onclick="bienvenidaIr(-1)">← atrás.</button>' : '<button class="bienvenida-saltar" onclick="terminarBienvenida()">saltar.</button>'}
            <button class="btn-modal-primary" onclick="${ultimo ? 'terminarBienvenida()' : 'bienvenidaIr(1)'}">${ultimo ? 'empezar.' : 'siguiente →'}</button>
        </div>`;
}

function bienvenidaLeer() {
    const b = bienvenidaBorrador;
    const nombre = document.getElementById('bv-nombre');
    if (nombre) b.nombre = nombre.value.trim();
    const tarea = document.getElementById('bv-tarea');
    if (tarea) b.tarea = tarea.value.trim();
}

// Al tocar un interruptor de la lista se repinta el paso, pero sin volver arriba: se guarda dónde estaba cada zona
// con scroll (la hoja y la lista) y se devuelve ahí.
function bienvenidaRepintar() {
    const el = document.getElementById('bienvenida');
    if (!el) return;
    const zonas = [el.closest('.modal-sheet'), el, el.querySelector('.bienvenida-cuerpo'), el.querySelector('.bienvenida-lista')];
    const antes = zonas.map(z => z?.scrollTop || 0);
    el.innerHTML = renderBienvenidaPaso();
    [el.closest('.modal-sheet'), el, el.querySelector('.bienvenida-cuerpo'), el.querySelector('.bienvenida-lista')].forEach((z, i) => { if (z && antes[i]) z.scrollTop = antes[i]; });
}

function bienvenidaIr(delta) {
    bienvenidaLeer();
    bienvenidaPaso = Math.max(0, Math.min(BIENVENIDA_PASOS.length - 1, bienvenidaPaso + delta));
    bienvenidaRepintar();
    enfocarSiTeclado(() => document.querySelector('#bienvenida input'));
}

async function terminarBienvenida(abrirGuia) {
    bienvenidaLeer();
    const b = bienvenidaBorrador;
    if (b.nombre && !userName) userName = b.nombre;
    // Menú corto solo en una cuenta que empieza de cero: a quien ya usa la app no se le quita nada de la vista.
    const estrena = !bienvenida && !apartadosConfig?.barra && !entries.length && !notes.length && !(financePro?.transactions || []).length;
    apartadosConfig = { ...configApartados(), ...(estrena ? { menuCorto: true, barra: menuCortoPorPerfil(b.perfil) } : {}), perfil: b.perfil, opcionales: { ...b.opcionales, studies: b.perfil !== 'trabajador', work: b.perfil !== 'estudiante' } };
    if (b.tarea) {
        const ahora = new Date();
        const hora = `${String(Math.min(23, ahora.getHours() + 1)).padStart(2, '0')}:00`;
        plannerItemsForOffset(0).push({ id: 'planner_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7), time: hora, title: b.tarea, notes: '', done: false });
    }
    if (b.ejemplo && !hayEjemplo()) cargarEjemplo(b.perfil);
    bienvenida = new Date().toISOString();
    try { localStorage.removeItem('bitacora-alta-perfil'); } catch (e) { /* sin almacenamiento */ }
    closeModal();
    renderAllNavs();
    render();
    // En una cuenta recién creada, el calendario llegó a quedarse en blanco hasta recargar tras cargar la semana de
    // ejemplo: se vuelve a pintar cuando la hoja ya se ha ido y tras el primer guardado.
    setTimeout(() => { if (!modalEnPantalla()) render(); }, 350);
    if (abrirGuia) setTimeout(() => openGuia(), 150);
    else if (b.tarea) showToast('Apuntado en tu planificador de hoy');
    try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
    if (!modalEnPantalla()) render();
    if (b.nombre && !nombrePublico) {
        try {
            const { data: { user } } = await sb.auth.getUser();
            const { error } = await sb.from('perfiles_publicos').upsert({ user_id: user.id, nombre_publico: b.nombre, actualizado_en: new Date().toISOString() }, { onConflict: 'user_id' });
            if (!error) nombrePublico = b.nombre;
        } catch (e) { console.error(e); }
    }
}

// ---------- ¿qué echas en falta? (a los 7 días) ----------
// Una sola pregunta, una vez, entre los 7 y los 60 días de la cuenta. La respuesta va a Sugerencias con la marca
// «[7 días]» para distinguirla.
async function comprobarPreguntaFalta() {
    const s = cuentaActual;
    if (!s || s.estado === 'legado' || modoSinConexion) return false;
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return false;
    const edad = (Date.now() - new Date(user.created_at)) / 86400000;
    const clave = 'bitacora-pregunta-falta-' + user.id;
    try { if (edad < 7 || edad > 60 || localStorage.getItem(clave)) return false; } catch (e) { return false; }
    if (modalEnPantalla()) return false;
    showModal(`
        <div class="modal-title">una pregunta.<button class="modal-close" onclick="cerrarPreguntaFalta()" aria-label="Cerrar"><i class='ico ico-x' aria-hidden=true></i></button></div>
        <p class="regalo-intro">Llevas una semana con Bitácora. ¿Qué echas en falta? Lo lee la persona que la hace.</p>
        <textarea id="pregunta-falta" class="modal-input" rows="3" placeholder="Me gustaría que..."></textarea>
        <button class="btn-modal-primary" onclick="enviarPreguntaFalta()">enviar.</button>
        <button class="btn-secondary" style="margin-top:8px" onclick="cerrarPreguntaFalta()">ahora no.</button>`);
    return true;
}
async function cerrarPreguntaFalta() {
    const { data: { user } } = await sb.auth.getUser();
    try { if (user) localStorage.setItem('bitacora-pregunta-falta-' + user.id, 'cerrada'); } catch (e) { /* sin almacenamiento */ }
    closeModal();
}
async function enviarPreguntaFalta() {
    const texto = document.getElementById('pregunta-falta')?.value.trim();
    if (!texto) { showToast('Escribe algo o pulsa «ahora no.»'); return; }
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return;
    const { error } = await sb.from('sugerencias').insert({ user_id: user.id, texto: '[7 días] ' + texto.slice(0, 2000) });
    if (error) { showToast('No se pudo enviar', true); return; }
    try { localStorage.setItem('bitacora-pregunta-falta-' + user.id, 'enviada'); } catch (e) { /* sin almacenamiento */ }
    closeModal();
    showToast('Gracias: llega tal cual');
}

// Una sola ventana por arranque: primero la bienvenida (en su sitio), luego el fin de la prueba y, si no, la pregunta.
// En Safari del iPhone, una tarjeta abajo con los dos pasos para instalarla; la flecha señala el botón de
// compartir, que en el iPhone está en la barra de abajo. Una vez instalada (o descartada) no vuelve a salir.
function avisoInstalarIphone() {
    const ua = navigator.userAgent;
    const enSafariIphone = /iphone|ipod/i.test(ua) && /safari/i.test(ua) && !/crios|fxios|edgios/i.test(ua);
    if (!enSafariIphone || appInstalada() || document.getElementById('instalar-iphone')) return;
    try { if (localStorage.getItem('bitacora-instalar-visto')) return; } catch (_) { return; }
    const t = document.createElement('div');
    t.id = 'instalar-iphone';
    t.setAttribute('role', 'dialog');
    t.setAttribute('aria-label', 'instálala en tu iPhone.');
    t.innerHTML = `<b>instálala en tu iPhone.</b>
        <ol><li>Pulsa el botón de compartir <svg viewBox="0 0 100 100" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M50 4 72 26l-8 8-8-8v38H44V26l-8 8-8-8zM18 40h16v10H28v36h44V50h-6V40h16v56H18z"/></svg>, abajo.</li><li>Elige «Añadir a pantalla de inicio».</li></ol>
        <span class="instalar-iphone-acciones"><button type="button" onclick="cerrarInstalarIphone()">ahora no.</button></span>
        <i class="instalar-iphone-flecha" aria-hidden="true"></i>`;
    document.body.appendChild(t);
}
function cerrarInstalarIphone() {
    try { localStorage.setItem('bitacora-instalar-visto', '1'); } catch (_) { /* sin almacenamiento */ }
    document.getElementById('instalar-iphone')?.remove();
}

async function comprobarAvisosDeArranque() {
    avisoInstalarIphone();
    if (modalEnPantalla()) return;
    await comprobarPreguntaFalta();
}

// «vengo de otra app.»: una guía corta por cada sitio de donde se puede traer algo, con el importador que ya
// existe. Cada «abrir.» lleva al apartado y abre su importador.
const VENGO_DE = [
    ['Google Calendar, iPhone u Outlook', 'Exporta el calendario como .ics (o copia su enlace) y súbelo en Eventos. Se añaden todos los eventos, también los que se repiten.', "switchView('events'); setTimeout(openEventsImportModal, 300)"],
    ['El banco', 'Descarga el extracto de tu cuenta en CSV o Excel desde la web del banco y súbelo en Finanzas. Bitácora reconoce los bancos españoles y cuadra el saldo.', "switchView('finances'); setTimeout(openFinanceProImportModal, 300)"],
    ['Goodreads', 'En Goodreads: My Books → Import and export → Export library. Sube ese CSV en Ocio.', "switchView('culture'); setTimeout(openGoodreadsImportModal, 300)"],
    ['Letterboxd', 'En Letterboxd: Settings → Import & Export → Export your data. Sube el ZIP o el CSV en Ocio.', "switchView('culture'); setTimeout(openLetterboxdImportModal, 300)"],
    ['IMDb (series)', 'Exporta tu lista o tus valoraciones de IMDb en CSV y súbelas en Ocio.', "switchView('culture'); setTimeout(openImdbSeriesImportModal, 300)"],
    ['Anki', 'En Anki: Archivo → Exportar → Notas en texto plano. En Repaso, abre un mazo y pulsa «importar.».', "switchView('estudiar')"],
    ['Notas del móvil, Notion u otra app de notas', 'Copia el texto y pégalo en «apuntar.»: cada línea se convierte en lo que sea (tarea, evento, nota). Si usas Claude o ChatGPT conectado, pásale la exportación y que lo apunte él.', 'openApuntar()'],
    ['Una copia de Bitácora', 'Si exportaste tus datos antes, súbelos en Ajustes → tus datos. Se juntan con lo que ya tienes.', "switchView('settings')"],
];
function openVengoDe() {
    showModal(`<div class="modal-title">vengo de otra app.</div>
        <p class="finance-modal-note" style="margin:0 0 14px">Elige de dónde vienes y te llevo al sitio para traerlo.</p>
        <div class="vengo-lista">${VENGO_DE.map(([t, texto, accion]) => `<div class="vengo-fila"><span><b>${t}</b><small>${texto}</small></span><button type="button" class="btn-secondary" onclick="closeModal(); ${accion}">abrir.</button></div>`).join('')}</div>`);
}
