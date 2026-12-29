// ============================================================
//  CV (Empleo → "crear mi cv.")
//  Un asistente por pasos que pregunta lo que un CV necesita y no está
//  en Bitácora (contacto, formación, cursos, proyectos, idiomas) y, por
//  cada empleo, qué hacías y qué habilidades ganaste. Con eso genera un
//  PDF de una columna, al estilo europeo, de una o dos páginas.
//  Datos: `perfilLaboral` (sincronizado) y, en cada entrada de empleo,
//  cvCiudad / cvFunciones / cvAprendido / cvHabilidades.
// ============================================================
const CV_NIVELES = ['Nativo', 'C2', 'C1', 'B2', 'B1', 'A2', 'A1'];
const CV_NIVEL_MCER = { Nativo: 'lengua materna', C2: 'C2, competente', C1: 'C1, competente', B2: 'B2, independiente', B1: 'B1, independiente', A2: 'A2, básico', A1: 'A1, básico' };
// Listas opcionales del CV: [clave, etiqueta del botón, campos [id, texto de ejemplo]].
const CV_EXTRAS = {
    certificaciones: ['certificaciones y cursos.', '+ curso.', [['titulo', 'Título del curso o certificado'], ['centro', 'Quién lo da'], ['anio', 'Año']]],
    proyectos: ['proyectos.', '+ proyecto.', [['nombre', 'Nombre del proyecto'], ['descripcion', 'Qué es y qué hiciste, en una o dos frases'], ['enlace', 'Enlace (opcional)']]],
    voluntariado: ['voluntariado.', '+ voluntariado.', [['rol', 'Qué hacías'], ['organizacion', 'Organización'], ['periodo', 'Cuándo (2023 a 2025)'], ['descripcion', 'En una frase (opcional)']]],
};
let cvBorrador = null;
let cvEmpleosBorrador = {};
let cvPaso = 0;

function cvEmpleos() {
    const hoy = todayISO();
    return entries.filter(e => e.type === 'work').sort((a, b) => {
        const aActivo = !a.endDate || a.endDate >= hoy, bActivo = !b.endDate || b.endDate >= hoy;
        if (aActivo !== bActivo) return aActivo ? -1 : 1;
        return (b.startDate || '').localeCompare(a.startDate || '');
    });
}

function cvPuesto(w) { return w.position || w.title || 'Puesto'; }
function cvEmpresa(w) { return w.company || (w.position ? w.title : '') || ''; }

function cvPasos() {
    return ['tu', ...cvEmpleos().map(w => 'emp:' + w.id), 'formacion', 'extras', 'habilidades', 'perfil', 'listo'];
}

function cvLista(texto) {
    return String(texto || '').split(/[,\n]/).map(x => x.trim()).filter(Boolean);
}

function openCv() {
    const c = typeof carreraActiva === 'function' ? carreraActiva() : null;
    const base = perfilLaboral || {};
    cvBorrador = {
        nombre: base.nombre || nombrePublico || userName || '',
        titular: base.titular || '',
        email: base.email || '',
        telefono: base.telefono || '',
        ciudad: base.ciudad || '',
        linkedin: base.linkedin || (/linkedin/i.test(base.web || '') ? base.web : ''),
        web: !base.linkedin && /linkedin/i.test(base.web || '') ? '' : base.web || '',
        certificaciones: base.certificaciones || [],
        proyectos: base.proyectos || [],
        voluntariado: base.voluntariado || [],
        carnet: base.carnet || '',
        disponibilidad: base.disponibilidad || '',
        resumen: base.resumen || '',
        formacion: base.formacion?.length ? base.formacion : (c ? [{ titulo: c.grado, centro: c.universidad || '', inicio: (c.cuatrimestres || []).map(q => q.anio).filter(Boolean).sort()[0]?.slice(0, 4) || '', fin: '' }] : []),
        idiomas: base.idiomas?.length ? base.idiomas : [{ idioma: 'Español', nivel: 'Nativo' }],
        habilidades: base.habilidades || [],
        otros: base.otros || '',
    };
    cvEmpleosBorrador = Object.fromEntries(cvEmpleos().map(w => [w.id, {
        ciudad: w.cvCiudad || '',
        funciones: w.cvFunciones || '',
        aprendido: w.cvAprendido || w.logros || '',
        habilidades: w.cvHabilidades || [],
    }]));
    cvPaso = 0;
    showModal(`<div class="cv" id="cv">${renderCvPaso()}</div>`);
}

