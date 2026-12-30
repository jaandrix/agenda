// Alta y baja de suscripciones y gastos fijos, y el gestor de Finanzas → Planificación.
//   altaDesde: desde cuándo cuenta (solo lo nuevo: lo anterior al 30-10 no sabe cuándo empezó, cuenta desde siempre).
//   bajas: [{ desde, hasta? }]: los periodos de baja; el abierto (sin hasta) es la baja actual.
// Con esto, darla de baja no borra del calendario los meses que sí se pagaron, y reactivarla no apunta los que no.
// ---- cada cuánto se cobra (28-12) ----
//   Mensual: como siempre, amount y renewalDay. Cada varios meses: cobro = { cada, importe, dia, mes: 'AAAA-MM' (uno en
//   el que toca), vigilar } y amount, renewalDay y vigilar a cero. A propósito: una app sin actualizar (web guardada,
//   iPhone) cobra «amount» cada mes sin mirar nada más, y un seguro de 120 € al año le saldría doce veces. Con cero no
//   genera cargos, ni previsiones, ni presupuesto: enseña 0,00 € hasta que se actualiza. Leer siempre con cobroDe().
const cobroIndice = mes => Number(mes.slice(0, 4)) * 12 + Number(mes.slice(5, 7)) - 1;
const cobroMesDe = i => `${Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}`;
const COBRO_CADA = { 1: 'cada mes', 2: 'cada dos meses', 3: 'cada trimestre', 4: 'cada cuatro meses', 6: 'cada seis meses', 12: 'cada año', 24: 'cada dos años' };
const cobroCadaTexto = n => COBRO_CADA[n] || `cada ${n} meses`;
const cobroEsRecurrente = e => e?.type === 'subscription' || e?.type === 'fixed_expense';

function cobroDe(e) {
    const c = e.cobro, cada = Math.round(Number(c?.cada));
    if (cada > 1 && cada <= 120 && /^\d{4}-(0[1-9]|1[0-2])$/.test(c.mes || '')) {
        return { cada, importe: Math.abs(Number(c.importe)) || 0, dia: Math.min(31, Math.max(1, Math.round(Number(c.dia)) || 1)), mes: c.mes, vigilar: !!c.vigilar };
    }
    return { cada: 1, importe: Number(e.amount) || 0, dia: Number(e.renewalDay) || 1, mes: null, vigilar: !!e.vigilar };
}

function cobroToca(e, mes) {
    const c = cobroDe(e);
    return c.cada === 1 || (cobroIndice(mes) - cobroIndice(c.mes)) % c.cada === 0;
}

// El día del cargo en ese mes; en un mes corto, el último.
function cobroFecha(e, mes) {
    const ultimo = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0).getDate();
    return `${mes}-${String(Math.min(cobroDe(e).dia, ultimo)).padStart(2, '0')}`;
}

const cobroAlMes = e => { const c = cobroDe(e); return c.importe / c.cada; };

// Un gasto fijo mensual cuenta este mes aunque se diera de alta después de su día (como hasta ahora); lo demás, no.
function cobroVale(e, fecha) {
    return (e.type === 'fixed_expense' && cobroDe(e).cada === 1) || suscripcionVigente(e, fecha);
}

function cobroProximo(e, desde) {
    const ini = cobroIndice(desde);
    for (let i = ini; i <= ini + cobroDe(e).cada * 2; i++) {
        const mes = cobroMesDe(i), f = cobroFecha(e, mes);
        if (f >= desde && cobroToca(e, mes) && suscripcionVigente(e, f)) return f;
    }
    return null;
}

const cobroDias = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);
const cobrosActivos = () => entries.filter(e => cobroEsRecurrente(e) && e.active !== false && cobroDe(e).importe > 0);

// Los cargos previstos entre dos fechas (las dos incluidas) que no han llegado todavía.
function cobrosEntre(desde, hasta) {
    const r = [];
    cobrosActivos().forEach(e => {
        for (let i = cobroIndice(desde); i <= cobroIndice(hasta); i++) {
            const mes = cobroMesDe(i), fecha = cobroFecha(e, mes);
            if (fecha < desde || fecha > hasta || !cobroToca(e, mes) || !suscripcionVigente(e, fecha) || suscripcionCargoDelCiclo(e, mes)) continue;
            r.push({ e, fecha, importe: cobroDe(e).importe });
        }
    });
    return r.sort((a, b) => a.fecha.localeCompare(b.fecha));
}

