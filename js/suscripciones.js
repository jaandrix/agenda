// Alta y baja de suscripciones y gastos fijos, y el gestor de Finanzas → Planificación.
//   altaDesde: desde cuándo cuenta (solo lo nuevo: lo anterior al 30-10 no sabe cuándo empezó, cuenta desde siempre).
//   bajas: [{ desde, hasta? }]: los periodos de baja; el abierto (sin hasta) es la baja actual.
// Con esto, darla de baja no borra del calendario los meses que sí se pagaron, y reactivarla no apunta los que no.
function suscripcionVigente(e, fecha) {
    if (e.altaDesde && fecha < e.altaDesde) return false;
    const bajas = e.bajas || [];
    if (bajas.some(b => fecha >= b.desde && (!b.hasta || fecha < b.hasta))) return false;
    // Dada de baja antes de existir las fechas: no se sabe cuándo, así que no sale en ningún mes.
    if (e.active === false && !bajas.some(b => !b.hasta)) return false;
    return true;
}

// 3.2: una suscripción o un gasto fijo solo es gasto cuando llega su cargo (del banco, pendiente o cobrado, o apuntado
// a mano). Hasta entonces es un cargo previsto: se ve en «próximos cargos.» y en la previsión de fin de mes, pero no
// suma. Los provisionales que se creaban solos el día de cargo (ptx_rec_ sin conciliar) no cuentan como cargo.
function suscripcionEsProvisional(t) {
    return String(t?.id || '').startsWith('ptx_rec_') && !t.conciliado;
}

function suscripcionCargoDelCiclo(e, mes) {
    const txs = financePro.transactions || [];
    const directo = txs.find(t => t.recurringEntryId === e.id && financeProCicloMes(t) === mes && !suscripcionEsProvisional(t));
    if (directo) return directo;
    // Un gasto fijo (p. ej. aportación mensual a un fondo) puede llegar del banco con otro concepto y marcado como inversión:
    // si ya hay una salida del mismo importe (±0,02 €) cerca de su día de cobro (±4 días) ese mes, ya está pagado.
    if (e.type === 'fixed_expense' && Number(e.amount) > 0) {
        const imp = Number(e.amount);
        const diaObj = Number(e.renewalDay) || 1;
        return txs.find(t => t.type === 'expense'
            && (t.ahorro || (typeof financeProEsInversion === 'function' && financeProEsInversion(t)))
            && !t.recurringEntryId && !suscripcionEsProvisional(t)
            && String(t.date || '').startsWith(mes)
            && Math.abs((Number(t.amount) || 0) - imp) <= 0.02
            && Math.abs(Number(String(t.date).slice(8, 10)) - diaObj) <= 4) || null;
    }
    return null;
}

// Los cargos previstos de los próximos `dias` días y, de este mes, los que el banco aún no ha cobrado (faltan < 0).
// Lo que ya tiene su cargo este mes pasa al mes siguiente.
function suscripcionesPrevistas(dias) {
    const ahora = new Date(), mes = financeMonthKey();
    const hoy0 = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
    return entries.filter(e => (e.type === 'subscription' || e.type === 'fixed_expense') && e.active !== false && Number(e.amount) > 0).map(e => {
        const diaCobro = Number(e.renewalDay) || 1;
        const enMes = m => { const f = new Date(ahora.getFullYear(), ahora.getMonth() + m, 1); f.setDate(Math.min(diaCobro, new Date(f.getFullYear(), f.getMonth() + 1, 0).getDate())); return f; };
        const fecha = suscripcionCargoDelCiclo(e, mes) ? enMes(1) : enMes(0);
        return { e, fecha, faltan: Math.round((fecha - hoy0) / 864e5) };
    }).filter(x => x.faltan <= dias && (x.e.type !== 'subscription' || suscripcionVigente(x.e, isoLocal(x.fecha)))).sort((a, b) => a.faltan - b.faltan);
}

// Lo que queda por cobrar este mes de suscripciones y gastos fijos vigentes (la previsión de fin de mes).
function suscripcionesPorCobrarMes() {
    const mes = financeMonthKey(), hoy = todayISO();
    return entries.filter(e => (e.type === 'subscription' || e.type === 'fixed_expense') && e.active !== false && Number(e.amount) > 0
        && (e.type !== 'subscription' || suscripcionVigente(e, hoy)) && !suscripcionCargoDelCiclo(e, mes)).reduce((s, e) => s + Number(e.amount), 0);
}

function suscripcionBajaAbierta(e) {
    return (e.bajas || []).find(b => !b.hasta);
}