function renderCvPaso() {
    const pasos = cvPasos();
    const paso = pasos[cvPaso];
    const b = cvBorrador;
    const campo = (id, etiqueta, valor, extra = '') => `<div><div class="modal-label">${etiqueta}</div><input id="${id}" class="modal-input" value="${escapeHtml(valor || '')}" ${extra}></div>`;
    let titulo = '', pregunta = '', cuerpo = '';
    if (paso === 'tu') {
        titulo = 'tú.';
        pregunta = 'Lo básico para que te puedan contactar.';
        cuerpo = `
            ${campo('cv-nombre', 'Nombre y apellidos', b.nombre)}
            ${campo('cv-titular', 'Qué eres, en una línea', b.titular, 'placeholder="Estudiante de Psicología, Dependiente con experiencia en atención al cliente"')}
            <div class="modal-row">${campo('cv-email', 'Correo', b.email, 'type="email"')}${campo('cv-telefono', 'Teléfono', b.telefono, 'type="tel"')}</div>
            ${campo('cv-ciudad', 'Ciudad', b.ciudad)}
            <div class="modal-row">${campo('cv-linkedin', 'LinkedIn (opcional)', b.linkedin, 'placeholder="linkedin.com/in/tunombre"')}${campo('cv-web', 'Web o portfolio (opcional)', b.web)}</div>`;
    } else if (paso.startsWith('emp:')) {
        const w = entries.find(e => e.id === paso.slice(4));
        const d = cvEmpleosBorrador[w.id];
        titulo = `${escapeHtml(cvPuesto(w).toLowerCase())}.`;
        pregunta = `${escapeHtml(cvEmpresa(w) || 'Este empleo')}, ${cvFechas(w.startDate, w.endDate)}. Cuéntale a Bitácora qué hiciste allí; con eso se escribe esta parte del CV.`;
        cuerpo = `
            ${campo('cv-ciudad-emp', 'Ciudad (opcional)', d.ciudad)}
            <div class="modal-label">¿Qué hacías en tu día a día? (cada frase sale como un punto)</div>
            <textarea id="cv-funciones" class="modal-input cv-texto" placeholder="Atendía a clientes en caja, reponía el almacén y cerraba la tienda.">${escapeHtml(d.funciones)}</textarea>
            <div class="modal-label">¿Qué aprendiste o de qué estás orgulloso? (una cosa por línea)</div>
            <textarea id="cv-aprendido" class="modal-input cv-texto" placeholder="Gestionar las quejas sin perder la calma.\nFormé a dos compañeros nuevos.">${escapeHtml(d.aprendido)}</textarea>
            <div class="modal-label">Habilidades que ganaste (separadas por comas)</div>
            <input id="cv-habilidades-emp" class="modal-input" value="${escapeHtml(d.habilidades.join(', '))}" placeholder="atención al cliente, trabajo en equipo, caja">`;
    } else if (paso === 'formacion') {
        titulo = 'formación.';
        pregunta = 'Lo que has estudiado, de lo más reciente a lo más antiguo. Deja el fin vacío si aún estás en ello.';
        cuerpo = `<div id="cv-formacion">${(b.formacion.length ? b.formacion : [{}]).map(renderCvFormacionFila).join('')}</div>
            <button class="pedido-btn" onclick="cvLeerPaso();cvBorrador.formacion.push({});cvRepintar()">+ estudios.</button>`;
    } else if (paso === 'extras') {
        titulo = 'algo más.';
        pregunta = 'Cursos, proyectos y voluntariado. Todo es opcional: lo que dejes vacío no sale.';
        cuerpo = Object.entries(CV_EXTRAS).map(([clave, [etiqueta, boton]]) => `
            <div class="modal-label" style="margin-top:12px">${etiqueta}</div>
            <div id="cv-${clave}">${b[clave].map(x => renderCvExtraFila(clave, x)).join('')}</div>
            <button class="pedido-btn" onclick="cvLeerPaso();cvBorrador.${clave}.push({});cvRepintar()">${boton}</button>`).join('');
    } else if (paso === 'habilidades') {
        const deEmpleos = [...new Set(Object.values(cvEmpleosBorrador).flatMap(d => d.habilidades))];
        if (!b.habilidades.length) b.habilidades = deEmpleos;
        const sugeridas = deEmpleos.filter(h => !b.habilidades.some(x => x.toLowerCase() === h.toLowerCase()));
        titulo = 'idiomas y habilidades.';
        pregunta = 'Los idiomas que hablas y lo que sabes hacer bien.';
        cuerpo = `
            <div id="cv-idiomas">${b.idiomas.map(renderCvIdiomaFila).join('')}</div>
            <button class="pedido-btn" onclick="cvLeerPaso();cvBorrador.idiomas.push({idioma:'',nivel:'B2'});cvRepintar()">+ idioma.</button>
            <div class="modal-label" style="margin-top:16px">Habilidades (separadas por comas)</div>
            <textarea id="cv-habilidades" class="modal-input cv-texto" placeholder="Excel, atención al cliente, Photoshop, carnet de conducir...">${escapeHtml(b.habilidades.join(', '))}</textarea>
            ${sugeridas.length ? `<div class="cv-sugeridas"><span>de tus empleos:</span>${sugeridas.map(h => `<button onclick="cvAnadirHabilidad(this.textContent)">${escapeHtml(h)}</button>`).join('')}</div>` : ''}
            <div class="modal-row">${campo('cv-carnet', 'Carné de conducir (opcional)', b.carnet, 'placeholder="B, con coche propio"')}${campo('cv-disponibilidad', 'Disponibilidad (opcional)', b.disponibilidad, 'placeholder="Inmediata, jornada completa"')}</div>
            ${campo('cv-otros', 'Otros (opcional)', b.otros)}`;
    } else if (paso === 'perfil') {
        titulo = 'tu perfil.';
        pregunta = 'Tres o cuatro líneas que abren el CV. Bitácora te propone un borrador con todo lo anterior: cámbialo a tu gusto.';
        cuerpo = `<textarea id="cv-resumen" class="modal-input cv-texto cv-texto-alto">${escapeHtml(b.resumen || cvBorradorResumen())}</textarea>
            <button class="pedido-btn" onclick="document.getElementById('cv-resumen').value=cvBorradorResumen()">volver a proponer.</button>`;
    } else {
        const empleos = cvEmpleos();
        titulo = 'listo.';
        pregunta = 'Tu CV tendrá:';
        cuerpo = `<ul class="cv-resumen-lista">
            <li><b>${escapeHtml(b.nombre || 'sin nombre')}</b>${b.titular ? `, ${escapeHtml(b.titular)}` : ''}</li>
            <li>${empleos.length} ${empleos.length === 1 ? 'empleo' : 'empleos'}, ${b.formacion.filter(f => f.titulo).length} de formación, ${b.idiomas.filter(i => i.idioma).length} idiomas, ${b.habilidades.length} habilidades</li>
            ${Object.keys(CV_EXTRAS).some(k => b[k].length) ? `<li>${b.certificaciones.length} cursos, ${b.proyectos.length} proyectos, ${b.voluntariado.length} de voluntariado</li>` : ''}
            ${!b.email && !b.telefono ? '<li class="cv-falta">Falta un correo o un teléfono de contacto.</li>' : ''}
        </ul>`;
    }
    const ultimo = cvPaso === pasos.length - 1;
    return `
        <div class="cv-progreso">${pasos.map((_, i) => `<span class="${i <= cvPaso ? 'hecho' : ''}"></span>`).join('')}</div>
        <div class="cv-kicker">crear mi cv. paso ${cvPaso + 1} de ${pasos.length}.</div>
        <div class="modal-title">${titulo}</div>
        <div class="cv-pregunta">${pregunta}</div>
        ${cuerpo}
        <div class="cv-nav">
            ${cvPaso ? '<button class="btn-secondary" onclick="cvIr(-1)"><i class="ico ico-izq" aria-hidden="true"></i> atrás.</button>' : '<span></span>'}
            ${ultimo ? '<button class="btn-modal-primary" onclick="guardarYGenerarCv()">descargar pdf.</button>' : '<button class="btn-modal-primary" onclick="cvIr(1)">siguiente →</button>'}
        </div>`;
}

