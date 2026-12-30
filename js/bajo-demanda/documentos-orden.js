// Carpetas de Documentos, la ficha de cada archivo y lo que tu IA puede hacer con ellos. Una carpeta es el campo `carpeta`
// de las fichas (entries de tipo document); la ficha de un archivo lleva su nombre en `archivo`. Bitácora no lee ni ordena
// nada por su cuenta: lo hace la IA conectada cuando se le pide (leer_documentos, documento y ordenar_documentos).
const DOCS_CARPETAS_IDEAS = ['contratos', 'facturas', 'seguros', 'garantías', 'identidad', 'estudios', 'trabajo'];
const DOCS_PROMPT_ORDENAR = 'Lee mis documentos de Bitácora con leer_documentos y ordénalos. Antes de cambiar nada, enséñame en una lista en qué carpeta pondrías cada uno y espera a que te diga que sí. Después, de cada contrato, factura, seguro o garantía guarda un resumen de una frase y los datos que me puedan hacer falta (importe, fechas, número de contrato, teléfono, cómo darse de baja), siempre con la frase exacta del documento. Lo que no esté escrito, no lo pongas.';
const docsPromptDe = f => `Lee en Bitácora el documento «${f.title || docsTitulo(f.archivo)}» (archivo: ${f.archivo}) con leer_documentos y respóndeme solo con lo que diga, citando la frase y la página. Mi pregunta: `;

function docsCopiar(texto, aviso) {
    const hecho = () => showToast(aviso);
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(texto).then(hecho, () => copiarTextoConFallback(texto, hecho));
    else copiarTextoConFallback(texto, hecho);
}

function openMoverDocumento(archivos, alCerrar) {
    const nombres = [].concat(archivos), actual = nombres.length === 1 ? docsFichaDe(nombres[0])?.carpeta || '' : '';
    const hay = docsCarpetas(), ideas = DOCS_CARPETAS_IDEAS.filter(c => !hay.some(h => docsIgual(h, c)));
    window._docsMover = async carpeta => {
        const c = String(carpeta || '').trim().slice(0, 40);
        closeModal();
        await docsPonerCarpeta(nombres, c);
        showToast(c ? `Guardado en ${c}` : 'Fuera de las carpetas');
    };
    showModal(`
        <div class="modal-title">mover a una carpeta.</div>
        <p class="finance-modal-note" style="margin-top:0">${nombres.length === 1 ? escapeHtml(docsFichaDe(nombres[0])?.title || docsTitulo(nombres[0])) : `${nombres.length} archivos`}.</p>
        <div class="docs-carpetas-elegir">
            ${hay.map(c => `<button type="button" class="docs-carpeta ${docsIgual(c, actual) ? 'activa' : ''}" onclick="_docsMover('${jsAttr(c)}')">${escapeHtml(c)}.</button>`).join('')}
            ${ideas.map(c => `<button type="button" class="docs-carpeta idea" onclick="_docsMover('${jsAttr(c)}')">${escapeHtml(c)}.</button>`).join('')}
        </div>
        <form class="docs-nueva" onsubmit="event.preventDefault();const v=this.elements.nombre.value.trim();if(v)_docsMover(v)">
            <input class="modal-input" name="nombre" maxlength="40" placeholder="otra carpeta..." aria-label="nombre de la carpeta"><button class="btn-modal-primary">guardar.</button>
        </form>
        ${actual ? '<button class="btn-secondary" onclick="_docsMover(\'\')">sacar de la carpeta.</button>' : ''}`);
}