function suscripcionCambiarEstado(e, activa) {
    const hoy = todayISO();
    const abierta = suscripcionBajaAbierta(e);
    e.bajas = (e.bajas || []).map(b => ({ ...b }));
    const copia = e.bajas.find(b => !b.hasta);
    if (!activa) {
        e.active = false;
        if (!abierta) e.bajas.push({ desde: hoy });
        return;
    }
    if (copia) copia.hasta = hoy;
    else if (e.active === false) {
        // Sin fecha de baja: desde el mes siguiente al último cargo, para que al reactivarla no apunte los meses de en medio.
        const ultimo = e._proLastCharged;
        const desde = ultimo ? financeMonthKey(new Date(Number(ultimo.slice(0, 4)), Number(ultimo.slice(5, 7)), 1)) + '-01' : '0000-01-01';
        e.bajas.push({ desde, hasta: hoy });
    }
    e.active = true;
}

// Los cargos del banco posteriores a la baja: mismo nombre e importe parecido. Solo cuando ya has dicho que la has quitado.
function suscripcionCobrosTrasBaja(e) {
    const baja = suscripcionBajaAbierta(e);
    if (!baja) return [];
    const vistos = new Set(e.cobrosVistos || []);
    const importe = Number(e.amount) || 0;
    return (financePro.transactions || []).filter(t => {
        if (t.type !== 'expense' || !t.date || t.date < baja.desde || vistos.has(t.id) || financeProEsAuto(t) || financeProNeutro(t)) return false;
        if (Math.abs((Number(t.amount) || 0) - importe) > Math.max(1, importe * 0.15)) return false;
        return t.recurringEntryId === e.id || financeProCoincideNombre({ recurringEntryId: e.id, note: e.title }, financeProNormalizar(`${t.note || ''} ${t.bankNote || ''}`));
    }).sort((a, b) => b.date.localeCompare(a.date));
}

function suscripcionFechaCorta(iso) {
    return new Date(iso + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '');
}

function renderAvisosCobroTrasBaja() {
    return entries.filter(e => e.type === 'subscription').map(e => {
        const cobros = suscripcionCobrosTrasBaja(e);
        if (!cobros.length) return '';
        const t = cobros[0];
        return `<div class="asist-suscripcion">
            <div><b>${escapeHtml(e.title)} sigue cobrando.</b><span>La diste de baja el ${suscripcionFechaCorta(suscripcionBajaAbierta(e).desde)} y hay ${cobros.length === 1 ? 'un cargo' : `${cobros.length} cargos`}: ${financeMoney(t.amount)} el ${suscripcionFechaCorta(t.date)}.</span></div>
            <div class="asist-suscripcion-botones"><button class="pedido-btn" onclick="suscripcionDarDeAlta('${jsAttr(e.id)}')">dar de alta.</button><button class="pedido-btn" onclick="suscripcionCobroVisto('${jsAttr(e.id)}')">ya lo sé.</button></div>
        </div>`;
    }).join('');
}

// ---- gestor ----
function renderGestorSuscripciones() {
    const subs = entries.filter(e => e.type === 'subscription');
    const activas = subs.filter(e => e.active !== false);
    const deBaja = subs.filter(e => e.active === false);
    const total = activas.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const hoyDia = new Date().getDate();
    const faltan = e => { const d = Number(e.renewalDay) || 1; return d >= hoyDia ? d - hoyDia : d + 31 - hoyDia; };
    suscripcionesPedirLogos();
    const fila = (e, cuerpo, botones) => `<div class="subs-fila">
        ${logoSuscripcionHtml(e, 'subs-logo')}
        <div class="subs-fila-texto" onclick="openEditEntry('${jsAttr(e.id)}')"><b>${escapeHtml(e.title)}</b><span>${cuerpo}</span></div>
        <div class="subs-fila-importe">${financeMoney(Number(e.amount) || 0)}</div>
        <div class="subs-fila-botones">${botones}</div>
    </div>`;
    return `
        <p class="subs-resumen">${activas.length ? `${activas.length} ${activas.length === 1 ? 'activa' : 'activas'}, ${financeMoney(total)} al mes, ${financeMoney(total * 12)} al año.` : 'Ninguna activa.'}</p>
        ${[...activas].sort((a, b) => faltan(a) - faltan(b)).map(e => {
            const f = faltan(e);
            return fila(e, `día ${Number(e.renewalDay) || 1}, ${f === 0 ? 'hoy' : f === 1 ? 'mañana' : `en ${f} días`}`, `<button class="subs-btn" onclick="suscripcionDarDeBaja('${jsAttr(e.id)}')">dar de baja.</button>`);
        }).join('')}
        <button class="subs-anadir" onclick="closeModal();openNewEntry('subscription')">+ añadir.</button>
        ${deBaja.length ? `<div class="subs-seccion">dadas de baja.</div>${deBaja.map(e => {
            const baja = suscripcionBajaAbierta(e), cobros = suscripcionCobrosTrasBaja(e);
            const texto = (baja ? `desde el ${suscripcionFechaCorta(baja.desde)}` : 'de baja') + (cobros.length ? `, <em>sigue cobrando: ${financeMoney(cobros[0].amount)} el ${suscripcionFechaCorta(cobros[0].date)}</em>` : '');
            return fila(e, texto, `<button class="subs-btn" onclick="suscripcionDarDeAlta('${jsAttr(e.id)}')">dar de alta.</button><button class="subs-btn subs-btn-borrar" onclick="suscripcionBorrar('${jsAttr(e.id)}')">borrar.</button>`);
        }).join('')}` : ''}`;
}