function renderCvFormacionFila(f, i) {
    return `<div class="cv-fila" data-i="${i}">
        <input class="modal-input cv-f-titulo" value="${escapeHtml(f.titulo || '')}" placeholder="Grado en..., Bachillerato, FP de...">
        <input class="modal-input cv-f-centro" value="${escapeHtml(f.centro || '')}" placeholder="Centro">
        <div class="cv-fila-fechas"><input class="modal-input cv-f-inicio" value="${escapeHtml(f.inicio || '')}" placeholder="Desde (2022)"><input class="modal-input cv-f-fin" value="${escapeHtml(f.fin || '')}" placeholder="Hasta (vacío = en curso)"></div>
    </div>`;
}

function renderCvIdiomaFila(x) {
    return `<div class="cv-idioma"><input class="modal-input cv-i-idioma" value="${escapeHtml(x.idioma || '')}" placeholder="Inglés"><select class="modal-input cv-i-nivel">${CV_NIVELES.map(n => `<option ${n === x.nivel ? 'selected' : ''}>${n}</option>`).join('')}</select></div>`;
}

function renderCvExtraFila(clave, x) {
    return `<div class="cv-fila">${CV_EXTRAS[clave][2].map(([k, ej]) => `<input class="modal-input" data-k="${k}" value="${escapeHtml(x[k] || '')}" placeholder="${escapeHtml(ej)}">`).join('')}</div>`;
}