function openNuevaCarpeta(carpeta = '') {
    const archivos = docsArchivos();
    if (!archivos.length) { showToast('Sube antes algún archivo: una carpeta existe mientras tenga algo dentro.', true); return; }
    const dentro = a => !!carpeta && docsIgual(docsFichaDe(a.name)?.carpeta, carpeta);
    showModal(`
        <div class="modal-title">${carpeta ? `${escapeHtml(carpeta)}.` : 'nueva carpeta.'}</div>
        <form id="docs-carpeta-form" onsubmit="event.preventDefault();docsGuardarCarpeta('${jsAttr(carpeta)}',this)">
            <div class="modal-label">nombre</div>
            <input class="modal-input" name="nombre" maxlength="40" required value="${escapeHtml(carpeta)}" placeholder="contratos">
            <div class="modal-label">qué lleva dentro</div>
            <div class="docs-marcar">${archivos.map(a => { const f = docsFichaDe(a.name); return `<label><input type="checkbox" name="a" value="${escapeHtml(a.name)}" ${dentro(a) ? 'checked' : ''}><span>${escapeHtml(f?.title || docsTitulo(a.name))}${f?.carpeta && !dentro(a) ? `<small>ahora en ${escapeHtml(f.carpeta)}</small>` : ''}</span></label>`; }).join('')}</div>
            <button class="btn-modal-primary" style="margin-top:14px">guardar.</button>
            ${carpeta ? `<button type="button" class="btn-secondary" onclick="docsDeshacerCarpeta('${jsAttr(carpeta)}')">quitar la carpeta, sin borrar nada.</button>` : ''}
        </form>`);
    enfocarSiTeclado(() => document.querySelector('#docs-carpeta-form [name=nombre]'));
}
async function docsGuardarCarpeta(antes, form) {
    const nombre = form.elements.nombre.value.trim();
    const marcados = [...form.querySelectorAll('[name=a]:checked')].map(x => x.value);
    if (!nombre) return;
    const fichas = antes ? entries.filter(e => e.type === 'document' && docsIgual(e.carpeta, antes)) : [];
    if (!marcados.length && !fichas.some(f => !f.archivo)) { showToast('Marca al menos un archivo: una carpeta existe mientras tenga algo dentro.', true); return; }
    fichas.forEach(f => { if (!f.archivo) f.carpeta = nombre; else if (!marcados.includes(f.archivo)) delete f.carpeta; });
    docsCarpeta = nombre;
    closeModal();
    await docsPonerCarpeta(marcados, nombre);
}
async function docsDeshacerCarpeta(carpeta) {
    const antes = entries.filter(e => e.type === 'document' && docsIgual(e.carpeta, carpeta)).map(e => [e.id, e.carpeta]);
    antes.forEach(([id]) => { delete entries.find(e => e.id === id).carpeta; });
    docsCarpeta = '';
    closeModal();
    await docsGuardar();
    showToastConDeshacer('Carpeta quitada', async () => {
        antes.forEach(([id, c]) => { const e = entries.find(x => x.id === id); if (e) e.carpeta = c; });
        await docsGuardar();
    });
}