function openGestorSuscripciones() {
    // Mismo aspecto que el modal de un día (hoja-dia): X gruesa y sin marcar al abrir.
    openSheet({ mode: 'detalle', clase: 'hoja-dia', content: `
        <div class="modal-title">suscripciones.<button class="modal-close" onclick="closeModal()"><i class='ico ico-x' aria-hidden=true></i></button></div>
        <div id="gestor-suscripciones">${renderGestorSuscripciones()}</div>
    ` });
}

// Repinta el gestor si está abierto, y lo de detrás cuando se cierre (o ya, si el aviso se pulsó desde Finanzas).
// El cambio solo se queda si se guarda (commitFinanceChange, auditoría F-07).
async function suscripcionGuardar(id, mutar) {
    const hecho = await commitFinanceChange(() => {
        const e = entries.find(x => x.id === id);
        return e ? mutar(e) : false;
    });
    if (!hecho) return;
    const caja = document.getElementById('gestor-suscripciones');
    if (caja) caja.innerHTML = renderGestorSuscripciones();
    repintarTrasModal();
}

function suscripcionDarDeBaja(id) {
    return suscripcionGuardar(id, e => { suscripcionCambiarEstado(e, false); });
}

function suscripcionDarDeAlta(id) {
    return suscripcionGuardar(id, e => { suscripcionCambiarEstado(e, true); });
}

function suscripcionCobroVisto(id) {
    return suscripcionGuardar(id, e => { e.cobrosVistos = [...new Set([...(e.cobrosVistos || []), ...suscripcionCobrosTrasBaja(e).map(t => t.id)])]; });
}

function suscripcionBorrar(id) {
    const e = entries.find(x => x.id === id);
    if (!e || !confirm(`¿Borrar ${e.title} de la lista? Los gastos ya apuntados se quedan.`)) return;
    return suscripcionGuardar(id, () => { entries = entries.filter(x => x.id !== id); });
}

// Logos de suscripciones y gastos fijos (04-11). Se buscan solos una vez (función portadas, tipo logo) y la imagen se
// guarda en la propia entrada como data URL: viaja con tus datos y no se vuelve a descargar. logo === false es «no se
// encontró», y se reintenta pasado un mes. Con «web.» en el formulario se fuerza la web de la que sacarlo.
const LOGOS_CONOCIDOS = [
    ['netflix', 'netflix.com'], ['spotify', 'spotify.com'], ['hbo', 'max.com'], ['disney', 'disneyplus.com'],
    ['prime video', 'primevideo.com'], ['amazon', 'amazon.es'], ['kindle', 'amazon.es'], ['audible', 'audible.es'],
    ['apple music', 'music.apple.com'], ['apple tv', 'tv.apple.com'], ['icloud', 'icloud.com'], ['apple', 'apple.com'],
    ['youtube', 'youtube.com'], ['chatgpt', 'chatgpt.com'], ['openai', 'openai.com'], ['claude', 'claude.ai'], ['anthropic', 'claude.ai'],
    ['google one', 'one.google.com'], ['google', 'google.com'], ['microsoft', 'microsoft.com'], ['office', 'microsoft.com'],
    ['xbox', 'xbox.com'], ['game pass', 'xbox.com'], ['playstation', 'playstation.com'], ['ps plus', 'playstation.com'],
    ['nintendo', 'nintendo.com'], ['adobe', 'adobe.com'], ['dropbox', 'dropbox.com'], ['filmin', 'filmin.es'],
    ['movistar', 'movistar.es'], ['dazn', 'dazn.com'], ['crunchyroll', 'crunchyroll.com'], ['twitch', 'twitch.tv'],
    ['notion', 'notion.so'], ['duolingo', 'duolingo.com'], ['strava', 'strava.com'], ['skyshowtime', 'skyshowtime.com'],
    ['atresplayer', 'atresplayer.com'], ['mitele', 'mitele.es'], ['tidal', 'tidal.com'], ['deezer', 'deezer.com'],
    ['canva', 'canva.com'], ['github', 'github.com'], ['figma', 'figma.com'], ['linkedin', 'linkedin.com'], ['patreon', 'patreon.com'],
    ['vodafone', 'vodafone.es'], ['orange', 'orange.es'], ['digi', 'digimobil.es'], ['jazztel', 'jazztel.com'], ['o2', 'o2online.es'],
    ['lowi', 'lowi.es'], ['pepephone', 'pepephone.com'], ['masmovil', 'masmovil.es'], ['yoigo', 'yoigo.com'], ['simyo', 'simyo.es'],
    ['iberdrola', 'iberdrola.es'], ['endesa', 'endesa.com'], ['naturgy', 'naturgy.es'], ['holaluz', 'holaluz.com'], ['repsol', 'repsol.es'],
    ['basic-fit', 'basic-fit.com'], ['basic fit', 'basic-fit.com'], ['revolut', 'revolut.com'], ['myinvestor', 'myinvestor.es'],
    ['mapfre', 'mapfre.es'], ['mutua', 'mutua.es'], ['sanitas', 'sanitas.es'], ['adeslas', 'segurcaixaadeslas.es'], ['dkv', 'dkv.es'],
    ['glovo', 'glovoapp.com'], ['uber', 'uber.com'], ['bitwarden', 'bitwarden.com'], ['1password', '1password.com'], ['nordvpn', 'nordvpn.com'],
];

