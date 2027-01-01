        // ============================================================
        //  PLANIFICADOR DEL DÍA (sustituye a Apuntes)
        //  Cada día lógico (4:00 am - 4:00 am) tiene su propia lista de
        //  eventos, para poder planificar hoy, mañana y pasado mañana
        //  por adelantado. Los días pasados se limpian solos.
        // ============================================================

        const PLANNER_DAY_TABS = [
            { offset: 0, label: 'hoy.' },
            { offset: 1, label: 'mañana.' },
            { offset: 2, label: 'pasado mañana.' }
        ];

        // Clave del "día lógico" para un desplazamiento de días dado: antes de
        // las 4:00 am se sigue considerando parte del día anterior.
        function currentPlannerDayKey(date = new Date(), offsetDays = 0) {
            const d = new Date(date);
            if (d.getHours() < 4) d.setDate(d.getDate() - 1);
            d.setDate(d.getDate() + offsetDays);
            return isoLocal(d);
        }

        // La hora de ahora hacia arriba, de cinco en cinco. Pasa de hora (10:57 son las 11:00) y no salta de día.
        function plannerHoraRedonda(now = new Date()) {
            const m = Math.min(Math.ceil((now.getHours() * 60 + now.getMinutes()) / 5) * 5, 23 * 60 + 55);
            return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
        }

        // Adapta datos guardados con el formato antiguo (un único { dayKey, items })
        // al nuevo formato multi-día { days: { AAAA-MM-DD: items[] } }.
        function migratePlannerData(saved) {
            // `minimos` (la semana de mínimos en curso) tiene que sobrevivir a leer los datos.
            const extra = saved && typeof saved === 'object' && saved.minimos ? { minimos: saved.minimos } : {};
            const backlog = (saved && typeof saved === 'object' && Array.isArray(saved.backlog)) ? saved.backlog : [];
            if (saved && typeof saved === 'object' && saved.days && typeof saved.days === 'object') {
                const days = {};
                Object.keys(saved.days).forEach(k => { days[k] = Array.isArray(saved.days[k]) ? saved.days[k] : []; });
                return { days, backlog, ...extra };
            }
            if (saved && typeof saved === 'object' && Array.isArray(saved.items) && saved.items.length) {
                const key = saved.dayKey || currentPlannerDayKey();
                return { days: { [key]: saved.items }, backlog };
            }
            return { days: {}, backlog, ...extra };
        }

        function resetDayPlannerIfNeeded() {
            if (!dayPlanner || typeof dayPlanner !== 'object') dayPlanner = { days: {} };
            arrastrarPlanner(dayPlanner);
        }

        // Lo que quedó sin marcar como hecho en un día ya pasado se
        // arrastra a hoy en vez de perderse (se detecta en cuanto
        // cambia la fecha — ver plannerLastTodayKey en
        // updateSidebarProgress), marcado como "arrastrado" para
        // poder destacarlo como prioritario. La fusión con la nube lo aplica también a la base y a la nube (datos.js).
        function arrastrarPlanner(p) {
            if (!p.days || typeof p.days !== 'object') p.days = {};
            if (!Array.isArray(p.backlog)) p.backlog = [];
            const todayKey = currentPlannerDayKey();
            if (!Array.isArray(p.days[todayKey])) p.days[todayKey] = [];
            const caducar = it => { if (it.apartada && it.apartada.hasta < todayKey) delete it.apartada; };
            Object.keys(p.days).forEach(k => {
                if (k >= todayKey) return;
                (p.days[k] || []).forEach(it => {
                    if (!it.done) {
                        // Para la puntualidad de Panorama: el día previsto sobrevive al arrastre (no a moverla a mano).
                        // Lo que estaba apartado esos días (semana de mínimos) vuelve sin la marca de atrasado.
                        const enMinimos = it.apartada && k >= it.apartada.desde && k <= it.apartada.hasta;
                        if (!enMinimos && !it.arrastrado && !it.fechaPrevista) it.fechaPrevista = k;
                        if (!enMinimos) it.arrastrado = true;
                        p.days[todayKey].push(it);
                    }
                });
                delete p.days[k];
            });
            Object.values(p.days).forEach(l => (l || []).forEach(caducar));
            p.backlog.forEach(caducar);
            return p;
        }

        function plannerItemsForOffset(offset) {
            resetDayPlannerIfNeeded();
            const key = currentPlannerDayKey(new Date(), offset);
            if (!Array.isArray(dayPlanner.days[key])) dayPlanner.days[key] = [];
            return dayPlanner.days[key];
        }

        function setPlannerDayOffset(offset) {
            const tipo = !isMobileStandaloneMode() ? 'fundido' : offset > plannerDayOffset ? 'adelante' : offset < plannerDayOffset ? 'atras' : 'fundido';
            conTransicion(tipo, () => {
                plannerDayOffset = offset;
                if (currentView === 'planner') render();
            });
        }

        // La fila entera abre la tarea; el círculo, las subtareas y los botones hacen lo suyo.
        function plannerFilaClic(ev, id, offset) {
            if (ev.target.closest('input, button, label, a, .planner-item-enlace')) return;
            openAddPlannerItem(id, offset);
        }

        // Las herramientas del día (js/bajo-demanda/dia.js y papel.js) no tienen botón propio en la pantalla: viven en este menú.
        function plannerMenu(boton) {
            abrirMenuAcciones(boton, [
                ['lo que cabe.', () => openLoQueCabe()],
                ['modo una cosa.', () => openUnaCosa()],
                ['cierre tranquilo.', () => openCierreTranquilo()],
                ['semana de mínimos.', () => openMinimos()],
                ['hoy en papel.', () => openPapel()],
            ]);
        }

        // Semana de mínimos (28-12, se pone en js/bajo-demanda/dia.js). Cada tarea apartada lleva `apartada: {desde, hasta}`
        // y cada rutina o recurrente parada, `pausas: [{id, desde, hasta}]`: caducan solas por la fecha, así que nada se
        // pierde si la app no se abre o si `dayPlanner.minimos` (solo el aviso) no llega a otro dispositivo.
        function tareaApartada(it, dia = currentPlannerDayKey()) {
            return !!it.apartada && !it.done && dia >= it.apartada.desde && dia <= it.apartada.hasta;
        }
        function enPausa(x, iso) { return (x.pausas || []).some(p => iso >= p.desde && iso <= p.hasta); }
        // La pausa de un viaje sigue a sus fechas (30-12). Lo ya pasado no se toca: es lo que dice que esos días no rompen la
        // racha. Sin viaje (borrado) queda sin fin, que no pausa nada, y vuelve si el viaje se recupera de la papelera.
        function ajustarPausasDeViajes() {
            const hoy = rutinaHoy();
            [...habits, ...recurringTasks].forEach(x => (x.pausas || []).forEach(p => {
                if (!p.viaje || (p.hasta && p.hasta < hoy)) return;
                const v = entries.find(e => e.id === p.viaje);
                if (!v?.startDate) { if (p.desde > hoy) p.hasta = ''; else if (p.hasta) { const ayer = servMasDias(hoy, -1); p.hasta = ayer < p.desde ? '' : ayer; } return; }
                const fin = v.endDate || v.startDate;
                if (p.desde > hoy || v.startDate > hoy || !p.hasta) p.desde = v.startDate;
                p.hasta = fin >= p.desde ? fin : '';
            }));
        }
        function minimosPeriodo() {
            const hoy = currentPlannerDayKey();
            if (dayPlanner.minimos?.hasta >= hoy) return dayPlanner.minimos;
            const marcas = [...Object.values(dayPlanner.days || {}).flat(), ...(dayPlanner.backlog || [])].map(t => !t.done && t.apartada)
                .concat([...recurringTasks, ...habits].flatMap(x => x.pausas || [])).filter(m => m && m.hasta >= hoy && !m.viaje);
            return marcas.sort((a, b) => b.hasta.localeCompare(a.hasta))[0] || null;
        }
        function renderMinimosAviso() {
            const p = minimosPeriodo(), hoy = currentPlannerDayKey();
            if (!p || p.desde > hoy) return '';
            return `<div class="minimos-aviso"><span>mínimos hasta el ${escapeHtml(fechaEs(p.hasta, { weekday: 'long', day: 'numeric' }))}. el resto está apartado y vuelve solo.</span> <button class="pl-enlace" onclick="openMinimos()">ver.</button></div>`;
        }

        // Lo que se enseña de un día del planificador: sin lo apartado.
        function plannerVisibles(offset) {
            const dia = currentPlannerDayKey(new Date(), offset);
            return plannerItemsForOffset(offset).filter(it => !tareaApartada(it, dia));
        }

        // Escritorio (01-01-2027): los tres días a la vez, sin tarjetas, con los huecos libres dichos en palabras. Los pendientes
        // sin día van abajo y se arrastran al hueco que se quiera (o se pulsan y se elige el día). El móvil tiene su vista.
        const PLANNER_DIAS = [['hoy', 0], ['mañana', 1], ['pasado', 2]];
        const plannerMinutos = h => { const [a, b] = String(h || '').split(':').map(Number); return (a || 0) * 60 + (b || 0); };
        const plannerHora = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
        function plannerLibre(min) {
            const h = Math.floor(min / 60), media = min % 60 >= 30, n = h === 1 ? 'una' : MAR_NUMEROS[h] || h;
            return h === 1 && media ? 'hora y media libre' : `${n} hora${h === 1 ? '' : 's'}${media ? ' y media' : ''} libre${h === 1 ? '' : 's'}`;
        }
        function renderPlannerHueco(offset, hora, texto) {
            return `<button type="button" class="pl-hueco" data-off="${offset}" data-hora="${hora}" title="añadir una tarea a las ${hora}" onclick="openAddPlannerItem('', ${offset}, '${hora}')">${texto}</button>`;
        }

        function renderPlannerFila(it, offset, pasada, enCurso) {
            const granate = enCurso || (it.arrastrado && !it.done);
            if (it.esEvento) return `
                <div class="pl-fila pl-evento a-${it.ambito} ${pasada ? 'pasada' : ''} ${enCurso ? 'granate' : ''}" role="button" tabindex="0" onclick="openEntryDetail('${jsAttr(it.id)}')">
                    <span class="pl-hora">${escapeHtml(it.time)}</span><i class="pl-punto" aria-hidden="true"></i>
                    <div class="pl-txt"><div class="pl-nombre">${escapeHtml(it.title)}</div>${it.sub && it.sub !== 'evento' ? `<div class="pl-nota">${escapeHtml(it.sub.replace(/^evento, /, ''))}</div>` : ''}</div>
                </div>`;
            const id = jsAttr(it.id);
            const titulo = it.valorarPeliculaId
                ? `<span class="planner-item-enlace" onclick="openEditEntry('${jsAttr(it.valorarPeliculaId)}')" title="Abrir la película para valorarla">${escapeHtml(it.title)}</span>`
                : `<span tabindex="0" role="button" onkeydown="if(event.key==='Enter'){event.preventDefault();openAddPlannerItem('${id}', ${offset})}">${escapeHtml(it.title)}</span>`;
            return `
                <div class="pl-fila a-${ambitoDe(it)} ${granate ? 'granate' : ''} ${it.done ? 'hecha' : ''}" data-id="${escapeHtml(it.id)}" onclick="plannerFilaClic(event, '${id}', ${offset})">
                    <span class="pl-hora">${escapeHtml(it.time || '')}</span>
                    <input type="checkbox" class="pl-check" ${it.done ? 'checked' : ''} onchange="togglePlannerItemDone('${id}', ${offset})" aria-label="${escapeHtml(it.title)}: hecha">
                    <div class="pl-txt">
                        <div class="pl-nombre">${prioEtiqueta(it.prioridad)}${titulo}${plannerSubCuenta(it)}${duracionChip(it)}${plazoChip(it)}</div>
                        ${it.arrastrado && !it.done ? '<div class="pl-nota granate">de otro día</div>' : ''}
                        ${it.notes ? `<div class="pl-nota">${escapeHtml(notaLegible(it.notes))}</div>` : ''}
                        ${it.done ? '' : luzAviso(it.title, servMasDias(currentPlannerDayKey(), offset), it.time)}
                        ${renderPlannerSubtasks(it, offset)}
                    </div>
                    <button class="planner-item-delete" title="Eliminar" aria-label="Eliminar ${escapeHtml(it.title)}" onclick="deletePlannerItem('${id}', ${offset})"><i class='ico ico-x' aria-hidden=true></i></button>
                </div>`;
        }

        function renderPlannerRecurrentes() {
            const today = currentPlannerDayKey();
            return recurringTasksDueToday().map(t => {
                const hecha = !!t.completadas?.[today], desde = !hecha && recurrenteAtrasadaDesde(t, today), id = jsAttr(t.id);
                return `<div class="pl-fila pl-recurrente a-dia ${hecha ? 'hecha' : ''}" data-id="${escapeHtml(t.id)}">
                    <span class="pl-hora"><i class="ico ico-repetir" title="se repite" aria-label="se repite"></i></span>
                    <input type="checkbox" class="pl-check" ${hecha ? 'checked' : ''} onchange="toggleRecurringTaskDoneToday('${id}')" aria-label="${escapeHtml(t.texto)}: hecha">
                    <div class="pl-txt"><div class="pl-nombre">${escapeHtml(t.texto)}</div>${desde ? `<div class="pl-nota">pendiente desde el ${fechaEs(desde, { weekday: 'short', day: 'numeric' })}.</div>` : ''}<button type="button" class="planner-subtask-add" onclick="pasarRecurrenteARutina('${id}')">pasar a rutina</button></div>
                </div>`;
            }).join('');
        }

        function renderPlannerDia(nombre, offset) {
            const todos = plannerVisibles(offset), eventos = plannerEventosDia(offset, todos), ahora = new Date(), esHoy = offset === 0;
            const ya = esHoy ? ahora.getHours() * 60 + ahora.getMinutes() : -1;
            const conHora = [...todos.filter(i => i.time), ...eventos.filter(e => e.time)].sort((a, b) => plannerMinutos(a.time) - plannerMinutos(b.time));
            const sinHora = [...eventos.filter(e => !e.time), ...todos.filter(i => !i.time).sort((a, b) => (PLANNER_PRIORIDAD_ORDEN[a.prioridad] ?? 3) - (PLANNER_PRIORIDAD_ORDEN[b.prioridad] ?? 3))];
            const enCurso = esHoy ? [...conHora].reverse().find(it => !it.done && plannerMinutos(it.time) <= ya) : null;
            const inicio = esHoy ? plannerMinutos(plannerHoraRedonda(ahora)) : 9 * 60;
            let libre = esHoy ? inicio : null, filas = '';
            conHora.forEach(it => {
                const m = plannerMinutos(it.time), fin = plannerMinutos(it.fin) > m ? plannerMinutos(it.fin) : m + (Number(it.duracion) || 60);
                if (libre !== null && m - libre >= 90) filas += renderPlannerHueco(offset, plannerHora(libre), plannerLibre(m - libre));
                filas += renderPlannerFila(it, offset, esHoy && m < ya, it === enCurso);
                libre = Math.max(libre ?? 0, fin);
            });
            const resto = libre ?? inicio;
            if (resto < 22 * 60) filas += renderPlannerHueco(offset, plannerHora(resto), conHora.length ? 'el resto, libre' : esHoy ? 'lo que queda, libre' : 'todo el día, libre');
            const recurrentes = esHoy ? renderPlannerRecurrentes() : '', today = currentPlannerDayKey();
            const due = esHoy ? recurringTasksDueToday() : [], total = todos.length + due.length, hechas = todos.filter(i => i.done).length + due.filter(t => t.completadas?.[today]).length;
            const cuenta = !hechas ? '' : hechas === total ? ', todo hecho' : `, ${MAR_NUMEROS[hechas] || hechas} hecha${hechas === 1 ? '' : 's'}`;
            return `
                <section class="pl-dia" data-off="${offset}">
                    <header class="pl-dia-cab"><h2>${nombre}.</h2><span>${escapeHtml(fechaEs(currentPlannerDayKey(ahora, offset), { weekday: 'long', day: 'numeric' }).replace(',', ''))}${cuenta}</span><button type="button" class="pl-mas" onclick="openAddPlannerItem('', ${offset})" aria-label="añadir una tarea, ${nombre}" title="+ tarea."><i class="ico ico-mas" aria-hidden="true"></i></button></header>
                    ${filas}
                    ${sinHora.length || recurrentes ? `<div class="pl-sinhora">sin hora</div>${sinHora.map(it => renderPlannerFila(it, offset)).join('')}${recurrentes}` : ''}
                </section>`;
        }

        function renderPlanner() {
            resetDayPlannerIfNeeded();
            const pie = renderPlannerVencen() + (typeof renderSiguientesPasos === 'function' ? renderSiguientesPasos() : '');
            return `
            <div class="planner-view pl3">
                <div class="pl-acciones">
                    <button class="pl-btn" onclick="openManageRecurringTasks()">recurrentes.</button>
                    <button class="pl-btn pl-btn-menu" onclick="plannerMenu(this)" aria-label="más opciones del día" aria-haspopup="menu" title="más opciones"><i class="ico ico-puntos" aria-hidden="true"></i></button>
                </div>
                ${renderMinimosAviso()}
                <div class="pl-tres">${PLANNER_DIAS.map(([n, o]) => renderPlannerDia(n, o)).join('')}</div>
                ${renderPlannerBacklog()}
                ${pie ? `<div class="pl-pie">${pie}</div>` : ''}
                <div class="pl-sueltos">${renderLuzBoton(currentPlannerDayKey())}${renderEnEsteDiaBoton()}</div>
            </div>`;
        }

        // "Tareas pendientes." — un backlog sin día ni hora, aparte de la
        // timeline (que siempre exige ambos). Vive fuera de dayPlanner.days
        // porque no pertenece a ningún día: se ve igual sin importar la
        // pestaña (hoy/mañana/pasado mañana) que tengas seleccionada.
        // "→ hoy" la convierte en un evento normal de la timeline de hoy
        // cuando por fin le toca hacerse.
        // Las ya hechas no se quedan a la vista para siempre: se esconden y
        // un botón las enseña cuando hace falta (se recuerda por dispositivo).
        let backlogVerHechas = false;
        try { backlogVerHechas = localStorage.getItem('bitacora_backlog_hechas') === '1'; } catch (_) { /* sin almacenamiento */ }

        // «mostrar completadas» enseña solo las completadas hoy (día de 4:00 a 4:00). Antes enseñaba todas, de cualquier
        // día, y como la elección se recuerda en el dispositivo, las de hace días se quedaban siempre a la vista.
        function backlogHechaHoy(it) {
            return !!it.done && typeof it.hechaEn === 'number' && isoLocal(new Date(it.hechaEn - 4 * 3600e3)) === currentPlannerDayKey();
        }
        function backlogVisibles() {
            return dayPlanner.backlog.filter(it => !tareaApartada(it) && (!it.done || (backlogVerHechas && backlogHechaHoy(it))));
        }

        function backlogBotonHechas(clase) {
            const n = dayPlanner.backlog.filter(backlogHechaHoy).length;
            if (!n) return '';
            return `<button class="${clase}" onclick="alternarBacklogHechas()">${backlogVerHechas ? 'ocultar completadas.' : `mostrar completadas (${n}).`}</button>`;
        }

        function alternarBacklogHechas() {
            backlogVerHechas = !backlogVerHechas;
            try { localStorage.setItem('bitacora_backlog_hechas', backlogVerHechas ? '1' : '0'); } catch (_) { /* sin almacenamiento */ }
            render();
        }

        function renderPlannerBacklog() {
            resetDayPlannerIfNeeded();
            const items = backlogVisibles();
            return `
            <section class="pl-sindia">
                <header><h3>pendientes sin día.</h3><span>${items.some(it => !it.done) ? 'arrástralas al hueco que quieras' : dayPlanner.backlog.some(it => tareaApartada(it)) ? 'apartadas por la semana de mínimos' : 'lo que quieras hacer sin ponerle día todavía'}</span></header>
                <div class="pl-fichas">
                    ${items.map(it => `<div class="pl-ficha a-${ambitoDe(it)} ${it.done ? 'hecha' : ''}" data-id="${escapeHtml(it.id)}" ${it.done ? '' : `onpointerdown="pendienteArrastrar(event, '${jsAttr(it.id)}')"`}>
                        <input type="checkbox" class="pl-check" ${it.done ? 'checked' : ''} onchange="toggleBacklogTaskDone('${jsAttr(it.id)}')" aria-label="${escapeHtml(it.title)}: hecha">
                        <button type="button" aria-haspopup="menu" title="${escapeHtml(notaLegible(it.notes || '') || 'ponerle día')}" onclick="pendienteMenu(this, '${jsAttr(it.id)}')">${escapeHtml(it.title)}${duracionChip(it)}${plazoChip(it)}</button>
                    </div>`).join('')}
                    <button class="pl-ficha-mas" onclick="openAddBacklogTask()">+ añadir.</button>
                    ${backlogBotonHechas('pl-ficha-mas')}
                </div>
            </section>`;
        }
        function pendienteMenu(boton, id) {
            if (Date.now() - pendienteMovidoEn < 400) return;
            const it = dayPlanner.backlog.find(x => x.id === id);
            abrirMenuAcciones(boton, [...(it?.done ? [] : [['hoy.', () => asignarPendiente(id, 0, plannerHoraRedonda())], ['mañana.', () => asignarPendiente(id, 1, '')], ['pasado mañana.', () => asignarPendiente(id, 2, '')]]), ['eliminar.', () => deleteBacklogTask(id)]]);
        }

        // Con el ratón, de la ficha a un hueco (con su hora) o a cualquier parte de un día (sin hora). Con el dedo se pulsa y se
        // elige: arrastrar competiría con el scroll.
        let pendienteMovidoEn = 0;
        function pendienteArrastrar(e, id) {
            if (e.button || e.pointerType === 'touch' || e.target.closest('input')) return;
            const ficha = e.currentTarget, r = ficha.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY;
            let fantasma = null, destino = null;
            const mover = ev => {
                if (!fantasma) {
                    if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
                    fantasma = ficha.cloneNode(true);
                    fantasma.classList.add('volando');
                    document.body.appendChild(fantasma);
                    ficha.classList.add('fuera');
                    document.body.classList.add('pl-arrastrando');
                }
                fantasma.style.transform = `translate(${r.left + ev.clientX - x0}px, ${r.top + ev.clientY - y0}px)`;
                const bajo = document.elementFromPoint(ev.clientX, ev.clientY), nuevo = bajo?.closest('.pl-hueco') || bajo?.closest('.pl-dia') || null;
                if (nuevo !== destino) { destino?.classList.remove('destino'); destino = nuevo; destino?.classList.add('destino'); }
            };
            const acabar = ev => {
                window.removeEventListener('pointermove', mover);
                window.removeEventListener('pointerup', acabar);
                window.removeEventListener('pointercancel', acabar);
                if (!fantasma) return;
                pendienteMovidoEn = Date.now();
                fantasma.remove();
                ficha.classList.remove('fuera');
                document.body.classList.remove('pl-arrastrando');
                destino?.classList.remove('destino');
                if (destino && ev.type === 'pointerup') asignarPendiente(id, Number(destino.dataset.off), destino.dataset.hora || '');
            };
            window.addEventListener('pointermove', mover);
            window.addEventListener('pointerup', acabar);
            window.addEventListener('pointercancel', acabar);
        }

        function renderPlannerVencen() {
            const lista = plannerVencenPronto(0);
            if (!lista.length) return '';
            return `
            <div class="planner-backlog pl-vencen">
                <div class="planner-backlog-head"><div class="planner-backlog-title">vence pronto.</div></div>
                ${lista.map(({ it, offset }) => `
                <div class="planner-backlog-row" onclick="if(!event.target.closest('input,button'))openAddPlannerItem('${jsAttr(it.id)}', ${offset})">
                    <input type="checkbox" class="planner-item-check" onchange="togglePlannerItemDone('${jsAttr(it.id)}', ${offset})" aria-label="${escapeHtml(it.title)}: hecha">
                    <div class="planner-backlog-row-body">
                        <div class="planner-backlog-row-title">${escapeHtml(it.title)}${plazoChip(it)}</div>
                        <div class="planner-backlog-row-notes">${escapeHtml(plazoPlanificada(offset))}</div>
                    </div>
                </div>`).join('')}
            </div>`;
        }

        function openAddBacklogTask() {
            showModal(`
                <div class="modal-title">nueva tarea pendiente</div>
                <div class="modal-label">Título</div>
                <input id="backlog-task-title" class="modal-input" type="text" placeholder="¿Qué tienes pendiente?">
                <div class="modal-label">Notas (opcional)</div>
                <textarea id="backlog-task-notes" class="modal-input" rows="2" placeholder="Detalles adicionales..."></textarea>
                ${duracionCampo(null)}
                ${plazoCampos(null)}
                <button class="btn-modal-primary" onclick="saveBacklogTask()">añadir a pendientes.</button>
            `);
            enfocarSiTeclado(() => document.getElementById('backlog-task-title'));
        }

        async function saveBacklogTask() {
            const title = document.getElementById('backlog-task-title')?.value.trim() || '';
            const notes = document.getElementById('backlog-task-notes')?.value.trim() || '';
            if (!title) { showToast('Indica un título', true); return; }
            resetDayPlannerIfNeeded();
            const plazo = plazoLeer();
            dayPlanner.backlog.unshift(plazoPoner(duracionPoner({ id: 'backlog_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7), title, notes, done: false }, duracionLeer()), plazo.fecha, plazo.hora));
            closeModal();
            if (currentView === 'planner') render();
            try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        async function toggleBacklogTaskDone(id) {
            resetDayPlannerIfNeeded();
            const item = dayPlanner.backlog.find(it => it.id === id);
            if (!item) return;
            item.done = !item.done;
            if (item.done) item.hechaEn = Date.now(); else delete item.hechaEn;
            // Una tarea de un proyecto o de una lista puede acabar aquí (cierre tranquilo): se marca también en su sitio.
            if (item.proyectoTareaId && typeof proyectoTareaDesdePlanner === 'function') proyectoTareaDesdePlanner(item.proyectoId, item.proyectoTareaId, item.done);
            if (item.listaTareaId && typeof listaTareaDesdePlanner === 'function') listaTareaDesdePlanner(item.listaId, item.listaTareaId, item.done);
            plannerTemaHecho(item);
            if (currentView === 'planner') renderConFoco();
            try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        async function deleteBacklogTask(id) {
            resetDayPlannerIfNeeded();
            dayPlanner.backlog = dayPlanner.backlog.filter(it => it.id !== id);
            if (currentView === 'planner') render();
            try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        // Pone día (y hora, si la trae) a una tarea pendiente.
        async function asignarPendiente(id, offset, time) {
            resetDayPlannerIfNeeded();
            const item = dayPlanner.backlog.find(it => it.id === id);
            if (!item) return;
            const { apartada, ...resto } = item;
            plannerItemsForOffset(offset).push({ ...resto, id: 'planner_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7), time, notes: item.notes || '', done: false });
            dayPlanner.backlog = dayPlanner.backlog.filter(it => it.id !== id);
            if (currentView === 'planner') render();
            try { await saveData(); showToast(`Para ${['hoy', 'mañana', 'pasado mañana'][offset]}${time ? ` a las ${time}` : ''}`); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }
        function scheduleBacklogTaskToday(id) { return asignarPendiente(id, 0, plannerHoraRedonda()); }

        // Subtareas de un elemento del planificador: mismo patrón que las
        // tareas de un proyecto, pero por ítem del día. Desde el 22-11 con el círculo y el contador de las listas de
        // Panorama, y «+ subtarea» abre un campo en la propia tarea en vez de un prompt().
        let plannerSubNueva = null;
        function plannerSubCuenta(it) {
            const subs = Array.isArray(it.subtasks) ? it.subtasks : [];
            if (!subs.length) return '';
            const hechas = subs.filter(x => x.done).length;
            return ` <span class="lst-cuenta planner-sub-cuenta${hechas === subs.length ? ' lleno' : ''}" title="subtareas hechas">${hechas}/${subs.length}</span>`;
        }
        function renderPlannerSubtasks(it, offset) {
            const subtasks = Array.isArray(it.subtasks) ? it.subtasks : [];
            const abierta = plannerSubNueva && plannerSubNueva.id === it.id && plannerSubNueva.offset === offset;
            return `
                <div class="planner-item-subtasks">
                    ${subtasks.map(st => `
                        <label class="planner-subtask-row">
                            <button type="button" class="planner-sub-check${st.done ? ' on' : ''}" role="checkbox" aria-checked="${!!st.done}" aria-label="${escapeHtml(st.text)}: hecha" onclick="togglePlannerSubtaskDone('${it.id}','${st.id}',${offset})"></button>
                            <span class="${st.done ? 'done' : ''}">${escapeHtml(st.text)}</span>
                        </label>`).join('')}
                    ${abierta ? `<input type="text" class="planner-sub-nueva" placeholder="nueva subtarea." aria-label="nueva subtarea" onkeydown="plannerSubTecla(event, '${it.id}', ${offset})" onblur="plannerSubSoltar(this, '${it.id}', ${offset})">` : ''}
                    <button type="button" class="planner-subtask-add" onclick="addPlannerSubtask('${it.id}',${offset})">+ subtarea</button>
                </div>`;
        }

        function addPlannerSubtask(itemId, offset) {
            // El móvil la añade desde la hoja de la tarea, sin la vista de escritorio a la vista: ahí sigue el prompt().
            if (currentView !== 'planner' || (typeof isMobileStandaloneMode === 'function' && isMobileStandaloneMode())) {
                const texto = prompt('Nueva subtarea');
                if (texto && texto.trim()) plannerSubGuardar(itemId, offset, texto).then(() => render());
                return;
            }
            plannerSubNueva = { id: itemId, offset };
            if (currentView === 'planner') render();
            requestAnimationFrame(() => document.querySelector('.planner-sub-nueva')?.focus());
        }
        async function plannerSubGuardar(itemId, offset, texto) {
            const item = plannerItemsForOffset(offset).find(it => it.id === itemId);
            if (!item || !texto.trim()) return false;
            item.subtasks = Array.isArray(item.subtasks) ? item.subtasks : [];
            item.subtasks.push({ id: 'sub_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), text: texto.trim(), done: false });
            try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
            return true;
        }
        function plannerSubTecla(e, itemId, offset) {
            if (e.isComposing) return;
            if (e.key === 'Escape') { e.preventDefault(); plannerSubNueva = null; e.target.value = ''; e.target.blur(); return; }
            if (e.key !== 'Enter') return;
            e.preventDefault();
            const texto = e.target.value;
            e.target.value = '';
            // Enter deja el campo abierto para la siguiente, como en las listas.
            plannerSubGuardar(itemId, offset, texto);
            if (currentView === 'planner') render();
            requestAnimationFrame(() => document.querySelector('.planner-sub-nueva')?.focus());
        }
        function plannerSubSoltar(input, itemId, offset) {
            if (!input.isConnected || document.activeElement === input) return;
            const texto = input.value;
            plannerSubNueva = null;
            input.value = '';
            plannerSubGuardar(itemId, offset, texto);
            setTimeout(() => { if (currentView === 'planner' && !document.querySelector('.planner-sub-nueva:focus')) render(); }, 0);
        }

        async function togglePlannerSubtaskDone(itemId, subtaskId, offset) {
            const item = plannerItemsForOffset(offset).find(it => it.id === itemId);
            const sub = item?.subtasks?.find(s => s.id === subtaskId);
            if (!sub) return;
            sub.done = !sub.done;
            if (currentView === 'planner') renderConFoco();
            try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        // Prioridad de cada tarea: color en el borde y en el círculo, y orden
        // dentro de "sin hora.". Sin elegir, la tarea no lleva color.
        const PLANNER_PRIORIDAD_ORDEN = { alta: 0, media: 1, baja: 2 };

        // Crear y editar comparten modal. La hora es opcional: sin hora, la
        // tarea va al bloque "sin hora." del día, ordenada por prioridad.
        // La prioridad, escrita delante del nombre y en su color (el usuario la quería a la vista, 05-11).
        function prioEtiqueta(p) {
            const nombre = { alta: 'Alta', media: 'Media', baja: 'Baja' }[p];
            return nombre ? `<span class="prio-etq prio-${p}">${nombre}</span> ` : '';
        }

        // Fecha límite (3.5, como el deadlineDate de Super Productivity): el día en que se hace una tarea y su plazo van
        // aparte. `fechaLimite` (AAAA-MM-DD) y `horaLimite` (HH:MM, opcional) dentro de cada tarea, en los días y en las
        // sin día; sin plazo no se guarda la clave. «vence pronto.» enseña las de otros días que vencen en
        // PLAZO_PRONTO_DIAS, sin repetir las del día que se ve (Estudios: un trabajo va el día de entrega, sin hora).
        const PLAZO_PRONTO_DIAS = 3;
        function plazoDias(it) {
            if (!it || !/^\d{4}-\d{2}-\d{2}$/.test(it.fechaLimite || '')) return null;
            return Math.round((new Date(it.fechaLimite + 'T12:00:00') - new Date(currentPlannerDayKey() + 'T12:00:00')) / 864e5);
        }
        function plazoTexto(it) {
            const n = plazoDias(it);
            if (n == null) return '';
            const hora = /^\d{2}:\d{2}$/.test(it.horaLimite || '') ? ' ' + it.horaLimite : '';
            if (n < -1) return `venció hace ${-n} días`;
            if (n === -1) return 'venció ayer';
            if (n === 0) return 'vence hoy' + hora;
            if (n === 1) return 'vence mañana' + hora;
            const d = new Date(it.fechaLimite + 'T12:00:00');
            return `entrega ${fechaEs(d, { weekday: 'short' }).replace('.', '')} ${d.getDate()}${hora}`;
        }
        function plazoChip(it) {
            const n = plazoDias(it);
            if (n == null || it.done) return '';
            return ` <span class="plazo-chip${n <= 0 ? ' urgente' : ''}" title="fecha límite">${escapeHtml(plazoTexto(it))}</span>`;
        }
        function plazoPoner(it, fecha, hora) {
            if (/^\d{4}-\d{2}-\d{2}$/.test(fecha || '')) {
                it.fechaLimite = fecha;
                if (/^\d{2}:\d{2}$/.test(hora || '')) it.horaLimite = hora; else delete it.horaLimite;
            } else { delete it.fechaLimite; delete it.horaLimite; }
            return it;
        }
        // Las de días posteriores al que se ve que vencen pronto o ya vencieron, con el desplazamiento de su día.
        function plannerVencenPronto(offsetVisto = 0) {
            resetDayPlannerIfNeeded();
            const visto = currentPlannerDayKey(new Date(), offsetVisto);
            const hoyMs = new Date(currentPlannerDayKey() + 'T12:00:00');
            const r = [];
            Object.keys(dayPlanner.days).forEach(k => {
                if (k <= visto) return;
                (dayPlanner.days[k] || []).forEach(it => {
                    const n = plazoDias(it);
                    if (n == null || it.done || n > PLAZO_PRONTO_DIAS) return;
                    r.push({ it, offset: Math.round((new Date(k + 'T12:00:00') - hoyMs) / 864e5) });
                });
            });
            return r.sort((a, b) => (a.it.fechaLimite + (a.it.horaLimite || '99')).localeCompare(b.it.fechaLimite + (b.it.horaLimite || '99')));
        }
        // Duración opcional (28-12): `duracion`, en minutos, dentro de cada tarea; sin ella no se guarda la clave. La usa
        // «lo que cabe» (js/bajo-demanda/dia.js), que solo resta lo que de verdad dice cuánto ocupa.
        const DURACIONES_TAREA = [5, 10, 15, 20, 30, 45, 60, 75, 90, 120, 150, 180, 240];
        function duracionDe(it) { const n = Math.round(Number(it?.duracion)); return n > 0 && n <= 1440 ? n : 0; }
        function duracionTexto(min) {
            const h = Math.floor(min / 60), m = min % 60;
            return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
        }
        function duracionPoner(it, min) {
            const n = duracionDe({ duracion: min });
            if (n) it.duracion = n; else delete it.duracion;
            return it;
        }
        function duracionChip(it) {
            const n = duracionDe(it);
            return n && !it.done ? ` <span class="plazo-chip" title="lo que dura">${duracionTexto(n)}</span>` : '';
        }
        function duracionCampo(it) {
            const n = duracionDe(it);
            const lista = n && !DURACIONES_TAREA.includes(n) ? [...DURACIONES_TAREA, n].sort((a, b) => a - b) : DURACIONES_TAREA;
            return `<div class="modal-label">Cuánto dura (opcional)</div>
                <select id="planner-duracion" class="modal-input" aria-label="cuánto dura"><option value="">sin decirlo.</option>${lista.map(m => `<option value="${m}" ${m === n ? 'selected' : ''}>${duracionTexto(m)}</option>`).join('')}</select>`;
        }
        function duracionLeer() { return document.getElementById('planner-duracion')?.value || ''; }

        function plazoPlanificada(offset) {
            if (offset === 1) return 'planificada mañana.';
            if (offset === 2) return 'planificada pasado mañana.';
            return `planificada el ${new Date(currentPlannerDayKey(new Date(), offset) + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric' })}.`;
        }
        function plazoCampos(it) {
            return `<div class="modal-label">Fecha límite (opcional)</div>
                <div class="planner-hora-fila">
                    <input id="planner-plazo-fecha" class="modal-input" type="date" value="${escapeHtml(it?.fechaLimite || '')}" aria-label="fecha límite">
                    <input id="planner-plazo-hora" class="modal-input" type="time" value="${escapeHtml(it?.horaLimite || '')}" aria-label="hora límite (opcional)">
                </div>`;
        }
        function plazoLeer() {
            return { fecha: document.getElementById('planner-plazo-fecha')?.value || '', hora: document.getElementById('planner-plazo-hora')?.value || '' };
        }

        function openAddPlannerItem(id, off = plannerDayOffset, hora = '') {
            const offset = off;
            const it = id ? plannerItemsForOffset(offset).find(x => x.id === id) : null;
            const defaultTime = hora || (offset === 0 ? plannerHoraRedonda() : '09:00');
            const titleSuffix = offset === 0 ? 'de hoy' : (offset === 1 ? 'de mañana' : 'de pasado mañana');
            window._plannerBorrador = { sinHora: it ? !it.time : false, prioridad: it?.prioridad || '' };
            const b = window._plannerBorrador;
            showModal(`
                <div class="modal-title">${it ? 'tarea.' : `+ tarea ${titleSuffix}`}</div>
                ${edSec('lo principal.', `
                <div class="modal-label">Título</div>
                <input id="planner-item-title" class="modal-input" type="text" placeholder="¿Qué vas a hacer?" value="${escapeHtml(it?.title || '')}">
                <div class="modal-label">Prioridad</div>
                <div class="profe-dias-elegir planner-prioridades">${[['', 'ninguna.'], ['alta', 'alta.'], ['media', 'media.'], ['baja', 'baja.']].map(([k, t]) => `<button type="button" class="profe-chip ${k ? `prioridad-chip-${k}` : ''} ${b.prioridad === k ? 'activa' : ''}" onclick="window._plannerBorrador.prioridad='${k}';this.parentNode.querySelectorAll('.profe-chip').forEach(x=>x.classList.toggle('activa',x===this))">${t}</button>`).join('')}</div>`)}
                ${edSec('cuándo.', `
                <div class="modal-label">Hora</div>
                <div class="planner-hora-fila">
                    <input id="planner-item-time" class="modal-input" type="time" value="${it?.time || defaultTime}" ${b.sinHora ? 'disabled' : ''}>
                    <button type="button" class="profe-chip ${b.sinHora ? 'activa' : ''}" onclick="plannerSinHora(this)">sin hora.</button>
                </div>
                ${duracionCampo(it)}
                ${it?.linkedAssignmentId ? '' : plazoCampos(it)}`)}
                ${edSec('notas.', `
                <div class="modal-label">Notas (opcional)</div>
                <textarea id="planner-item-notes" class="modal-input" rows="2" placeholder="Detalles adicionales...">${escapeHtml(it?.notes || '')}</textarea>`)}
                <button class="btn-modal-primary" onclick="savePlannerItem(${offset}, '${it?.id || ''}')">${it ? 'guardar.' : 'añadir.'}</button>
                ${it ? `<button class="btn-secondary" style="margin-top:8px;color:var(--c-dc2626)" onclick="closeModal();deletePlannerItem('${it.id}', ${offset})">eliminar tarea.</button>` : ''}
            `);
            modoCapa('editor');
            if (!it) enfocarSiTeclado(() => document.getElementById('planner-item-title'));
        }

        function plannerSinHora(btn) {
            const b = window._plannerBorrador;
            b.sinHora = !b.sinHora;
            btn.classList.toggle('activa', b.sinHora);
            const t = document.getElementById('planner-item-time');
            if (t) t.disabled = b.sinHora;
        }

        async function savePlannerItem(offset = plannerDayOffset, id = '') {
            const b = window._plannerBorrador || {};
            const time = b.sinHora ? '' : (document.getElementById('planner-item-time')?.value || '');
            const title = document.getElementById('planner-item-title')?.value.trim() || '';
            const notes = document.getElementById('planner-item-notes')?.value.trim() || '';
            if (!title) { showToast('Escribe la tarea', true); return; }
            const datos = { time, title, notes, prioridad: b.prioridad || undefined };
            const existente = id && plannerItemsForOffset(offset).find(x => x.id === id);
            const plazo = plazoLeer(), duracion = duracionLeer();
            if (existente) {
                duracionPoner(Object.assign(existente, datos), duracion);
                // El plazo de un trabajo de Estudios es su entrega: se cambia allí (el modal no lleva los campos).
                if (!existente.linkedAssignmentId) plazoPoner(existente, plazo.fecha, plazo.hora);
            } else plannerItemsForOffset(offset).push(plazoPoner(duracionPoner({ id: 'planner_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7), ...datos, done: false }, duracion), plazo.fecha, plazo.hora));
            closeModal();
            if (currentView === 'planner') render(); else renderMobileShell();
            try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        async function deletePlannerItem(id, offset = plannerDayOffset) {
            const key = currentPlannerDayKey(new Date(), offset);
            resetDayPlannerIfNeeded();
            if (Array.isArray(dayPlanner.days[key])) {
                // Una tarea que viene de un trabajo de Estudios se recrea en
                // cada carga (syncAssignmentPlannerItem): borrarla aquí solo
                // no bastaba, volvía al recargar. Se marca en el propio
                // trabajo que el usuario no la quiere en el planificador.
                const borrada = dayPlanner.days[key].find(it => it.id === id);
                if (borrada?.linkedAssignmentId) {
                    const trabajo = findAssignmentById(borrada.linkedAssignmentId);
                    if (trabajo) trabajo.fueraDelPlanificador = true;
                }
                dayPlanner.days[key] = dayPlanner.days[key].filter(it => it.id !== id);
            }
            if (currentView === 'planner') render();
            try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        // Al marcar desde el móvil la fila ya cambió al momento (mobileMarcarAlMomento): lo demás se rehace después de pintar.
        let mobileMarcarRapido = false;
        function repintarMarcar() {
            if (!['planner', 'calendar', 'home'].includes(currentView)) return;
            if (!mobileMarcarRapido) { renderConFoco(); return; }
            mobileMarcarRapido = false;
            repintarTrasPintar();
        }

        // Marcar con el teclado repintaba la vista y el foco se iba al principio de la página: vuelve a la misma casilla
        // o, si ya no se enseña, a la que ocupa su sitio. Con el ratón no hace falta (:focus-visible).
        const PLANNER_CASILLAS = '#content input[type="checkbox"], #content [role="checkbox"]';
        function renderConFoco() {
            const accion = el => el.getAttribute('onchange') || el.getAttribute('onclick');
            const el = document.activeElement;
            const indice = el?.matches?.(':focus-visible') ? [...document.querySelectorAll(PLANNER_CASILLAS)].indexOf(el) : -1;
            const clave = indice >= 0 ? accion(el) : '';
            render();
            if (indice < 0 || el.isConnected) return;
            const casillas = [...document.querySelectorAll(PLANNER_CASILLAS)];
            (casillas.find(x => accion(x) === clave) || casillas[Math.min(indice, casillas.length - 1)])?.focus({ preventScroll: true });
        }

        // Contrato compartido con la app de iPhone (Completado en Operaciones.swift, completionSchema 1). Sin fecha prevista
        // segura (arrastrada antes de guardarla, o sin día), plannedDate va a null y no cuenta en la puntualidad.
        function camposCompletado(item, diaKey) {
            const prevista = item.fechaPrevista || (item.arrastrado || !diaKey ? null : diaKey);
            return { taskId: item.id, plannedDate: prevista, completedDate: currentPlannerDayKey(), automaticCarry: !!(item.fechaPrevista || item.arrastrado), source: 'pwa', completionSchema: 1 };
        }

        // Las tareas que salen de repartir el temario (Repaso) marcan también su tema.
        function plannerTemaHecho(item) {
            const tema = item.temaId && (estudiar?.temas || []).find(t => t.id === item.temaId);
            if (tema) tema.hecho = item.done;
        }

        async function togglePlannerItemDone(id, offset = plannerDayOffset) {
            const item = plannerItemsForOffset(offset).find(it => it.id === id);
            if (!item) return;
            item.done = !item.done;
            if (item.done) item.hechaEn = Date.now(); else delete item.hechaEn;

            // Si es un trabajo enlazado desde Estudios, el propio trabajo
            // guarda si está hecho — es la única copia que sobrevive una
            // vez el día pasa y esta tarea del planificador se archiva
            // (se borra). Sin esto, la siguiente sincronización no tenía
            // forma de saber que ya estaba hecha y la resucitaba pendiente.
            if (item.linkedAssignmentId) {
                const assignment = findAssignmentById(item.linkedAssignmentId);
                if (assignment) assignment.done = item.done;
            }
            if (item.proyectoTareaId && typeof proyectoTareaDesdePlanner === 'function') proyectoTareaDesdePlanner(item.proyectoId, item.proyectoTareaId, item.done);
            if (item.listaTareaId && typeof listaTareaDesdePlanner === 'function') listaTareaDesdePlanner(item.listaId, item.listaTareaId, item.done);
            plannerTemaHecho(item);

            // Al completarla, queda constancia como evento en el calendario
            // (con la fecha real en que se completó); al desmarcarla, se retira.
            const doneEntryId = 'planner_done_' + item.id;
            entries = entries.filter(e => e.id !== doneEntryId);
            if (item.done) {
                entries.push({
                    id: doneEntryId,
                    type: 'event',
                    eventType: 'otro',
                    title: 'Completado: ' + item.title,
                    date: todayISO(),
                    time: item.time || '',
                    place: '',
                    notes: item.notes || '',
                    category: 'Planificador',
                    calendarLog: true,
                    ...camposCompletado(item, currentPlannerDayKey(new Date(), offset))
                });
            }
            filteredEntries = [...entries];

            repintarMarcar();
            try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        // ------------------------------------------------------------
        //  TAREAS RECURRENTES (diaria / semanal / mensual)
        // ------------------------------------------------------------
        const RECURRING_FREQ_LABELS = { diaria: 'Todos los días', semanal: 'Cada semana', mensual: 'Cada mes' };
        const RECURRING_WEEKDAY_LABELS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

        // Dos opciones (3.5), las dos sin copias: «desdeCompletada» (solo con intervalo) cuenta los N días desde la
        // última vez que se marcó, no desde una fecha fija, y hasta hacerla sigue pendiente; «sinAmontonar» deja
        // pendiente el último día que tocaba y no se hizo (uno solo, aunque pasen más) hasta marcarla. Sin ellas, lo
        // no hecho desaparece al día siguiente, como siempre. `creada` evita que una nueva traiga uno de antes.
        // «Hoy» es el día del planificador (de 4:00 a 4:00): a la 1:10 aún se ve ayer, y lo que se marca es de ayer.
        function isRecurringTaskDueToday(task, dateStr = currentPlannerDayKey()) {
            if (!task.activo) return false;
            if (enPausa(task, dateStr)) return !!task.completadas?.[dateStr];
            const desdeHecha = task.desdeCompletada && task.frecuencia === 'intervalo' && task.intervaloDias > 0;
            if (task.completadas?.[dateStr] && (desdeHecha || task.sinAmontonar)) return true;
            if (desdeHecha) return dateStr >= recurrenteSiguiente(task, dateStr);
            if (recurrenteTocaFecha(task, dateStr)) return true;
            return !!task.sinAmontonar && !!recurrenteAtrasadaDesde(task, dateStr);
        }

        function recurrenteUltimaHecha(task, antesDe) {
            return Object.keys(task.completadas || {}).filter(k => k < antesDe && task.completadas[k]).sort().pop() || '';
        }

        function recurrenteSiguiente(task, dateStr) {
            const ultima = recurrenteUltimaHecha(task, dateStr);
            if (!ultima) return task.intervaloInicio || task.creada || dateStr;
            const d = new Date(ultima + 'T12:00:00');
            d.setDate(d.getDate() + task.intervaloDias);
            return isoLocal(d);
        }

        // El último día que tocaba antes de dateStr si se quedó sin hacer (nada marcado desde entonces), o ''.
        function recurrenteAtrasadaDesde(task, dateStr) {
            if (task.desdeCompletada && task.frecuencia === 'intervalo' && task.intervaloDias > 0) {
                const s = recurrenteSiguiente(task, dateStr);
                return s < dateStr && !task.completadas?.[dateStr] ? s : '';
            }
            if (!task.sinAmontonar || recurrenteTocaFecha(task, dateStr)) return '';
            const ultima = recurrenteUltimaHecha(task, dateStr);
            const d = new Date(dateStr + 'T12:00:00');
            for (let i = 0; i < 366; i++) {
                d.setDate(d.getDate() - 1);
                const iso = isoLocal(d);
                if (iso <= ultima || (task.creada && iso < task.creada)) return '';
                if (recurrenteTocaFecha(task, iso)) return iso;
            }
            return '';
        }

        function recurrenteTocaFecha(task, dateStr) {
            const d = new Date(dateStr + 'T12:00:00');
            if (task.frecuencia === 'diaria') return true;
            if (task.frecuencia === 'semanal') {
                const dias = Array.isArray(task.diasSemana) && task.diasSemana.length ? task.diasSemana : [task.diaSemana];
                return dias.includes(d.getDay());
            }
            // Un mes sin ese día (29, 30 o 31) la pone en el último, como los cargos: antes se la saltaba.
            if (task.frecuencia === 'mensual') return d.getDate() === Math.min(task.diaMes, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate());
            if (task.frecuencia === 'intervalo') {
                if (!task.intervaloInicio || !(task.intervaloDias > 0)) return false;
                const start = new Date(task.intervaloInicio + 'T12:00:00');
                const diffDays = Math.round((d - start) / 86400000);
                return diffDays >= 0 && diffDays % task.intervaloDias === 0;
            }
            return false;
        }

        function recurringTasksDueToday() {
            const today = currentPlannerDayKey();
            return recurringTasks.filter(t => isRecurringTaskDueToday(t, today));
        }

        async function toggleRecurringTaskDoneToday(id) {
            const task = recurringTasks.find(t => t.id === id);
            if (!task) return;
            const today = currentPlannerDayKey();
            task.completadas = task.completadas || {};
            task.completadas[today] = !task.completadas[today];
            task.hechaEn = task.completadas[today] ? { dia: today, cuando: Date.now() } : undefined;

            // Igual que con los eventos del planificador: cada día que se
            // completa una recurrente queda su propio evento en el calendario.
            const doneEntryId = 'recurring_done_' + task.id + '_' + today;
            entries = entries.filter(e => e.id !== doneEntryId);
            if (task.completadas[today]) {
                entries.push({
                    id: doneEntryId,
                    type: 'event',
                    eventType: 'otro',
                    title: 'Completado: ' + task.texto,
                    date: today,
                    time: '',
                    place: '',
                    notes: 'Tarea recurrente',
                    category: 'Tareas recurrentes',
                    calendarLog: true
                });
            }
            filteredEntries = [...entries];

            repintarMarcar();
            try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        function openManageRecurringTasks() {
            recurrenteEditando = null;
            showModal(`
                <div class="modal-title">Tareas recurrentes</div>
                <div style="font-size:11px;color:var(--text-secondary);margin-bottom:14px">Se repiten solas cada día/semana/mes; marcarlas hecha un día no las completa para siempre.</div>
                <div class="modal-label">Texto</div>
                <input id="recurring-texto" class="modal-input" placeholder="Ej: Sacar la basura">
                <div class="modal-label">Frecuencia</div>
                <select id="recurring-frecuencia" class="modal-input" onchange="updateRecurringFreqFields()">
                    <option value="diaria">Todos los días</option>
                    <option value="semanal">Días concretos de la semana</option>
                    <option value="mensual">Cada mes</option>
                    <option value="intervalo">Cada N días</option>
                </select>
                <div id="recurring-freq-extra"></div>
                <label class="recurrente-opcion" id="recurring-desde-hecha-fila" hidden><input type="checkbox" id="recurring-desde-hecha"> <span><b>repetir desde que la completo.</b> La siguiente sale N días después del día en que la marques, no en fecha fija.</span></label>
                <label class="recurrente-opcion"><input type="checkbox" id="recurring-sin-amontonar"> <span><b>no amontonar las atrasadas.</b> Si un día no la haces, sigue pendiente, una sola, hasta que la marques.</span></label>
                <button class="btn-modal-primary" id="recurring-guardar" onclick="saveRecurringTask()">añadir.</button>
                <div class="modal-label" style="margin-top:18px">Ya creadas</div>
                <div id="recurring-tasks-list">${renderRecurringTasksManageList()}</div>
            `);
            updateRecurringFreqFields();
        }

        function updateRecurringFreqFields() {
            const freq = document.getElementById('recurring-frecuencia')?.value;
            const extra = document.getElementById('recurring-freq-extra');
            if (!extra) return;
            const fila = document.getElementById('recurring-desde-hecha-fila');
            if (fila) fila.hidden = freq !== 'intervalo';
            if (freq === 'semanal') {
                extra.innerHTML = `
                    <div class="modal-label">Días de la semana</div>
                    <div class="recurring-weekday-picker">
                        ${RECURRING_WEEKDAY_LABELS.map((label, i) => `
                            <label class="recurring-weekday-chip">
                                <input type="checkbox" class="recurring-dia-semana-check" value="${i}" ${i === 1 ? 'checked' : ''}>
                                ${label.slice(0, 3)}
                            </label>`).join('')}
                    </div>`;
            } else if (freq === 'mensual') {
                extra.innerHTML = `
                    <div class="modal-label">Día del mes</div>
                    <input id="recurring-dia-mes" type="number" min="1" max="31" class="modal-input" value="1">`;
            } else if (freq === 'intervalo') {
                extra.innerHTML = `
                    <div class="modal-label">Cada cuántos días</div>
                    <input id="recurring-intervalo-dias" type="number" min="2" max="365" class="modal-input" value="2">
                    <div class="modal-label">A partir de</div>
                    <input id="recurring-intervalo-inicio" type="date" class="modal-input" value="${currentPlannerDayKey()}">`;
            } else {
                extra.innerHTML = '';
            }
        }

        function renderRecurringTasksManageList() {
            if (!recurringTasks.length) return '<div style="font-size:12px;color:var(--text-secondary);padding:6px 0">Sin tareas recurrentes todavía.</div>';
            return recurringTasks.map(t => {
                let detalle = RECURRING_FREQ_LABELS[t.frecuencia] || '';
                if (t.frecuencia === 'semanal') {
                    const dias = Array.isArray(t.diasSemana) && t.diasSemana.length ? t.diasSemana : [t.diaSemana];
                    detalle = dias.map(d => RECURRING_WEEKDAY_LABELS[d]).join(', ');
                }
                if (t.frecuencia === 'mensual') detalle = `Día ${t.diaMes} de cada mes`;
                if (t.frecuencia === 'intervalo') detalle = t.desdeCompletada ? `Cada ${t.intervaloDias} días desde que la completas` : `Cada ${t.intervaloDias} días${t.intervaloInicio ? ` desde el ${fechaEs(t.intervaloInicio, { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}`;
                if (t.sinAmontonar && !(t.desdeCompletada && t.frecuencia === 'intervalo')) detalle += ', sin amontonar';
                return `
                    <div class="friend-list-item">
                        <span class="friend-list-name" style="${t.activo ? '' : 'opacity:.5;text-decoration:line-through'}">${escapeHtml(t.texto)} <span style="color:var(--text-secondary);font-weight:400">${detalle}</span></span>
                        <span style="display:flex;gap:6px;flex-wrap:wrap">
                            <button class="btn-secondary" style="padding:4px 10px;font-size:11px" onclick="pasarRecurrenteARutina('${t.id}')">pasar a rutina.</button>
                            <button class="btn-secondary" style="padding:4px 10px;font-size:11px" onclick="editarRecurrente('${t.id}')">editar.</button>
                            <button class="btn-secondary" style="padding:4px 10px;font-size:11px" onclick="toggleRecurringTaskActiveState('${t.id}')">${t.activo ? 'pausar.' : 'reactivar.'}</button>
                            <button class="friend-remove-btn" title="Eliminar" onclick="deleteRecurringTask('${t.id}')"><i class='ico ico-x' aria-hidden=true></i></button>
                        </span>
                    </div>`;
            }).join('');
        }

        async function saveRecurringTask() {
            const texto = document.getElementById('recurring-texto')?.value.trim();
            const frecuencia = document.getElementById('recurring-frecuencia')?.value;
            if (!texto) { showToast('Escribe el texto de la tarea', true); return; }
            const editando = recurrenteEditando && recurringTasks.find(t => t.id === recurrenteEditando);
            const task = editando || {
                id: 'rt_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
                activo: true, completadas: {}, creada: currentPlannerDayKey()
            };
            Object.assign(task, { texto, frecuencia });
            const desdeHecha = frecuencia === 'intervalo' && !!document.getElementById('recurring-desde-hecha')?.checked;
            const sinAmontonar = !!document.getElementById('recurring-sin-amontonar')?.checked;
            if (desdeHecha) task.desdeCompletada = true; else delete task.desdeCompletada;
            if (sinAmontonar) task.sinAmontonar = true; else delete task.sinAmontonar;
            if (frecuencia === 'semanal') {
                const dias = [...document.querySelectorAll('.recurring-dia-semana-check:checked')].map(el => parseInt(el.value));
                task.diasSemana = dias.length ? dias : [1];
            }
            if (frecuencia === 'mensual') task.diaMes = parseInt(document.getElementById('recurring-dia-mes')?.value) || 1;
            if (frecuencia === 'intervalo') {
                task.intervaloDias = parseInt(document.getElementById('recurring-intervalo-dias')?.value) || 2;
                task.intervaloInicio = document.getElementById('recurring-intervalo-inicio')?.value || currentPlannerDayKey();
            }
            if (!editando) recurringTasks.push(task);
            recurrenteEditando = null;
            document.getElementById('recurring-texto').value = '';
            const boton = document.getElementById('recurring-guardar');
            if (boton) boton.textContent = 'añadir.';
            const list = document.getElementById('recurring-tasks-list');
            if (list) list.innerHTML = renderRecurringTasksManageList();
            if (currentView === 'planner') render();
            try { await saveData(); showToast(editando ? 'Tarea recurrente guardada' : 'Tarea recurrente añadida'); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        // Carga una recurrente en el formulario de arriba; «guardar.» la cambia en vez de crear otra.
        let recurrenteEditando = null;
        function editarRecurrente(id) {
            const t = recurringTasks.find(x => x.id === id);
            const sel = document.getElementById('recurring-frecuencia');
            if (!t || !sel) return;
            recurrenteEditando = id;
            document.getElementById('recurring-texto').value = t.texto || '';
            sel.value = t.frecuencia || 'diaria';
            updateRecurringFreqFields();
            if (t.frecuencia === 'semanal') {
                const dias = Array.isArray(t.diasSemana) && t.diasSemana.length ? t.diasSemana : [t.diaSemana];
                document.querySelectorAll('.recurring-dia-semana-check').forEach(el => { el.checked = dias.includes(parseInt(el.value)); });
            }
            if (t.frecuencia === 'mensual') document.getElementById('recurring-dia-mes').value = t.diaMes || 1;
            if (t.frecuencia === 'intervalo') {
                document.getElementById('recurring-intervalo-dias').value = t.intervaloDias || 2;
                document.getElementById('recurring-intervalo-inicio').value = t.intervaloInicio || todayISO();
            }
            document.getElementById('recurring-desde-hecha').checked = !!t.desdeCompletada;
            document.getElementById('recurring-sin-amontonar').checked = !!t.sinAmontonar;
            const boton = document.getElementById('recurring-guardar');
            if (boton) boton.textContent = 'guardar.';
            enfocarSiTeclado(() => document.getElementById('recurring-texto'));
        }

        async function toggleRecurringTaskActiveState(id) {
            const t = recurringTasks.find(x => x.id === id);
            if (!t) return;
            t.activo = !t.activo;
            const list = document.getElementById('recurring-tasks-list');
            if (list) list.innerHTML = renderRecurringTasksManageList();
            if (currentView === 'planner') render();
            try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        async function deleteRecurringTask(id) {
            recurringTasks = recurringTasks.filter(t => t.id !== id);
            const list = document.getElementById('recurring-tasks-list');
            if (list) list.innerHTML = renderRecurringTasksManageList();
            if (currentView === 'planner') render();
            try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        // ============================================================
        //  RUTINAS (antes Hábitos; la vista y los datos siguen llamándose
        //  `habits` para no romper lo guardado ni el conector)
        //  Pensado para dos tipos de persona: quien vive de rutinas (momentos
        //  del día, frecuencias, rutinas con pasos, marcar días pasados) y
        //  quien solo quiere probar (ideas que se añaden con un toque, una
        //  sola para empezar). Sin puntos, insignias ni fuego: una semana de
        //  bolitas y la racha en texto normal.
        //  Campos de cada rutina: texto, activo, completadas { fecha: true },
        //  y opcionales momento ('manana' | 'tarde' | 'noche'), frecuencia
        //  { tipo: 'diaria' | 'dias' | 'semana', dias: [0..6], veces },
        //  pasos [texto] y pasosHechos { fecha: [índices] }.
        //  Con contador (3.5): objetivoDia (2 o más), unidad opcional y
        //  cuentas { fecha: n }; al llegar al objetivo se pone también
        //  completadas[fecha], que es lo que leen la racha, la semana y el resto.
        // ============================================================
        const RUTINA_MOMENTOS = [['manana', 'por la mañana.'], ['tarde', 'por la tarde.'], ['noche', 'por la noche.'], ['', 'cuando sea.']];
        const RUTINA_LETRAS = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
        const RUTINAS_IDEAS = [
            { texto: 'Beber un vaso de agua al levantarme', momento: 'manana' },
            { texto: 'Rutina de mañana', momento: 'manana', pasos: ['Beber agua', 'Estirar 5 minutos', 'Hacer la cama'] },
            { texto: 'Caminar 20 minutos', momento: 'tarde' },
            { texto: 'Leer 10 minutos', momento: 'noche' },
            { texto: 'Dejar el móvil a las 23:30', momento: 'noche' },
            { texto: 'Hacer deporte', momento: 'tarde', frecuencia: { tipo: 'semana', veces: 3 } },
        ];

        function rutinaObjetivo(h) { const n = Math.round(Number(h?.objetivoDia)); return n >= 2 ? n : 0; }

        // Un día marcado sin cuenta (registrar_dia del conector, un día pasado) vale como objetivo cumplido.
        function rutinaCuenta(h, iso) {
            const n = Number(h.cuentas?.[iso]);
            return n > 0 ? n : (h.completadas?.[iso] ? rutinaObjetivo(h) : 0);
        }

        function rutinaPonerCuenta(h, iso, n) {
            n = Math.max(0, Math.round(Number(n) || 0));
            h.cuentas = h.cuentas && typeof h.cuentas === 'object' ? h.cuentas : {};
            h.completadas = h.completadas || {};
            if (n) h.cuentas[iso] = n; else delete h.cuentas[iso];
            if (n >= rutinaObjetivo(h)) h.completadas[iso] = true; else delete h.completadas[iso];
        }

        // El día de las rutinas acaba a las 4:00, como el del planificador: marcar una a la 1 de la madrugada cuenta para el
        // día que aún no se ha cerrado (28-12; antes acababa a medianoche y rompía rachas).
        function rutinaHoy() { return currentPlannerDayKey(); }

        function rutinaTextoCuenta(h, iso = rutinaHoy()) {
            return `${rutinaCuenta(h, iso)} de ${rutinaObjetivo(h)}${h.unidad ? ' ' + escapeHtml(h.unidad) : ''}.`;
        }

        function rutinaFrecuencia(h) { return h.frecuencia && h.frecuencia.tipo ? h.frecuencia : { tipo: 'diaria' }; }

        function rutinaToca(h, iso) {
            if (enPausa(h, iso)) return false;
            const f = rutinaFrecuencia(h);
            if (f.tipo !== 'dias' || !(f.dias || []).length) return true;
            return f.dias.includes(new Date(iso + 'T12:00:00').getDay());
        }

        function rutinaLunes(iso) {
            const d = new Date(iso + 'T12:00:00');
            d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
            return isoLocal(d);
        }

        function rutinaHechasSemana(h, iso = rutinaHoy()) {
            const d = new Date(rutinaLunes(iso) + 'T12:00:00');
            let n = 0;
            for (let i = 0; i < 7; i++) { if (h.completadas?.[isoLocal(d)]) n++; d.setDate(d.getDate() + 1); }
            return n;
        }

        // Una semana con días en pausa que no llega ni suma ni rompe.
        function rutinaSemanaEnPausa(h, lunes) {
            for (let i = 0; i < 7; i++) if (enPausa(h, servMasDias(lunes, i))) return true;
            return false;
        }

        // Los días que no tocan no rompen la racha; en las de "x veces por
        // semana" la racha se cuenta en semanas cumplidas.
        function habitStreak(habit, dateStr = rutinaHoy()) {
            const f = rutinaFrecuencia(habit);
            if (f.tipo === 'semana') {
                const veces = Number(f.veces) || 1;
                let semanas = 0;
                const d = new Date(rutinaLunes(dateStr) + 'T12:00:00');
                if (rutinaHechasSemana(habit, dateStr) < veces) d.setDate(d.getDate() - 7);
                for (let i = 0; i < 300; i++) {
                    if (rutinaHechasSemana(habit, isoLocal(d)) >= veces) { semanas++; d.setDate(d.getDate() - 7); } else if (rutinaSemanaEnPausa(habit, isoLocal(d))) d.setDate(d.getDate() - 7); else break;
                }
                return semanas;
            }
            let streak = 0;
            let d = new Date(dateStr + 'T12:00:00');
            // Lo que aún no se ha marcado hoy no rompe la racha: el día no ha
            // terminado, así que se cuenta desde ayer.
            if (!habit.completadas?.[dateStr]) d.setDate(d.getDate() - 1);
            for (let i = 0; i < 2000; i++) {
                const iso = isoLocal(d);
                if (habit.completadas?.[iso]) streak++;
                else if (rutinaToca(habit, iso)) break;
                d.setDate(d.getDate() - 1);
            }
            return streak;
        }

        // Mejor racha histórica (respeta días que no tocan y semanas en frecuencia «semana»).
        function habitMejorRacha(habit, dateStr = rutinaHoy()) {
            const hechas = Object.keys(habit.completadas || {}).filter(k => habit.completadas[k] && /^\d{4}-\d{2}-\d{2}$/.test(k)).sort();
            if (!hechas.length) return 0;
            const f = rutinaFrecuencia(habit);
            if (f.tipo === 'semana') {
                const veces = Number(f.veces) || 1;
                const porSem = {};
                hechas.forEach(iso => { const lun = rutinaLunes(iso); porSem[lun] = (porSem[lun] || 0) + 1; });
                const lunes = Object.keys(porSem).filter(l => porSem[l] >= veces).sort();
                let mejor = 0, cur = 0, prev = null;
                for (const l of lunes) {
                    if (prev) {
                        const diff = Math.round((new Date(l + 'T12:00:00') - new Date(prev + 'T12:00:00')) / 86400000);
                        const entre = Array.from({ length: Math.min(60, diff / 7 - 1) }, (_, i) => servMasDias(prev, 7 * (i + 1)));
                        cur = entre.every(s => rutinaSemanaEnPausa(habit, s)) ? cur + 1 : 1;
                    } else cur = 1;
                    if (cur > mejor) mejor = cur;
                    prev = l;
                }
                return Math.max(mejor, habitStreak(habit, dateStr));
            }
            const inicio = new Date(hechas[0] + 'T12:00:00');
            const fin = new Date((hechas[hechas.length - 1] > dateStr ? hechas[hechas.length - 1] : dateStr) + 'T12:00:00');
            let mejor = 0, cur = 0;
            for (const d = new Date(inicio); d <= fin; d.setDate(d.getDate() + 1)) {
                const iso = isoLocal(d);
                if (habit.completadas?.[iso]) {
                    cur++;
                    if (cur > mejor) mejor = cur;
                } else if (rutinaToca(habit, iso)) {
                    cur = 0;
                }
            }
            return Math.max(mejor, habitStreak(habit, dateStr));
        }

        // Porcentaje de cumplimiento en lo que va de mes (sobre los días en los que toca).
        function habitPorcentajeMes(habit, dateStr = rutinaHoy()) {
            const [y, m, dia] = dateStr.split('-').map(Number);
            if (!y || !m || !dia) return null;
            const f = rutinaFrecuencia(habit);
            let hechas = 0, tocan = 0;
            for (let d = 1; d <= dia; d++) {
                const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                const h = !!habit.completadas?.[iso];
                if (f.tipo === 'semana') {
                    if (h) hechas++;
                } else {
                    if (rutinaToca(habit, iso)) { tocan++; if (h) hechas++; }
                    else if (h) { tocan++; hechas++; }
                }
            }
            if (f.tipo === 'semana') {
                const veces = Number(f.veces) || 1;
                const pausados = Array.from({ length: dia }, (_, i) => `${dateStr.slice(0, 8)}${String(i + 1).padStart(2, '0')}`).filter(iso => enPausa(habit, iso)).length;
                if (pausados === dia && !hechas) return null;
                const esperado = Math.max(1, Math.round(((dia - pausados) / 7) * veces));
                return Math.min(100, Math.round((hechas / esperado) * 100));
            }
            if (!tocan) return null;
            return Math.min(100, Math.round((hechas / tocan) * 100));
        }

        function rutinaResumenMetricas(h, hoy = rutinaHoy()) {
            const racha = habitStreak(h, hoy);
            const mejor = habitMejorRacha(h, hoy);
            const pct = habitPorcentajeMes(h, hoy);
            const partes = [];
            if (racha > 0) partes.push(`racha ${racha}`);
            if (mejor > 0 && (mejor > racha || racha > 0)) partes.push(`mejor ${mejor}`);
            if (pct !== null && (racha > 0 || mejor > 0 || pct > 0)) partes.push(`${pct} % este mes`);
            return partes.length ? `<b>${partes.join(', ')}.</b>` : '';
        }

        function rutinaTextoFrecuencia(h) {
            const f = rutinaFrecuencia(h);
            if (f.tipo === 'dias' && (f.dias || []).length) return [1, 2, 3, 4, 5, 6, 0].filter(d => f.dias.includes(d)).map(d => ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'][d]).join(', ') + '.';
            if (f.tipo === 'semana') return `${f.veces || 1} ${Number(f.veces) === 1 ? 'vez' : 'veces'} por semana, llevas ${rutinaHechasSemana(h)}.`;
            return 'todos los días.';
        }

        function rutinaPasosHoy(h, iso = rutinaHoy()) {
            return new Set((h.pasosHechos?.[iso] || []).filter(i => i < (h.pasos || []).length));
        }

        function renderRutina(h, movil = false) {
            const hoy = rutinaHoy();
            const on = !!h.completadas?.[hoy];
            const pasos = h.pasos || [];
            const hechos = rutinaPasosHoy(h);
            const racha = habitStreak(h);
            const f = rutinaFrecuencia(h);
            const objetivo = rutinaObjetivo(h);
            const parcial = on ? 0 : objetivo ? Math.min(1, rutinaCuenta(h, hoy) / objetivo) : pasos.length && hechos.size ? hechos.size / pasos.length : 0;
            const semana = Array.from({ length: 7 }, (_, i) => {
                const d = new Date(hoy + 'T12:00:00'); d.setDate(d.getDate() - 6 + i);
                const iso = isoLocal(d);
                const toca = rutinaToca(h, iso);
                return `<button class="rutina-dia ${h.completadas?.[iso] ? 'on' : ''} ${toca ? '' : 'libre'} ${iso === hoy ? 'hoy' : ''}" onclick="rutinaMarcarDia('${h.id}','${iso}')" aria-label="${iso}"><i>${RUTINA_LETRAS[d.getDay()]}</i><span></span></button>`;
            }).join('');
            return `<div class="rutina ${on ? 'hecha' : ''} ${movil ? 'rutina-movil' : ''}" data-rutina="${h.id}">
                ${objetivo ? `<button class="rutina-check ${on ? 'on' : ''}" style="--p:${Math.round(parcial * 100)}" onclick="rutinaToque('${h.id}')" onpointerdown="rutinaApretar('${h.id}')" onpointerup="rutinaSoltar()" onpointerleave="rutinaSoltar()" oncontextmenu="event.preventDefault();openRutinaCuenta('${h.id}')" aria-label="Sumar uno; mantén para poner el valor"></button>` : `<button class="rutina-check ${on ? 'on' : ''}" style="--p:${Math.round(parcial * 100)}" onclick="toggleHabitToday('${h.id}')" aria-label="${on ? 'Desmarcar' : 'Hecha hoy'}"></button>`}
                <div class="rutina-cuerpo">
                    <button class="rutina-nombre" onclick="openHabitMenu('${h.id}')">${escapeHtml(h.texto)}</button>
                    <div class="rutina-meta">${objetivo ? `<button class="rutina-cuenta" onclick="openRutinaCuenta('${h.id}')">${rutinaTextoCuenta(h)}</button> ` : ''}${rutinaTextoFrecuencia(h)} ${rutinaResumenMetricas(h, hoy)}</div>
                    ${pasos.length ? `<div class="rutina-pasos">${pasos.map((p, i) => `<button class="rutina-paso ${on || hechos.has(i) ? 'on' : ''}" onclick="rutinaMarcarPaso('${h.id}',${i})"><span></span>${escapeHtml(p)}</button>`).join('')}</div>` : ''}
                    <div class="rutina-semana">${semana}</div>
                    ${h.objetivoId && entries.find(g => g.id === h.objetivoId) ? `<div class="rutina-objetivo">${h.kaizen ? 'paso kaizen' : 'rutina'} para «${escapeHtml(entries.find(g => g.id === h.objetivoId).title)}».</div>` : ''}
                </div>
            </div>`;
        }

        // El cuerpo es el mismo en escritorio y en el móvil: lo de hoy por
        // momentos del día, lo que hoy no toca y lo que está en pausa.
        function renderRutinasCuerpo(movil = false) {
            const hoy = rutinaHoy();
            const activas = habits.filter(h => h.activo !== false);
            const deHoy = activas.filter(h => rutinaToca(h, hoy));
            const enMinimos = activas.filter(h => enPausa(h, hoy));
            const otras = activas.filter(h => !rutinaToca(h, hoy) && !enPausa(h, hoy));
            const pausadas = habits.filter(h => h.activo === false);
            const ideas = RUTINAS_IDEAS.filter(i => !habits.some(h => h.texto.toLowerCase() === i.texto.toLowerCase()));
            const grupos = RUTINA_MOMENTOS.map(([k, t]) => [t, deHoy.filter(h => (h.momento || '') === k)]).filter(([, l]) => l.length);
            return `
                ${renderMinimosAviso()}
                ${!activas.length ? `<div class="rutinas-vacio"><b>empieza por una.</b>Una rutina pequeña que hagas casi sin pensar vale más que diez que te agobien. Elige una idea o escribe la tuya; cuando la tengas, añade otra.</div>` : ''}
                ${grupos.map(([t, l]) => `<div class="rutinas-grupo"><div class="rutinas-grupo-titulo">${t}</div>${l.map(h => renderRutina(h, movil)).join('')}</div>`).join('')}
                ${otras.length ? `<div class="rutinas-grupo"><div class="rutinas-grupo-titulo">hoy no toca.</div>${otras.map(h => renderRutina(h, movil)).join('')}</div>` : ''}
                ${enMinimos.length ? `<div class="rutinas-grupo"><div class="rutinas-grupo-titulo">paradas estos días.</div>${enMinimos.map(h => renderRutina(h, movil)).join('')}</div>` : ''}
                ${activas.length < 4 && ideas.length ? `<div class="rutinas-ideas"><div class="rutinas-grupo-titulo">ideas para empezar.</div><div class="rutinas-ideas-lista">${ideas.map((i, n) => `<button class="rutinas-idea" onclick="rutinaDesdeIdea(${RUTINAS_IDEAS.indexOf(i)})">+ ${escapeHtml(i.texto.toLowerCase())}.${i.pasos ? `<small>${i.pasos.length} pasos</small>` : ''}</button>`).join('')}</div></div>` : ''}
                ${pausadas.length ? `<details class="rutinas-pausa"><summary>en pausa. ${pausadas.length}</summary>${pausadas.map(h => `<button class="rutinas-pausada" onclick="openHabitMenu('${h.id}')">${escapeHtml(h.texto)}</button>`).join('')}</details>` : ''}`;
        }

        function rutinasResumenHoy() {
            const hoy = rutinaHoy();
            const deHoy = habits.filter(h => h.activo !== false && rutinaToca(h, hoy));
            return { total: deHoy.length, hechas: deHoy.filter(h => h.completadas?.[hoy]).length };
        }

        function renderHabits() {
            const r = rutinasResumenHoy();
            return `
            <div class="rutinas">
                <div class="rutinas-cab">
                    <div class="rutinas-sub" id="rutinas-sub">${r.total ? `${r.hechas} de ${r.total} hoy.` : ''}</div>
                </div>
                ${renderRutinasCuerpo()}
            </div>`;
        }

        // Al marcar se repinta solo esa rutina (y la cuenta de hoy), no el
        // apartado entero: con muchas rutinas el repintado completo se notaba.
        function repintarRutina(id) {
            const h = habits.find(x => x.id === id);
            const tarjetas = document.querySelectorAll(`[data-rutina="${id}"]`);
            if (!h || !tarjetas.length || (currentView !== 'habits' && currentView !== 'calendar')) { render(); return; }
            tarjetas.forEach(t => { t.outerHTML = renderRutina(h, !!t.closest('#mobile-shell')); });
            const r = rutinasResumenHoy();
            document.querySelectorAll('#rutinas-sub').forEach(el => { el.textContent = r.total ? `${r.hechas} de ${r.total} hoy.` : ''; });
            if (typeof renderMobileShell === 'function' && document.querySelector('#mobile-shell .m-cab')) {
                document.querySelectorAll('#mobile-shell .m-sub').forEach(el => { if (currentView === 'habits') el.textContent = r.total ? `${r.hechas} de ${r.total} hoy.` : 'sin presión.'; });
            }
        }

        async function guardarRutinas() {
            try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        async function toggleHabitToday(id) {
            const h = habits.find(x => x.id === id);
            if (!h) return;
            const today = rutinaHoy();
            if (rutinaObjetivo(h)) {
                rutinaPonerCuenta(h, today, rutinaCuenta(h, today) + 1);
                haptico(h.completadas[today] ? 'exito' : 'suave');
                if (currentView === 'habits') repintarRutina(id); else render();
                guardarRutinas();
                return;
            }
            h.completadas = h.completadas || {};
            h.completadas[today] = !h.completadas[today];
            if (!h.completadas[today]) delete h.completadas[today];
            else haptico('suave');
            if ((h.pasos || []).length) {
                h.pasosHechos = h.pasosHechos || {};
                if (h.completadas[today]) h.pasosHechos[today] = h.pasos.map((_, i) => i); else delete h.pasosHechos[today];
            }
            if (currentView === 'habits') repintarRutina(id); else render();
            guardarRutinas();
        }

        function rutinaMarcarPaso(id, i) {
            const h = habits.find(x => x.id === id);
            if (!h) return;
            const hoy = rutinaHoy();
            h.pasosHechos = h.pasosHechos || {};
            const hechos = rutinaPasosHoy(h);
            if (h.completadas?.[hoy]) h.pasos.forEach((_, n) => hechos.add(n));
            if (hechos.has(i)) hechos.delete(i); else hechos.add(i);
            h.pasosHechos[hoy] = [...hechos];
            h.completadas = h.completadas || {};
            if (hechos.size === h.pasos.length) h.completadas[hoy] = true; else delete h.completadas[hoy];
            repintarRutina(id);
            guardarRutinas();
        }

        // Se puede marcar o desmarcar cualquier día de la última semana: a
        // quien se le olvidó apuntarlo ayer no se le rompe la racha.
        function rutinaMarcarDia(id, iso) {
            const h = habits.find(x => x.id === id);
            if (!h) return;
            if (iso === rutinaHoy() && !rutinaObjetivo(h)) { toggleHabitToday(id); return; }
            h.completadas = h.completadas || {};
            if (rutinaObjetivo(h)) rutinaPonerCuenta(h, iso, h.completadas[iso] ? 0 : rutinaObjetivo(h));
            else if (h.completadas[iso]) delete h.completadas[iso]; else h.completadas[iso] = true;
            repintarRutina(id);
            guardarRutinas();
        }

        // Con contador, el círculo suma uno; mantenerlo (o el clic derecho) abre el valor para corregirlo.
        let rutinaLargo = null, rutinaLargoHecho = false;
        function rutinaApretar(id) {
            rutinaSoltar();
            rutinaLargoHecho = false;
            rutinaLargo = setTimeout(() => { rutinaLargo = null; rutinaLargoHecho = true; haptico('suave'); openRutinaCuenta(id); }, 500);
        }
        function rutinaSoltar() { if (rutinaLargo) { clearTimeout(rutinaLargo); rutinaLargo = null; } }
        function rutinaToque(id) {
            if (rutinaLargoHecho) { rutinaLargoHecho = false; return; }
            toggleHabitToday(id);
        }

        function openRutinaCuenta(id, iso = rutinaHoy()) {
            const h = habits.find(x => x.id === id);
            if (!h || !rutinaObjetivo(h)) return;
            openSheet({ mode: 'compacta', content: `
                <div class="modal-title">${escapeHtml(h.texto.toLowerCase())}.</div>
                <div class="modal-label">${iso === rutinaHoy() ? 'hoy' : escapeHtml(iso)}, de ${rutinaObjetivo(h)}${h.unidad ? ' ' + escapeHtml(h.unidad) : ''}</div>
                <div class="rutina-valor">
                    <button type="button" class="btn-secondary" onclick="rutinaValorPaso(-1)" aria-label="Uno menos">−</button>
                    <input id="rutina-valor-n" class="modal-input" type="number" min="0" inputmode="numeric" value="${rutinaCuenta(h, iso)}">
                    <button type="button" class="btn-secondary" onclick="rutinaValorPaso(1)" aria-label="Uno más">+</button>
                </div>
                <button class="btn-modal-primary" onclick="guardarRutinaCuenta('${h.id}','${iso}')">guardar.</button>` });
        }

        function rutinaValorPaso(d) {
            const el = document.getElementById('rutina-valor-n');
            if (el) el.value = Math.max(0, (Number(el.value) || 0) + d);
        }

        function guardarRutinaCuenta(id, iso) {
            const h = habits.find(x => x.id === id);
            if (!h) return;
            rutinaPonerCuenta(h, iso, document.getElementById('rutina-valor-n')?.value);
            closeModal();
            if (currentView === 'habits') repintarRutina(id); else render();
            guardarRutinas();
        }

        function rutinaDesdeIdea(n) {
            const i = RUTINAS_IDEAS[n];
            if (!i) return;
            habits.push({ id: 'habit_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7), texto: i.texto, activo: true, completadas: {}, momento: i.momento || '', frecuencia: i.frecuencia || { tipo: 'diaria' }, pasos: i.pasos ? [...i.pasos] : undefined });
            render();
            guardarRutinas();
            showToast(`«${i.texto}» añadida. Tócala para ajustarla.`);
        }

        function showToastConDeshacer(msg, alDeshacer) {
            const t = document.getElementById('toast');
            if (!t) { showToast(msg); return; }
            window._toastDeshacerFn = alDeshacer;
            t.innerHTML = `${escapeHtml(msg)} <button type="button" class="toast-boton" onclick="ejecutarToastDeshacer()">deshacer.</button>`;
            t.setAttribute('role', 'status');
            t.setAttribute('aria-live', 'polite');
            t.className = 'bien show';
            toastBajoTarjeta(t);
            clearTimeout(t._timer);
            t._timer = setTimeout(() => { t.classList.remove('show'); window._toastDeshacerFn = null; }, 6500);
        }
        function ejecutarToastDeshacer() {
            const fn = window._toastDeshacerFn;
            window._toastDeshacerFn = null;
            const t = document.getElementById('toast');
            if (t) { clearTimeout(t._timer); t.classList.remove('show'); }
            if (typeof fn === 'function') fn();
        }

        function pasarRecurrenteARutina(id) {
            const t = recurringTasks.find(x => x.id === id);
            if (!t) return;
            let frecuencia = { tipo: 'diaria' };
            let avisoFreq = '';
            if (t.frecuencia === 'diaria') {
                frecuencia = { tipo: 'diaria' };
            } else if (t.frecuencia === 'semanal') {
                const dias = Array.isArray(t.diasSemana) && t.diasSemana.length ? [...t.diasSemana] : [t.diaSemana ?? 1];
                frecuencia = { tipo: 'dias', dias };
            } else {
                const desc = t.frecuencia === 'mensual' ? `mensual (día ${t.diaMes || 1})` : `cada ${t.intervaloDias || 2} días`;
                avisoFreq = `Esta tarea era ${desc}; elige cada cuánto quieres repetir la rutina.`;
            }
            let momento = '';
            const horaStr = String(t.hora || t.time || '').trim();
            const mh = horaStr.match(/^(\d{1,2}):/);
            if (mh) {
                const hh = Number(mh[1]);
                momento = hh < 13 ? 'manana' : (hh < 20 ? 'tarde' : 'noche');
            }
            const nota = String(t.notas || t.notes || '').trim();
            openRutina(null, {
                texto: t.texto || '',
                momento,
                frecuencia,
                pasos: nota ? [nota] : [],
                quitarRecurrenteId: t.id,
                avisoFreq
            });
        }

        function deshacerRecurrenteARutina() {
            const u = window._ultimaRecurrenteARutina;
            if (!u) return;
            window._ultimaRecurrenteARutina = null;
            if (u.habitId) habits = habits.filter(h => h.id !== u.habitId);
            if (u.recurrente && !recurringTasks.some(r => r.id === u.recurrente.id)) {
                const pos = Math.max(0, Math.min(recurringTasks.length, u.indice ?? recurringTasks.length));
                recurringTasks.splice(pos, 0, u.recurrente);
            }
            render();
            guardarRutinas();
            showToast('Tarea recurrente restaurada');
        }

        function openAddHabit() { openRutina(null); }
        function openHabitMenu(id) { openRutina(id); }

        function openRutina(id, pre = null) {
            const h = id ? habits.find(x => x.id === id) : null;
            const f = h ? rutinaFrecuencia(h) : (pre?.frecuencia || { tipo: 'diaria' });
            window._rutinaBorrador = {
                momento: h ? (h.momento || '') : (pre?.momento || ''),
                tipo: f.tipo,
                dias: [...(f.dias || [])],
                veces: f.veces || 3,
                contador: !!rutinaObjetivo(h),
                quitarRecurrenteId: pre?.quitarRecurrenteId || null
            };
            const b = window._rutinaBorrador;
            const textoInicial = h ? (h.texto || '') : (pre?.texto || '');
            const pasosIniciales = h ? (h.pasos || []) : (pre?.pasos || []);
            const chip = (grupo, valor, texto, activo) => `<button type="button" class="profe-chip ${activo ? 'activa' : ''}" onclick="rutinaElegir('${grupo}','${valor}',this)">${texto}</button>`;
            showModal(`
                <div class="modal-title">${h ? 'rutina.' : (pre?.quitarRecurrenteId ? 'pasar a rutina.' : 'nueva rutina.')}</div>
                ${pre?.avisoFreq ? `<div class="rutina-contador-nota" style="margin-bottom:10px">${escapeHtml(pre.avisoFreq)}</div>` : ''}
                ${edSec('lo principal.', `
                <div class="modal-label">qué</div>
                <input id="rutina-texto" class="modal-input" value="${escapeHtml(textoInicial)}" placeholder="Leer 10 minutos, rutina de mañana...">
                `)}
                ${edSec('cuándo.', `
                <div class="modal-label">cuándo, más o menos</div>
                <div class="profe-dias-elegir" data-grupo="momento">${RUTINA_MOMENTOS.map(([k, t]) => chip('momento', k, t.replace('por la ', '').replace('cuando sea.', 'cuando sea.'), b.momento === k)).join('')}</div>
                <div class="modal-label">cada cuánto</div>
                <div class="profe-dias-elegir" data-grupo="tipo">${[['diaria', 'todos los días.'], ['dias', 'algunos días.'], ['semana', 'x veces por semana.']].map(([k, t]) => chip('tipo', k, t, b.tipo === k)).join('')}</div>
                <div id="rutina-dias" class="profe-dias-elegir" ${b.tipo === 'dias' ? '' : 'hidden'}>${[1, 2, 3, 4, 5, 6, 0].map(d => `<button type="button" class="profe-chip ${b.dias.includes(d) ? 'activa' : ''}" onclick="rutinaDia(${d},this)">${['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'][d]}</button>`).join('')}</div>
                <div id="rutina-veces" ${b.tipo === 'semana' ? '' : 'hidden'}><input id="rutina-veces-n" class="modal-input" type="number" min="1" max="7" value="${b.veces}" style="max-width:120px"></div>
                `)}
                ${edSec('cómo.', `
                <div class="modal-label">cómo se marca</div>
                <div class="profe-dias-elegir" data-grupo="contador">${chip('contador', '', 'hecha o no.', !b.contador)}${chip('contador', '1', 'con un número.', b.contador)}</div>
                <div id="rutina-contador" class="rutina-contador-campos" ${b.contador ? '' : 'hidden'}>
                    <input id="rutina-objetivo" class="modal-input" type="number" min="2" max="9999" inputmode="numeric" value="${rutinaObjetivo(h) || 8}" aria-label="Objetivo de cada día">
                    <input id="rutina-unidad" class="modal-input" value="${escapeHtml(h?.unidad || '')}" placeholder="vasos, minutos, páginas..." aria-label="Unidad">
                    <div class="rutina-contador-nota">cada toque suma uno; mantén pulsado para poner el valor. Cuenta como hecha al llegar.</div>
                </div>
                <div class="modal-label">pasos (opcional, uno por línea)</div>
                <textarea id="rutina-pasos" class="modal-input" rows="3" placeholder="Beber agua&#10;Estirar 5 minutos&#10;Hacer la cama">${escapeHtml(pasosIniciales.join('\n'))}</textarea>`)}
                ${b.quitarRecurrenteId ? `<label style="display:flex;align-items:center;gap:8px;font-size:13px;color:var(--text-secondary);margin:10px 0 12px;cursor:pointer"><input type="checkbox" id="rutina-quitar-recurrente" checked> ¿quitar la tarea recurrente?</label>` : ''}
                <button class="btn-modal-primary" onclick="guardarRutina('${h?.id || ''}')">guardar.</button>
                ${h ? `<button class="btn-secondary" style="margin-top:8px" onclick="toggleHabitActiveState('${h.id}')">${h.activo === false ? 'reactivar.' : 'poner en pausa.'}</button>
                <button class="btn-secondary" style="margin-top:8px;color:var(--c-dc2626)" onclick="deleteHabit('${h.id}')">eliminar rutina.</button>` : ''}
            `);
            modoCapa('editor');
            if (!h && !pre?.quitarRecurrenteId) enfocarSiTeclado(() => document.getElementById('rutina-texto'));
        }

        function rutinaElegir(grupo, valor, btn) {
            window._rutinaBorrador[grupo] = valor;
            btn.parentNode.querySelectorAll('.profe-chip').forEach(x => x.classList.toggle('activa', x === btn));
            if (grupo === 'contador') { window._rutinaBorrador.contador = !!valor; document.getElementById('rutina-contador').hidden = !valor; return; }
            if (grupo === 'tipo') {
                document.getElementById('rutina-dias').hidden = valor !== 'dias';
                document.getElementById('rutina-veces').hidden = valor !== 'semana';
            }
        }

        function rutinaDia(d, btn) {
            const b = window._rutinaBorrador;
            b.dias = b.dias.includes(d) ? b.dias.filter(x => x !== d) : [...b.dias, d];
            btn.classList.toggle('activa');
        }

        function guardarRutina(id) {
            const texto = document.getElementById('rutina-texto')?.value.trim();
            if (!texto) { showToast('Escribe la rutina', true); return; }
            const b = window._rutinaBorrador;
            const pasos = (document.getElementById('rutina-pasos')?.value || '').split('\n').map(x => x.trim()).filter(Boolean);
            const frecuencia = b.tipo === 'dias' && b.dias.length ? { tipo: 'dias', dias: [...b.dias].sort() } : b.tipo === 'semana' ? { tipo: 'semana', veces: Math.min(7, Math.max(1, Number(document.getElementById('rutina-veces-n')?.value) || 3)) } : { tipo: 'diaria' };
            const objetivoDia = b.contador ? Math.round(Number(document.getElementById('rutina-objetivo')?.value)) : 0;
            if (b.contador && !(objetivoDia >= 2)) { showToast('El objetivo del día tiene que ser 2 o más', true); return; }
            const unidad = b.contador ? (document.getElementById('rutina-unidad')?.value || '').trim().slice(0, 30) : '';
            const datos = { texto, momento: b.momento || '', frecuencia, pasos: pasos.length ? pasos : undefined, objetivoDia: objetivoDia || undefined, unidad: unidad || undefined };
            const h = id && habits.find(x => x.id === id);
            let nuevoId = h?.id || null;
            if (h) Object.assign(h, datos);
            else {
                nuevoId = 'habit_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
                habits.push({ id: nuevoId, activo: true, completadas: {}, ...datos });
            }
            const quitarId = !h && b.quitarRecurrenteId && document.getElementById('rutina-quitar-recurrente')?.checked ? b.quitarRecurrenteId : null;
            if (quitarId) {
                const idx = recurringTasks.findIndex(r => r.id === quitarId);
                if (idx >= 0) {
                    const copia = JSON.parse(JSON.stringify(recurringTasks[idx]));
                    recurringTasks.splice(idx, 1);
                    window._ultimaRecurrenteARutina = { habitId: nuevoId, recurrente: copia, indice: idx };
                }
            }
            closeModal();
            render();
            guardarRutinas();
            if (quitarId) showToastConDeshacer('Rutina creada y tarea recurrente quitada', deshacerRecurrenteARutina);
            else if (!h && b.quitarRecurrenteId) showToast('Rutina creada (se mantiene la tarea recurrente)');
        }

        async function toggleHabitActiveState(id) {
            const h = habits.find(x => x.id === id);
            if (!h) return;
            h.activo = h.activo === false ? true : false;
            closeModal();
            render();
            guardarRutinas();
        }

        async function deleteHabit(id) {
            habits = habits.filter(h => h.id !== id);
            closeModal();
            render();
            guardarRutinas();
        }


// Lo que hay en el calendario ese día (eventos, cumpleaños, viajes, trabajo), para enseñarlo en el planificador
// junto a las tareas y en orden de hora. No se marcan: al pulsarlos se abre su ficha. Si una tarea del día se
// llama igual y es a la misma hora (un evento que también se apuntó como tarea), sale solo la tarea.
function plannerEventosDia(offset, tareas) {
    const fecha = servMasDias(currentPlannerDayKey(), offset);
    const ya = new Set((tareas || []).map(t => `${t.time || ''}|${String(t.title || '').trim().toLowerCase()}`));
    return getDayAllEntries(fecha)
        .filter(e => ['event', 'birthday', 'travel', 'work'].includes(e.type) && !isCalendarLogEntry(e) && !/^(weekly_task_done_|planner_done_|recurring_done_)/.test(e.id || ''))
        .map(e => {
            const time = e.time || e.startTime || '';
            const title = e.type === 'birthday' ? 'cumpleaños de ' + e.title : e.type === 'work' ? (e.company || e.title || 'trabajo') : (e.title || '');
            const cat = categories.find(c => c.id === e.categoryId);
            return { esEvento: true, id: e.id, time, fin: e.endTime || '', ambito: ambitoDe(e), title, color: (typeof tintaCategoria === 'function' ? tintaCategoria(cat?.color) : cat?.color) || 'var(--text-secondary)', sub: { event: 'evento', birthday: 'cumpleaños', travel: 'viaje', work: 'trabajo' }[e.type] + (e.place ? `, ${e.place}` : '') };
        })
        .filter(e => !ya.has(`${e.time}|${e.title.trim().toLowerCase()}`));
}