// Los de este mes que el banco aún no ha cobrado, también los que ya deberían haber llegado.
function cobrosPendientesMes() {
    const mes = financeMonthKey();
    return cobrosActivos().filter(e => cobroToca(e, mes)).map(e => ({ e, fecha: cobroFecha(e, mes), importe: cobroDe(e).importe }))
        .filter(x => cobroVale(x.e, x.fecha) && !suscripcionCargoDelCiclo(x.e, mes)).sort((a, b) => a.fecha.localeCompare(b.fecha));
}

// «avisoCobro»: cuántos días antes avisar (0, el mismo día; sin él, no avisa).
function cobrosPorAvisar() {
    const hoy = todayISO();
    return cobrosActivos().filter(e => Number.isInteger(e.avisoCobro)).map(e => {
        const fecha = cobroProximo(e, hoy);
        return fecha && { e, fecha, faltan: cobroDias(hoy, fecha), importe: cobroDe(e).importe };
    }).filter(x => x && x.faltan <= x.e.avisoCobro && !suscripcionCargoDelCiclo(x.e, x.fecha.slice(0, 7))).sort((a, b) => a.faltan - b.faltan);
}

const cobroFaltanTexto = n => n === 0 ? 'hoy' : n === 1 ? 'mañana' : `en ${n} días`;

// «día 5, en 3 días» o «cada año, el 15 mar 2027, 10,00 € al mes».
function cobroCuando(e, sinEquivalente) {
    const c = cobroDe(e), hoy = todayISO(), f = cobroProximo(e, hoy);
    if (c.cada === 1) return `día ${c.dia}${f ? ', ' + cobroFaltanTexto(cobroDias(hoy, f)) : ''}`;
    return `${cobroCadaTexto(c.cada)}${f ? `, el ${suscripcionFechaCorta(f)}${f.slice(0, 4) !== hoy.slice(0, 4) ? ' ' + f.slice(0, 4) : ''}` : ''}${sinEquivalente ? '' : `, ${financeMoney(cobroAlMes(e))} al mes`}`;
}

// Deja en la entrada un cobro mensual o cada varios meses (cambiar de uno a otro no puede dejar restos del anterior).
function cobroPoner(e, { cada, importe, dia, mes, vigilar }) {
    if (cada > 1) Object.assign(e, { cobro: { cada, importe, dia, mes, ...(vigilar ? { vigilar: true } : {}) }, amount: 0, renewalDay: 0, vigilar: false });
    else Object.assign(e, { cobro: undefined, amount: importe, renewalDay: dia, vigilar: !!vigilar });
}

// Editada desde una app antigua, una de cada varios meses vuelve con importe o día mensuales: se quitan (manda «cobro»).
function cobrosNormalizar() {
    let cambio = false;
    entries.forEach(e => {
        if (!cobroEsRecurrente(e) || cobroDe(e).cada === 1 || (!Number(e.amount) && !Number(e.renewalDay) && !e.vigilar)) return;
        Object.assign(e, { amount: 0, renewalDay: 0, vigilar: false });
        cambio = true;
    });
    return cambio;
}

// Un cambio del conector con los campos de siempre (importe, día) sobre una que se cobra cada varios meses.
function cobroAdaptarCambio(e, datos) {
    if (!datos || 'cobro' in datos || cobroDe(e).cada === 1 || !['amount', 'renewalDay', 'vigilar'].some(k => k in datos)) return datos || {};
    const { amount, renewalDay, vigilar, ...resto } = datos;
    return { ...resto, cobro: { ...e.cobro, ...(Number(amount) > 0 ? { importe: Number(amount) } : {}), ...(Number(renewalDay) >= 1 ? { dia: Number(renewalDay) } : {}), ...(vigilar === undefined ? {} : { vigilar: !!vigilar }) } };
}

