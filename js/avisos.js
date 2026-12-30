// ============================================================
//  AVISOS DENTRO DE LA APP (28-12, petición de Alejandro)
//  La campana junta lo de hoy, lo que espera algo de ti y lo que llega de otras personas. Cada aviso tiene una clave
//  estable: con ella se recuerda, en este dispositivo, cuáles ya se vieron (y el número se apaga) y cuáles se quitaron.
//  Con la app abierta, además, un evento sale en una tarjeta cuando llega su hora de avisar.
// ============================================================
const NOTIF_ICON_FRIEND = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="7" r="4"/><path d="M2 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2"/><path d="M16 8v6M19 11h-6"/></svg>';
const NOTIF_ICON_REC = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>';
const NOTIF_ICON_TRIP = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12h20"/><path d="M12 2c2.5 2.7 4 6.3 4 10s-1.5 7.3-4 10c-2.5-2.7-4-6.3-4-10s1.5-7.3 4-10z"/></svg>';
const NOTIF_ICON_EVENT = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="3"/><path d="M3 9h18M8 2v4M16 2v4"/></svg>';
const CULTURE_TYPE_TO_TAB = { book: 'books', series: 'series', movie: 'movies', game: 'games' };
const CULTURE_TYPE_LABEL = { book: 'un libro', series: 'una serie', movie: 'una película', game: 'un videojuego' };

// La entrega de un trabajo (evento "Entrega: ...") sigue viva en el
// calendario aunque ya la hayas hecho — solo el aviso de la parte
// superior necesita saber que está completada, para dejar de
// avisar de algo que ya no está pendiente.
function isLinkedAssignmentDone(itemId) {
    if (!dayPlanner || !dayPlanner.days) return false;
    return Object.values(dayPlanner.days).some(list => (list || []).some(p => p.linkedAssignmentId === itemId && p.done));
}

const avisosAlmacen = () => 'bitacora-avisos-' + (copiaUid || '');
let avisosEstadoMemo = null;
function avisosEstado() {
    if (avisosEstadoMemo?.uid === copiaUid) return avisosEstadoMemo;
    let g = null;
    try { g = JSON.parse(localStorage.getItem(avisosAlmacen()) || 'null'); } catch (e) { /* sin almacenamiento */ }
    const lista = l => Array.isArray(l) ? l.map(String) : [];
    return avisosEstadoMemo = { uid: copiaUid, vistos: new Set(lista(g?.vistos)), quitados: new Set(lista(g?.quitados)) };
}
function avisosGuardarEstado() {
    const e = avisosEstado(), ultimos = s => [...s].slice(-300);
    try { localStorage.setItem(avisosAlmacen(), JSON.stringify({ vistos: ultimos(e.vistos), quitados: ultimos(e.quitados) })); } catch (err) { /* sin almacenamiento */ }
}

const avisosDia = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return isoLocal(d); };

function avisosFaltan(min) {
    if (min <= 0) return 'ahora';
    if (min < 60) return `en ${min} min`;
    const h = Math.floor(min / 60), m = min % 60;
    return `en ${h} h${m ? ` y ${m} min` : ''}`;
}

const avisosMinutosHasta = e => Math.round((new Date(`${e.date}T${e.time}:00`) - Date.now()) / 60000);

// Los avisos de dinero, documentos y exámenes recorren todos los movimientos: se rehacen como mucho cada cinco minutos.
let avisosPendientesMemo = null;
function avisosPendientesTexto() {
    if (avisosPendientesMemo && Date.now() - avisosPendientesMemo.hora < 300000 && avisosPendientesMemo.uid === copiaUid) return avisosPendientesMemo.lista;
    let lista = [];
    try { lista = avisosProximos([]); } catch (e) { console.error(e); }
    avisosPendientesMemo = { hora: Date.now(), uid: copiaUid, lista };
    return lista;
}

