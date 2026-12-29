// Cada recibo con su cargo: lee la factura en el dispositivo (pdf.js), busca el movimiento por importe, fecha y nombre, y
// propone. No sube ni une nada sin que se confirme, y lo que se rechaza no se vuelve a proponer (reciboNo).
let recibos = null;
const RECIBO_MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const RECIBO_MESES_EN = { jan: 1, apr: 4, aug: 8, dec: 12 };

// Importes en céntimos (el valor dice si la línea habla de un total) y fechas que aparecen en el texto.
function reciboLeer(texto) {
    const t = String(texto || '').replace(/\u00a0/g, ' '), importes = {}, fechas = new Set();
    for (const m of t.matchAll(/(?<![\d.,])(\d{1,3}(?:[. ,]\d{3})+|\d+)[.,](\d{2})(?![.,]?\d)(?!\s*%)/g)) {
        const c = Number(m[1].replace(/\D/g, '')) * 100 + Number(m[2]), antes = t.slice(Math.max(0, m.index - 45), m.index).toLowerCase().replace(/sub-?total/g, '');
        if (c > 0) importes[c] = importes[c] || /total|a pagar|pagado|cargo|amount|paid/.test(antes);
    }
    const poner = (a, m, d) => { a = Number(a); a = a < 100 ? 2000 + a : a; m = Number(m); d = Number(d); if (a > 2000 && a < 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) fechas.add(`${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`); };
    const mes = p => { const x = p.slice(0, 3).toLowerCase(), i = RECIBO_MESES.indexOf(x); return i >= 0 ? i + 1 : RECIBO_MESES_EN[x] || 0; };
    for (const m of t.matchAll(/(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)/g)) poner(m[1], m[2], m[3]);
    for (const m of t.matchAll(/(?<![\d./-])(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})(?!\d)/g)) poner(m[3], m[2], m[1]);
    for (const m of t.matchAll(/(?<!\d)(\d{1,2})(?:\s+de)?\s+([a-záéíóú]{3,10})\.?(?:\s+de|,)?\s+(\d{4})(?!\d)/gi)) poner(m[3], mes(m[2]), m[1]);
    for (const m of t.matchAll(/\b([a-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})(?!\d)/gi)) poner(m[3], mes(m[1]), m[2]);
    return { importes, fechas: [...fechas], texto: financeProNormalizar(t) };
}

// El importe exacto es obligatorio; con él, además tiene que cuadrar la fecha o el nombre. Los cargos llegan unos días
// después de la factura, y los domiciliados, hasta un mes más tarde.
function reciboCandidatos(l, clave) {
    return financePro.transactions.map(t => {
        const c = Math.round(Number(t.amount) * 100);
        if (t.type === 'transfer' || t.recibo || (t.reciboNo || []).includes(clave) || !(c in l.importes)) return null;
        const dias = l.fechas.map(f => (new Date(t.date) - new Date(f)) / 86400000), en = (a, b) => dias.some(d => d >= a && d <= b);
        const nombre = [...financeProPalabrasConcepto(`${t.bankNote || ''} ${t.note || ''}`)].some(p => l.texto.includes(p));
        const puntos = (l.importes[c] ? 40 : 15) + (nombre ? 30 : 0) + (en(-1, 5) ? 30 : en(-3, 15) ? 15 : en(-3, 35) ? 5 : dias.length ? -20 : 0);
        return puntos >= 45 ? { t, puntos } : null;
    }).filter(Boolean).sort((a, b) => b.puntos - a.puntos || b.t.date.localeCompare(a.t.date)).slice(0, 4);
}

function openRecibos(txId) {
    recibos = { para: txId || null, cola: [], leyendo: 0 };
    openSheet({ mode: 'detalle', content: '<div id="recibos"></div>' });
    recibosPintar();
    if (!documents.length) loadDocuments().then(recibosPintar);
}
const reciboMov = t => `<b>${escapeHtml(t.note || t.bankNote || 'movimiento')}</b><small>${financeMoney(t.amount)}, ${financeDateLabelShort(t.date)}${financePro.accounts[t.account] ? `, ${escapeHtml(financePro.accounts[t.account].name)}` : ''}</small>`;