// ---- formulario (renderEntryModal y saveEntry, entradas.js) ----
function cobroCampos(entry) {
    const c = entry ? cobroDe(entry) : { cada: 1, importe: '', dia: '', vigilar: false };
    const opciones = [1, 2, 3, 4, 6, 12, 24], otro = !opciones.includes(c.cada);
    const proximo = entry && c.cada > 1 ? cobroProximo(entry, todayISO()) || cobroFecha(entry, c.mes) : '';
    const aviso = Number.isInteger(entry?.avisoCobro) ? entry.avisoCobro : '';
    const avisos = [0, 1, 3, 7, 15, 30];
    if (aviso !== '' && !avisos.includes(aviso)) avisos.push(aviso);
    return `
                    <label class="modal-label" for="modal-recurring-amount">Importe de cada cobro (€)</label>
                    <input type="number" id="modal-recurring-amount" class="modal-input" step="0.01" min="0" value="${escapeHtml(c.importe || '')}" placeholder="0.00" oninput="cobroFormulario()">
                    <label class="modal-label" for="modal-recurring-cada">Se cobra</label>
                    <select id="modal-recurring-cada" class="modal-input" onchange="cobroFormulario()">
                        ${opciones.map(n => `<option value="${n}" ${c.cada === n ? 'selected' : ''}>${cobroCadaTexto(n)}</option>`).join('')}
                        <option value="otro" ${otro ? 'selected' : ''}>cada varios meses</option>
                    </select>
                    <div id="modal-recurring-otro" ${otro ? '' : 'hidden'}>
                        <label class="modal-label" for="modal-recurring-meses">Cada cuántos meses</label>
                        <input type="number" id="modal-recurring-meses" class="modal-input" min="2" max="120" step="1" value="${otro ? c.cada : ''}" placeholder="5" oninput="cobroFormulario()">
                    </div>
                    <div id="modal-recurring-mensual" ${c.cada === 1 ? '' : 'hidden'}>
                        <label class="modal-label" for="modal-recurring-day">Día de cargo (1-31)</label>
                        <input type="number" id="modal-recurring-day" class="modal-input" min="1" max="31" value="${c.cada === 1 ? escapeHtml(c.dia || '') : ''}" placeholder="1">
                    </div>
                    <div id="modal-recurring-periodo" ${c.cada === 1 ? 'hidden' : ''}>
                        <label class="modal-label" for="modal-recurring-proximo">Próximo cobro</label>
                        <input type="date" id="modal-recurring-proximo" class="modal-input" value="${proximo}">
                        <div class="finance-modal-note" id="modal-recurring-equivale" aria-live="polite">${c.cada > 1 && c.importe ? `Son ${financeMoney(c.importe / c.cada)} al mes.` : ''}</div>
                    </div>
                    <label class="modal-label" for="modal-recurring-aviso">Avisarme antes del cobro</label>
                    <select id="modal-recurring-aviso" class="modal-input">
                        <option value="">no avisar</option>
                        ${avisos.map(n => `<option value="${n}" ${aviso === n ? 'selected' : ''}>${n === 0 ? 'el mismo día' : n === 1 ? 'un día antes' : `${n} días antes`}</option>`).join('')}
                    </select>`;
}

function cobroFormularioCada() {
    const v = document.getElementById('modal-recurring-cada')?.value;
    return v === 'otro' ? Math.round(Number(document.getElementById('modal-recurring-meses')?.value)) || 0 : Number(v) || 1;
}

function cobroFormulario() {
    const cada = cobroFormularioCada(), mensual = document.getElementById('modal-recurring-cada').value === '1';
    document.getElementById('modal-recurring-otro').hidden = document.getElementById('modal-recurring-cada').value !== 'otro';
    document.getElementById('modal-recurring-mensual').hidden = !mensual;
    document.getElementById('modal-recurring-periodo').hidden = mensual;
    const importe = parseFloat(document.getElementById('modal-recurring-amount').value) || 0;
    document.getElementById('modal-recurring-equivale').textContent = cada > 1 && importe > 0 ? `Son ${financeMoney(importe / cada)} al mes.` : '';
}

// Pasa el formulario a la entrada. Devuelve el texto del error si falta algo.
function cobroLeerFormulario(entry, previa) {
    const val = id => document.getElementById(id)?.value || '';
    const importe = Math.round((parseFloat(val('modal-recurring-amount')) || 0) * 100) / 100;
    const vigilar = !!document.getElementById('modal-recurring-vigilar')?.checked;
    const aviso = val('modal-recurring-aviso');
    return cobroDesdeFormulario(entry, previa, { importe, vigilar, cada: cobroFormularioCada(), dia: parseInt(val('modal-recurring-day')) || 1, proximo: val('modal-recurring-proximo'), aviso: aviso === '' ? undefined : Number(aviso) });
}