function logoDominioConocido(titulo) {
    const t = ' ' + stripAccents(String(titulo || '').toLowerCase()).replace(/[^a-z0-9+ -]/g, ' ') + ' ';
    const hit = LOGOS_CONOCIDOS.find(([k]) => k.length <= 3 ? new RegExp(`[^a-z0-9]${k}[^a-z0-9]`).test(t) : t.includes(k));
    return hit ? hit[1] : '';
}

function logoSuscripcionHtml(e, clase = '') {
    const img = typeof e.logo === 'string' && e.logo.startsWith('data:image/') ? e.logo : '';
    return `<span class="sub-logo ${clase} ${img ? 'con-imagen' : ''}" data-logo-id="${escapeHtml(e.id)}" aria-hidden="true">${img ? `<img src="${escapeHtml(img)}" alt="" decoding="async">` : escapeHtml((e.title || '?').trim().charAt(0).toUpperCase())}</span>`;
}

let logosBuscando = false, logosProgramado = false;
function suscripcionesPedirLogos() {
    if (logosProgramado || logosBuscando) return;
    logosProgramado = true;
    setTimeout(() => { logosProgramado = false; suscripcionesBuscarLogos().catch(e => console.error(e)); }, 600);
}

async function suscripcionesBuscarLogos() {
    if (logosBuscando || typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const mes = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
    const pendientes = entries.filter(e => (e.type === 'subscription' || e.type === 'fixed_expense') && (e.title || '').trim()
        && (e.logo === undefined || (e.logo === false && (e.logoIntento || '') < mes))).slice(0, 8);
    if (!pendientes.length) return;
    logosBuscando = true;
    try {
        const { data: { session } } = await sb.auth.getSession();
        if (!session) return;
        let cambio = false;
        for (const e of pendientes) {
            const dominio = e.logoDominio || logoDominioConocido(e.title);
            const res = await fetch(`${SUPABASE_URL}/functions/v1/portadas`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
                body: JSON.stringify({ tipo: 'logo', q: e.title.trim(), dominio: dominio || undefined, adivinar: e.type === 'subscription' }),
            }).then(r => r.ok ? r.json() : null).catch(() => null);
            // Sin respuesta, o un servidor sin el tipo logo (no trae «imagen»): se deja para otro día sin marcar nada.
            if (!res || !('imagen' in res)) break;
            const viva = entries.find(x => x.id === e.id);
            if (!viva) continue;
            viva.logo = typeof res.imagen === 'string' && res.imagen.startsWith('data:image/') ? res.imagen : false;
            if (res.dominio && !viva.logoDominio) viva.logoDominio = res.dominio;
            viva.logoIntento = todayISO();
            cambio = true;
            document.querySelectorAll(`.sub-logo[data-logo-id="${CSS.escape(viva.id)}"]`).forEach(el => {
                const clase = [...el.classList].filter(c => c !== 'sub-logo' && c !== 'con-imagen').join(' ');
                el.outerHTML = logoSuscripcionHtml(viva, clase);
            });
        }
        if (cambio) await saveData();
    } finally { logosBuscando = false; }
}
