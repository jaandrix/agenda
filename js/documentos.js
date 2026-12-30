        // ============================================================
        //  DOCUMENTS
        // ============================================================
        const DOC_ICONO = '<svg viewBox="0 0 100 100" fill="currentColor"><path d="M22 6h38l22 22v60a6 6 0 0 1-6 6H22a6 6 0 0 1-6-6V12a6 6 0 0 1 6-6zm36 4v20h20z"/></svg>';
        const DOC_ICONO_FICHA = '<svg viewBox="0 0 100 100" fill="currentColor" fill-rule="evenodd"><path d="M14 18a8 8 0 0 1 8-8h56a8 8 0 0 1 8 8v64a8 8 0 0 1-8 8H22a8 8 0 0 1-8-8zM26 30h48v8H26zm0 16h48v8H26zm0 16h30v8H26z"/></svg>';

        // Las carpetas son el campo `carpeta` de las fichas; la ficha de un archivo lleva su nombre en `archivo`. Lo que se hace
        // con ellas está en js/bajo-demanda/documentos-orden.js.
        let docsCarpeta = '';
        const docsIgual = (a, b) => stripAccents(String(a || '').trim().toLowerCase()) === stripAccents(String(b || '').trim().toLowerCase());
        const docsNombreVisible = n => String(n || '').replace(/^\d{10,}_/, '');
        const docsTitulo = n => docsNombreVisible(n).replace(/\.\w{1,5}$/, '').replace(/_/g, ' ');
        const docsArchivos = () => [...documents, ...viewerFiles];
        const docsFichaDe = archivo => entries.find(e => e.type === 'document' && e.archivo === archivo) || null;
        function docsCarpetas() {
            const l = [];
            entries.forEach(e => { if (e.type === 'document' && e.carpeta && !l.some(c => docsIgual(c, e.carpeta))) l.push(e.carpeta); });
            return l.sort((a, b) => a.localeCompare(b, 'es'));
        }
        function docsAsegurarFicha(archivo) {
            let f = docsFichaDe(archivo);
            if (!f) {
                f = { id: 'doc_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7), type: 'document', categoryId: getCategoryIdForType('document'), tags: [], title: docsTitulo(archivo), date: '', notes: '', archivo };
                entries.push(f);
            }
            return f;
        }
        async function docsPonerCarpeta(archivos, carpeta) {
            const c = docsCarpetas().find(x => docsIgual(x, carpeta)) || carpeta;
            [].concat(archivos).forEach(a => {
                if (c) docsAsegurarFicha(a).carpeta = c;
                else { const f = docsFichaDe(a); if (f) delete f.carpeta; }
            });
            await docsGuardar();
        }
        async function docsGuardar() {
            filteredEntries = [...entries];
            invalidarCachesDerivadas();
            if (currentView === 'documents') repintarTrasModal();
            await saveData();
        }
        const docsAbrirDe = n => /\.pdf$/i.test(n) ? `openPdfViewer('${jsAttr(n)}')` : /\.html?$/i.test(n) ? `openViewerFile('${jsAttr(n)}')` : `downloadDocument('${jsAttr(n)}')`;
        function docsElegirCarpeta(c) { docsCarpeta = c; render(); }
        function renderDocsCarpetas() {
            const hay = docsCarpetas();
            if (docsCarpeta && docsCarpeta !== '-' && !hay.some(c => docsIgual(c, docsCarpeta))) docsCarpeta = '';
            const n = c => entries.filter(e => e.type === 'document' && docsIgual(e.carpeta, c)).length;
            const boton = (id, texto, num) => `<button type="button" class="docs-carpeta ${id && id !== '-' ? 'con-icono' : ''} ${docsIgual(docsCarpeta, id) ? 'activa' : ''}" aria-pressed="${docsIgual(docsCarpeta, id)}" onclick="docsElegirCarpeta('${jsAttr(id)}')">${escapeHtml(texto)}.${num ? `<span>${num}</span>` : ''}</button>`;
            return `<div class="docs-carpetas">
                ${hay.length ? boton('', 'todo') + hay.map(c => boton(c, c, n(c))).join('') + boton('-', 'sin carpeta') : ''}
                <button type="button" class="docs-carpeta idea" onclick="openNuevaCarpeta()"><i class='ico ico-mas' aria-hidden=true></i>carpeta.</button>
                ${docsCarpeta && docsCarpeta !== '-' ? `<button type="button" class="docs-carpeta idea" onclick="openNuevaCarpeta('${jsAttr(docsCarpeta)}')"><i class='ico ico-lapiz' aria-hidden=true></i>cambiar ${escapeHtml(docsCarpeta)}.</button>` : ''}
            </div>`;
        }
        const docsEnCarpeta = f => !docsCarpeta || (docsCarpeta === '-' ? !f?.carpeta : docsIgual(f?.carpeta, docsCarpeta));
        // Una ficha que solo dice en qué carpeta está su archivo, o lo que se ha sacado de él, ya se ve en el propio archivo.
        const docsFichaAparte = f => !f.archivo || !!f.date || !!f.url || !!f.plazos?.length;

        function renderDocuments() {
            const fichas = entries.filter(e => e.type === 'document' && docsFichaAparte(e));
            const pronto = fichas.filter(f => f.date && diasHasta(f.date) <= 30).length;
            docsRecordar();
            const archivos = documents.length + viewerFiles.length;
            return `
                <div class="docs2-vista" ondragover="event.preventDefault();this.classList.add('soltando')" ondragleave="if(!this.contains(event.relatedTarget))this.classList.remove('soltando')" ondrop="soltarDocumento(event)">
                    <div class="docs2-cabecera">
                        <div>
                            <div class="docs2-titulo">documentos.</div>
                            <div class="docs2-sub"><span id="docs2-n-archivos">${archivos} ${archivos === 1 ? 'archivo' : 'archivos'}</span>, ${fichas.length} ${fichas.length === 1 ? 'ficha' : 'fichas'}${pronto ? `, <b>${pronto} ${pronto === 1 ? 'caduca' : 'caducan'} en menos de un mes</b>` : ''}.</div>
                        </div>
                        <div class="docs2-acciones">
                            <button class="btn-secondary" style="width:auto" onclick="openBackupsModal()">copias.</button>
                            <button class="btn-secondary" style="width:auto" onclick="openDocsIA()">tu ia.</button>
                            <button class="btn-secondary" style="width:auto" onclick="openNewEntry('document')">+ ficha.</button>
                            <button class="btn-modal-primary docs2-subir" onclick="document.getElementById('doc-upload-input').click()">subir archivo.</button>
                        </div>
                    </div>
                    ${renderDocsCarpetas()}
                    ${renderFichasDocumentos()}
                    <div class="docs2-seccion-cab">
                        <div class="docs2-seccion-titulo">archivos.</div>
                        <input type="text" id="doc-search-input" class="modal-input docs2-buscar" aria-label="buscar documentos" placeholder="buscar por nombre..." value="${escapeHtml(docSearchQuery)}" oninput="setDocSearchQuery(this.value)">
                    </div>
                    <div id="doc-list">${docsPintado = docsListaHtml()}</div>
                    <div class="docs2-soltar">${DOC_ICONO}<span>suelta aquí tu archivo para subirlo.</span></div>
                </div>`;
        }

        // Arrastrar y soltar sobre la vista: reutiliza la misma subida que
        // el botón, con todo lo que se suelte.
        function soltarDocumento(event) {
            event.preventDefault();
            event.currentTarget.classList.remove('soltando');
            const files = [...event.dataTransfer?.files || []];
            if (files.length) handleDocUpload({ target: { files, value: '' } });
        }

        // Fichas de documentos sin archivo (garantías, contratos, seguros...)
        // con fecha de caducidad: las crea el conector o el usuario desde
        // "+ ficha."; las que caducan pronto salen primero y avisan en el
        // inicio (avisosProximos).
        function diasHasta(iso) {
            return Math.round((new Date(iso + 'T12:00:00') - new Date(todayISO() + 'T12:00:00')) / 86400000);
        }

        function renderFichasDocumentos() {
            const todas = entries.filter(e => e.type === 'document' && docsFichaAparte(e));
            const fichas = todas.filter(docsEnCarpeta)
                .sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
            const estado = f => {
                if (!f.date) return { cifra: '', texto: 'sin caducidad.', clase: '' };
                const d = diasHasta(f.date);
                if (d < 0) return { cifra: -d, texto: `${d === -1 ? 'día caducada' : 'días caducada'}, ${financeDateLabelShort(f.date)}`, clase: 'caducada' };
                if (d === 0) return { cifra: 'hoy', texto: 'caduca hoy.', clase: 'pronto' };
                return { cifra: d, texto: `${d === 1 ? 'día' : 'días'}, ${financeDateLabelShort(f.date)}`, clase: d <= 30 ? 'pronto' : '' };
            };
            if (!fichas.length && docsCarpeta) return '';
            if (!fichas.length) {
                return `<div class="docs2-fichas-vacio" onclick="openNewEntry('document')">${DOC_ICONO_FICHA}<div><b>fichas.</b> Garantías, contratos, seguros, el DNI... con su fecha de caducidad: Bitácora te avisa cuando se acerca. Claude también puede apuntarlas por ti.</div></div>`;
            }
            return `
                <div class="docs2-seccion-cab"><div class="docs2-seccion-titulo">fichas.</div></div>
                <div class="docs2-fichas">
                    ${fichas.map(f => {
                        const st = estado(f);
                        return `
                        <div class="docs2-ficha ${st.clase}" onclick="openEditEntry('${f.id}')">
                            <div class="docs2-ficha-top">
                                <span class="docs2-ficha-tipo">${escapeHtml((f.docTipo || 'documento').toLowerCase())}.</span>
                                ${f.url ? `<a class="docs2-ficha-enlace" href="${escapeHtml(f.url)}" target="_blank" rel="noopener" onclick="event.stopPropagation()" title="Abrir el enlace">abrir.</a>` : ''}
                            </div>
                            <div class="docs2-ficha-titulo">${escapeHtml(f.title || '')}</div>
                            ${Array.isArray(f.plazos) && f.plazos.length ? `<button type="button" class="letra-abrir" onclick="event.stopPropagation();openLetraPequena('${jsAttr(f.id)}')">letra pequeña${(n => n ? `, ${n} por comprobar.` : '.')(f.plazos.filter(p => !p.estado).length)}</button>` : ''}
                            <div class="docs2-ficha-pie"><span class="docs2-ficha-cifra">${st.cifra}</span><span class="docs2-ficha-estado">${escapeHtml(st.texto)}</span></div>
                        </div>`;
                    }).join('')}
                </div>`;
        }

        // La letra pequeña la lee Claude (herramienta documento): cada plazo llega con la frase exacta del documento y no pasa
        // al calendario hasta que lo compruebas. estado: '' por comprobar, 'puesto' (con su evento) o 'no'.
        function openLetraPequena(id) {
            const f = entries.find(e => e.id === id);
            if (!f) return;
            const i = jsAttr(id);
            showModal(`
                <div class="modal-title">letra pequeña.</div>
                <p class="finance-modal-note" style="margin-top:0"><b>${escapeHtml(f.title || '')}</b>. Lo ha leído una IA y puede equivocarse: compara cada cosa con la frase del documento antes de ponerla en tu calendario.</p>
                ${f.archivo ? `<button class="btn-secondary" onclick="abrirArchivoDeFicha('${i}')">abrir el documento.</button>` : ''}
                ${(f.plazos || []).map(p => {
                    const n = jsAttr(p.id);
                    const pie = p.estado === 'puesto' ? `en tu calendario${p.fecha ? `, ${financeDateLabelShort(p.fecha)}` : ''}.<button class="btn-secondary" onclick="letraVolver('${i}','${n}')">quitar.</button>`
                        : p.estado === 'no' ? `descartado.<button class="btn-secondary" onclick="letraVolver('${i}','${n}')">recuperar.</button>`
                        : `<input type="date" class="modal-input" id="letra-${escapeHtml(p.id)}" aria-label="Fecha" value="${escapeHtml(p.fecha || '')}"><button class="btn-modal-primary" onclick="letraPoner('${i}','${n}')">al calendario.</button><button class="btn-secondary" onclick="letraNo('${i}','${n}')">no es.</button>`;
                    return `<div class="letra-fila ${p.estado ? 'letra-hecha' : ''}"><div class="letra-que">${escapeHtml(p.que || '')}</div><p class="letra-cita">«${escapeHtml(p.cita || '')}»${p.pagina ? `, página ${Number(p.pagina)}.` : ''}</p><div class="letra-pie">${pie}</div></div>`;
                }).join('')}`);
        }
        function abrirArchivoDeFicha(id) {
            const a = String(entries.find(e => e.id === id)?.archivo || '');
            if (/\.pdf$/i.test(a)) openPdfViewer(a); else if (/\.html?$/i.test(a)) openViewerFile(a); else if (a) downloadDocument(a);
        }
        async function letraCambiar(id, plazoId, cambiar) {
            const f = entries.find(e => e.id === id), p = f?.plazos?.find(x => x.id === plazoId);
            if (!p) return;
            cambiar(p, f);
            filteredEntries = [...entries];
            invalidarCachesDerivadas();
            openLetraPequena(id);
            repintarTrasModal();
            await saveData();
        }
        function letraPoner(id, plazoId, fecha = document.getElementById('letra-' + plazoId)?.value) {
            if (!fecha) { showToast('Falta la fecha: búscala en el documento.', true); return; }
            letraCambiar(id, plazoId, (p, f) => {
                const evento = `plazo_${id}_${p.id}`;
                if (!entries.some(e => e.id === evento)) entries.push({ id: evento, type: 'event', categoryId: getCategoryIdForType('event'), tags: [], eventType: 'otro', title: p.que, date: fecha, time: '', place: '', notes: `${f.title || 'Documento'}${p.pagina ? `, página ${p.pagina}` : ''}: «${p.cita}»` });
                Object.assign(p, { estado: 'puesto', fecha, evento });
            });
            showToast('Puesto en tu calendario');
        }
        const letraNo = (id, plazoId) => letraCambiar(id, plazoId, p => { p.estado = 'no'; });
        const letraVolver = (id, plazoId) => letraCambiar(id, plazoId, p => {
            if (p.evento) entries = entries.filter(e => e.id !== p.evento);
            p.estado = ''; delete p.evento;
        });

        let documents = [];
        let docSearchQuery = '';

        // La lista se pinta con lo último que se sabe y solo se toca si al preguntar a la nube ha cambiado: antes se vaciaba
        // y volvía a llenarse en cada entrada y en cada repintado (30-12, petición de Alejandro).
        let docsPintado = null, docsCargados = false;
        const docsAlmacen = () => 'bitacora-docs-' + (copiaUid || '');
        function docsRecordar() {
            if (docsCargados || documents.length || viewerFiles.length || !copiaUid) return;
            try {
                const g = JSON.parse(localStorage.getItem(docsAlmacen()) || 'null');
                if (Array.isArray(g?.d) && Array.isArray(g?.v)) { documents = g.d; viewerFiles = g.v; docsCargados = true; }
            } catch (e) { /* sin almacenamiento */ }
        }
        function docsGuardarLista() {
            if (!copiaUid || equipoAjeno()) return;
            const corto = l => l.map(({ name, id, created_at, metadata }) => ({ name, id, created_at, metadata: { size: metadata?.size } }));
            try { localStorage.setItem(docsAlmacen(), JSON.stringify({ d: corto(documents), v: corto(viewerFiles) })); } catch (e) { /* sin almacenamiento */ }
        }

        async function docsListar(carpeta) {
            const { data, error } = await sb.storage.from('documents').list(carpeta, { limit: 1000, sortBy: { column: 'created_at', order: 'desc' } });
            if (error) throw error;
            // Las carpetas (backups, viewer, anotaciones, subidas...) salen en el listado con id null: no son un documento.
            return (data || []).filter(d => d.id !== null);
        }

        // Los documentos y los HTML del visor viven en dos carpetas: se piden a la vez y se pinta una sola vez.
        // Si se piden dos a la vez (al entrar y tras subir algo), vale la última.
        let docsTurno = 0;
        async function loadDocuments() {
            const turno = ++docsTurno;
            try {
                const { data: { user } } = await sb.auth.getUser();
                const listas = !user ? [[], []] : await Promise.all([docsListar(user.id), docsListar(`${user.id}/viewer`)]);
                if (turno !== docsTurno) return;
                [documents, viewerFiles] = listas;
                docsCargados = true;
                docsGuardarLista();
                renderDocList();
            } catch (e) {
                console.error('Error cargando documentos:', e);
                const listEl = document.getElementById('doc-list');
                // Con una lista ya en pantalla, un fallo de red no la quita.
                if (listEl && !docsCargados) {
                    docsPintado = null;
                    listEl.innerHTML = `<div class="empty-state"><div class="empty-title">no se pudieron cargar los documentos.</div><div class="empty-sub">${escapeHtml(e?.message || 'Prueba otra vez en un momento.')}</div></div>`;
                }
            }
        }

        function setDocSearchQuery(value) {
            docSearchQuery = value;
            renderDocList();
        }

        // Documentos (PDF) y Visor (HTML) comparten exactamente la misma
        // función — un archivo que subes y luego abres — así que se
        // fusionan en una sola lista. "kind" distingue cómo se abre cada
        // fila (descarga directa vs. el visor con srcdoc) y de qué
        // carpeta de Storage viene.
        function renderDocList() {
            const listEl = document.getElementById('doc-list');
            if (!listEl) return;
            const contador = document.getElementById('docs2-n-archivos'), n = documents.length + viewerFiles.length, html = docsListaHtml();
            if (contador) contador.textContent = `${n} ${n === 1 ? 'archivo' : 'archivos'}`;
            if (html === docsPintado) return;
            docsPintado = html;
            listEl.innerHTML = html;
        }

        function docsListaHtml() {
            const all = [
                ...documents.map(d => ({ ...d, kind: /\.pdf$/i.test(d.name) ? 'pdf' : 'otro' })),
                ...viewerFiles.map(f => ({ ...f, kind: 'html' }))
            ].sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));

            const q = stripAccents(docSearchQuery.toLowerCase().trim());
            const enCarpeta = all.filter(d => docsEnCarpeta(docsFichaDe(d.name)));
            // Se busca también en lo que la IA ha sacado del documento: el nombre de la compañía, el importe...
            const texto = d => { const f = docsFichaDe(d.name); return stripAccents([d.name, f?.title, f?.docTipo, f?.carpeta, f?.resumen, ...(f?.datos || []).map(x => `${x.dato} ${x.valor}`)].filter(Boolean).join(' ').toLowerCase()); };
            const filtered = q ? enCarpeta.filter(d => texto(d).includes(q)) : enCarpeta;

            if (!all.length && !docsCargados) return '<div class="docs2-cargando">cargando tus documentos...</div>';
            if (!all.length) {
                return `<div class="docs2-vacio" onclick="document.getElementById('doc-upload-input').click()">${DOC_ICONO}<div><b>sin archivos todavía.</b> Sube contratos, facturas, un PDF, una presentación en HTML o una imagen con el botón de arriba o arrastrándolos aquí, varios a la vez si quieres. Claude también puede hacerlos y subirlos.</div></div>`;
            }
            if (!filtered.length) {
                return `<div class="docs2-vacio">${DOC_ICONO}<div>${q ? `Nada coincide con "${escapeHtml(docSearchQuery)}"${docsCarpeta ? ' en esta carpeta' : ''}.` : docsCarpeta === '-' ? 'Todo está ya en su carpeta.' : 'Aquí solo hay fichas, sin archivos.'}</div></div>`;
            }
            return `<div class="docs2-archivos">${filtered.map(doc => {
                const sizeKb = doc.metadata?.size ? (doc.metadata.size > 1048576 ? (doc.metadata.size / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.round(doc.metadata.size / 1024) + ' KB') : '';
                const date = doc.created_at ? new Date(doc.created_at).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
                const n = jsAttr(doc.name), f = docsFichaDe(doc.name);
                const titulo = escapeHtml(f?.title || docsTitulo(doc.name));
                const ext = doc.kind === 'otro' ? (doc.name.match(/\.(\w{1,5})$/)?.[1] || 'archivo').toUpperCase() : doc.kind.toUpperCase();
                const saber = f?.datos?.length ? f.datos.slice(0, 2).map(d => `${d.dato}: ${d.valor}`).join(', ') : f?.resumen || '';
                return `
                    <div class="docs2-archivo" data-id="${escapeHtml(doc.name)}" onclick="${docsAbrirDe(doc.name)}">
                        <div class="docs2-archivo-icono ${doc.kind}">${DOC_ICONO}<span>${escapeHtml(ext)}</span></div>
                        <div class="docs2-archivo-cuerpo">
                            <div class="docs2-archivo-nombre" title="${titulo}">${titulo}</div>
                            <div class="docs2-archivo-meta">${escapeHtml([f?.carpeta && !docsCarpeta ? f.carpeta : '', date, sizeKb].filter(Boolean).join(', '))}</div>
                            ${saber ? `<div class="docs2-archivo-saber">${escapeHtml(saber)}</div>` : ''}
                        </div>
                        <div class="docs2-archivo-acciones">
                            ${doc.kind !== 'html' ? '' : `<button class="docs2-presentar" onclick="event.stopPropagation();openPresentar('${n}')">presentar.</button>`}
                            <button title="Más" aria-label="Más opciones" onclick="event.stopPropagation();docsMenu(this,'${n}')"><i class='ico ico-puntos' aria-hidden=true></i></button>
                        </div>
                    </div>`;
            }).join('')}</div>`;
        }
        function docsMenu(boton, nombre) {
            const html = /\.html?$/i.test(nombre);
            abrirMenuAcciones(boton, [
                ['ver su ficha.', () => openFichaDocumento(nombre)],
                ['mover a una carpeta.', () => openMoverDocumento(nombre)],
                ...(/\.(pdf|html?)$/i.test(nombre) ? [['presentar.', () => openPresentar(nombre)]] : []),
                ['preguntar a tu ia.', () => docsPreguntar(nombre)],
                ...(html ? [] : [['descargar.', () => downloadDocument(nombre)]]),
                ['renombrar.', () => (html ? renameViewerFile : renameDocument)(nombre)],
                ['eliminar.', () => (html ? deleteViewerFile : deleteDocument)(nombre)],
            ]);
        }

        // Lo mismo que admite el conector (subir_archivo): se guarda y se descarga; solo PDF y HTML se abren y se presentan aquí.
        const DOC_OTROS = /\.(png|jpe?g|webp|svg|docx|xlsx|pptx|csv|txt|md)$/i;
        // La pantalla de presentar (/p/) trae aquí con la cámara del móvil. Si antes hay que entrar, el código sigue en la dirección.
        function presentarDesdeUrl() {
            const c = location.hash.match(/^#presentar=([A-Z0-9]{12})$/)?.[1];
            if (!c) return;
            history.replaceState(null, '', location.pathname);
            setTimeout(() => presElegir(c), 500);
        }

        async function handleDocUpload(event) {
            const files = [...event.target.files];
            event.target.value = '';
            const tipo = f => f.type === 'text/html' || /\.html?$/i.test(f.name) ? 'html' : f.type === 'application/pdf' || /\.pdf$/i.test(f.name) ? 'pdf' : DOC_OTROS.test(f.name) ? 'otro' : '';
            const buenos = files.filter(tipo), carpeta = docsCarpeta === '-' ? '' : docsCarpeta;
            if (!files.length) return;
            if (!buenos.length) { showToast('Se admiten PDF, HTML, imágenes, Word, Excel, PowerPoint, CSV y texto.', true); return; }
            const subidos = [];
            let fallo = null;
            try {
                const { data: { user } } = await sb.auth.getUser();
                if (!user) return;
                for (const file of buenos) {
                    const html = tipo(file) === 'html', nombre = `${Date.now()}_${sanitizeStorageFilename(file.name)}`;
                    if (buenos.length > 1) showToast(`Subiendo ${subidos.length + 1} de ${buenos.length}...`);
                    const { error } = await sb.storage.from('documents').upload(`${user.id}/${html ? 'viewer/' : ''}${nombre}`, file, html ? { upsert: false, contentType: 'text/html' } : { upsert: false });
                    if (error) throw error;
                    subidos.push(nombre);
                }
            } catch (e) {
                console.error('Error subiendo documento:', e);
                fallo = e;
            }
            if (subidos.length) {
                await loadDocuments();
                if (carpeta) await docsPonerCarpeta(subidos, carpeta);
            }
            const cuantos = n => n === 1 ? 'Documento subido correctamente' : `${n} documentos subidos`;
            if (fallo) showToast(`${subidos.length ? `${cuantos(subidos.length)}; el resto no: ` : 'Error al subir: '}${fallo.message || 'desconocido'}`, true);
            else showToast(cuantos(subidos.length) + (carpeta ? ` en ${carpeta}` : '') + (buenos.length < files.length ? `; ${files.length - buenos.length} de un tipo que no se admite` : ''));
        }

        async function renameDocument(oldName) {
            const dot = oldName.lastIndexOf('.');
            const currentBase = dot > 0 ? oldName.slice(0, dot) : oldName;
            const ext = dot > 0 ? oldName.slice(dot) : '';
            const input = prompt('Nuevo nombre para el documento:', currentBase);
            if (input === null) return;
            const trimmed = input.trim();
            if (!trimmed) return;
            const newName = sanitizeStorageFilename(trimmed + ext);
            if (newName === oldName) return;
            try {
                const { data: { user } } = await sb.auth.getUser();
                if (!user) return;
                const fromPath = `${user.id}/${oldName}`;
                const toPath = `${user.id}/${newName}`;
                const { error } = await sb.storage.from('documents').move(fromPath, toPath);
                if (error) throw error;
                await documentoCambiado(oldName, newName);
                showToast('Nombre actualizado');
                await loadDocuments();
            } catch (e) {
                console.error('Error renombrando:', e);
                showToast('Error al renombrar: ' + (e?.message || 'ya existe un archivo con ese nombre'), true);
            }
        }

        async function downloadDocument(name) {
            try {
                const { data: { user } } = await sb.auth.getUser();
                if (!user) return;
                const path = `${user.id}/${name}`;
                const { data, error } = await sb.storage.from('documents').createSignedUrl(path, 60);
                if (error) throw error;
                window.open(data.signedUrl, '_blank');
            } catch (e) {
                console.error('Error descargando documento:', e);
                showToast('Error al descargar: ' + (e?.message || 'desconocido'), true);
            }
        }

        // Los recibos de Finanzas y las fichas apuntan al archivo por su nombre.
        async function documentoCambiado(viejo, nuevo) {
            const txs = financePro.transactions.filter(t => t.recibo === viejo), fichas = entries.filter(e => e.type === 'document' && e.archivo === viejo);
            if (!txs.length && !fichas.length) return;
            txs.forEach(t => { if (nuevo) t.recibo = nuevo; else delete t.recibo; });
            // Sin su archivo, una ficha que solo guardaba su carpeta o lo leído de él no sirve para nada.
            const sobran = nuevo ? [] : fichas.filter(f => !docsFichaAparte(f) && !f.notes);
            fichas.forEach(f => { if (nuevo) { if (f.title === docsTitulo(viejo)) f.title = docsTitulo(nuevo); f.archivo = nuevo; } else delete f.archivo; });
            if (sobran.length) { entries = entries.filter(e => !sobran.includes(e)); filteredEntries = [...entries]; }
            await saveData();
        }

        async function deleteDocument(name) {
            if (!confirm('¿Eliminar este documento? No se puede deshacer.')) return;
            try {
                const { data: { user } } = await sb.auth.getUser();
                if (!user) return;
                const path = `${user.id}/${name}`;
                const { error } = await sb.storage.from('documents').remove([path]);
                if (error) throw error;
                await documentoCambiado(name, '');
                showToast('Documento eliminado');
                await loadDocuments();
            } catch (e) {
                console.error('Error eliminando documento:', e);
                showToast('Error al eliminar: ' + (e?.message || 'desconocido'), true);
            }
        }

        // ============================================================
        //  DOCUMENTOS ENLAZADOS A UNA ENTRADA (viajes ya tenía su propio
        //  patrón con carpeta por viaje; esto lo generaliza a cualquier
        //  tipo — eventos, asignaturas, objetivos, proyectos — usando la
        //  misma carpeta por entrada dentro del bucket "documents":
        //  <usuario>/<kind>/<entryId>/. Admite PDF y HTML (este último se
        //  abre en el mismo visor con srcdoc que usa Documentos).
        // ============================================================
        let entryDocsCache = {};
        function entryDocsKey(kind, id) { return kind + ':' + id; }

        // Si los documentos de esta entrada ya se cargaron antes, se pintan al
        // instante (y loadEntryDocs los refresca en segundo plano). Si no, una
        // línea "buscando…" de la misma altura que "sin documentos.", para
        // que la sección no salte de tamaño al terminar de cargar.
        function renderEntryDocsSection(kind, id, label) {
            const cargados = entryDocsCache[entryDocsKey(kind, id)];
            return `<div class="entry-detail-field entry-docs-section" style="grid-column:1/-1">
                <div class="entry-docs-cabecera">
                    <div class="entry-detail-label">${label}</div>
                    <button class="entry-docs-subir" onclick="document.getElementById('entry-doc-input-${kind}-${id}').click()">+ subir.</button>
                </div>
                <input type="file" id="entry-doc-input-${kind}-${id}" accept="application/pdf,.pdf,.html,.htm,text/html" style="display:none" onchange="handleEntryDocUpload(event,'${kind}','${id}')">
                <div id="entry-doc-list-${kind}-${id}">${cargados ? renderEntryDocsList(kind, id) : '<div class="entry-docs-vacio entry-docs-cargando">buscando documentos…</div>'}</div>
            </div>`;
        }

        async function loadEntryDocs(kind, id) {
            try {
                const { data: { user } } = await sb.auth.getUser();
                if (!user) return;
                const { data, error } = await sb.storage.from('documents').list(`${user.id}/${kind}/${id}`, { sortBy: { column: 'created_at', order: 'desc' } });
                if (error) throw error;
                entryDocsCache[entryDocsKey(kind, id)] = (data || []).filter(d => d.id !== null);
                const el = document.getElementById(`entry-doc-list-${kind}-${id}`);
                if (el) {
                    const html = renderEntryDocsList(kind, id);
                    if (el.innerHTML !== html) el.innerHTML = html;
                }
            } catch (e) {
                console.error('Error cargando documentos:', e);
                const el = document.getElementById(`entry-doc-list-${kind}-${id}`);
                if (el) el.innerHTML = '<div class="entry-docs-vacio">no se pudieron cargar los documentos.</div>';
            }
        }

        function renderEntryDocsList(kind, id) {
            const docs = entryDocsCache[entryDocsKey(kind, id)] || [];
            if (!docs.length) return '<div class="entry-docs-vacio">sin documentos. puedes subir un PDF o una página HTML.</div>';
            return `<div class="docs-list">${docs.map((doc, i) => {
                const sizeKb = doc.metadata?.size ? Math.round(doc.metadata.size / 1024) + ' KB' : '';
                const date = doc.created_at ? new Date(doc.created_at).toLocaleDateString('es-ES') : '';
                const isHtml = /\.html?$/i.test(doc.name);
                const n = escapeHtml(doc.name);
                const openBtn = isHtml
                    ? `<button class="doc-action-download" onclick="openEntryDocHtml('${kind}','${id}','${n}')">ver.</button>`
                    : `<button class="doc-action-download" onclick="downloadEntryDoc('${kind}','${id}','${n}')">descargar.</button>`;
                return `
                    <div class="docs-row">
                        <div class="docs-row-index">${String(i + 1).padStart(2, '0')}</div>
                        <div class="docs-row-body">
                            <div class="docs-row-name">${n}<span class="docs-row-kind">${isHtml ? 'HTML' : 'PDF'}</span></div>
                            <div class="docs-row-meta">${date}${sizeKb ? ', ' + sizeKb : ''}</div>
                        </div>
                        <div class="doc-actions">${openBtn}<button class="doc-action-delete-btn" title="Eliminar" onclick="deleteEntryDoc('${kind}','${id}','${n}')"><i class='ico ico-x' aria-hidden=true></i></button></div>
                    </div>`;
            }).join('')}</div>`;
        }

        async function handleEntryDocUpload(event, kind, id) {
            const file = event.target.files[0];
            event.target.value = '';
            if (!file) return;
            const isHtml = file.type === 'text/html' || /\.html?$/i.test(file.name);
            const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
            if (!isPdf && !isHtml) { showToast('Solo se admiten archivos PDF o HTML', true); return; }
            try {
                const { data: { user } } = await sb.auth.getUser();
                if (!user) return;
                const path = `${user.id}/${kind}/${id}/${Date.now()}_${sanitizeStorageFilename(file.name)}`;
                const { error } = await sb.storage.from('documents').upload(path, file, isHtml ? { upsert: false, contentType: 'text/html' } : { upsert: false });
                if (error) throw error;
                showToast('Documento subido');
                await loadEntryDocs(kind, id);
            } catch (e) {
                console.error('Error subiendo documento:', e);
                showToast('Error al subir: ' + (e?.message || 'desconocido'), true);
            }
        }

        async function downloadEntryDoc(kind, id, name) {
            try {
                const { data: { user } } = await sb.auth.getUser();
                if (!user) return;
                const path = `${user.id}/${kind}/${id}/${name}`;
                const { data, error } = await sb.storage.from('documents').createSignedUrl(path, 60);
                if (error) throw error;
                window.open(data.signedUrl, '_blank');
            } catch (e) {
                console.error('Error descargando documento:', e);
                showToast('Error al descargar: ' + (e?.message || 'desconocido'), true);
            }
        }

        async function openEntryDocHtml(kind, id, name) {
            try {
                const { data: { user } } = await sb.auth.getUser();
                if (!user) return;
                const path = `${user.id}/${kind}/${id}/${name}`;
                const { data, error } = await sb.storage.from('documents').download(path);
                if (error) throw error;
                const html = await data.text();
                ponerModal(renderViewerFrameModal(name));
                document.getElementById('viewer-modal-iframe').srcdoc = html;
            } catch (e) {
                console.error('Error abriendo el documento:', e);
                showToast('Error al abrir: ' + (e?.message || 'desconocido'), true);
            }
        }

        async function deleteEntryDoc(kind, id, name) {
            if (!confirm('¿Eliminar este documento? No se puede deshacer.')) return;
            try {
                const { data: { user } } = await sb.auth.getUser();
                if (!user) return;
                const path = `${user.id}/${kind}/${id}/${name}`;
                const { error } = await sb.storage.from('documents').remove([path]);
                if (error) throw error;
                showToast('Documento eliminado');
                await loadEntryDocs(kind, id);
            } catch (e) {
                console.error('Error eliminando documento:', e);
                showToast('Error al eliminar: ' + (e?.message || 'desconocido'), true);
            }
        }

        // ============================================================
        //  VISOR: guías/checklists en HTML sueltas (como la de
        //  coleccionismo) que el usuario sube y luego abre en un visor
        //  propio, en vez de tener que guardarlas y abrirlas fuera de
        //  Bitácora. Fusionado visualmente con Documentos (misma lista,
        //  ver renderDocList), pero vive en su propia carpeta "viewer/"
        //  del bucket "documents" para no mezclarse con los PDFs.
        // ============================================================
        let viewerFiles = [];

        const loadViewerFiles = () => loadDocuments();

        // Supabase Storage rechaza claves con tildes, "·" y otros
        // caracteres fuera de un set seguro (error "Invalid key") — se
        // limpia el nombre del archivo antes de usarlo como ruta, sin
        // tocar el nombre visible en ningún otro sitio.
        function sanitizeStorageFilename(name) {
            const dot = name.lastIndexOf('.');
            const base = dot > 0 ? name.slice(0, dot) : name;
            const ext = dot > 0 ? name.slice(dot).toLowerCase() : '';
            const clean = base.normalize('NFD').replace(/[̀-ͯ]/g, '')
                .replace(/[^a-zA-Z0-9._-]+/g, '_')
                .replace(/_+/g, '_')
                .replace(/^_+|_+$/g, '');
            return (clean || 'archivo') + ext;
        }

        async function renameViewerFile(oldName) {
            const currentBase = oldName.replace(/\.html?$/i, '');
            const input = prompt('Nuevo nombre para el archivo:', currentBase);
            if (input === null) return;
            const trimmed = input.trim();
            if (!trimmed) return;
            const newName = sanitizeStorageFilename(trimmed.replace(/\.html?$/i, '') + '.html');
            if (newName === oldName) return;
            try {
                const { data: { user } } = await sb.auth.getUser();
                if (!user) return;
                const fromPath = `${user.id}/viewer/${oldName}`;
                const toPath = `${user.id}/viewer/${newName}`;
                const { error } = await sb.storage.from('documents').move(fromPath, toPath);
                if (error) throw error;
                await documentoCambiado(oldName, newName);
                showToast('Nombre actualizado');
                await loadViewerFiles();
            } catch (e) {
                console.error('Error renombrando:', e);
                showToast('Error al renombrar: ' + (e?.message || 'ya existe un archivo con ese nombre'), true);
            }
        }

        async function openViewerFile(name) {
            try {
                const { data: { user } } = await sb.auth.getUser();
                if (!user) return;
                const path = `${user.id}/viewer/${name}`;
                // Se descarga el contenido y se inyecta con srcdoc en vez de
                // apuntar el iframe a la URL firmada: Supabase Storage no
                // siempre devuelve Content-Type: text/html al servir el
                // archivo, y entonces el navegador lo enseña como texto en
                // vez de ejecutarlo. Con srcdoc da igual qué Content-Type
                // haya puesto Storage, el navegador siempre lo trata como
                // HTML.
                const { data, error } = await sb.storage.from('documents').download(path);
                if (error) throw error;
                const html = await data.text();
                ponerModal(renderViewerFrameModal(name));
                document.getElementById('viewer-modal-iframe').srcdoc = html;
            } catch (e) {
                console.error('Error abriendo el archivo:', e);
                showToast('Error al abrir: ' + (e?.message || 'desconocido'), true);
            }
        }

        function renderViewerFrameModal(name) {
            return `
                <div class="modal-overlay" onclick="if(event.target===this)closeModal()">
                    <div class="modal-sheet viewer-modal-sheet">
                        <div class="viewer-modal-head">
                            <div class="viewer-modal-title">${escapeHtml(name)}</div>
                            <button class="modal-close" onclick="closeModal()"><i class='ico ico-x' aria-hidden=true></i></button>
                        </div>
                        <!-- Sin allow-same-origin a propósito: con él, un script del archivo podría leer la sesión y los datos de Bitácora. Los scripts siguen funcionando, aislados. -->
                        <iframe id="viewer-modal-iframe" class="viewer-modal-iframe" sandbox="allow-scripts allow-popups"></iframe>
                    </div>
                </div>`;
        }

        async function deleteViewerFile(name) {
            if (!confirm('¿Eliminar este archivo del visor? No se puede deshacer.')) return;
            try {
                const { data: { user } } = await sb.auth.getUser();
                if (!user) return;
                const path = `${user.id}/viewer/${name}`;
                const { error } = await sb.storage.from('documents').remove([path]);
                if (error) throw error;
                await documentoCambiado(name, '');
                showToast('Archivo eliminado');
                await loadViewerFiles();
            } catch (e) {
                console.error('Error eliminando del visor:', e);
                showToast('Error al eliminar: ' + (e?.message || 'desconocido'), true);
            }
        }

        // ============================================================
        //  BACKUPS AUTOMÁTICOS DIARIOS
        //  Como Bitácora no tiene servidor propio (es una app estática),
        //  no puede ejecutar nada exactamente a las 00:00h aunque tengas
        //  la app cerrada. En su lugar, la primera vez que la abres cada
        //  día (en cualquier dispositivo) se sube una copia de seguridad
        //  completa a Storage, en documents/<usuario>/backups/. Se
        //  consulta la lista real de archivos (no localStorage) para que
        //  funcione igual da igual desde qué dispositivo abras la app.
        //  Se conservan solo los 7 backups más recientes; al subir el 8º,
        //  se borra el más antiguo.
        // ============================================================
        let backupFiles = [];
        const BACKUPS_TO_KEEP = 7;
        const BACKUP_LAST_ERROR_KEY = 'bitacora_backup_last_error';

        function backupFileDate(name) {
            const m = name.match(/(\d{4}-\d{2}-\d{2})/);
            return m ? m[1] : '';
        }

        // Traduce el error crudo de Supabase (network/auth/RLS/bucket/cuota...)
        // a un mensaje concreto en vez de "desconocido" — para que si falla
        // el backup sepas de un vistazo qué ha pasado, sin tener que abrir
        // la consola del navegador.
        function describeBackupError(e) {
            const raw = (e?.message || String(e || '')).toLowerCase();
            const status = e?.status || e?.statusCode;
            if (!navigator.onLine || raw.includes('failed to fetch') || raw.includes('network')) {
                return 'Sin conexión a internet en ese momento.';
            }
            if (status === 401 || raw.includes('jwt') || raw.includes('not authenticated') || raw.includes('invalid token')) {
                return 'La sesión había caducado: vuelve a iniciar sesión y se reintentará solo.';
            }
            if (status === 403 || raw.includes('row-level security') || raw.includes('permission denied') || raw.includes('policy')) {
                return 'Permiso denegado por Supabase (revisa las políticas RLS del bucket "documents").';
            }
            if (status === 404 || raw.includes('bucket not found')) {
                return 'El bucket "documents" no existe o no es accesible en Supabase Storage.';
            }
            if (status === 413 || raw.includes('payload too large') || raw.includes('exceeded') || raw.includes('quota')) {
                return 'La copia de seguridad supera el límite de tamaño o se agotó la cuota de almacenamiento.';
            }
            return e?.message ? `Error de Supabase: ${e.message}` : 'Error desconocido al subir el backup.';
        }

        function recordBackupFailure(e) {
            try {
                localStorage.setItem(BACKUP_LAST_ERROR_KEY, JSON.stringify({ date: todayISO(), message: describeBackupError(e) }));
            } catch (_) { /* localStorage no disponible: no es crítico, se pierde el aviso persistente */ }
        }

        function clearBackupFailure() {
            try { localStorage.removeItem(BACKUP_LAST_ERROR_KEY); } catch (_) { /* no-op */ }
        }

        function getBackupFailure() {
            try {
                const raw = localStorage.getItem(BACKUP_LAST_ERROR_KEY);
                return raw ? JSON.parse(raw) : null;
            } catch (_) { return null; }
        }

        // Sube (o sustituye) el backup de HOY y aplica la rotación de los
        // últimos BACKUPS_TO_KEEP. La usan tanto la comprobación diaria
        // automática como el comando /backup para forzar uno al momento.
        async function uploadTodayBackupAndRotate(user, existingFiles) {
            const todayName = `bitacora_backup_${todayISO()}.json`;
            const payload = buildFullBackupPayload();
            const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
            const { error: upErr } = await sb.storage.from('documents').upload(`${user.id}/backups/${todayName}`, blob, { upsert: true, contentType: 'application/json' });
            if (upErr) throw upErr;
            clearBackupFailure();

            const alreadyListed = existingFiles.some(f => f.name === todayName);
            const updated = alreadyListed ? existingFiles : [...existingFiles, { name: todayName }];
            updated.sort((a, b) => a.name.localeCompare(b.name));
            if (updated.length > BACKUPS_TO_KEEP) {
                const toDelete = updated.slice(0, updated.length - BACKUPS_TO_KEEP).map(f => `${user.id}/backups/${f.name}`);
                await sb.storage.from('documents').remove(toDelete);
            }
            if (currentView === 'documents') { await loadBackups(); renderBackupFailureBanner(); }
        }

        // El chequeo diario corre en silencio al abrir la app — si falla, el
        // usuario podría no enterarse nunca (nadie mira la consola). Ahora
        // se avisa con un toast la primera vez que falla cada día, y además
        // queda un aviso persistente (leído por renderBackupFailureBanner)
        // hasta que un backup se suba con éxito.
        async function runDailyBackupCheck() {
            try {
                const { data: { user } } = await sb.auth.getUser();
                if (!user) return;
                const todayName = `bitacora_backup_${todayISO()}.json`;
                const { data: files, error } = await sb.storage.from('documents').list(`${user.id}/backups`, {
                    sortBy: { column: 'name', order: 'asc' }
                });
                if (error) throw error;
                const existing = files || [];
                if (existing.some(f => f.name === todayName)) return; // ya hay backup de hoy
                await uploadTodayBackupAndRotate(user, existing);
            } catch (e) {
                console.error('Error en el backup automático diario:', e);
                const already = getBackupFailure();
                recordBackupFailure(e);
                if (!already || already.date !== todayISO()) {
                    showToast('No se pudo hacer la copia de seguridad de hoy: ' + describeBackupError(e), true);
                }
            }
        }

        // Comando /backup: fuerza una copia de seguridad AHORA MISMO, sin
        // esperar a que sea la primera vez que abres la app hoy — útil
        // justo antes de probar algo que podrías querer deshacer.
        async function runManualBackupNow() {
            try {
                const { data: { user } } = await sb.auth.getUser();
                if (!user) { showToast('No hay sesión activa', true); return; }
                const { data: files, error } = await sb.storage.from('documents').list(`${user.id}/backups`, {
                    sortBy: { column: 'name', order: 'asc' }
                });
                if (error) throw error;
                await uploadTodayBackupAndRotate(user, files || []);
                showToast('Backup guardado ahora mismo');
            } catch (e) {
                console.error('Error en el backup manual:', e);
                recordBackupFailure(e);
                showToast('No se pudo guardar el backup: ' + describeBackupError(e), true);
                renderBackupFailureBanner();
            }
        }

        // Aviso persistente (no solo el toast, que se puede perder) en la
        // propia sección Documentos si el último intento de backup falló.
        function renderBackupFailureBanner() {
            const el = document.getElementById('backup-failure-banner');
            if (!el) return;
            const failure = getBackupFailure();
            if (!failure) { el.innerHTML = ''; return; }
            el.innerHTML = `
                <div class="backup-failure-banner">
                    <div>
                        <strong>⚠ El backup automático falló</strong>
                        <div class="backup-failure-banner-msg">${escapeHtml(failure.message)} (${escapeHtml(failure.date)})</div>
                    </div>
                    <button class="btn-secondary" style="width:auto" onclick="runManualBackupNow()">reintentar ahora.</button>
                </div>`;
        }

        function renderBackupsModal() {
            return `
                <div class="modal-overlay" onclick="if(event.target===this)closeModal()">
                    <div class="modal-sheet">
                        <div class="modal-title">Backups automáticos<button class="modal-close" onclick="closeModal()"><i class='ico ico-x' aria-hidden=true></i></button></div>
                        <div style="font-size:12px;color:var(--text-secondary);margin:-10px 0 14px">
                            Bitácora guarda una copia de seguridad completa la primera vez que abres la app cada día, y conserva las 7 más recientes.
                        </div>
                        <div id="backup-failure-banner"></div>
                        <button class="btn-secondary" style="width:auto;margin-bottom:14px" onclick="runManualBackupNow()">guardar backup ahora.</button>
                        <div id="backups-list">Cargando backups...</div>
                    </div>
                </div>`;
        }

        function openBackupsModal() {
            ponerModal(renderBackupsModal());
            loadBackups();
            renderBackupFailureBanner();
        }

        async function loadBackups() {
            const el = document.getElementById('backups-list');
            try {
                const { data: { user } } = await sb.auth.getUser();
                if (!user) { backupFiles = []; if (el) el.innerHTML = ''; return; }
                const { data, error } = await sb.storage.from('documents').list(`${user.id}/backups`, {
                    sortBy: { column: 'name', order: 'desc' }
                });
                if (error) throw error;
                backupFiles = data || [];
                if (el) renderBackupsListContent();
            } catch (e) {
                console.error('Error cargando backups:', e);
                if (el) el.innerHTML = `<div class="empty-state"><div class="empty-title">no se pudieron cargar las copias.</div></div>`;
            }
        }

        function renderBackupsListContent() {
            const el = document.getElementById('backups-list');
            if (!el) return;
            if (!backupFiles.length) {
                el.innerHTML = `<div class="empty-state"><div class="empty-title">aún no hay copias automáticas.</div><div class="empty-sub">Se generará el primero la próxima vez que abras Bitácora.</div></div>`;
                return;
            }
            el.innerHTML = `<div class="docs-list">${backupFiles.map((f, i) => {
                const iso = backupFileDate(f.name);
                const fecha = iso ? new Date(iso + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }) : f.name;
                return `<div class="docs-row">
                    <div class="docs-row-index">${String(i + 1).padStart(2, '0')}</div>
                    <div class="docs-row-body"><div class="docs-row-name">${escapeHtml(fecha)}</div><div class="docs-row-meta">${escapeHtml(iso)}</div></div>
                    <div class="doc-actions"><button class="doc-action-download" onclick="restoreBackupFile('${jsAttr(f.name)}')">restaurar.</button></div>
                </div>`;
            }).join('')}</div>`;
        }

        async function restoreBackupFile(name) {
            const iso = backupFileDate(name);
            if (!confirm(`¿Restaurar el backup del ${iso}? Esto sustituirá TODOS tus datos actuales (de cualquier apartado) por los que había guardados ese día. No se puede deshacer.`)) return;
            if (!confirm(`Segunda confirmación: ¿seguro que quieres restaurar el backup del ${iso}? Se perderá cualquier cambio hecho después de esa fecha. Esta acción no se puede deshacer.`)) return;
            try {
                const { data: { user } } = await sb.auth.getUser();
                if (!user) return;
                const { data, error } = await sb.storage.from('documents').download(`${user.id}/backups/${name}`);
                if (error) throw error;
                const payload = JSON.parse(await data.text());
                applyBackupPayload(payload);
                await saveData();
                render();
                updatePageTitle();
                showToast('Backup restaurado correctamente');
            } catch (e) {
                console.error('Error restaurando backup:', e);
                showToast('Error al restaurar: ' + (e?.message || 'desconocido'), true);
            }
        }