function cobroDesdeFormulario(entry, previa, { importe, vigilar, cada, dia, proximo, aviso }) {
    entry.avisoCobro = aviso;
    if (cada === 1) { cobroPoner(entry, { cada: 1, importe, dia, vigilar }); return ''; }
    if (!(cada >= 2 && cada <= 120)) return 'Escribe cada cuántos meses se cobra (de 2 a 120)';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(proximo)) return 'Elige la fecha del próximo cobro';
    const mes = proximo.slice(0, 7);
    // El día 31 de un cobro que cae en abril se enseña como 30: guardar sin tocar la fecha no lo cambia.
    const igual = previa && cobroDe(previa).cada > 1 && cobroFecha(previa, mes) === proximo;
    cobroPoner(entry, { cada, importe, dia: igual ? cobroDe(previa).dia : Number(proximo.slice(8, 10)), mes, vigilar });
    return '';
}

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
    const { importe: imp, dia: diaObj } = cobroDe(e);
    if (e.type === 'fixed_expense' && imp > 0) {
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
    const hoy = todayISO(), actual = cobroIndice(hoy);
    return cobrosActivos().map(e => {
        for (let i = actual; i <= actual + cobroDe(e).cada; i++) {
            const mes = cobroMesDe(i), f = cobroFecha(e, mes);
            if (!cobroToca(e, mes) || !cobroVale(e, f) || (i === actual && suscripcionCargoDelCiclo(e, mes))) continue;
            return { e, importe: cobroDe(e).importe, fecha: new Date(f + 'T00:00:00'), faltan: cobroDias(hoy, f) };
        }
        return null;
    }).filter(x => x && x.faltan <= dias).sort((a, b) => a.faltan - b.faltan);
}

// Lo que queda por cobrar este mes de suscripciones y gastos fijos vigentes (la previsión de fin de mes).
function suscripcionesPorCobrarMes() {
    return cobrosPendientesMes().reduce((s, x) => s + x.importe, 0);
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
    const { importe } = cobroDe(e);
    return (financePro.transactions || []).filter(t => {
        if (t.type !== 'expense' || !t.date || t.date < baja.desde || vistos.has(t.id) || financeProEsAuto(t) || financeProNeutro(t)) return false;
        if (Math.abs((Number(t.amount) || 0) - importe) > Math.max(1, importe * 0.15)) return false;
        return t.recurringEntryId === e.id || financeProCoincideNombre({ recurringEntryId: e.id, note: e.title }, financeProNormalizar(`${t.note || ''} ${t.bankNote || ''}`));
    }).sort((a, b) => b.date.localeCompare(a.date));
}

function suscripcionFechaCorta(iso) {
    return new Date(iso + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '');
}