function cvLeerPaso() {
    const v = id => document.getElementById(id)?.value.trim() ?? null;
    const paso = cvPasos()[cvPaso];
    const b = cvBorrador;
    if (paso === 'tu') Object.assign(b, { nombre: v('cv-nombre'), titular: v('cv-titular'), email: v('cv-email'), telefono: v('cv-telefono'), ciudad: v('cv-ciudad'), linkedin: v('cv-linkedin'), web: v('cv-web') });
    else if (paso.startsWith('emp:')) cvEmpleosBorrador[paso.slice(4)] = { ciudad: v('cv-ciudad-emp'), funciones: v('cv-funciones'), aprendido: v('cv-aprendido'), habilidades: cvLista(v('cv-habilidades-emp')) };
    else if (paso === 'formacion') b.formacion = [...document.querySelectorAll('#cv-formacion .cv-fila')].map(f => ({ titulo: f.querySelector('.cv-f-titulo').value.trim(), centro: f.querySelector('.cv-f-centro').value.trim(), inicio: f.querySelector('.cv-f-inicio').value.trim(), fin: f.querySelector('.cv-f-fin').value.trim() }));
    else if (paso === 'extras') Object.keys(CV_EXTRAS).forEach(clave => {
        b[clave] = [...document.querySelectorAll(`#cv-${clave} .cv-fila`)].map(f => Object.fromEntries([...f.querySelectorAll('[data-k]')].map(i => [i.dataset.k, i.value.trim()])));
    });
    else if (paso === 'habilidades') {
        b.carnet = v('cv-carnet');
        b.disponibilidad = v('cv-disponibilidad');
        b.idiomas = [...document.querySelectorAll('#cv-idiomas .cv-idioma')].map(f => ({ idioma: f.querySelector('.cv-i-idioma').value.trim(), nivel: f.querySelector('.cv-i-nivel').value }));
        b.habilidades = cvLista(v('cv-habilidades'));
        b.otros = v('cv-otros');
    } else if (paso === 'perfil') b.resumen = v('cv-resumen');
}

