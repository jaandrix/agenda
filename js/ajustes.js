        // ============================================================
        //  RENDER: SETTINGS
        // ============================================================
        function tagMapFromEntries() {
            const tagMap = {};
            entries.forEach(e => (e.tags || []).forEach(t => {
                if (!tagMap[t]) tagMap[t] = [];
                tagMap[t].push(e);
            }));
            return tagMap;
        }

        function renderTagsCloudList() {
            const tagMap = tagMapFromEntries();
            const tagList = Object.keys(tagMap);
            const q = (window._tagFilter || '').trim().toLowerCase();
            const filteredMap = {};
            tagList.forEach(t => { if (!q || t.toLowerCase().includes(q)) filteredMap[t] = tagMap[t]; });
            if (!Object.keys(filteredMap).length) return `<div class="finance-empty-line">Sin etiquetas que coincidan con "${escapeHtml(window._tagFilter || '')}"</div>`;
            const tree = buildTagTree(filteredMap);
            const roots = Object.values(tree).map(n => ({ n, items: entriesForTagPrefix(n.path) })).sort((a, b) => b.items.length - a.items.length || a.n.name.localeCompare(b.n.name));
            const max = Math.max(...roots.map(r => r.items.length));
            return `<div class="etiquetas-rejilla">${roots.map(({ n, items }) => {
                const pathEsc = jsAttr(n.path);
                const hijos = Object.values(n.children).sort((a, b) => a.name.localeCompare(b.name));
                return `
                <div class="etiqueta-tarjeta" onclick="window._selectedTag='${pathEsc}';render()">
                    <div class="etiqueta-tarjeta-top"><span class="etiqueta-tarjeta-nombre">#${escapeHtml(n.name)}</span><span class="etiqueta-tarjeta-n">${items.length}</span></div>
                    <div class="etiqueta-tarjeta-barra"><span style="width:${Math.max(6, items.length / max * 100)}%"></span></div>
                    <div class="etiqueta-tarjeta-tipos">${desgloseTipos(items)}</div>
                    ${hijos.length ? `<div class="etiqueta-tarjeta-hijos">${hijos.map(h => `<button onclick="event.stopPropagation();window._selectedTag='${jsAttr(h.path)}';render()">/${escapeHtml(h.name)}</button>`).join('')}</div>` : ''}
                </div>`;
            }).join('')}</div>`;
        }

        function filterTagsView(value) {
            window._tagFilter = value;
            const list = document.getElementById('tags-cloud-list');
            if (list) list.innerHTML = renderTagsCloudList();
        }

        async function renameTag(oldTag) {
            const next = prompt('Nuevo nombre para la etiqueta', oldTag);
            if (next === null) return;
            const clean = next.trim();
            if (!clean || clean === oldTag) return;
            entries.forEach(e => {
                if (Array.isArray(e.tags) && e.tags.includes(oldTag)) {
                    e.tags = [...new Set(e.tags.map(t => t === oldTag ? clean : t))];
                }
            });
            window._selectedTag = clean;
            render();
            try { await saveData(); showToast('Etiqueta renombrada'); }
            catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        async function deleteTagEverywhere(tag) {
            entries.forEach(e => { if (Array.isArray(e.tags)) e.tags = e.tags.filter(t => t !== tag); });
            window._selectedTag = null;
            render();
            try { await saveData(); }
            catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        function buildTagTree(tagMap) {
            const root = {};
            Object.keys(tagMap).forEach(tag => {
                const parts = tag.split('/').map(p => p.trim()).filter(Boolean);
                if (!parts.length) return;
                let node = root;
                let path = '';
                parts.forEach((part, i) => {
                    path = path ? path + '/' + part : part;
                    if (!node[part]) node[part] = { name: part, path, children: {}, count: 0 };
                    if (i === parts.length - 1) node[part].count += tagMap[tag].length;
                    node = node[part].children;
                });
            });
            return root;
        }

        function entriesForTagPrefix(prefix) {
            return entries.filter(e => (e.tags || []).some(t => t === prefix || String(t).startsWith(prefix + '/')));
        }

        const TIPO_PLURAL = { book: 'libros', movie: 'películas', series: 'series', game: 'videojuegos', travel: 'viajes', work: 'empleos', project: 'proyectos', event: 'eventos', place: 'lugares', document: 'documentos', goal: 'objetivos', birthday: 'cumpleaños', subscription: 'suscripciones', fixed_expense: 'gastos fijos' };

        function desgloseTipos(lista) {
            const n = {};
            lista.forEach(e => { n[e.type] = (n[e.type] || 0) + 1; });
            return Object.entries(n).sort((a, b) => b[1] - a[1]).map(([t, c]) => `${c} ${c === 1 ? (TYPE_LABELS[t] || t).toLowerCase() : (TIPO_PLURAL[t] || t)}`).join(', ');
        }

        function renderTagsView() {
            const tagMap = tagMapFromEntries();
            const tagList = Object.keys(tagMap);

            if (!tagList.length) {
                return `<div class="etiquetas-vista">
                    <div class="etiquetas-titulo">etiquetas.</div>
                    <div class="etiquetas-vacio">Todavía no has etiquetado nada. Al crear o editar cualquier entrada (un libro, un viaje, un evento...) escribe etiquetas en su campo "Etiquetas" y aquí podrás ver juntas todas las que comparten una.</div>
                </div>`;
            }

            if (window._selectedTag) {
                const tag = window._selectedTag;
                const items = entriesForTagPrefix(tag);
                const tagEsc = jsAttr(tag);
                const porTipo = {};
                items.forEach(e => { (porTipo[e.type] = porTipo[e.type] || []).push(e); });
                const hayConexion = items.length > 0;
                return `
                <div class="etiquetas-vista">
                    <button class="etiquetas-volver" onclick="window._selectedTag=null;render()"><i class="ico ico-izq" aria-hidden="true"></i> etiquetas.</button>
                    <div class="etiqueta-cabecera">
                        <div>
                            <div class="etiqueta-nombre">#${escapeHtml(tag)}</div>
                            <div class="etiquetas-sub">${items.length} ${items.length === 1 ? 'entrada' : 'entradas'}, ${desgloseTipos(items)}</div>
                        </div>
                        <div class="etiqueta-acciones">
                            ${hayConexion ? `<button class="finance-oneoff-btn" onclick="cargarBajoDemanda('conexiones').then(()=>{conexionSeleccionada='etiqueta:${tagEsc}';conexionAnimar=true;switchView('graph')})">ver conexiones.</button>` : ''}
                            <button class="finance-oneoff-btn" onclick="renameTag('${tagEsc}')">renombrar.</button>
                            <button class="finance-oneoff-btn etiqueta-borrar" onclick="deleteTagEverywhere('${tagEsc}')">eliminar.</button>
                        </div>
                    </div>
                    ${Object.entries(porTipo).map(([tipo, lista]) => `
                        <div class="etiqueta-grupo-titulo">${TIPO_PLURAL[tipo] || tipo}. <span>${lista.length}</span></div>
                        <div class="etiqueta-lista">${lista.map(e => `
                            <div class="etiqueta-fila" data-open-entry="${e.id}">
                                <span class="etiqueta-fila-titulo">${escapeHtml(e.title || '')}</span>
                                ${(e.tags || []).filter(t => t !== tag).length ? `<span class="etiqueta-fila-otras">${(e.tags || []).filter(t => t !== tag).slice(0, 3).map(t => '#' + escapeHtml(t)).join(' ')}</span>` : ''}
                                <button class="etiqueta-quitar" title="Quitar #${escapeHtml(tag)} de esta entrada" onclick="event.stopPropagation();quitarEtiquetaDeEntrada('${e.id}','${tagEsc}')"><i class='ico ico-x' aria-hidden=true></i></button>
                            </div>`).join('')}
                        </div>`).join('')}
                </div>`;
            }

            const etiquetadas = new Set(Object.values(tagMap).flat().map(e => e.id)).size;
            return `
            <div class="etiquetas-vista">
                <div class="etiquetas-cabecera">
                    <div>
                        <div class="etiquetas-titulo">etiquetas.</div>
                        <div class="etiquetas-sub">${tagList.length} ${tagList.length === 1 ? 'etiqueta' : 'etiquetas'} en ${etiquetadas} ${etiquetadas === 1 ? 'entrada' : 'entradas'}. Usa padre/hijo (p. ej. "viaje/japón") para agruparlas.</div>
                    </div>
                    <input class="modal-input etiquetas-buscar" aria-label="buscar etiqueta" placeholder="buscar etiqueta..." value="${escapeHtml(window._tagFilter || '')}" oninput="filterTagsView(this.value)">
                </div>
                <div id="tags-cloud-list">${renderTagsCloudList()}</div>
            </div>`;
        }

        async function quitarEtiquetaDeEntrada(id, tag) {
            const e = entries.find(x => x.id === id);
            if (!e) return;
            e.tags = (e.tags || []).filter(t => t !== tag);
            filteredEntries = [...entries];
            if (!entriesForTagPrefix(tag).length) window._selectedTag = null;
            render();
            showToast(`#${tag} quitada`);
            try { await saveData(); } catch (err) { console.error(err); showToast('No se pudo guardar en la nube', true); }
        }

        // ============================================================
        //  SUGERENCIAS
        // ============================================================
        function renderSuggestions() {
            return `
                <div style="max-width:600px">
                    <div class="chart-container" style="margin-bottom:16px">
                        <div class="chart-title">¿qué le falta a bitácora?</div>
                        <div style="font-size:12px;color:var(--text-secondary);margin:8px 0 14px">Algo que eches en falta, algo que cambiarías o algo que no funciona. Lo leemos todo, una a una.</div>
                        <textarea id="suggestion-text" class="modal-input" rows="4" aria-label="tu sugerencia" placeholder="Escribe aquí..."></textarea>
                        <button class="btn-modal-primary" style="width:auto" onclick="submitSuggestion()">enviar.</button>
                    </div>
                    <div class="chart-container" id="my-suggestions-section" style="display:none">
                        <div class="chart-title">Tus sugerencias anteriores</div>
                        <div id="my-suggestions-list" style="margin-top:8px"></div>
                    </div>
                </div>`;
        }

        async function submitSuggestion() {
            const textarea = document.getElementById('suggestion-text');
            const texto = textarea?.value.trim();
            if (!texto) { showToast('Escribe algo antes de enviar', true); return; }
            try {
                const { data: { user } } = await sb.auth.getUser();
                const { error } = await sb.from('sugerencias').insert({ user_id: user.id, texto });
                if (error) throw error;
                textarea.value = '';
                showToast('Sugerencia enviada, ¡gracias!');
                loadMySuggestions();
            } catch (e) {
                console.error('Error enviando sugerencia:', e);
                showToast('No se pudo enviar la sugerencia', true);
            }
        }

        async function loadMySuggestions() {
            const section = document.getElementById('my-suggestions-section');
            const list = document.getElementById('my-suggestions-list');
            if (!section || !list) return;
            const { data: { user } } = await sb.auth.getUser();
            const { data } = await sb.from('sugerencias').select('*').eq('user_id', user.id).order('creado_en', { ascending: false });
            if (!data || !data.length) { section.style.display = 'none'; return; }
            section.style.display = '';
            list.innerHTML = data.map(s => `
                <div style="padding:9px 0;border-bottom:1px solid var(--border)">
                    <div style="font-size:12.5px;color:var(--text-primary);white-space:pre-line">${escapeHtml(s.texto)}</div>
                    <div style="font-size:10.5px;color:var(--text-secondary);margin-top:4px">${new Date(s.creado_en).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}</div>
                </div>
            `).join('');
        }

        // ============================================================
        //  NOTIFICACIONES PUSH
        //  Web Push estándar (funciona en PWA — iOS 16.4+, Android, escritorio
        //  — y dentro de la app nativa, porque ambas cargan esta misma web).
        //  La clave pública VAPID es pública por diseño, no es un secreto.
        //  El envío real lo hace la función de Supabase "send-push" con la
        //  clave privada correspondiente guardada como secreto.
        // ============================================================
        const BITACORA_VAPID_PUBLIC_KEY = 'BG0bTxTamqFW-3hdbkN5gGFV52wc9iA8Nuig-pMwXQmWG1ErG-kdwO44qXm0XWCSEyZ4qJma50aVTK_EN-Hs62c';

        function urlBase64ToUint8Array(base64String) {
            const padding = '='.repeat((4 - base64String.length % 4) % 4);
            const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
            const rawData = atob(base64);
            const output = new Uint8Array(rawData.length);
            for (let i = 0; i < rawData.length; i++) output[i] = rawData.charCodeAt(i);
            return output;
        }

        // serviceWorker.ready no termina nunca si el service worker no llegó
        // a registrarse (Ajustes se quedaba en "Cargando..." para siempre):
        // se espera un poco, se intenta registrar aquí mismo y, si tampoco,
        // se da por no disponible en vez de esperar indefinidamente.
        async function serviceWorkerListo() {
            const esperar = ms => Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(() => r(null), ms))]);
            let reg = await esperar(4000);
            if (reg) return reg;
            try { await navigator.serviceWorker.register('service-worker.js', { updateViaCache: 'none' }); } catch (e) { console.error(e); return null; }
            return esperar(6000);
        }

        async function pushNotificationsStatus() {
            if (equipoAjeno()) return 'ajeno';
            if (!('serviceWorker' in navigator) || !('PushManager' in window)) return 'unsupported';
            if (typeof Notification === 'undefined') return 'unsupported';
            if (Notification.permission === 'denied') return 'denied';
            try {
                const reg = await serviceWorkerListo();
                if (!reg) return 'sin-sw';
                const sub = await reg.pushManager.getSubscription();
                return sub ? 'enabled' : 'disabled';
            } catch (e) { return 'unsupported'; }
        }

        async function enablePushNotifications(permisoPedido) {
            if (equipoAjeno()) { showToast('En un ordenador que no es tuyo no se activan los avisos', true); return false; }
            if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
                showToast('Este navegador no soporta notificaciones push', true);
                return false;
            }
            try {
                const permission = await (permisoPedido || Notification.requestPermission());
                if (permission !== 'granted') {
                    showToast(permission === 'denied' ? 'Permiso denegado: actívalo en Ajustes del iPhone → Notificaciones → Bitácora' : 'No se han activado las notificaciones', true);
                    return false;
                }
                const reg = await serviceWorkerListo();
                if (!reg) { showToast('No se pudo preparar el servicio de notificaciones', true); return false; }
                let sub = await reg.pushManager.getSubscription();
                if (!sub) {
                    sub = await reg.pushManager.subscribe({
                        userVisibleOnly: true,
                        applicationServerKey: urlBase64ToUint8Array(BITACORA_VAPID_PUBLIC_KEY)
                    });
                }
                const { data: { user } } = await sb.auth.getUser();
                if (!user) return false;
                const { error } = await sb.from('push_subscriptions').upsert({
                    user_id: user.id,
                    endpoint: sub.endpoint,
                    subscription: sub.toJSON(),
                    updated_at: new Date().toISOString()
                }, { onConflict: 'endpoint' });
                if (error) throw error;
                showToast('Notificaciones activadas');
                return true;
            } catch (e) {
                console.error('enablePushNotifications', e);
                showToast('No se pudieron activar las notificaciones', true);
                return false;
            }
        }

        async function disablePushNotifications() {
            try {
                const reg = await serviceWorkerListo();
                if (!reg) return false;
                const sub = await reg.pushManager.getSubscription();
                if (sub) {
                    try { await sb.from('push_subscriptions').delete().eq('endpoint', sub.endpoint); } catch (e) { console.error(e); }
                    await sub.unsubscribe();
                }
                showToast('Notificaciones desactivadas');
            } catch (e) {
                console.error('disablePushNotifications', e);
                showToast('No se pudieron desactivar', true);
            }
        }

        // iOS solo enseña el aviso de permiso si se pide dentro del propio
        // toque: antes se consultaba primero el estado (asíncrono, espera al
        // service worker) y cuando llegaba la petición iOS ya no la daba por
        // parte del gesto y la rechazaba sin preguntar ("No se han activado
        // las notificaciones"). Se decide con el estado ya pintado y el
        // permiso se pide lo primero, sin nada que esperar delante.
        let pushEstadoActual = null;
        function togglePushNotifications() {
            if (pushEstadoActual === 'enabled') {
                disablePushNotifications().then(loadSettingsPushInfo);
                return;
            }
            const permiso = typeof Notification !== 'undefined' ? Notification.requestPermission() : Promise.resolve('denied');
            enablePushNotifications(permiso).then(loadSettingsPushInfo);
        }

        // Tipos de la función avisos-diarios, en el mismo orden de
        // importancia con el que se envían (como mucho 3 al día).
        const AVISOS_AUTOMATICOS = [
            { tipo: 'eventos', titulo: 'eventos.', texto: 'Una hora antes de cada evento con hora. Para silenciar uno concreto, ábrelo y pulsa "silenciar.".' },
            { tipo: 'aportaciones', titulo: 'cargos vigilados.', texto: 'Una suscripción o gasto fijo con "avisarme si no aparece en el banco" que no ha llegado 3 días después de su día de cargo.' },
            { tipo: 'cobros', titulo: 'cobros que llegan.', texto: 'Las suscripciones y gastos fijos en los que elegiste "avisarme antes del cobro", con los días que pusiste.' },
            { tipo: 'estudios', titulo: 'exámenes y entregas.', texto: 'Los exámenes y entregas de hoy, y los exámenes de mañana.' },
            { tipo: 'documentos', titulo: 'documentos que caducan.', texto: 'Fichas de Documentos a 30 días, 7 días, un día y el mismo día de su caducidad.' },
            { tipo: 'pedidos', titulo: 'envíos.', texto: 'Cuando un pedido con seguimiento automático cambia de estado (enviado, en reparto, listo para recoger, entregado).' },
            { tipo: 'reembolsos', titulo: 'reembolsos atascados.', texto: 'Un ingreso que lleva más de 7 días pendiente en el banco.' },
            { tipo: 'cumpleanos', titulo: 'cumpleaños.', texto: 'Los cumpleaños de hoy y de mañana.' },
            { tipo: 'ritmo', titulo: 'ritmo de gasto.', texto: 'Cuando el gasto del día a día va bastante por encima de lo normal en ti. Como mucho dos veces al mes.' },
            { tipo: 'bandeja', titulo: 'bandeja ia.', texto: 'Cambios de Claude que llevan más de un día esperando tu validación.' },
            { tipo: 'semana', titulo: 'tu semana.', texto: 'El domingo a las 20:00, lo que viene en la semana: eventos, exámenes y entregas, cumpleaños y cargos.' },
            { tipo: 'volver', titulo: 'si llevas días sin entrar.', texto: 'Tras 4 días sin abrir Bitácora, un aviso con algo tuyo (lo que tienes mañana, un cumpleaños...). Como mucho uno por semana.' },
            { tipo: 'regalos', titulo: 'regalos de cumpleaños.', texto: 'Una semana antes de cada cumpleaños, la tarea «pensar regalo» en tareas pendientes.' },
        ];

        function renderAvisosAutomaticosLista() {
            return AVISOS_AUTOMATICOS.map(a => {
                const on = preferenciasAvisos[a.tipo] !== false;
                return `
                <div class="avisos-tipo">
                    <div class="avisos-tipo-texto">
                        <div class="avisos-tipo-titulo">${a.titulo}</div>
                        <div class="avisos-tipo-desc">${a.texto}</div>
                    </div>
                    <button class="finance-pro-switch ${on ? 'on' : ''}" role="switch" aria-checked="${on}" onclick="toggleAvisoAutomatico('${a.tipo}')" aria-label="${a.titulo}" title="${on ? 'Desactivar' : 'Activar'}">
                        <span class="finance-pro-switch-knob"></span>
                    </button>
                </div>`;
            }).join('');
        }

        function openAvisosAutomaticos() {
            showModal(`
                <div class="modal-title">avisos automáticos.</div>
                <div class="finance-modal-note" style="margin-bottom:10px">Una hora antes de cada evento con hora y, cada mañana a las 9:00, lo que toca ese día: como mucho 3 avisos del día y nunca dos veces lo mismo. Elige qué quieres recibir.</div>
                <div id="avisos-automaticos-lista">${renderAvisosAutomaticosLista()}</div>
            `);
        }

        // Apartado «avisos.» (10-12, petición de Alejandro): los cumpleaños, con su editor de siempre, y los avisos
        // automáticos en un solo sitio. La app del iPhone tiene el mismo (AvisosView.swift).
        function avisosProximoCumple(e, hoy) {
            const f = String(e.birthDate || e.date || '');
            if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) return null;
            const anio = Number(hoy.slice(0, 4));
            const este = `${anio}${f.slice(4)}`;
            return este >= hoy ? este : `${anio + 1}${f.slice(4)}`;
        }

        function renderAvisosApartado() {
            const hoy = todayISO();
            const cumples = entries.filter(e => e.type === 'birthday')
                .map(e => ({ e, proximo: avisosProximoCumple(e, hoy) })).filter(x => x.proximo)
                .sort((a, b) => a.proximo.localeCompare(b.proximo) || String(a.e.title).localeCompare(String(b.e.title)));
            const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
            const filas = cumples.map(({ e, proximo }) => {
                const dias = Math.round((new Date(proximo + 'T12:00:00') - new Date(hoy + 'T12:00:00')) / 86400000);
                const cuando = dias === 0 ? 'hoy' : dias === 1 ? 'mañana' : `en ${dias} días`;
                const f = String(e.birthDate || e.date);
                const edad = e.sinAnio ? '' : `, cumple ${Number(proximo.slice(0, 4)) - Number(f.slice(0, 4))}`;
                return `<button class="avisos-cumple ${dias <= 7 ? 'pronto' : ''}" onclick="openEditEntry('${jsAttr(e.id)}')">
                    <span class="avisos-cumple-nombre">${escapeHtml(e.title || e.firstName || 'sin nombre')}.</span>
                    <span class="avisos-cumple-fecha">${Number(f.slice(8))} de ${meses[Number(f.slice(5, 7)) - 1]}${edad}${e.sinAnio ? ', sin año' : ''}</span>
                    <span class="avisos-cumple-cuando">${cuando}</span>
                </button>`;
            }).join('');
            return `<div class="avisos-apartado">
                <div class="vista-cab"><div><div class="vista-cab-titulo">avisos.</div><div class="vista-cab-sub">Cumpleaños y lo que Bitácora te avisa.</div></div><div class="vista-cab-acciones"><button class="vista-btn" onclick="openNewEntry('birthday')">+ cumpleaños.</button></div></div>
                <section class="avisos-bloque avisos-para-ti"><h2 class="avisos-bloque-titulo">para ti.</h2><div id="avisos-para-ti">${renderNotifPanelHtml()}</div></section>
                <section class="avisos-bloque">
                    <h2 class="avisos-bloque-titulo">cumpleaños. <small>${cumples.length}</small></h2>
                    ${filas || '<div class="vista-vacio">aún no hay ninguno. con «+ cumpleaños.» los apuntas, también sin saber el año.</div>'}
                </section>
                <section class="avisos-bloque">
                    <h2 class="avisos-bloque-titulo">automáticos.</h2>
                    <div class="finance-modal-note">Una hora antes de cada evento con hora y, cada mañana a las 9:00, lo que toca ese día: como mucho 3 al día y nunca dos veces lo mismo. Valen para la web y para el iPhone; las notificaciones de este dispositivo se encienden en Ajustes.</div>
                    <div id="avisos-automaticos-lista">${renderAvisosAutomaticosLista()}</div>
                </section>
            </div>`;
        }

        async function toggleAvisoAutomatico(tipo) {
            if (preferenciasAvisos[tipo] === false) delete preferenciasAvisos[tipo];
            else preferenciasAvisos[tipo] = false;
            const lista = document.getElementById('avisos-automaticos-lista');
            if (lista) repintarConFoco(lista, renderAvisosAutomaticosLista());
            try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
            loadSettingsPushInfo();
        }

        function renderPushSettingsBody(status) {
            if (appEntorno.modo === 'ios-wrapper') return `<div style="font-size:12.5px;color:var(--text-secondary)">Dentro de la app, los avisos se encienden en «app del iphone.», justo encima.</div>`;
            if (status === 'unsupported') {
                const iosSinInstalar = /iPhone|iPad|iPod/.test(navigator.userAgent) && !appInstalada();
                return `<div style="font-size:12.5px;color:var(--text-secondary)">${iosSinInstalar ? 'En el iPhone, las notificaciones solo funcionan con Bitácora añadida a la pantalla de inicio: Compartir → «Añadir a pantalla de inicio», y ábrela desde ese icono.' : 'Este navegador no soporta notificaciones push.'}</div>`;
            }
            if (status === 'ajeno') return '<div style="font-size:12.5px;color:var(--text-secondary)">En un ordenador que no es tuyo no se pueden activar.</div>';
            if (status === 'denied') {
                const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
                return `<div style="font-size:12.5px;color:var(--text-secondary)">${ios ? 'Bloqueadas en el iPhone: ve a Ajustes del iPhone → Notificaciones → Bitácora y activa «Permitir notificaciones». Después vuelve aquí.' : 'Bloqueadas desde los ajustes del navegador/sistema: actívalas ahí para poder usarlas aquí.'}</div>`;
            }
            if (status === 'sin-sw') {
                return `<div style="font-size:12.5px;color:var(--text-secondary)">No se ha podido preparar el servicio de notificaciones. Cierra Bitácora del todo y vuelve a abrirla desde el icono de inicio.</div>`;
            }
            if (status === 'cargando') {
                return `<div style="font-size:12.5px;color:var(--text-secondary)">Cargando...</div>`;
            }
            const enabled = status === 'enabled';
            const apagados = AVISOS_AUTOMATICOS.filter(a => preferenciasAvisos[a.tipo] === false).length;
            return `
                <div style="display:flex;align-items:center;justify-content:space-between;gap:12px">
                    <div style="font-size:12.5px;color:var(--text-secondary)">${enabled ? 'Activadas en este dispositivo.' : 'Recibe avisos de Bitácora en este dispositivo.'}</div>
                    <button class="finance-pro-switch ${enabled ? 'on' : ''}" role="switch" aria-checked="${!!enabled}" onclick="togglePushNotifications()" title="${enabled ? 'Desactivar' : 'Activar'} notificaciones" aria-label="Notificaciones">
                        <span class="finance-pro-switch-knob"></span>
                    </button>
                </div>
                ${enabled ? `
                <div class="avisos-ajustes-fila">
                    <div>
                        <div class="avisos-ajustes-titulo">avisos automáticos.</div>
                        <div class="avisos-ajustes-sub">Antes de tus eventos y cada día a las 9:00. ${apagados ? `${AVISOS_AUTOMATICOS.length - apagados} de ${AVISOS_AUTOMATICOS.length} tipos activados.` : 'Todos los tipos activados.'}</div>
                    </div>
                    <button class="finance-oneoff-btn" onclick="openAvisosAutomaticos()">elegir.</button>
                </div>` : ''}`;
        }

        // En la PWA, Ajustes se pinta dos veces: en #content (escritorio,
        // oculto) y en el carrusel móvil, con los mismos ids. getElementById
        // devolvía el oculto y en el móvil "Notificaciones", "Suscripción" y
        // "Claude y ChatGPT" se quedaban en "Cargando..." sin interruptor.
        function cuerpoAjustes(id) {
            const todos = [...document.querySelectorAll(`[id="${id}"]`)];
            if (mobileStandaloneActive) {
                const movil = todos.find(el => el.closest('#mobile-shell'));
                if (movil) return movil;
            }
            return todos.find(el => el.offsetParent !== null) || todos[0] || null;
        }

        async function loadSettingsPushInfo() {
            const body = cuerpoAjustes('settings-push-body');
            if (!body) return;
            const status = await pushNotificationsStatus();
            pushEstadoActual = status;
            repintarConFoco(body, renderPushSettingsBody(status));
        }

        // Iconos sólidos de cada bloque de Ajustes (familia TARJETA BITACORA).
        const AJUSTES_ICONOS = {
            calendario: '<svg viewBox="0 0 100 100" fill="currentColor" fill-rule="evenodd"><path d="M24 8h12v10h28V8h12v10h6a10 10 0 0 1 10 10v54a10 10 0 0 1-10 10H18A10 10 0 0 1 8 82V28a10 10 0 0 1 10-10h6zM20 40v40h60V40z"/><path d="M50 46l14 14H56v14H44V60h-8z"/></svg>',
            amigos: '<svg viewBox="0 0 100 100" fill="currentColor"><circle cx="34" cy="34" r="16"/><circle cx="68" cy="40" r="13"/><path d="M6 86c0-17 13-30 28-30s28 13 28 30zM58 86c0-8-2-15-6-21 4-3 10-5 16-5 13 0 26 11 26 26z"/></svg>',
            suscripcion: '<svg viewBox="0 0 100 100" fill="currentColor" fill-rule="evenodd"><path d="M50 8a42 42 0 1 1 0 84 42 42 0 0 1 0-84zm0 20a22 22 0 1 0 0 44 22 22 0 0 0 0-44z"/></svg>',
            datos: '<svg viewBox="0 0 100 100" fill="currentColor"><path d="M30 8l24 26H38v28H22V34H6zM70 92L46 66h16V38h16v28h16z"/></svg>',
            conector: '<svg viewBox="0 0 100 100" fill="currentColor"><circle cx="24" cy="50" r="18"/><circle cx="76" cy="50" r="18"/><rect x="30" y="44" width="40" height="12" rx="6"/></svg>',
            avisos: '<svg viewBox="0 0 100 100" fill="currentColor"><path d="M50 6a8 8 0 0 1 8 8v3a28 28 0 0 1 20 27v20l10 12v6H12v-6l10-12V44a28 28 0 0 1 20-27v-3a8 8 0 0 1 8-8zM38 86h24a12 12 0 0 1-24 0z"/></svg>',
            apariencia: '<svg viewBox="0 0 100 100" fill="currentColor" fill-rule="evenodd"><path d="M50 6a44 44 0 1 1 0 88 44 44 0 0 1 0-88zm0 12v64a32 32 0 0 0 0-64z"/></svg>',
            bitacora: '<svg viewBox="0 0 100 100" fill="currentColor" fill-rule="evenodd"><path d="M50 6a44 44 0 1 1 0 88 44 44 0 0 1 0-88zM44 42v32h12V42zm6-20a8 8 0 1 0 0 16 8 8 0 0 0 0-16z"/></svg>',
            prompts: '<svg viewBox="0 0 100 100" fill="currentColor"><path d="M10 22l34 28-34 28V62l15-12-15-12zM50 70h40v12H50z"/></svg>',
            solucionador: '<svg viewBox="0 0 100 100" fill="currentColor"><path d="M62 8a26 26 0 0 0-24 36L8 74l18 18 30-30a26 26 0 0 0 36-24l-16 16-16-4-4-16z"/></svg>',
            avanzado: '<svg viewBox="0 0 100 100" fill="currentColor"><path d="M34 14L6 50l28 36 10-8-22-28 22-28zm32 0l-10 8 22 28-22 28 10 8 28-36z"/></svg>',
            sesiones: '<svg viewBox="0 0 100 100" fill="currentColor" fill-rule="evenodd"><path d="M14 16h56a8 8 0 0 1 8 8v4H56a12 12 0 0 0-12 12v26H14a8 8 0 0 1-8-8V24a8 8 0 0 1 8-8zM24 74h20v10H24z"/><path d="M58 36h28a8 8 0 0 1 8 8v40a8 8 0 0 1-8 8H58a8 8 0 0 1-8-8V44a8 8 0 0 1 8-8zm14 44a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"/></svg>',
            riesgo: '<svg viewBox="0 0 100 100" fill="currentColor" fill-rule="evenodd"><path d="M50 6l46 84H4zM44 36v28h12V36zm6 34a7 7 0 1 0 0 14 7 7 0 0 0 0-14z"/></svg>',
            apartados: '<svg viewBox="0 0 100 100" fill="currentColor"><rect x="8" y="8" width="38" height="38" rx="10"/><rect x="54" y="8" width="38" height="38" rx="19"/><rect x="8" y="54" width="38" height="38" rx="19"/><rect x="54" y="54" width="38" height="38" rx="10"/></svg>',
            guia: '<svg viewBox="0 0 100 100" fill="currentColor"><path d="M8 18c14-6 28-6 38 2v66c-10-8-24-8-38-2zm84 0c-14-6-28-6-38 2v66c10-8 24-8 38-2z"/></svg>',
        };

        // Desde el 11-12 no se apaga ningún apartado: se ordenan en la barra lateral (+ sube, − baja a «más apartados.»).
        function renderAjustesApartados() {
            const propia = !!configApartados().barra;
            return `
                <div class="ajustes-opcionales-resumen">
                    <span>Todos los apartados están siempre disponibles. En la barra lateral, «más apartados.» guarda los que no usas a diario: el + sube uno arriba y el − lo devuelve.</span>
                    ${propia ? `<button class="btn-secondary" style="width:auto" onclick="guardarConfigApartados({ barra: null })">restablecer la barra.</button>` : ''}
                    ${isMobileStandaloneMode() ? `<button class="btn-secondary" style="width:auto" onclick="ponerMenuCorto(${!configApartados().menuCorto})">${configApartados().menuCorto ? 'menú entero en el móvil.' : 'menú corto en el móvil.'}</button>` : ''}
                </div>`;
        }

        // Son muchos y la lista alargaba Ajustes: se eligen en su modal.
        // Los cambios se apuntan en un borrador y se aplican de una vez con
        // "guardar selección.": aplicarlos con cada toque repintaba los menús
        // y la vista de detrás, y se veían saltos.
        let apartadosBorrador = null;

        function openApartadosOpcionales() {
            apartadosBorrador = { ...configApartados().opcionales };
            showModal(`<div class="modal-title">apartados.</div><div id="apartados-opcionales">${renderApartadosOpcionales()}</div>
                <button class="btn-modal-primary apartados-guardar" onclick="guardarSeleccionApartados()">guardar selección.</button>`);
        }

        function alternarBorradorApartado(view) {
            apartadosBorrador[view] = !apartadosBorrador[view];
            document.getElementById('apartados-opcionales').innerHTML = renderApartadosOpcionales();
        }

        function guardarSeleccionApartados() {
            const opcionales = apartadosBorrador;
            apartadosBorrador = null;
            closeModal();
            guardarConfigApartados({ opcionales });
        }

        // Los opcionales se agrupan en ramas (bitácora#school...). Lo que no
        // esté en ninguna rama cae en #otros, así un apartado nuevo nunca se
        // queda sin poder activarse.
        const RAMAS_APARTADOS = [
            { id: 'school', texto: 'Para quien estudia o da clase.', apartados: ['studies', 'estudiar', 'universidad', 'profesorado'] },
            { id: 'home', texto: 'El día a día de casa.', apartados: ['compra', 'actualizaciones', 'transporte', 'collectibles'] },
            { id: 'work', texto: 'Tu trabajo, proyectos y recursos.', apartados: ['work', 'projects', 'links'] },
            { id: 'mind', texto: 'Tu segundo cerebro: cómo se relaciona todo.', apartados: ['tags', 'graph'] },
        ];

        function renderApartadosOpcionales() {
            const opcionales = apartadosBorrador || configApartados().opcionales;
            const enRama = new Set(RAMAS_APARTADOS.flatMap(r => r.apartados));
            const ramas = [...RAMAS_APARTADOS, { id: 'otros', texto: 'El resto.', apartados: APARTADOS_OPCIONALES.map(o => o.view).filter(v => !enRama.has(v)) }]
                .map(r => ({ ...r, items: r.apartados.map(v => APARTADOS_OPCIONALES.find(o => o.view === v)).filter(Boolean) }))
                .filter(r => r.items.length);
            return `<p class="finance-modal-note" style="margin-top:0">Toca los apartados que quieras ver y pulsa <b>guardar selección.</b> abajo. Lo que apagues desaparece de los menús, pero sus datos se quedan guardados.</p>
                <div class="ramas">${ramas.map(r => {
                    const activos = r.items.filter(o => opcionales[o.view]).length;
                    return `<section class="rama">
                        <div class="rama-cab">
                            <span class="rama-nombre">bitácora<b>#${r.id}</b></span>
                            <span class="rama-cuenta">${activos} de ${r.items.length}</span>
                        </div>
                        <div class="rama-texto">${r.texto}</div>
                        <div class="rama-apartados">${r.items.map(o => `
                            <button class="rama-apartado ${opcionales[o.view] ? 'on' : ''}" onclick="alternarBorradorApartado('${o.view}')" aria-pressed="${!!opcionales[o.view]}">
                                <span class="rama-apartado-cab"><b>${o.titulo}</b><i aria-hidden="true"></i></span>
                                <small>${o.texto}</small>
                            </button>`).join('')}</div>
                    </section>`;
                }).join('')}</div>`;
        }

        // Palabras con las que se encuentra cada ajuste en el buscador, además de su título y su texto.
        const AJUSTES_CLAVES = {
            'tu cuenta.': 'gratis app iphone android tienda',
            'invita a un amigo.': 'invitar amigo código enlace recomendar tema amigos oliva',
            'tus datos.': 'exportar importar copia seguridad semanales restaurar json backup ics calendario papelera borrado recuperar eliminado',
            'qué quieres ver.': 'apartados menú perfil estudiante trabajador opcional ocultar mostrar',
            'claude y chatgpt.': 'ia inteligencia artificial conector mcp token bandeja propuestas tareas myinvestor',
            'siri y tu correo.': 'atajo atajos iphone dictar email reenviar',
            'lo que bitácora sabe sola.': 'festivos puentes luz precio equipos fútbol series ciudad',
            'tu calendario en otras apps.': 'google icloud outlook suscribir ics enlace',
            'correo de los domingos.': 'email correo semanal resumen domingo boletín',
            'notificaciones.': 'avisos push recordatorios resumen mañana',
            'tema y letra.': 'apariencia tema oscuro claro modo color tipografía fuente tamaño letra',
            'semana de ejemplo.': 'ejemplo demo prueba datos inventados empezar',
            'qué es bitácora.': 'instalar app legal privacidad condiciones cookies aviso',
            'solucionador de errores.': 'corregir arreglar fallo títulos inglés ocio finanzas calendario estudios viajes notas despensa exportar apartado archivo corrección',
            'modo desarrollador.': 'oculto desarrollador',
            'tus sesiones.': 'cerrar sesión dispositivos otros móvil iphone navegador sesiones',
            'cerrar sesión y borrar la cuenta.': 'zona de riesgo borrar eliminar cuenta cerrar sesión dispositivos',
        };

        // scope 'others' revoca los refresh tokens de las demás sesiones y deja la de aquí; las otras salen cuando les
        // caduca el token de acceso (como mucho una hora).
        async function cerrarSesionEnLosDemas(boton) {
            if (!confirm('¿Cerrar sesión en los demás dispositivos? Tendrás que volver a entrar en ellos. Aquí sigues dentro.')) return;
            if (boton) boton.disabled = true;
            try {
                const { error } = await sb.auth.signOut({ scope: 'others' });
                if (error) throw error;
                showToast('Listo: los demás dispositivos tendrán que volver a entrar.');
            } catch (e) {
                showToast(navigator.onLine === false ? 'Sin conexión. Inténtalo cuando tengas red.' : 'No se pudo cerrar la sesión en los demás. Inténtalo otra vez.', true);
            } finally {
                if (boton) boton.disabled = false;
            }
        }

        function bloqueAjuste(id, icono, titulo, texto, cuerpo, clase = '') {
            return `
                <section class="ajuste ${clase}" ${id ? `id="${id}"` : ''} data-claves="${escapeHtml(AJUSTES_CLAVES[titulo] || '')}">
                    <div class="ajuste-cab">
                        <span class="ajuste-icono">${AJUSTES_ICONOS[icono]}</span>
                        <div><div class="ajuste-titulo">${titulo}</div>${texto ? `<div class="ajuste-texto">${texto}</div>` : ''}</div>
                    </div>
                    <div class="ajuste-cuerpo">${cuerpo}</div>
                </section>`;
        }

        function ajustesDespAbiertos() {
            try { return JSON.parse(localStorage.getItem('bitacora-ajustes-abiertos') || '{}') || {}; }
            catch (_) { return {}; }
        }

        function ajustesToggleDesplegable(clave, abierto) {
            try {
                const st = ajustesDespAbiertos();
                if (abierto) st[clave] = true; else delete st[clave];
                localStorage.setItem('bitacora-ajustes-abiertos', JSON.stringify(st));
            } catch (_) { /* sin almacenamiento */ }
        }

        function bloqueAjusteDesplegable(id, icono, titulo, texto, cuerpo, claveGuardar, clase = '') {
            const abierto = !!ajustesDespAbiertos()[claveGuardar];
            return `
                <details class="ajuste ajuste-desplegable ${clase}" ${id ? `id="${id}"` : ''} ${abierto ? 'open' : ''} data-claves="${escapeHtml(AJUSTES_CLAVES[titulo] || '')}" ontoggle="ajustesToggleDesplegable('${jsAttr(claveGuardar)}', this.open)">
                    <summary class="ajuste-cab ajuste-desp-cab">
                        <span class="ajuste-icono">${AJUSTES_ICONOS[icono]}</span>
                        <div class="ajuste-desp-txt"><div class="ajuste-titulo">${titulo}</div>${texto ? `<div class="ajuste-texto">${texto}</div>` : ''}</div>
                        <i class="ico ico-der ajuste-desp-flecha" aria-hidden="true"></i>
                    </summary>
                    <div class="ajuste-cuerpo ajuste-desp-cuerpo">${cuerpo}</div>
                </details>`;
        }

        function renderSettings() {
            const nombre = (nombrePublico || userName || '').trim();
            return `
                <div class="ajustes-vista">
                    <div class="ajustes-cabecera">
                        <div class="ajustes-titulo">ajustes.</div>
                        <div class="ajustes-sub">${nombre ? `${escapeHtml(nombre)}, aquí` : 'Aquí'} decides cómo es y cómo se comporta tu Bitácora.</div>
                    </div>

                    ${typeof openGuia === 'function' ? `
                    <button class="ajustes-guia" onclick="openGuia()">
                        <span class="ajuste-icono">${AJUSTES_ICONOS.guia}</span>
                        <span><b>guía de bitácora.</b><small>Cada apartado y cada botón, explicado.</small></span>
                        <span class="ajustes-guia-flecha" aria-hidden="true"><i class="ico ico-der"></i></span>
                    </button>` : ''}
                    ${typeof descargarGuiaIA === 'function' ? `
                    <button class="ajustes-guia ajustes-guia-ia" onclick="descargarGuiaIA()">
                        <span class="ajuste-icono"><i class='ico ico-bajar' aria-hidden=true></i></span>
                        <span><b>guía para tu ia.</b><small>Descárgala y pásasela a ChatGPT, Claude o Gemini: te enseña Bitácora paso a paso y te resuelve dudas.</small></span>
                        <span class="ajustes-guia-flecha" aria-hidden="true"><i class="ico ico-der"></i></span>
                    </button>` : ''}
                    <button class="ajustes-guia ajustes-guia-ia" onclick="openVengoDe()">
                        <span class="ajuste-icono"><i class='ico ico-abrir' aria-hidden=true></i></span>
                        <span><b>vengo de otra app.</b><small>Trae tu calendario, tus tareas, tus libros y pelis, el extracto del banco o tus tarjetas de estudio.</small></span>
                        <span class="ajustes-guia-flecha" aria-hidden="true"><i class="ico ico-der"></i></span>
                    </button>

                    <div class="ajustes-buscador">
                        <input id="ajustes-buscar" class="modal-input" type="search" aria-label="buscar un ajuste" placeholder="busca un ajuste: tema, avisos, exportar..." oninput="filtrarAjustes(this.value)" autocomplete="off">
                        <nav class="ajustes-indice" aria-label="Grupos de ajustes">${AJUSTES_GRUPOS.map(([k, t]) => `<button type="button" onclick="document.getElementById('ajg-${k}')?.scrollIntoView({ behavior: vtReducido() ? 'auto' : 'smooth', block: 'start' })">${t}</button>`).join('')}</nav>
                        <div class="ajustes-sin-resultados" id="ajustes-sin-resultados" hidden></div>
                    </div>

                    <div class="ajustes-seccion" data-grupo="apariencia"><div class="ajustes-grupo" id="ajg-apariencia">apariencia.</div>
                    ${bloqueAjuste('settings-appearance-section', 'apariencia', 'tema y letra.', 'Se guarda en este dispositivo.', `
                        <div class="ajuste-subtitulo">tema.</div>
                        ${renderSelectorTema()}
                        <div class="ajuste-subtitulo">tipografía.</div>
                        <div id="font-options-container">${renderFontOptionsList()}</div>
                        <div class="ajuste-subtitulo">tamaño de letra en el móvil.</div>
                        ${renderSelectorTamanoLetra()}`, 'ajuste-ancho')}

                    </div>
                    <div class="ajustes-seccion" data-grupo="apartados"><div class="ajustes-grupo" id="ajg-apartados">apartados.</div>
                    ${bloqueAjuste('settings-apartados-section', 'apartados', 'qué quieres ver.', 'Tu perfil decide qué apartados salen arriba en la barra de serie. Luego, ordénala a tu gusto.', renderAjustesApartados(), 'ajuste-ancho')}

                    </div>
                    <div class="ajustes-seccion" data-grupo="cuenta"><div class="ajustes-grupo" id="ajg-cuenta">cuenta.</div>
                    <div class="ajustes-rejilla">
                        ${bloqueAjuste('settings-subscription-section', 'suscripcion', 'tu cuenta.', 'Gratis en la web, con todas las funciones.', `<div id="settings-subscription-body" class="ajuste-cargando">Cargando...</div>`)}
                        ${bloqueAjuste('settings-invitar-section', 'amigos', 'invita a un amigo.', 'Pásale tu enlace a quien quieras que pruebe la beta. Cuando entre, los dos desbloqueáis el tema «oliva.».', `<div id="settings-invitar-body" class="ajuste-cargando">Cargando...</div>`)}
                        ${bloqueAjuste('settings-account-section', 'datos', 'tus datos.', 'Tus entradas, notas, finanzas y el resto de apartados en un archivo JSON, y copias semanales para restaurar. Los documentos subidos y los gastos en grupo no van en el archivo.', `
                            <div class="ajuste-botones">
                                <button class="btn-secondary" style="width:auto" onclick="exportData()">exportar.</button>
                                <button class="btn-secondary" style="width:auto" onclick="document.getElementById('import-input').click()">importar.</button>
                                <button class="btn-secondary" style="width:auto" onclick="openEventsImportModal()">importar calendario.</button>
                                <button class="btn-secondary" style="width:auto" onclick="openBackupsModal()">copias semanales.</button>
                                <button class="btn-secondary" style="width:auto" onclick="openPapelera()">papelera.</button>
                            </div>`)}
                        ${bloqueAjuste('settings-sesiones-section', 'sesiones', 'tus sesiones.', equipoAjeno() ? 'Has entrado como «este no es mi ordenador.»: al cerrar esta ventana, aquí no queda nada. Si vas a dejarla abierta, cierra la sesión.' : 'Si entraste en un móvil o un ordenador que ya no usas, ciérrala allí sin salir de aquí.', `
                            <div class="ajuste-botones">
                                <button class="btn-secondary" style="width:auto" onclick="cerrarSesionEnLosDemas(this)">cerrar sesión en los demás dispositivos.</button>
                            </div>`)}
                        ${bloqueAjuste('settings-dos-pasos-section', 'sesiones', 'verificación en dos pasos.', 'Un código de tu móvil al entrar, además de la contraseña. Es opcional.', `
                            <div class="ajuste-botones">
                                <button class="btn-secondary" style="width:auto" onclick="openDosPasos()">verla o activarla.</button>
                            </div>`)}
                    </div>

                    </div>
                    <div class="ajustes-seccion" data-grupo="conexiones"><div class="ajustes-grupo" id="ajg-conexiones">conexiones.</div>
                    <div class="ajustes-rejilla">
                        ${bloqueAjusteDesplegable('settings-conector-section', 'conector', 'claude y chatgpt.', 'Conector MCP, claves de acceso y tareas rápidas con Claude.', `
                            <div id="settings-conector-body" class="ajuste-cargando">Cargando...</div>
                            <div id="settings-claude-section" class="ajuste-subbloque">
                                <div class="ajuste-subtitulo">tareas con claude.</div>
                                <div class="ajuste-texto" style="margin-bottom:10px">Un botón y Claude se pone a ello: abre claude.ai con la tarea escrita, revisa lo que falta con tus conectores y lo hace. Solo tienes que enviar el mensaje.</div>
                                <div class="ajuste-acciones"><button class="finance-oneoff-btn" onclick="abrirTareaClaude('inversion')">revisar el correo de myinvestor.</button></div>
                            </div>`, 'conector', 'ajuste-ancho')}
                        ${bloqueAjuste('settings-atajos-section', 'atajos', 'siri y tu correo.', 'Apunta cosas sin abrir Bitácora: dictándolas o reenviando un correo.', renderAjustesAtajos())}
                        ${bloqueAjuste('settings-servicios-section', 'lugar', 'lo que bitácora sabe sola.', 'Festivos, puentes, la luz, tus equipos y los estrenos de tus series, sin apuntar nada.', renderAjustesServicios())}
                        ${bloqueAjuste('', 'calendario', 'tu calendario en otras apps.', 'Suscríbete a Bitácora desde Google Calendar, el Calendario del iPhone u Outlook: tus eventos, cumpleaños, viajes y fechas límite, siempre al día.', `<button class="btn-secondary" style="width:auto" onclick="openCalendarioFeed()">obtener enlace.</button>`)}
                        ${bloqueAjuste('settings-correo-section', 'avisos', 'correo de los domingos.', 'A las 18:00 de cada domingo, a tu correo: lo que tienes la semana que viene y cómo ha ido esta. Se apaga aquí o desde el propio correo.', `<div id="settings-correo-body" class="ajuste-cargando">Cargando...</div>`)}
                        ${typeof renderAjustesNativo === 'function' ? renderAjustesNativo() : ''}
                        ${bloqueAjuste('settings-push-section', 'avisos', 'notificaciones.', 'Avisos en este dispositivo: el resumen de la mañana y una hora antes de cada evento.', `<div id="settings-push-body">${renderPushSettingsBody('cargando')}</div>`)}
                    </div>

                    </div>
                    <div class="ajustes-seccion" data-grupo="herramientas"><div class="ajustes-grupo" id="ajg-herramientas">herramientas.</div>
                    <div class="ajustes-rejilla">
                        ${bloqueAjusteDesplegable('settings-solucionador', 'solucionador', 'solucionador de errores.', 'Exporta cualquier apartado para revisarlo con una IA y aplica aquí su archivo de corrección.', `
                            <div class="ajuste-sol-fila">
                                <label class="ajuste-subtitulo" for="sol-apartado-sel" style="margin:0">apartado a exportar.</label>
                                <div class="ajuste-botones" style="align-items:center">
                                    <select id="sol-apartado-sel" class="modal-input" style="width:auto;margin:0;min-width:210px">
                                        ${AJUSTES_APARTADOS_EXPORT.map(a => `<option value="${a.id}">${escapeHtml(a.nombre)}</option>`).join('')}
                                    </select>
                                    <button class="btn-secondary" style="width:auto" onclick="exportarApartadoParaCorregir()">exportar apartado.</button>
                                </div>
                            </div>
                            <div class="ajuste-botones" style="margin-top:12px">
                                <button class="btn-secondary" style="width:auto" onclick="proponerTitulosEspanol()">películas en español.</button>
                                <button class="btn-secondary" style="width:auto" onclick="document.getElementById('archivo-correccion').click()">aplicar una corrección.</button>
                                ${correccionDeshacible() ? `<button class="btn-secondary" style="width:auto" onclick="deshacerUltimaCorreccion()">deshacer la última corrección.</button>` : ''}
                            </div>
                            <input type="file" id="archivo-correccion" accept=".json,.bitfix,application/json" style="display:none" onchange="leerCorreccion(event)">`, 'solucionador', 'ajuste-ancho')}
                        ${bloqueAjuste('settings-advanced-section', 'avanzado', 'modo desarrollador.', 'Enseña funciones ocultas.', `
                            <button class="finance-pro-switch ${devModeActive ? 'on' : ''}" role="switch" aria-checked="${!!devModeActive}" onclick="toggleDeveloperMode()" aria-label="Modo desarrollador"><span class="finance-pro-switch-knob"></span></button>
                            ${devModeActive ? `<div class="ajuste-botones" style="margin-top:12px"><button class="btn-secondary" style="width:auto" onclick="openAjustesAdmin()">más ajustes.</button><button class="btn-secondary" style="width:auto" onclick="openMedidasModales()">medidas de los modales.</button><button class="btn-secondary" style="width:auto" onclick="alternarFranjaEstable()">${franjaEstable() ? 'quitar la franja estable.' : 'probar la franja estable.'}</button><button class="btn-secondary" style="width:auto" onclick="alternarBordeABorde()">${bordeABordeActivo() ? 'quitar la prueba de pantalla completa.' : 'probar pantalla completa en el iPhone.'}</button></div>` : ''}`)}
                    </div>
                    </div>
                    <div class="ajustes-seccion" data-grupo="ayuda"><div class="ajustes-grupo" id="ajg-ayuda">ayuda.</div>
                    <div class="ajustes-rejilla">
                        ${bloqueAjuste('settings-ejemplo-section', 'guia', 'semana de ejemplo.', 'Una semana inventada (una cena, un viaje, unos gastos, un examen) para ver cómo se conecta todo. Se quita cuando quieras y solo se borra lo del ejemplo.', typeof hayEjemplo === 'function' && hayEjemplo()
                            ? `<button class="btn-secondary" style="width:auto" onclick="openEmpezarConLoMio()">quitar el ejemplo.</button>`
                            : `<button class="btn-secondary" style="width:auto" onclick="verSemanaEjemplo()">ver una semana de ejemplo.</button>`)}
                        ${bloqueAjuste('', 'bitacora', 'qué es bitácora.', 'La idea detrás de la app y, si lo abres desde el navegador, instalarla como app.', `
                            <div class="ajuste-botones">
                                <button class="btn-secondary" style="width:auto" onclick="openAboutBitacora()">qué es, a fondo.</button>
                                <button class="btn-secondary" id="pwa-install-btn" style="width:auto;display:none" onclick="handlePwaInstallClick()">instalar bitácora.</button>
                                ${appEntorno.telefono && !appInstalada() ? `<button class="btn-secondary" style="width:auto" onclick="elegirVersionMovil(${appEntorno.movil})">${appEntorno.movil ? 'usar la versión clásica.' : 'usar la versión móvil.'}</button>` : ''}
                            </div>
                            <div class="ajustes-legal">
                                <a href="legal.html#privacidad" target="_blank" rel="noopener">privacidad.</a>
                                <a href="legal.html#condiciones" target="_blank" rel="noopener">condiciones.</a>
                                <a href="legal.html#aviso-legal" target="_blank" rel="noopener">aviso legal.</a>
                                <a href="legal.html#cookies" target="_blank" rel="noopener">cookies.</a>
                                <a href="legal.html#fuentes" target="_blank" rel="noopener">fuentes de los datos.</a>
                            </div>
                            <div class="ajuste-texto" style="margin-top:8px"><b>créditos.</b> Visor y editor de PDF con pdf.js y pdf-lib, inspirado en Cota PDF (licencia MIT).</div>`)}
                    </div>
                    </div>
                    <div class="ajustes-seccion" data-grupo="riesgo"><div class="ajustes-grupo" id="ajg-riesgo">riesgo.</div>
                    <div class="ajustes-rejilla">
                        ${bloqueAjuste('settings-danger-section', 'riesgo', 'cerrar sesión y borrar la cuenta.', 'Cerrar tu sesión en todos los dispositivos, o borrar tu cuenta y todo lo que hay en ella para siempre.', `
                            <div class="ajuste-botones">
                                <button class="btn-secondary ajuste-peligro" style="width:auto" onclick="handleLogoutAllDevices()">cerrar sesión en todas partes.</button>
                                <button class="btn-secondary ajuste-peligro" style="width:auto" onclick="openEliminarCuenta()">eliminar mi cuenta.</button>
                            </div>`, 'ajuste-riesgo')}
                    </div>
                    </div>
                </div>`;
        }

        async function loadCorreoSemanalAjustes() {
            const body = document.getElementById('settings-correo-body');
            if (!body) return;
            body.classList.remove('ajuste-cargando');
            const { data, error } = await consultaConRed(() => sb.from('correo_semanal').select('activo').maybeSingle());
            if (error) { body.innerHTML = '<div class="ajuste-texto">Ahora mismo no está disponible.</div>'; return; }
            const on = !!data?.activo;
            repintarConFoco(body, `<div class="ajuste-fila-switch"><span>${on ? 'encendido.' : 'apagado.'}</span><button class="finance-pro-switch ${on ? 'on' : ''}" role="switch" aria-checked="${on}" onclick="alternarCorreoSemanal(${!on})" aria-label="Correo de los domingos"><span class="finance-pro-switch-knob"></span></button></div>`);
        }
        async function alternarCorreoSemanal(activo) {
            const { error } = await sb.rpc('poner_correo_semanal', { p_activo: activo });
            if (error) { showToast('No se pudo cambiar', true); return; }
            showToast(activo ? 'Te llegará el domingo a las 18:00' : 'Correo de los domingos apagado');
            loadCorreoSemanalAjustes();
        }

        const AJUSTES_GRUPOS = [['apariencia', 'apariencia.'], ['apartados', 'apartados.'], ['cuenta', 'cuenta.'], ['conexiones', 'conexiones.'], ['herramientas', 'herramientas.'], ['ayuda', 'ayuda.'], ['riesgo', 'riesgo.']];

        // Buscador de Ajustes: filtra los bloques por su título, su texto, lo que ya han cargado y sus palabras clave
        // (AJUSTES_CLAVES), sin repintar, y esconde los grupos que se quedan vacíos.
        function filtrarAjustes(q) {
            const norm = t => stripAccents(String(t || '').toLowerCase());
            const palabras = norm(q).split(/\s+/).filter(Boolean);
            const vista = document.querySelector('.ajustes-vista');
            if (!vista) return;
            let visibles = 0;
            vista.querySelectorAll('.ajustes-seccion').forEach(g => {
                let alguno = false;
                g.querySelectorAll('section.ajuste').forEach(sec => {
                    const texto = norm(sec.textContent + ' ' + (sec.dataset.claves || ''));
                    const ok = palabras.every(p => texto.includes(p));
                    sec.hidden = !ok;
                    if (ok) { alguno = true; visibles++; }
                });
                g.hidden = !alguno;
            });
            const nada = document.getElementById('ajustes-sin-resultados');
            if (nada) { nada.hidden = !!visibles || !palabras.length; nada.textContent = `nada con «${String(q).trim()}». prueba con otra palabra.`; }
            vista.querySelector('.ajustes-indice')?.toggleAttribute('hidden', palabras.length > 0);
        }

        async function verSemanaEjemplo() {
            if (hayEjemplo()) return;
            cargarEjemplo(configApartados().perfil);
            render();
            showToast('Semana de ejemplo puesta: la quitas con «empezar con lo mío.»');
            try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        // La sección «tu cuenta.» de Ajustes: la web gratis.
        async function loadSettingsSubscriptionInfo() {
            loadInvitarAjustes().catch(e => console.error(e));
            loadCorreoSemanalAjustes().catch(e => console.error(e));
            const body = cuerpoAjustes('settings-subscription-body');
            if (!body) return;
            body.innerHTML = `<div class="settings-subscription-card settings-subscription-card-legado">
                <div class="settings-subscription-status">Gratis, con todo</div>
                <div class="settings-subscription-note">La web de Bitácora es gratis y con todas las funciones. Las apps de iPhone y Android se compran una vez en su tienda.</div>
            </div>`;
        }

        function openEliminarCuenta() {
            showModal(`
                <div class="modal-title">eliminar mi cuenta.</div>
                <div class="condiciones">
                    <p>Se borra <b>para siempre</b>, sin forma de recuperarlo:</p>
                    <ul>
                        <li>todo lo que hay en tu Bitácora: entradas, notas, finanzas, estudios, rutinas, documentos y archivos subidos;</li>
                        <li>tus copias de seguridad, tus amistades, tu código de amigo y tus conectores con Claude o ChatGPT;</li>
                        <li>en los grupos de gastos compartidos sigues apareciendo con tu nombre, sin cuenta, para que a tus amigos les cuadren las cuentas.</li>
                    </ul>
                    <p>Antes de nada, puedes llevarte una copia de todo:</p>
                    <button class="btn-secondary" style="width:auto;margin-bottom:14px" onclick="exportData()">descargar mis datos.</button>
                    <p>Para confirmar, escribe <b>eliminar</b>:</p>
                </div>
                <input id="eliminar-confirmacion" class="modal-input" autocomplete="off" autocapitalize="none" placeholder="eliminar" oninput="document.getElementById('eliminar-boton').disabled = this.value.trim().toLowerCase() !== 'eliminar'">
                <button id="eliminar-boton" class="btn-modal-primary boton-peligro" disabled onclick="eliminarCuenta(this)">eliminar mi cuenta para siempre.</button>
                <button class="btn-secondary" style="width:100%;margin-top:10px" onclick="closeModal()">cancelar.</button>
            `);
        }

        async function eliminarCuenta(boton) {
            boton.disabled = true;
            boton.textContent = 'eliminando...';
            try {
                const { data: { session } } = await sb.auth.getSession();
                const res = await fetch(`${SUPABASE_URL}/functions/v1/eliminar-cuenta`, {
                    method: 'POST',
                    headers: { 'Authorization': `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
                    body: JSON.stringify({ confirmar: 'eliminar' }),
                });
                const r = await res.json();
                if (!res.ok) throw new Error(r.error || 'No se pudo eliminar la cuenta');
                closeModal();
                const uid = copiaUid;
                dejarDeCopiar();
                showToast('Tu cuenta se ha eliminado. Gracias por haber probado Bitácora.');
                await sb.auth.signOut().catch(() => {});
                await olvidarDispositivo(uid);
                try { localStorage.clear(); } catch (e) {}
                setTimeout(resetToLoginScreen, 2000);
            } catch (e) {
                console.error(e);
                showToast(e.message, true);
                boton.disabled = false;
                boton.textContent = 'eliminar mi cuenta para siempre.';
            }
        }

        // ============================================================
        //  CALENDARIO SUSCRIBIBLE (Edge Function calendario-feed)
        // ============================================================
        async function pedirEnlaceCalendario() {
            const { data: { session } } = await sb.auth.getSession();
            const res = await fetch(`${SUPABASE_URL}/functions/v1/calendario-feed`, { method: 'POST', headers: { Authorization: `Bearer ${session?.access_token || ''}` } });
            const r = await res.json().catch(() => ({}));
            if (!r.url) throw new Error(r.error || 'sin enlace');
            return r.url;
        }

        async function openCalendarioFeed() {
            showModal('<div class="modal-title">tu calendario en otras apps.</div><div class="finance-empty-line">Preparando tu enlace...</div>');
            let url;
            try { url = await pedirEnlaceCalendario(); } catch (e) { console.error(e); showModal('<div class="modal-title">tu calendario en otras apps.</div><div class="finance-empty-line">No se pudo preparar el enlace. Prueba de nuevo en un rato.</div>'); return; }
            const webcal = url.replace(/^https:/, 'webcal:');
            window._calendarioFeedUrl = url;
            showModal(`
                <div class="modal-title">tu calendario en otras apps.</div>
                <p class="finance-modal-note" style="margin-top:0">Este enlace es personal: quien lo tenga puede ver tu calendario. Las apps lo vuelven a leer solas cada pocas horas.</p>
                <div class="feed-url">${escapeHtml(url)}</div>
                <div class="ajuste-botones" style="margin:10px 0 16px">
                    <button class="btn-modal-primary" style="width:auto;margin:0" onclick="navigator.clipboard.writeText(window._calendarioFeedUrl).then(() => showToast('Enlace copiado'))">copiar enlace.</button>
                    <a class="btn-secondary" style="width:auto;margin:0;text-decoration:none;display:inline-flex;align-items:center" href="${escapeHtml(webcal)}">abrir en el calendario.</a>
                </div>
                <div class="modal-label">Google Calendar</div>
                <p class="finance-modal-note">En el ordenador: calendar.google.com → «Otros calendarios» (+) → <b>Desde URL</b> → pega el enlace.</p>
                <div class="modal-label">iPhone</div>
                <p class="finance-modal-note">Pulsa «abrir en el calendario.» desde el iPhone, o: Ajustes → Calendario → Cuentas → Añadir cuenta → Otra → <b>Añadir calendario suscrito</b> → pega el enlace.</p>
                <div class="modal-label">Outlook</div>
                <p class="finance-modal-note">Añadir calendario → <b>Suscribirse desde la web</b> → pega el enlace.</p>
                <button class="btn-secondary" style="margin-top:6px" onclick="cambiarEnlaceCalendario()">cambiar enlace (el anterior deja de funcionar).</button>
            `);
        }

        async function cambiarEnlaceCalendario() {
            if (!confirm('El enlace actual dejará de funcionar en las apps donde lo hayas añadido. ¿Seguir?')) return;
            calendarioFeedVersion = (Number(calendarioFeedVersion) || 0) + 1;
            try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); return; }
            openCalendarioFeed();
        }

// Ajustes que solo se ven con el modo desarrollador: casillas que cambian cómo se comporta la app.
// Se guardan en servicios.admin (sincronizado), así valen en todos los dispositivos.
const AJUSTES_ADMIN = [
    ['festivosDiscretos', 'festivos discretos.', 'Los festivos ya no se nombran ni se colorean en el calendario: el día lleva un punto amarillo, como un evento, y el nombre sale al pulsarlo.'],
];
function ajustesAdmin() { return (servicios && servicios.admin) || {}; }
function festivosDiscretos() { return !!ajustesAdmin().festivosDiscretos; }
function openAjustesAdmin() {
    const a = ajustesAdmin();
    showModal(`<div class="modal-title">más ajustes.</div>
        <p class="finance-modal-note" style="margin:0 0 12px">Solo con el modo desarrollador. Se guardan en tu cuenta.</p>
        <div class="admin-lista">${AJUSTES_ADMIN.map(([k, t, d]) => `<label class="admin-fila"><input type="checkbox" ${a[k] ? 'checked' : ''} onchange="cambiarAjusteAdmin('${k}', this.checked)"><span><b>${t}</b><small>${d}</small></span></label>`).join('')}</div>
        <div class="modal-label" style="margin-top:16px">tamaño de tus datos.</div>
        <p class="finance-modal-note" style="margin:0 0 8px">Lo que viaja en cada arranque y en cada guardado. Sirve para decidir qué separar primero.</p>
        <div class="admin-tamanos">${tamanosDatos().map(([k, b], i, l) => `<span><b>${escapeHtml(k)}</b><small>${b < 1024 ? b + ' B' : (b / 1024).toFixed(1) + ' KB'}${i ? '' : `, de ${(l.reduce((s, x) => s + x[1], 0) / 1024).toFixed(0)} KB en total`}</small></span>`).join('')}</div>`);
}
function tamanosDatos() {
    return Object.entries(DATOS_SINCRONIZADOS).map(([k, [leer]]) => { let b = 0; try { b = new Blob([JSON.stringify(leer()) || '']).size; } catch (_) { /* sin datos */ } return [k, b]; })
        .filter(([, b]) => b > 4).sort((a, b) => b[1] - a[1]).slice(0, 12);
}
async function cambiarAjusteAdmin(clave, valor) {
    servicios.admin = { ...ajustesAdmin(), [clave]: valor };
    repintarTrasModal();
    try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
}

        // Prueba de pantalla completa en el iPhone (viewport-fit=cover), solo en este dispositivo: la franja de arriba solo
        // la puede cubrir la web así, pero en su día dejó un hueco bajo la barra de abajo. index.html la aplica antes de
        // pintar; se prueba en la PWA y se quita aquí mismo si algo se ve mal.
        function bordeABordeActivo() {
            try { return localStorage.getItem('bitacora-borde-a-borde') === '1'; } catch (_) { return false; }
        }
        function alternarBordeABorde() {
            try {
                if (bordeABordeActivo()) localStorage.removeItem('bitacora-borde-a-borde');
                else localStorage.setItem('bitacora-borde-a-borde', '1');
            } catch (_) { showToast('No se pudo guardar en este dispositivo.', true); return; }
            location.reload();
        }


        // Solucionador de errores: permite exportar cualquier apartado (desde DATOS_SINCRONIZADOS, sin secretos ni Vault)
        // para revisarlo con una IA, y aplicar correcciones campo a campo (.bitfix) o por apartado completo con deshacer.
        const CORRECCION_CAMPOS = ['title', 'author', 'tituloOriginal'];
        const CORRECCION_TIPOS_OCIO = ['movie', 'series', 'book', 'game'];
        const AJUSTES_APARTADOS_EXPORT = [
            { id: 'finanzas', nombre: 'finanzas.', claves: ['financePro', 'financeProfile', 'financeIncome', 'investmentData', 'blurFinances'] },
            { id: 'calendario', nombre: 'calendario y entradas.', claves: ['entries', 'categories'] },
            { id: 'ocio', nombre: 'ocio (pelis, series, libros, juegos).', claves: ['cultureLists'], soloOcio: true },
            { id: 'planificador', nombre: 'planificador y tareas.', claves: ['dayPlanner', 'recurringTasks', 'weeklyTasks', 'dailyEffort', 'inbox', 'listasPanorama'] },
            { id: 'rutinas', nombre: 'rutinas.', claves: ['habits', 'hansei'] },
            { id: 'estudios', nombre: 'estudios.', claves: ['studies', 'estudiar'] },
            { id: 'notas', nombre: 'notas.', claves: ['notes'] },
            { id: 'despensa', nombre: 'despensa y compra.', claves: ['listaCompra'] },
            { id: 'enlaces', nombre: 'enlaces.', claves: ['links', 'linkCategories'] },
            { id: 'coleccionables', nombre: 'coleccionables.', claves: ['collectibles', 'collectibleCategories'] },
            { id: 'trabajo', nombre: 'empleo y agenda laboral.', claves: ['perfilLaboral', 'agendaLaboral', 'centroCarrera'] },
            { id: 'profesorado', nombre: 'profesorado.', claves: ['profesorado'] },
            { id: 'pedidos', nombre: 'pedidos.', claves: ['pedidos'] },
            { id: 'servicios', nombre: 'servicios y preferencias.', claves: ['servicios', 'ciudadTiempo', 'preferenciasAvisos', 'apartadosConfig', 'perfilPersonal'] },
            { id: 'todo', nombre: 'todos los apartados (sin claves privadas).', claves: null }
        ];
        let correccionPendiente = null;

        function limpiarSecretosExport(clave, valor) {
            const copia = clonarDatos(valor);
            if (clave === 'servicios' && copia && typeof copia === 'object') {
                delete copia.siriToken;
                delete copia.correoToken;
            }
            return copia;
        }

        function exportarApartadoParaCorregir(apartadoId) {
            const id = apartadoId || document.getElementById('sol-apartado-sel')?.value || 'finanzas';
            const def = AJUSTES_APARTADOS_EXPORT.find(a => a.id === id) || AJUSTES_APARTADOS_EXPORT[0];
            if (def.soloOcio) {
                exportarOcioParaCorregir();
                return;
            }
            const claves = (def.claves || Object.keys(DATOS_SINCRONIZADOS)).filter(k => DATOS_SINCRONIZADOS[k] && k !== 'prompts');
            const datosClaves = {};
            claves.forEach(k => { datosClaves[k] = limpiarSecretosExport(k, DATOS_SINCRONIZADOS[k][0]()); });
            const payload = { bitacora: 'apartado', apartado: def.id, nombre: def.nombre, exportado: new Date().toISOString(), claves: datosClaves };
            const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `bitacora_${def.id}_${todayISO()}.json`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 2000);
            showToast(`Exportado: ${def.nombre}`);
        }

        function exportarOcioParaCorregir() {
            const ocio = entries.filter(e => CORRECCION_TIPOS_OCIO.includes(e.type)).map(e => ({
                id: e.id, tipo: e.type, title: e.title || '', tituloOriginal: e.tituloOriginal || undefined, author: e.author || undefined,
                anio: e.year || e.anio || undefined, inicio: e.startDate || e.date || undefined, fin: e.endDate || undefined, estado: e.status || undefined
            }));
            const datos = { bitacora: 'ocio', exportado: new Date().toISOString(), total: ocio.length, ocio };
            const blob = new Blob([JSON.stringify(datos, null, 2)], { type: 'application/json' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `bitacora_ocio_${todayISO()}.json`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 2000);
            showToast(`Exportado: ${ocio.length} de ocio`);
        }

        function leerCorreccion(event) {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => {
                let c;
                try { c = JSON.parse(reader.result); } catch (_) { showToast('Ese archivo no es una corrección de Bitácora', true); return; }
                if (c?.bitacora === 'apartado' && c.claves && typeof c.claves === 'object') {
                    mostrarCorreccionApartado(c);
                    return;
                }
                if (c?.bitacora !== 'correccion' || !Array.isArray(c.cambios)) { showToast('Ese archivo no es una corrección de Bitácora', true); return; }
                mostrarCorreccion(c);
            };
            reader.readAsText(file);
        }

        function mostrarCorreccionApartado(c) {
            const clavesValidas = Object.keys(c.claves || {}).filter(k => !!DATOS_SINCRONIZADOS[k]);
            if (!clavesValidas.length) { showToast('Ese archivo no trae claves válidas de Bitácora', true); return; }
            correccionPendiente = { tipo: 'apartado', nombre: String(c.nombre || c.apartado || 'apartado'), claves: clavesValidas.map(k => ({ clave: k, valor: c.claves[k] })) };
            showModal(`
                <div class="modal-title">aplicar corrección de ${escapeHtml(correccionPendiente.nombre)}</div>
                <p class="finance-modal-note">Solo se sustituirán estas ${clavesValidas.length} ${clavesValidas.length === 1 ? 'clave' : 'claves'}; el resto de tu Bitácora no se toca y podrás deshacerlo después.</p>
                <div class="finance-viaje-lista">${clavesValidas.map(k => `<div class="finance-viaje-fila"><span></span><b>${escapeHtml(k)}</b><i>se sustituirá.</i></div>`).join('')}</div>
                <button class="btn-modal-primary" onclick="aplicarCorreccion()">aplicar corrección.</button>
                <p class="finance-modal-note">Se puede deshacer desde Ajustes, solucionador de errores.</p>`);
        }

        function mostrarCorreccion(c) {
            {
                const porId = new Map(entries.map(e => [String(e.id), e]));
                const aplicables = [], yaEstaban = [], noEncontrados = [];
                c.cambios.forEach(x => {
                    if (x?.coleccion !== 'entries' || !CORRECCION_CAMPOS.includes(x.campo)) return;
                    const e = porId.get(String(x.id));
                    if (!e) { noEncontrados.push(x); return; }
                    const actual = e[x.campo] ?? '';
                    if (actual === (x.despues ?? '')) { yaEstaban.push(x); return; }
                    if (x.antes !== undefined && actual !== (x.antes ?? '')) { yaEstaban.push(x); return; }
                    aplicables.push({ ...x, entrada: e, actual });
                });
                correccionPendiente = { tipo: 'campos', nombre: String(c.nombre || 'corrección'), aplicables };
                const fila = x => `<div class="finance-viaje-fila"><span></span><b>${escapeHtml(String(x.actual || 'vacío'))}<small style="display:block;font-weight:400;opacity:.75">pasa a: ${escapeHtml(String(x.despues ?? 'vacío'))}</small></b><i>${escapeHtml(x.campo === 'title' ? 'título' : x.campo === 'author' ? 'autor' : 'título original')}</i></div>`;
                showModal(`
                    <div class="modal-title">${escapeHtml(correccionPendiente.nombre)}.</div>
                    ${c.descripcion ? `<p class="finance-modal-note">${escapeHtml(String(c.descripcion))}</p>` : ''}
                    <p class="finance-modal-note"><b>${aplicables.length} ${aplicables.length === 1 ? 'cambio' : 'cambios'} por aplicar.</b>${yaEstaban.length ? ` ${yaEstaban.length} ya estaban hechos o los cambiaste tú después: no se tocan.` : ''}${noEncontrados.length ? ` ${noEncontrados.length} ${noEncontrados.length === 1 ? 'ya no existe (borrado): se ignora' : 'ya no existen (borrados): se ignoran'}.` : ''}</p>
                    ${aplicables.length ? `<div class="finance-viaje-lista">${aplicables.slice(0, 200).map(fila).join('')}</div>` : ''}
                    ${aplicables.length > 200 ? `<p class="finance-modal-note">y ${aplicables.length - 200} más.</p>` : ''}
                    ${aplicables.length ? `<button class="btn-modal-primary" onclick="aplicarCorreccion()">aplicar ${aplicables.length} ${aplicables.length === 1 ? 'cambio' : 'cambios'}.</button>` : `<button class="btn-modal-primary" onclick="closeModal()">cerrar.</button>`}
                    <p class="finance-modal-note">Se puede deshacer desde Ajustes, solucionador de errores.</p>`);
            }
        }

        async function aplicarCorreccion() {
            const c = correccionPendiente;
            if (!c) return;
            if (c.tipo === 'apartado' && c.claves?.length) {
                // Un valor de otro tipo (null, texto, lista en vez de objeto) dejaba el apartado roto al pintarlo.
                const forma = v => Array.isArray(v) ? 'lista' : (v && typeof v === 'object') ? 'objeto' : typeof v;
                const mal = c.claves.find(({ clave, valor }) => { const a = DATOS_SINCRONIZADOS[clave][0](); return a != null && forma(a) !== forma(valor); });
                if (mal) { showToast(`El archivo trae «${mal.clave}» con otra forma: no se aplica nada`, true); return; }
                const previo = {};
                c.claves.forEach(({ clave }) => { previo[clave] = clonarDatos(DATOS_SINCRONIZADOS[clave][0]()); });
                // La copia para deshacer se guarda antes de tocar nada: con Finanzas grande, localStorage se llenaba y la
                // corrección se aplicaba sin poder deshacerse.
                try { localStorage.setItem('bitacora-ultima-correccion', JSON.stringify({ tipo: 'apartado', nombre: c.nombre, fecha: new Date().toISOString(), previo })); }
                catch (_) { showToast('No hay sitio para guardar la copia de deshacer: no se aplica nada. Exporta antes el apartado.', true); return; }
                c.claves.forEach(({ clave, valor }) => {
                    const [leer, escribir] = DATOS_SINCRONIZADOS[clave];
                    const actual = leer();
                    let nuevo = clonarDatos(valor);
                    // Conservar tokens privados locales de servicios si se importa ese bloque
                    if (clave === 'servicios' && actual && typeof actual === 'object' && nuevo && typeof nuevo === 'object') {
                        if (actual.siriToken) nuevo.siriToken = actual.siriToken;
                        if (actual.correoToken) nuevo.correoToken = actual.correoToken;
                    }
                    escribir(nuevo);
                });
                correccionPendiente = null;
                closeModal();
                render();
                showToast(`Corrección aplicada en ${c.nombre}`);
                try { await saveData(); } catch (err) { console.error('Error guardando la corrección:', err); showToast('No se pudo guardar en la nube', true); }
                return;
            }
            if (!c.aplicables?.length) return;
            const deshacer = c.aplicables.map(x => ({ id: x.entrada.id, campo: x.campo, antes: x.actual, despues: x.despues ?? '' }));
            c.aplicables.forEach(x => {
                if (x.despues === undefined || x.despues === null || x.despues === '') delete x.entrada[x.campo];
                else x.entrada[x.campo] = x.despues;
            });
            try { localStorage.setItem('bitacora-ultima-correccion', JSON.stringify({ tipo: 'campos', nombre: c.nombre, fecha: new Date().toISOString(), cambios: deshacer })); } catch (_) { /* sin almacenamiento: no se podrá deshacer */ }
            correccionPendiente = null;
            closeModal();
            render();
            showToast(`${deshacer.length} ${deshacer.length === 1 ? 'cambio aplicado' : 'cambios aplicados'}`);
            try { await saveData(); } catch (err) { console.error('Error guardando la corrección:', err); showToast('No se pudo guardar en la nube', true); }
        }

        function correccionDeshacible() {
            try {
                const u = JSON.parse(localStorage.getItem('bitacora-ultima-correccion') || 'null');
                return !!(u && ((u.tipo === 'apartado' && u.previo && Object.keys(u.previo).length) || u.cambios?.length));
            } catch (_) { return false; }
        }

        async function deshacerUltimaCorreccion() {
            let u = null;
            try { u = JSON.parse(localStorage.getItem('bitacora-ultima-correccion') || 'null'); } catch (_) { /* nada que deshacer */ }
            if (!u) return;
            if (u.tipo === 'apartado' && u.previo) {
                const claves = Object.keys(u.previo).filter(k => !!DATOS_SINCRONIZADOS[k]);
                if (!claves.length) return;
                if (!confirm(`¿Deshacer la corrección de «${u.nombre}» (${claves.length} ${claves.length === 1 ? 'clave' : 'claves'})?`)) return;
                claves.forEach(k => DATOS_SINCRONIZADOS[k][1](clonarDatos(u.previo[k])));
                try { localStorage.removeItem('bitacora-ultima-correccion'); } catch (_) { /* nada */ }
                render();
                showToast(`Corrección deshecha en ${u.nombre}`);
                try { await saveData(); } catch (err) { console.error('Error guardando:', err); showToast('No se pudo guardar en la nube', true); }
                return;
            }
            if (!u.cambios?.length) return;
            if (!confirm(`¿Deshacer «${u.nombre}» (${u.cambios.length} cambios)? Lo que hayas cambiado a mano después se respeta.`)) return;
            const porId = new Map(entries.map(e => [String(e.id), e]));
            let n = 0;
            u.cambios.forEach(x => {
                const e = porId.get(String(x.id));
                if (!e || (e[x.campo] ?? '') !== (x.despues ?? '')) return;
                if (x.antes === '' || x.antes === undefined) delete e[x.campo]; else e[x.campo] = x.antes;
                n++;
            });
            try { localStorage.removeItem('bitacora-ultima-correccion'); } catch (_) { /* nada */ }
            render();
            showToast(`${n} ${n === 1 ? 'cambio deshecho' : 'cambios deshechos'}`);
            try { await saveData(); } catch (err) { console.error('Error guardando:', err); showToast('No se pudo guardar en la nube', true); }
        }
