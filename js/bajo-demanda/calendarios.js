// ============================================================
//  CALENDARIOS SUSCRITOS: añadir la dirección de un .ics, cambiar su nombre y su color, ocultarlo, quitarlo y bajarlo.
//  Lo que hace falta para pintarlos está en js/calendario.js (capasDelDia); esto se carga al abrirlos o al refrescarlos.
// ============================================================
const SUSCRITOS_MAX = 8, SUSCRITO_EVENTOS_MAX = 800;
const SUSCRITO_COLORES = [['#3f7be0', 'azul'], ['#3a9e64', 'verde'], ['#c94f7c', 'rosa'], ['#8a63d2', 'morado'], ['#cf9f22', 'ocre'], ['#2aa5a0', 'turquesa'], ['#8b6f55', 'marrón']];
const suscritoUrl = u => String(u || '').trim().replace(/^webcals?:\/\//i, 'https://');

// De dos meses atrás a un año adelante: lo demás no se guarda, para no llenar el almacenamiento del dispositivo.
function suscritoGuardarIcs(c, ics) {
    const desde = servMasDias(todayISO(), -60), hasta = servMasDias(todayISO(), 366);
    const ev = icsAEventos(ics).filter(e => e.date >= desde && e.date <= hasta).sort((a, b) => a.date.localeCompare(b.date)).slice(0, SUSCRITO_EVENTOS_MAX)
        .map(e => ({ title: e.title.slice(0, 200), date: e.date, time: e.time || '', endTime: e.endTime || '', place: (e.place || '').slice(0, 200), notes: (e.notes || '').slice(0, 300) }));
    servGuardar('bitacora-ics-' + c.id, { url: c.url, t: Date.now(), ev });
    delete suscritosMemoria[c.id];
    return ev.length;
}

// Baja los que se le digan, uno detrás de otro. Devuelve los que han fallado; lo que ya estaba guardado se conserva.
let suscritosBajando = false;
async function suscritosBajar(lista) {
    if (suscritosBajando) return [];
    suscritosBajando = true;
    const fallos = [];
    try {
        for (const c of lista) {
            try {
                const r = await descargarIcs(c.url);
                if (!r.ics) throw new Error(r.error || '');
                suscritoGuardarIcs(c, r.ics);
            } catch (e) { fallos.push(c); }
        }
    } finally { suscritosBajando = false; }
    if (fallos.length < lista.length) repintarTrasModal();
    return fallos;
}

function suscritoCuando(c) {
    const t = suscritoLeer(c).t, min = Math.round((Date.now() - t) / 60e3);
    if (!t) return 'sin descargar en este dispositivo';
    return min < 2 ? 'actualizado ahora' : min < 90 ? `actualizado hace ${min} minutos` : min < 36 * 60 ? `actualizado hace ${Math.round(min / 60)} horas` : `actualizado hace ${Math.round(min / 1440)} días`;
}

function openCalendariosSuscritos(url = '') {
    const lista = calSuscritos();
    openSheet({ mode: 'detalle', content: `
        <div class="modal-title">calendarios suscritos.<button class="modal-close" onclick="closeModal()"><i class='ico ico-x' aria-hidden=true></i></button></div>
        <p class="est-ayuda">Se ven en tu calendario, se actualizan solos y no se mezclan con tus eventos: no avisan ni se pueden cambiar.</p>
        ${lista.length ? `<div class="sus-lista">${lista.map(c => `
            <div class="sus-fila ${c.oculto ? 'oculto' : ''}">
                <i class="sus-punto" style="background:${colorSuscrito(c)}"></i>
                <div class="sus-texto"><b>${escapeHtml(c.nombre)}</b><span>${c.oculto ? 'oculto' : escapeHtml(suscritoCuando(c))}</span></div>
                <button class="vista-icono-btn" aria-label="Opciones de ${escapeHtml(c.nombre)}" aria-haspopup="menu" aria-expanded="false" onclick="suscritoMenu(this,'${jsAttr(c.id)}')"><i class='ico ico-puntos' aria-hidden=true></i></button>
            </div>`).join('')}</div>` : ''}
        ${lista.length < SUSCRITOS_MAX ? suscritoCampos({ url }) + `<button class="btn-modal-primary" id="sus-anadir" onclick="suscritoAnadir()">suscribirme.</button>` : `<p class="est-ayuda">Caben ${SUSCRITOS_MAX} calendarios. Quita uno para añadir otro.</p>`}
    ` });
}

function suscritoCampos(c) {
    const color = c.color || SUSCRITO_COLORES[calSuscritos().length % SUSCRITO_COLORES.length][0];
    return `
        ${c.id ? '' : `<div class="modal-label">Dirección</div>
        <input id="sus-url" class="modal-input" type="url" value="${escapeHtml(c.url || '')}" placeholder="https://... o webcal://..." autocomplete="off">
        <p class="est-ayuda">En Google Calendar: configuración del calendario, «Dirección secreta en formato iCal». También valen los de una liga, la universidad o el trabajo.</p>`}
        <div class="modal-label">Nombre</div>
        <input id="sus-nombre" class="modal-input" value="${escapeHtml(c.nombre || '')}" placeholder="${c.id ? '' : 'Vacío, el que traiga'}" maxlength="60" autocomplete="off">
        <div class="modal-label">Color</div>
        <div class="profe-colores" id="sus-color" role="group" aria-label="Color">${SUSCRITO_COLORES.map(([hex, nombre]) => `<button type="button" class="profe-color ${hex === color ? 'activa' : ''}" style="--c:${hex}" data-color="${hex}" aria-label="${nombre}" aria-pressed="${hex === color}" onclick="suscritoElegirColor(this)"></button>`).join('')}</div>`;
}
function suscritoElegirColor(b) {
    b.parentNode.querySelectorAll('button').forEach(x => { x.classList.toggle('activa', x === b); x.setAttribute('aria-pressed', String(x === b)); });
}
const suscritoColorElegido = () => document.querySelector('#sus-color .activa')?.dataset.color || SUSCRITO_COLORES[0][0];

async function suscritoAnadir() {
    const url = suscritoUrl(document.getElementById('sus-url').value), nombre = document.getElementById('sus-nombre').value.trim(), color = suscritoColorElegido();
    if (!/^https:\/\/\S+\.\S+/i.test(url)) { showToast('La dirección tiene que empezar por https:// o webcal://', true); return; }
    if (calSuscritos().some(c => c.url === url)) { showToast('Ya estás suscrito a ese calendario', true); return; }
    const boton = document.getElementById('sus-anadir');
    boton.disabled = true; boton.textContent = 'descargando.';
    try {
        const r = await descargarIcs(url);
        if (!r.ics) { showToast(r.error || 'No se pudo descargar el calendario', true); return; }
        const c = { id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), url, nombre: nombre || icsUnescape((/^X-WR-CALNAME[^:\r\n]*:(.+)$/mi.exec(r.ics) || [])[1] || '').trim().slice(0, 60) || new URL(url).hostname.replace(/^www\./, ''), color };
        const cuantos = suscritoGuardarIcs(c, r.ics);
        calPrefPoner({ suscritos: [...calSuscritos(), c] });
        openCalendariosSuscritos();
        showToast(cuantos ? `Listo: ${cuantos} ${cuantos === 1 ? 'evento' : 'eventos'} de «${c.nombre}» en tu calendario` : `Suscrito a «${c.nombre}», que ahora no tiene eventos`);
    } catch (e) {
        console.error(e);
        showToast('No se pudo descargar el calendario', true);
    } finally {
        if (boton.isConnected) { boton.disabled = false; boton.textContent = 'suscribirme.'; }
    }
}

