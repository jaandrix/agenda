        // ============================================================
        //  OBJETIVOS
        //  Cada objetivo se mide de una de cuatro formas: lo cuenta Bitácora con lo que ya hay apuntado (`auto`), con un
        //  número que se apunta a mano (goalType 'numeric' sin `auto`), con hitos o solo sí o no.
        //  auto = { fuente, desde: 'AAAA-MM-DD' o '', hasta? (fin del año elegido), ref?, reabierto? }; `limite` es la fecha que pone el usuario.
        //  Lo automático se calcula al pintar. `currentValue` y `status` son la copia que leen el iPhone y el conector: los
        //  pone objetivosRevisar() al guardar, nunca el pintado.
        // ============================================================
        const objetivoFechaOk = f => /^\d{4}-\d{2}-\d{2}/.test(f || '') ? String(f).slice(0, 10) : '';
        const objetivoOcio = (tipo, hecho) => () => entries.filter(e => e.type === tipo && !(typeof esEjemplo === 'function' && esEjemplo(e)) && hecho(e))
            .map(e => ({ titulo: e.title, fecha: objetivoFechaOk(e.endDate || (tipo === 'movie' ? e.date : '')) }));
        const objetivoRutina = g => habits.find(h => h.id === g.auto?.ref);
        const objetivoDinero = f => () => ({ valor: finRedondo(f()) });

        const OBJETIVO_FUENTES = {
            libros: { grupo: 'ocio', vista: 'culture', nombre: 'libros.', una: 'libro', varias: 'libros', titulo: 'Leer', lista: objetivoOcio('book', e => e.status !== 'Abandonado' && (e.endDate || e.status === 'Completado')) },
            series: { grupo: 'ocio', vista: 'culture', nombre: 'series.', una: 'serie', varias: 'series', titulo: 'Ver', lista: objetivoOcio('series', e => !['Abandonada', 'Por ver'].includes(e.status) && (e.endDate || e.status === 'Completada')) },
            peliculas: { grupo: 'ocio', vista: 'culture', nombre: 'películas.', una: 'película', varias: 'películas', titulo: 'Ver', lista: objetivoOcio('movie', e => !['Abandonada', 'Por ver'].includes(e.status) && (e.date || '') <= todayISO()) },
            juegos: { grupo: 'ocio', vista: 'culture', nombre: 'videojuegos.', una: 'videojuego', varias: 'videojuegos', titulo: 'Terminar', lista: objetivoOcio('game', e => e.status === 'Completado') },
            patrimonio: { grupo: 'dinero', vista: 'finances', nombre: 'patrimonio.', titulo: 'Llegar a', de: 'de patrimonio', medir: objetivoDinero(() => patrimonioOperativo()) },
            inversiones: { grupo: 'dinero', vista: 'finances', nombre: 'inversiones.', titulo: 'Llegar a', de: 'invertidos', medir: objetivoDinero(() => finRedondo(financeProfile.invested) + finRedondo(financeProfile.investedFuera)) },
            emergencia: { grupo: 'dinero', vista: 'finances', nombre: 'emergencia.', titulo: 'Llegar a', de: 'de fondo de emergencia', medir: objetivoDinero(() => fondoEmergenciaTotal()) },
            cuenta: { grupo: 'dinero', vista: 'finances', nombre: 'una cuenta.', titulo: 'Llegar a', de: 'en la cuenta', refs: () => objetivoCuentas(), medir: g => {
                const [clase, id] = String(g.auto.ref || '').split(/:(.*)/s);
                if (clase === 'pro') return financePro.accounts?.[id] ? { valor: finRedondo(financeProSaldos()[id]) } : null;
                const acc = (financeProfile.investmentAccounts || []).find(a => a.id === id);
                return acc ? { valor: finRedondo(investmentAccountValue(acc)) } : null;
            } },
            ahorro: { grupo: 'dinero', vista: 'finances', nombre: 'ahorro.', titulo: 'Ahorrar', de: '', periodo: true, medir: g => ({ valor: finRedondo((financePro?.transactions || []).reduce((s, t) => {
                if (t.transfer || financeProNeutro(t) || !objetivoEnPeriodo(g, objetivoFechaOk(t.date))) return s;
                return s + (t.type === 'income' ? 1 : t.type === 'expense' ? -1 : 0) * (Number(t.amount) || 0);
            }, 0)) }) },
            rutina: { grupo: 'constancia', vista: 'habits', nombre: 'una rutina.', una: 'día', varias: 'días', titulo: 'Cumplir', refs: () => objetivoRutinas(), lista: g => { const h = objetivoRutina(g); return h ? Object.keys(h.completadas || {}).filter(d => h.completadas[d]).map(d => ({ fecha: d })) : null; } },
            racha: { grupo: 'constancia', vista: 'habits', nombre: 'una racha.', una: 'seguido', varias: 'seguidos', titulo: 'Racha de', refs: () => objetivoRutinas(), medir: g => { const h = objetivoRutina(g); return h ? { valor: habitStreak(h) } : null; } },
            tareas: { grupo: 'constancia', vista: 'planner', nombre: 'tareas hechas.', una: 'tarea', varias: 'tareas', titulo: 'Hacer', lista: () => entries.filter(e => /^(planner|recurring|weekly_task)_done_/.test(e.id || '')).map(e => ({ titulo: String(e.title || '').replace(/^Completado: /, ''), fecha: objetivoFechaOk(e.date) })) },
            notas: { grupo: 'constancia', vista: 'notes', nombre: 'días escritos.', una: 'día escrito', varias: 'días escritos', titulo: 'Escribir', lista: () => notes.filter(n => n.date && !n.suelta && (n.content || '').trim()).map(n => ({ fecha: objetivoFechaOk(n.date) })) },
            aprobados: { grupo: 'aprender', vista: 'studies', nombre: 'exámenes aprobados.', una: 'examen aprobado', varias: 'exámenes aprobados', titulo: 'Aprobar', lista: () => (studies?.subjects || []).flatMap(s => (s.exams || []).filter(x => parseFloat(String(x.grade ?? '').replace(',', '.')) >= 5).map(x => ({ titulo: s.name, fecha: objetivoFechaOk(x.date) }))) },
            estudio: { grupo: 'aprender', vista: 'estudiar', nombre: 'horas de estudio.', una: 'hora de estudio', varias: 'horas de estudio', titulo: 'Estudiar', periodo: true, medir: g => ({ valor: Math.round(Object.entries(estudiar?.diario || {}).reduce((s, [d, x]) => s + (objetivoEnPeriodo(g, d) ? Number(x?.minutos) || 0 : 0), 0) / 6) / 10 }) },
            viajes: { grupo: 'aprender', vista: 'travels', nombre: 'viajes.', una: 'viaje', varias: 'viajes', titulo: 'Hacer', lista: () => entries.filter(e => e.type === 'travel' && !(typeof esEjemplo === 'function' && esEjemplo(e)) && objetivoFechaOk(e.endDate || e.startDate) && objetivoFechaOk(e.endDate || e.startDate) < todayISO()).map(e => ({ titulo: e.destination || e.title, fecha: objetivoFechaOk(e.endDate || e.startDate) })) },
        };
        const OBJETIVO_GRUPOS = { ocio: 'ocio.', dinero: 'dinero.', constancia: 'constancia.', aprender: 'estudios y viajes.' };
        const OBJETIVO_PLAZOS = [['short', 'corto plazo.'], ['medium', 'medio plazo.'], ['long', 'largo plazo.']];

        const objetivoFuente = g => g?.auto ? OBJETIVO_FUENTES[g.auto.fuente] || null : null;
        const objetivoEsDinero = g => objetivoFuente(g)?.grupo === 'dinero';
        const objetivoFin = g => g.limite || g.auto?.hasta || '';
        const objetivoHecho = g => g.status === 'Completado';
        function objetivoCuentas() {
            return [...(typeof financeProCuentasVisibles === 'function' ? financeProCuentasVisibles().map(k => ['pro:' + k, financePro.accounts[k].name]) : []),
                ...(financeProfile.investmentAccounts || []).map(a => ['inv:' + a.id, a.name])];
        }
        function objetivoRutinas() { return habits.filter(h => h.activo !== false).map(h => [h.id, h.texto]); }
        function objetivoEnPeriodo(g, fecha) {
            const desde = g.auto?.desde || '', fin = objetivoFin(g);
            if (!fecha) return !desde && !fin;
            return fecha >= desde && (!fin || fecha <= fin);
        }

        // Lo que lleva: { actual, meta, pct, items?, sinFecha?, perdido? }. pct es null solo si la meta no vale.
        function objetivoMedida(g) {
            const hitos = Array.isArray(g.milestones) ? g.milestones : [];
            const fuente = objetivoFuente(g), meta = Number(g.targetValue) || 0;
            const pctDe = v => meta > 0 ? Math.max(0, Math.min(100, Math.floor(v / meta * 100 + 1e-9))) : null;
            if (fuente) {
                // Lo conseguido se queda con lo que tenía ese día.
                if (objetivoHecho(g)) return { actual: Number(g.currentValue) || 0, meta, pct: 100 };
                try {
                    if (fuente.lista) {
                        const todo = fuente.lista(g);
                        if (!todo) return { actual: Number(g.currentValue) || 0, meta, pct: pctDe(Number(g.currentValue) || 0), perdido: true };
                        const items = todo.filter(x => objetivoEnPeriodo(g, x.fecha)).sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
                        return { actual: items.length, meta, pct: pctDe(items.length), items, sinFecha: g.auto.desde || objetivoFin(g) ? todo.filter(x => !x.fecha).length : 0 };
                    }
                    const r = fuente.medir(g);
                    if (r) return { actual: r.valor, meta, pct: pctDe(r.valor) };
                } catch (e) { console.error('Objetivo automático:', e); }
                return { actual: Number(g.currentValue) || 0, meta, pct: pctDe(Number(g.currentValue) || 0), perdido: true };
            }
            if (g.goalType === 'numeric') { const actual = Number(g.currentValue) || 0; return { actual, meta, pct: objetivoHecho(g) ? 100 : pctDe(actual) }; }
            if (hitos.length) { const n = hitos.filter(m => m.done).length; return { actual: n, meta: hitos.length, hitos: true, pct: objetivoHecho(g) ? 100 : Math.floor(n / hitos.length * 100) }; }
            return { actual: 0, meta: 0, pct: objetivoHecho(g) ? 100 : 0, simple: true };
        }
        function objetivoCifra(g, v) {
            if (objetivoEsDinero(g)) return `<span class="cifra">${financeMoney(v)}</span>`;
            return goalNumber(v);
        }
        function objetivoUnidad(g, n) {
            const f = objetivoFuente(g);
            if (f) return f.grupo === 'dinero' ? '' : Number(n) === 1 ? f.una : f.varias;
            return g.unit || '';
        }
        function objetivoTextoAvance(g, m) {
            if (m.simple) return objetivoHecho(g) ? 'conseguido.' : 'márcalo cuando lo consigas.';
            if (m.hitos) return `${m.actual} de ${m.meta} ${m.meta === 1 ? 'hito' : 'hitos'}.`;
            if (m.perdido) return 'lo que contaba ya no está: edítalo y elige otra cosa.';
            const falta = m.meta - m.actual;
            return `<b>${objetivoCifra(g, m.actual)}</b> de ${objetivoCifra(g, m.meta)} ${escapeHtml(objetivoUnidad(g, m.meta))}`.trim() + (falta > 0 && !objetivoHecho(g) ? `, faltan ${objetivoCifra(g, finRedondo(falta))}.` : '.');
        }
        function objetivoTextoTiempo(g) {
            if (objetivoHecho(g)) return g.completadoEn ? `conseguido el ${fechaEs(g.completadoEn, { day: 'numeric', month: 'short', year: g.completadoEn.slice(0, 4) === todayISO().slice(0, 4) ? undefined : 'numeric' })}` : '';
            const fin = objetivoFin(g);
            if (!fin) return '';
            if (g.auto?.desde > todayISO()) return `empieza el ${fechaEs(g.auto.desde, { day: 'numeric', month: 'long' })}`;
            const d = diasHasta(fin);
            return d < 0 ? `el plazo acabó hace ${-d} ${d === -1 ? 'día' : 'días'}` : d === 0 ? 'acaba hoy' : `${d === 1 ? 'queda' : 'quedan'} ${d} ${d === 1 ? 'día' : 'días'}`;
        }
        function objetivoColor(g) { return `var(--obj-${objetivoFuente(g)?.grupo || 'mano'})`; }

        // Antes de cada guardado y al arrancar: pone al día la copia de lo automático y da por conseguido lo que ha llegado.
        // Uno que reabres a mano no se vuelve a completar solo con la misma meta. Devuelve si hay algo que merezca guardarse.
        function objetivosRevisar() {
            let cambia = false;
            const nuevos = [];
            entries.forEach(g => {
                if (g.type !== 'goal' || !objetivoFuente(g) || objetivoHecho(g)) return;
                const m = objetivoMedida(g);
                if (m.perdido || !(m.meta > 0)) return;
                if (m.actual !== g.currentValue) {
                    if (Math.abs(m.actual - (Number(g.currentValue) || 0)) >= Math.max(objetivoEsDinero(g) ? m.meta / 200 : 0, .01)) cambia = true;
                    g.currentValue = m.actual;
                }
                if (m.actual >= m.meta && g.auto.reabierto !== m.meta) { objetivoPonerHecho(g); nuevos.push(g.id); cambia = true; }
                else if (m.actual > 0 && (g.status || 'Pendiente') === 'Pendiente') { g.status = 'En progreso'; cambia = true; }
            });
            if (nuevos.length) setTimeout(() => {
                const hechos = nuevos.map(id => entries.find(e => e.id === id)).filter(g => g && objetivoHecho(g));
                if (!hechos.length) return;
                avisoVivo(hechos.length === 1 ? 'objetivo conseguido.' : `${hechos.length} objetivos conseguidos.`, hechos.map(g => g.title).join(', '), () => hechos.length === 1 ? openObjetivo(hechos[0].id) : switchView('goals'), null, { bien: true, dura: 9000, icono: 'objetivo' });
                if (currentView === 'goals') repintarTrasModal();
            }, 1200);
            return cambia;
        }
        function objetivosRevisarYGuardar() {
            if (objetivosRevisar()) saveData().catch(e => console.error(e));
        }
        function objetivoPonerHecho(g) { g.status = 'Completado'; g.completadoEn = todayISO(); if (g.auto) delete g.auto.reabierto; }
        function objetivoReabrir(g) {
            const m = objetivoMedida(g);
            g.status = m.actual > 0 ? 'En progreso' : 'Pendiente';
            delete g.completadoEn;
            if (g.auto) g.auto.reabierto = Number(g.targetValue) || 0;
        }

        // ---- Lista ----
        let objetivosFiltro = 'curso', objetivosVista = 'lista';
        function objetivosPoner(filtro, vista) { objetivosFiltro = filtro || objetivosFiltro; objetivosVista = vista; render(); }

        // Lo que vence antes, primero; sin fecha, lo que está más cerca de conseguirse.
        function objetivosOrden(a, b) {
            return (objetivoFin(a) || '9999').localeCompare(objetivoFin(b) || '9999') || (objetivoMedida(b).pct || 0) - (objetivoMedida(a).pct || 0) || String(a.title).localeCompare(String(b.title), 'es');
        }

        function objetivoBarra(g, m) {
            return `<div class="obj-barra" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${m.pct ?? 0}" aria-label="Progreso"><i style="transform:scaleX(${(m.pct || 0) / 100})"></i></div>`;
        }
        function objetivoTarjeta(g) {
            const m = objetivoMedida(g), hecho = objetivoHecho(g), tiempo = objetivoTextoTiempo(g), id = jsAttr(g.id);
            const vencido = !hecho && objetivoFin(g) && objetivoFin(g) < todayISO();
            return `<article class="obj ${hecho ? 'hecho' : ''}" style="--c:${objetivoColor(g)}" data-id="${escapeHtml(g.id)}">
                <button type="button" class="obj-check ${hecho ? 'on' : ''}" aria-pressed="${hecho}" aria-label="${hecho ? 'Volver a abrir' : 'Marcar como conseguido'}: ${escapeHtml(g.title)}" title="${hecho ? 'volver a abrir' : 'marcar como conseguido'}" onclick="objetivoAlternar('${id}')"><i class="ico ico-ok" aria-hidden="true"></i></button>
                <button type="button" class="obj-cuerpo" onclick="openObjetivo('${id}')">
                    <span class="obj-titulo">${escapeHtml(g.title)}</span>
                </button>
                <span class="obj-pct ${objetivoEsDinero(g) ? 'cifra' : ''}">${m.pct === null ? '' : m.pct + ' %'}</span>
                <button type="button" class="vista-icono-btn obj-menu" aria-label="Más acciones para ${escapeHtml(g.title)}" onclick="objetivoMenu(this, '${id}')"><i class="ico ico-puntos" aria-hidden="true"></i></button>
                <span class="obj-avance">${objetivoTextoAvance(g, m)}</span>
                ${objetivoBarra(g, m)}
                ${tiempo || g.auto ? `<span class="obj-pie">${g.auto ? '<span class="obj-auto"><i class="ico ico-repetir" aria-hidden="true"></i>automático.</span>' : '<span></span>'}${tiempo ? `<span class="${vencido ? 'obj-vencido' : ''}">${tiempo}.</span>` : ''}</span>` : ''}
            </article>`;
        }

        function renderGoals() {
            const todos = entries.filter(e => e.type === 'goal');
            const curso = todos.filter(g => !objetivoHecho(g)).sort(objetivosOrden);
            const hechos = todos.filter(objetivoHecho).sort((a, b) => (b.completadoEn || b.date || '').localeCompare(a.completadoEn || a.date || ''));
            const pestana = (f, v, texto, n) => `<button type="button" class="culture-tab ${objetivosVista === v && (v !== 'lista' || objetivosFiltro === f) ? 'active' : ''}" onclick="objetivosPoner(${f ? `'${f}'` : 'null'}, '${v}')">${texto}${n ? ` <span class="culture-tab-count">${n}</span>` : ''}</button>`;
            const cab = `<div class="obj-cab">
                <div class="culture-tabs">${pestana('curso', 'lista', 'en curso.', curso.length)}${pestana('hechos', 'lista', 'conseguidos.', hechos.length)}${pestana('todos', 'lista', 'todos.')}${pestana('', 'tablero', 'tablero.')}${pestana('', 'metodo', 'método.')}</div>
            </div>`;
            if (objetivosVista === 'metodo') return `<div class="objetivos">${cab}${typeof renderMetodo === 'function' ? renderMetodo() : ''}</div>`;
            if (!todos.length) return `<div class="objetivos">${cab}<div class="vista-vacio"><b>ningún objetivo todavía.</b>Leer diez libros, ver veinte series, llegar a una cifra ahorrada: ponle una meta y Bitácora va contando sola con lo que ya apuntas.</div></div>`;
            if (objetivosVista === 'tablero') return `<div class="objetivos">${cab}${renderGoalsKanban(todos)}</div>`;
            const bloque = (titulo, lista) => lista.length ? `<section class="obj-bloque">${titulo ? `<h3>${titulo} <span>${lista.length}</span></h3>` : ''}<div class="obj-rejilla">${lista.map(objetivoTarjeta).join('')}</div></section>` : '';
            let html = '';
            if (objetivosFiltro !== 'hechos') {
                const fijados = curso.filter(g => g.fijado);
                html += bloque('lo primero.', fijados);
                html += '<div class="obj-columnas">';
                OBJETIVO_PLAZOS.forEach(([k, texto]) => { html += bloque(texto, curso.filter(g => !g.fijado && (OBJETIVO_PLAZOS.some(p => p[0] === g.term) ? g.term : 'short') === k)); });
                html += '</div>';
                if (!curso.length && objetivosFiltro === 'curso') html += '<div class="vista-vacio"><b>nada en curso.</b>Todo lo que te habías propuesto está conseguido.</div>';
            }
            if (objetivosFiltro !== 'curso') {
                const anio = g => (g.completadoEn || '').slice(0, 4);
                [...new Set(hechos.map(anio))].sort().reverse().forEach(a => { html += bloque(a ? `conseguidos en ${a}.` : 'conseguidos.', hechos.filter(g => anio(g) === a)); });
                if (!hechos.length && objetivosFiltro === 'hechos') html += '<div class="vista-vacio"><b>ninguno conseguido todavía.</b>Cuando llegues a una meta, se queda aquí con su fecha.</div>';
            }
            return `<div class="objetivos">${cab}${html}</div>`;
        }

        function renderGoalsKanban(goals) {
            return `<div class="kanban-board" id="goals-kanban-board">
                ${[['Pendiente', 'pendientes.'], ['En progreso', 'en marcha.'], ['Completado', 'conseguidos.']].map(([col, nombre]) => {
                    const items = goals.filter(g => (g.status || 'Pendiente') === col).sort(objetivosOrden);
                    return `<div class="kanban-column" ondragover="event.preventDefault()" ondrop="goalColumnDrop(event,'${col}')">
                        <div class="kanban-column-head">${nombre} <span>${items.length}</span></div>
                        ${items.map(g => { const m = objetivoMedida(g); return `<div class="kanban-card obj-ficha-tablero" draggable="true" ondragstart="event.dataTransfer.setData('text/plain','${jsAttr(g.id)}')" data-open-entry="${escapeHtml(g.id)}" style="--c:${objetivoColor(g)}">
                                <div class="kanban-card-title">${escapeHtml(g.title)}<b class="${objetivoEsDinero(g) ? 'cifra' : ''}">${m.pct === null ? '' : m.pct + ' %'}</b></div>${objetivoBarra(g, m)}
                            </div>`; }).join('')}
                    </div>`;
                }).join('')}
            </div>`;
        }

        async function goalColumnDrop(event, status) {
            event.preventDefault();
            const g = objetivoPorId(event.dataTransfer.getData('text/plain'));
            if (!g || (g.status || 'Pendiente') === status) return;
            if (status === 'Completado') objetivoPonerHecho(g);
            else { if (objetivoHecho(g)) objetivoReabrir(g); g.status = status; }
            await objetivoGuardar();
        }

        // ---- Acciones ----
        const objetivoPorId = id => entries.find(e => e.id === id && e.type === 'goal');
        async function objetivoGuardar(mensaje) {
            filteredEntries = [...entries];
            repintarTrasModal();
            try { await saveData(); if (mensaje) showToast(mensaje); return true; }
            catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); return false; }
        }
        async function objetivoAlternar(id, desdeFicha) {
            const g = objetivoPorId(id);
            if (!g) return;
            const antes = structuredClone(g);
            if (objetivoHecho(g)) objetivoReabrir(g); else objetivoPonerHecho(g);
            if (objetivoHecho(g)) haptico('exito');
            const guardado = objetivoGuardar();
            showToastConDeshacer(objetivoHecho(g) ? 'Objetivo conseguido.' : 'Objetivo abierto otra vez.', () => {
                const i = entries.findIndex(e => e.id === id);
                if (i >= 0) { entries[i] = antes; objetivoGuardar(); }
            });
            if (desdeFicha) openObjetivo(id);
            await guardado;
        }
        function objetivoFijar(id) {
            const g = objetivoPorId(id);
            if (!g) return;
            if (g.fijado) delete g.fijado; else g.fijado = true;
            objetivoGuardar();
        }
        function objetivoMenu(boton, id) {
            const g = objetivoPorId(id);
            if (!g) return;
            const hecho = objetivoHecho(g);
            abrirMenuAcciones(boton, [
                ...(!hecho && g.goalType === 'numeric' && !g.auto ? [['apuntar avance.', () => openObjetivo(id, true)]] : []),
                [hecho ? 'volver a abrir.' : 'marcar como conseguido.', () => objetivoAlternar(id)],
                ...(hecho ? [] : [[g.fijado ? 'quitar de lo primero.' : 'poner en lo primero.', () => objetivoFijar(id)]]),
                ['editar.', () => openEditEntry(id)],
                ['eliminar.', () => deleteEntry(id)],
            ]);
        }
        async function objetivoApuntar(id, sumar) {
            const g = objetivoPorId(id);
            if (!g) return;
            const n = sumar ? finRedondo((Number(g.currentValue) || 0) + sumar) : parseFloat(String(document.getElementById('obj-actual')?.value || '').replace(',', '.'));
            if (!Number.isFinite(n) || n < 0) { showToast('Pon un número válido', true); return; }
            g.currentValue = n;
            if (Number(g.targetValue) > 0 && n >= Number(g.targetValue)) objetivoPonerHecho(g);
            else g.status = n > 0 ? 'En progreso' : 'Pendiente';
            const guardado = objetivoGuardar(objetivoHecho(g) ? 'Objetivo conseguido.' : 'Apuntado');
            openObjetivo(id);
            await guardado;
        }
        async function toggleGoalMilestone(goalId, index) {
            const g = objetivoPorId(goalId), hito = g?.milestones?.[index];
            if (!hito) return;
            hito.done = !hito.done;
            if (g.goalType !== 'numeric') {
                if (g.milestones.every(m => m.done)) objetivoPonerHecho(g);
                else objetivoReabrir(g);
            }
            const guardado = objetivoGuardar(objetivoHecho(g) && hito.done ? 'Objetivo conseguido.' : '');
            openObjetivo(goalId);
            await guardado;
        }

        // ---- Ficha ----
        function openObjetivo(id, apuntar) {
            const g = objetivoPorId(id);
            if (!g) return;
            const m = objetivoMedida(g), hecho = objetivoHecho(g), f = objetivoFuente(g), ref = f?.refs?.().find(r => r[0] === g.auto.ref)?.[1];
            const hitos = Array.isArray(g.milestones) ? g.milestones : [], tiempo = objetivoTextoTiempo(g), aMano = g.goalType === 'numeric' && !g.auto && !hecho;
            const periodo = f && (f.lista || f.periodo) ? (g.auto.desde ? `desde el ${fechaEs(g.auto.desde, { day: 'numeric', month: 'long', year: 'numeric' })}` : 'desde siempre') + (objetivoFin(g) ? ` hasta el ${fechaEs(objetivoFin(g), { day: 'numeric', month: 'long', year: 'numeric' })}` : '') : '';
            const vinculados = getBacklinks(g.id).some(e => e.type === 'project');
            openSheet({ mode: 'detalle', clase: 'obj-ficha', content: `
                <div class="modal-title modal-title-contenido">${escapeHtml(g.title)}</div>
                <div style="--c:${objetivoColor(g)}">
                    <div class="obj-ficha-cifra"><b class="${objetivoEsDinero(g) ? 'cifra' : ''}">${m.pct === null ? '' : m.pct + ' %'}</b><span>${objetivoTextoAvance(g, m)}</span></div>
                    ${objetivoBarra(g, m)}
                    <p class="obj-ficha-nota">${[(OBJETIVO_PLAZOS.find(p => p[0] === g.term) || OBJETIVO_PLAZOS[0])[1].replace('.', ''), tiempo].filter(Boolean).join(', ')}.</p>
                    ${f ? `<p class="obj-ficha-nota">Lo cuenta Bitácora: ${escapeHtml(f.nombre.replace('.', ''))}${ref ? ` («${escapeHtml(ref)}»)` : ''}${periodo ? ', ' + periodo : ''}.${m.sinFecha ? ` ${m.sinFecha === 1 ? 'Hay 1 que no cuenta porque no tiene' : `Hay ${m.sinFecha} que no cuentan porque no tienen`} fecha de fin.` : ''}</p>` : ''}
                    ${aMano ? `<div class="obj-apuntar"><input id="obj-actual" class="modal-input" type="text" inputmode="decimal" value="${escapeHtml(String(g.currentValue ?? 0).replace('.', ','))}" aria-label="Lo que llevas" onkeydown="if(event.key==='Enter')objetivoApuntar('${jsAttr(g.id)}')"><button class="vista-btn" onclick="objetivoApuntar('${jsAttr(g.id)}')">apuntar.</button><button class="vista-btn" onclick="objetivoApuntar('${jsAttr(g.id)}', 1)">sumar 1.</button></div>` : ''}
                    ${m.items?.length && m.items[0].titulo ? `<h4>lo que ha contado.</h4><div class="obj-contado">${m.items.slice(0, 12).map(x => `<div><span>${escapeHtml(x.titulo || '')}</span><time>${x.fecha ? fechaEs(x.fecha, { day: 'numeric', month: 'short', year: x.fecha.slice(0, 4) === todayISO().slice(0, 4) ? undefined : 'numeric' }) : 'sin fecha'}</time></div>`).join('')}${m.items.length > 12 ? `<div><span>y ${m.items.length - 12} más.</span></div>` : ''}</div>` : ''}
                    ${hitos.length ? `<h4>hitos.</h4>${hitos.map((h, i) => `<label class="project-task-row"><input type="checkbox" ${h.done ? 'checked' : ''} onchange="toggleGoalMilestone('${jsAttr(g.id)}',${i})"><span class="${h.done ? 'done' : ''}">${escapeHtml(h.text)}</span></label>`).join('')}` : ''}
                    ${g.notes ? `<h4>notas.</h4><div class="obj-ficha-notas">${linkifyText(g.notes)}</div>` : ''}
                    ${g.tags?.length ? `<p class="obj-ficha-nota">${g.tags.map(t => '#' + escapeHtml(t)).join(' ')}</p>` : ''}
                    ${vinculados ? renderGoalLinkedProjects(g.id, g.title || '') : ''}
                    ${renderEntryDocsSection('goals', g.id, 'Documentos')}
                </div>
                ${renderBacklinksBlock(g.id, ['project'])}
                <div class="entry-detail-actions"><button class="btn-modal-primary" onclick="objetivoAlternar('${jsAttr(g.id)}', true)">${hecho ? 'volver a abrir.' : 'marcar como conseguido.'}</button><button class="btn-secondary" style="width:auto" onclick="openEditEntry('${jsAttr(g.id)}')">editar.</button><button class="btn-secondary" style="width:auto" onclick="deleteEntry('${jsAttr(g.id)}')">eliminar.</button></div>` });
            loadEntryDocs('goals', g.id);
            if (apuntar) { const el = document.getElementById('obj-actual'); enfocarSiTeclado(() => el); el?.select?.(); }
        }

        // ---- Crear y editar ----
        // El borrador guarda lo escrito: al elegir una opción se repinta el formulario y no se pierde nada.
        let objetivoBorrador = null;
        const objetivoAnio = mas => (Number(todayISO().slice(0, 4)) + mas) + '-01-01';
        function openEditarObjetivo(g) {
            const hitos = (g?.milestones || []).map(m => m.text + (m.done ? ' ✓' : '')).join('\n');
            objetivoBorrador = {
                id: g?.id || null, titulo: g?.title || '', modo: g ? (g.auto ? 'auto' : g.goalType === 'numeric' ? 'numero' : hitos ? 'hitos' : 'simple') : 'auto',
                fuente: g?.auto?.fuente || '', ref: g?.auto?.ref || '', desde: g ? g.auto?.desde || '' : objetivoAnio(todayISO().slice(5, 7) === '12' ? 1 : 0), limite: g?.limite || '',
                meta: g?.targetValue ? String(g.targetValue).replace('.', ',') : '', actual: g?.currentValue ? String(g.currentValue).replace('.', ',') : '', unidad: g?.unit || '',
                plazo: g?.term || 'short', hitos, etiquetas: (g?.tags || []).join(', '), notas: g?.notes || '', mas: !!(g?.notes || g?.tags?.length),
            };
            if (!objetivoBorrador.fuente) objetivoBorrador.fuente = objetivoFuentesVisibles()[0]?.[0] || '';
            openSheet({ mode: 'editor', clase: 'obj-editor', content: `<div class="modal-title">${g ? 'editar objetivo.' : 'nuevo objetivo.'}</div><div id="obj-editor-cuerpo">${objetivoEditorHtml()}</div>
                <button class="btn-modal-primary" onclick="guardarObjetivo(this)">guardar.</button>` });
            enfocarSiTeclado(() => document.getElementById('obj-titulo'));
        }
        function objetivoFuentesVisibles() {
            return Object.entries(OBJETIVO_FUENTES).filter(([, f]) => apartadoVisible(f.vista) && (!f.refs || f.refs().length));
        }
        function objetivoPoner(campo, valor, repinta) {
            const b = objetivoBorrador;
            if (!b) return;
            b[campo] = valor;
            const hoja = document.querySelector('#modal-container .modal-sheet');
            if (repinta) {
                if (campo === 'fuente') b.ref = OBJETIVO_FUENTES[valor]?.refs?.()[0]?.[0] || '';
                if (hoja) hoja.dataset.sucio = '1';
                const c = document.getElementById('obj-editor-cuerpo');
                if (c) c.innerHTML = objetivoEditorHtml();
                return;
            }
            const vista = document.getElementById('obj-vista');
            if (vista) vista.innerHTML = objetivoVistaPrevia();
            const titulo = document.getElementById('obj-titulo');
            if (titulo) titulo.placeholder = objetivoTituloPropuesto() || 'Qué quieres conseguir';
        }
        const objetivoNumero = t => { const n = parseFloat(String(t ?? '').replace(/\s|€/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
        function objetivoTituloPropuesto() {
            const b = objetivoBorrador, f = b.modo === 'auto' && OBJETIVO_FUENTES[b.fuente], n = objetivoNumero(b.meta);
            if (!f || !(n > 0)) return '';
            const anio = (f.lista || f.periodo) && b.desde.endsWith('-01-01') ? ' en ' + b.desde.slice(0, 4) : '', ref = f.refs?.().find(r => r[0] === b.ref)?.[1] || '';
            if (b.fuente === 'racha') return `Racha de ${goalNumber(n)} con ${ref}`;
            if (b.fuente === 'rutina') return `${ref}: ${goalNumber(n)} ${n === 1 ? 'día' : 'días'}${anio}`;
            if (f.grupo === 'dinero') return `${f.titulo} ${goalNumber(n)} €${b.fuente === 'cuenta' ? ' en ' + ref : f.de ? ' ' + f.de : ''}${anio}`;
            return `${f.titulo} ${goalNumber(n)} ${n === 1 ? f.una : f.varias}${anio}`;
        }
        function objetivoDeBorrador() {
            const b = objetivoBorrador, auto = b.modo === 'auto', numero = auto || b.modo === 'numero', f = auto && OBJETIVO_FUENTES[b.fuente];
            return { type: 'goal', status: 'Pendiente', goalType: numero ? 'numeric' : 'simple', limite: b.limite,
                targetValue: numero ? objetivoNumero(b.meta) : undefined, currentValue: numero ? objetivoNumero(b.actual) : undefined, unit: auto ? (f.grupo === 'dinero' ? '€' : f.varias) : numero ? b.unidad.trim() : undefined,
                auto: auto ? { fuente: b.fuente, desde: f.lista || f.periodo ? b.desde : '', ...((f.lista || f.periodo) && b.desde.endsWith('-01-01') ? { hasta: b.desde.slice(0, 4) + '-12-31' } : {}), ...(f.refs ? { ref: b.ref } : {}) } : undefined };
        }
        function objetivoVistaPrevia() {
            const b = objetivoBorrador;
            if (b.modo !== 'auto' || !OBJETIVO_FUENTES[b.fuente]) return '';
            const g = objetivoDeBorrador(), m = objetivoMedida(g);
            const llevas = `Ahora mismo llevas <b>${objetivoCifra(g, m.actual)}</b>${objetivoEsDinero(g) ? '' : ' ' + escapeHtml(objetivoUnidad(g, m.actual))}`;
            return `${llevas}${m.meta > 0 ? (m.actual >= m.meta ? ': con esta meta ya estaría conseguido.' : `, un ${m.pct} %.`) : '.'}${m.sinFecha ? ` ${m.sinFecha} sin fecha de fin no ${m.sinFecha === 1 ? 'cuenta' : 'cuentan'}.` : ''}`;
        }
        function objetivoEditorHtml() {
            const b = objetivoBorrador, f = OBJETIVO_FUENTES[b.fuente], auto = b.modo === 'auto';
            const carril = (campo, opciones) => `<div class="vista-seg obj-carril" role="group">${opciones.map(([v, t]) => `<button type="button" aria-pressed="${b[campo] === v}" onclick="objetivoPoner('${campo}','${jsAttr(v)}',true)">${t}</button>`).join('')}</div>`;
            const texto = (id, campo, extra = '') => `<input id="${id}" class="modal-input" value="${escapeHtml(b[campo])}" oninput="objetivoPoner('${campo}', this.value)" ${extra}>`;
            const visibles = objetivoFuentesVisibles();
            const desdes = [[objetivoAnio(0), 'este año.'], ...(todayISO().slice(5, 7) >= '11' ? [[objetivoAnio(1), `en ${objetivoAnio(1).slice(0, 4)}.`]] : []), [todayISO(), 'desde hoy.'], ['', 'desde siempre.']];
            if (b.desde && !desdes.some(d => d[0] === b.desde)) desdes.push([b.desde, `desde el ${fechaEs(b.desde, { day: 'numeric', month: 'short', year: 'numeric' })}.`]);
            return `
                <div class="modal-label">cómo se mide.</div>
                ${carril('modo', [['auto', 'automático.'], ['numero', 'con un número.'], ['hitos', 'con hitos.'], ['simple', 'sí o no.']])}
                <p class="obj-ayuda">${{ auto: 'Bitácora lo cuenta con lo que ya apuntas y lo da por conseguido al llegar.', numero: 'Apuntas tú el avance: kilómetros, kilos, páginas, lo que sea.', hitos: 'Una lista de pasos. El porcentaje sale de los que llevas hechos.', simple: 'Sin medir nada: lo marcas cuando lo consigas.' }[b.modo]}</p>
                ${auto ? `<div class="obj-fuentes">${Object.entries(OBJETIVO_GRUPOS).map(([k, nombre]) => {
                    const suyas = visibles.filter(([, x]) => x.grupo === k);
                    return suyas.length ? `<div style="--c:var(--obj-${k})"><span>${nombre}</span><div>${suyas.map(([id, x]) => `<button type="button" aria-pressed="${b.fuente === id}" onclick="objetivoPoner('fuente','${id}',true)">${x.nombre}</button>`).join('')}</div></div>` : '';
                }).join('')}</div>` : ''}
                ${auto && f?.refs ? `<div class="modal-label">${f.grupo === 'dinero' ? 'cuál.' : 'qué rutina.'}</div><select class="modal-input" onchange="objetivoPoner('ref', this.value)">${f.refs().map(([v, t]) => `<option value="${escapeHtml(v)}" ${b.ref === v ? 'selected' : ''}>${escapeHtml(t)}</option>`).join('')}</select>` : ''}
                ${auto || b.modo === 'numero' ? `<div class="modal-row"><div><div class="modal-label">meta${auto && f ? (f.grupo === 'dinero' ? ', en euros' : ', en ' + (b.fuente === 'racha' ? 'días seguidos' : f.varias)) : ''}.</div>${texto('obj-meta', 'meta', 'inputmode="decimal" placeholder="20" autocomplete="off"')}</div>
                    ${auto ? '' : `<div><div class="modal-label">llevas.</div>${texto('obj-llevas', 'actual', 'inputmode="decimal" placeholder="0" autocomplete="off"')}</div><div><div class="modal-label">unidad.</div>${texto('obj-unidad', 'unidad', 'placeholder="km, kilos, páginas"')}</div>`}</div>` : ''}
                ${auto && (f?.lista || f?.periodo) ? `<div class="modal-label">desde cuándo.</div>${carril('desde', desdes)}` : ''}
                ${auto ? `<p class="obj-ayuda obj-vista" id="obj-vista">${objetivoVistaPrevia()}</p>` : ''}
                ${b.modo === 'hitos' ? objetivoHitosHtml(b) : ''}
                <div class="modal-label">nombre.</div>
                ${texto('obj-titulo', 'titulo', `placeholder="${escapeHtml(objetivoTituloPropuesto() || 'Qué quieres conseguir')}" autocomplete="off"`)}
                <div class="modal-row"><div><div class="modal-label">plazo.</div>${carril('plazo', [['short', 'corto.'], ['medium', 'medio.'], ['long', 'largo.']])}</div>
                <div><div class="modal-label">fecha límite, si la tiene.</div><input type="date" id="obj-limite" class="modal-input" value="${escapeHtml(b.limite)}" onchange="objetivoPoner('limite', this.value)"></div></div>
                <details class="obj-mas" ${b.mas ? 'open' : ''} ontoggle="objetivoBorrador && (objetivoBorrador.mas = this.open)"><summary>más.</summary>
                    ${b.modo === 'hitos' ? '' : objetivoHitosHtml(b)}
                    <div class="modal-label">notas.</div><textarea class="modal-input" rows="3" oninput="objetivoPoner('notas', this.value)">${escapeHtml(b.notas)}</textarea>
                    <div class="modal-label">etiquetas, separadas por comas.</div>${texto('modal-tags', 'etiquetas', 'placeholder="personal, 2026"')}
                </details>`;
        }
        function objetivoHitosHtml(b) {
            return `<div class="modal-label">hitos, uno por línea.</div><textarea class="modal-input" rows="4" placeholder="El primer paso&#10;El siguiente" oninput="objetivoPoner('hitos', this.value)">${escapeHtml(b.hitos)}</textarea>`;
        }
        async function guardarObjetivo(boton) {
            const b = objetivoBorrador;
            if (!b) return;
            const nuevo = objetivoDeBorrador(), titulo = b.titulo.trim() || objetivoTituloPropuesto();
            if (nuevo.goalType === 'numeric' && !(nuevo.targetValue > 0)) { showToast('Pon una meta mayor que cero', true); document.getElementById('obj-meta')?.focus(); return; }
            if (!titulo) { showToast('Ponle un nombre', true); document.getElementById('obj-titulo')?.focus(); return; }
            const antes = b.id ? objetivoPorId(b.id) : null;
            if (b.id && !antes) { showToast('Ese objetivo ya no está', true); closeModal(); return; }
            boton.disabled = true;
            const hitos = b.hitos.split('\n').map(t => t.trim()).filter(Boolean).map(t => ({ text: t.replace(/\s*(?:✓|✔|☑|\[x\])$/i, ''), done: /(?:✓|✔|☑|\[x\])$/i.test(t) }));
            const g = antes || { id: 'entry_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8), type: 'goal', categoryId: getCategoryIdForType('goal'), date: todayISO(), status: 'Pendiente' };
            const mismaMeta = antes && Number(antes.targetValue) === nuevo.targetValue && JSON.stringify([antes.auto?.fuente, antes.auto?.ref, antes.auto?.desde || '']) === JSON.stringify([nuevo.auto?.fuente, nuevo.auto?.ref, nuevo.auto?.desde || '']);
            if (antes?.auto?.reabierto && nuevo.auto && mismaMeta) nuevo.auto.reabierto = antes.auto.reabierto;
            Object.assign(g, { title: titulo, term: b.plazo, goalType: nuevo.goalType, milestones: hitos, notes: b.notas.trim(), tags: b.etiquetas.split(',').map(t => t.trim()).filter(Boolean) });
            ['auto', 'limite', 'targetValue', 'unit'].forEach(k => { if (nuevo[k] || nuevo[k] === 0) g[k] = nuevo[k]; else delete g[k]; });
            if (nuevo.goalType !== 'numeric') delete g.currentValue;
            else if (!nuevo.auto) g.currentValue = nuevo.currentValue;
            // Subir la meta de uno conseguido lo vuelve a abrir.
            if (antes && objetivoHecho(g) && !mismaMeta && nuevo.goalType === 'numeric') { g.status = 'En progreso'; delete g.completadoEn; }
            if (!objetivoHecho(g) && !nuevo.auto && nuevo.goalType === 'numeric') { if (g.currentValue >= g.targetValue) objetivoPonerHecho(g); else if (g.currentValue > 0) g.status = 'En progreso'; }
            if (!antes) entries.push(g);
            objetivoBorrador = null;
            closeModal();
            await objetivoGuardar('Guardado');
        }