function cvRepintar() {
    const el = document.getElementById('cv');
    if (el) el.innerHTML = renderCvPaso();
}

function cvIr(delta) {
    cvLeerPaso();
    if (cvPasos()[cvPaso] === 'tu' && !cvBorrador.nombre) { showToast('Escribe tu nombre', true); return; }
    cvPaso = Math.max(0, Math.min(cvPasos().length - 1, cvPaso + delta));
    cvRepintar();
    document.querySelector('#modal-container .modal-sheet')?.scrollTo(0, 0);
}

function cvAnadirHabilidad(h) {
    const t = document.getElementById('cv-habilidades');
    if (!t) return;
    t.value = [...cvLista(t.value), h].join(', ');
    cvLeerPaso();
    cvRepintar();
}

function cvMesesExperiencia() {
    const hoy = todayISO();
    return cvEmpleos().reduce((t, w) => {
        if (!w.startDate) return t;
        const fin = w.endDate && w.endDate < hoy ? w.endDate : hoy;
        return t + Math.max(0, Math.round((new Date(fin) - new Date(w.startDate)) / (30.44 * 86400000)));
    }, 0);
}

function cvListaNatural(xs) {
    return xs.length <= 1 ? xs.join('') : xs.slice(0, -1).join(', ') + ' y ' + xs[xs.length - 1];
}

function cvBorradorResumen() {
    const b = cvBorrador;
    const meses = cvMesesExperiencia();
    const puestos = [...new Set(cvEmpleos().map(w => cvPuesto(w).toLowerCase()))].slice(0, 2);
    const habilidades = [...new Set([...Object.values(cvEmpleosBorrador).flatMap(d => d.habilidades), ...b.habilidades].map(h => h.toLowerCase()))].slice(0, 4);
    const formacion = b.formacion.find(f => f.titulo);
    const exp = meses >= 12 ? `${Math.round(meses / 12)} ${Math.round(meses / 12) === 1 ? 'año' : 'años'}` : `${meses} ${meses === 1 ? 'mes' : 'meses'}`;
    const frases = [];
    if (formacion) frases.push(`${formacion.fin ? 'Formación:' : 'Cursando'} ${formacion.titulo}${formacion.centro ? ` (${formacion.centro})` : ''}.`);
    if (puestos.length && meses) frases.push(`${exp} de experiencia como ${cvListaNatural(puestos)}.`);
    if (habilidades.length) frases.push(`Destaco en ${cvListaNatural(habilidades)}.`);
    frases.push('Busco un puesto en el que seguir aprendiendo y aportar desde el primer día.');
    return frases.join(' ');
}

function cvFechas(inicio, fin) {
    const f = iso => {
        if (!iso) return '';
        if (/^\d{4}$/.test(iso)) return iso;
        const d = new Date(iso + (iso.length === 10 ? 'T12:00:00' : ''));
        return isNaN(d) ? iso : d.toLocaleDateString('es-ES', { month: 'short', year: 'numeric' }).replace('.', '');
    };
    const hoy = todayISO();
    return `${f(inicio)} – ${!fin || fin >= hoy ? 'actualidad' : f(fin)}`;
}