const suscritoCambiar = (id, cambios) => calPrefPoner({ suscritos: calSuscritos().map(c => c.id === id ? { ...c, ...cambios } : c) });
function suscritoMenu(boton, id) {
    const c = calSuscritos().find(x => x.id === id);
    if (!c) return;
    abrirMenuAcciones(boton, [
        [c.oculto ? 'mostrar.' : 'ocultar.', () => { suscritoCambiar(id, { oculto: !c.oculto }); openCalendariosSuscritos(); }],
        ['nombre y color.', () => suscritoEditar(id)],
        ['actualizar ahora.', async () => { const f = await suscritosBajar([c]); showToast(f.length ? 'No se pudo actualizar. Se sigue viendo lo último que se descargó.' : 'Calendario actualizado', !!f.length); if (document.querySelector('.sus-lista')) openCalendariosSuscritos(); }],
        ['eliminar.', () => suscritoQuitar(id)],
    ]);
}
function suscritoEditar(id) {
    const c = calSuscritos().find(x => x.id === id);
    if (!c) return;
    openSheet({ mode: 'compacta', content: `
        <div class="modal-title">nombre y color.<button class="modal-close" onclick="closeModal()"><i class='ico ico-x' aria-hidden=true></i></button></div>
        ${suscritoCampos(c)}
        <button class="btn-modal-primary" onclick="suscritoCambiar('${jsAttr(id)}',{nombre:document.getElementById('sus-nombre').value.trim()||'calendario',color:suscritoColorElegido()});openCalendariosSuscritos()">guardar.</button>
    ` });
}
function suscritoQuitar(id) {
    const c = calSuscritos().find(x => x.id === id);
    if (!c || !confirm(`¿Quitar «${c.nombre}»? Tus eventos no se tocan.`)) return;
    try { localStorage.removeItem('bitacora-ics-' + id); } catch (e) { /* sin almacenamiento */ }
    delete suscritosMemoria[id];
    calPrefPoner({ suscritos: calSuscritos().filter(x => x.id !== id) });
    openCalendariosSuscritos();
}