function recibosPintar() {
    const c = document.getElementById('recibos');
    if (!c || !recibos) return;
    const para = recibos.para && financePro.transactions.find(t => t.id === recibos.para);
    const con = para ? [] : financePro.transactions.filter(t => t.recibo).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30);
    const usados = new Set(financePro.transactions.map(t => t.recibo).filter(Boolean)), sueltos = documents.filter(d => /\.(pdf|png|jpe?g|webp)$/i.test(d.name) && !usados.has(d.name)).slice(0, 40);
    c.innerHTML = `
        <div class="modal-title">${para ? 'su recibo.' : 'recibos.'}</div>
        ${para ? `<div class="recibo-cargo">${reciboMov(para)}</div>` : ''}
        <p class="finance-modal-note">${para ? 'Elige la factura o la foto del ticket.' : 'Elige facturas en PDF o fotos de tickets. Se leen en tu dispositivo y buscan su cargo por importe, fecha y nombre.'} Hasta que no lo confirmas no se guarda nada.</p>
        <label class="btn-modal-primary recibo-elegir">elegir archivos.<input type="file" accept="application/pdf,image/png,image/jpeg,image/webp" ${para ? '' : 'multiple'} onchange="recibosAnadir([...this.files]);this.value=''"></label>
        ${sueltos.length ? `<select class="modal-input" aria-label="Elegir uno de Documentos" onchange="if(this.value)reciboDeDocumentos(this.value);this.value=''"><option value="">o uno de documentos.</option>${sueltos.map(d => `<option value="${escapeHtml(d.name)}">${escapeHtml(d.name.replace(/^\d{10,}_/, ''))}</option>`).join('')}</select>` : ''}
        ${recibos.leyendo ? '<p class="finance-modal-note" role="status">leyendo.</p>' : ''}
        ${recibos.cola.map((r, i) => reciboFila(r, i, para)).join('')}
        ${con.length ? `<div class="modal-label">con su recibo.</div>${con.map(t => `<button type="button" class="recibo-hecho" onclick="reciboAbrir('${jsAttr(t.id)}')">${reciboMov(t)}</button>`).join('')}` : ''}`;
}
function reciboFila(r, i, para) {
    const propuestos = para ? [{ t: para }] : r.candidatos || [];
    const distinto = para && r.lectura && !(Math.round(Number(para.amount) * 100) in r.lectura.importes);
    return `<div class="recibo-fila"><div class="recibo-nombre">${escapeHtml(r.nombre)}</div>
        ${r.error ? `<p class="finance-modal-note">${escapeHtml(r.error)}</p>` : ''}
        ${r.sinTexto && !para ? `<p class="finance-modal-note">No tiene texto que leer. Escribe cuánto fue y lo busco.</p><div class="recibo-importe"><input class="modal-input" inputmode="decimal" id="recibo-importe-${i}" placeholder="12,50" aria-label="Importe" onkeydown="if(event.key==='Enter')reciboPorImporte(${i})"><button type="button" class="btn-secondary" onclick="reciboPorImporte(${i})">buscar.</button></div>` : ''}
        ${distinto ? `<p class="finance-modal-note">En el archivo no aparece ${financeMoney(para.amount)}. Mira que sea este antes de unirlo.</p>` : ''}
        ${propuestos.map(({ t }) => `<div class="recibo-opcion"><span>${reciboMov(t)}</span><button type="button" class="btn-modal-primary" onclick="reciboUnir(${i},'${jsAttr(t.id)}',this)">es este.</button>${para ? '' : `<button type="button" class="btn-secondary" onclick="reciboNoEs(${i},'${jsAttr(t.id)}')">no es.</button>`}</div>`).join('')}
        ${!propuestos.length && r.candidatos ? '<p class="finance-modal-note">Ningún cargo encaja. Puede que tu banco aún no lo haya traído: prueba otra vez después de importar.</p>' : ''}</div>`;
}

