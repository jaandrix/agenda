        // ============================================================
        //  DOCUMENTS
        // ============================================================
        const DOC_ICONO = '<svg viewBox="0 0 100 100" fill="currentColor"><path d="M22 6h38l22 22v60a6 6 0 0 1-6 6H22a6 6 0 0 1-6-6V12a6 6 0 0 1 6-6zm36 4v20h20z"/></svg>';
        const DOC_ICONO_FICHA = '<svg viewBox="0 0 100 100" fill="currentColor" fill-rule="evenodd"><path d="M14 18a8 8 0 0 1 8-8h56a8 8 0 0 1 8 8v64a8 8 0 0 1-8 8H22a8 8 0 0 1-8-8zM26 30h48v8H26zm0 16h48v8H26zm0 16h30v8H26z"/></svg>';

        function renderDocuments() {
            const fichas = entries.filter(e => e.type === 'document');
            const pronto = fichas.filter(f => f.date && diasHasta(f.date) <= 30).length;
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
                            <button class="btn-secondary" style="width:auto" onclick="openNewEntry('document')">+ ficha.</button>
                            <button class="btn-modal-primary docs2-subir" onclick="document.getElementById('doc-upload-input').click()">subir archivo.</button>
                        </div>
                    </div>
                    ${renderFichasDocumentos()}
                    <div class="docs2-seccion-cab">
                        <div class="docs2-seccion-titulo">archivos.</div>
                        <input type="text" id="doc-search-input" class="modal-input docs2-buscar" placeholder="buscar por nombre..." value="${escapeHtml(docSearchQuery)}" oninput="setDocSearchQuery(this.value)">
                    </div>
                    <div id="doc-list">Cargando documentos...</div>
                    <div class="docs2-soltar">${DOC_ICONO}<span>suelta aquí tu PDF o HTML para subirlo.</span></div>
                </div>`;
        }

        // Arrastrar y soltar sobre la vista: reutiliza la misma subida que
        // el botón, con el primer archivo que se suelte.
        function soltarDocumento(event) {
            event.preventDefault();
            event.currentTarget.classList.remove('soltando');
            const file = event.dataTransfer?.files?.[0];
            if (file) handleDocUpload({ target: { files: [file], value: '' } });
        }

        // Fichas de documentos sin archivo (garantías, contratos, seguros...)
        // con fecha de caducidad: las crea el conector o el usuario desde
        // "+ ficha."; las que caducan pronto salen primero y avisan en el
        // inicio (avisosProximos).
        function diasHasta(iso) {
            return Math.round((new Date(iso + 'T12:00:00') - new Date(todayISO() + 'T12:00:00')) / 86400000);
        }

        function renderFichasDocumentos() {
            const fichas = entries.filter(e => e.type === 'document')
                .sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
            const estado = f => {
                if (!f.date) return { cifra: '—', texto: 'sin caducidad.', clase: '' };
                const d = diasHasta(f.date);
                if (d < 0) return { cifra: -d, texto: `${d === -1 ? 'día caducada' : 'días caducada'}, ${financeDateLabelShort(f.date)}`, clase: 'caducada' };
                if (d === 0) return { cifra: 'hoy', texto: 'caduca hoy.', clase: 'pronto' };
                return { cifra: d, texto: `${d === 1 ? 'día' : 'días'}, ${financeDateLabelShort(f.date)}`, clase: d <= 30 ? 'pronto' : '' };
            };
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
                                ${f.url ? `<a class="docs2-ficha-enlace" href="${escapeHtml(f.url)}" target="_blank" rel="noopener" onclick="event.stopPropagation()" title="Abrir el enlace">abrir ↗</a>` : ''}
                            </div>
                            <div class="docs2-ficha-titulo">${escapeHtml(f.title || '')}</div>
                            <div class="docs2-ficha-pie"><span class="docs2-ficha-cifra">${st.cifra}</span><span class="docs2-ficha-estado">${escapeHtml(st.texto)}</span></div>
                        </div>`;
                    }).join('')}
                </div>`;
        }

        let documents = [];
        let docSearchQuery = '';

        async function loadDocuments() {
            try {
                const { data: { user } } = await sb.auth.getUser();
                if (!user) { documents = []; renderDocList(); return; }
                const { data, error } = await sb.storage.from('documents').list(user.id, {
                    sortBy: { column: 'created_at', order: 'desc' }
                });
                if (error) throw error;
                // Las carpetas "backups" y "viewer" aparecen en este listado
                // como una entrada más (id null, sin metadata) porque hay
                // archivos dentro — se excluyen porque no son un documento
                // subido en sí (backups tiene su propio popup; viewer se
                // carga aparte con loadViewerFiles).
                documents = (data || []).filter(d => d.name !== 'backups' && d.name !== 'viewer' && d.name !== 'anotaciones' && d.id !== null);
                renderDocList();
            } catch (e) {
                console.error('Error cargando documentos:', e);
                const listEl = document.getElementById('doc-list');
                if (listEl) listEl.innerHTML =
                    `<div class="empty-state"><div class="empty-title">no se pudieron cargar los documentos.</div><div class="empty-sub">${(e?.message || 'Comprueba que el bucket "documents" existe en Supabase Storage')}</div></div>`;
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
            const all = [
                ...documents.map(d => ({ ...d, kind: 'pdf' })),
                ...viewerFiles.map(f => ({ ...f, kind: 'html' }))
            ].sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));

            const q = stripAccents(docSearchQuery.toLowerCase().trim());
            const filtered = q ? all.filter(d => stripAccents(d.name.toLowerCase()).includes(q)) : all;
            const contador = document.getElementById('docs2-n-archivos');
            if (contador) contador.textContent = `${all.length} ${all.length === 1 ? 'archivo' : 'archivos'}`;

            if (!all.length) {
                listEl.innerHTML = `<div class="docs2-vacio" onclick="document.getElementById('doc-upload-input').click()">${DOC_ICONO}<div><b>sin archivos todavía.</b> Sube un PDF o una página HTML (guías, checklists...) con el botón de arriba o arrastrándolo aquí.</div></div>`;
                return;
            }
            if (!filtered.length) {
                listEl.innerHTML = `<div class="docs2-vacio">${DOC_ICONO}<div>Nada coincide con "${escapeHtml(docSearchQuery)}".</div></div>`;
                return;
            }
            listEl.innerHTML = `<div class="docs2-archivos">${filtered.map(doc => {
                const sizeKb = doc.metadata?.size ? (doc.metadata.size > 1048576 ? (doc.metadata.size / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.round(doc.metadata.size / 1024) + ' KB') : '';
                const date = doc.created_at ? new Date(doc.created_at).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
                const n = escapeHtml(doc.name);
                const nombreVisible = n.replace(/^\d{10,}_/, '');
                const abrir = doc.kind === 'pdf' ? `openPdfViewer('${n}')` : `openViewerFile('${n}')`;
                const renameFn = doc.kind === 'pdf' ? 'renameDocument' : 'renameViewerFile';
                const deleteFn = doc.kind === 'pdf' ? 'deleteDocument' : 'deleteViewerFile';
                return `
                    <div class="docs2-archivo" onclick="${abrir}">
                        <div class="docs2-archivo-icono ${doc.kind}">${DOC_ICONO}<span>${doc.kind === 'pdf' ? 'PDF' : 'HTML'}</span></div>
                        <div class="docs2-archivo-cuerpo">
                            <div class="docs2-archivo-nombre" title="${nombreVisible}">${nombreVisible}</div>
                            <div class="docs2-archivo-meta">${date}${sizeKb ? ', ' + sizeKb : ''}</div>
                        </div>
                        <div class="docs2-archivo-acciones">
                            ${doc.kind === 'pdf' ? `<button title="Descargar" onclick="event.stopPropagation();downloadDocument('${n}')"><i class='ico ico-bajar' aria-hidden=true></i></button>` : `<button title="Ver" onclick="event.stopPropagation();${abrir}"><i class='ico ico-abrir' aria-hidden=true></i></button>`}
                            <button title="Renombrar" onclick="event.stopPropagation();${renameFn}('${n}')"><i class='ico ico-lapiz' aria-hidden=true></i></button>
                            <button title="Eliminar" class="borrar" onclick="event.stopPropagation();${deleteFn}('${n}')"><i class='ico ico-x' aria-hidden=true></i></button>
                        </div>
                    </div>`;
            }).join('')}</div>`;
        }

        async function handleDocUpload(event) {
            const file = event.target.files[0];
            event.target.value = '';
            if (!file) return;
            const isHtml = file.type === 'text/html' || /\.html?$/i.test(file.name);
            const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
            if (!isPdf && !isHtml) { showToast('Solo se admiten archivos PDF o HTML', true); return; }
            try {
                const { data: { user } } = await sb.auth.getUser();
                if (!user) return;
                if (isPdf) {
                    const path = `${user.id}/${Date.now()}_${sanitizeStorageFilename(file.name)}`;
                    const { error } = await sb.storage.from('documents').upload(path, file, { upsert: false });
                    if (error) throw error;
                    await loadDocuments();
                } else {
                    const path = `${user.id}/viewer/${Date.now()}_${sanitizeStorageFilename(file.name)}`;
                    const { error } = await sb.storage.from('documents').upload(path, file, { upsert: false, contentType: 'text/html' });
                    if (error) throw error;
                    await loadViewerFiles();
                }
                showToast('Documento subido correctamente');
            } catch (e) {
                console.error('Error subiendo documento:', e);
                showToast('Error al subir: ' + (e?.message || 'desconocido'), true);
            }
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

        async function deleteDocument(name) {
            if (!confirm('¿Eliminar este documento? No se puede deshacer.')) return;
            try {
                const { data: { user } } = await sb.auth.getUser();
                if (!user) return;
                const path = `${user.id}/${name}`;
                const { error } = await sb.storage.from('documents').remove([path]);
                if (error) throw error;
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

        async function loadViewerFiles() {
            try {
                const { data: { user } } = await sb.auth.getUser();
                if (!user) { viewerFiles = []; renderDocList(); return; }
                const { data, error } = await sb.storage.from('documents').list(`${user.id}/viewer`, {
                    sortBy: { column: 'created_at', order: 'desc' }
                });
                if (error) throw error;
                viewerFiles = (data || []).filter(d => d.id !== null);
                renderDocList();
            } catch (e) {
                console.error('Error cargando el visor:', e);
            }
        }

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

        // ============================================================
        //  VISOR DE PDF (pdf.js bajo demanda)
        //  Inspirado funcionalmente en Cota PDF (licencia MIT).
        //  Miniaturas laterales, zoom, salto de página y búsqueda de texto.
        // ============================================================
        let pdfEstudio = null;

        async function asegurarPdfJs() {
            if (typeof pdfjsLib === 'undefined') {
                await cargarScript(PDFJS_URL);
            }
            if (typeof pdfjsLib === 'undefined') throw new Error('No se pudo cargar pdf.js');
            pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        }

        async function openPdfViewer(name, opts = {}) {
            const nombreVisible = String(name || 'documento.pdf').replace(/^\d{10,}_/, '');
            showModal(`
                <div class="pdf-studio" id="pdf-studio">
                    <div class="pdf-studio-cab">
                        <div class="pdf-studio-titulo" title="${escapeHtml(nombreVisible)}">${escapeHtml(nombreVisible)}</div>
                        <div class="pdf-studio-controles">
                            <button type="button" class="pdf-btn" onclick="pdfEstudioCambiarPagina(-1)" title="Página anterior">anterior.</button>
                            <label class="pdf-pag-ir">
                                <input type="number" id="pdf-pag-num" min="1" value="1" onchange="pdfEstudioIrPagina(this.value)" aria-label="Número de página">
                                <span id="pdf-pag-total">de 1</span>
                            </label>
                            <button type="button" class="pdf-btn" onclick="pdfEstudioCambiarPagina(1)" title="Página siguiente">siguiente.</button>
                            <span class="pdf-sep" aria-hidden="true"></span>
                            <button type="button" class="pdf-btn" onclick="pdfEstudioZoom(-0.2)" aria-label="Alejar">menos.</button>
                            <span class="pdf-zoom-txt" id="pdf-zoom-txt">100 %</span>
                            <button type="button" class="pdf-btn" onclick="pdfEstudioZoom(0.2)" aria-label="Acercar">más.</button>
                            <button type="button" class="pdf-btn" onclick="pdfEstudioAjustar()">ajustar.</button>
                            <span class="pdf-sep" aria-hidden="true"></span>
                            <div class="pdf-buscar-wrap">
                                <input type="search" id="pdf-buscar-input" class="modal-input pdf-buscar-input" placeholder="buscar texto..." oninput="pdfEstudioBuscar(this.value)" onkeydown="if(event.key==='Enter'){event.preventDefault();pdfEstudioSiguienteCoincidencia(1);}">
                                <span class="pdf-buscar-cuenta" id="pdf-buscar-cuenta"></span>
                                <button type="button" class="pdf-btn" id="pdf-buscar-sig" style="display:none" onclick="pdfEstudioSiguienteCoincidencia(1)">sig.</button>
                            </div>
                        </div>
                        <div class="pdf-studio-der">
                            <button type="button" class="pdf-btn" id="pdf-btn-anotar" onclick="pdfEstudioAlternarAnotar()">anotar.</button>
                            <button type="button" class="pdf-btn" id="pdf-btn-editar" onclick="pdfEstudioAlternarEdicion()">editar.</button>
                            ${opts.bytes ? '' : `<button type="button" class="pdf-btn" onclick="downloadDocument('${jsAttr(name)}')">descargar.</button>`}
                            <button type="button" class="pdf-btn" onclick="cerrarPdfEstudio()">cerrar.</button>
                        </div>
                    </div>
                    <div class="pdf-studio-barra-edicion" id="pdf-barra-anotar" style="display:none">
                        <button type="button" class="pdf-btn activo" id="pdf-tool-resaltar" onclick="pdfAnotarModo('resaltar')">resaltar.</button>
                        <button type="button" class="pdf-btn" id="pdf-tool-lapiz" onclick="pdfAnotarModo('lapiz')">lápiz.</button>
                        <span class="pdf-sep" aria-hidden="true"></span>
                        <button type="button" class="pdf-btn" onclick="pdfAnotarDeshacer()">deshacer.</button>
                        <button type="button" class="pdf-btn" onclick="pdfAnotarLimpiarPagina()">limpiar pág.</button>
                        <span class="pdf-edicion-guardar">
                            <button type="button" class="pdf-btn" onclick="pdfAnotarGuardar()">guardar notas.</button>
                            <button type="button" class="pdf-btn pdf-btn-principal" onclick="pdfAnotarExportar()">exportar con anotaciones.</button>
                        </span>
                    </div>
                    <div class="pdf-studio-barra-edicion" id="pdf-barra-edicion" style="display:none">
                        <button type="button" class="pdf-btn" onclick="pdfEditarMover(-1)">subir pág.</button>
                        <button type="button" class="pdf-btn" onclick="pdfEditarMover(1)">bajar pág.</button>
                        <button type="button" class="pdf-btn" onclick="pdfEditarGirar()">girar 90.</button>
                        <button type="button" class="pdf-btn" onclick="pdfEditarBorrarPagina()">borrar pág.</button>
                        <span class="pdf-sep" aria-hidden="true"></span>
                        <button type="button" class="pdf-btn" onclick="pdfEditarExtraer()">extraer.</button>
                        <button type="button" class="pdf-btn" onclick="document.getElementById('pdf-unir-input').click()">unir pdf.</button>
                        <input type="file" id="pdf-unir-input" accept="application/pdf" style="display:none" onchange="pdfEditarUnir(event)">
                        <span class="pdf-sep" aria-hidden="true"></span>
                        <button type="button" class="pdf-btn" onclick="pdfEditarTexto()">añadir texto.</button>
                        <button type="button" class="pdf-btn" onclick="pdfEditarAbrirFirma()">firmar.</button>
                        <span class="pdf-edicion-guardar" id="pdf-edicion-guardar" style="display:none">
                            <button type="button" class="pdf-btn" onclick="pdfEditarGuardar(false)">guardar copia.</button>
                            ${opts.bytes ? '' : `<button type="button" class="pdf-btn pdf-btn-principal" onclick="pdfEditarGuardar(true)">sustituir original.</button>`}
                        </span>
                    </div>
                    <div class="pdf-firma-panel" id="pdf-firma-panel" style="display:none">
                        <div class="pdf-firma-cab">
                            <span>dibuja tu firma.</span>
                            <div class="pdf-studio-der">
                                <button type="button" class="pdf-btn" onclick="pdfFirmaLimpiar()">borrar.</button>
                                <button type="button" class="pdf-btn pdf-btn-principal" onclick="pdfFirmaEstampar()">poner en esta página.</button>
                                <button type="button" class="pdf-btn" onclick="pdfFirmaCerrar()">cancelar.</button>
                            </div>
                        </div>
                        <canvas id="pdf-firma-canvas" width="420" height="140"></canvas>
                    </div>
                    <div class="pdf-studio-cuerpo">
                        <aside class="pdf-studio-thumbs" id="pdf-studio-thumbs" aria-label="Miniaturas de páginas"></aside>
                        <div class="pdf-studio-stage" id="pdf-studio-stage">
                            <div class="pdf-studio-cargando" id="pdf-studio-estado">cargando documento...</div>
                            <div class="pdf-canvas-wrap" id="pdf-canvas-wrap" style="display:none">
                                <canvas id="pdf-canvas-main"></canvas>
                                <canvas id="pdf-anotar-canvas" class="pdf-anotar-canvas"></canvas>
                                <div class="pdf-buscar-capa" id="pdf-buscar-capa" aria-hidden="true"></div>
                            </div>
                        </div>
                    </div>
                </div>
            `);
            document.querySelector('#modal-container .modal-sheet')?.classList.add('modal-sheet-pdf');
            try {
                await asegurarPdfJs();
                let bytes = opts.bytes;
                if (!bytes) {
                    const { data: { user } } = await sb.auth.getUser();
                    if (!user) throw new Error('Sesión no iniciada');
                    const { data, error } = await sb.storage.from('documents').download(`${user.id}/${name}`);
                    if (error) throw error;
                    bytes = new Uint8Array(await data.arrayBuffer());
                } else if (!(bytes instanceof Uint8Array)) {
                    bytes = new Uint8Array(bytes);
                }
                const copia = new Uint8Array(bytes);
                const pdfDoc = await pdfjsLib.getDocument({ data: copia }).promise;
                pdfEstudio = {
                    name,
                    nombreVisible,
                    bytes,
                    pdfDoc,
                    pagina: 1,
                    total: pdfDoc.numPages,
                    escala: 1.15,
                    renderTask: null,
                    textos: {},
                    coincidencias: [],
                    indiceCoincidencia: -1,
                    query: '',
                    anotando: false,
                    modoAnotar: 'resaltar',
                    anotaciones: {},
                    onKey: (ev) => {
                        if (!document.getElementById('pdf-studio')) return;
                        if (ev.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ev.target.tagName)) return;
                        if (ev.key === 'ArrowRight' || ev.key === 'PageDown') { ev.preventDefault(); pdfEstudioCambiarPagina(1); }
                        else if (ev.key === 'ArrowLeft' || ev.key === 'PageUp') { ev.preventDefault(); pdfEstudioCambiarPagina(-1); }
                        else if (ev.key === '+' || ev.key === '=') { ev.preventDefault(); pdfEstudioZoom(0.2); }
                        else if (ev.key === '-') { ev.preventDefault(); pdfEstudioZoom(-0.2); }
                    }
                };
                window.addEventListener('keydown', pdfEstudio.onKey);
                const est = document.getElementById('pdf-studio-estado');
                const wrap = document.getElementById('pdf-canvas-wrap');
                if (est) est.style.display = 'none';
                if (wrap) wrap.style.display = 'inline-block';
                pdfEstudioActualizarCab();
                await pdfAnotarCargar();
                await pdfEstudioPintarPagina(1);
                pdfEstudioPintarMiniaturas();
            } catch (e) {
                console.error('Error abriendo PDF:', e);
                const est = document.getElementById('pdf-studio-estado');
                if (est) est.textContent = 'no se pudo abrir el pdf: ' + (e?.message || 'error desconocido');
            }
        }

        function cerrarPdfEstudio() {
            if (pdfEstudio?.onKey) window.removeEventListener('keydown', pdfEstudio.onKey);
            if (pdfEstudio?.renderTask) { try { pdfEstudio.renderTask.cancel(); } catch (_) {} }
            if (pdfEstudio?.pdfDoc) { try { pdfEstudio.pdfDoc.destroy(); } catch (_) {} }
            pdfEstudio = null;
            closeModal();
        }

        function pdfEstudioActualizarCab() {
            if (!pdfEstudio) return;
            const inp = document.getElementById('pdf-pag-num');
            const tot = document.getElementById('pdf-pag-total');
            const zt = document.getElementById('pdf-zoom-txt');
            if (inp) { inp.max = String(pdfEstudio.total); inp.value = String(pdfEstudio.pagina); }
            if (tot) tot.textContent = `de ${pdfEstudio.total}`;
            if (zt) zt.textContent = `${Math.round(pdfEstudio.escala * 100)} %`;
            document.querySelectorAll('.pdf-thumb-item').forEach(el => {
                el.classList.toggle('activo', Number(el.dataset.pag) === pdfEstudio.pagina);
            });
        }

        async function pdfEstudioPintarPagina(num) {
            if (!pdfEstudio) return;
            const p = Math.max(1, Math.min(pdfEstudio.total, Number(num) || 1));
            pdfEstudio.pagina = p;
            pdfEstudioActualizarCab();
            const canvas = document.getElementById('pdf-canvas-main');
            if (!canvas) return;
            if (pdfEstudio.renderTask) { try { pdfEstudio.renderTask.cancel(); } catch (_) {} }
            const page = await pdfEstudio.pdfDoc.getPage(p);
            const vp = page.getViewport({ scale: pdfEstudio.escala });
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            canvas.width = Math.round(vp.width * dpr);
            canvas.height = Math.round(vp.height * dpr);
            canvas.style.width = Math.round(vp.width) + 'px';
            canvas.style.height = Math.round(vp.height) + 'px';
            const ctx = canvas.getContext('2d');
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            const task = page.render({ canvasContext: ctx, viewport: vp });
            pdfEstudio.renderTask = task;
            try { await task.promise; } catch (e) { if (e?.name !== 'RenderingCancelledException') throw e; }
            pdfEstudioPintarResaltadoBusqueda(page, vp);
            pdfAnotarSincronizarCanvas(vp);
        }

        function pdfEstudioCambiarPagina(delta) {
            if (!pdfEstudio) return;
            pdfEstudioPintarPagina(pdfEstudio.pagina + delta);
        }

        function pdfEstudioIrPagina(val) {
            if (!pdfEstudio) return;
            pdfEstudioPintarPagina(Number(val));
        }

        function pdfEstudioZoom(delta) {
            if (!pdfEstudio) return;
            pdfEstudio.escala = Math.max(0.5, Math.min(3.0, Math.round((pdfEstudio.escala + delta) * 10) / 10));
            pdfEstudioPintarPagina(pdfEstudio.pagina);
        }

        async function pdfEstudioAjustar() {
            if (!pdfEstudio) return;
            const stage = document.getElementById('pdf-studio-stage');
            if (!stage) return;
            const page = await pdfEstudio.pdfDoc.getPage(pdfEstudio.pagina);
            const vp1 = page.getViewport({ scale: 1 });
            const anchoDisp = Math.max(240, stage.clientWidth - 48);
            pdfEstudio.escala = Math.max(0.5, Math.min(2.5, Math.round((anchoDisp / vp1.width) * 20) / 20));
            pdfEstudioPintarPagina(pdfEstudio.pagina);
        }

        async function pdfEstudioPintarMiniaturas() {
            if (!pdfEstudio) return;
            const cont = document.getElementById('pdf-studio-thumbs');
            if (!cont) return;
            const total = pdfEstudio.total;
            cont.innerHTML = Array.from({ length: total }, (_, i) => `
                <button type="button" class="pdf-thumb-item ${i + 1 === pdfEstudio.pagina ? 'activo' : ''}" data-pag="${i + 1}" onclick="pdfEstudioIrPagina(${i + 1})">
                    <canvas id="pdf-thumb-c-${i + 1}"></canvas>
                    <span>${i + 1}</span>
                </button>
            `).join('');
            const docActual = pdfEstudio.pdfDoc;
            for (let i = 1; i <= total; i++) {
                if (!pdfEstudio || pdfEstudio.pdfDoc !== docActual) return;
                const c = document.getElementById(`pdf-thumb-c-${i}`);
                if (!c) return;
                const page = await docActual.getPage(i);
                const vp0 = page.getViewport({ scale: 1 });
                const escala = 110 / vp0.width;
                const vp = page.getViewport({ scale: escala });
                c.width = Math.round(vp.width);
                c.height = Math.round(vp.height);
                await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
            }
        }

        async function pdfEstudioBuscar(q) {
            if (!pdfEstudio) return;
            const query = stripAccents(String(q || '').trim().toLowerCase());
            pdfEstudio.query = query;
            pdfEstudio.coincidencias = [];
            pdfEstudio.indiceCoincidencia = -1;
            const cuentaEl = document.getElementById('pdf-buscar-cuenta');
            const sigBtn = document.getElementById('pdf-buscar-sig');
            if (!query) {
                if (cuentaEl) cuentaEl.textContent = '';
                if (sigBtn) sigBtn.style.display = 'none';
                const capa = document.getElementById('pdf-buscar-capa');
                if (capa) capa.innerHTML = '';
                return;
            }
            const docActual = pdfEstudio.pdfDoc;
            for (let i = 1; i <= pdfEstudio.total; i++) {
                if (!pdfEstudio || pdfEstudio.pdfDoc !== docActual) return;
                if (!pdfEstudio.textos[i]) {
                    const page = await docActual.getPage(i);
                    const tc = await page.getTextContent();
                    pdfEstudio.textos[i] = tc.items.map(it => it.str || '').join(' ');
                }
                const norm = stripAccents(pdfEstudio.textos[i].toLowerCase());
                if (norm.includes(query)) pdfEstudio.coincidencias.push(i);
            }
            if (!pdfEstudio || pdfEstudio.query !== query) return;
            if (!pdfEstudio.coincidencias.length) {
                if (cuentaEl) cuentaEl.textContent = '0';
                if (sigBtn) sigBtn.style.display = 'none';
                const capa = document.getElementById('pdf-buscar-capa');
                if (capa) capa.innerHTML = '';
                return;
            }
            pdfEstudio.indiceCoincidencia = 0;
            if (cuentaEl) cuentaEl.textContent = `1 / ${pdfEstudio.coincidencias.length}`;
            if (sigBtn) sigBtn.style.display = pdfEstudio.coincidencias.length > 1 ? '' : 'none';
            await pdfEstudioPintarPagina(pdfEstudio.coincidencias[0]);
        }

        async function pdfEstudioSiguienteCoincidencia(delta) {
            if (!pdfEstudio || !pdfEstudio.coincidencias.length) return;
            const n = pdfEstudio.coincidencias.length;
            pdfEstudio.indiceCoincidencia = (pdfEstudio.indiceCoincidencia + delta + n) % n;
            const cuentaEl = document.getElementById('pdf-buscar-cuenta');
            if (cuentaEl) cuentaEl.textContent = `${pdfEstudio.indiceCoincidencia + 1} / ${n}`;
            await pdfEstudioPintarPagina(pdfEstudio.coincidencias[pdfEstudio.indiceCoincidencia]);
        }

        async function pdfEstudioPintarResaltadoBusqueda(page, vp) {
            const capa = document.getElementById('pdf-buscar-capa');
            if (!capa) return;
            capa.innerHTML = '';
            if (!pdfEstudio?.query) return;
            const tc = await page.getTextContent();
            const q = pdfEstudio.query;
            const boxes = [];
            for (const it of tc.items) {
                const txt = stripAccents(String(it.str || '').toLowerCase());
                if (!txt || !txt.includes(q)) continue;
                const tx = pdfjsLib.Util.transform(vp.transform, it.transform);
                const h = Math.max(10, Math.hypot(tx[2], tx[3]));
                const w = Math.max(12, (it.width || 0) * vp.scale);
                const left = tx[4];
                const top = tx[5] - h;
                boxes.push(`<span class="pdf-buscar-marca" style="left:${left}px;top:${top}px;width:${w}px;height:${h + 2}px"></span>`);
            }
            capa.innerHTML = boxes.join('');
        }

        // ============================================================
        //  EDITOR DE PDF (pdf-lib bajo demanda)
        //  Reordenar, girar, borrar, extraer, unir, añadir texto y firmar.
        // ============================================================
        function pdfEstudioAlternarEdicion() {
            if (!pdfEstudio) return;
            pdfEstudio.editando = !pdfEstudio.editando;
            const barra = document.getElementById('pdf-barra-edicion');
            const btn = document.getElementById('pdf-btn-editar');
            if (barra) barra.style.display = pdfEstudio.editando ? 'flex' : 'none';
            if (btn) btn.classList.toggle('activo', !!pdfEstudio.editando);
            if (!pdfEstudio.editando) pdfFirmaCerrar();
        }

        async function asegurarPdfLib() {
            if (typeof PDFLib === 'undefined') await cargarPdfLib();
            if (typeof PDFLib === 'undefined') throw new Error('No se pudo cargar pdf-lib');
        }

        async function pdfEstudioRecargarBytes(nuevosBytes, irAPagina) {
            if (!pdfEstudio) return;
            const anterior = pdfEstudio.pdfDoc;
            pdfEstudio.bytes = nuevosBytes instanceof Uint8Array ? nuevosBytes : new Uint8Array(nuevosBytes);
            pdfEstudio.modificado = true;
            pdfEstudio.textos = {};
            const copia = new Uint8Array(pdfEstudio.bytes);
            pdfEstudio.pdfDoc = await pdfjsLib.getDocument({ data: copia }).promise;
            pdfEstudio.total = pdfEstudio.pdfDoc.numPages;
            const destino = Math.max(1, Math.min(pdfEstudio.total, irAPagina || pdfEstudio.pagina));
            if (anterior) { try { anterior.destroy(); } catch (_) {} }
            const g = document.getElementById('pdf-edicion-guardar');
            if (g) g.style.display = 'inline-flex';
            await pdfEstudioPintarPagina(destino);
            pdfEstudioPintarMiniaturas();
        }

        async function pdfEditarMover(delta) {
            if (!pdfEstudio) return;
            const idx = pdfEstudio.pagina - 1;
            const destino = idx + delta;
            if (destino < 0 || destino >= pdfEstudio.total) return;
            try {
                await asegurarPdfLib();
                const doc = await PDFLib.PDFDocument.load(pdfEstudio.bytes);
                const orden = doc.getPageIndices();
                const [movida] = orden.splice(idx, 1);
                orden.splice(destino, 0, movida);
                const nuevo = await PDFLib.PDFDocument.create();
                const copiadas = await nuevo.copyPages(doc, orden);
                copiadas.forEach(p => nuevo.addPage(p));
                await pdfEstudioRecargarBytes(await nuevo.save(), destino + 1);
                showToast('Página movida');
            } catch (e) { console.error(e); showToast('No se pudo mover la página', true); }
        }

        async function pdfEditarGirar() {
            if (!pdfEstudio) return;
            try {
                await asegurarPdfLib();
                const doc = await PDFLib.PDFDocument.load(pdfEstudio.bytes);
                const page = doc.getPage(pdfEstudio.pagina - 1);
                const actual = page.getRotation().angle || 0;
                page.setRotation(PDFLib.degrees((actual + 90) % 360));
                await pdfEstudioRecargarBytes(await doc.save(), pdfEstudio.pagina);
                showToast('Página girada');
            } catch (e) { console.error(e); showToast('No se pudo girar la página', true); }
        }

        async function pdfEditarBorrarPagina() {
            if (!pdfEstudio) return;
            if (pdfEstudio.total <= 1) { showToast('El PDF solo tiene una página', true); return; }
            if (!confirm(`¿Quitar la página ${pdfEstudio.pagina}?`)) return;
            try {
                await asegurarPdfLib();
                const doc = await PDFLib.PDFDocument.load(pdfEstudio.bytes);
                doc.removePage(pdfEstudio.pagina - 1);
                await pdfEstudioRecargarBytes(await doc.save(), Math.min(pdfEstudio.pagina, pdfEstudio.total - 1));
                showToast('Página quitada');
            } catch (e) { console.error(e); showToast('No se pudo quitar la página', true); }
        }

        async function pdfEditarExtraer() {
            if (!pdfEstudio) return;
            const entrada = prompt(`Páginas a extraer (de 1 a ${pdfEstudio.total}, por ejemplo 1-2, 4):`, String(pdfEstudio.pagina));
            if (!entrada) return;
            const indices = [];
            entrada.split(',').forEach(trozo => {
                const m = trozo.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
                if (!m) return;
                const a = Math.max(1, Number(m[1]));
                const b = Math.min(pdfEstudio.total, Number(m[2] || m[1]));
                for (let k = a; k <= b; k++) if (!indices.includes(k - 1)) indices.push(k - 1);
            });
            if (!indices.length) { showToast('No se entendió el rango de páginas', true); return; }
            try {
                await asegurarPdfLib();
                const doc = await PDFLib.PDFDocument.load(pdfEstudio.bytes);
                const nuevo = await PDFLib.PDFDocument.create();
                const copiadas = await nuevo.copyPages(doc, indices);
                copiadas.forEach(p => nuevo.addPage(p));
                const bytes = await nuevo.save();
                pdfDescargarBytes(bytes, `extracto-${pdfEstudio.nombreVisible}`);
                showToast(`Extraídas ${indices.length} ${indices.length === 1 ? 'página' : 'páginas'}`);
            } catch (e) { console.error(e); showToast('No se pudieron extraer páginas', true); }
        }

        async function pdfEditarUnir(event) {
            const file = event.target?.files?.[0];
            if (event.target) event.target.value = '';
            if (!file || !pdfEstudio) return;
            try {
                await asegurarPdfLib();
                const doc = await PDFLib.PDFDocument.load(pdfEstudio.bytes);
                const extraBytes = new Uint8Array(await file.arrayBuffer());
                const extra = await PDFLib.PDFDocument.load(extraBytes);
                const copiadas = await doc.copyPages(extra, extra.getPageIndices());
                copiadas.forEach(p => doc.addPage(p));
                await pdfEstudioRecargarBytes(await doc.save(), pdfEstudio.pagina);
                showToast(`PDF unido (${copiadas.length} páginas añadidas)`);
            } catch (e) { console.error(e); showToast('No se pudo unir ese PDF', true); }
        }

        async function pdfEditarTexto() {
            if (!pdfEstudio) return;
            const texto = prompt('Texto a escribir en esta página:');
            if (!texto || !texto.trim()) return;
            try {
                await asegurarPdfLib();
                const doc = await PDFLib.PDFDocument.load(pdfEstudio.bytes);
                const font = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
                const page = doc.getPage(pdfEstudio.pagina - 1);
                const { height } = page.getSize();
                page.drawText(texto.trim(), { x: 48, y: Math.max(36, height - 56), size: 12, font, color: PDFLib.rgb(0.1, 0.1, 0.1) });
                await pdfEstudioRecargarBytes(await doc.save(), pdfEstudio.pagina);
                showToast('Texto añadido a la página');
            } catch (e) { console.error(e); showToast('No se pudo añadir el texto', true); }
        }

        let pdfFirmaDibujando = false;
        function pdfEditarAbrirFirma() {
            const panel = document.getElementById('pdf-firma-panel');
            const c = document.getElementById('pdf-firma-canvas');
            if (!panel || !c) return;
            panel.style.display = 'block';
            if (!c.dataset.listo) {
                c.dataset.listo = '1';
                const ctx = c.getContext('2d');
                ctx.lineWidth = 2.4;
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                ctx.strokeStyle = '#161616';
                const pt = ev => {
                    const r = c.getBoundingClientRect();
                    return [(ev.clientX - r.left) * (c.width / r.width), (ev.clientY - r.top) * (c.height / r.height)];
                };
                c.addEventListener('pointerdown', ev => {
                    pdfFirmaDibujando = true;
                    c.setPointerCapture(ev.pointerId);
                    const [x, y] = pt(ev);
                    ctx.beginPath();
                    ctx.moveTo(x, y);
                });
                c.addEventListener('pointermove', ev => {
                    if (!pdfFirmaDibujando) return;
                    const [x, y] = pt(ev);
                    ctx.lineTo(x, y);
                    ctx.stroke();
                });
                const fin = () => { pdfFirmaDibujando = false; };
                c.addEventListener('pointerup', fin);
                c.addEventListener('pointercancel', fin);
            }
        }
        function pdfFirmaLimpiar() {
            const c = document.getElementById('pdf-firma-canvas');
            if (c) c.getContext('2d').clearRect(0, 0, c.width, c.height);
        }
        function pdfFirmaCerrar() {
            const panel = document.getElementById('pdf-firma-panel');
            if (panel) panel.style.display = 'none';
        }
        async function pdfFirmaEstampar() {
            if (!pdfEstudio) return;
            const c = document.getElementById('pdf-firma-canvas');
            if (!c) return;
            try {
                await asegurarPdfLib();
                const pngData = c.toDataURL('image/png');
                const doc = await PDFLib.PDFDocument.load(pdfEstudio.bytes);
                const img = await doc.embedPng(pngData);
                const page = doc.getPage(pdfEstudio.pagina - 1);
                const { width } = page.getSize();
                const w = 150;
                const h = (c.height / c.width) * w;
                page.drawImage(img, { x: Math.max(36, width - w - 42), y: 42, width: w, height: h });
                await pdfEstudioRecargarBytes(await doc.save(), pdfEstudio.pagina);
                pdfFirmaCerrar();
                showToast('Firma añadida a la página');
            } catch (e) { console.error(e); showToast('No se pudo añadir la firma', true); }
        }

        function pdfDescargarBytes(bytes, nombre) {
            const blob = new Blob([bytes], { type: 'application/pdf' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = nombre.endsWith('.pdf') ? nombre : nombre + '.pdf';
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        }

        async function pdfEditarGuardar(sustituir) {
            if (!pdfEstudio) return;
            if (sustituir && !confirm('¿Sustituir el PDF original por esta versión editada?')) return;
            try {
                const { data: { user } } = await sb.auth.getUser();
                if (!user) { pdfDescargarBytes(pdfEstudio.bytes, pdfEstudio.nombreVisible); showToast('PDF descargado'); return; }
                const blob = new Blob([pdfEstudio.bytes], { type: 'application/pdf' });
                const path = sustituir
                    ? `${user.id}/${pdfEstudio.name}`
                    : `${user.id}/${Date.now()}_${sanitizeStorageFilename('editado_' + pdfEstudio.nombreVisible)}`;
                const { error } = await sb.storage.from('documents').upload(path, blob, { upsert: !!sustituir, contentType: 'application/pdf' });
                if (error) throw error;
                pdfEstudio.modificado = false;
                const g = document.getElementById('pdf-edicion-guardar');
                if (g) g.style.display = 'none';
                await loadDocuments();
                showToast(sustituir ? 'PDF original actualizado' : 'Copia guardada en Documentos');
            } catch (e) {
                console.error(e);
                showToast('Error al guardar el PDF: ' + (e?.message || 'desconocido'), true);
            }
        }

        // ============================================================
        //  CAPA DE ANOTACIONES DE PDF (guardadas aparte del original)
        //  Resaltador y lápiz a mano alzada en coordenadas normalizadas [0..1].
        //  Se guardan en Storage (<user>/anotaciones/<name>.json) o localStorage,
        //  sin tocar el PDF original hasta pulsar «exportar con anotaciones.».
        // ============================================================
        function pdfEstudioAlternarAnotar() {
            if (!pdfEstudio) return;
            pdfEstudio.anotando = !pdfEstudio.anotando;
            const barra = document.getElementById('pdf-barra-anotar');
            const btn = document.getElementById('pdf-btn-anotar');
            const canvas = document.getElementById('pdf-anotar-canvas');
            if (barra) barra.style.display = pdfEstudio.anotando ? 'flex' : 'none';
            if (btn) btn.classList.toggle('activo', !!pdfEstudio.anotando);
            if (canvas) canvas.classList.toggle('activa', !!pdfEstudio.anotando);
        }

        function pdfAnotarModo(modo) {
            if (!pdfEstudio) return;
            pdfEstudio.modoAnotar = modo;
            document.getElementById('pdf-tool-resaltar')?.classList.toggle('activo', modo === 'resaltar');
            document.getElementById('pdf-tool-lapiz')?.classList.toggle('activo', modo === 'lapiz');
        }

        function pdfAnotarClaveLocal(name) {
            return 'bitacora_pdf_anot_' + String(name || 'doc');
        }

        async function pdfAnotarCargar() {
            if (!pdfEstudio) return;
            try {
                const { data: { user } } = await sb.auth.getUser();
                if (user && pdfEstudio.name) {
                    const { data, error } = await sb.storage.from('documents').download(`${user.id}/anotaciones/${pdfEstudio.name}.json`);
                    if (!error && data) {
                        const obj = JSON.parse(await data.text());
                        if (obj && typeof obj === 'object') { pdfEstudio.anotaciones = obj; return; }
                    }
                }
            } catch (_) {}
            try {
                const raw = localStorage.getItem(pdfAnotarClaveLocal(pdfEstudio.name));
                if (raw) {
                    const obj = JSON.parse(raw);
                    if (obj && typeof obj === 'object') pdfEstudio.anotaciones = obj;
                }
            } catch (_) {}
        }

        async function pdfAnotarGuardar() {
            if (!pdfEstudio) return;
            const json = JSON.stringify(pdfEstudio.anotaciones || {});
            try { localStorage.setItem(pdfAnotarClaveLocal(pdfEstudio.name), json); } catch (_) {}
            try {
                const { data: { user } } = await sb.auth.getUser();
                if (user && pdfEstudio.name) {
                    const blob = new Blob([json], { type: 'application/json' });
                    const { error } = await sb.storage.from('documents').upload(`${user.id}/anotaciones/${pdfEstudio.name}.json`, blob, { upsert: true, contentType: 'application/json' });
                    if (error) throw error;
                }
                showToast('Anotaciones guardadas (el PDF original sigue intacto)');
            } catch (e) {
                console.error(e);
                showToast('Anotaciones guardadas en este dispositivo');
            }
        }

        let pdfAnotarTrazoActual = null;
        function pdfAnotarSincronizarCanvas(vp) {
            const c = document.getElementById('pdf-anotar-canvas');
            if (!c || !pdfEstudio) return;
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            c.width = Math.round(vp.width * dpr);
            c.height = Math.round(vp.height * dpr);
            c.style.width = Math.round(vp.width) + 'px';
            c.style.height = Math.round(vp.height) + 'px';
            c.classList.toggle('activa', !!pdfEstudio.anotando);
            if (!c.dataset.listo) {
                c.dataset.listo = '1';
                const normPt = ev => {
                    const r = c.getBoundingClientRect();
                    return [Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (ev.clientY - r.top) / r.height))];
                };
                c.addEventListener('pointerdown', ev => {
                    if (!pdfEstudio?.anotando) return;
                    c.setPointerCapture(ev.pointerId);
                    const p = pdfEstudio.pagina;
                    if (!Array.isArray(pdfEstudio.anotaciones[p])) pdfEstudio.anotaciones[p] = [];
                    pdfAnotarTrazoActual = { tipo: pdfEstudio.modoAnotar || 'resaltar', puntos: [normPt(ev)] };
                    pdfEstudio.anotaciones[p].push(pdfAnotarTrazoActual);
                    pdfAnotarRedibujar();
                });
                c.addEventListener('pointermove', ev => {
                    if (!pdfAnotarTrazoActual) return;
                    pdfAnotarTrazoActual.puntos.push(normPt(ev));
                    pdfAnotarRedibujar();
                });
                const fin = () => { pdfAnotarTrazoActual = null; };
                c.addEventListener('pointerup', fin);
                c.addEventListener('pointercancel', fin);
            }
            pdfAnotarRedibujar();
        }

        function pdfAnotarPintarTrazos(ctx, w, h, trazos) {
            ctx.clearRect(0, 0, w, h);
            if (!Array.isArray(trazos) || !trazos.length) return;
            for (const tr of trazos) {
                const pts = tr.puntos || [];
                if (pts.length < 2) continue;
                ctx.save();
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                if (tr.tipo === 'resaltar') {
                    ctx.strokeStyle = 'rgba(245, 208, 72, 0.42)';
                    ctx.lineWidth = Math.max(12, w * 0.024);
                } else {
                    ctx.strokeStyle = 'rgba(34, 68, 128, 0.92)';
                    ctx.lineWidth = Math.max(2, w * 0.004);
                }
                ctx.beginPath();
                ctx.moveTo(pts[0][0] * w, pts[0][1] * h);
                for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] * w, pts[i][1] * h);
                ctx.stroke();
                ctx.restore();
            }
        }

        function pdfAnotarRedibujar() {
            const c = document.getElementById('pdf-anotar-canvas');
            if (!c || !pdfEstudio) return;
            const ctx = c.getContext('2d');
            pdfAnotarPintarTrazos(ctx, c.width, c.height, pdfEstudio.anotaciones[pdfEstudio.pagina] || []);
        }

        function pdfAnotarDeshacer() {
            if (!pdfEstudio) return;
            const lista = pdfEstudio.anotaciones[pdfEstudio.pagina];
            if (Array.isArray(lista) && lista.length) {
                lista.pop();
                pdfAnotarRedibujar();
            }
        }

        function pdfAnotarLimpiarPagina() {
            if (!pdfEstudio) return;
            delete pdfEstudio.anotaciones[pdfEstudio.pagina];
            pdfAnotarRedibujar();
        }

        async function pdfAnotarExportar() {
            if (!pdfEstudio) return;
            try {
                await asegurarPdfLib();
                const doc = await PDFLib.PDFDocument.load(pdfEstudio.bytes);
                const paginasConNotas = Object.entries(pdfEstudio.anotaciones || {}).filter(([, v]) => Array.isArray(v) && v.length);
                for (const [pagStr, trazos] of paginasConNotas) {
                    const idx = Number(pagStr) - 1;
                    if (idx < 0 || idx >= doc.getPageCount()) continue;
                    const page = doc.getPage(idx);
                    const { width, height } = page.getSize();
                    const off = document.createElement('canvas');
                    off.width = Math.round(width * 2);
                    off.height = Math.round(height * 2);
                    pdfAnotarPintarTrazos(off.getContext('2d'), off.width, off.height, trazos);
                    const img = await doc.embedPng(off.toDataURL('image/png'));
                    page.drawImage(img, { x: 0, y: 0, width, height });
                }
                const bytes = await doc.save();
                pdfDescargarBytes(bytes, `con-anotaciones-${pdfEstudio.nombreVisible}`);
                showToast('PDF exportado con anotaciones');
            } catch (e) {
                console.error(e);
                showToast('No se pudo exportar el PDF con anotaciones', true);
            }
        }