function openSuscritoDetalle(id) {
    const m = /^sus_(.+)_(\d+)$/.exec(id), c = m && calSuscritos().find(x => x.id === m[1]), e = c && suscritoLeer(c).ev[+m[2]];
    if (!e) return;
    openSheet({ mode: 'detalle', content: `
        <div class="modal-title">${escapeHtml(e.title)}<button class="modal-close" onclick="closeModal()"><i class='ico ico-x' aria-hidden=true></i></button></div>
        <div class="entry-detail-grid">
            ${detailField('Fecha', escapeHtml(fechaLegible(e.date)))}
            ${detailField('Hora', escapeHtml(e.time ? e.endTime ? `de ${e.time} a ${e.endTime}` : e.time : ''))}
            ${detailField('Lugar', escapeHtml(e.place))}
            ${detailField('Calendario', `<i class="sus-punto" style="background:${colorSuscrito(c)}"></i> ${escapeHtml(c.nombre)}`)}
            ${detailField('Notas', e.notes ? linkifyText(e.notes) : '')}
        </div>
        <p class="finance-modal-note" style="margin:14px 0">Es de un calendario suscrito: se cambia donde se creó.</p>
        <button class="btn-secondary" style="width:100%" onclick="suscritoCopiar('${jsAttr(id)}')">copiarlo a mis eventos.</button>
    ` });
}
// Una copia tuya, para que avise o cambiarla. Lo que está en el calendario suscrito sigue igual.
async function suscritoCopiar(id) {
    const m = /^sus_(.+)_(\d+)$/.exec(id), c = m && calSuscritos().find(x => x.id === m[1]), e = c && suscritoLeer(c).ev[+m[2]];
    if (!e) return;
    entries.push({ id: 'evt_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), type: 'event', eventType: 'otro', ...e, endTime: e.endTime || undefined, tags: [] });
    filteredEntries = [...entries];
    closeModal();
    render();
    try { await saveData(); showToast('Copiado a tus eventos'); } catch (err) { console.error(err); showToast('No se pudo guardar en la nube', true); }
}
