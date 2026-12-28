// ============================================================
//  LO QUE CUESTA UN PLAN (28-12): el precio previsto de un evento o un viaje y los gastos de Finanzas unidos a él.
//  Bitácora propone gastos (misma fecha, concepto, lugar o importe) y no une ninguno: siempre lo confirma la persona.
//  Los datos y las cuentas están en asistente.js (planCoste).
// ============================================================
const PLAN_VACIAS = new Set('para con del los las una unos unas por desde hasta entre cena comida viaje viajes evento cita casa plan dia noche tarde manana calle plaza avenida centro ciudad pago compra tarjeta espana madrid barcelona'.split(' '));
let costePlanId = null, costePlanMarcados = new Set(), costePlanBusca = '';

const planPalabras = (...t) => [...new Set(asistNorm(t.join(' ')).split(/[^a-z0-9ñ]+/).filter(w => w.length >= 4 && !PLAN_VACIAS.has(w)))];

// Los gastos que podrían ser del plan, con el porqué. Nunca los de otro plan, otro viaje, un cobro fijo o un ahorro.
function planGastosLibres(e) {
    const deOtro = new Set(entries.flatMap(x => planIds(x)));
    return financePro.transactions.filter(t => t.type === 'expense' && t.date && !t.recurringEntryId && !financeProNeutro(t) && !deOtro.has(String(t.id)) && !(t.viaje && (e.type === 'event' || t.viajeId)));
}

function planPropuestas(e) {
    const [ini, fin] = planFechas(e);
    if (!ini) return [];
    const ya = new Set(planGastos(e).map(t => t.id)), previsto = Number(e.coste?.previsto) || 0;
    const titulo = planPalabras(e.title || '', e.destination || ''), lugar = planPalabras(e.place || '');
    const desde = asistSumar(ini, -180), hasta = asistSumar(fin, 7);
    return planGastosLibres(e).filter(t => !ya.has(t.id) && t.date >= desde && t.date <= hasta).map(t => {
        const texto = planPalabras(t.note || '', t.bankNote || ''), razones = [];
        const hit = l => l.find(w => texto.includes(w));
        if (t.date >= ini && t.date <= fin) razones.push(e.type === 'travel' ? 'en las fechas del viaje' : 'el mismo día');
        if (hit(titulo)) razones.push(`el concepto dice «${hit(titulo)}»`);
        else if (hit(lugar)) razones.push(`el lugar, «${hit(lugar)}»`);
        if (previsto && Math.abs(Number(t.amount) - previsto) < 0.005 && t.date >= asistSumar(ini, -30)) razones.push('el importe previsto');
        return { t, razones };
    }).filter(x => x.razones.length).sort((a, b) => b.razones.length - a.razones.length || b.t.date.localeCompare(a.t.date)).slice(0, 30);
}

function openCostePlan(id) {
    const e = entries.find(x => x.id === id);
    if (!e || !planTienePrecio(e)) return;
    costePlanId = id; costePlanMarcados = new Set(); costePlanBusca = '';
    openSheet({ mode: 'detalle', clase: 'hoja-dia', content: `
        <div class="modal-title">lo que cuesta.<button class="modal-close" aria-label="cerrar" onclick="closeModal()"><i class='ico ico-x' aria-hidden=true></i></button></div>
        <div id="coste-plan">${renderCostePlan()}</div>` });
}

function costePlanRepintar() {
    const caja = document.getElementById('coste-plan');
    if (caja) caja.innerHTML = renderCostePlan();
}

function costePlanFila(t, razon) {
    return `<label class="finance-viaje-fila"><input type="checkbox" ${costePlanMarcados.has(String(t.id)) ? 'checked' : ''} onchange="costePlanMarcar('${jsAttr(t.id)}', this.checked)"><span>${financeDateLabelShort(t.date)}</span><b>${escapeHtml(t.note || t.bankNote || financeProCategoryById(t.category)?.name || 'gasto')}${razon ? `<small>${escapeHtml(razon)}.</small>` : ''}</b><i>${financeMoney(t.amount)}</i></label>`;
}