function computeNotifItems() {
    const items = [], hoy = todayISO(), manana = avisosDia(hoy, 1);
    const quiere = tipo => preferenciasAvisos[tipo] !== false;
    const poner = (grupo, clave, icon, iconClass, title, sub, ir, date = '') => items.push({ grupo, clave, icon, iconClass, title, sub, date, onClick: () => { closeNotifPanel(); ir(); } });
    const { birthdays, exams, events } = getTodayAlerts();

    // Los trabajos ya hechos y lo que empezó hace más de una hora no avisan de nada.
    events.filter(e => !(e.linkedKind === 'assignments' && isLinkedAssignmentDone(e.linkedItemId)))
        .map(e => ({ e, min: e.time ? avisosMinutosHasta(e) : null })).filter(x => x.min === null || x.min > -60)
        .forEach(({ e, min }) => poner('hoy', `ev|${e.id}|${hoy}|${e.time || ''}`, NOTIF_ICON_EVENT, 'icon-event', e.title,
            [e.time ? `${e.time}, ${avisosFaltan(min)}` : 'hoy', e.place || ''].filter(Boolean).join(', '), () => navigateToEntry(e.id), hoy + 'T' + (e.time || '00:00')));
    if (quiere('estudios')) {
        exams.forEach(x => poner('hoy', `ex|${x.subjectId}|${x.title}|${hoy}`, NOTIF_ICON_EVENT, 'icon-event', `Examen: ${x.title || x.subject}`, `hoy, ${x.subject}`, () => switchView('studies'), hoy));
        (studies?.subjects || []).forEach(s => (s.exams || []).filter(x => x?.date === manana).forEach(x => poner('hoy', `ex|${s.id}|${x.title}|${manana}`, NOTIF_ICON_EVENT, 'icon-event', `Examen: ${x.title || s.name}`, `mañana, ${s.name}`, () => switchView('studies'), manana)));
    }
    if (quiere('cumpleanos')) {
        const cumple = (e, cuando, dia) => poner('hoy', `cu|${e.id}|${dia}`, BIRTHDAY_ICON_CAKE, 'icon-friend', `Cumpleaños de ${e.title}`, cuando, () => switchView('avisos'), dia);
        birthdays.forEach(e => cumple(e, 'hoy', hoy));
        entries.filter(e => e.type === 'birthday' && e.birthDate && cumpleEnAnio(e.birthDate, manana.slice(0, 4)) === manana).forEach(e => cumple(e, 'mañana', manana));
    }

    if (bandejaPendiente.length) poner('pendiente', `ba|${bandejaPendiente.map(f => f.id).join()}`.slice(0, 200), NOTIF_ICON_EVENT, '', bandejaPendiente.length === 1 ? 'Un cambio espera tu visto bueno' : `${bandejaPendiente.length} cambios esperan tu visto bueno`, 'bandeja ia.', () => switchView('bandeja'));
    const sinDar = apartadoVisible('profesorado') && typeof profePendientes === 'function' ? profePendientes().length : 0;
    if (sinDar) poner('pendiente', `pr|${hoy}|${sinDar}`, NOTIF_ICON_EVENT, 'icon-event', sinDar === 1 ? 'Una tarea de clase sin dar' : `${sinDar} tareas de clase sin dar`, 'ponlas en otro día o descártalas.', () => switchView('profesorado'));
    avisosPendientesTexto().forEach(a => {
        const vista = /switchView\('(\w+)'\)/.exec(a.accion)?.[1];
        if (!vista || !apartadoVisible(vista)) return;
        const texto = new DOMParser().parseFromString(a.frase, 'text/html').body.textContent;
        poner('pendiente', `pe|${hoy.slice(0, 7)}|${texto.replace(/[\d.,]+/g, '#')}`.slice(0, 160), NOTIF_ICON_EVENT, 'icon-event', texto, '', () => switchView(vista));
    });

    solicitudesRecibidas.forEach(s => poner('amigos', `so|${s.id}`, NOTIF_ICON_FRIEND, 'icon-friend', `${s.nombre || 'Alguien'} quiere ser tu amigo`, 'solicitud de amistad.', () => switchView('friends'), s.creado_en));
    eventosCompartidosRecibidos.forEach(e => poner('amigos', `ec|${e.id}`, NOTIF_ICON_EVENT, 'icon-event', `${e.nombre || 'Un amigo'} te comparte «${e.evento?.title || 'un evento'}»`, 'evento compartido.', () => { switchView('friends'); setSocialTab('eventos'); }, e.creado_en));
    recomendaciones.forEach(r => poner('amigos', `re|${r.id}`, NOTIF_ICON_REC, 'icon-rec', `${r.remitente_nombre || 'Un amigo'} te recomendó ${CULTURE_TYPE_LABEL[r.tipo] || 'algo'}`, r.entrada?.title || '', () => {
        cultureTab = CULTURE_TYPE_TO_TAB[r.tipo] || 'books';
        cultureSharedMode = true;
        switchView('culture');
    }, r.creado_en));
    viajesCompartidos.forEach(v => poner('amigos', `vi|${v.id}`, NOTIF_ICON_TRIP, 'icon-trip', `${v.remitente_nombre || 'Un amigo'} te compartió un viaje`, v.viaje?.title || '', () => switchView('travels'), v.creado_en));
    listasOcioCompartidas.forEach(l => poner('amigos', `li|${l.id}`, NOTIF_ICON_TRIP, 'icon-trip', `${l.remitente_nombre || 'Un amigo'} te compartió una lista`, l.lista?.name || '', () => { cultureTab = 'lists'; window._selectedCultureList = null; switchView('culture'); }, l.creado_en));

    // Lo de hoy, por hora; lo que llega de otros, lo último primero.
    const orden = { hoy: 0, pendiente: 1, amigos: 2 };
    items.sort((a, b) => orden[a.grupo] - orden[b.grupo] || (a.grupo === 'hoy' ? String(a.date).localeCompare(String(b.date)) : String(b.date || '').localeCompare(String(a.date || ''))));
    const { quitados } = avisosEstado();
    return items.filter(it => !quitados.has(it.clave));
}

