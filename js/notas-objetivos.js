        // ============================================================
        //  RENDER: NOTES
        // ============================================================
        let notasFiltro = '';

        // Notas sueltas (28-12): `suelta: true` y `date` vacía. No son de ningún día, se editan siempre y conviven con la
        // nota diaria, que sigue siendo una por día y editable solo ese día.
        function notaEditable(n) { return !!n && !cartaCerrada(n) && (n.suelta ? true : n.date === todayISO()); }
        function notaVacia(n) { return !String(n.content || '').trim() && !n.title && !n.carta; }
        function notaNombre(n) {
            if (!n.suelta) return formatNoteTitle(n.date);
            return n.title || String(n.content || '').split('\n').map(l => l.trim()).find(Boolean)?.slice(0, 80) || (n.carta ? 'carta con llave' : 'nota suelta');
        }
        function notasSueltas() {
            const cuando = n => n.updatedAt || n.createdAt || '';
            return notes.filter(n => n.suelta && !notaVacia(n)).sort((a, b) => cuando(b).localeCompare(cuando(a)));
        }
        function notaCuando(n) {
            return n.suelta ? `cambiada el ${formatNoteFecha(isoLocal(new Date(n.updatedAt || n.createdAt || Date.now())))}` : `${formatNoteFecha(n.date)}${n.date === todayISO() ? ', hoy' : ''}`;
        }

        // Carta con llave (28-12): cerrarla está en js/bajo-demanda/carta.js. Mientras está cerrada, el texto vive en
        // `carta.texto` y `content` va vacío; al abrirla vuelve a `content` y es una nota suelta más.
        function cartaCerrada(n) { return !!n?.carta && !n.carta.abierta; }
        function cartaLista(n) {
            const { hasta, cuando } = n.carta, hoy = todayISO();
            if (hasta) return hoy >= hasta;
            if (cuando?.tipo === 'examen') return (studies.subjects || []).some(s => (s.exams || []).some(x => x.id === cuando.id && parseFloat(String(x.grade ?? '').replace(',', '.')) >= 5));
            const e = entries.find(x => x.id === cuando?.id);
            if (cuando?.tipo === 'viaje') return !!e && !!(e.endDate || e.startDate) && (e.endDate || e.startDate) < hoy;
            return cuando?.tipo === 'objetivo' && e?.status === 'Completado';
        }
        function cartaTexto(n) {
            if (cartaLista(n)) return 'ya se puede abrir.';
            const { hasta, cuando } = n.carta;
            if (hasta) return `cerrada hasta el ${fechaEs(hasta, { day: 'numeric', month: 'long', year: 'numeric' })}.`;
            return `cerrada hasta ${{ examen: 'aprobar', viaje: 'que acabe', objetivo: 'completar' }[cuando?.tipo] || 'que pase'} «${cuando?.nombre || 'algo'}».`;
        }
        async function abrirCarta(id) {
            const n = notes.find(x => x.id === id);
            if (!cartaCerrada(n) || (!cartaLista(n) && !confirm('Aún no es el momento. ¿Abrirla de todas formas?'))) return;
            n.content = n.carta.texto || '';
            delete n.carta.texto;
            n.carta.abierta = new Date().toISOString();
            pintarNota(n);
            try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        function openNotaSuelta() {
            let note = notes.find(n => n.suelta && notaVacia(n));
            if (!note) {
                const ahora = new Date().toISOString();
                note = { id: 'note_' + Date.now(), suelta: true, date: '', content: '', createdAt: ahora, updatedAt: ahora };
                notes.push(note);
            }
            openReadNote(note.id, true);
        }

        async function eliminarNotaSuelta(id) {
            const i = notes.findIndex(n => n.id === id && n.suelta);
            if (i < 0) return;
            const [quitada] = notes.splice(i, 1);
            closeNoteDetail();
            showToastConDeshacer('Nota eliminada.', async () => { notes.push(quitada); render(); await saveData(); });
            try { await saveData(); } catch (e) { console.error('Error eliminando la nota:', e); showToast('No se pudo guardar en la nube', true); }
        }

        function renderNotes() {
            // Un repintado (sincronizar, por ejemplo) con el editor abierto no debe sacar de la nota.
            const editor = document.getElementById('note-content-input');
            const abierta = editor && notes.find(n => n.id === notaEditando);
            if (abierta) {
                enfocarNota(document.activeElement === editor ? [editor.selectionStart, editor.selectionEnd] : null);
                return renderNoteDetail(abierta);
            }
            const hoy = todayISO();
            const escritas = notes.filter(n => String(n.content || '').trim() || n.title);
            const notaHoy = notes.find(n => n.date === hoy && (String(n.content || '').trim() || n.title));
            const ahora = new Date();
            const mesClave = hoy.slice(0, 7);
            const diasMes = new Date(ahora.getFullYear(), ahora.getMonth() + 1, 0).getDate();
            const escritosMes = new Set(escritas.filter(n => (n.date || '').startsWith(mesClave)).map(n => n.date));
            const tira = Array.from({ length: diasMes }, (_, k) => {
                const iso = `${mesClave}-${String(k + 1).padStart(2, '0')}`;
                return `<span class="${escritosMes.has(iso) ? 'on' : ''} ${iso === hoy ? 'hoy' : ''} ${iso > hoy ? 'futuro' : ''}" title="${k + 1}"></span>`;
            }).join('');
            const q = stripAccents(notasFiltro.toLowerCase().trim());
            const lista = escritas
                .filter(n => !q || stripAccents(`${n.title || ''} ${n.content || ''}`.toLowerCase()).includes(q));
            const tarjeta = n => {
                const extracto = cartaCerrada(n) ? cartaTexto(n) : extractoNota(n.content);
                return `
                    <div class="note-card ${n.title ? '' : 'sin-titulo'} ${n.date === hoy ? 'note-card-hoy' : ''}" onclick="openReadNote('${n.id}')">
                        <div class="note-card-fecha">${notaCuando(n)}</div>
                        <div class="note-card-title">${n.title ? escapeHtml(n.title) : cartaCerrada(n) ? 'carta con llave.' : 'sin título.'}</div>
                        ${extracto ? `<div class="note-card-extracto">${escapeHtml(extracto)}</div>` : ''}
                    </div>`;
            };
            const enLista = new Set(lista), sueltas = notasSueltas().filter(n => enLista.has(n));
            let mesActual = '';
            const tarjetas = (sueltas.length ? `<div class="notas-mes">sueltas.</div>${sueltas.map(tarjeta).join('')}` : '') + lista.filter(n => !n.suelta).sort((a, b) => b.date.localeCompare(a.date)).map(n => {
                const mes = fechaEs(n.date, { month: 'long', year: 'numeric' }).replace(' de ', ' ');
                const cab = mes !== mesActual ? `<div class="notas-mes">${mes}.</div>` : '';
                mesActual = mes;
                return cab + tarjeta(n);
            }).join('');
            return `
            <div class="notas-vista">
                <div class="notas-cabecera">
                    <div>
                        <div class="notas-titulo">notas.</div>
                        <div class="notas-sub">${escritas.length} ${escritas.length === 1 ? 'nota escrita' : 'notas escritas'}, ${escritosMes.size} ${escritosMes.size === 1 ? 'día' : 'días'} este mes.</div>
                    </div>
                    <button class="btn-secondary notas-escribir" onclick="openNotaSuelta()">+ nota suelta.</button>
                    <button class="btn-modal-primary notas-escribir" onclick="openWriteNote()">${notaHoy ? 'seguir con la de hoy.' : 'escribir la de hoy.'}</button>
                </div>
                <div class="notas-tira" aria-label="Días con nota este mes">${tira}</div>
                ${!notaHoy ? `<button class="notas-hoy-vacia" onclick="openWriteNote()"><b>hoy todavía no has escrito.</b> Una frase basta: qué ha pasado, qué piensas, qué no quieres olvidar.</button>` : ''}
                ${escritas.length > 6 ? `<input class="modal-input notas-buscar" placeholder="buscar en tus notas..." value="${escapeHtml(notasFiltro)}" oninput="notasFiltro=this.value;const c=this.selectionStart;render();const i=document.querySelector('.notas-buscar');if(i){i.focus();i.setSelectionRange(c,c)}">` : ''}
                ${lista.length ? `<div class="notes-grid notas-rejilla">${tarjetas}</div>` : (escritas.length ? `<div class="finance-empty-line">Ninguna nota contiene "${escapeHtml(notasFiltro)}".</div>` : '')}
            </div>`;
        }

        function openWriteNote() {
            const today = todayISO();
            let note = notes.find(n => n.date === today);
            if (!note) {
                note = { id: 'note_' + Date.now(), date: today, content: '', createdAt: new Date().toISOString() };
                notes.push(note);
                saveData();
            }
            openReadNote(note.id, true);
        }

        // Una nota se lee o se edita, nunca las dos cosas a la vez. Lo tecleado se
        // guarda solo por si se cierra la app; "cancelar." vuelve a como estaba al entrar.
        let notaEditando = null;
        let notaOriginal = null;

        function openReadNote(id, editar) {
            const note = notes.find(n => n.id === id);
            if (!note) return;
            window.openNoteId = id;
            notaEditando = null;
            if (notaEditable(note) && (editar || !String(note.content || '').trim())) empezarEdicionNota(note);
            // En el móvil, #content está oculto: la nota se abre dentro de la
            // página de Notas del móvil (renderMobileNotes la enseña).
            if (mobileStandaloneActive && currentView !== 'notes') aplicarSwitchView('notes');
            pintarNota(note);
            if (mobileStandaloneActive) document.getElementById('mobile-shell')?.scrollTo(0, 0);
        }

        function empezarEdicionNota(note) {
            notaEditando = note.id;
            notaOriginal = { content: note.content || '', title: note.title };
        }

        function pintarNota(note) {
            if (mobileStandaloneActive) renderMobileShell();
            else document.getElementById('content').innerHTML = renderNoteDetail(note);
            enfocarNota();
        }

        function enfocarNota(seleccion) {
            requestAnimationFrame(() => {
                const titulo = document.querySelector('textarea.note-titulo-input');
                if (titulo) autoResizeNote(titulo);
                const editor = document.getElementById('note-content-input');
                if (!editor) return;
                autoResizeNote(editor);
                if (seleccion) { editor.focus(); editor.setSelectionRange(...seleccion); return; }
                if (typeof enfocarSiTeclado === 'function') enfocarSiTeclado(() => {
                    editor.setSelectionRange(editor.value.length, editor.value.length);
                    return editor;
                });
            });
        }

        function editarNota(id) {
            const note = notes.find(n => n.id === id);
            if (!notaEditable(note)) return;
            empezarEdicionNota(note);
            pintarNota(note);
        }

        async function guardarNota() {
            const note = notes.find(n => n.id === notaEditando);
            if (!note) return;
            clearTimeout(noteSaveTimer);
            clearTimeout(noteTitleTimer);
            notaEditando = null;
            if (String(note.content || '').trim() || note.title) pintarNota(note);
            else closeNoteDetail();
            try { await saveData(); } catch (e) { console.error('Error guardando nota:', e); showToast('No se pudo guardar en la nube', true); }
        }

        async function cancelarNota() {
            const note = notes.find(n => n.id === notaEditando);
            if (!note) return;
            const cambiada = (note.content || '') !== notaOriginal.content || note.title !== notaOriginal.title;
            if (cambiada && !confirm('¿Descartar los cambios de esta nota?')) return;
            clearTimeout(noteSaveTimer);
            clearTimeout(noteTitleTimer);
            note.content = notaOriginal.content;
            note.title = notaOriginal.title;
            notaEditando = null;
            if (notaOriginal.content.trim() || note.title) pintarNota(note);
            else closeNoteDetail();
            if (!cambiada) return;
            try { await saveData(); } catch (e) { console.error('Error guardando nota:', e); showToast('No se pudo guardar en la nube', true); }
        }

        function renderNoteDetail(note) {
            const deHoy = notaEditable(note);
            const editando = deHoy && notaEditando === note.id;
            const content = note.content || '';
            const titulo = `<textarea class="note-titulo-input" id="note-title-input" rows="1" placeholder="título de la nota." maxlength="120" oninput="autoSaveNoteTitle('${note.id}', this.value);autoResizeNote(this)" onkeydown="if(event.key==='Enter'){event.preventDefault();this.blur();}">${escapeHtml(note.title || '')}</textarea>`;
            if (cartaCerrada(note)) return `
                <div class="note-detail note-detail-wide">
                    <div class="note-barra" style="display:flex;justify-content:space-between;gap:10px;margin-bottom:16px">
                        <button class="btn-secondary" style="width:auto;margin:0" onclick="closeNoteDetail()"><i class='ico ico-izq' aria-hidden='true'></i> notas.</button>
                        ${cartaLista(note) ? `<button class="btn-modal-primary" style="width:auto;margin:0" onclick="abrirCarta('${jsAttr(note.id)}')">abrir.</button>` : ''}
                    </div>
                    <div class="note-detail-fecha">carta con llave.</div>
                    <div class="note-titulo-input note-titulo-vista">${note.title ? escapeHtml(note.title) : 'sin título.'}</div>
                    <div class="note-readonly">${escapeHtml(cartaTexto(note))} La cerraste el ${formatNoteFecha(isoLocal(new Date(note.carta.cerrada || Date.now())))}.</div>
                    <div class="note-detail-hint">No es un cifrado: solo no se enseña hasta entonces. El texto sigue en tus datos y en tu copia de seguridad.</div>
                    ${cartaLista(note) ? '' : `<button class="pl-enlace nota-eliminar" onclick="abrirCarta('${jsAttr(note.id)}')">abrir antes de tiempo.</button>`}
                    <button class="pl-enlace nota-eliminar" onclick="eliminarNotaSuelta('${jsAttr(note.id)}')">eliminar esta carta.</button>
                </div>`;
            const texto = `<div class="note-readonly">${content ? linkifyText(content) : '<span style="color:var(--text-muted)">(Nota vacía)</span>'}</div>`;

            return `
                <div class="note-detail note-detail-wide">
                    <div class="note-barra" style="display:flex;justify-content:space-between;gap:10px;margin-bottom:16px">
                        ${editando ? `
                            <button class="btn-secondary" style="width:auto;margin:0" onclick="cancelarNota()">cancelar.</button>
                            <button class="btn-modal-primary" style="width:auto;margin:0" onclick="guardarNota()">guardar.</button>
                        ` : `
                            <button class="btn-secondary" style="width:auto;margin:0" onclick="closeNoteDetail()"><i class='ico ico-izq' aria-hidden='true'></i> notas.</button>
                            ${deHoy ? `<button class="btn-modal-primary" style="width:auto;margin:0" onclick="editarNota('${note.id}')">editar.</button>` : ''}
                        `}
                    </div>
                    <div class="note-detail-fecha">${note.suelta ? 'nota suelta.' : `${deHoy ? 'hoy, ' : ''}${formatNoteFecha(note.date, true)}`}</div>
                    ${deHoy && !editando ? `<div class="note-titulo-input note-titulo-vista">${note.title ? escapeHtml(note.title) : 'sin título.'}</div>` : titulo}
                    ${editando ? `
                        <textarea id="note-content-input" class="note-textarea" placeholder="${note.suelta ? 'Escribe lo que quieras guardar...' : 'Escribe tu nota del día...'}" oninput="autoSaveNote('${note.id}', this.value);autoResizeNote(this)" onkeydown="if((event.ctrlKey||event.metaKey)&&event.key==='Enter'){event.preventDefault();guardarNota();}">${escapeHtml(content)}</textarea>
                        <div class="note-detail-hint">${note.suelta ? 'Esta nota no es de ningún día: puedes cambiarla cuando quieras.' : 'Solo se puede editar hoy.'} Escribe [[Título exacto]] o /palabra para enlazar.</div>
                    ` : `
                        ${texto}
                        ${note.suelta && content.trim() ? `<button class="pl-enlace nota-eliminar" onclick="openCartaLlave('${note.id}')">cerrar con llave.</button>` : ''}
                        ${note.suelta ? `<button class="pl-enlace nota-eliminar" onclick="eliminarNotaSuelta('${note.id}')">eliminar esta nota.</button>` : ''}
                        ${deHoy ? '' : `<div class="note-detail-hint">Escrita el ${formatNoteFecha(note.date)}: el texto ya no se cambia, el título sí.</div>`}
                    `}
                </div>`;
        }

        function closeNoteDetail() {
            const abierta = window.openNoteId;
            notes = notes.filter(n => !(n.id === abierta && n.suelta && notaVacia(n)));
            window.openNoteId = null;
            notaEditando = null;
            if (mobileStandaloneActive) renderMobileShell();
            else document.getElementById('content').innerHTML = renderNotes();
        }

        let noteSaveTimer;

        function autoSaveNote(id, value) {
            const note = notes.find(n => n.id === id);
            if (!notaEditable(note)) return;
            note.content = value;
            if (note.suelta) note.updatedAt = new Date().toISOString();
            clearTimeout(noteSaveTimer);
            noteSaveTimer = setTimeout(async () => {
                try { await saveData(); } catch (e) { console.error('Error guardando nota:', e); }
            }, 800);
        }

        // El título se puede poner o cambiar en cualquier nota, también en
        // las de días pasados: solo sirve para encontrarlas, no cambia lo
        // que se escribió ese día.
        let noteTitleTimer;
        function autoSaveNoteTitle(id, value) {
            const note = notes.find(n => n.id === id);
            if (!note) return;
            note.title = value.trim() || undefined;
            if (note.suelta) note.updatedAt = new Date().toISOString();
            clearTimeout(noteTitleTimer);
            noteTitleTimer = setTimeout(async () => {
                try { await saveData(); } catch (e) { console.error('Error guardando el título:', e); }
            }, 800);
        }

        function autoResizeNote(el) {
            if (!el) return;
            el.style.height = 'auto';
            el.style.height = el.scrollHeight + 'px';
        }

        // ============================================================
        //  RENDER: GOALS
        // ============================================================
        function goalNumber(v) {
            return Number(v || 0).toLocaleString('es-ES', { maximumFractionDigits: 2 });
        }

        function goalProgressPct(e) {
            if (e.goalType !== 'numeric') return null;
            const target = Number(e.targetValue) || 0;
            if (target <= 0) return null;
            return Math.max(0, Math.min(100, Math.round((Number(e.currentValue) || 0) / target * 100)));
        }

        let goalViewMode = 'list';
        function setGoalViewMode(mode) { goalViewMode = mode; render(); }

        function renderGoals() {
            const goals = entries.filter(e => e.type === 'goal');
            const groups = [
                { key: 'short', label: 'Corto plazo' },
                { key: 'medium', label: 'Medio plazo' },
                { key: 'long', label: 'Largo plazo' }
            ];

            if (!goals.length) {
                return `
                    <div class="empty-state">

                        <div class="empty-title">ningún objetivo todavía.</div>
                        <div class="empty-sub"><span class="solo-escritorio">Pulsa el botón + y selecciona "Objetivo"</span><span class="solo-movil">Añade el primero con el botón de arriba.</span></div>
                    </div>`;
            }

            const thisYear = String(new Date().getFullYear());
            const activeCount = goals.filter(g => g.status !== 'Completado').length;
            const completedThisYear = goals.filter(g => g.status === 'Completado' && (g.date || '').startsWith(thisYear)).length;

            let html = `<div class="con-metas ${goalViewMode === 'list' ? 'en-lista' : ''}" style="max-width:980px">
                <div class="culture-tabs" style="margin-bottom:18px">
                    <button class="culture-tab ${goalViewMode === 'list' ? 'active' : ''}" onclick="setGoalViewMode('list')">lista.</button>
                    <button class="culture-tab ${goalViewMode === 'kanban' ? 'active' : ''}" onclick="setGoalViewMode('kanban')">tablero.</button>
                    <button class="culture-tab ${goalViewMode === 'metodo' ? 'active' : ''}" onclick="setGoalViewMode('metodo')">método.</button>
                </div>
                <div class="goals-summary">
                    <div><strong>${activeCount}</strong><span>activos</span></div>
                    <div><strong>${completedThisYear}</strong><span>completados en ${thisYear}</span></div>
                    <div><strong>${goals.length}</strong><span>en total</span></div>
                </div>`;

            if (goalViewMode === 'metodo') {
                if (typeof renderMetodo === 'function') html += renderMetodo();
                html += `</div>`;
                return html;
            }

            if (goalViewMode === 'kanban') {
                html += renderGoalsKanban(goals);
                html += `</div>`;
                return html;
            }

            groups.forEach(g => {
                const items = goals.filter(e => e.term === g.key);
                if (!items.length) return;

                html += `
                    <div style="margin-bottom:24px">
                        <div class="modal-label" style="margin-bottom:8px">${g.label}</div>`;

                items.forEach(e => {
                    const cat = categories.find(c => c.id === e.categoryId);
                    const color = cat?.color || 'var(--text-secondary)';
                    const statusClass = e.status === 'Completado' ? 'badge-done' :
                        e.status === 'En progreso' ? 'badge-progress' : 'badge-pending';
                    const tags = (e.tags || []).map(t => `<span class="badge badge-default">${escapeHtml(t)}</span>`)
                        .join(' ');
                    const pct = goalProgressPct(e);
                    const milestones = e.milestones || [];
                    const msDone = milestones.filter(m => m.done).length;

                    html += `
                        <div class="entry-item" style="align-items:flex-start" data-open-entry="${e.id}">
                            <div class="entry-color-dot" style="background:${colorTema(color)};margin-top:6px"></div>
                            <div class="entry-info">
                                <div class="entry-title">${escapeHtml(e.title)}</div>
                                <div class="entry-meta">${tags} ${e.notes ? ', ' + linkifyText(e.notes) : ''}</div>
                                ${pct !== null ? `
                                    <div class="progress-bar-bg" style="margin-top:8px;max-width:260px"><div class="progress-bar-fill" style="width:${pct}%;background:var(--c-2563eb)"></div></div>
                                    <div style="font-size:11px;color:var(--text-secondary);margin-top:3px">${goalNumber(e.currentValue)} / ${goalNumber(e.targetValue)} ${escapeHtml(e.unit || '')}, ${pct}%</div>
                                ` : ''}
                                ${milestones.length ? `<div style="font-size:11px;color:var(--text-secondary);margin-top:4px">${msDone}/${milestones.length} hitos</div>` : ''}
                                ${e.mandala?.pilares?.some(p => p.texto) || e.kaizenHabitId ? `<div class="objetivo-metodo-marcas">${e.mandala?.pilares?.some(p => p.texto) ? '<span>mandala.</span>' : ''}${e.kaizenHabitId ? '<span>kaizen.</span>' : ''}</div>` : ''}
                            </div>
                            <span class="badge ${statusClass}">${e.status}</span>
                            <div class="entry-actions">
                                <button class="delete" onclick="event.stopPropagation();deleteEntry('${e.id}')"><i class='ico ico-x' aria-hidden=true></i></button>
                            </div>
                        </div>`;
                });

                html += `</div>`;
            });

            html += `</div>`;
            return html;
        }

        function renderGoalsKanban(goals) {
            const columns = ['Pendiente', 'En progreso', 'Completado'];
            return `<div class="kanban-board" id="goals-kanban-board">
                ${columns.map(col => {
                    const items = goals.filter(g => (g.status || 'Pendiente') === col);
                    return `
                    <div class="kanban-column" ondragover="event.preventDefault()" ondrop="goalColumnDrop(event,'${col}')">
                        <div class="kanban-column-head">${col} <span>${items.length}</span></div>
                        ${items.map(g => {
                            const cat = categories.find(c => c.id === g.categoryId);
                            const color = cat?.color || 'var(--text-secondary)';
                            const pct = goalProgressPct(g);
                            return `
                            <div class="kanban-card" draggable="true" ondragstart="event.dataTransfer.setData('text/plain','${g.id}')" data-open-entry="${g.id}" data-color="${color}" style="--c:${color}">
                                <div class="kanban-card-title">${escapeHtml(g.title)}</div>
                                ${pct !== null ? `<div class="progress-bar-bg" style="margin-top:8px"><div class="progress-bar-fill" style="width:${pct}%;background:var(--c-2563eb)"></div></div>` : ''}
                            </div>`;
                        }).join('')}
                    </div>`;
                }).join('')}
            </div>`;
        }

        async function goalColumnDrop(event, status) {
            event.preventDefault();
            const id = event.dataTransfer.getData('text/plain');
            const g = entries.find(e => e.id === id && e.type === 'goal');
            if (!g || (g.status || 'Pendiente') === status) return;
            g.status = status;
            const board = document.getElementById('goals-kanban-board');
            if (board) board.outerHTML = renderGoalsKanban(entries.filter(e => e.type === 'goal'));
            else render();
            try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