async function guardarYGenerarCv() {
    cvLeerPaso();
    perfilLaboral = { ...cvBorrador, formacion: cvBorrador.formacion.filter(f => f.titulo), idiomas: cvBorrador.idiomas.filter(i => i.idioma), ...Object.fromEntries(Object.entries(CV_EXTRAS).map(([k, x]) => [k, cvBorrador[k].filter(f => f[x[2][0][0]])])), actualizado: todayISO() };
    Object.entries(cvEmpleosBorrador).forEach(([id, d]) => {
        const w = entries.find(e => e.id === id);
        if (!w) return;
        w.cvCiudad = d.ciudad; w.cvFunciones = d.funciones; w.cvAprendido = d.aprendido; w.cvHabilidades = d.habilidades;
    });
    try { await cargarJsPDF(); generarPdfCv(); }
    catch (e) { console.error(e); showToast('No se pudo generar el PDF', true); return; }
    closeModal();
    showToast('CV descargado');
    try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
}

// Una o dos páginas: si se pide una página (CV enfocado a una oferta), prueba escalas y márgenes compactos hasta encajar.
function generarPdfCv(opc = {}) {
    if (typeof window.jspdf === 'undefined') throw new Error('jsPDF no cargado');
    let doc = cvComponerPdf(opc, 1);
    if (opc.unaPagina && doc.getNumberOfPages() > 1) {
        for (const esc of [0.94, 0.88, 0.82]) {
            doc = cvComponerPdf({ ...opc, compacto: true }, esc);
            if (doc.getNumberOfPages() === 1) break;
        }
    } else if (doc.getNumberOfPages() > 2) {
        doc = cvComponerPdf(opc, .9);
    }
    const nombreArchivo = ([perfilLaboral.nombre, opc.archivo].filter(Boolean).join(' ') || 'cv').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!opc.sinGuardar) doc.save(`cv-${nombreArchivo}.pdf`);
    return doc;
}

function cvPuntos(texto) {
    return String(texto || '').split(/\n|(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑ¿¡])/).map(x => x.replace(/^\s*[-•*–]\s*/, '').trim()).filter(Boolean);
}

