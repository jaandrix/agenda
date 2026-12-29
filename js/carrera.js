// ============================================================
//  AGENTE DE CARRERA (arriba de Empleo, solo en el ordenador)
//  El usuario deja aquí sus preferencias y su CV (perfilLaboral, en
//  «crear mi cv.»); Claude, por el conector (herramienta `carrera`), rellena
//  los perfiles profesionales, guarda las ofertas que encuentra con un CV y
//  una carta enfocados a cada una, y deja informes (mercado, contactos,
//  formación). La app solo los ordena y los convierte en PDF.
//  Datos: `centroCarrera` (sincronizado) = { preferencias: {...}, plantilla,
//  perfiles: [{ id, nombre, titular, resumen, habilidades }], ofertas: [{ id,
//  titulo, empresa, enlace, ubicacion, perfil, encaje, estado, fecha, notas,
//  cv: { titular, resumen, habilidades, empleos: [{ id, funciones, logros }] },
//  carta }], informes: [{ id, tipo, titulo, fecha, texto }] }.
// ============================================================
let centroCarrera = null;
let carreraPestana = 'ofertas';
let carreraFiltroEstado = 'todas';
const CARRERA_FRASE = 'Modo agente de carrera en Bitácora';
const CARRERA_ESTADOS = { nueva: 'nueva', enviada: 'enviada', entrevista: 'entrevista', descartada: 'descartada' };
const CARRERA_INFORMES = { mercado: 'mercado', contactos: 'contactos', formacion: 'formación', otro: 'informe' };
const CARRERA_PREFS = [
    ['busco', 'qué buscas', 'Puestos o tipo de trabajo que te interesan'],
    ['sectores', 'sectores', 'Educación, tecnología, comunicación...'],
    ['ubicacion', 'dónde', 'Ciudad, provincia, dispuesto a mudarte...'],
    ['modalidad', 'modalidad', 'Presencial, híbrido, remoto'],
    ['jornada', 'jornada', 'Completa, parcial, turnos...'],
    ['salario', 'salario mínimo', 'Bruto al año o neto al mes'],
    ['evitar', 'lo que no quieres', 'Empresas, tareas o condiciones que descartas'],
];
const CARRERA_PLANTILLAS = { clasica: 'clásica', editorial: 'editorial' };

function datosCarrera() {
    if (!centroCarrera || typeof centroCarrera !== 'object') centroCarrera = {};
    const c = centroCarrera;
    if (!c.preferencias || typeof c.preferencias !== 'object') c.preferencias = {};
    ['perfiles', 'ofertas', 'informes'].forEach(k => { if (!Array.isArray(c[k])) c[k] = []; });
    if (!CARRERA_PLANTILLAS[c.plantilla]) c.plantilla = 'clasica';
    return c;
}

