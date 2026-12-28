// ============================================================
//  ENSAYAR EL MES (28-12): gastos e ingresos que todavía no existen, sumados a la previsión de fin de mes
//  (finResFinDeMes). Viven solo en esta variable mientras la hoja está abierta: aquí no se guarda nada ni se toca
//  financePro ni financeProfile (pruebas/dinero-plan.mjs lo comprueba).
// ============================================================
let ensayoLineas = [], ensayoTipo = 'gasto';

function ensayoCalcular(lineas) {
    const base = finResFinDeMes();
    const suma = tipo => lineas.filter(l => l.tipo === tipo).reduce((s, l) => s + l.importe, 0);
    const gastos = suma('gasto'), ingresos = suma('ingreso');
    return { ...base, gastos, ingresos, final: Math.round((base.fin - gastos + ingresos) * 100) / 100 };
}

function openEnsayoMes() {
    ensayoLineas = []; ensayoTipo = 'gasto';
    openSheet({ mode: 'detalle', onClosed: () => { ensayoLineas = []; }, content: `
        <div class="modal-title">ensayar el mes.<button class="modal-close" aria-label="cerrar" onclick="closeModal()"><i class='ico ico-x' aria-hidden=true></i></button></div>
        <p class="finance-modal-note">Añade lo que podría pasar y mira cómo acabaría el mes. No se guarda nada: al cerrar, desaparece.</p>
        <div id="ensayo-res" aria-live="polite">${renderEnsayoRes()}</div>
        <div class="vista-seg" role="group" aria-label="tipo">${['gasto', 'ingreso'].map(t => `<button type="button" id="ensayo-${t}" aria-pressed="${t === ensayoTipo}" class="${t === ensayoTipo ? 'active' : ''}" onclick="ensayoElegir('${t}')">${t}.</button>`).join('')}</div>
        <div class="ensayo-form">
            <input id="ensayo-texto" class="modal-input" type="text" autocomplete="off" aria-label="qué es" placeholder="qué es (opcional)" onkeydown="if(event.key==='Enter')ensayoAnadir()">
            <input id="ensayo-importe" class="modal-input" type="text" inputmode="decimal" autocomplete="off" aria-label="importe en euros" placeholder="0,00 €" onkeydown="if(event.key==='Enter')ensayoAnadir()">
        </div>
        <button class="btn-modal-primary" onclick="ensayoAnadir()">añadir al ensayo.</button>` });
}

function ensayoElegir(tipo) {
    ensayoTipo = tipo;
    ['gasto', 'ingreso'].forEach(t => {
        const b = document.getElementById('ensayo-' + t);
        b.classList.toggle('active', t === tipo); b.setAttribute('aria-pressed', t === tipo);
    });
}

function renderEnsayoRes() {
    const r = ensayoCalcular(ensayoLineas);
    const linea = (t, v) => `<div class="asist-permitir-linea"><span>${t}</span><b>${v}</b></div>`;
    const dif = r.ingresos - r.gastos;
    return `
        <div class="asist-veredicto ${r.final < 0 ? 'asist-no' : ''}"><b>${financeMoney(r.final)}</b><span>${ensayoLineas.length ? `a fin de mes con el ensayo, ${financeMoney(Math.abs(dif))} ${dif < 0 ? 'menos' : 'más'} que ahora.` : 'así acabaría el mes tal como está.'}</span></div>
        ${linea('tienes en tus cuentas', financeMoney(r.saldo))}
        ${r.comp.total ? linea('ya comprometido', '−' + financeMoney(r.comp.total)) : ''}
        ${r.variable ? linea('gasto normal hasta fin de mes', '−' + financeMoney(r.variable)) : ''}
        ${r.porEntrar ? linea('sueldo por entrar', '+' + financeMoney(r.porEntrar)) : ''}
        ${ensayoLineas.map((l, i) => `<div class="coste-fila ensayo-fila"><span>ensayo</span><b>${escapeHtml(l.texto || l.tipo)}</b><i>${l.tipo === 'gasto' ? '−' : '+'}${financeMoney(l.importe)}</i><button class="doc-action-delete-btn" aria-label="quitar ${escapeHtml(l.texto || l.tipo)}" onclick="ensayoQuitar(${i})"><i class='ico ico-x' aria-hidden=true></i></button></div>`).join('')}`;
}

function ensayoPintar() {
    const caja = document.getElementById('ensayo-res');
    if (caja) caja.innerHTML = renderEnsayoRes();
}

function ensayoAnadir() {
    const campo = document.getElementById('ensayo-importe'), texto = document.getElementById('ensayo-texto');
    const importe = Math.round(Math.abs(financeProParseEuroAmount(campo.value)) * 100) / 100;
    if (!(importe > 0)) { showToast('Escribe un importe', true); return; }
    ensayoLineas.push({ tipo: ensayoTipo, importe, texto: texto.value.trim() });
    campo.value = ''; texto.value = '';
    ensayoPintar();
}

function ensayoQuitar(i) {
    ensayoLineas.splice(i, 1);
    ensayoPintar();
}