const NOTIF_GRUPOS = { hoy: 'hoy y mañana.', pendiente: 'pendiente.', amigos: 'de tus amigos.' };

function renderNotifPanelHtml() {
    const items = computeNotifItems(), { vistos } = avisosEstado();
    window._notifItems = items;
    if (!items.length) return `
        <div class="notif-empty">
            <svg class="notif-empty-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
            nada por ahora.
        </div>`;
    let grupo = '';
    return items.map((it, i) => {
        const cab = it.grupo !== grupo ? `<div class="notif-panel-title" data-clave="grupo-${it.grupo}"><span>${NOTIF_GRUPOS[grupo = it.grupo]}</span>${i ? '' : '<button type="button" class="notif-quitar-todos" onclick="avisosQuitarTodos(event)">quitar todos.</button>'}</div>` : '';
        return `${cab}<div class="notif-item ${vistos.has(it.clave) ? '' : 'nuevo'}" data-clave="${escapeHtml(it.clave)}">
            <button type="button" class="notif-item-abrir" onclick="window._notifItems[${i}].onClick()">
                <span class="notif-item-icon ${it.iconClass}" aria-hidden="true">${it.icon}</span>
                <span class="notif-item-body"><span class="notif-item-title">${escapeHtml(it.title)}</span>${it.sub ? `<span class="notif-item-sub">${escapeHtml(it.sub)}</span>` : ''}</span>
            </button>
            <button type="button" class="notif-item-quitar" onclick="avisosQuitar(event,${i})" aria-label="Quitar este aviso" title="Quitar"><i class="ico ico-x" aria-hidden="true"></i></button>
        </div>`;
    }).join('');
}