function cvEnlace(t) { return /^https?:\/\//i.test(t) ? t : 'https://' + t; }

function cvComponerPdf(opc, escala) {
    const aj = opc.ajuste || {};
    const p = { ...perfilLaboral, ...Object.fromEntries(['titular', 'resumen'].filter(k => String(aj[k] || '').trim()).map(k => [k, aj[k]])), ...(aj.habilidades?.length ? { habilidades: aj.habilidades } : {}) };
    const ajEmpleo = id => (aj.empleos || []).find(x => x.id === id) || {};
    const editorial = opc.plantilla === 'editorial';
    const FUENTE = editorial ? 'times' : 'helvetica';
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
    const M = opc.compacto ? 46 : 56, ANCHO = W - M * 2, ARRIBA = opc.compacto ? 42 : 58, ABAJO = H - (opc.compacto ? 42 : 56);
    const TINTA = [28, 30, 34], GRIS = [100, 104, 112], ACENTO = [36, 68, 110], LINEA = [212, 216, 222];
    const E = n => n * escala * (editorial ? 1.05 : 1);

    // Cada pieza sabe su alto y cómo pintarse desde arriba; un bloque (lista de piezas) no se parte entre páginas.
    const fuente = (tam, estilo = 'normal', color = TINTA) => { doc.setFont(FUENTE, estilo); doc.setFontSize(E(tam)); doc.setTextColor(...color); };
    const hueco = h => ({ h: E(h), pinta: () => {} });
    const parrafo = (t, tam, { estilo = 'normal', color = TINTA, x = M, ancho = M + ANCHO - x, inter = 1.42, enlace = '', punto = false } = {}) => {
        fuente(tam, estilo, color);
        return doc.splitTextToSize(String(t), ancho).map((linea, i) => ({ h: E(tam) * inter, pinta: y => {
            fuente(tam, estilo, color);
            if (punto && !i) { doc.setFillColor(...ACENTO); doc.circle(x - 8, y + E(tam) * .55, 1.3, 'F'); }
            doc.text(linea, x, y + E(tam) * .85);
            if (enlace) doc.link(x, y, doc.getTextWidth(linea), E(tam) * 1.2, { url: enlace });
        } }));
    };
    const titulado = (titulo, derecha, tam = 11) => {
        fuente(9, 'normal', GRIS);
        const anchoDer = derecha ? doc.getTextWidth(derecha) : 0;
        const piezas = parrafo(titulo, tam, { estilo: 'bold', ancho: ANCHO - anchoDer - 16, inter: 1.35 });
        if (derecha) {
            const primera = piezas[0].pinta;
            piezas[0].pinta = y => { primera(y); fuente(9, 'normal', GRIS); doc.text(derecha, W - M, y + E(tam) * .85, { align: 'right' }); };
        }
        return piezas;
    };
    const vinetas = lista => lista.flatMap(l => [hueco(1.5), ...parrafo(l, 9.8, { x: M + 12, punto: true })]);

    let y = ARRIBA;
    const alto = piezas => piezas.reduce((t, x) => t + x.h, 0);
    const poner = piezas => {
        if (y + alto(piezas) > ABAJO && alto(piezas) <= ABAJO - ARRIBA) { doc.addPage(); y = ARRIBA; }
        piezas.forEach(x => {
            if (y + x.h > ABAJO + 1) { doc.addPage(); y = ARRIBA; }
            x.pinta(y); y += x.h;
        });
    };
    const cabeza = nombre => [hueco(opc.compacto ? 9 : 13), { h: E(opc.compacto ? 20 : 24), pinta: top => {
        fuente(editorial ? 12.5 : 9.5, editorial ? 'italic' : 'bold', ACENTO);
        doc.text(editorial ? nombre.toLowerCase() + '.' : nombre.toUpperCase(), M, top + E(10), editorial ? {} : { charSpace: 1.1 });
        doc.setDrawColor(...LINEA); doc.setLineWidth(.7); doc.line(M, top + E(16), W - M, top + E(16));
    } }];
    // El título de la sección va en el mismo bloque que su primera entrada: nunca se queda solo al pie.
    const seccion = (nombre, bloques) => {
        const lista = bloques.filter(b => b.length);
        lista.forEach((b, i) => poner(i ? [hueco(9), ...b] : [...cabeza(nombre), ...b]));
    };

    // ---- cabecera
    poner(parrafo(p.nombre || '', editorial ? 30 : 27, { estilo: 'bold', inter: 1.12 }));
    if (p.titular) poner([hueco(3), ...parrafo(p.titular, 12.5, { color: ACENTO })]);
    const contacto = [
        p.email && [p.email, 'mailto:' + p.email], p.telefono && [p.telefono, 'tel:' + p.telefono.replace(/\s/g, '')], p.ciudad && [p.ciudad, ''],
        ...[p.linkedin, p.web].filter(Boolean).map(u => [u.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, ''), cvEnlace(u)]),
    ].filter(Boolean);
    if (contacto.length) {
        fuente(9.3, 'normal', GRIS);
        const SEP = '   |   ';
        const filas = [[]];
        let x = 0;
        contacto.forEach(c => {
            const w = doc.getTextWidth(c[0]), s = filas.at(-1).length ? doc.getTextWidth(SEP) : 0;
            if (x + s + w > ANCHO && filas.at(-1).length) { filas.push([c]); x = w; }
            else { filas.at(-1).push(c); x += s + w; }
        });
        poner([hueco(6), ...filas.map(fila => ({ h: E(14), pinta: top => {
            let px = M;
            fila.forEach(([t, url], i) => {
                fuente(9.3, 'normal', GRIS);
                if (i) { doc.setTextColor(...LINEA); doc.text(SEP, px, top + E(9)); px += doc.getTextWidth(SEP); doc.setTextColor(...GRIS); }
                doc.text(t, px, top + E(9));
                if (url) doc.link(px, top, doc.getTextWidth(t), E(12), { url });
                px += doc.getTextWidth(t);
            });
        } }))]);
    }
    poner([hueco(8), { h: 2, pinta: top => { doc.setDrawColor(...ACENTO); doc.setLineWidth(1.4); doc.line(M, top, W - M, top); } }]);

    if (p.resumen) seccion('Perfil profesional', [parrafo(p.resumen, 10.2, { inter: 1.5 })]);

    seccion('Experiencia', cvEmpleos().map(w => {
        const ae = ajEmpleo(w.id);
        const lugar = [cvEmpresa(w), w.cvCiudad, String(WORK_MODALIDAD_LABELS[w.modalidad] || '').toLowerCase()].filter(Boolean).join(', ');
        const puntos = [...cvPuntos(ae.funciones || w.cvFunciones), ...cvPuntos(ae.logros || w.cvAprendido)];
        return [...titulado(cvPuesto(w), cvFechas(w.startDate, w.endDate)), ...(lugar ? parrafo(lugar, 10, { color: ACENTO }) : []), ...(puntos.length ? [hueco(2), ...vinetas(puntos)] : [])];
    }));

    seccion('Formación', (p.formacion || []).map(f => [
        ...titulado(f.titulo, f.inicio || f.fin ? `${f.inicio || ''} – ${f.fin || 'en curso'}` : ''),
        ...(f.centro ? parrafo(f.centro, 10, { color: ACENTO }) : []),
    ]));

    seccion('Certificaciones y cursos', (p.certificaciones || []).map(c => [
        ...titulado(c.titulo, c.anio || '', 10.3),
        ...(c.centro ? parrafo(c.centro, 9.5, { color: GRIS }) : []),
    ]));

    seccion('Proyectos', (p.proyectos || []).map(x => [
        ...titulado(x.nombre, '', 10.5),
        ...(x.descripcion ? parrafo(x.descripcion, 9.8) : []),
        ...(x.enlace ? parrafo(x.enlace.replace(/^https?:\/\/(www\.)?/i, ''), 9, { color: ACENTO, enlace: cvEnlace(x.enlace) }) : []),
    ]));

    seccion('Voluntariado', (p.voluntariado || []).map(v => [
        ...titulado(v.rol, v.periodo || '', 10.5),
        ...(v.organizacion ? parrafo(v.organizacion, 10, { color: ACENTO }) : []),
        ...(v.descripcion ? parrafo(v.descripcion, 9.8) : []),
    ]));

    if (p.habilidades?.length) seccion('Competencias', [parrafo(p.habilidades.join(', '), 10, { inter: 1.5 })]);

    // Idiomas a dos columnas, con su nivel del marco europeo (MCER).
    const idiomas = p.idiomas || [];
    const filasIdiomas = [];
    for (let i = 0; i < idiomas.length; i += 2) filasIdiomas.push(idiomas.slice(i, i + 2));
    if (filasIdiomas.length) seccion('Idiomas', [filasIdiomas.map(par => ({ h: E(15), pinta: top => par.forEach((x, j) => {
        const px = M + j * ANCHO / 2;
        fuente(10, 'bold'); doc.text(x.idioma, px, top + E(9));
        const w = doc.getTextWidth(x.idioma);
        fuente(9.5, 'normal', GRIS); doc.text(CV_NIVEL_MCER[x.nivel] || x.nivel, px + w + 7, top + E(9));
    }) }))]);

    const datos = [['Carné de conducir', p.carnet], ['Disponibilidad', p.disponibilidad], ['Otros', p.otros]].filter(d => d[1]);
    if (datos.length) seccion('Información adicional', [datos.flatMap(([etiqueta, valor]) => {
        const piezas = parrafo(valor, 10, { x: M + E(108) });
        const primera = piezas[0].pinta;
        piezas[0].pinta = top => { fuente(10, 'bold'); doc.text(etiqueta, M, top + E(8.5)); primera(top); };
        return piezas;
    })]);

    const paginas = doc.getNumberOfPages();
    if (paginas > 1) for (let i = 1; i <= paginas; i++) {
        doc.setPage(i);
        fuente(8, 'normal', GRIS);
        doc.text(`${p.nombre || ''}, página ${i} de ${paginas}`, W - M, H - 28, { align: 'right' });
    }
    return doc;
}