async function guardarCentroCarrera(mensaje) {
    try { await saveData(); if (mensaje) showToast(mensaje); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
}

function carreraNorm(t) { return stripAccents(String(t || '').toLowerCase()).trim(); }

function carreraFecha(iso) {
    return iso ? new Date(iso + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) : '';
}

function renderCarrera() {
    const c = datosCarrera();
    const prefsHechas = CARRERA_PREFS.filter(([k]) => String(c.preferencias[k] || '').trim()).length;
    const activas = c.ofertas.filter(o => o.estado !== 'descartada').length;
    const pestanas = [['ofertas', `ofertas.${activas ? ` ${activas}` : ''}`], ['perfiles', `perfiles.${c.perfiles.length ? ` ${c.perfiles.length}` : ''}`], ['preferencias', 'preferencias.'], ['informes', `informes.${c.informes.length ? ` ${c.informes.length}` : ''}`]];
    const cuerpo = { ofertas: renderCarreraOfertas, perfiles: renderCarreraPerfiles, preferencias: renderCarreraPreferencias, informes: renderCarreraInformes }[carreraPestana] || renderCarreraOfertas;
    const pasos = [
        { hecho: !!perfilLaboral?.nombre, texto: 'Rellena tu CV base.', accion: 'openCv()', boton: 'crear mi cv.' },
        { hecho: prefsHechas >= 2, texto: 'Cuenta qué buscas.', accion: "carreraIr('preferencias')", boton: 'preferencias.' },
        { hecho: c.perfiles.length > 0, texto: `Conecta Claude y dile «${CARRERA_FRASE}».`, accion: 'copiarFraseCarrera()', boton: 'copiar frase.' },
    ];
    const pendientes = pasos.filter(p => !p.hecho);
    const checkPaso = '<svg class="car-paso-check" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8.5L6.5 11.5L12.5 4.8"/></svg>';
    const faltaPasoFrase = !pasos[2].hecho;
    return `
    <section class="lab car solo-escritorio">
        <header class="lab-cab">
            <div>
                <div class="lab-sobre">agente de carrera.</div>
                <div class="lab-mes">tu búsqueda de empleo.</div>
            </div>
            <div class="lab-controles">
                ${pestanas.map(([k, t]) => `<button class="lab-btn ${carreraPestana === k ? 'lab-btn-principal' : ''}" onclick="carreraIr('${k}')">${t}</button>`).join('')}
            </div>
        </header>
        ${pendientes.length ? `<div class="car-pasos">${pasos.map((p, i) => `<div class="car-paso ${p.hecho ? 'hecho' : ''}"><span class="car-paso-num">${p.hecho ? checkPaso : i + 1}</span><span>${escapeHtml(p.texto)}</span>${p.hecho ? '' : `<button class="lab-btn" onclick="${p.accion}">${p.boton}</button>`}</div>`).join('')}</div>` : ''}
        <div class="car-cuerpo">${cuerpo(c)}</div>
        <footer class="car-pie">
            <span>Lo rellena Claude con lo que guardas aquí. Dile <b>«${CARRERA_FRASE.toLowerCase()}»</b> y te dará la lista de encargos.</span>
            <span class="car-pie-acciones">
                ${faltaPasoFrase ? '' : '<button class="lab-btn" onclick="copiarFraseCarrera()">copiar frase.</button>'}
                <button class="lab-btn" onclick="carreraCambiarPlantilla()">plantilla: ${CARRERA_PLANTILLAS[c.plantilla]}.</button>
            </span>
        </footer>
    </section>`;
}

function carreraIr(pestana) { carreraPestana = pestana; render(); }

function copiarFraseCarrera() {
    const hecho = () => showToast('Frase copiada. Pégala en Claude.');
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(CARRERA_FRASE).then(hecho, () => copiarTextoConFallback(CARRERA_FRASE, hecho));
    else copiarTextoConFallback(CARRERA_FRASE, hecho);
}

function carreraCambiarPlantilla() {
    const c = datosCarrera();
    const claves = Object.keys(CARRERA_PLANTILLAS);
    c.plantilla = claves[(claves.indexOf(c.plantilla) + 1) % claves.length];
    render();
    guardarCentroCarrera(`Plantilla ${CARRERA_PLANTILLAS[c.plantilla]} para tus CV y cartas`);
}

function carreraFiltrarEstado(est) { carreraFiltroEstado = est; render(); }

function renderCarreraOfertas(c) {
    if (!c.ofertas.length) return `<div class="lab-nada">Aún no hay ofertas. Pide a Claude «busca y analiza ofertas de trabajo en mi sector» y las dejará aquí, cada una con su CV y su carta.</div>`;
    const nNueva = c.ofertas.filter(o => (o.estado || 'nueva') === 'nueva').length;
    const nEnviada = c.ofertas.filter(o => o.estado === 'enviada').length;
    const nEntrevista = c.ofertas.filter(o => o.estado === 'entrevista').length;
    const pl = (n, s, p) => `${n} ${n === 1 ? s : p}`;
    const resumen = `${pl(nNueva, 'nueva', 'nuevas')}, ${pl(nEnviada, 'enviada', 'enviadas')}, ${pl(nEntrevista, 'entrevista', 'entrevistas')}.`;
    const filtros = [['todas', 'todas.'], ['nueva', 'nuevas.'], ['enviada', 'enviadas.'], ['entrevista', 'entrevistas.'], ['descartada', 'descartadas.']];
    const orden = { nueva: 0, entrevista: 1, enviada: 2, descartada: 3 };
    const visibles = c.ofertas.filter(o => carreraFiltroEstado === 'todas' || (o.estado || 'nueva') === carreraFiltroEstado);
    const lista = [...visibles].sort((a, b) => (orden[a.estado] ?? 0) - (orden[b.estado] ?? 0) || (b.fecha || '').localeCompare(a.fecha || ''));
    return `
        <div class="car-resumen-bar">
            <span class="car-resumen-txt">${resumen}</span>
            <div class="car-filtros">${filtros.map(([k, lbl]) => `<button type="button" class="car-filtro ${carreraFiltroEstado === k ? 'activo' : ''}" onclick="carreraFiltrarEstado('${k}')">${lbl}</button>`).join('')}</div>
        </div>
        ${lista.length ? `<div class="car-lista">${lista.map(o => {
            const est = o.estado || 'nueva';
            const encajeCorto = o.encaje ? String(o.encaje).trim().slice(0, 96) + (String(o.encaje).trim().length > 96 ? '...' : '') : '';
            const fechaMostrar = est === 'enviada' && o.fechaEnvio ? `env. ${carreraFecha(o.fechaEnvio)}` : carreraFecha(o.fecha);
            return `
            <div class="car-oferta ${est === 'descartada' ? 'apagada' : ''}" role="button" tabindex="0" onclick="openOfertaCarrera('${jsAttr(o.id)}')" onkeydown="if(event.key==='Enter')openOfertaCarrera('${jsAttr(o.id)}')">
                <span class="car-fecha">${escapeHtml(fechaMostrar)}</span>
                <span class="car-oferta-txt">
                    <b>${escapeHtml(o.titulo || 'Oferta')}</b>
                    <small>${escapeHtml([o.empresa, o.ubicacion, o.perfil].filter(Boolean).join(', '))}</small>
                    ${encajeCorto ? `<small class="car-encaje">${escapeHtml(encajeCorto)}</small>` : ''}
                </span>
                <span class="car-marcas">${o.cv ? '<em>cv.</em>' : ''}${o.carta ? '<em>carta.</em>' : ''}</span>
                <select class="car-estado-sel car-${est}" aria-label="Estado de la oferta" onclick="event.stopPropagation()" onchange="estadoOfertaCarrera('${jsAttr(o.id)}', this.value, true)">
                    ${Object.entries(CARRERA_ESTADOS).map(([k, v]) => `<option value="${k}" ${est === k ? 'selected' : ''}>${v}.</option>`).join('')}
                </select>
            </div>`;
        }).join('')}</div>` : `<div class="lab-nada">Ninguna oferta en estado «${CARRERA_ESTADOS[carreraFiltroEstado] || carreraFiltroEstado}».</div>`}`;
}

function openOfertaCarrera(id) {
    const o = datosCarrera().ofertas.find(x => x.id === id);
    if (!o) return;
    const est = o.estado || 'nueva';
    const seguimiento = est === 'enviada' ? `
        <div class="car-seguimiento">
            <span>${o.fechaEnvio ? `enviada el ${carreraFecha(o.fechaEnvio)}.` : 'marcada como enviada.'}</span>
            ${o.recordatorioFecha
                ? `<span class="car-rec-hecho">recordatorio en el planificador el ${carreraFecha(o.recordatorioFecha)}.</span>`
                : `<button type="button" class="btn-secondary" style="width:auto" onclick="carreraCrearRecordatorio('${jsAttr(o.id)}')">recordatorio en 7 días.</button>`}
        </div>` : '';
    showModal(`
        <div class="modal-title">${escapeHtml(o.titulo || 'oferta')}.</div>
        <div class="car-ficha-sub">${escapeHtml([o.empresa, o.ubicacion].filter(Boolean).join(', '))}${o.perfil ? ` <span>perfil ${escapeHtml(o.perfil)}.</span>` : ''}</div>
        <div class="profe-dias-elegir">${Object.entries(CARRERA_ESTADOS).map(([k, v]) => `<button type="button" class="profe-chip ${est === k ? 'activa' : ''}" onclick="estadoOfertaCarrera('${jsAttr(o.id)}','${k}')">${v}.</button>`).join('')}</div>
        ${seguimiento}
        ${o.encaje ? `<div class="modal-label">por qué encaja</div><div class="car-texto">${linkifyText(o.encaje)}</div>` : ''}
        ${o.notas ? `<div class="modal-label">notas</div><div class="car-texto">${linkifyText(o.notas)}</div>` : ''}
        ${o.carta ? `<div class="modal-label">carta de presentación</div><div class="car-texto car-carta">${escapeHtml(o.carta)}</div>` : ''}
        <div class="car-ficha-botones">
            ${o.enlace ? `<a class="btn-secondary" href="${escapeHtml(o.enlace)}" target="_blank" rel="noopener noreferrer">ver la oferta.</a>` : ''}
            <button class="btn-secondary" onclick="carreraPdfCv('${jsAttr(o.id)}')"><i class='ico ico-bajar' aria-hidden=true></i> cv para esta oferta.</button>
            ${o.cv ? `<button class="btn-secondary" onclick="openCvComprobar('${jsAttr(o.id)}')">comprobar el cv.</button>` : ''}
            ${o.carta ? `<button class="btn-secondary" onclick="carreraPdfCarta('${jsAttr(o.id)}')"><i class='ico ico-bajar' aria-hidden=true></i> carta.</button>` : ''}
        </div>
        <button class="btn-secondary car-quitar" onclick="quitarOfertaCarrera('${jsAttr(o.id)}')">quitar esta oferta.</button>
    `);
}

// Cada frase adaptada, junto a la de tu perfil de la que sale: con un toque vuelve la tuya.
function openCvComprobar(id) {
    const o = datosCarrera().ofertas.find(x => x.id === id);
    if (!o?.cv) return;
    const i = jsAttr(id), empleos = o.cv.empleos || [];
    showModal(`
        <div class="modal-title">comprobar el cv.</div>
        <p class="finance-modal-note" style="margin-top:0">Lo adaptado para «${escapeHtml(o.titulo || 'esta oferta')}», con la frase de tu perfil de la que sale. Si alguna dice más de lo que hiciste, deja la tuya.</p>
        ${o.cv.titular || o.cv.resumen ? `<div class="letra-fila"><div class="letra-que">${escapeHtml(o.cv.titular || 'resumen')}</div><p class="letra-cita">${escapeHtml(o.cv.resumen || '')}</p><p class="letra-cita">El titular y el resumen los ha redactado la IA: léelos enteros.</p><div class="letra-pie"><button class="btn-secondary" onclick="cvQuitarResumen('${i}')">usar los míos.</button></div></div>` : ''}
        ${empleos.map((e, n) => { const w = entries.find(x => x.id === e.id); return `<div class="modal-label">${escapeHtml(w?.position || w?.title || 'empleo')}</div>${(e.frases || []).map((f, k) => `<div class="letra-fila"><div class="letra-que">${escapeHtml(f.propia ? f.original : f.texto)}</div>${f.texto === f.original ? '<p class="letra-cita">Tal como está en tu perfil.</p>' : `<p class="letra-cita">${f.propia ? 'Adaptada' : 'En tu perfil'}: «${escapeHtml(f.propia ? f.texto : f.original)}»</p><div class="letra-pie"><button class="btn-secondary" onclick="cvFrasePropia('${i}',${n},${k})">${f.propia ? 'usar la adaptada.' : 'usar la mía.'}</button></div>`}</div>`).join('') || '<p class="finance-modal-note">Esta versión es de antes de guardar el origen de cada frase. Pídele a Claude que rehaga el cv de esta oferta para comprobarlo.</p>'}`; }).join('')}
        <button class="btn-modal-primary" style="margin-top:16px" onclick="openOfertaCarrera('${i}')">hecho.</button>`);
}
function cvFrasePropia(id, n, k) {
    const e = datosCarrera().ofertas.find(x => x.id === id)?.cv?.empleos?.[n], f = e?.frases?.[k];
    if (!f) return;
    f.propia = !f.propia;
    ['funciones', 'logros'].forEach(de => { e[de] = e.frases.filter(x => x.de === de).map(x => x.propia ? x.original : x.texto).join('\n'); });
    openCvComprobar(id);
    guardarCentroCarrera();
}
function cvQuitarResumen(id) {
    const cv = datosCarrera().ofertas.find(x => x.id === id)?.cv;
    if (!cv) return;
    delete cv.titular; delete cv.resumen;
    openCvComprobar(id);
    guardarCentroCarrera('El CV llevará tu titular y tu resumen');
}

function estadoOfertaCarrera(id, estado, desdeFila = false) {
    const o = datosCarrera().ofertas.find(x => x.id === id);
    if (!o) return;
    o.estado = estado;
    if (estado === 'enviada' && !o.fechaEnvio) o.fechaEnvio = todayISO();
    if (desdeFila) {
        render();
        guardarCentroCarrera(`Oferta marcada como ${CARRERA_ESTADOS[estado] || estado}`);
    } else {
        openOfertaCarrera(id);
        repintarTrasModal();
        guardarCentroCarrera();
    }
}

function carreraCrearRecordatorio(id) {
    const o = datosCarrera().ofertas.find(x => x.id === id);
    if (!o) return;
    const base = new Date((o.fechaEnvio || todayISO()) + 'T12:00:00');
    base.setDate(base.getDate() + 7);
    const fechaRec = `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}-${String(base.getDate()).padStart(2, '0')}`;
    if (typeof dayPlanner === 'object' && dayPlanner) {
        if (!dayPlanner.days || typeof dayPlanner.days !== 'object') dayPlanner.days = {};
        if (!Array.isArray(dayPlanner.days[fechaRec])) dayPlanner.days[fechaRec] = [];
        dayPlanner.days[fechaRec].push({
            id: 'plan_car_' + Date.now(),
            text: `¿respondieron de ${o.empresa || o.titulo || 'la oferta'}?`,
            done: false
        });
    }
    o.recordatorioFecha = fechaRec;
    openOfertaCarrera(id);
    repintarTrasModal();
    guardarCentroCarrera(`Recordatorio añadido para el ${carreraFecha(fechaRec)}`);
}

function quitarOfertaCarrera(id) {
    const c = datosCarrera();
    c.ofertas = c.ofertas.filter(o => o.id !== id);
    closeModal();
    render();
    guardarCentroCarrera();
}

function renderCarreraPerfiles(c) {
    if (!c.perfiles.length) return `<div class="lab-nada">Los perfiles los arma Claude a partir de tus empleos, tus estudios y tu CV: uno por cada camino profesional que te interese. Pídele «actualiza mi perfil».</div>`;
    return `<div class="car-perfiles">${c.perfiles.map(p => `
        <article class="car-perfil">
            <div class="car-perfil-nombre">${escapeHtml(p.nombre || 'Perfil')}</div>
            ${p.titular ? `<div class="car-perfil-titular">${escapeHtml(p.titular)}</div>` : ''}
            ${p.resumen ? `<p>${escapeHtml(p.resumen)}</p>` : ''}
            ${(p.habilidades || []).length ? `<div class="car-perfil-hab">${p.habilidades.map(escapeHtml).join(', ')}</div>` : ''}
            <div class="car-perfil-acciones">
                <button class="lab-btn" onclick="carreraPdfCv(null,'${jsAttr(p.id)}')">cv de este perfil.</button>
                <button class="lab-btn" onclick="quitarPerfilCarrera('${jsAttr(p.id)}')" aria-label="Quitar perfil"><i class='ico ico-x' aria-hidden=true></i></button>
            </div>
        </article>`).join('')}</div>`;
}

function quitarPerfilCarrera(id) {
    const c = datosCarrera();
    c.perfiles = c.perfiles.filter(p => p.id !== id);
    render();
    guardarCentroCarrera();
}

function renderCarreraPreferencias(c) {
    return `<div class="car-prefs">
        ${CARRERA_PREFS.map(([k, t, ph]) => `<label class="car-pref"><span>${t}.</span><textarea id="car-pref-${k}" rows="2" class="modal-input" placeholder="${escapeHtml(ph)}">${escapeHtml(c.preferencias[k] || '')}</textarea></label>`).join('')}
        <div class="car-prefs-pie"><button class="lab-btn lab-btn-principal" onclick="guardarPreferenciasCarrera()">guardar.</button></div>
    </div>`;
}

function guardarPreferenciasCarrera() {
    const c = datosCarrera();
    CARRERA_PREFS.forEach(([k]) => {
        const el = document.getElementById('car-pref-' + k);
        if (el) c.preferencias[k] = el.value.trim();
    });
    c.preferencias.actualizado = todayISO();
    render();
    guardarCentroCarrera('Preferencias guardadas');
}

function renderCarreraInformes(c) {
    if (!c.informes.length) return `<div class="lab-nada">Aquí quedan los estudios que te haga Claude: cómo se mueve el mercado, contactos del sector y la formación que te falta.</div>`;
    const lista = [...c.informes].sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
    return `<div class="car-lista">${lista.map(i => `
        <button class="car-oferta" onclick="openInformeCarrera('${jsAttr(i.id)}')">
            <span class="car-fecha">${carreraFecha(i.fecha)}</span>
            <span class="car-oferta-txt"><b>${escapeHtml(i.titulo || 'Informe')}</b><small>${escapeHtml(String(i.texto || '').slice(0, 120))}</small></span>
            <span class="car-marcas"></span>
            <span class="car-estado">${CARRERA_INFORMES[i.tipo] || 'informe'}.</span>
        </button>`).join('')}</div>`;
}

function openInformeCarrera(id) {
    const i = datosCarrera().informes.find(x => x.id === id);
    if (!i) return;
    showModal(`
        <div class="modal-title">${escapeHtml(i.titulo || 'informe')}.</div>
        <div class="car-ficha-sub">${CARRERA_INFORMES[i.tipo] || 'informe'}, ${carreraFecha(i.fecha)}</div>
        <div class="car-texto car-informe">${linkifyText(i.texto || '')}</div>
        <button class="btn-secondary car-quitar" onclick="quitarInformeCarrera('${jsAttr(i.id)}')">quitar este informe.</button>
    `);
}

function quitarInformeCarrera(id) {
    const c = datosCarrera();
    c.informes = c.informes.filter(i => i.id !== id);
    closeModal();
    render();
    guardarCentroCarrera();
}

// ---------------------------------------------------------------- PDF
// El CV adaptado no cambia los datos: solo sustituye titular, resumen,
// habilidades y lo que se cuenta de cada empleo (el CV base sigue intacto).
async function carreraPdfCv(ofertaId, perfilId) {
    if (!perfilLaboral?.nombre) { showToast('Primero rellena tu CV base en «crear mi cv.»', true); return; }
    const c = datosCarrera();
    const o = ofertaId ? c.ofertas.find(x => x.id === ofertaId) : null;
    const p = o ? c.perfiles.find(x => carreraNorm(x.nombre) === carreraNorm(o.perfil)) : c.perfiles.find(x => x.id === perfilId);
    const ajuste = { ...(p ? { titular: p.titular, resumen: p.resumen, habilidades: p.habilidades } : {}), ...(o?.cv || {}) };
    const archivo = o ? [o.titulo, o.empresa].filter(Boolean).join(' ') : p?.nombre || '';
    try {
        await cargarBajoDemanda('cv');
        await cargarJsPDF();
        generarPdfCv({ ajuste, plantilla: c.plantilla, archivo, unaPagina: true });
        showToast('CV descargado');
    } catch (e) { console.error(e); showToast('No se pudo generar el PDF', true); }
}

async function carreraPdfCarta(ofertaId) {
    const o = datosCarrera().ofertas.find(x => x.id === ofertaId);
    if (!o?.carta) return;
    try {
        await cargarJsPDF();
        const yo = perfilLaboral || {};
        const editorial = datosCarrera().plantilla === 'editorial';
        const fuente = editorial ? 'times' : 'helvetica';
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF({ unit: 'pt', format: 'a4' });
        const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 64;
        let y = 76;
        doc.setFont(fuente, 'bold'); doc.setFontSize(editorial ? 24 : 20); doc.setTextColor(17, 17, 17);
        doc.text(yo.nombre || nombrePublico || '', M, y);
        y += 18;
        doc.setFont(fuente, 'normal'); doc.setFontSize(9.5); doc.setTextColor(105, 105, 105);
        const contacto = [yo.email, yo.telefono, yo.ciudad, yo.linkedin, yo.web].filter(Boolean).join(',  ');
        if (contacto) { doc.text(contacto, M, y); y += 14; }
        doc.setDrawColor(215, 215, 215); doc.setLineWidth(.6); doc.line(M, y, W - M, y);
        y += 30;
        const fecha = new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
        doc.text([yo.ciudad, fecha].filter(Boolean).join(', '), W - M - doc.getTextWidth([yo.ciudad, fecha].filter(Boolean).join(', ')), y);
        y += 34;
        doc.setFontSize(editorial ? 11.5 : 10.5); doc.setTextColor(17, 17, 17);
        String(o.carta).split(/\n{2,}|\r\n\r\n/).forEach(parrafo => {
            const lineas = doc.splitTextToSize(parrafo.replace(/\s*\n\s*/g, ' ').trim(), W - M * 2);
            if (y + lineas.length * 15 > H - 60) { doc.addPage(); y = 70; }
            doc.text(lineas, M, y);
            y += lineas.length * 15 + 10;
        });
        doc.save(`carta-${carreraArchivo([o.titulo, o.empresa].filter(Boolean).join(' '))}.pdf`);
        showToast('Carta descargada');
    } catch (e) { console.error(e); showToast('No se pudo generar el PDF', true); }
}

function carreraArchivo(t) {
    return String(t || 'oferta').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'oferta';
}

// ---------------------------------------------------------------- conector
// Lo que Claude manda con la herramienta `carrera`. Devuelve el resumen para
// el historial, o null si no hay nada que hacer.
function aplicarOpCarrera(op, ref) {
    const c = datosCarrera();
    const corto = t => String(t || '').slice(0, 60);
    if (op.accion === 'perfil') {
        const p = op.perfil || {};
        const igual = c.perfiles.find(x => carreraNorm(x.nombre) === carreraNorm(p.nombre));
        if (igual) Object.assign(igual, p);
        else c.perfiles.push({ id: 'carp_' + ref, ...p });
        return `perfil «${corto(p.nombre)}» ${igual ? 'actualizado' : 'creado'}.`;
    }
    if (op.accion === 'quitar_perfil') {
        const antes = c.perfiles.length;
        c.perfiles = c.perfiles.filter(x => x.id !== op.id);
        return antes === c.perfiles.length ? null : 'perfil quitado.';
    }
    if (op.accion === 'preferencias') {
        Object.assign(c.preferencias, op.preferencias || {}, { actualizado: todayISO() });
        return 'preferencias laborales actualizadas.';
    }
    if (op.accion === 'oferta') {
        const o = op.oferta || {};
        const igual = c.ofertas.find(x => (o.enlace && x.enlace === o.enlace) || (carreraNorm(x.titulo) === carreraNorm(o.titulo) && carreraNorm(x.empresa) === carreraNorm(o.empresa)));
        if (igual) { Object.assign(igual, o); return `oferta «${corto(o.titulo)}» actualizada.`; }
        c.ofertas.push({ id: 'caro_' + ref, estado: 'nueva', fecha: todayISO(), ...o });
        return `oferta «${corto(o.titulo)}»${o.empresa ? ', ' + corto(o.empresa) : ''}.`;
    }
    if (op.accion === 'oferta_editar' || op.accion === 'quitar_oferta') {
        const o = c.ofertas.find(x => x.id === op.id);
        if (!o) return null;
        if (op.accion === 'quitar_oferta') { c.ofertas = c.ofertas.filter(x => x !== o); return `oferta quitada «${corto(o.titulo)}».`; }
        Object.assign(o, op.cambios || {});
        return `oferta «${corto(o.titulo)}»${op.cambios?.estado ? ': ' + op.cambios.estado : ' actualizada'}.`;
    }
    if (op.accion === 'informe') {
        c.informes.push({ id: 'cari_' + ref, fecha: todayISO(), ...(op.informe || {}) });
        return `informe «${corto(op.informe?.titulo)}».`;
    }
    return null;
}