// El último cargo que el banco ha confirmado, si ha venido más caro que lo apuntado. Solo cuenta lo conciliado con el
// extracto; de más del doble no se dice nada, porque suele ser otra cosa.
function suscripcionSubida(e) {
    if (e.type !== 'subscription' || e.active === false) return null;
    const { importe } = cobroDe(e);
    const t = (financePro.transactions || []).filter(x => x.type === 'expense' && x.recurringEntryId === e.id && x.conciliado && !x.manual && x.date)
        .sort((a, b) => b.date.localeCompare(a.date))[0];
    const nuevo = Number(t?.amount) || 0;
    if (!importe || nuevo < importe * 1.01 + .05 || nuevo > importe * 2 || e.subidaVista === nuevo) return null;
    return { antes: importe, ahora: nuevo, fecha: t.date, alAno: (nuevo - importe) * 12 / cobroDe(e).cada };
}
function suscripcionPonerSubida(id) {
    return suscripcionGuardar(id, e => { const s = suscripcionSubida(e); if (!s) return false; cobroPoner(e, { ...cobroDe(e), importe: s.ahora }); });
}
function suscripcionSubidaVista(id) {
    return suscripcionGuardar(id, e => { const s = suscripcionSubida(e); if (!s) return false; e.subidaVista = s.ahora; });
}
function renderAvisosSubida() {
    return entries.map(e => [e, suscripcionSubida(e)]).filter(([, s]) => s).map(([e, s]) => `<div class="asist-suscripcion">
            <div><b>${escapeHtml(e.title)} ha subido.</b><span>De ${financeMoney(s.antes)} a ${financeMoney(s.ahora)} en el cargo del ${suscripcionFechaCorta(s.fecha)}: ${financeMoney(s.alAno)} más al año.</span></div>
            <div class="asist-suscripcion-botones"><button class="pedido-btn" onclick="suscripcionPonerSubida('${jsAttr(e.id)}')">poner el precio nuevo.</button><button class="pedido-btn" onclick="suscripcionSubidaVista('${jsAttr(e.id)}')">ya lo sé.</button></div>
        </div>`).join('');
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
    const total = activas.reduce((s, e) => s + cobroAlMes(e), 0);
    const hoy = todayISO();
    const proximo = e => cobroProximo(e, hoy) || '9999';
    suscripcionesPedirLogos();
    const fila = (e, cuerpo, botones) => `<div class="subs-fila">
        ${logoSuscripcionHtml(e, 'subs-logo')}
        <div class="subs-fila-texto" onclick="openEditEntry('${jsAttr(e.id)}')"><b>${escapeHtml(e.title)}</b><span>${cuerpo}</span></div>
        <div class="subs-fila-importe">${financeMoney(cobroDe(e).importe)}</div>
        <div class="subs-fila-botones">${botones}</div>
    </div>`;
    const fijos = entries.filter(e => e.type === 'fixed_expense' && e.active !== false).sort((a, b) => proximo(a).localeCompare(proximo(b)));
    return `
        <p class="subs-resumen">${activas.length ? `${activas.length} ${activas.length === 1 ? 'activa' : 'activas'}, ${financeMoney(total)} al mes${activas.some(e => cobroDe(e).cada > 1) ? ' de media' : ''}, ${financeMoney(total * 12)} al año.` : 'Ninguna activa.'}</p>
        ${[...activas].sort((a, b) => proximo(a).localeCompare(proximo(b))).map(e => fila(e, cobroCuando(e), `<button class="subs-btn" onclick="suscripcionDarDeBaja('${jsAttr(e.id)}')">dar de baja.</button>`)).join('')}
        <button class="subs-anadir" onclick="closeModal();openNewEntry('subscription')">+ añadir.</button>
        <div class="subs-seccion">gastos fijos.${fijos.length ? ` ${financeMoney(fijos.reduce((s, e) => s + cobroAlMes(e), 0))} al mes.` : ''}</div>
        ${fijos.map(e => fila(e, cobroCuando(e), `<button class="subs-btn" onclick="openEditEntry('${jsAttr(e.id)}')">editar.</button>`)).join('')}
        <button class="subs-anadir" onclick="closeModal();openNewEntry('fixed_expense')">+ añadir.</button>
        ${deBaja.length ? `<div class="subs-seccion">dadas de baja.</div>${deBaja.map(e => {
            const baja = suscripcionBajaAbierta(e), cobros = suscripcionCobrosTrasBaja(e);
            const texto = (baja ? `desde el ${suscripcionFechaCorta(baja.desde)}` : 'de baja') + (cobros.length ? `, <em>sigue cobrando: ${financeMoney(cobros[0].amount)} el ${suscripcionFechaCorta(cobros[0].date)}</em>` : '');
            return fila(e, texto, `<button class="subs-btn" onclick="suscripcionDarDeAlta('${jsAttr(e.id)}')">dar de alta.</button><button class="subs-btn subs-btn-borrar" onclick="suscripcionBorrar('${jsAttr(e.id)}')">borrar.</button>`);
        }).join('')}` : ''}`;
}

function openGestorSuscripciones() {
    // Mismo aspecto que el modal de un día (hoja-dia): X gruesa y sin marcar al abrir.
    openSheet({ mode: 'detalle', clase: 'hoja-dia', content: `
        <div class="modal-title">suscripciones y fijos.<button class="modal-close" onclick="closeModal()"><i class='ico ico-x' aria-hidden=true></i></button></div>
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
    if (!e) return;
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