function renderCostePlan() {
    const e = entries.find(x => x.id === costePlanId);
    if (!e) return '';
    const c = planCoste(e), propuestas = planPropuestas(e), viaje = e.type === 'travel';
    const estado = !c.previsto ? '' : c.total > c.previsto ? `${financeMoney(c.total - c.previsto)} más de lo previsto.` : `quedan ${financeMoney(c.queda)} de lo previsto.`;
    return `
        <p class="finance-modal-note coste-de">${escapeHtml(e.title || e.destination || 'plan')}</p>
        <div class="asist-veredicto"><b>${financeMoney(c.total)}</b><span>${c.gastos.length || c.aMano ? 'gastados hasta ahora' : 'todavía sin gastos'}${estado ? `, ${estado}` : '.'}</span></div>
        <label class="modal-label" for="coste-previsto">lo que calculas que costará (€)</label>
        <div class="coste-previsto"><input id="coste-previsto" class="modal-input" type="text" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${c.previsto ? String(c.previsto).replace('.', ',') : ''}" onkeydown="if(event.key==='Enter')costePlanPrevisto(this.nextElementSibling)"><button class="btn-secondary" onclick="costePlanPrevisto(this)">guardar.</button></div>
        <p class="finance-modal-note">Hasta que lo pagues, cuenta como comprometido en el mes del plan. No es un gasto ni toca tus saldos.</p>
        ${c.gastos.length || c.aMano ? `<div class="subs-seccion">unidos.</div>
        ${c.gastos.map(t => `<div class="coste-fila"><span>${financeDateLabelShort(t.date)}</span><b>${escapeHtml(t.note || t.bankNote || 'gasto')}</b><i>${financeMoney(t.amount)}</i><button class="doc-action-delete-btn" aria-label="separar ${escapeHtml(t.note || t.bankNote || 'gasto')}" title="Separar del plan" onclick="costePlanSeparar('${jsAttr(t.id)}', this)"><i class='ico ico-x' aria-hidden=true></i></button></div>`).join('')}
        ${c.aMano ? `<div class="coste-fila"><span></span><b>apuntados a mano en el viaje</b><i>${financeMoney(c.aMano)}</i></div>` : ''}` : ''}
        <div class="subs-seccion">${propuestas.length ? '¿son de este plan?' : 'unir un gasto.'}</div>
        ${propuestas.length ? `<div class="finance-viaje-lista">${propuestas.map(x => costePlanFila(x.t, x.razones.join(', '))).join('')}</div>` : '<p class="finance-modal-note">Ningún gasto coincide en fecha, concepto o lugar.</p>'}
        <input class="modal-input" type="search" aria-label="buscar otro gasto" placeholder="buscar otro gasto" value="${escapeHtml(costePlanBusca)}" oninput="costePlanBuscar(this.value)">
        <div class="finance-viaje-lista" id="coste-busca">${renderCosteBusca(e)}</div>
        ${viaje ? '<p class="finance-modal-note">Lo que unas a un viaje queda como gasto de viaje: no entra en los presupuestos ni en el ritmo del mes.</p>' : ''}
        <button class="btn-modal-primary" id="coste-unir" onclick="costePlanUnir(this)" ${costePlanMarcados.size ? '' : 'disabled'}>${costePlanBoton()}</button>`;
}

const costePlanBoton = () => costePlanMarcados.size ? `unir ${costePlanMarcados.size} ${costePlanMarcados.size === 1 ? 'gasto' : 'gastos'}.` : 'marca los que sean.';

function renderCosteBusca(e) {
    const q = asistNorm(costePlanBusca);
    if (q.length < 2) return '';
    const fuera = new Set([...planGastos(e).map(t => t.id), ...planPropuestas(e).map(x => x.t.id)]);
    const l = planGastosLibres(e).filter(t => !fuera.has(t.id) && asistNorm(`${t.note || ''} ${t.bankNote || ''} ${String(t.amount).replace('.', ',')}`).includes(q)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 20);
    return l.length ? l.map(t => costePlanFila(t)).join('') : '<div class="finance-empty-line">Ningún gasto libre con eso.</div>';
}

function costePlanBuscar(v) {
    costePlanBusca = v;
    const e = entries.find(x => x.id === costePlanId), caja = document.getElementById('coste-busca');
    if (e && caja) caja.innerHTML = renderCosteBusca(e);
}

function costePlanMarcar(id, si) {
    if (si) costePlanMarcados.add(String(id)); else costePlanMarcados.delete(String(id));
    const b = document.getElementById('coste-unir');
    if (b) { b.disabled = !costePlanMarcados.size; b.textContent = costePlanBoton(); }
}

async function costePlanGuardar(mutar, ok, boton) {
    const id = costePlanId;
    const hecho = await commitFinanceChange(() => {
        const e = entries.find(x => x.id === id);
        return e ? mutar(e) : false;
    }, { ok, boton });
    if (!hecho) return false;
    if (costePlanId === id) costePlanRepintar();
    repintarTrasModal();
    return true;
}

function costePlanPrevisto(boton) {
    const texto = document.getElementById('coste-previsto').value.trim();
    const v = texto ? Math.round(Math.abs(financeProParseEuroAmount(texto)) * 100) / 100 : 0;
    if (!Number.isFinite(v) || (texto && !(v > 0) && !/^0+([.,]0*)?$/.test(texto))) { showToast('Escribe un importe válido', true); return; }
    return costePlanGuardar(e => { planPonerCoste(e, { previsto: v || undefined }); }, v ? 'Precio previsto guardado' : 'Sin precio previsto', boton);
}

function planPonerCoste(e, cambio) {
    const c = { ...(e.coste || {}), ...cambio };
    if (!c.previsto) delete c.previsto;
    if (!c.gastos?.length) delete c.gastos;
    if (Object.keys(c).length) e.coste = c; else delete e.coste;
}

function planUnir(e, ids) {
    const libres = new Map(planGastosLibres(e).map(t => [String(t.id), t]));
    const buenos = ids.map(String).filter(id => libres.has(id));
    if (!buenos.length) return false;
    if (e.type === 'travel') buenos.forEach(id => Object.assign(libres.get(id), { viaje: true, viajeId: e.id }));
    else planPonerCoste(e, { gastos: [...new Set([...planIds(e), ...buenos])] });
    return buenos.length;
}

function planSeparar(e, id) {
    if (e.type === 'travel') {
        const t = financePro.transactions.find(x => String(x.id) === String(id));
        if (!t) return false;
        delete t.viaje; delete t.viajeId;
    } else planPonerCoste(e, { gastos: planIds(e).filter(x => x !== String(id)) });
}

async function costePlanUnir(boton) {
    const ids = [...costePlanMarcados];
    if (!ids.length) return;
    if (await costePlanGuardar(e => planUnir(e, ids), n => n === 1 ? 'Gasto unido' : `${n} gastos unidos`, boton)) { costePlanMarcados = new Set(); costePlanRepintar(); }
}

function costePlanSeparar(id, boton) {
    return costePlanGuardar(e => planSeparar(e, id), 'Separado del plan. El gasto sigue en Finanzas', boton);
}