// Los mismos avisos se ven en la campana y en el apartado «avisos.» (en el móvil no hay campana).
// Lo que se quita sale hacia un lado, lo de debajo sube a su sitio y el panel se ajusta; lo que vuelve (deshacer) aparece.
const avisosSitios = () => document.querySelectorAll('#notif-panel.open, #avisos-para-ti');
const AVISOS_CURVA = 'cubic-bezier(.22, 1, .36, 1)';
let avisosTurno = 0;
async function avisosRepintar(fuera = []) {
    const turno = ++avisosTurno, quieto = avisosQuietos();
    if (!quieto && fuera.length) {
        const salen = [];
        avisosSitios().forEach(c => [...c.querySelectorAll('.notif-item')].filter(f => fuera.includes(f.dataset.clave)).forEach((f, i) => {
            f.style.pointerEvents = 'none';
            salen.push(f.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(28px)' }], { duration: 170, delay: Math.min(i, 8) * 28, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'both' }).finished.catch(() => {}));
        }));
        await Promise.all(salen);
        // Si mientras tanto se ha quitado otro, repinta ese.
        if (turno !== avisosTurno) return;
    }
    avisosSitios().forEach(c => {
        const antes = new Map([...c.children].map(x => [x.dataset.clave, x.getBoundingClientRect().top])), alto = c.offsetHeight;
        c.innerHTML = renderNotifPanelHtml();
        if (quieto) return;
        [...c.children].forEach(x => {
            const y = antes.get(x.dataset.clave), salto = y === undefined ? 0 : y - x.getBoundingClientRect().top;
            if (y === undefined) x.animate([{ opacity: 0, transform: x.matches('.notif-empty') ? 'scale(.96)' : 'translateX(18px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: AVISOS_CURVA, fill: 'backwards' });
            else if (Math.abs(salto) > 1) x.animate([{ transform: `translateY(${salto}px)` }, { transform: 'none' }], { duration: 260, easing: AVISOS_CURVA });
        });
        const nuevo = c.offsetHeight;
        if (c.id === 'notif-panel' && nuevo !== alto) c.animate([{ height: alto + 'px', overflow: 'hidden' }, { height: nuevo + 'px', overflow: 'hidden' }], { duration: 260, easing: AVISOS_CURVA });
    });
}
const avisosQuietos = () => document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches;

function avisosQuitar(ev, i) {
    ev.stopPropagation();
    const it = window._notifItems?.[i];
    if (!it) return;
    avisosEstado().quitados.add(it.clave);
    avisosGuardarEstado();
    avisosRepintar([it.clave]);
    updateNotifBadge();
}

function avisosQuitarTodos(ev) {
    ev.stopPropagation();
    const quitados = (window._notifItems || []).map(it => it.clave), e = avisosEstado();
    quitados.forEach(c => e.quitados.add(c));
    avisosGuardarEstado();
    avisosRepintar(quitados);
    updateNotifBadge();
    showToastConDeshacer('Avisos quitados', () => { quitados.forEach(c => e.quitados.delete(c)); avisosGuardarEstado(); avisosRepintar(); updateNotifBadge(); });
}

function avisosMarcarVistos(items) {
    const { vistos } = avisosEstado();
    items.forEach(it => vistos.add(it.clave));
    avisosGuardarEstado();
}

function updateNotifBadge() {
    const badge = document.getElementById('notif-badge'), boton = document.getElementById('notif-bell-btn');
    if (!badge) return;
    const { vistos } = avisosEstado(), n = computeNotifItems().filter(it => !vistos.has(it.clave)).length;
    const antes = Number(badge.dataset.n || 0), quieto = avisosQuietos();
    badge.dataset.n = n;
    if (n) { badge.hidden = false; badge.textContent = n > 9 ? '9+' : n; }
    if (quieto || n === antes) badge.hidden = !n;
    else if (!n) badge.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(.3)', opacity: 0 }], { duration: 160, easing: 'cubic-bezier(.4, 0, 1, 1)' }).onfinish = () => { badge.hidden = badge.dataset.n === '0'; };
    else {
        badge.animate([{ transform: 'scale(.4)', opacity: antes ? 1 : 0 }, { transform: 'scale(1.18)', opacity: 1, offset: .6 }, { transform: 'none' }], { duration: 320, easing: 'ease-out' });
        // Solo suena cuando llega algo, no al quitar.
        if (n > antes && document.getElementById('notif-panel')?.classList.contains('open') !== true) campanaSonar();
    }
    boton?.classList.toggle('has-unread', n > 0);
    boton?.setAttribute('aria-label', n ? `Notificaciones, ${n} sin ver` : 'Notificaciones');
}

function campanaSonar(fuerza = 14) {
    if (avisosQuietos()) return;
    document.querySelector('#notif-bell-btn .notif-bell-icon')?.animate([0, 1, -.8, .55, -.3, .12, 0].map(x => ({ transform: `rotate(${x * fuerza}deg)` })), { duration: 620, easing: 'ease-in-out' });
}

async function refreshNotifData() {
    if (document.hidden || navigator.onLine === false) return;
    try {
        const antes = new Set(computeNotifItems().map(it => it.clave));
        await Promise.all([cargarSolicitudesAmistad(), cargarRecomendaciones(), cargarViajesCompartidos(), cargarListasOcioCompartidas(), cargarEventosCompartidos()]);
        const nuevo = computeNotifItems().find(it => it.grupo === 'amigos' && !antes.has(it.clave));
        if (nuevo) avisoVivo(nuevo.title, nuevo.sub, nuevo.onClick, nuevo.clave);
        updateNotifBadge();
    } catch (e) {
        console.error('Error actualizando notificaciones:', e);
    }
}

function cerrarNotifFuera(e) {
    if (!e.target.closest?.('.notif-bell-wrap') && e.target.isConnected) closeNotifPanel();
}
function cerrarNotifEscape(e) {
    if (e.key !== 'Escape') return;
    // En captura: con nada abierto, Escape pregunta si cerrar la sesión.
    e.preventDefault();
    e.stopPropagation();
    closeNotifPanel();
    document.getElementById('notif-bell-btn')?.focus();
}
function closeNotifPanel() {
    const panel = document.getElementById('notif-panel');
    if (panel?.classList.contains('open')) {
        panel.classList.remove('open');
        // Se recoge hacia la campana. Mientras sale ya no cuenta como abierto ni se puede pulsar.
        if (!avisosQuietos()) {
            panel.classList.add('cerrando');
            const a = panel.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-6px) scale(.96)' }], { duration: 150, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'forwards' });
            a.finished.catch(() => {}).then(() => { panel.classList.remove('cerrando'); a.cancel(); });
        }
    }
    document.getElementById('notif-bell-btn')?.setAttribute('aria-expanded', 'false');
    document.removeEventListener('click', cerrarNotifFuera);
    document.removeEventListener('keydown', cerrarNotifEscape, true);
}
function toggleNotifPanel() {
    const panel = document.getElementById('notif-panel');
    if (!panel) return;
    if (panel.classList.contains('open')) { closeNotifPanel(); return; }
    document.getElementById('aviso-vivo')?.remove();
    panel.getAnimations().forEach(a => a.cancel());
    panel.classList.remove('cerrando');
    panel.classList.add('open');
    campanaSonar(9);
    document.getElementById('notif-bell-btn')?.setAttribute('aria-expanded', 'true');
    avisosPendientesMemo = null;
    panel.innerHTML = renderNotifPanelHtml();
    escalonarDespliegue(panel, ':scope > *');
    avisosMarcarVistos(window._notifItems);
    updateNotifBadge();
    // En pantallas estrechas la campana no queda pegada al borde: se corrige lo justo para que el panel no se salga.
    panel.style.right = '0';
    const falta = 8 - panel.getBoundingClientRect().left;
    if (falta > 0) panel.style.right = (-falta) + 'px';
    setTimeout(() => {
        document.addEventListener('click', cerrarNotifFuera);
        document.addEventListener('keydown', cerrarNotifEscape, true);
    }, 0);
}

// ------------------------------------------------------------
//  EN EL MOMENTO
//  Una tarjeta arriba que no tapa lo que haces ni se lleva el foco. Se queda hasta que se cierra o empieza el evento.
// ------------------------------------------------------------
// `icono` y `cosas` ([tipo, texto]) solo se ven en el ordenador: en el móvil, el mismo contenido va seguido en `sub`.
const AVISO_ICONO_DE = { movimiento: 'gasto', habito: 'rutina', ticket: 'compra', receta: 'compra', comidas: 'compra', entrada: 'evento', estudios: 'examen', correo: 'tarea', apuntar: 'tarea' };
const avisoIcono = tipo => tipo === 'ia' ? navIcono('bandeja') : APUNTAR_ICONOS[APUNTAR_ICONO_DE[tipo] || AVISO_ICONO_DE[tipo] || tipo] || '<svg viewBox="0 0 100 100" fill="currentColor"><circle cx="50" cy="50" r="22"/></svg>';
// La tarjeta se va por donde vino.
function avisoVivoFuera(d) {
    if (!d?.isConnected) return;
    if (avisosQuietos()) { d.remove(); return; }
    d.style.pointerEvents = 'none';
    d.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-10px) scale(.98)' }], { duration: 170, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'forwards' }).finished.catch(() => {}).then(() => d.remove());
}
function avisoVivo(titulo, sub, abrir, clave, { dura = 0, error = false, bien = false, icono = 'evento', cosas = [] } = {}) {
    document.getElementById('aviso-vivo')?.remove();
    const d = document.createElement('div');
    d.id = 'aviso-vivo';
    d.setAttribute('role', error ? 'alert' : 'status');
    d.classList.toggle('error', error);
    d.classList.toggle('bien', bien);
    d.classList.toggle('con-cosas', cosas.length > 0);
    d.innerHTML = `<i class="aviso-vivo-ico" aria-hidden="true">${avisoIcono(icono)}</i><span class="aviso-vivo-texto"><b>${escapeHtml(titulo)}</b>${sub ? `<span class="aviso-vivo-sub">${escapeHtml(sub)}</span>` : ''}${cosas.map(([tipo, texto]) => `<span class="aviso-vivo-cosa">${avisoIcono(tipo)}<span>${escapeHtml(texto)}</span></span>`).join('')}</span>
        <button type="button" class="aviso-vivo-ver">ver.</button><button type="button" class="aviso-vivo-x" aria-label="Cerrar el aviso"><i class="ico ico-x" aria-hidden="true"></i></button>`;
    const visto = () => { avisoVivoFuera(d); if (clave) avisosMarcarVistos([{ clave }]); updateNotifBadge(); };
    if (dura) {
        let t = setTimeout(() => avisoVivoFuera(d), dura);
        d.addEventListener('pointerenter', () => clearTimeout(t));
        d.addEventListener('pointerleave', () => { clearTimeout(t); t = setTimeout(() => avisoVivoFuera(d), 3000); });
    }
    d.querySelector('.aviso-vivo-ver').onclick = () => { visto(); if (modalEnPantalla()) closeModal(); abrir(); };
    d.querySelector('.aviso-vivo-x').onclick = visto;
    document.body.appendChild(d);
    toastBajoTarjeta(document.getElementById('toast'));
    haptico('aviso');
    return d;
}

function avisosRevisarMomento() {
    // La app del iPhone ya avisa por su cuenta.
    if (document.hidden || !appInitialized || nativoActivo) return;
    const vivo = document.getElementById('aviso-vivo');
    if (vivo?.dataset.hasta && Date.now() > Number(vivo.dataset.hasta)) avisoVivoFuera(vivo);
    if (preferenciasAvisos.eventos !== false) {
        const e = avisosEstado(), hoy = todayISO();
        for (let i = 0; i <= 7; i++) {
            const dia = avisosDia(hoy, i);
            const toca = [...entries, ...repetidosDelDia(dia)].filter(x => x.type === 'event' && x.date === dia && x.time && !x.sinAviso && !isCalendarLogEntry(x))
                .flatMap(x => avisosDeEvento(x).map(antes => ({ x, antes, min: avisosMinutosHasta(x) })))
                // Diez minutos de margen: si la app estaba en segundo plano, al volver aún sirve; más tarde ya no.
                .find(({ x, antes, min }) => min <= antes && min > antes - 10 && min > -2 && !e.vistos.has(`vivo|${x.id}|${dia}|${x.time}|${antes}`));
            if (!toca) continue;
            const { x, antes, min } = toca;
            e.vistos.add(`vivo|${x.id}|${dia}|${x.time}|${antes}`);
            avisosGuardarEstado();
            avisoVivo(x.title || 'Un evento', [i ? `${i === 1 ? 'mañana' : fechaLegible(dia)}, ${x.time}` : `${avisosFaltan(min)}, a las ${x.time}`, x.place || ''].filter(Boolean).join(', '), () => navigateToEntry(x.id), `ev|${x.id}|${dia}|${x.time}`)
                .dataset.hasta = Date.now() + (min + 2) * 60000;
            break;
        }
    }
    updateNotifBadge();
}
setInterval(avisosRevisarMomento, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(avisosRevisarMomento, 1500); });