async function reciboTexto(file) {
    await cargarScript(PDFJS_URL);
    pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_URL.replace('pdf.min.js', 'pdf.worker.min.js');
    const datos = new Uint8Array(await file.arrayBuffer()), tarea = pdfjsLib.getDocument({ data: datos, isEvalSupported: false }), doc = await tarea.promise;
    let t = '';
    for (let i = 1; i <= Math.min(doc.numPages, 5); i++) t += (await (await doc.getPage(i)).getTextContent()).items.map(x => x.str + (x.hasEOL ? '\n' : ' ')).join('') + '\n';
    tarea.destroy();
    return t;
}
async function recibosAnadir(files, guardado) {
    const mio = recibos;
    for (const file of files.slice(0, 30)) {
        const r = { nombre: (guardado || file.name).replace(/^\d{10,}_/, ''), file, guardado, clave: guardado || `${file.size}|${file.name}` };
        mio.leyendo++; recibosPintar();
        try {
            if (file.size > 25 * 1024 * 1024) r.error = 'Pesa más de 25 MB.';
            else {
                const t = /pdf$/i.test(file.type) || /\.pdf$/i.test(file.name) ? await reciboTexto(file) : '';
                if (t.replace(/\s/g, '').length < 20) r.sinTexto = true;
                else { r.lectura = reciboLeer(t); r.candidatos = reciboCandidatos(r.lectura, r.clave); }
            }
        } catch (e) { console.error(e); r.error = navigator.onLine === false ? 'Sin conexión no se puede leer.' : 'No se pudo leer este archivo.'; }
        mio.leyendo--;
        if (recibos !== mio) return;
        if (!mio.para || !r.error) mio.cola = mio.para ? [r] : [r, ...mio.cola]; else showToast(r.error, true);
        recibosPintar();
    }
}
async function reciboDeDocumentos(nombre) {
    try {
        const { data: { user } } = await sb.auth.getUser();
        const { data, error } = await sb.storage.from('documents').download(`${user.id}/${nombre}`);
        if (error) throw error;
        await recibosAnadir([new File([data], nombre, { type: data.type })], nombre);
    } catch (e) { console.error(e); showToast('No se pudo abrir ese documento', true); }
}
function reciboPorImporte(i) {
    const r = recibos.cola[i], n = Math.abs(financeProParseEuroAmount(document.getElementById('recibo-importe-' + i)?.value));
    if (!(n > 0)) { showToast('Escribe el importe', true); return; }
    // Con el importe a mano no hay fecha ni nombre con que comparar: salen los últimos cargos iguales.
    const c = Math.round(n * 100);
    r.candidatos = financePro.transactions.filter(t => t.type !== 'transfer' && !t.recibo && !(t.reciboNo || []).includes(r.clave) && Math.round(Number(t.amount) * 100) === c).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4).map(t => ({ t }));
    recibosPintar();
}
async function reciboNoEs(i, id) {
    const r = recibos.cola[i];
    if (!await commitFinanceChange(() => { const t = financePro.transactions.find(x => x.id === id); if (!t) return false; t.reciboNo = [...new Set([...(t.reciboNo || []), r.clave])].slice(-20); })) return;
    r.candidatos = r.candidatos.filter(c => c.t.id !== id);
    recibosPintar();
}
async function reciboUnir(i, id, boton) {
    const r = recibos.cola[i];
    if (!r || r.subiendo || financeGuardando) return;
    r.subiendo = true; boton.disabled = true;
    let subido = '';
    try {
        let nombre = r.guardado;
        if (!nombre) {
            const { data: { user } } = await sb.auth.getUser();
            nombre = `${Date.now()}_${sanitizeStorageFilename(r.file.name)}`;
            const { error } = await sb.storage.from('documents').upload(`${user.id}/${nombre}`, r.file, { upsert: false });
            if (error) throw error;
            subido = `${user.id}/${nombre}`;
        }
        const hecho = await commitFinanceChange(() => { const t = financePro.transactions.find(x => x.id === id); if (!t) return false; t.recibo = nombre; }, { ok: 'Recibo unido a su cargo' });
        if (!hecho) { if (subido) await sb.storage.from('documents').remove([subido]); return; }
        if (subido) loadDocuments();
        if (recibos.para) { closeModal(); repintarTrasModal(); return; }
        recibos.cola = recibos.cola.filter(x => x !== r);
        recibos.cola.forEach(x => { if (x.lectura) x.candidatos = reciboCandidatos(x.lectura, x.clave); });
        recibosPintar();
    } catch (e) { console.error(e); showToast('No se pudo guardar el recibo', true); }
    finally { r.subiendo = false; boton.disabled = false; }
}