// La ficha de un archivo: qué es, los datos que ha sacado la IA con su frase, y dónde está guardado.
function openFichaDocumento(nombre) {
    const f = docsFichaDe(nombre), n = jsAttr(nombre), titulo = f?.title || docsTitulo(nombre), pdf = /\.pdf$/i.test(nombre);
    const datos = f?.datos || [];
    showModal(`
        <div class="modal-title">${escapeHtml(titulo)}</div>
        <p class="finance-modal-note" style="margin-top:0">${escapeHtml([f?.docTipo && f.docTipo !== 'otro' ? f.docTipo : '', f?.carpeta ? `en ${f.carpeta}` : 'sin carpeta', f?.date ? `caduca el ${financeDateLabelShort(f.date)}` : ''].filter(Boolean).join(', '))}.</p>
        ${f?.resumen ? `<p class="docs-resumen">${escapeHtml(f.resumen)}</p>` : ''}
        ${datos.length ? `<div class="docs-datos">${datos.map((d, i) => `
            <details><summary><span>${escapeHtml(d.dato || '')}</span><b>${escapeHtml(d.valor || '')}</b></summary>
                <p class="letra-cita">«${escapeHtml(d.cita || '')}»${d.pagina ? `, página ${Number(d.pagina)}.` : ''}</p>
                <div class="docs-dato-pie">${d.comprobada ? '' : '<span>No se ha podido comparar con el archivo: compruébalo.</span>'}${pdf ? `<button type="button" class="btn-secondary" onclick="openPdfViewer('${n}'${d.pagina ? `,{pagina:${Number(d.pagina)}}` : ''})">verlo en el documento.</button>` : ''}<button type="button" class="btn-secondary" onclick="docsQuitarDato('${n}',${i})">quitar.</button></div>
            </details>`).join('')}</div>
            <p class="docs-nota">Los ha sacado tu IA. Cada uno lleva la frase del documento: pulsa para verla.</p>`
        : `<p class="docs-nota">Aún no hay datos de este documento. Pídeselos a tu IA conectada: los guarda aquí con la frase de donde salen.</p>`}
        ${f?.plazos?.length ? `<button class="btn-secondary" onclick="openLetraPequena('${jsAttr(f.id)}')">letra pequeña.</button>` : ''}
        <div class="docs-ficha-acciones">
            <button class="btn-modal-primary" onclick="${docsAbrirDe(nombre)}">abrir.</button>
            <button class="btn-secondary" onclick="docsPreguntar('${n}')">preguntar a tu ia.</button>
            <button class="btn-secondary" onclick="openMoverDocumento('${n}')">mover a.</button>
            <button class="btn-secondary" onclick="docsEditarFicha('${n}')">editar la ficha.</button>
        </div>`);
}
function docsEditarFicha(nombre) { openEditEntry(docsAsegurarFicha(nombre).id); }
async function docsQuitarDato(nombre, i) {
    const f = docsFichaDe(nombre), d = f?.datos?.splice(i, 1)[0];
    if (!d) return;
    openFichaDocumento(nombre);
    await docsGuardar();
    showToastConDeshacer('Dato quitado', async () => { f.datos.splice(i, 0, d); await docsGuardar(); });
}
function docsPreguntar(nombre) {
    if (!servicios.iaDocumentos) { openDocsIA(); return; }
    docsCopiar(docsPromptDe(docsFichaDe(nombre) || { archivo: nombre }), 'Copiado: pégalo en Claude o ChatGPT y escribe tu pregunta');
}

function openDocsIA() {
    const si = !!servicios.iaDocumentos;
    showModal(`
        <div class="modal-title">documentos y tu ia.</div>
        <p class="finance-modal-note" style="margin-top:0">Con Claude o ChatGPT conectado a Bitácora, puede leer los archivos que tienes aquí, contestar a lo que le preguntes, ordenarlos en carpetas y guardar los datos importantes de cada uno. Solo lo hace cuando se lo pides.</p>
        <label class="docs-permiso"><span><b>dejar que mi ia lea mis archivos.</b><small>Vale para tus enlaces con permiso de lectura. Lo que lea pasa por la empresa de esa IA. Se quita aquí cuando quieras.</small></span><input type="checkbox" ${si ? 'checked' : ''} onchange="docsPermitirIA(this.checked)"></label>
        <div id="docs-ia-frase" ${si ? '' : 'hidden'}>
            <div class="modal-label">para empezar, pégale esto</div>
            <p class="docs-prompt">${escapeHtml(DOCS_PROMPT_ORDENAR)}</p>
            <button class="btn-modal-primary" onclick="docsCopiar(DOCS_PROMPT_ORDENAR,'Copiado: pégalo en Claude o ChatGPT')">copiar.</button>
        </div>
        <button class="btn-secondary" onclick="closeModal();switchView('settings')">mis conexiones.</button>`);
}
async function docsPermitirIA(si) {
    servicios.iaDocumentos = si;
    const frase = document.getElementById('docs-ia-frase');
    if (frase) frase.hidden = !si;
    await saveData();
    showToast(si ? 'Tu IA ya puede leer tus archivos' : 'Tu IA ya no puede leer tus archivos');
}
