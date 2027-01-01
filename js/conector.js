        // ============================================================
        //  CONECTOR CLAUDE / CHATGPT (ver supabase/functions/bitacora-mcp)
        //  Lo que el usuario pide apuntar desde Claude o ChatGPT llega a
        //  conector_bandeja en vez de a sus datos: la app abierta guarda su
        //  estado en memoria y habría pisado el cambio. Aquí se incorpora
        //  con la misma lógica que el resto de la app (ids "ia_<fila>", así
        //  dos dispositivos abiertos a la vez no lo duplican), se guarda y se
        //  vacía la bandeja.
        // ============================================================
        const CONECTOR_URL = SUPABASE_URL + '/functions/v1/bitacora-mcp/';
        let aplicandoBandeja = false;

        const REGISTRO_CONECTOR_MAX = 300;

        function localizarTareaConector(id) {
            resetDayPlannerIfNeeded();
            let i = dayPlanner.backlog.findIndex(t => t.id === id);
            if (i >= 0) return { lista: dayPlanner.backlog, i, dia: null };
            for (const k of Object.keys(dayPlanner.days)) {
                i = (dayPlanner.days[k] || []).findIndex(t => t.id === id);
                if (i >= 0) return { lista: dayPlanner.days[k], i, dia: k };
            }
            return null;
        }

        const LISTAS_CONECTOR = {
            evento: () => entries, entrada: () => entries, movimiento: () => financePro.transactions,
            habito: () => habits, recurrente: () => recurringTasks, nota: () => notes, enlace: () => links,
            deseo: () => (ensureLongTermData(), financeProfile.wishlist), coleccionable: () => collectibles, pedido: () => pedidos,
            receta: () => listaCompra?.recetas,
        };

        // Algo de dentro de un viaje (reserva, punto del itinerario, lugar,
        // gasto, lista o cosa de una lista). Los gastos antiguos sin id se
        // nombran por su posición (gasto_0...), como los lee el conector.
        // Igual que quitarDeViaje en la función bitacora-mcp.
        function localizarEnViaje(viajeId, id, ruta) {
            const v = entries.find(e => e.id === viajeId && e.type === 'travel');
            if (!v) return null;
            // El primer borrado fija los ids por posición: así el segundo no se corre.
            (v.expenses || []).forEach((g, i) => { if (g && !g.id) g.id = 'gasto_' + i; });
            if (ruta) {
                const l = ruta.listaId ? (v.listas || []).find(x => x.id === ruta.listaId) : v;
                if (!l) return null;
                if (!Array.isArray(l[ruta.clave])) l[ruta.clave] = [];
                return { lista: l[ruta.clave], i: -1, ruta };
            }
            for (const clave of ['transportes', 'alojamientos', 'itinerario', 'places', 'expenses', 'listas']) {
                const lista = v[clave] || [];
                const i = lista.findIndex(x => x?.id === id);
                if (i >= 0) return { lista, i, ruta: { clave } };
            }
            for (const l of v.listas || []) {
                const i = (l.items || []).findIndex(x => x?.id === id);
                if (i >= 0) return { lista: l.items, i, ruta: { clave: 'items', listaId: l.id } };
            }
            return null;
        }

        function localizarConector(coleccion, id) {
            if (coleccion === 'tarea') return localizarTareaConector(id);
            const lista = LISTAS_CONECTOR[coleccion]?.() || null;
            const i = lista ? lista.findIndex(x => x.id === id) : -1;
            return i >= 0 ? { lista, i, dia: null } : null;
        }

        function insertarConector(coleccion, item, dia, i) {
            let lista;
            if (item?.id != null && localizarConector(coleccion, item.id)) return;
            if (LISTAS_CONECTOR[coleccion]) lista = LISTAS_CONECTOR[coleccion]();
            else if (dia) lista = dayPlanner.days[dia] = Array.isArray(dayPlanner.days[dia]) ? dayPlanner.days[dia] : [];
            else lista = dayPlanner.backlog;
            lista.splice(Math.min(Math.max(0, i ?? lista.length), lista.length), 0, item);
        }

        // Igual que al marcarla a mano (togglePlannerItemDone): una tarea
        // del día hecha deja constancia en el calendario y, si viene de un
        // trabajo de Estudios, un proyecto o una lista de Panorama, lo marca también.
        function marcarTareaConector(item, enDia, hecha) {
            item.done = hecha;
            if (hecha) item.hechaEn = Date.now(); else delete item.hechaEn;
            if (!enDia) return;
            if (item.linkedAssignmentId) { const a = findAssignmentById(item.linkedAssignmentId); if (a) a.done = hecha; }
            if (item.proyectoTareaId && typeof proyectoTareaDesdePlanner === 'function') proyectoTareaDesdePlanner(item.proyectoId, item.proyectoTareaId, hecha);
            if (item.listaTareaId && typeof listaTareaDesdePlanner === 'function') listaTareaDesdePlanner(item.listaId, item.listaTareaId, hecha);
            const logId = 'planner_done_' + item.id;
            entries = entries.filter(e => e.id !== logId);
            if (hecha) entries.push({ id: logId, type: 'event', eventType: 'otro', title: 'Completado: ' + item.title, date: todayISO(), time: item.time || '', place: '', notes: item.notes || '', category: 'Planificador', calendarLog: true, ...camposCompletado(item, typeof enDia === 'string' ? enDia : null) });
        }

        // Misma lógica que moverTarea en la función del conector: con día y
        // hora va a la línea de ese día; sin alguno de los dos, a "tareas
        // pendientes".
        function moverTareaConector(id, c) {
            const loc = localizarTareaConector(id);
            if (!loc) return false;
            const it = loc.lista[loc.i];
            if (c.titulo !== undefined) it.title = c.titulo;
            if (c.notas !== undefined) it.notes = c.notas;
            // 3.5: la fecha límite va aparte del día en que se hace (plazoPoner, js/planificador.js).
            if (c.sinFechaLimite) plazoPoner(it, '', '');
            else if (c.fechaLimite !== undefined) plazoPoner(it, c.fechaLimite, c.horaLimite);
            else if (c.horaLimite !== undefined && it.fechaLimite) plazoPoner(it, it.fechaLimite, c.horaLimite);
            if (c.fecha !== undefined || c.hora !== undefined || c.sinFecha) {
                const dia = c.sinFecha ? null : (c.fecha || loc.dia);
                const hora = c.sinFecha ? '' : (c.hora || it.time || '');
                loc.lista.splice(loc.i, 1);
                if (dia && hora) { it.time = hora; insertarConector('tarea', it, dia); }
                else { delete it.time; dayPlanner.backlog.unshift(it); }
            }
            if (c.hecha !== undefined) marcarTareaConector(it, localizarTareaConector(id)?.dia || false, !!c.hecha);
            return true;
        }

        // Aplica una operación de la bandeja y devuelve su línea del registro
        // (o null si ya estaba aplicada o ya no hay a qué aplicarla).
        // Lo que llega de la IA a veces separa con el punto medio («a · b»),
        // que no va con el estilo de la app: se guarda con comas.
        function sinPuntoMedioConector(v) {
            if (typeof v === 'string') return v.replace(/\s*·\s*/g, ', ');
            if (Array.isArray(v)) return v.map(sinPuntoMedioConector);
            if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, sinPuntoMedioConector(x)]));
            return v;
        }

        function aplicarOpConector(op, ref) {
            op = sinPuntoMedioConector(op);
            const linea = (tipo, resumen, deshacer) => ({ id: ref, cuando: new Date().toISOString(), tipo, resumen, deshacer });
            const corto = t => { const x = String(t || '').trim(); return x.length > 70 ? x.slice(0, 70) + '…' : x; };
            if (op.tipo === 'evento') {
                if (entries.some(e => e.id === ref)) return null;
                entries.push({ id: ref, title: op.titulo, type: 'event', categoryId: getCategoryIdForType('event'), tags: [], eventType: op.eventType || 'otro', date: op.fecha, time: op.hora || '', place: op.lugar || '', notes: op.notas || '' });
                filteredEntries = [...entries];
                return linea('evento', `evento «${corto(op.titulo)}» el ${op.fecha}${op.hora ? ' a las ' + op.hora : ''}.`, { accion: 'quitar', coleccion: 'evento', id: ref });
            }
            // Lo dictado a Siri pasa por el mismo intérprete que el + de la app.
            if (op.tipo === 'apuntar') {
                if (registroConector.some(l => l.id === ref)) return null;
                const hechos = [], avisos = [], apuntes = [];
                apuntarTrocear(op.texto).forEach(t => {
                    const r = interpretarApunte(t);
                    const tipo = apuntarTipo(r);
                    const res = apuntarCrear(t, r, tipo);
                    if (res.error) return;
                    apuntarRegistrar(t, tipo, res.aviso, res.hecho);
                    apuntes.push(apuntesRecientes[0].id);
                    hechos.push(res.hecho);
                    avisos.push(res.aviso.charAt(0).toLowerCase() + res.aviso.slice(1));
                });
                if (!hechos.length) {
                    const l = aplicarOpConector({ tipo: 'tarea', titulo: op.texto }, ref);
                    return l && linea('apuntar', `desde Siri, «${corto(op.texto)}» en tareas pendientes.`, l.deshacer);
                }
                return linea('apuntar', `desde Siri, «${corto(op.texto)}»: ${avisos.join(', ')}.`, { accion: 'apuntes', hechos, apuntes });
            }
            if (op.tipo === 'correo') {
                const l = aplicarOpConector({ tipo: 'tarea', titulo: op.asunto ? `Correo: ${op.asunto}` : 'Correo reenviado', notas: [op.de ? 'De ' + op.de : '', op.extracto].filter(Boolean).join('\n') }, ref);
                return l && linea('correo', `correo «${corto(op.asunto || op.de)}» en tareas pendientes.`, l.deshacer);
            }
            if (op.tipo === 'pedido') {
                const seg = String(op.seguimiento || '').toUpperCase();
                if (pedidos.some(p => p.id === ref || (seg && p.seguimiento === seg))) return null;
                pedidos.push({ id: ref, titulo: op.titulo || 'Pedido', tienda: op.tienda || op.transportista || '', seguimiento: seg, url: op.url || '', fechaPedido: op.fechaPedido || todayISO(), fechaEstimada: op.fechaEstimada || '', estado: 'pedido', historial: [{ fecha: todayISO(), estado: 'pedido', nota: op.nota || 'Llegó por tu correo' }] });
                return linea('pedido', `envío «${corto(op.titulo)}»${op.tienda ? ' de ' + op.tienda : ''}.`, { accion: 'pedido_quitar', id: ref });
            }
            if (op.tipo === 'tarea') {
                if (localizarTareaConector(ref)) return null;
                if (op.fecha && op.hora) insertarConector('tarea', plazoPoner({ id: ref, time: op.hora, title: op.titulo, notes: op.notas || '', done: false }, op.fechaLimite, op.horaLimite), op.fecha);
                else dayPlanner.backlog.unshift(plazoPoner({ id: ref, title: op.titulo, notes: [op.fecha ? 'para el ' + fechaLegible(op.fecha) : '', op.notas || ''].filter(Boolean).join(', '), done: false }, op.fechaLimite, op.horaLimite));
                return linea('tarea', `tarea «${corto(op.titulo)}»${op.fecha && op.hora ? ` el ${op.fecha} a las ${op.hora}` : ' en tareas pendientes'}${op.fechaLimite ? `, para entregar el ${op.fechaLimite}${op.horaLimite ? ' a las ' + op.horaLimite : ''}` : ''}.`, { accion: 'quitar', coleccion: 'tarea', id: ref });
            }
            if (op.tipo === 'movimiento' && op.clase === 'traspaso') {
                if (financePro.transactions.some(t => t.id === ref) || !financePro.accounts[op.cuenta] || !financePro.accounts[op.aCuenta] || op.cuenta === op.aCuenta) return null;
                financePro.transactions.push({ id: ref, date: op.fecha, account: op.cuenta, type: 'transfer', transferTo: op.aCuenta, amount: op.importe, note: op.concepto || undefined, manual: true, needsReview: false });
                return linea('movimiento', `traspaso de ${financeMoney(op.importe)} de ${financePro.accounts[op.cuenta].name} a ${financePro.accounts[op.aCuenta].name}, ${corto(op.concepto)} (${op.fecha}).`, { accion: 'quitar', coleccion: 'movimiento', id: ref });
            }
            // Ahorro: sale de una cuenta hacia algo que no es cuenta de Bitácora (bolsillo, cuenta remunerada); ni gasto ni ingreso.
            if (op.tipo === 'movimiento' && op.clase === 'ahorro') {
                if (financePro.transactions.some(t => t.id === ref) || !financePro.accounts[op.cuenta]) return null;
                const sale = op.type !== 'income';
                financePro.transactions.push({ id: ref, date: op.fecha, account: op.cuenta, type: sale ? 'expense' : 'income', amount: op.importe, note: op.concepto || undefined, ahorro: true, manual: true, needsReview: false });
                let emergencia = 0;
                if (op.emergencia && !(financeProfile.emergencyFijadoEn && op.cuando && op.cuando < financeProfile.emergencyFijadoEn)) {
                    const antes = Number(financeProfile.emergency) || 0;
                    financeProfile.emergency = Math.max(0, Math.round((antes + (sale ? 1 : -1) * Number(op.importe)) * 100) / 100);
                    emergencia = Math.round((financeProfile.emergency - antes) * 100) / 100;
                }
                return linea('movimiento', `${sale ? 'ahorro' : 'vuelta de un ahorro'}: ${financeMoney(op.importe)}, ${corto(op.concepto)} (${op.fecha})${emergencia ? `, fondo de emergencia ${emergencia > 0 ? '+' : '−'}${financeMoney(Math.abs(emergencia))}` : ''}.`, { accion: 'quitar', coleccion: 'movimiento', id: ref, emergencia });
            }
            if (op.tipo === 'movimiento' && op.clase === 'inversion') {
                if (financePro.transactions.some(t => t.id === ref) || !financePro.accounts[op.cuenta]) return null;
                const sale = op.type !== 'income';
                const cuentas = financeProfile.investmentAccounts || [];
                const n = x => stripAccents(String(x || '').toLowerCase()).trim();
                const acc = (op.cuentaInversionId && cuentas.find(c => c.id === op.cuentaInversionId))
                    || (op.cuentaInversionNombre && cuentas.find(c => n(c.name) === n(op.cuentaInversionNombre) || n(c.name).includes(n(op.cuentaInversionNombre))))
                    || null;
                financePro.transactions.push({
                    id: ref, date: op.fecha, account: op.cuenta, type: sale ? 'expense' : 'income',
                    amount: op.importe, category: sale ? 'cat_inversion_gasto' : 'cat_inversion_ing',
                    ...(acc ? { investmentAccountId: acc.id } : {}),
                    note: op.concepto || undefined, manual: true, needsReview: false
                });
                if (typeof invSincronizarMovimientos === 'function') invSincronizarMovimientos();
                if (typeof syncInvestedTotal === 'function') syncInvestedTotal();
                return linea('movimiento', `${sale ? 'aportación a' : 'retirada de'} ${acc ? acc.name : (op.cuentaInversionNombre || 'inversión')}: ${financeMoney(op.importe)}, ${corto(op.concepto)} (${op.fecha}).`, { accion: 'quitar', coleccion: 'movimiento', id: ref });
            }
            if (op.tipo === 'fondo') {
                // El valor fijado ya incluye lo ahorrado antes: un ahorro al fondo pedido antes de este momento no suma al
                // validarse después (emergencyFijadoEn), así el orden de validación no cambia el resultado.
                const antes = {
                    emergency: financeProfile.emergency,
                    emergencyName: financeProfile.emergencyName,
                    emergencyFijadoEn: financeProfile.emergencyFijadoEn,
                    cuentasEmergencia: (financeProfile.investmentAccounts || []).map(a => ({ id: a.id, esEmergencia: !!a.esEmergencia, enPatrimonio: a.enPatrimonio }))
                };
                if (op.valor !== undefined && Number(op.valor) >= 0) { financeProfile.emergency = Math.round(Number(op.valor) * 100) / 100; if (op.cuando) financeProfile.emergencyFijadoEn = op.cuando; }
                if (op.nombre !== undefined) { if (String(op.nombre).trim()) financeProfile.emergencyName = String(op.nombre).trim().slice(0, 40); else delete financeProfile.emergencyName; }
                let cuentaNombre = '';
                if (op.cuentaEmergenciaId || op.cuentaEmergencia !== undefined) {
                    const n = x => stripAccents(String(x || '').toLowerCase()).trim();
                    const cuentas = financeProfile.investmentAccounts || [];
                    if (op.cuentaEmergencia === '') {
                        cuentas.forEach(a => { delete a.esEmergencia; });
                    } else {
                        const acc = cuentas.find(a => a.id === op.cuentaEmergenciaId) || cuentas.find(a => n(a.name) === n(op.cuentaEmergencia) || n(a.name).includes(n(op.cuentaEmergencia)));
                        if (acc) {
                            acc.esEmergencia = true;
                            delete acc.enPatrimonio;
                            if (!acc.horizonte) acc.horizonte = 'corto';
                            if (!acc.riesgo) acc.riesgo = 'bajo';
                            cuentaNombre = acc.name;
                        }
                    }
                    if (typeof syncInvestedTotal === 'function') syncInvestedTotal();
                }
                const partes = [
                    op.valor !== undefined ? financeMoney(Number(financeProfile.emergency) || 0) : '',
                    op.nombre !== undefined && financeProfile.emergencyName ? `«${financeProfile.emergencyName}»` : '',
                    cuentaNombre ? `cuenta «${cuentaNombre}» marcada como emergencia` : ''
                ].filter(Boolean);
                return linea('movimiento', `fondo de emergencia: ${partes.join(', ') || financeMoney(Number(financeProfile.emergency) || 0)}.`, { accion: 'fondo', antes });
            }
            if (op.tipo === 'movimiento') {
                if (financePro.transactions.some(t => t.id === ref)) return null;
                financePro.transactions.push({ id: ref, date: op.fecha, account: op.cuenta, type: op.type, amount: op.importe, category: op.categoria || undefined, note: op.concepto || undefined, manual: true, needsReview: !op.categoria });
                return linea('movimiento', `${op.type === 'income' ? 'ingreso' : 'gasto'} de ${financeMoney(op.importe)}, ${corto(op.concepto)} (${op.fecha}).`, { accion: 'quitar', coleccion: 'movimiento', id: ref });
            }
            if (op.tipo === 'nota') {
                const fecha = op.fecha || todayISO();
                let nota = notes.find(n => n.date === fecha);
                const nueva = !nota;
                if (!nota) { nota = { id: 'note_' + ref, date: fecha, content: '', createdAt: new Date().toISOString() }; notes.push(nota); }
                nota.refsConector = Array.isArray(nota.refsConector) ? nota.refsConector : [];
                if (nota.refsConector.includes(ref)) return null;
                const antes = { content: nota.content || '', title: nota.title };
                const titulo = String(op.titulo || '').trim();
                const usaTitulo = titulo && !nota.title && !String(nota.content || '').trim();
                if (usaTitulo) nota.title = titulo;
                const texto = [usaTitulo ? '' : titulo, op.texto].map(x => String(x || '').trim()).filter(Boolean).join('\n');
                nota.content = [nota.content, texto].filter(Boolean).join('\n\n');
                nota.refsConector.push(ref);
                return linea('nota', `en la nota del ${fecha}: «${corto(titulo || op.texto)}».`, { accion: 'nota', notaId: nota.id, antes, despues: nota.content, titulo: usaTitulo ? titulo : '', ...(nueva ? { nueva: true } : {}) });
            }
            if (op.tipo === 'tarjetas') {
                const e = datosEstudiar();
                const norm = t => stripAccents(String(t || '').toLowerCase()).trim();
                let mazo = e.mazos.find(m => norm(m.nombre) === norm(op.mazo));
                const nuevo = !mazo;
                if (!mazo) { mazo = { id: estId('em'), nombre: op.mazo }; e.mazos.push(mazo); }
                const ya = new Set(e.tarjetas.filter(t => t.mazoId === mazo.id).map(t => estNorm(t.frente)));
                const ids = [];
                (op.tarjetas || []).forEach((t, i) => {
                    if (ya.has(estNorm(t.frente))) return;
                    ya.add(estNorm(t.frente));
                    const id = `${ref}_${i}`;
                    e.tarjetas.push({ id, mazoId: mazo.id, tipo: t.tipo || 'basica', frente: t.frente, reverso: t.reverso || '', creada: Date.now() + i });
                    ids.push(id);
                });
                if (!ids.length && !nuevo) return null;
                return linea('tarjetas', `${ids.length} ${ids.length === 1 ? 'tarjeta' : 'tarjetas'} en el mazo «${corto(mazo.nombre)}».`, { accion: 'tarjetas', ids, mazoId: nuevo ? mazo.id : null });
            }
            if (op.tipo === 'compra') {
                const d = datosCompra();
                const lista = (op.lista && d.listas.find(l => l.nombre.toLowerCase() === String(op.lista).toLowerCase())) || compraListaActual();
                const ids = [];
                (op.cosas || []).forEach((c, i) => {
                    const it = compraInterpretar(c);
                    if (!it.texto || lista.items.some(x => !x.hecho && x.texto.toLowerCase() === it.texto.toLowerCase())) return;
                    const id = `${ref}_${i}`;
                    lista.items.push({ id, ...it, hecho: false });
                    ids.push(id);
                });
                if (!ids.length) return null;
                return linea('compra', `${ids.length} ${ids.length === 1 ? 'cosa' : 'cosas'} a la lista «${corto(lista.nombre)}».`, { accion: 'compra', listaId: lista.id, ids });
            }
            if (op.tipo === 'receta') {
                const r = compraAplicarReceta(op, ref);
                if (!r) return null;
                return linea('compra', r.resumen, r.deshacer);
            }
            if (op.tipo === 'ticket') {
                const r = compraAplicarTicket(op, ref);
                if (!r) return null;
                return linea('compra', r.resumen, r.deshacer);
            }
            if (op.tipo === 'proyecto' && op.accion === 'crear') {
                if (entries.some(e => e.id === ref)) return null;
                const p = proyectoDatos({ id: ref, type: 'project', title: op.titulo, categoryId: getCategoryIdForType('project'), tags: [], date: todayISO(), notes: op.texto || '', tareas: [], fases: [], diario: [] });
                let faseId = null;
                if (op.fase) { const f = { id: proyId('pf'), nombre: op.fase, fecha: '', hecha: false }; p.fases.push(f); faseId = f.id; }
                (op.tareas || []).forEach((t, i) => p.tareas.push({ id: `${ref}_${i}`, texto: t, estado: 'pendiente', faseId }));
                p.tasks = p.tareas.map(x => ({ text: x.texto, done: false }));
                entries.push(p);
                filteredEntries = [...entries];
                return linea('proyecto', `proyecto nuevo «${corto(p.title)}»${p.tareas.length ? `, ${p.tareas.length} tareas` : ''}.`, { accion: 'quitar', coleccion: 'evento', id: ref });
            }
            if (op.tipo === 'proyecto') {
                const p = entries.find(x => x.id === op.proyectoId && x.type === 'project');
                if (!p) return null;
                proyectoDatos(p);
                const norm = t => stripAccents(String(t || '').toLowerCase()).trim();
                const buscar = t => p.tareas.find(x => norm(x.texto) === norm(t)) || p.tareas.find(x => norm(x.texto).includes(norm(t)));
                let resumen = '', deshacer = null;
                if (op.accion === 'tareas') {
                    let faseId = null;
                    if (op.fase) {
                        let f = p.fases.find(x => norm(x.nombre) === norm(op.fase));
                        if (!f) { f = { id: proyId('pf'), nombre: op.fase, fecha: '', hecha: false }; p.fases.push(f); }
                        faseId = f.id;
                    }
                    const ids = [];
                    op.tareas.forEach((t, i) => { if (buscar(t) && norm(buscar(t).texto) === norm(t)) return; const id = `${ref}_${i}`; p.tareas.push({ id, texto: t, estado: 'pendiente', faseId }); ids.push(id); });
                    if (!ids.length) return null;
                    resumen = `${ids.length} ${ids.length === 1 ? 'tarea' : 'tareas'} en «${corto(p.title)}».`;
                    deshacer = { accion: 'proyecto_tareas', proyectoId: p.id, ids };
                } else if (op.accion === 'siguiente' || op.accion === 'completar') {
                    const t = buscar(op.tarea);
                    if (!t) return null;
                    const antes = { siguienteId: p.siguienteId || null, estado: t.estado };
                    if (op.accion === 'siguiente') p.siguienteId = t.id; else t.estado = 'hecha';
                    resumen = `${op.accion === 'siguiente' ? 'siguiente paso' : 'hecha'}: «${corto(t.texto)}» (${corto(p.title)}).`;
                    deshacer = { accion: 'proyecto_tarea', proyectoId: p.id, tareaId: t.id, antes };
                } else if (op.accion === 'apunte') {
                    const id = ref;
                    if (p.diario.some(x => x.id === id)) return null;
                    p.diario.unshift({ id, fecha: todayISO(), texto: op.texto });
                    resumen = `apunte en el diario de «${corto(p.title)}».`;
                    deshacer = { accion: 'proyecto_apunte', proyectoId: p.id, id };
                } else if (['quitar', 'mover', 'estado', 'fecha', 'fase'].includes(op.accion)) {
                    // Estas tocan tareas y fases a la vez: el deshacer guarda cómo estaban.
                    const antes = JSON.parse(JSON.stringify({ tareas: p.tareas, fases: p.fases, siguienteId: p.siguienteId || null }));
                    const faseDe = (nombre, crear) => {
                        let f = p.fases.find(x => norm(x.nombre) === norm(nombre)) || p.fases.find(x => norm(x.nombre).includes(norm(nombre)));
                        if (!f && crear) { f = { id: proyId('pf'), nombre, fecha: '', hecha: false }; p.fases.push(f); }
                        return f;
                    };
                    if (op.accion === 'fase') {
                        const f = faseDe(op.fase, !op.nuevo_nombre);
                        if (!f) return null;
                        if (op.nuevo_nombre) f.nombre = op.nuevo_nombre;
                        if (op.fecha) f.fecha = op.fecha;
                        resumen = op.nuevo_nombre ? `fase «${corto(op.fase)}» → «${corto(op.nuevo_nombre)}» (${corto(p.title)}).` : `fase «${corto(f.nombre)}» en «${corto(p.title)}».`;
                    } else {
                        const t = buscar(op.tarea);
                        if (!t) return null;
                        if (op.accion === 'quitar') { p.tareas = p.tareas.filter(x => x !== t); if (p.siguienteId === t.id) p.siguienteId = undefined; resumen = `quitada «${corto(t.texto)}» (${corto(p.title)}).`; }
                        else if (op.accion === 'mover') { t.faseId = faseDe(op.fase, true).id; resumen = `«${corto(t.texto)}» a la fase «${corto(op.fase)}» (${corto(p.title)}).`; }
                        else if (op.accion === 'estado') { if (!['pendiente', 'curso', 'hecha'].includes(op.estado)) return null; t.estado = op.estado; resumen = `«${corto(t.texto)}»: ${op.estado === 'curso' ? 'en curso' : op.estado} (${corto(p.title)}).`; }
                        else { t.fecha = op.fecha || ''; resumen = `«${corto(t.texto)}»: ${op.fecha ? financeDateLabelShort(op.fecha) : 'sin fecha'} (${corto(p.title)}).`; }
                    }
                    deshacer = { accion: 'proyecto_restaurar', proyectoId: p.id, antes };
                } else return null;
                p.tasks = p.tareas.map(x => ({ text: x.texto, done: x.estado === 'hecha' }));
                return linea('proyecto', resumen, deshacer);
            }
            if (op.tipo === 'test') {
                const t = testLeer(JSON.stringify({ titulo: op.titulo, preguntas: op.preguntas }));
                if (!t) return null;
                const nuevo = testAnadir(t, 'test_' + ref);
                if (!nuevo) return null;
                return linea('test', `test «${corto(t.titulo)}», ${t.preguntas.length} preguntas (repaso → test).`, { accion: 'test_quitar', id: nuevo.id });
            }
            // Listas de Panorama: se guarda cómo estaban las cajas tocadas y deshacer las deja así.
            if (op.tipo === 'listas') {
                if (registroConector.some(l => l.id === ref)) return null;
                const tocadas = [...new Set([op.lista, op.aLista, op.accion === 'crear_lista' ? op.id : null].filter(Boolean))];
                const antes = tocadas.map(id => { const i = listasDatos().findIndex(c => c.id === id); return { id, i, caja: i >= 0 ? JSON.parse(JSON.stringify(listasDatos()[i])) : null }; });
                if (!listasAplicarOp(listasDatos(), op)) return null;
                return linea('listas', op.resumen || 'listas de panorama.', { accion: 'listas', antes });
            }
            if (op.tipo === 'objetivo') {
                const g = entries.find(x => x.id === op.id && x.type === 'goal');
                if (!g) return null;
                if (op.accion === 'quitar') {
                    const i = entries.indexOf(g);
                    entries.splice(i, 1);
                    filteredEntries = [...entries];
                    return linea('objetivo', `objetivo quitado: «${corto(g.title)}».`, { accion: 'reinsertar', coleccion: 'evento', item: g, i });
                }
                const n = t => stripAccents(String(t || '').toLowerCase()).trim();
                const antes = { milestones: JSON.parse(JSON.stringify(g.milestones || [])), currentValue: g.currentValue ?? null, targetValue: g.targetValue ?? null, goalType: g.goalType ?? null };
                g.milestones = Array.isArray(g.milestones) ? g.milestones : [];
                const hito = g.milestones.find(m => n(m.text) === n(op.hito)) || g.milestones.find(m => n(m.text).includes(n(op.hito)));
                let resumen;
                if (op.accion === 'hitos') {
                    const nuevos = (op.hitos || []).filter(t => !g.milestones.some(m => n(m.text) === n(t)));
                    if (!nuevos.length) return null;
                    nuevos.forEach(t => g.milestones.push({ text: t, done: false }));
                    resumen = `${nuevos.length} ${nuevos.length === 1 ? 'hito' : 'hitos'} en «${corto(g.title)}».`;
                } else if (op.accion === 'hito_hecho') {
                    if (!hito) return null;
                    hito.done = op.hecho !== false;
                    resumen = `hito «${corto(hito.text)}» ${hito.done ? 'hecho' : 'pendiente'} (${corto(g.title)}).`;
                } else if (op.accion === 'hito_quitar') {
                    if (!hito) return null;
                    g.milestones = g.milestones.filter(m => m !== hito);
                    resumen = `hito quitado «${corto(hito.text)}» (${corto(g.title)}).`;
                } else if (op.accion === 'progreso') {
                    if (op.actual === null || op.actual === undefined) return null;
                    g.goalType = 'numeric';
                    g.currentValue = op.actual;
                    if (op.meta !== null && op.meta !== undefined) g.targetValue = op.meta;
                    resumen = `«${corto(g.title)}»: ${g.currentValue}${g.targetValue ? ' de ' + g.targetValue : ''} ${g.unit || ''}`.trim() + '.';
                } else return null;
                filteredEntries = [...entries];
                return linea('objetivo', resumen, { accion: 'restaurar', id: g.id, antes });
            }
            if (op.tipo === 'laboral') {
                const a = datosLaboral();
                const antes = JSON.parse(JSON.stringify({ horario: a.horario, citas: a.citas }));
                const nombres = LAB_DIAS;
                let resumen;
                if (op.accion === 'horario') {
                    (op.dias || []).forEach(d => { a.horario[d.dia] = { ini: d.ini, fin: d.fin }; });
                    (op.quitar || []).forEach(d => { delete a.horario[d]; });
                    resumen = 'horario laboral: ' + [...(op.dias || []).map(d => `${nombres[d.dia]} ${d.ini}–${d.fin}`), ...(op.quitar || []).map(d => `${nombres[d]} libre`)].join(', ') + '.';
                } else if (op.accion === 'cita_crear') {
                    const id = 'lab_' + ref;
                    if (a.citas.some(c => c.id === id)) return null;
                    a.citas.push({ id, ...op.cita });
                    resumen = `cita del trabajo «${corto(op.cita.titulo)}», ${financeDateLabelShort(op.cita.fecha)}${op.cita.ini ? ' ' + op.cita.ini : ''}.`;
                } else {
                    const c = a.citas.find(x => x.id === op.id);
                    if (!c) return null;
                    if (op.accion === 'cita_quitar') { a.citas = a.citas.filter(x => x !== c); resumen = `cita quitada «${corto(c.titulo)}».`; }
                    else if (op.accion === 'cita_mover') { Object.assign(c, op.cambios || {}); resumen = `cita «${corto(c.titulo)}» → ${financeDateLabelShort(c.fecha)}${c.ini ? ' ' + c.ini : ''}.`; }
                    else return null;
                }
                return linea('agenda laboral', resumen, { accion: 'laboral', antes });
            }
            if (op.tipo === 'carrera') {
                const antes = JSON.parse(JSON.stringify(datosCarrera()));
                const resumen = aplicarOpCarrera(op, ref);
                return resumen ? linea('agente de carrera', resumen, { accion: 'carrera', antes }) : null;
            }
            if (op.tipo === 'profe') {
                // El deshacer guarda solo las sesiones que cambian (correr un día no
                // lectivo puede mover muchas), los días no lectivos y los deberes tocados.
                const p = datosProfe();
                const antesSes = new Map(p.sesiones.map(x => [x.id, JSON.stringify(x)]));
                const antesFest = { festivos: [...p.festivos], nombres: { ...(p.nombresFestivos || {}) } };
                const fecha = f => profeFecha(f, true);
                let resumen, deberes = null;
                if (op.accion === 'no_lectivo') {
                    const movidas = profeMarcarNoLectivos(op.fechas || [], op.motivo || '', op.correr !== false);
                    resumen = `no lectivo: ${fecha(op.fechas[0])}${op.fechas.length > 1 ? ` y ${op.fechas.length - 1} días más` : ''}${movidas ? `, ${movidas} ${movidas === 1 ? 'tarea corrida' : 'tareas corridas'}` : ''}.`;
                } else if (op.accion === 'lectivo') {
                    p.festivos = p.festivos.filter(f => !(op.fechas || []).includes(f));
                    (op.fechas || []).forEach(f => { if (p.nombresFestivos) delete p.nombresFestivos[f]; });
                    const movidas = (op.fechas || []).reduce((n, f) => n + p.clases.reduce((m, c) => m + profeAdelantarClase(c, f), 0), 0);
                    resumen = `hay clase: ${fecha(op.fechas[0])}${op.fechas.length > 1 ? ` y ${op.fechas.length - 1} días más` : ''}${movidas ? `, ${movidas} adelantadas` : ''}.`;
                } else if (op.accion === 'sesion_crear') {
                    const c = profeClase(op.claseId);
                    if (!c) return null;
                    const id = 'ses_' + ref;
                    if (p.sesiones.some(x => x.id === id)) return null;
                    p.sesiones.push({ id, claseId: c.id, fecha: op.fecha, titulo: op.titulo, hecha: op.conCasilla === false ? null : false, orden: p.sesiones.filter(x => x.claseId === c.id && x.fecha === op.fecha).length });
                    resumen = `${c.nombre}, ${fecha(op.fecha)}: «${corto(op.titulo)}».`;
                } else if (op.accion === 'deberes') {
                    const c = profeClase(op.claseId);
                    if (!c) return null;
                    aulaProfe(c);
                    const id = 'deb_' + ref;
                    if (c.deberes.some(x => x.id === id)) return null;
                    c.deberes.push({ id, titulo: op.titulo, puesto: op.puesto, entrega: op.entrega, entregados: {} });
                    deberes = { claseId: c.id, id };
                    resumen = `deberes en ${c.nombre}: «${corto(op.titulo)}», entrega ${fecha(op.entrega)}.`;
                } else {
                    const s = p.sesiones.find(x => x.id === op.id);
                    if (!s) return null;
                    const c = profeClase(s.claseId);
                    if (op.accion === 'sesion_quitar') { p.sesiones = p.sesiones.filter(x => x !== s); resumen = `quitada «${corto(s.titulo)}» (${c?.nombre || ''}, ${fecha(s.fecha)}).`; }
                    else if (op.accion === 'sesion_marcar') { s.hecha = op.hecha !== false; s.descartada = undefined; resumen = `«${corto(s.titulo)}» ${s.hecha ? 'dada' : 'por dar'} (${c?.nombre || ''}).`; }
                    else if (op.accion === 'sesion_mover') { s.fecha = op.fecha; s.orden = p.sesiones.filter(x => x !== s && x.claseId === s.claseId && x.fecha === op.fecha).length; s.descartada = undefined; resumen = `«${corto(s.titulo)}» → ${fecha(op.fecha)} (${c?.nombre || ''}).`; }
                    else return null;
                }
                const despues = new Map(p.sesiones.map(x => [x.id, JSON.stringify(x)]));
                const creadas = [...despues.keys()].filter(id => !antesSes.has(id));
                const cambiadas = [...antesSes].filter(([id, j]) => despues.get(id) !== j).map(([, j]) => JSON.parse(j));
                return linea('profesorado', resumen, { accion: 'profe', creadas, cambiadas, festivos: antesFest, deberes });
            }
            if (op.tipo === 'entrada') {
                const ev = entries.find(e => e.id === op.eventoId);
                if (!ev) return null;
                ev.entradas = Array.isArray(ev.entradas) ? ev.entradas : [];
                if (ev.entradas.some(x => x.id === ref || (op.qrB64 && x.qrB64 === op.qrB64) || (!op.qrB64 && op.qr && x.qr === op.qr))) return null;
                ev.entradas.push({ id: ref, qr: op.qr || '', qrB64: op.qrB64 || undefined, etiqueta: op.etiqueta || '' });
                return linea('entrada', `entrada con QR para «${corto(ev.title)}».`, { accion: 'entrada', eventoId: ev.id, id: ref });
            }
            if (op.tipo === 'entrada_crear') {
                if (entries.some(e => e.id === ref)) return null;
                const datos = { ...(op.datos || {}) };
                delete datos.sinValidar;
                // Un archivo tiene una sola ficha: si ya la hay, se completa.
                const suya = op.entryType === 'document' && datos.archivo && docsFichaDe(datos.archivo);
                if (suya) {
                    const antes = {};
                    Object.keys(datos).forEach(k => { if (datos[k] === '' || (Array.isArray(datos[k]) && !datos[k].length)) delete datos[k]; else antes[k] = suya[k] ?? null; });
                    Object.assign(suya, datos);
                    filteredEntries = [...entries];
                    return linea('documento', `documento «${corto(suya.title)}»: ficha al día.`, { accion: 'restaurar', id: suya.id, antes });
                }
                if ((op.entryType === 'subscription' || op.entryType === 'fixed_expense') && !datos.altaDesde) datos.altaDesde = todayISO();
                entries.push({ id: ref, type: op.entryType, categoryId: getCategoryIdForType(op.entryType), tags: [], ...datos });
                filteredEntries = [...entries];
                const cobro = cobroDe(datos);
                if (op.entryType === 'travel') geocodificarItinerarioViaje(entries[entries.length - 1]);
                return linea(ENTRADA_TIPO_REGISTRO[op.entryType] || 'entrada', `${ENTRADA_NOMBRE[op.entryType] || 'entrada'} «${corto(datos.title)}»${op.entryType === 'travel' && datos.date ? ', ' + datos.date : ''}${op.entryType === 'document' && datos.date ? ', caduca ' + datos.date : ''}${op.entryType === 'birthday' && datos.date ? ', ' + datos.date.slice(8) + '/' + datos.date.slice(5, 7) : ''}${op.entryType === 'subscription' || op.entryType === 'fixed_expense' ? `, ${financeMoney(cobro.importe)} ${cobro.cada === 1 ? `el día ${cobro.dia}` : cobroCuando(datos, true)}` : ''}.`, { accion: 'quitar', coleccion: 'evento', id: ref });
            }
            if (op.tipo === 'entrada_editar') {
                const e = entries.find(x => x.id === op.id);
                if (!e) return null;
                const antes = {};
                const datosOp = cobroEsRecurrente(e) ? cobroAdaptarCambio(e, op.datos) : op.datos || {};
                Object.keys(datosOp).forEach(k => { antes[k] = e[k]; });
                // Lo que no tenía se guarda como null: un undefined se pierde al guardar y deshacer no lo quitaría.
                ['cobro', 'avisoCobro', 'carpeta', 'resumen', 'datos', 'plazos', 'auto', 'limite'].forEach(k => { if (k in antes) antes[k] = antes[k] ?? null; });
                const cambiaEstado = cobroEsRecurrente(e) && 'active' in datosOp && (e.active !== false) !== (datosOp.active !== false);
                if (cambiaEstado) antes.bajas = e.bajas;
                const { active: nuevoEstado, ...restoDatos } = datosOp;
                Object.assign(e, cambiaEstado ? restoDatos : datosOp);
                if (cambiaEstado) suscripcionCambiarEstado(e, nuevoEstado !== false);
                filteredEntries = [...entries];
                if (op.entryType === 'travel') geocodificarItinerarioViaje(e);
                const d = op.datos || {};
                const que = [d.active === false ? 'baja' : d.active === true ? 'reactivada' : '', datosOp.cobro ? `${financeMoney(cobroDe(e).importe)} ${cobroCuando(e, true)}` : '', !datosOp.cobro && d.amount ? financeMoney(d.amount) : '', !datosOp.cobro && d.renewalDay ? 'día ' + d.renewalDay : '', d.currentValue !== undefined ? `${d.currentValue}${e.targetValue ? ' de ' + e.targetValue : ''} ${e.unit || ''}`.trim() : '', d.status || '', d.startDate || d.endDate ? [d.startDate, d.endDate].filter(Boolean).join(' → ') : '', d.expenses ? 'gastos actualizados' : '', ...reservasTexto(d, antes)].filter(Boolean).join(', ');
                return linea(ENTRADA_TIPO_REGISTRO[op.entryType] || 'cambio', `${ENTRADA_NOMBRE[op.entryType] || 'entrada'} «${corto(e.title)}»: ${que || 'cambiado'}.`, { accion: 'restaurar', id: e.id, antes });
            }
            if (op.tipo === 'deseo') {
                ensureLongTermData();
                const lista = financeProfile.wishlist;
                if (op.accion === 'quitar') {
                    const i = lista.findIndex(x => x.id === op.id);
                    if (i < 0) return null;
                    const item = lista.splice(i, 1)[0];
                    return linea('deseo', `quitado de deseos: «${corto(item.title)}».`, { accion: 'deseo_reponer', item, i });
                }
                if (lista.some(x => x.id === ref)) return null;
                lista.push({ id: ref, title: op.titulo, price: Number(op.precio) || 0 });
                return linea('deseo', `deseo «${corto(op.titulo)}»${op.precio ? ', ' + financeMoney(op.precio) : ''}.`, { accion: 'deseo_quitar', id: ref });
            }
            if (op.tipo === 'habito') {
                if (op.accion === 'crear') {
                    if (habits.some(h => h.id === ref)) return null;
                    habits.push({ ...(op.datos || {}), id: ref, texto: op.texto, activo: true, completadas: {} });
                    return linea('rutina', `rutina nueva «${corto(op.texto)}».`, { accion: 'habito_quitar', id: ref });
                }
                const h = habits.find(x => x.id === op.id);
                if (!h) return null;
                const antes = h.activo;
                h.activo = !!op.activo;
                return linea('rutina', `rutina «${corto(h.texto)}» ${op.activo ? 'reactivado' : 'en pausa'}.`, { accion: 'habito_activo', id: h.id, antes });
            }
            if (op.tipo === 'tarea_recurrente') {
                if (op.accion === 'crear') {
                    if (recurringTasks.some(t => t.id === ref)) return null;
                    recurringTasks.push({ id: ref, activo: true, completadas: {}, ...(op.datos || {}) });
                    return linea('recurrente', `tarea recurrente «${corto(op.datos?.texto)}» (${op.datos?.frecuencia}).`, { accion: 'recurrente_quitar', id: ref });
                }
                const t = recurringTasks.find(x => x.id === op.id);
                if (!t) return null;
                const antes = t.activo;
                t.activo = !!op.activo;
                return linea('recurrente', `tarea recurrente «${corto(t.texto)}» ${op.activo ? 'reactivada' : 'en pausa'}.`, { accion: 'recurrente_activo', id: t.id, antes });
            }
            if (op.tipo === 'enlace') {
                if (links.some(l => l.id === ref || l.url === op.url)) return null;
                links.unshift({ id: ref, title: op.titulo, url: op.url, categoryId: op.categoryId || '', createdAt: new Date().toISOString() });
                return linea('enlace', `enlace «${corto(op.titulo)}».`, { accion: 'enlace_quitar', id: ref });
            }
            if (op.tipo === 'clase') {
                const lista = studies.schedule[op.dia] = Array.isArray(studies.schedule[op.dia]) ? studies.schedule[op.dia] : [];
                const dia = (STUDIES_DAYS.find(d => d.key === op.dia)?.label || op.dia).toLowerCase();
                if (op.accion === 'quitar') {
                    const i = lista.findIndex(b => b.time === op.hora && stripAccents(String(b.subject).toLowerCase()) === stripAccents(String(op.texto).toLowerCase()));
                    if (i < 0) return null;
                    const bloque = lista.splice(i, 1)[0];
                    return linea('horario', `quitada del horario: «${corto(bloque.subject)}» el ${dia} a las ${bloque.time}.`, { accion: 'clase_reponer', dia: op.dia, bloque });
                }
                if (lista.some(b => b.time === op.hora && b.subject === op.texto)) return null;
                lista.push({ time: op.hora, subject: op.texto });
                lista.sort((a, b) => String(a.time).localeCompare(String(b.time)));
                return linea('horario', `clase «${corto(op.texto)}» el ${dia} a las ${op.hora}.`, { accion: 'clase_quitar', dia: op.dia, bloque: { time: op.hora, subject: op.texto } });
            }
            if (op.tipo === 'estudio_crear') {
                const asig = findSubject(op.subjectId);
                if (!asig) return null;
                asig[op.lista] = asig[op.lista] || [];
                if (asig[op.lista].some(x => x.id === ref)) return null;
                const item = { id: ref, title: '', date: '', grade: '', weight: '', done: false, ...(op.item || {}) };
                asig[op.lista].push(item);
                syncExamCalendarEvent(asig, op.lista, item);
                if (op.lista === 'assignments') syncAssignmentPlannerItem(asig, item);
                filteredEntries = [...entries];
                return linea('estudios', `${op.lista === 'exams' ? 'examen' : 'trabajo'} «${corto(item.title)}» en ${asig.name.toLowerCase()}${item.date ? ' el ' + item.date : ''}${item.time ? ' a las ' + item.time : ''}.`, { accion: 'estudio_quitar', subjectId: asig.id, lista: op.lista, id: ref });
            }
            if (op.tipo === 'estudio_editar') {
                const asig = findSubject(op.subjectId);
                const item = asig?.[op.lista]?.find(x => x.id === op.id);
                if (!item) return null;
                const antes = {};
                Object.keys(op.cambios || {}).forEach(k => { antes[k] = item[k]; });
                Object.assign(item, op.cambios || {});
                syncExamCalendarEvent(asig, op.lista, item);
                if (op.lista === 'assignments') syncAssignmentPlannerItem(asig, item);
                filteredEntries = [...entries];
                const c = op.cambios || {};
                const que = [c.grade !== undefined ? `nota ${c.grade}` : '', c.done === true ? 'entregado' : c.done === false ? 'pendiente' : '', c.date ? 'fecha ' + c.date : '', c.time ? 'hora ' + c.time : '', c.weight ? `peso ${c.weight} %` : '', c.title ? 'nuevo título' : ''].filter(Boolean).join(', ');
                return linea('estudios', `«${corto(op.resumen)}»: ${que || 'cambiado'}.`, { accion: 'estudio_restaurar', subjectId: asig.id, lista: op.lista, id: item.id, antes });
            }
            if (op.tipo === 'ocio') {
                const nombre = { book: 'libro', movie: 'película', series: 'serie', game: 'videojuego' }[op.entryType] || 'ocio';
                if (op.id) {
                    const e = entries.find(x => x.id === op.id);
                    if (!e) return null;
                    const antes = {};
                    Object.keys(op.datos || {}).forEach(k => { antes[k] = e[k]; });
                    Object.assign(e, op.datos || {});
                    if (e.type === 'movie' && notaOcio(op.datos) > 0) completarTareaValorarPelicula(e.id);
                    filteredEntries = [...entries];
                    const que = [op.datos?.endDate ? 'terminado' : '', notaOcio(op.datos) ? notaTexto(notaOcio(op.datos)) : '', op.datos?.status && !op.datos?.endDate ? op.datos.status.toLowerCase() : ''].filter(Boolean).join(', ');
                    return linea('ocio', `${nombre} «${corto(e.title)}»${que ? ': ' + que : ' actualizado'}.`, { accion: 'restaurar', id: e.id, antes });
                }
                if (entries.some(e => e.id === ref)) return null;
                entries.push({ id: ref, type: op.entryType, categoryId: getCategoryIdForType(op.entryType), tags: [], date: '', ...(op.datos || {}), title: op.titulo });
                filteredEntries = [...entries];
                return linea('ocio', `${nombre} «${corto(op.titulo)}» añadido a ocio.`, { accion: 'quitar', coleccion: 'evento', id: ref });
            }
            if (op.tipo === 'editar_evento') {
                const ev = entries.find(e => e.id === op.id);
                if (!ev) return null;
                const antes = {};
                Object.keys(op.cambios || {}).forEach(k => { antes[k] = ev[k]; });
                Object.assign(ev, op.cambios || {});
                filteredEntries = [...entries];
                return linea('cambio', `cambiado el evento «${corto(ev.title)}»${op.cambios?.date ? ' al ' + op.cambios.date : ''}${op.cambios?.time ? ' a las ' + op.cambios.time : ''}.`, { accion: 'restaurar', id: ev.id, antes });
            }
            if (op.tipo === 'editar_movimiento') {
                const t = financePro.transactions.find(x => x.id === op.id);
                if (!t) return null;
                const antes = JSON.parse(JSON.stringify(t));
                Object.assign(t, op.cambios || {});
                if (op.cambios?.category) { t.needsReview = false; delete t.categoriaAuto; }
                (Array.isArray(op.quitar) ? op.quitar : []).forEach(k => delete t[k]);
                if (t.type === 'transfer' && (!financePro.accounts[t.transferTo] || t.transferTo === t.account)) { financePro.transactions[financePro.transactions.indexOf(t)] = antes; return null; }
                let emergencia = 0;
                if (op.emergencia && !(financeProfile.emergencyFijadoEn && op.cuando && op.cuando < financeProfile.emergencyFijadoEn)) {
                    const previo = Number(financeProfile.emergency) || 0;
                    financeProfile.emergency = Math.max(0, Math.round((previo + Number(op.emergencia)) * 100) / 100);
                    emergencia = Math.round((financeProfile.emergency - previo) * 100) / 100;
                }
                if (typeof invSincronizarMovimientos === 'function') invSincronizarMovimientos();
                if (typeof syncInvestedTotal === 'function') syncInvestedTotal();
                const cat = op.cambios?.category ? financeProCategoryById(op.cambios.category)?.name : '';
                const tipoTxt = op.tipoNuevo ? ` → ${String(op.tipoNuevo).replace('_', ' ')}${t.transferTo ? ' a ' + (financePro.accounts[t.transferTo]?.name || t.transferTo) : ''}` : '';
                return linea('cambio', `corregido «${corto(op.resumen)}»${tipoTxt}${cat ? ' → ' + cat.toLowerCase() : ''}${emergencia ? `, fondo de emergencia ${emergencia > 0 ? '+' : '−'}${financeMoney(Math.abs(emergencia))}` : ''}.`, { accion: 'reemplazar', id: t.id, antes, emergencia });
            }
            if (op.tipo === 'editar_tarea') {
                const loc = localizarTareaConector(op.id);
                if (!loc) return null;
                const antes = { item: JSON.parse(JSON.stringify(loc.lista[loc.i])), dia: loc.dia, i: loc.i };
                moverTareaConector(op.id, op.cambios || {});
                const c = op.cambios || {};
                const que = [c.hecha === true ? 'hecha' : c.hecha === false ? 'pendiente otra vez' : '', c.sinFecha ? 'a tareas pendientes' : (c.fecha || c.hora) ? `al ${c.fecha || antes.dia || 'mismo día'}${c.hora ? ' a las ' + c.hora : ''}` : '', c.titulo ? 'nuevo título' : '', c.sinFechaLimite ? 'sin fecha límite' : c.fechaLimite ? `fecha límite el ${c.fechaLimite}${c.horaLimite ? ' a las ' + c.horaLimite : ''}` : ''].filter(Boolean).join(', ');
                return linea('cambio', `tarea «${corto(op.resumen)}»: ${que || 'cambiada'}.`, { accion: 'tarea', id: op.id, antes });
            }
            // La foto mensual de una cuenta de inversión que llega del correo del banco. Lo guardado a mano manda: el
            // correo solo rellena sus columnas (correo) y los meses vacíos, que quedan como «del correo» hasta revisarlos.
            if (op.tipo === 'inversion') {
                if (!/^\d{4}-\d{2}$/.test(String(op.mes || '')) || !op.correo || !isFinite(Number(op.correo.valor))) return null;
                financeProfile.investmentAccounts = financeProfile.investmentAccounts || [];
                let acc = financeProfile.investmentAccounts.find(c => c.id === op.cuentaId)
                    || financeProfile.investmentAccounts.find(c => stripAccents(String(c.name || '').toLowerCase()).includes(stripAccents(String(op.cuenta || '').toLowerCase())));
                let creada = false;
                // Por invCrearCuenta: creada a mano, la cuenta anterior se quedaba sin sus traspasos al dejar de ser la única.
                if (!acc) { acc = invCrearCuenta(op.cuenta || 'MyInvestor', ''); creada = true; }
                acc.contributions = acc.contributions || [];
                const i = acc.contributions.findIndex(c => c.month === op.mes);
                const antes = i >= 0 ? JSON.parse(JSON.stringify(acc.contributions[i])) : null;
                if (i >= 0) acc.contributions[i].correo = { ...op.correo };
                else acc.contributions.push({ month: op.mes, amount: Number(op.correo.aportadoMes) || 0, value: Number(op.correo.valor), correo: { ...op.correo }, desdeCorreo: true });
                if (typeof syncInvestedTotal === 'function') syncInvestedTotal();
                return linea('inversion', `${acc.name}, ${op.mes}: cartera ${financeMoney(Number(op.correo.valor))}${i >= 0 && antes?.guardado ? ' (lo tuyo se queda)' : ''}.`, { accion: 'inversion', cuentaId: acc.id, mes: op.mes, antes, creada });
            }
            // Planificación del mes de Finanzas (herramienta presupuesto). Un mes cerrado no se toca.
            if (op.tipo === 'presupuesto') {
                const mes = String(op.mes || '');
                if (!/^\d{4}-\d{2}$/.test(mes) || (financeProfile.budgetHistory || []).some(h => h.month === mes)) return null;
                financeProfile.budgetPlans = financeProfile.budgetPlans || {};
                const guardado = financeProfile.budgetPlans[mes];
                const antes = guardado ? JSON.parse(JSON.stringify(guardado)) : null;
                let texto;
                if (op.accion === 'copiar') {
                    const prev = longtermMonthOffset(mes, -1);
                    const f = (financeProfile.budgetHistory || []).find(h => h.month === prev) || financeProfile.budgetPlans[prev];
                    if (!f || (!f.salary && !f.contributions && !(f.allocations || []).length)) return null;
                    financeProfile.budgetPlans[mes] = { salary: Number(f.salary) || 0, contributions: Number(f.contributions) || 0,
                        allocations: (f.allocations || []).map(a => ({ ...a, id: 'ba_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6) })), autoQuitadas: { ...(f.autoQuitadas || {}) } };
                    getBudgetPlanForMonth(mes);
                    texto = `planificación de ${financeMonthLabel(mes)} copiada de ${financeMonthLabel(prev)}.`;
                } else {
                    const plan = getBudgetPlanForMonth(mes);
                    if (op.accion === 'sueldo') {
                        if (Number.isFinite(Number(op.sueldo)) && op.sueldo !== undefined) plan.salary = Math.max(0, Number(op.sueldo));
                        if (Number.isFinite(Number(op.aportaciones)) && op.aportaciones !== undefined) plan.contributions = Math.max(0, Number(op.aportaciones));
                        texto = `${financeMonthLabel(mes)}: sueldo ${financeMoney(plan.salary)}${plan.contributions ? `, aportaciones ${financeMoney(plan.contributions)}` : ''}.`;
                    } else if (op.accion === 'quitar') {
                        const c = plan.allocations.find(a => a.id === op.casillaId);
                        if (!c) return null;
                        if (c.auto) plan.autoQuitadas = { ...(plan.autoQuitadas || {}), [c.auto]: true };
                        plan.allocations = plan.allocations.filter(a => a.id !== c.id);
                        texto = `${financeMonthLabel(mes)}: quitada la casilla ${String(c.label || financeProCategoryById(c.categoryId)?.name || '').toLowerCase()}.`;
                    } else if (op.accion === 'poner') {
                        const hechos = [];
                        (op.cambios || []).forEach(x => {
                            const importe = Math.round((Number(x.importe) || 0) * 100) / 100;
                            if (!(importe >= 0)) return;
                            let c = x.casillaId ? plan.allocations.find(a => a.id === x.casillaId) : null;
                            if (!c && x.categoriaId) {
                                const suyas = plan.allocations.filter(a => !a.auto && a.categoryId === x.categoriaId);
                                if (suyas.length === 1) c = suyas[0];
                            }
                            if (!c) {
                                if (!x.categoriaId || !financeProCategoryById(x.categoriaId)) return;
                                c = { id: 'ba_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), label: '', amount: 0, categoryId: x.categoriaId };
                                plan.allocations.push(c);
                            }
                            c.amount = importe;
                            if (c.auto) c.limiteManual = true;
                            if (x.nombre) c.label = String(x.nombre).slice(0, 60);
                            hechos.push(`${String(c.label || financeProCategoryById(c.categoryId)?.name || 'casilla').toLowerCase()} ${financeMoney(importe)}`);
                        });
                        if (!hechos.length) return null;
                        texto = `${financeMonthLabel(mes)}: ${hechos.join(', ')}.`;
                    } else return null;
                }
                if (typeof actualizarHistorialPresupuestos === 'function') actualizarHistorialPresupuestos();
                return linea('presupuesto', texto, { accion: 'presupuesto', mes, antes });
            }
            // El recorrido de una cuenta de inversión (herramienta libro_inversion): entra entero, de una vez, y se deshace igual.
            if (op.tipo === 'libro_inversion') {
                const acc = (financeProfile.investmentAccounts || []).find(c => c.id === op.cuentaId);
                if (!acc || !['reemplazar', 'anadir', 'quitar'].includes(op.modo)) return null;
                const antes = JSON.parse(JSON.stringify(acc));
                const { libro } = invLibroLimpiar(op.libro || {}, String(ref).slice(-10));
                invPonerLibro(acc, invLibroUnir(acc.libro, { modo: op.modo, libro, ids: (op.ids || []).map(String) }));
                if (op.notas !== undefined) acc.notes = String(op.notas || '').slice(0, 400);
                const n = acc.libro ? (acc.libro.eventos || []).length + (acc.libro.fotos || []).length : 0;
                return linea('inversion', `recorrido de ${acc.name}: ${n} ${n === 1 ? 'apunte' : 'apuntes'}.`, { accion: 'posicion', cuentaId: acc.id, antes });
            }
            // Compras, ventas, plan de una posición y horizonte o riesgo de una cuenta de inversión (herramienta posicion).
            if (op.tipo === 'posicion') {
                const n = x => stripAccents(String(x || '').toLowerCase()).trim();
                let acc = (financeProfile.investmentAccounts || []).find(c => c.id === op.cuentaId) || (financeProfile.investmentAccounts || []).find(c => n(c.name) === n(op.cuenta));
                const antes = acc ? JSON.parse(JSON.stringify(acc)) : null;
                if (!acc) acc = invCrearCuenta(String(op.cuenta || 'Inversión').slice(0, 60), '');
                let texto;
                if (op.accion === 'cuenta') {
                    if (['corto', 'medio', 'largo'].includes(op.horizonte)) acc.horizonte = op.horizonte;
                    if (['bajo', 'medio', 'alto'].includes(op.riesgo)) acc.riesgo = op.riesgo;
                    if (op.esEmergencia === true) {
                        acc.esEmergencia = true;
                        delete acc.enPatrimonio;
                        if (!acc.horizonte) acc.horizonte = 'corto';
                        if (!acc.riesgo) acc.riesgo = 'bajo';
                    } else if (op.esEmergencia === false) {
                        delete acc.esEmergencia;
                    }
                    if (op.tae !== undefined) {
                        const nTae = Number(op.tae);
                        if (Number.isFinite(nTae) && nTae > 0 && nTae <= 100) acc.tae = Math.round(nTae * 100) / 100;
                        else delete acc.tae;
                    }
                    if (!acc.esEmergencia) {
                        if (op.enPatrimonio === false) acc.enPatrimonio = false; else if (op.enPatrimonio === true) delete acc.enPatrimonio;
                    }
                    texto = `${acc.name}: ${invEtiquetas(acc) || 'sin cambios'}.`;
                } else if (op.accion === 'interes') {
                    const it = typeof invAnadirInteres === 'function' ? invAnadirInteres(acc, { ...(op.interes || {}), id: ref }) : null;
                    if (!it) return null;
                    texto = `interés en ${acc.name}: +${financeMoney(it.neto)} netos${it.retencion ? ` (${financeMoney(it.bruto)} brutos, ${financeMoney(it.retencion)} retención)` : ''} (${it.fecha}).`;
                } else {
                    const a = op.activo || {};
                    if (!a.fuente || !a.id) return null;
                    if (op.accion === 'plan') {
                        const p = (acc.posiciones || []).find(x => x.fuente === a.fuente && String(x.idPrecio).toLowerCase() === String(a.id).toLowerCase());
                        if (!p) return null;
                        const plan = op.plan || {};
                        p.plan = { motivo: String(plan.motivo || '').slice(0, 400), salida: String(plan.salida || '').slice(0, 160), ...(Number(plan.objetivo) > 0 ? { objetivo: Number(plan.objetivo) } : {}), ...(Number(plan.aportacion) > 0 && ['semana', 'mes', 'trimestre'].includes(plan.cada) ? { aportacion: Number(plan.aportacion), cada: plan.cada } : {}) };
                        texto = `plan de ${p.nombre} en ${acc.name}.`;
                    } else {
                        const o = op.operacion || {};
                        if (!(Number(o.cantidad) > 0) || !(Number(o.precio) > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(String(o.fecha || ''))) return null;
                        const activo = { fuente: a.fuente, id: String(a.id).slice(0, 60), simbolo: String(a.simbolo || '').slice(0, 20), nombre: String(a.nombre || a.simbolo || a.id).slice(0, 80), tipo: ['cripto', 'accion', 'etf', 'fondo'].includes(a.tipo) ? a.tipo : 'accion' };
                        invApuntarOperacion(acc, activo, { fecha: o.fecha, tipo: o.tipo, cantidad: Number(o.cantidad), precio: Number(o.precio), comision: Number(o.comision) || 0 });
                        texto = `${o.tipo === 'venta' ? 'venta' : 'compra'} de ${Number(o.cantidad)} ${activo.simbolo || activo.nombre} a ${financeMoney(Number(o.precio))} en ${acc.name}.`;
                    }
                }
                if (typeof invAplicarPrecios === 'function') invAplicarPrecios();
                syncInvestedTotal();
                setTimeout(() => typeof invActualizarPrecios === 'function' && invActualizarPrecios(true), 0);
                return linea('inversion', texto, { accion: 'posicion', cuentaId: acc.id, antes });
            }
            if (op.tipo === 'coleccionable') {
                if (collectibles.some(c => c.id === ref)) return null;
                const cat = collectibleCategories.find(c => c.id === op.categoria) || collectibleCategories[0];
                if (!cat) return null;
                collectibles.push({ id: ref, name: op.nombre, category: cat.id, value: Math.max(0, Number(op.valor) || 0), notes: op.notas || undefined, createdAt: new Date().toISOString() });
                return linea('coleccionable', `coleccionable «${corto(op.nombre)}» en ${cat.name.toLowerCase()}.`, { accion: 'quitar', coleccion: 'coleccionable', id: ref });
            }
            if (op.tipo === 'plato') {
                const d = datosCompra();
                if (op.accion === 'quitar') {
                    const dia = d.plan[op.fecha] || [];
                    const i = dia.findIndex(x => x.id === op.id);
                    if (i < 0) return null;
                    const item = dia.splice(i, 1)[0];
                    if (!dia.length) delete d.plan[op.fecha];
                    delete item.descTarea;
                    compraDescongelar();
                    return linea('compra', `quitado «${corto(item.nombre)}» del ${financeDateLabelShort(op.fecha)}.`, { accion: 'plato_reponer', fecha: op.fecha, item, i });
                }
                if (Object.values(d.plan).some(dia => (dia || []).some(x => x.id === ref))) return null;
                const receta = op.receta ? (d.recetas || []).find(r => r.id === op.receta || (r.nombre || '').toLowerCase() === String(op.receta).toLowerCase()) : null;
                const plato = { id: ref, momento: PLAN_MOMENTOS.some(m => m[0] === op.momento) ? op.momento : 'comida', nombre: op.nombre || receta?.nombre || 'Plato', recetaId: receta && !(op.ingredientes || []).length ? receta.id : undefined, ingredientes: (op.ingredientes || []).length ? compraLeerIngredientes(op.ingredientes.join('\n')) : (receta?.ingredientes || []) };
                (d.plan[op.fecha] = d.plan[op.fecha] || []).push(plato);
                return linea('compra', `${plato.momento} del ${financeDateLabelShort(op.fecha)}: «${corto(plato.nombre)}».`, { accion: 'plato_quitar', fecha: op.fecha, id: ref });
            }
            if (op.tipo === 'cambiar') {
                if (!['entrada', 'habito', 'recurrente', 'nota', 'enlace', 'deseo', 'coleccionable', 'pedido', 'receta'].includes(op.coleccion)) return null;
                const loc = localizarConector(op.coleccion, op.id);
                const c = op.cambios || {};
                if (!loc || !Object.keys(c).length) return null;
                const x = loc.lista[loc.i];
                const antes = {};
                Object.keys(c).forEach(k => { antes[k] = x[k] === undefined ? null : x[k]; if (c[k] === null) delete x[k]; else x[k] = c[k]; });
                if (op.coleccion === 'entrada') { filteredEntries = [...entries]; if (x.type === 'travel' && ('destination' in c || 'itinerary' in c)) geocodificarItinerarioViaje(x); }
                return linea('cambio', `${corto(op.resumen)}: ${Object.keys(c).length === 1 ? 'un cambio' : Object.keys(c).length + ' cambios'}.`, { accion: 'cambiar', coleccion: op.coleccion, id: op.id, antes });
            }
            if (op.tipo === 'borrar' && op.coleccion === 'viaje') {
                const loc = localizarEnViaje(op.viajeId, op.id);
                if (!loc) return null;
                const item = loc.lista.splice(loc.i, 1)[0];
                return linea('borrado', `borrado: ${corto(op.resumen)}.`, { accion: 'viaje_reponer', viajeId: op.viajeId, ruta: loc.ruta, item, i: loc.i });
            }
            if (op.tipo === 'borrar') {
                const loc = localizarConector(op.coleccion, op.id);
                if (!loc) return null;
                const item = loc.lista.splice(loc.i, 1)[0];
                if (op.coleccion === 'tarea' && item.done && loc.dia) marcarTareaConector({ ...item }, true, false);
                if (op.coleccion === 'evento' || op.coleccion === 'entrada') filteredEntries = [...entries];
                return linea('borrado', `borrado: ${corto(op.resumen)}.`, { accion: 'reinsertar', coleccion: op.coleccion, item, dia: loc.dia, i: loc.i });
            }
            if (op.tipo === 'dia') {
                const antes = { esfuerzo: dailyEffort[op.fecha] || 0, habitos: {} };
                const partes = [];
                if (op.esfuerzo) { dailyEffort[op.fecha] = op.esfuerzo; partes.push('esfuerzo ' + op.esfuerzo); }
                habits.forEach(h => {
                    const si = (op.hechos || []).includes(h.id), no = (op.noHechos || []).includes(h.id);
                    if (!si && !no) return;
                    h.completadas = h.completadas || {};
                    antes.habitos[h.id] = !!h.completadas[op.fecha];
                    if (si) h.completadas[op.fecha] = true; else delete h.completadas[op.fecha];
                    partes.push(`${h.texto.toLowerCase()} ${si ? '✓' : '✗'}`);
                });
                if (!partes.length) return null;
                return linea('dia', `día ${op.fecha}: ${partes.join(', ')}.`, { accion: 'dia', fecha: op.fecha, antes });
            }
            if (op.tipo === 'importar') {
                const antes = new Map(financePro.transactions.map(t => [t.id, JSON.stringify(t)]));
                const imp = financeProPrepararImport(op.csv, op.cuenta);
                if (!imp) return linea('importar', 'extracto recibido pero no se ha podido leer.', null);
                financeImportGuardarAntes(`importación de ${financeProCuentaNombre(imp.mapping.account)} desde la ia`);
                const r = financeProEjecutarImport(imp);
                financeProResolverDuplicados(financeProCuadreExtracto(imp));
                const despues = new Map(financePro.transactions.map(t => [t.id, JSON.stringify(t)]));
                const anadidos = [...despues.keys()].filter(id => !antes.has(id));
                const modificados = [...antes].filter(([id, j]) => despues.has(id) && despues.get(id) !== j).map(([, j]) => JSON.parse(j));
                const quitados = [...antes].filter(([id]) => !despues.has(id)).map(([, j]) => JSON.parse(j));
                return linea('importar', `extracto en ${financePro.accounts[imp.mapping.account]?.name || imp.mapping.account}: ${financeProResumenImport(r)}.`, { accion: 'importar', anadidos, modificados, quitados });
            }
            return null;
        }

        // ---- deshacer solo lo que cambió cada operación ----
        // Lo que se guardaba era la foto entera de lo tocado (la cuenta, el horario, el mes): al deshacer volvía todo como
        // estaba y se perdía lo que se hubiera cambiado después. Ahora la línea lleva además `parche`, solo con las
        // diferencias de antes a después, y al deshacer se quita eso; lo que ya no está como lo dejó la operación se respeta.
        // Los campos de siempre se conservan: los leen la app de iPhone y las líneas guardadas antes.
        const PARCHE_FUERA = new Set(['papelera', 'registroConector', 'apuntesRecientes', 'analisisIA', 'inbox', 'avisoDiarioVisto', 'servicios']);
        // Sellos y copias que se calculan de otros datos: ni se comparan ni cuentan como «cambiado después».
        const PARCHE_CALCULADO = new Set(['actualizado', 'updatedAt', 'invested', 'investedFuera', 'diario', 'history', 'historialPresupuestos', 'refsConector']);
        // Acciones cuyo deshacer de siempre pisa lo que haya; las demás ya quitan solo lo suyo.
        const ACCIONES_CON_PARCHE = new Set(['cambiar', 'carrera', 'dia', 'estudio_restaurar', 'fondo', 'habito_activo', 'importar', 'inversion', 'laboral', 'listas', 'posicion', 'presupuesto', 'profe',
            'proyecto_restaurar', 'proyecto_tarea', 'receta', 'recurrente_activo', 'reemplazar', 'restaurar', 'tarea', 'ticket']);
        // Se deshacen juntos o no se tocan: la hora de antes con el día nuevo no es ninguna de las dos cosas.
        const PARCHE_JUNTOS = [['date', 'time', 'endTime', 'fecha', 'hora', 'ini', 'fin', 'startDate', 'endDate', 'dia'], ['type', 'transferTo', 'ahorro']];

        // Sin depender del orden de las claves: la nube (jsonb) las devuelve en otro que la memoria.
        const canonico = v => JSON.stringify(v, (k, x) => esObjetoPlano(x) ? Object.keys(x).sort().reduce((o, c) => (o[c] = x[c], o), {}) : x);
        function parcheClaves(lista) {
            const vistas = new Map();
            return lista.map(x => {
                const nombre = esObjetoPlano(x) && [x.text, x.texto, x.nombre, x.name, x.titulo, x.title].find(t => typeof t === 'string' && t);
                const base = !esObjetoPlano(x) ? 'v' + canonico(x) : x.id != null ? 'i' + x.id : x.month ? 'm' + x.month : x.idPrecio ? 'p' + x.idPrecio : nombre ? 't' + nombre : 'c' + canonico(x);
                const n = (vistas.get(base) || 0) + 1;
                vistas.set(base, n);
                return n > 1 ? base + '#' + n : base;
            });
        }
        const parcheTieneListas = x => esObjetoPlano(x) && Object.values(x).some(v => Array.isArray(v) ? v.length > 0 : esObjetoPlano(v));

        function parcheConector(a, d) {
            if (mismoValor(a, d)) return null;
            if ((esObjetoPlano(a) || a == null) && (esObjetoPlano(d) || d == null) && (a || d) && !(a == null && d == null)) {
                if (d == null) return { a: a ?? null };
                const o = {};
                new Set([...Object.keys(a || {}), ...Object.keys(d)]).forEach(k => {
                    // El diario de una cuenta se calcula de las cotizaciones; el de un proyecto lo escribe la persona.
                    if ((PARCHE_CALCULADO.has(k) && !(k === 'diario' && a?.type === 'project')) || (k === 'tasks' && (Array.isArray(d.tareas) || Array.isArray(a?.tareas)))) return;
                    const p = parcheConector(a?.[k], d[k]);
                    if (p) o[k] = p;
                });
                return Object.keys(o).length || a == null ? { o, ...(a == null ? { nuevo: 1 } : {}) } : null;
            }
            if ((Array.isArray(a) || a == null) && Array.isArray(d)) {
                const A = a || [], ka = parcheClaves(A), kd = parcheClaves(d);
                const enA = new Map(ka.map((k, i) => [k, i])), enD = new Set(kd);
                const l = [];
                ka.forEach((k, i) => { if (!enD.has(k)) l.push({ k, i, a: A[i] }); });
                kd.forEach((k, j) => {
                    if (!enA.has(k)) l.push({ k, mas: 1, ...(parcheTieneListas(d[j]) ? { d: d[j] } : {}) });
                    else { const p = parcheConector(A[enA.get(k)], d[j]); if (p) l.push({ k, p }); }
                });
                const comunes = ka.filter(k => enD.has(k)), otros = kd.filter(k => enA.has(k));
                const orden = comunes.length < 200 && comunes.join('\n') !== otros.join('\n') ? { a: comunes, d: otros } : null;
                return l.length || orden || a == null ? { l, ...(orden ? { orden } : {}), ...(a == null ? { nuevo: 1 } : {}) } : null;
            }
            return { a, d };
        }

        // Lo que se añadió dentro de algo después de crearlo la operación («una lista nueva» con cosas tuyas): se queda.
        function parcheSinLoSuyo(x, d) {
            let mio = false;
            const copia = { ...x };
            Object.keys(x).forEach(k => {
                if (PARCHE_CALCULADO.has(k) || k === 'contributions') return;
                if (Array.isArray(x[k])) {
                    const antes = Array.isArray(d?.[k]) ? d[k] : [], suyas = new Map(parcheClaves(antes).map((c, i) => [c, antes[i]])), claves = parcheClaves(x[k]);
                    copia[k] = x[k].map((y, i) => suyas.has(claves[i]) ? (esObjetoPlano(y) ? parcheSinLoSuyo(y, suyas.get(claves[i])) : null) : claves[i][0] === 'c' && suyas.size ? null : y).filter(y => y !== null);
                    if (copia[k].length) mio = true;
                } else if (esObjetoPlano(x[k]) && esObjetoPlano(d?.[k])) {
                    const r = parcheSinLoSuyo(x[k], d[k]);
                    if (r) { copia[k] = r; mio = true; }
                }
            });
            return mio ? copia : null;
        }

        // Devuelve `ahora` sin lo que cambió el parche. ctx.saltado: algo se había cambiado después y se ha respetado.
        function revertirParche(p, ahora, ctx) {
            if (p.o) {
                if (!esObjetoPlano(ahora)) { if (ahora != null || !p.nuevo) ctx.saltado = true; return ahora; }
                const r = { ...ahora };
                const fuera = new Set();
                PARCHE_JUNTOS.forEach(g => {
                    const hojas = g.filter(k => p.o[k] && 'd' in p.o[k]);
                    if (hojas.length > 1 && hojas.some(k => !mismoValor(ahora[k], p.o[k].d))) { hojas.forEach(k => fuera.add(k)); ctx.saltado = true; }
                });
                Object.keys(p.o).forEach(k => {
                    if (fuera.has(k)) return;
                    const v = revertirParche(p.o[k], ahora[k], ctx);
                    if (v === undefined || (p.o[k].nuevo && v && !Object.keys(v).length)) delete r[k]; else r[k] = v;
                });
                return r;
            }
            if (p.l) {
                if (!Array.isArray(ahora)) { if (ahora != null || !p.nuevo) ctx.saltado = true; return ahora; }
                const pos = new Map(parcheClaves(ahora).map((k, i) => [k, i]));
                const r = [...ahora], quitar = new Set(), poner = [];
                p.l.forEach(c => {
                    const i = pos.get(c.k);
                    if (c.p) { if (i === undefined) ctx.saltado = true; else r[i] = revertirParche(c.p, ahora[i], ctx); return; }
                    if (c.mas) {
                        if (i === undefined) return;
                        if (ahora[i]?.guardado) { ctx.saltado = true; return; }
                        const mio = c.d ? parcheSinLoSuyo(ahora[i], c.d) : null;
                        if (mio) { r[i] = mio; ctx.saltado = true; } else quitar.add(i);
                    } else if (i === undefined) poner.push(c);
                });
                let lista = r.filter((x, i) => !quitar.has(i));
                if (p.orden && parcheClaves(lista).filter(k => p.orden.d.includes(k)).join('\n') === p.orden.d.filter(k => pos.has(k)).join('\n')) {
                    const claves = parcheClaves(lista), sitio = new Map(p.orden.a.map((k, i) => [k, i]));
                    const movibles = lista.map((x, i) => [claves[i], x]).filter(([k]) => sitio.has(k)).sort((x, y) => sitio.get(x[0]) - sitio.get(y[0]));
                    lista = lista.map((x, i) => sitio.has(claves[i]) ? movibles.shift()[1] : x);
                }
                poner.sort((x, y) => x.i - y.i).forEach(c => lista.splice(Math.min(c.i, lista.length), 0, clonarDatos(c.a)));
                return lista;
            }
            if (!('d' in p)) return ahora == null ? clonarDatos(p.a) : (ctx.saltado = true, ahora);
            if (mismoValor(ahora, p.d)) return p.a === null || p.a === undefined ? undefined : clonarDatos(p.a);
            if (!mismoValor(ahora, p.a)) ctx.saltado = true;
            return ahora;
        }

        // El planificador se compara por tarea, no por día: a las 4:00 lo no hecho cambia solo de día.
        function plannerEnLista(p) {
            const r = { ...p, tareas: [] };
            Object.entries(p?.days || {}).forEach(([dia, l]) => (Array.isArray(l) ? l : []).forEach(t => { if (t?.id != null) { const { arrastrado, fechaPrevista, ...resto } = t; r.tareas.push({ ...resto, dia }); } }));
            (p?.backlog || []).forEach(t => { if (t?.id != null) r.tareas.push({ ...t, dia: '' }); });
            delete r.days; delete r.backlog;
            return r;
        }
        function plannerDesdeLista(r) {
            const nuevas = new Map(r.tareas.map(t => [String(t.id), t]));
            const { tareas, ...resto } = r;
            const p = { ...resto, days: {}, backlog: [] };
            const recorrer = (lista, dia) => (Array.isArray(lista) ? lista : []).filter(t => {
                if (t?.id == null) return true;
                const n = nuevas.get(String(t.id));
                return n && n.dia === dia;
            }).map(t => {
                if (t?.id == null) return t;
                const { dia: d, ...n } = nuevas.get(String(t.id));
                nuevas.delete(String(t.id));
                return { ...n, ...(t.arrastrado ? { arrastrado: t.arrastrado } : {}), ...(t.fechaPrevista ? { fechaPrevista: t.fechaPrevista } : {}) };
            });
            Object.entries(dayPlanner.days || {}).forEach(([dia, l]) => { p.days[dia] = recorrer(l, dia); });
            p.backlog = recorrer(dayPlanner.backlog, '');
            nuevas.forEach(({ dia, ...t }) => { if (dia) (p.days[dia] = p.days[dia] || []).push(t); else p.backlog.unshift(t); });
            return p;
        }

        function fotoConector() {
            resetDayPlannerIfNeeded();
            return new Map(Object.entries(DATOS_SINCRONIZADOS).map(([k, [leer]]) => [k, JSON.stringify(leer())]));
        }
        function restaurarFotoConector(foto) {
            foto.forEach((j, k) => {
                const [leer, escribir] = DATOS_SINCRONIZADOS[k];
                if (JSON.stringify(leer()) !== j) escribir(j === undefined ? undefined : JSON.parse(j));
            });
            invalidarCachesDerivadas();
        }
        function parcheDeFotos(antes, despues, fuera = PARCHE_FUERA) {
            const r = {};
            const leer = j => j === undefined ? undefined : JSON.parse(j);
            despues.forEach((j, k) => {
                if (fuera.has(k) || antes.get(k) === j) return;
                const forma = k === 'dayPlanner' ? x => plannerEnLista(x || {}) : x => x;
                const p = parcheConector(forma(leer(antes.get(k))), forma(leer(j)));
                if (p) r[k] = p;
            });
            return r;
        }

        // Aplica una operación entera o nada: si falla a medias, todo queda como estaba. Devuelve la línea del historial;
        // si no se pudo aplicar, una sin deshacer que lo dice, y null si ya estaba aplicada.
        function aplicarOpSegura(op, ref) {
            const antes = fotoConector();
            const repetida = () => [...antes.values()].some(j => j && j.includes(ref));
            let l = null;
            try {
                l = aplicarOpConector(op, ref);
            } catch (e) {
                console.error('Conector: operación sin aplicar', op?.tipo, e);
            }
            if (!l) {
                restaurarFotoConector(antes);
                if (repetida()) return null;
                // Lo dicho a Siri no se pierde: queda como tarea pendiente.
                if (op?.tipo === 'apuntar' && op.texto) {
                    const t = aplicarOpConector({ tipo: 'tarea', titulo: String(op.texto) }, ref);
                    if (t) return { ...t, tipo: 'apuntar', resumen: `desde Siri, «${String(op.texto).slice(0, 70)}» en tareas pendientes.` };
                }
                const d = describirOpSegura(op);
                return { id: ref, cuando: new Date().toISOString(), tipo: op?.tipo, resumen: `no se ha podido aplicar: ${[d.tipo, d.texto].filter(Boolean).join(': ')}.`.replace(/\.\.$/, '.'), deshacer: null, origen: 'fallido' };
            }
            if (ACCIONES_CON_PARCHE.has(l.deshacer?.accion)) l.deshacer.parche = parcheDeFotos(antes, fotoConector());
            if (op?.tipo === 'borrar') papeleraGuardar(parcheDeFotos(antes, fotoConector()), 'borrado por tu ia');
            return l;
        }

        // Quita lo que cambió la operación y nada más. Devuelve true si algo se respetó por haberse cambiado después.
        function deshacerParche(d) {
            resetDayPlannerIfNeeded();
            const ctx = { saltado: false };
            const p = clonarDatos(d.parche);
            // El fondo de emergencia es una suma: se resta lo que puso esta corrección aunque haya más ahorros después.
            const emergencia = d.emergencia && p.financeProfile?.o?.emergency;
            if (emergencia) delete p.financeProfile.o.emergency;
            Object.entries(p).forEach(([k, parche]) => {
                if (!DATOS_SINCRONIZADOS[k]) return;
                const [leer, escribir] = DATOS_SINCRONIZADOS[k];
                const planner = k === 'dayPlanner';
                const v = revertirParche(parche, planner ? plannerEnLista(dayPlanner) : leer(), ctx);
                escribir(planner ? plannerDesdeLista(v) : v === undefined ? null : v);
            });
            if (emergencia) financeProfile.emergency = Math.max(0, Math.round(((Number(financeProfile.emergency) || 0) - d.emergencia) * 100) / 100);
            if (p.entries) entries.forEach(e => { if (e.type === 'project' && Array.isArray(e.tareas)) e.tasks = e.tareas.map(x => ({ text: x.texto, done: x.estado === 'hecha' })); });
            if (p.financeProfile || p.financePro) {
                invSincronizarMovimientos();
                if ((financeProfile.investmentAccounts || []).some(c => c.posiciones?.length)) invAplicarPrecios();
                syncInvestedTotal();
                actualizarHistorialPresupuestos();
            }
            return ctx.saltado;
        }

        const GRUPO_DE_OP = { tarjetas: 'repaso', test: 'repaso', profe: 'profe' };
        const GRUPO_DE_DESHACER = { tarjetas: 'repaso', test_quitar: 'repaso', profe: 'profe' };
        async function deshacerConector(id, sinPreguntar) {
            const l = registroConector.find(x => x.id === id);
            if (!l || l.deshecho || !l.deshacer) return;
            const d = l.deshacer;
            // Las líneas de antes (y las del iPhone) solo guardan cómo estaba: al deshacerlas vuelve todo a ese momento.
            const aviso = d.accion === 'quitar' && d.coleccion !== 'tarea' && d.coleccion !== 'movimiento' ? '\n\nSe quita entero, también lo que le hayas añadido después.'
                : ACCIONES_CON_PARCHE.has(d.accion) && !d.parche ? '\n\nVuelve a como estaba antes de este cambio: lo que hayas tocado ahí después se pierde.' : '';
            if (!sinPreguntar && !confirm(`¿Deshacer esto?\n\n${l.resumen}${aviso}`)) return;
            if (GRUPO_DE_DESHACER[d.accion]) {
                try { await cargarBajoDemanda(GRUPO_DE_DESHACER[d.accion]); }
                catch (_) { showToast('No se pudo deshacer sin conexión. Inténtalo con red.', true); return; }
            }
            const previa = fotoConector();
            let respetado = false;
            try {
                respetado = await deshacerAccionConector(d, id);
            } catch (e) {
                console.error('Deshacer', d.accion, e);
                restaurarFotoConector(previa);
                showToast('No se ha podido deshacer: todo sigue como estaba.', true);
                return;
            }
            // Si se volvió a la foto o cambió la lista, la línea puede ser otra copia.
            const hecha = registroConector.find(x => x.id === id) || l;
            hecha.deshecho = true;
            hecha.revisado = true;
            filteredEntries = [...entries];
            invalidarCachesDerivadas();
            render();
            refrescarBandeja();
            try { await saveData(); showToast(respetado ? 'Deshecho, menos lo que habías cambiado después' : 'Deshecho'); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        async function deshacerAccionConector(d, id) {
            const interes = d.accion === 'posicion' && (financeProfile.investmentAccounts || []).find(c => c.id === d.cuentaId && (c.intereses || []).some(x => x.id === id));
            if (interes) {
                invQuitarInteres(interes, id);
                if (!d.antes && !(interes.intereses || []).length && !(interes.posiciones || []).length && !(interes.contributions || []).some(c => Number(c.amount) || Number(c.value) || c.guardado)) financeProfile.investmentAccounts = financeProfile.investmentAccounts.filter(c => c !== interes);
                syncInvestedTotal();
            } else if (d.parche) {
                return deshacerParche(d);
            } else if (d.accion === 'quitar') {
                const loc = localizarConector(d.coleccion, d.id);
                if (loc) { const it = loc.lista.splice(loc.i, 1)[0]; if (d.coleccion === 'tarea' && it?.done && loc.dia) marcarTareaConector({ ...it }, true, false); }
                if (d.emergencia) financeProfile.emergency = Math.max(0, Math.round(((Number(financeProfile.emergency) || 0) - d.emergencia) * 100) / 100);
                if (d.coleccion === 'movimiento') {
                    if (typeof invSincronizarMovimientos === 'function') invSincronizarMovimientos();
                    if (typeof syncInvestedTotal === 'function') syncInvestedTotal();
                }
            } else if (d.accion === 'fondo') {
                financeProfile.emergency = d.antes?.emergency;
                if (d.antes?.emergencyName) financeProfile.emergencyName = d.antes.emergencyName; else delete financeProfile.emergencyName;
                if (d.antes?.emergencyFijadoEn) financeProfile.emergencyFijadoEn = d.antes.emergencyFijadoEn; else delete financeProfile.emergencyFijadoEn;
                if (Array.isArray(d.antes?.cuentasEmergencia)) {
                    d.antes.cuentasEmergencia.forEach(prev => {
                        const acc = (financeProfile.investmentAccounts || []).find(a => a.id === prev.id);
                        if (!acc) return;
                        if (prev.esEmergencia) acc.esEmergencia = true; else delete acc.esEmergencia;
                        if (prev.enPatrimonio === false) acc.enPatrimonio = false; else delete acc.enPatrimonio;
                    });
                    if (typeof syncInvestedTotal === 'function') syncInvestedTotal();
                }
            } else if (d.accion === 'nota') {
                const n = notes.find(x => x.id === d.notaId);
                const anadido = String(d.despues || '').slice(String(d.antes?.content || '').length);
                if (n && anadido && String(n.content || '').includes(anadido)) n.content = String(n.content).replace(anadido, '').trim();
                if (n && d.titulo && n.title === d.titulo) delete n.title;
                if (n && d.nueva && !String(n.content || '').trim() && !n.title) notes = notes.filter(x => x !== n);
            } else if (d.accion === 'entrada') {
                const ev = entries.find(e => e.id === d.eventoId);
                if (ev?.entradas) ev.entradas = ev.entradas.filter(x => x.id !== d.id);
            } else if (d.accion === 'presupuesto') {
                if (d.antes) financeProfile.budgetPlans[d.mes] = d.antes; else delete financeProfile.budgetPlans[d.mes];
                if (typeof actualizarHistorialPresupuestos === 'function') actualizarHistorialPresupuestos();
            } else if (d.accion === 'posicion') {
                const cuentas = financeProfile.investmentAccounts || [];
                const i = cuentas.findIndex(c => c.id === d.cuentaId);
                if (i >= 0) { if (d.antes) cuentas[i] = d.antes; else cuentas.splice(i, 1); }
                if (typeof syncInvestedTotal === 'function') syncInvestedTotal();
            } else if (d.accion === 'inversion') {
                const acc = (financeProfile.investmentAccounts || []).find(c => c.id === d.cuentaId);
                if (acc) {
                    acc.contributions = (acc.contributions || []).filter(c => c.month !== d.mes);
                    if (d.antes) acc.contributions.push(d.antes);
                    if (d.creada && !acc.contributions.length) financeProfile.investmentAccounts = financeProfile.investmentAccounts.filter(c => c.id !== acc.id);
                    if (typeof syncInvestedTotal === 'function') syncInvestedTotal();
                }
            } else if (d.accion === 'plato_quitar') {
                const pl = datosCompra().plan;
                if (pl[d.fecha]) { pl[d.fecha] = pl[d.fecha].filter(x => x.id !== d.id); if (!pl[d.fecha].length) delete pl[d.fecha]; }
            } else if (d.accion === 'plato_reponer') {
                const pl = datosCompra().plan;
                const dia = pl[d.fecha] = pl[d.fecha] || [];
                if (!dia.some(x => x.id === d.item.id)) dia.splice(Math.min(d.i, dia.length), 0, d.item);
            } else if (d.accion === 'cambiar') {
                const loc = localizarConector(d.coleccion, d.id);
                if (loc) { const x = loc.lista[loc.i]; Object.entries(d.antes || {}).forEach(([k, v]) => { if (v === null) delete x[k]; else x[k] = v; }); }
                if (d.coleccion === 'entrada') filteredEntries = [...entries];
            } else if (d.accion === 'restaurar') {
                const ev = entries.find(e => e.id === d.id);
                if (ev) Object.assign(ev, d.antes);
            } else if (d.accion === 'reemplazar') {
                const i = financePro.transactions.findIndex(t => t.id === d.id);
                if (i >= 0) financePro.transactions[i] = d.antes;
                if (d.emergencia) financeProfile.emergency = Math.max(0, Math.round(((Number(financeProfile.emergency) || 0) - d.emergencia) * 100) / 100);
                if (typeof invSincronizarMovimientos === 'function') invSincronizarMovimientos();
                if (typeof syncInvestedTotal === 'function') syncInvestedTotal();
            } else if (d.accion === 'tarea') {
                const loc = localizarTareaConector(d.id);
                if (loc) {
                    const actual = loc.lista.splice(loc.i, 1)[0];
                    if (actual.done !== d.antes.item.done && (loc.dia || d.antes.dia)) marcarTareaConector({ ...d.antes.item }, true, !!d.antes.item.done);
                }
                insertarConector('tarea', d.antes.item, d.antes.dia, d.antes.i);
            } else if (d.accion === 'viaje_reponer') {
                const loc = localizarEnViaje(d.viajeId, null, d.ruta);
                if (loc && !loc.lista.some(x => x?.id && x.id === d.item?.id)) loc.lista.splice(Math.min(d.i, loc.lista.length), 0, d.item);
            } else if (d.accion === 'reinsertar') {
                insertarConector(d.coleccion, d.item, d.dia, d.i);
                if (d.coleccion === 'tarea' && d.item.done && d.dia) marcarTareaConector({ ...d.item }, true, true);
            } else if (d.accion === 'dia') {
                if (d.antes.esfuerzo) dailyEffort[d.fecha] = d.antes.esfuerzo; else delete dailyEffort[d.fecha];
                Object.entries(d.antes.habitos || {}).forEach(([hid, hecho]) => {
                    const h = habits.find(x => x.id === hid);
                    if (!h) return;
                    h.completadas = h.completadas || {};
                    if (hecho) h.completadas[d.fecha] = true; else delete h.completadas[d.fecha];
                });
            } else if (d.accion === 'apuntes') {
                for (const h of d.hechos || []) { if (h.tipo === 'conector') await deshacerConector(h.ref, true); else apuntarQuitar(h); }
                apuntesRecientes.forEach(a => { if ((d.apuntes || []).includes(a.id)) a.deshecho = true; });
            } else if (d.accion === 'listas') {
                const l = listasDatos();
                [...d.antes].reverse().forEach(({ id, i, caja }) => {
                    const j = l.findIndex(c => c.id === id);
                    if (j >= 0) l.splice(j, 1);
                    if (caja) l.splice(Math.min(i, l.length), 0, caja);
                });
            } else if (d.accion === 'pedido_quitar') {
                pedidos = pedidos.filter(p => p.id !== d.id);
            } else if (d.accion === 'deseo_quitar') {
                financeProfile.wishlist = (financeProfile.wishlist || []).filter(x => x.id !== d.id);
            } else if (d.accion === 'deseo_reponer') {
                ensureLongTermData();
                if (!financeProfile.wishlist.some(x => x.id === d.item.id)) financeProfile.wishlist.splice(Math.min(d.i, financeProfile.wishlist.length), 0, d.item);
            } else if (d.accion === 'habito_quitar') {
                habits = habits.filter(h => h.id !== d.id);
            } else if (d.accion === 'habito_activo') {
                const h = habits.find(x => x.id === d.id); if (h) h.activo = d.antes;
            } else if (d.accion === 'recurrente_quitar') {
                recurringTasks = recurringTasks.filter(t => t.id !== d.id);
            } else if (d.accion === 'recurrente_activo') {
                const t = recurringTasks.find(x => x.id === d.id); if (t) t.activo = d.antes;
            } else if (d.accion === 'enlace_quitar') {
                links = links.filter(l => l.id !== d.id);
            } else if (d.accion === 'tarjetas') {
                const e = datosEstudiar();
                const fuera = new Set(d.ids || []);
                e.tarjetas = e.tarjetas.filter(t => !fuera.has(t.id));
                Object.keys(e.repasos).forEach(k => { if (fuera.has(k.split(':')[0])) delete e.repasos[k]; });
                if (d.mazoId && !e.tarjetas.some(t => t.mazoId === d.mazoId)) e.mazos = e.mazos.filter(m => m.id !== d.mazoId);
            } else if (d.accion === 'receta') {
                compraDeshacerReceta(d);
            } else if (d.accion === 'ticket') {
                compraDeshacerTicket(d);
            } else if (d.accion === 'compra') {
                const l = datosCompra().listas.find(x => x.id === d.listaId);
                if (l) l.items = l.items.filter(x => !(d.ids || []).includes(x.id));
            } else if (d.accion === 'proyecto_tareas' || d.accion === 'proyecto_tarea' || d.accion === 'proyecto_apunte') {
                const p = entries.find(x => x.id === d.proyectoId);
                if (p) {
                    proyectoDatos(p);
                    if (d.accion === 'proyecto_tareas') p.tareas = p.tareas.filter(t => !(d.ids || []).includes(t.id));
                    else if (d.accion === 'proyecto_apunte') p.diario = p.diario.filter(x => x.id !== d.id);
                    else { const t = p.tareas.find(x => x.id === d.tareaId); if (t) t.estado = d.antes.estado; p.siguienteId = d.antes.siguienteId || undefined; }
                    p.tasks = p.tareas.map(x => ({ text: x.texto, done: x.estado === 'hecha' }));
                }
            } else if (d.accion === 'test_quitar') {
                datosEstudiar().tests = datosTests().filter(x => x.id !== d.id);
            } else if (d.accion === 'proyecto_restaurar') {
                const p = entries.find(x => x.id === d.proyectoId);
                if (p) { Object.assign(p, { tareas: d.antes.tareas, fases: d.antes.fases, siguienteId: d.antes.siguienteId || undefined }); p.tasks = p.tareas.map(x => ({ text: x.texto, done: x.estado === 'hecha' })); }
            } else if (d.accion === 'laboral') {
                const a = datosLaboral();
                a.horario = d.antes.horario || {};
                a.citas = d.antes.citas || [];
            } else if (d.accion === 'carrera') {
                centroCarrera = d.antes;
            } else if (d.accion === 'profe') {
                const p = datosProfe();
                p.sesiones = p.sesiones.filter(x => !(d.creadas || []).includes(x.id));
                (d.cambiadas || []).forEach(x => { const i = p.sesiones.findIndex(y => y.id === x.id); if (i >= 0) p.sesiones[i] = x; else p.sesiones.push(x); });
                if (d.festivos) { p.festivos = d.festivos.festivos; p.nombresFestivos = d.festivos.nombres; }
                if (d.deberes) { const c = profeClase(d.deberes.claseId); if (c?.deberes) c.deberes = c.deberes.filter(x => x.id !== d.deberes.id); }
            } else if (d.accion === 'clase_quitar') {
                const lista = studies.schedule[d.dia] || [];
                const i = lista.findIndex(b => b.time === d.bloque.time && b.subject === d.bloque.subject);
                if (i >= 0) lista.splice(i, 1);
            } else if (d.accion === 'clase_reponer') {
                const lista = studies.schedule[d.dia] = studies.schedule[d.dia] || [];
                lista.push(d.bloque);
                lista.sort((a, b) => String(a.time).localeCompare(String(b.time)));
            } else if (d.accion === 'estudio_quitar') {
                const asig = findSubject(d.subjectId);
                if (asig?.[d.lista]) {
                    asig[d.lista] = asig[d.lista].filter(x => x.id !== d.id);
                    removeLinkedExamEvent(d.id);
                    if (d.lista === 'assignments') removeLinkedPlannerItem(d.id);
                }
            } else if (d.accion === 'estudio_restaurar') {
                const asig = findSubject(d.subjectId);
                const item = asig?.[d.lista]?.find(x => x.id === d.id);
                if (item) {
                    Object.assign(item, d.antes);
                    syncExamCalendarEvent(asig, d.lista, item);
                    if (d.lista === 'assignments') syncAssignmentPlannerItem(asig, item);
                }
            } else if (d.accion === 'importar') {
                const quitar = new Set(d.anadidos || []);
                financePro.transactions = financePro.transactions.filter(t => !quitar.has(t.id));
                (d.modificados || []).forEach(t => { const i = financePro.transactions.findIndex(x => x.id === t.id); if (i >= 0) financePro.transactions[i] = t; });
                (d.quitados || []).forEach(t => { if (!financePro.transactions.some(x => x.id === t.id)) financePro.transactions.push(t); });
            }
            return false;
        }

        // Se aplican solos (el usuario no quiere validarlos): crear y editar
        // eventos, las entradas con QR de un evento y Ocio. El resto espera
        // en la bandeja sin tocar sus datos hasta que pulse "validar".
        // Desde el 23-10 casi todo se aplica solo (con deshacer en el historial). En la bandeja quedan el dinero
        // (movimientos, correcciones, extractos, inversiones) y los borrados, donde un error de la IA cuesta más.
        const OPS_AUTOMATICAS = ['evento', 'presupuesto', 'editar_evento', 'entrada', 'ocio', 'tarjetas', 'compra', 'ticket', 'receta', 'proyecto', 'apuntar', 'correo', 'pedido', 'objetivo', 'laboral', 'carrera', 'profe', 'test', 'listas',
            'tarea', 'editar_tarea', 'tarea_recurrente', 'estudio_crear', 'estudio_editar', 'clase', 'nota', 'habito', 'dia', 'enlace', 'deseo', 'entrada_crear', 'entrada_editar', 'cambiar', 'coleccionable', 'plato'];
        // Quitar algo de dentro también espera, aunque su tipo se aplique solo. `espera` lo pone el servidor en lo que solo
        // se sabe mirando los datos (una lista que vuelve más corta). La app de iPhone lleva la misma tabla (BandejaView.swift).
        const OPS_QUITAR = { plato: ['quitar'], deseo: ['quitar'], clase: ['quitar'], objetivo: ['quitar', 'hito_quitar'], proyecto: ['quitar'], laboral: ['cita_quitar'], carrera: ['quitar_perfil', 'quitar_oferta'], profe: ['sesion_quitar'], listas: ['borrar_lista', 'borrar', 'quitar_hechas'], presupuesto: ['quitar'] };
        const opQuitaAlgo = op => !!OPS_QUITAR[op?.tipo]?.includes(op.accion) || (op?.tipo === 'laboral' && !!op.quitar?.length);
        const opEspera = op => !OPS_AUTOMATICAS.includes(op?.tipo) || !!op.espera || opQuitaAlgo(op);
        // Filas ya validadas o descartadas aquí que el servidor quizá aún no
        // ha borrado (se borran después de guardar): sin esto, una lectura
        // de la bandeja en ese intervalo las devolvía como pendientes y
        // reaparecían en la lista hasta la siguiente.
        const bandejaResueltas = new Set();
        let bandejaUltimaLectura = 0;

        function registrarLineaConector(l, origen) {
            l.origen = l.origen || origen;
            registroConector = [l, ...registroConector].slice(0, REGISTRO_CONECTOR_MAX);
        }

        async function aplicarBandejaConector() {
            if (aplicandoBandeja) return;
            aplicandoBandeja = true;
            try {
                const firmaAntes = bandejaPendiente.map(f => f.id).join();
                let cambios = 0, fallidas = 0;
                // Antes "anotar" iba al inbox antiguo (solo visible en Centro
                // resumen); lo que quedó allí pasa a la nota de hoy.
                const antiguas = inbox.filter(i => String(i.id).startsWith('ia_'));
                if (antiguas.length) {
                    antiguas.forEach(i => { const l = aplicarOpSegura({ tipo: 'nota', texto: i.text }, i.id); if (l) { registrarLineaConector(l, 'auto'); cambios++; } });
                    inbox = inbox.filter(i => !String(i.id).startsWith('ia_'));
                }
                const { data: leidas, error } = await sb.from('conector_bandeja').select('id, op, creado').order('creado');
                if (error) return;
                bandejaUltimaLectura = Date.now();
                revisarCaducidadConector().catch(() => {});
                const enServidor = new Set((leidas || []).map(f => f.id));
                [...bandejaResueltas].forEach(id => { if (!enServidor.has(id)) bandejaResueltas.delete(id); });
                // Lo que ya está en el historial (aplicado o descartado) y sigue en el servidor es porque falló su borrado: no se
                // vuelve a aplicar (algunas ops, como sumar al fondo, no se pueden repetir) y se intenta borrar otra vez.
                const yaHechas = new Set(registroConector.map(l => l.id));
                const colgadas = (leidas || []).filter(f => yaHechas.has('ia_' + f.id));
                if (colgadas.length) sb.from('conector_bandeja').delete().in('id', colgadas.map(f => f.id)).then(({ error: e }) => { if (e) console.error('Bandeja: sigue sin poder borrar', e); });
                const filas = (leidas || []).filter(f => !bandejaResueltas.has(f.id) && !yaHechas.has('ia_' + f.id));
                // Lo que necesita un archivo bajo demanda se aplica con él cargado; si no llega, se queda en el servidor para la próxima.
                const sinGrupo = new Set();
                for (const g of new Set(filas.map(f => GRUPO_DE_OP[f.op?.tipo]).filter(Boolean))) await cargarBajoDemanda(g).catch(() => sinGrupo.add(g));
                const automaticas = (filas || []).filter(f => !opEspera(f.op) && !sinGrupo.has(GRUPO_DE_OP[f.op?.tipo]));
                bandejaPendiente = (filas || []).filter(f => opEspera(f.op));
                automaticas.forEach(f => { const l = aplicarOpSegura(f.op || {}, 'ia_' + f.id); if (l) { registrarLineaConector(l, 'auto'); if (l.origen === 'fallido') fallidas++; else cambios++; } });
                // El QR se deja ya dibujado, igual que al subirlo desde el
                // formulario: en la puerta puede no haber cobertura.
                for (const f of automaticas.filter(x => x.op?.tipo === 'entrada')) {
                    const entrada = entries.find(e => e.id === f.op.eventoId)?.entradas?.find(x => x.id === 'ia_' + f.id);
                    if (entrada && !entrada.svg) entrada.svg = await qrEntradaSvg(entrada).catch(() => undefined);
                }
                if (automaticas.length || antiguas.length) {
                    await saveData();
                    if (automaticas.length) {
                        const { error: errDel } = await sb.from('conector_bandeja').delete().in('id', automaticas.map(f => f.id));
                        if (errDel) console.error('Bandeja: no se pudieron limpiar automáticas en el servidor', errDel);
                    }
                }
                const nuevasPendientes = bandejaPendiente.filter(f => !firmaAntes.split(',').includes(f.id)).length;
                if (cambios || fallidas || firmaAntes !== bandejaPendiente.map(f => f.id).join()) {
                    invalidarCachesDerivadas();
                    renderAllNavs();
                    repintarTrasModal();
                }
                const origenes = new Set(automaticas.map(f => f.op?.origen === 'siri' ? 'Siri' : f.op?.origen === 'correo' || f.op?.tipo === 'correo' ? 'tu correo' : 'Claude o ChatGPT'));
                const avisos = [cambios ? `${cambios} ${cambios === 1 ? 'cambio aplicado' : 'cambios aplicados'} desde ${origenes.size === 1 ? [...origenes][0] : 'fuera de la app'}` : '', nuevasPendientes ? `${nuevasPendientes} ${nuevasPendientes === 1 ? 'espera' : 'esperan'} tu validación en «bandeja ia.»` : '', fallidas ? `${fallidas} sin aplicar, en el historial de «bandeja ia.»` : ''].filter(Boolean);
                if (avisos.length && currentView !== 'bandeja') {
                    const mayus = x => x.replace(/^./, c => c.toUpperCase());
                    // Con qué ha cambiado, y no solo cuántas cosas: se lee sin tener que entrar en la bandeja.
                    const hechasLineas = automaticas.map(f => registroConector.find(l => l.id === 'ia_' + f.id)).filter(l => l && l.origen !== 'fallido');
                    const tipos = hechasLineas.map(l => automaticas.find(f => 'ia_' + f.id === l.id)?.op?.tipo);
                    const hechos = hechasLineas.map(l => String(l.resumen || '').replace(/\.$/, '').replace(/\b(d?el) (\d{4}-\d{2}-\d{2})\b/g, (_, el, f) => f === todayISO() ? (el === 'del' ? 'de hoy' : 'hoy') : `${el} ${fechaLegible(f)}`));
                    const detalle = hechos.slice(0, 2).join('; ') + (hechos.length > 2 ? ` y ${hechos.length - 2} más` : '');
                    avisoVivo(mayus(avisos[0]), [...avisos.slice(1), detalle].filter(Boolean).map(mayus).join('. '), () => switchView('bandeja'), '', { dura: window.innerWidth > 600 ? 8000 : 10000, error: !!fallidas, bien: !fallidas && cambios > 0, icono: 'ia',
                        cosas: [...hechos.slice(0, 3).map((t, i) => [tipos[i], mayus(t.replace(/^(evento|tarea) (?=«)/i, ''))]), ...(hechos.length > 3 ? [['', `Y ${hechos.length - 3} más`]] : []), ...avisos.slice(1).map(t => ['', mayus(t)])] });
                }
            } catch (e) {
                console.error('Bandeja del conector:', e);
            } finally {
                aplicandoBandeja = false;
            }
        }

        function detalleReservas(d, antes = {}) {
            const nuevos = k => (d[k] || []).filter(x => !(antes[k] || []).some(y => y.id === x.id && JSON.stringify(y) === JSON.stringify(x)));
            return [
                ...nuevos('transportes').map(x => `${TRANSPORTE_TIPOS[x.tipo] || x.tipo || 'transporte'} ${x.origen || '?'} → ${x.destino || '?'}${x.salida ? ', ' + fechaHoraViaje(x.salida) : ''}${x.numero ? ', ' + x.numero : ''}`),
                ...nuevos('alojamientos').map(x => `${x.nombre}${x.entrada ? ', ' + fechaHoraViaje(x.entrada) : ''}${x.salida ? ' → ' + fechaHoraViaje(x.salida) : ''}`),
                ...nuevos('itinerario').map(x => `${x.dia || ''}${x.hora ? ' ' + x.hora : ''} ${x.titulo}`.trim()),
                ...nuevos('places').map(x => `${x.nombre}${x.visitado ? ', visitado' : ''}`),
                ...nuevos('listas').map(x => `${x.nombre}: ${(x.items || []).map(i => i.texto + (i.hecho ? ' ✓' : '')).join(', ')}`),
            ].join('\n');
        }
        function reservasTexto(d, antes = {}) {
            const n = (k, uno, varios) => { const x = (d[k]?.length || 0) - (antes[k]?.length || 0); return x > 0 ? `${x} ${x === 1 ? uno : varios}` : d[k] ? `${varios} actualizados` : ''; };
            return [n('transportes', 'transporte', 'transportes'), n('alojamientos', 'alojamiento', 'alojamientos'), n('itinerario', 'punto de itinerario', 'puntos de itinerario'), n('places', 'lugar', 'lugares'), d.listas ? 'listas actualizadas' : ''];
        }
        const ENTRADA_NOMBRE = { travel: 'viaje', subscription: 'suscripción', fixed_expense: 'gasto fijo', goal: 'objetivo', birthday: 'cumpleaños', document: 'documento' };
        const ENTRADA_TIPO_REGISTRO = { travel: 'viaje', subscription: 'suscripción', fixed_expense: 'gasto fijo', goal: 'objetivo', birthday: 'cumpleaños', document: 'documento' };
        const ENTRADA_APARTADO = { travel: 'viajes', subscription: 'finanzas', fixed_expense: 'finanzas', goal: 'objetivos', birthday: 'cumpleaños', document: 'documentos' };

        function apartadoDeOp(op) {
            if (op.tipo === 'entrada_crear' || op.tipo === 'entrada_editar') return ENTRADA_APARTADO[op.entryType] || 'otros';
            if (op.tipo === 'deseo') return 'finanzas';
            if (op.tipo === 'habito') return 'rutinas y esfuerzo';
            if (op.tipo === 'tarea_recurrente') return 'planificador';
            if (op.tipo === 'enlace') return 'enlaces';
            if (op.tipo === 'clase') return 'estudios';
            if (op.tipo === 'objetivo') return 'objetivos';
            if (op.tipo === 'listas') return 'panorama';
            if (op.tipo === 'inversion' || op.tipo === 'posicion' || op.tipo === 'libro_inversion' || op.tipo === 'presupuesto') return 'finanzas';
            if (op.tipo === 'laboral' || op.tipo === 'carrera') return 'empleo';
            if (op.tipo === 'profe') return 'profesorado';
            if (op.tipo === 'test') return 'estudios';
            if (op.tipo === 'coleccionable') return 'coleccionables';
            if (op.tipo === 'plato') return 'despensa';
            if (op.tipo === 'cambiar') return op.coleccion === 'entrada' ? 'otros' : apartadoDeOp({ tipo: 'borrar', coleccion: op.coleccion });
            if (op.tipo === 'borrar') return { evento: 'eventos', tarea: 'planificador', movimiento: 'finanzas', habito: 'rutinas y esfuerzo', recurrente: 'planificador', nota: 'notas', enlace: 'enlaces', deseo: 'finanzas', coleccionable: 'coleccionables', pedido: 'envíos', receta: 'despensa', viaje: 'viajes' }[op.coleccion] || 'otros';
            return { tarea: 'planificador', editar_tarea: 'planificador', movimiento: 'finanzas', editar_movimiento: 'finanzas', importar: 'finanzas', nota: 'notas', dia: 'rutinas y esfuerzo', estudio_crear: 'estudios', estudio_editar: 'estudios' }[op.tipo] || 'otros';
        }

        // Qué se propone, contado como lo leería el usuario. detalle va en un
        // desplegable (el texto entero de una nota, las primeras filas de un
        // extracto).
        // Una operación mal formada no deja la bandeja en blanco: se enseña solo su tipo.
        function describirOpSegura(op) {
            try { return describirOpConector(op || {}); } catch (_) { return { tipo: op?.tipo || 'cambio', texto: '', meta: '' }; }
        }
        // El nombre se busca en sus datos: lo que llegó de una versión anterior del conector solo trae el id.
        function describirLoQuitado(op) {
            const deId = (lista, k = 'titulo') => (lista || []).find(x => x?.id === op.id)?.[k];
            const cc = typeof centroCarrera === 'undefined' ? {} : centroCarrera || {};
            const [tipo, nombre] = {
                plato: () => ['quitar plato', deId(listaCompra?.plan?.[op.fecha], 'nombre')], deseo: () => ['quitar deseo', op.titulo], clase: () => ['quitar clase', op.texto],
                objetivo: () => op.accion === 'quitar' ? ['quitar objetivo', deId(entries, 'title')] : ['quitar hito', op.hito],
                proyecto: () => ['quitar tarea del proyecto', op.tarea], laboral: () => op.accion === 'horario' ? ['quitar horario laboral', (op.quitar || []).map(d => LAB_DIAS[d]).join(', ')] : ['quitar cita del trabajo', deId(agendaLaboral?.citas)],
                carrera: () => op.accion === 'quitar_perfil' ? ['quitar perfil', deId(cc.perfiles, 'nombre')] : ['quitar oferta', deId(cc.ofertas)],
                profe: () => ['quitar sesión', deId(profesorado?.sesiones)], listas: () => ['quitar de una lista', op.resumen], presupuesto: () => ['quitar presupuesto', (financeProfile.budgetPlans?.[op.mes]?.allocations || []).find(x => x.id === op.casillaId)?.label],
            }[op.tipo]();
            const texto = String(op.resumen || nombre || '').replace(/\.$/, '');
            return { tipo, texto: texto && op.tipo !== 'listas' ? `«${texto}»` : texto, meta: 'se puede deshacer después' };
        }
        function describirOpConector(op) {
            const fecha = f => f ? financeDateLabelShort(f) : '';
            const c = op.cambios || {};
            if (opQuitaAlgo(op)) return describirLoQuitado(op);
            switch (op.tipo) {
                case 'tarea': return { tipo: 'nueva tarea', texto: `«${op.titulo}»`, meta: op.fecha && op.hora ? `${fecha(op.fecha)}, ${op.hora}` : 'a tareas pendientes', detalle: op.notas };
                case 'editar_tarea': return { tipo: 'cambio de tarea', texto: `«${op.resumen}»`, meta: [c.hecha === true ? 'marcar hecha' : c.hecha === false ? 'volver a pendiente' : '', c.sinFecha ? 'pasar a tareas pendientes' : (c.fecha || c.hora) ? `mover a ${fecha(c.fecha) || 'su día'}${c.hora ? ', ' + c.hora : ''}` : '', c.titulo ? `título: «${c.titulo}»` : '', c.notas !== undefined ? 'cambiar notas' : ''].filter(Boolean).join(', ') };
                case 'fondo': return { tipo: 'fondo de emergencia', texto: [op.valor !== undefined ? financeMoney(Number(op.valor)) : '', op.nombre !== undefined ? `«${op.nombre || 'fondo de emergencia'}»` : '', op.cuentaEmergencia ? `cuenta «${op.cuentaEmergencia}»` : ''].filter(Boolean).join(', '), meta: `ahora ${financeMoney(typeof fondoEmergenciaTotal === 'function' ? fondoEmergenciaTotal() : (Number(financeProfile.emergency) || 0))}` };
                case 'movimiento': if (op.clase === 'traspaso') return { tipo: 'traspaso', texto: `${financeMoney(op.importe)}, ${op.concepto || 'sin concepto'}`, meta: `${fecha(op.fecha)}, ${financePro.accounts[op.cuenta]?.name || op.cuenta} a ${financePro.accounts[op.aCuenta]?.name || op.aCuenta}` };
                    if (op.clase === 'ahorro') return { tipo: op.type === 'income' ? 'vuelta de un ahorro' : 'ahorro', texto: `${financeMoney(op.importe)}, ${op.concepto || 'sin concepto'}`, meta: `${fecha(op.fecha)}, ${financePro.accounts[op.cuenta]?.name || op.cuenta}${op.emergencia ? ', fondo de emergencia' : ''}` };
                    if (op.clase === 'inversion') return { tipo: op.type === 'income' ? 'retirada de inversión' : 'aportación a inversión', texto: `${financeMoney(op.importe)}, ${op.concepto || 'sin concepto'}`, meta: `${fecha(op.fecha)}, ${financePro.accounts[op.cuenta]?.name || op.cuenta}${op.cuentaInversionNombre ? (op.type === 'income' ? ' desde ' : ' a ') + op.cuentaInversionNombre : ''}` };
                    return { tipo: op.type === 'income' ? 'nuevo ingreso' : 'nuevo gasto', texto: `${financeMoney(op.importe)}, ${op.concepto || 'sin concepto'}`, meta: `${fecha(op.fecha)}, ${financePro.accounts[op.cuenta]?.name || op.cuenta}${op.categoria ? ', ' + (financeProCategoryById(op.categoria)?.name || '').toLowerCase() : ', sin categoría'}` };
                case 'editar_movimiento': return { tipo: 'corregir movimiento', texto: `«${op.resumen}»`, meta: [op.tipoNuevo ? `pasa a ${String(op.tipoNuevo).replace('_', ' ')}${c.transferTo ? ' a ' + (financePro.accounts[c.transferTo]?.name || c.transferTo) : ''}${op.emergencia ? ', fondo de emergencia' : ''}` : '', c.category ? 'categoría ' + (financeProCategoryById(c.category)?.name || '').toLowerCase() : '', c.note ? `concepto «${c.note}»` : '', c.recibo ? `recibo «${String(c.recibo).replace(/^\d{10,}_/, '')}»` : '', c.amount ? financeMoney(c.amount) : '', c.date ? fecha(c.date) : '', c.account ? financePro.accounts[c.account]?.name : ''].filter(Boolean).join(', ') };
                case 'importar': {
                    const lineas = String(op.csv || '').split(/\r?\n/).filter(l => l.trim());
                    return { tipo: 'importar extracto', texto: `${lineas.length - 1} filas`, meta: op.cuenta ? financePro.accounts[op.cuenta]?.name || op.cuenta : 'última cuenta usada', detalle: lineas.slice(0, 6).join('\n') + (lineas.length > 6 ? '\n…' : '') };
                }
                case 'nota': return { tipo: 'nota', texto: `«${String(op.titulo || op.texto || '').slice(0, 80)}»`, meta: `nota del ${fecha(op.fecha) || 'día'}`, detalle: [op.titulo, op.texto].filter(Boolean).join('\n') };
                case 'dia': {
                    const nombres = ids => (ids || []).map(id => habits.find(h => h.id === id)?.texto).filter(Boolean).map(x => x.toLowerCase());
                    return { tipo: 'día', texto: [op.esfuerzo ? `esfuerzo ${op.esfuerzo}/5` : '', ...nombres(op.hechos).map(n => n + ' ✓'), ...nombres(op.noHechos).map(n => n + ' ✗')].filter(Boolean).join(', ') || 'sin cambios', meta: fecha(op.fecha) };
                }
                case 'cambiar': return { tipo: `cambiar ${op.coleccion}`, texto: op.resumen, meta: Object.keys(op.cambios || {}).join(', ') };
                case 'borrar': return { tipo: `borrar ${op.coleccion}`, texto: op.resumen, meta: 'se puede deshacer después' };
                case 'entrada_crear': {
                    const d = op.datos || {};
                    const nombre = ENTRADA_NOMBRE[op.entryType] || 'entrada';
                    const meta = op.entryType === 'travel' ? [d.startDate && fecha(d.startDate), d.endDate && '→ ' + fecha(d.endDate), d.companions && 'con ' + d.companions, d.expenses?.length ? `${d.expenses.length} gasto${d.expenses.length === 1 ? '' : 's'}` : '', ...reservasTexto(d)].filter(Boolean).join(', ')
                        : op.entryType === 'subscription' || op.entryType === 'fixed_expense' ? `${financeMoney(cobroDe(d).importe)}, ${cobroDe(d).cada === 1 ? `día ${d.renewalDay} de cada mes` : cobroCuando(d, true)}${d.proAccount ? ', ' + (financePro.accounts[d.proAccount]?.name || d.proAccount) : ''}${d.vigilar ? ', avisar si no llega' : ''}`
                        : op.entryType === 'goal' ? [d.goalType === 'numeric' ? `${d.currentValue ?? 0} de ${d.targetValue ?? '?'} ${d.unit || ''}`.trim() : '', { short: 'corto plazo', medium: 'medio plazo', long: 'largo plazo' }[d.term] || '', d.milestones?.length ? `${d.milestones.length} hitos` : ''].filter(Boolean).join(', ')
                        : op.entryType === 'birthday' ? fecha(d.birthDate)
                        : op.entryType === 'document' ? [d.docTipo, d.date ? 'caduca ' + fecha(d.date) : 'sin fecha', d.url ? 'con enlace' : ''].filter(Boolean).join(', ') : '';
                    return { tipo: `nuevo ${nombre}`.replace('nuevo suscripción', 'nueva suscripción'), texto: `«${d.title || ''}»`, meta, detalle: (op.entryType === 'travel' && detalleReservas(d)) || d.notes || (d.expenses?.length ? d.expenses.map(g => `${g.description}: ${financeMoney(g.amount)}`).join('\n') : '') };
                }
                case 'entrada_editar': {
                    const d = op.datos || {};
                    const nombre = ENTRADA_NOMBRE[op.entryType] || 'entrada';
                    return { tipo: d.active === false ? `baja de ${nombre}` : d.active === true ? `reactivar ${nombre}` : `cambio de ${nombre}`, texto: `«${op.resumen}»`, meta: [d.cobro ? `${financeMoney(cobroDe(d).importe)} ${cobroCuando(d, true)}` : '', d.amount ? financeMoney(d.amount) : '', d.renewalDay ? 'día ' + d.renewalDay : '', d.currentValue !== undefined ? `progreso ${d.currentValue}${d.targetValue !== undefined ? ' de ' + d.targetValue : ''}` : '', d.status || '', d.startDate ? fecha(d.startDate) : '', d.endDate ? '→ ' + fecha(d.endDate) : '', d.expenses ? 'gastos' : '', d.notes !== undefined ? 'notas' : '', ...(op.entryType === 'travel' ? reservasTexto(d, entries.find(x => x.id === op.id) || {}) : [])].filter(Boolean).join(', '), detalle: op.entryType === 'travel' ? detalleReservas(d, entries.find(x => x.id === op.id) || {}) : '' };
                }
                case 'deseo': return { tipo: op.accion === 'quitar' ? 'quitar deseo' : 'nuevo deseo', texto: `«${op.titulo}»`, meta: op.precio ? financeMoney(op.precio) : '' };
                case 'habito': return { tipo: op.accion === 'crear' ? 'nueva rutina' : op.activo ? 'reactivar rutina' : 'pausar rutina', texto: `«${op.texto}»`, meta: '' };
                case 'tarea_recurrente': {
                    const d = op.datos || {};
                    const dias = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
                    const cuando = d.frecuencia === 'semanal' ? 'cada ' + (d.diasSemana || []).map(n => dias[n]).join(', ') : d.frecuencia === 'mensual' ? `el día ${d.diaMes} de cada mes` : d.frecuencia === 'intervalo' ? `cada ${d.intervaloDias} días desde ${fecha(d.intervaloInicio)}` : 'todos los días';
                    return { tipo: op.accion === 'crear' ? 'nueva tarea recurrente' : op.activo ? 'reactivar recurrente' : 'pausar recurrente', texto: `«${d.texto || op.texto}»`, meta: op.accion === 'crear' ? cuando : '' };
                }
                case 'tarjetas': return { tipo: 'tarjetas de estudio', texto: `${(op.tarjetas || []).length} en «${op.mazo}»`, meta: '', detalle: (op.tarjetas || []).slice(0, 6).map(t => t.frente).join('\n') };
                case 'compra': return { tipo: 'lista de la compra', texto: (op.cosas || []).join(', '), meta: op.lista || '' };
                case 'receta': return { tipo: 'receta', texto: `«${op.nombre || ''}»`, meta: `${(op.ingredientes || []).length} ingredientes` };
                case 'ticket': return { tipo: 'ticket de la compra', texto: op.tienda || '', meta: [op.total ? financeMoney(Number(op.total)) : '', `${(op.lineas || []).length} productos`].filter(Boolean).join(', ') };
                case 'proyecto': return { tipo: 'proyecto', texto: op.accion === 'crear' ? op.titulo : op.accion === 'tareas' ? (op.tareas || []).join(', ') : op.tarea || op.fase || op.texto || '', meta: op.accion };
                case 'inversion': return { tipo: 'foto de inversión', texto: `${op.cuenta || 'cuenta'}, ${op.mes}`, meta: op.correo ? `cartera ${financeMoney(Number(op.correo.valor))}` : '' };
                case 'libro_inversion': return { tipo: 'recorrido de la inversión', texto: `${op.cuenta || 'cuenta'}${op.resumen ? `. ${op.resumen}` : ''}`, meta: { reemplazar: 'sustituye el recorrido entero', anadir: 'añade apuntes', quitar: 'quita apuntes' }[op.modo] || '' };
                case 'posicion': return { tipo: 'inversión', texto: `${op.cuenta || 'cuenta'}${op.activo?.nombre ? `, ${op.activo.nombre}` : ''}`, meta: op.operacion ? `${op.accion} de ${op.operacion.cantidad} a ${financeMoney(Number(op.operacion.precio))}` : op.accion };
                case 'presupuesto': return { tipo: 'presupuesto', texto: op.mes, meta: op.accion === 'poner' ? `${(op.cambios || []).length} casilla${(op.cambios || []).length === 1 ? '' : 's'}` : op.accion };
                case 'listas': return { tipo: 'listas de panorama', texto: op.resumen || op.accion, meta: '' };
                case 'objetivo': return { tipo: 'objetivo', texto: op.hito || (op.hitos || []).join(', ') || (op.actual ?? ''), meta: op.accion };
                case 'laboral': return { tipo: 'agenda laboral', texto: op.cita?.titulo || op.accion, meta: op.cita?.fecha ? fecha(op.cita.fecha) : '' };
                case 'carrera': return { tipo: 'agente de carrera', texto: op.oferta?.titulo || op.perfil?.nombre || op.informe?.titulo || op.accion, meta: op.oferta?.empresa || '' };
                case 'profe': return { tipo: 'profesorado', texto: op.titulo || op.accion, meta: op.fecha ? fecha(op.fecha) : '' };
                case 'test': return { tipo: 'test', texto: `«${op.titulo || ''}»`, meta: `${(op.preguntas || []).length} preguntas` };
                case 'enlace': return { tipo: 'nuevo enlace', texto: `«${op.titulo}»`, meta: [op.url.replace(/^https?:\/\//, '').slice(0, 60), op.categoryId ? (linkCategories.find(c => c.id === op.categoryId)?.name || '') : ''].filter(Boolean).join(', ') };
                case 'clase': return { tipo: op.accion === 'quitar' ? 'quitar clase' : 'nueva clase', texto: `«${op.texto}»`, meta: `${(STUDIES_DAYS.find(d => d.key === op.dia)?.label || op.dia).toLowerCase()}, ${op.hora}` };
                case 'estudio_crear': return { tipo: op.lista === 'exams' ? 'nuevo examen' : 'nuevo trabajo', texto: `«${op.item?.title || ''}», ${op.asignatura || findSubject(op.subjectId)?.name || ''}`, meta: [op.item?.date ? fecha(op.item.date) : 'sin fecha', op.item?.time || '', op.item?.weight ? `peso ${op.item.weight} %` : ''].filter(Boolean).join(', ') };
                case 'estudio_editar': return { tipo: op.lista === 'exams' ? 'cambio de examen' : 'cambio de trabajo', texto: `«${op.resumen}»`, meta: [c.grade !== undefined ? `nota ${c.grade}` : '', c.done === true ? 'marcar entregado' : c.done === false ? 'volver a pendiente' : '', c.date ? fecha(c.date) : '', c.time ? c.time : '', c.weight ? `peso ${c.weight} %` : '', c.title ? `título: «${c.title}»` : ''].filter(Boolean).join(', ') };
            }
            return { tipo: op.tipo, texto: '', meta: '' };
        }

        async function validarBandeja(ids) {
            const filas = bandejaPendiente.filter(f => ids.includes(f.id));
            if (!filas.length) return;
            try { for (const g of new Set(filas.map(f => GRUPO_DE_OP[f.op?.tipo]).filter(Boolean))) await cargarBajoDemanda(g); }
            catch (_) { showToast('Sin conexión no se puede validar esto todavía', true); return; }
            if (!filas.every(f => bandejaPendiente.includes(f))) return;
            filas.forEach(f => bandejaResueltas.add(f.id));
            let aplicadas = 0;
            filas.forEach(f => {
                const l = aplicarOpSegura(f.op || {}, 'ia_' + f.id);
                if (l) { registrarLineaConector(l, 'validado'); if (l.origen !== 'fallido') aplicadas++; }
            });
            bandejaPendiente = bandejaPendiente.filter(f => !ids.includes(f.id));
            invalidarCachesDerivadas();
            renderAllNavs();
            render();
            try {
                await saveData();
            } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); return; }
            // Ya está aplicado y en el historial: si el borrado falla, no se devuelve a la bandeja (validarlo otra vez lo
            // aplicaría dos veces); la próxima lectura ve que está en el historial y lo vuelve a intentar borrar.
            const { error: errDel } = await sb.from('conector_bandeja').delete().in('id', filas.map(f => f.id));
            if (errDel) console.error('Bandeja: no se pudieron borrar las validadas en el servidor', errDel);
            showToast(aplicadas === filas.length ? `${aplicadas} ${aplicadas === 1 ? 'cambio validado' : 'cambios validados'}` : `${aplicadas} de ${filas.length} aplicados. El resto no se ha podido, está en el historial.`, aplicadas < filas.length);
        }

        async function descartarBandeja(ids) {
            const filas = bandejaPendiente.filter(f => ids.includes(f.id));
            if (!filas.length) return;
            if (filas.length > 1 && !confirm(`¿Descartar ${filas.length} cambios? No se aplicará ninguno.`)) return;
            filas.forEach(f => bandejaResueltas.add(f.id));
            filas.forEach(f => {
                const d = describirOpSegura(f.op);
                registrarLineaConector({ id: 'ia_' + f.id, cuando: new Date().toISOString(), tipo: f.op?.tipo, resumen: `${d.tipo}: ${d.texto}`.replace(/: $/, '.'), deshacer: null }, 'descartado');
            });
            bandejaPendiente = bandejaPendiente.filter(f => !ids.includes(f.id));
            renderAllNavs();
            render();
            // Queda en el historial como descartado: si el borrado falla, la próxima lectura lo reconoce y lo vuelve a borrar.
            try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); return; }
            const { error: errDel } = await sb.from('conector_bandeja').delete().in('id', filas.map(f => f.id));
            if (errDel) console.error('Bandeja: no se pudieron borrar las descartadas en el servidor', errDel);
            showToast(filas.length === 1 ? 'Cambio descartado' : `${filas.length} cambios descartados`);
        }

        const validarGrupoBandeja = grupo => validarBandeja(bandejaPendiente.filter(f => apartadoDeOp(f.op || {}) === grupo).map(f => f.id));
        const descartarGrupoBandeja = grupo => descartarBandeja(bandejaPendiente.filter(f => apartadoDeOp(f.op || {}) === grupo).map(f => f.id));

        // Lo calcula la app (ritmo y patrones viven aquí) y lo deja guardado
        // para que el conector lo lea. Como mucho cada 3 h, y solo se guarda
        // si ha cambiado algo.
        function construirAnalisisIA() {
            const r = financeRitmoDatos();
            const veredictos = { contenido: 'va más contenido que de costumbre', normal: 'va en su ritmo de siempre', alto: 'este mes va por encima de lo habitual', muy: 'este mes está gastando bastante más de lo que es normal en él' };
            const nombreCat = id => id ? (financeProCategoryById(id)?.name || 'otros') : 'sin categoría';
            const limpio = t => String(t || '').replace(/<[^>]+>/g, '');
            const hallazgos = patronesHallazgos();
            return {
                ritmo: r.suficiente
                    ? { nivel: r.nivel, veredicto: veredictos[r.nivel], dia_del_mes: r.dia, llevas: financeMoney(r.llevas), normalHoy: financeMoney(r.hoyFranja.medio), proyeccion: financeMoney(r.proyeccion), mesNormal: financeMoney(r.totalNormal), meses_analizados: r.meses, categorias_que_se_desvian: r.categorias.map(c => ({ categoria: nombreCat(c.cat), llevas: financeMoney(c.ahora), normal_a_estas_alturas: financeMoney(c.normal) })), que_cuenta: 'gasto del día a día: sin suscripciones, gastos fijos, inversiones, coleccionables ni ajustes; lo devuelto resta' }
                    : { veredicto: 'todavía no hay meses suficientes para saber qué es normal en él', llevas: financeMoney(r.llevas) },
                patrones: hallazgos.map(h => limpio(h.frase)),
                avisos: avisosProximos(hallazgos).map(a => limpio(a.frase)),
                comprometido: (c => ({ mes: financeMonthKey(), total: financeMoney(c.total), detalle: [...c.cobros.map(x => ['cobro previsto', x]), ...c.programados.map(x => ['gasto programado', x]), ...c.planes.map(x => ['plan con precio', x])].map(([que, x]) => ({ que, nombre: x.texto, fecha: x.fecha, importe: financeMoney(x.importe) })) }))(mesComprometido()),
            };
        }

        let analisisIAUltimo = 0;
        async function actualizarAnalisisIA() {
            if (Date.now() - analisisIAUltimo < 3 * 3600e3) return;
            analisisIAUltimo = Date.now();
            try {
                const nuevo = construirAnalisisIA();
                const { actualizado, ...anterior } = analisisIA || {};
                if (JSON.stringify(anterior) === JSON.stringify(nuevo)) return;
                analisisIA = { actualizado: new Date().toISOString(), ...nuevo };
                await saveData();
            } catch (e) { console.error('Análisis para la IA:', e); }
        }

        const REGISTRO_ICONO = '<svg viewBox="0 0 100 100" fill="currentColor"><path d="M12 14h76v54H42L22 86V68H12z"/></svg>';
        const BANDEJA_ORDEN = ['planificador', 'estudios', 'finanzas', 'viajes', 'objetivos', 'notas', 'rutinas y esfuerzo', 'documentos', 'enlaces', 'cumpleaños', 'eventos', 'panorama', 'otros'];
        let bandejaHistorialAbierto = false;
        let bandejaBusqueda = '';

        function haceCuanto(iso) {
            const min = Math.round((Date.now() - new Date(iso)) / 60000);
            if (min < 1) return 'ahora';
            if (min < 60) return `hace ${min} min`;
            if (min < 1440) return `hace ${Math.round(min / 60)} h`;
            return financeDateLabelShort(isoLocal(new Date(iso)));
        }

        function renderBandejaItem(f) {
            const d = describirOpSegura(f.op);
            return `
                <article class="bandeja-item">
                    <div class="bandeja-item-cuerpo">
                        <div class="bandeja-item-tipo">${escapeHtml(d.tipo)}.</div>
                        <div class="bandeja-item-texto">${escapeHtml(d.texto)}</div>
                        <div class="bandeja-item-meta">${escapeHtml([d.meta, 'pedido ' + haceCuanto(f.creado)].filter(Boolean).join(', '))}</div>
                        ${d.detalle ? `<details class="bandeja-item-detalle"><summary>ver contenido.</summary><pre>${escapeHtml(d.detalle)}</pre></details>` : ''}
                    </div>
                    <div class="bandeja-item-acciones">
                        <button class="bandeja-btn bandeja-btn-validar" onclick="validarBandeja(['${f.id}'])">validar cambio.</button>
                        <button class="bandeja-btn bandeja-btn-descartar" onclick="descartarBandeja(['${f.id}'])">descartar.</button>
                    </div>
                </article>`;
        }

        function renderBandejaHistorial() {
            const q = stripAccents(bandejaBusqueda.trim().toLowerCase());
            const lista = bandejaHistorialAbierto
                ? registroConector.filter(l => !q || stripAccents(`${l.resumen} ${l.tipo} ${l.origen || ''}`.toLowerCase()).includes(q))
                : registroConector.slice(0, 5);
            const origen = { auto: 'automático', validado: 'validado', descartado: 'descartado', fallido: 'sin aplicar' };
            if (!lista.length) return `<div class="bandeja-vacia-linea">${q ? 'Nada coincide con esa búsqueda.' : 'Todavía no hay historial.'}</div>`;
            return lista.map(l => `
                <div class="bandeja-hist-fila ${l.deshecho ? 'deshecho' : ''} ${l.origen === 'descartado' ? 'descartado' : ''}">
                    <span class="bandeja-hist-cuando">${new Date(l.cuando).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' })} ${new Date(l.cuando).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}</span>
                    <span class="bandeja-hist-texto">${escapeHtml(l.resumen)}</span>
                    <span class="bandeja-hist-origen">${l.deshecho ? 'deshecho' : origen[l.origen] || 'aplicado'}.</span>
                    ${!l.deshecho && l.deshacer ? `<button class="bandeja-hist-deshacer" onclick="deshacerConector('${l.id}')">deshacer.</button>` : '<span></span>'}
                </div>`).join('');
        }

        // Cuántos enlaces de conector tiene el usuario: null sin consultar,
        // 'cargando' mientras se pide. Con 0, Bandeja explica cómo conectar.
        let conectoresActivos = null;
        async function cargarEstadoConector() {
            conectoresActivos = 'cargando';
            const { count, error } = await sb.from('conector_tokens').select('token_hash', { count: 'exact', head: true });
            conectoresActivos = error ? null : (count || 0);
            if (!error) refrescarBandeja();
        }

        function renderBandejaComoConectar() {
            return `
                <section class="bandeja-conectar">
                    <div class="bandeja-conectar-titulo">conecta claude o chatgpt.</div>
                    <p>Todavía no has conectado ninguna IA. Con el conector, le hablas a Claude o a ChatGPT como siempre y ellos leen y apuntan en tu Bitácora. Usa tu propia cuenta de Claude o ChatGPT; no tienes que pagar nada más.</p>
                    <div class="bandeja-conectar-ejemplos">
                        <span>«¿qué tengo esta semana?»</span>
                        <span>«apunta el examen de estadística el jueves 12»</span>
                        <span>«lee este ticket y añade el gasto»</span>
                        <span>«¿cuánto llevo gastado en comida este mes?»</span>
                        <span>«añade la peli que vi ayer a ocio»</span>
                    </div>
                    <ol class="bandeja-conectar-pasos">
                        <li>Crea tu enlace personal con uno de los botones de abajo.</li>
                        <li>Pégalo en Claude (Ajustes → Conectores) o en ChatGPT (Aplicaciones y conectores). Te lo explicamos paso a paso al crearlo.</li>
                        <li>Pide lo que quieras. Casi todo se apunta solo y se puede deshacer en el historial; el dinero, las inversiones y todo lo que quite algo esperan aquí a que lo valides.</li>
                    </ol>
                    <div class="bandeja-globales">
                        <button class="bandeja-btn bandeja-btn-validar" onclick="crearConector('claude').then(() => cargarEstadoConector())">+ conectar Claude.</button>
                        <button class="bandeja-btn bandeja-btn-descartar" onclick="crearConector('chatgpt').then(() => cargarEstadoConector())">+ conectar ChatGPT.</button>
                    </div>
                </section>`;
        }

        function renderBandeja() {
            if (conectoresActivos === null) setTimeout(cargarEstadoConector, 0);
            const n = bandejaPendiente.length;
            const grupos = {};
            bandejaPendiente.forEach(f => { const g = apartadoDeOp(f.op || {}); (grupos[g] = grupos[g] || []).push(f); });
            const orden = Object.keys(grupos).sort((a, b) => BANDEJA_ORDEN.indexOf(a) - BANDEJA_ORDEN.indexOf(b));
            return `
            <div class="bandeja">
                <header class="bandeja-cabecera">
                    <div>
                        <div class="bandeja-titulo">bandeja ia.</div>
                        <div class="bandeja-sub">Lo que Claude o ChatGPT han dejado para que lo valides. Lo que espera aquí no toca nada hasta entonces; el resto ya se ha aplicado y está en el historial.</div>
                    </div>
                    <div class="bandeja-contador ${n ? 'activo' : ''}"><b>${n}</b><span>${n === 1 ? 'pendiente.' : 'pendientes.'}</span></div>
                </header>
                ${renderCaducidadConector()}
                ${conectoresActivos === 0 && !n ? renderBandejaComoConectar() : ''}
                ${n > 1 ? `
                <div class="bandeja-globales">
                    <button class="bandeja-btn bandeja-btn-validar" onclick="validarBandeja(bandejaPendiente.map(f => f.id))">validar todo (${n}).</button>
                    <button class="bandeja-btn bandeja-btn-descartar" onclick="descartarBandeja(bandejaPendiente.map(f => f.id))">descartar todo.</button>
                </div>` : ''}
                ${conectoresActivos === 0 && !n ? '' : n ? orden.map(g => `
                    <section class="bandeja-grupo">
                        <div class="bandeja-grupo-cab">
                            <span class="bandeja-grupo-nombre">${escapeHtml(g)}.</span>
                            <span class="bandeja-grupo-n">${grupos[g].length}</span>
                            ${grupos[g].length > 1 ? `<button class="bandeja-grupo-btn" onclick="validarGrupoBandeja('${g}')">validar los ${grupos[g].length}.</button><button class="bandeja-grupo-btn" onclick="descartarGrupoBandeja('${g}')">descartar.</button>` : ''}
                        </div>
                        ${grupos[g].map(renderBandejaItem).join('')}
                    </section>`).join('') : `
                    <div class="bandeja-vacia">
                        <div class="bandeja-vacia-titulo">nada pendiente.</div>
                        <div class="bandeja-vacia-sub">Cuando la IA apunte o corrija dinero, toque tus inversiones o quiera quitar algo, aparecerá aquí para que lo valides. Lo demás se aplica solo y queda en el historial.</div>
                    </div>`}
                <section class="bandeja-historial">
                    <div class="bandeja-hist-cab">
                        <span class="bandeja-grupo-nombre">historial.</span>
                        <button class="bandeja-grupo-btn" onclick="toggleHistorialBandeja()">${bandejaHistorialAbierto ? 'ver solo los últimos 5.' : `ver todo el historial${registroConector.length > 5 ? ` (${registroConector.length})` : ''}.`}</button>
                    </div>
                    ${bandejaHistorialAbierto ? `<input class="modal-input bandeja-buscar" type="search" placeholder="Buscar en el historial…" value="${escapeHtml(bandejaBusqueda)}" oninput="setBusquedaBandeja(this.value)">` : ''}
                    <div id="bandeja-historial-lista">${renderBandejaHistorial()}</div>
                </section>
            </div>`;
        }

        function refrescarBandeja() {
            if (currentView === 'bandeja') render();
        }

        function toggleHistorialBandeja() {
            bandejaHistorialAbierto = !bandejaHistorialAbierto;
            if (!bandejaHistorialAbierto) bandejaBusqueda = '';
            render();
            if (bandejaHistorialAbierto) setTimeout(() => document.querySelector('.bandeja-buscar')?.focus(), 0);
        }

        function setBusquedaBandeja(valor) {
            bandejaBusqueda = valor;
            const el = document.getElementById('bandeja-historial-lista');
            if (el) el.innerHTML = renderBandejaHistorial();
        }

        // Permisos de cada conexión (supabase/sql/conector_permisos.sql); el
        // servidor los comprueba en cada herramienta.
        const CONECTOR_PERMISOS = [
            ['leer', 'leer.', 'consultar tu agenda y tus apartados'],
            ['anadir', 'añadir.', 'crear cosas nuevas'],
            ['editar', 'editar y borrar.', 'cambiar lo que ya existe; lo que se quita espera en la bandeja'],
            ['dinero', 'dinero.', 'ver y apuntar finanzas; los movimientos y las inversiones esperan en la bandeja, los presupuestos se aplican solos'],
        ];
        const CONECTOR_ESPECIALES = ['siri', 'correo', 'bibliotec'];
        let conectoresAjustes = [];

        async function cargarConectoresAjustes() {
            const body = cuerpoAjustes('settings-conector-body');
            if (!body) return;
            // Todas las columnas: permisos y caduca pueden no estar todavía si falta algún SQL.
            const { data, error } = await sb.from('conector_tokens').select('*').order('creado');
            if (error) { body.innerHTML = 'No se ha podido cargar.'; return; }
            conectoresAjustes = (data || []).filter(t => !CONECTOR_ESPECIALES.includes(t.nombre));
            guardarCaducidadConector(conectoresAjustes);
            const fecha = iso => iso ? new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
            body.innerHTML = `
                <div style="line-height:1.5;margin-bottom:12px">Conecta Bitácora a Claude o a ChatGPT para preguntarle por tu agenda, tus gastos o cualquier apartado, y pedirle que apunte cosas (un evento a partir de una entrada, un gasto a partir de un ticket...). Usa tu propia suscripción de Claude o ChatGPT. Cada conexión tiene sus permisos: lo que no le dejes hacer, ni se le ofrece. Un enlace dura un año; antes de que acabe te avisamos y se renueva con un botón, sin volver a pegarlo.</div>
                ${conectoresAjustes.map(t => {
                    const permisos = Array.isArray(t.permisos) ? t.permisos : CONECTOR_PERMISOS.map(p => p[0]);
                    const lectura = !permisos.includes('anadir') && !permisos.includes('editar');
                    const dias = conectorDias(t.caduca);
                    return `
                    <div class="conector-fila conector-fila-permisos">
                        <div class="conector-fila-cab">
                            <div><b>${escapeHtml(t.nombre)}.</b>${lectura ? '<small>solo lectura: consulta, pero no puede apuntar, cambiar ni borrar nada</small>' : ''}<small>creado el ${fecha(t.creado)}${t.ultimo_uso ? `, usado por última vez el ${fecha(t.ultimo_uso)}` : ', sin usar todavía'}</small>${t.caduca ? `<small class="${dias <= CONECTOR_AVISO_DIAS ? 'conector-caduca' : ''}">${dias <= 0 ? 'caducado: ahora mismo no funciona' : `caduca el ${fecha(t.caduca)}`}</small>` : ''}</div>
                            <div class="conector-fila-acciones">
                                ${t.caduca && dias <= CONECTOR_AVISO_DIAS ? `<button class="finance-oneoff-btn" onclick="renovarConector('${jsAttr(t.token_hash)}')">renovar un año.</button>` : ''}
                                ${Array.isArray(t.permisos) ? `<button class="finance-oneoff-btn" onclick="renombrarConector('${jsAttr(t.token_hash)}')">renombrar.</button>` : ''}
                                <button class="finance-oneoff-btn" onclick="revocarConector('${jsAttr(t.token_hash)}')">revocar.</button>
                            </div>
                        </div>
                        ${Array.isArray(t.permisos) ? `<div class="conector-permisos">${CONECTOR_PERMISOS.map(([k, txt, ayuda]) => `
                            <button class="conector-permiso ${permisos.includes(k) ? 'on' : ''}" aria-pressed="${permisos.includes(k)}" title="${escapeHtml(ayuda)}" onclick="cambiarPermisoConector('${jsAttr(t.token_hash)}', '${k}')">${txt}</button>`).join('')}
                        </div>` : ''}
                    </div>`;
                }).join('')}
                <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
                    <button class="btn-secondary" style="width:auto" onclick="crearConector('claude')">+ enlace para Claude</button>
                    <button class="btn-secondary" style="width:auto" onclick="crearConector('chatgpt')">+ enlace para ChatGPT</button>
                    <button class="btn-secondary" style="width:auto" onclick="crearConector('solo lectura')">+ enlace de solo lectura</button>
                </div>`;
        }

        // Los enlaces caducan al año (supabase/sql/conector_caducidad.sql). La fecha se mira como mucho una vez al día y se
        // guarda en el dispositivo, para avisar en Panorama y en la bandeja sin otra consulta al abrir.
        const CONECTOR_AVISO_DIAS = 30;
        const conectorDias = caduca => caduca ? Math.ceil((new Date(caduca) - Date.now()) / 86400000) : Infinity;
        const claveCaducidadConector = () => 'bitacora-conector-caduca-' + (copiaUid || '');
        function guardarCaducidadConector(tokens) {
            const lista = tokens.filter(t => t.caduca).map(t => ({ hash: t.token_hash, nombre: t.nombre, caduca: t.caduca }));
            try { localStorage.setItem(claveCaducidadConector(), JSON.stringify({ dia: todayISO(), lista })); } catch (_) {}
        }
        function conectoresPorCaducar() {
            try { return (JSON.parse(localStorage.getItem(claveCaducidadConector()) || '{}').lista || []).filter(t => conectorDias(t.caduca) <= CONECTOR_AVISO_DIAS); } catch (_) { return []; }
        }
        async function revisarCaducidadConector() {
            try { if (JSON.parse(localStorage.getItem(claveCaducidadConector()) || '{}').dia === todayISO()) return; } catch (_) {}
            const { data, error } = await sb.from('conector_tokens').select('*');
            if (error || !copiaUid) return;
            guardarCaducidadConector((data || []).filter(t => !CONECTOR_ESPECIALES.includes(t.nombre)));
            if (conectoresPorCaducar().length && (currentView === 'bandeja' || currentView === 'home')) repintarTrasModal();
        }
        async function renovarConector(hash) {
            const { data, error } = await sb.rpc('renovar_conector', { p_hash: hash });
            if (error || !data) { console.error(error); showToast('No se pudo renovar', true); return; }
            showToast('Renovado: vale hasta el ' + new Date(data).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }));
            try { localStorage.removeItem(claveCaducidadConector()); } catch (_) {}
            await revisarCaducidadConector();
            cargarConectoresAjustes();
            refrescarBandeja();
        }
        const textoCaducaConector = t => { const d = conectorDias(t.caduca); return `El enlace «${escapeHtml(t.nombre)}» de tu ia ${d <= 0 ? 'ha caducado' : d === 1 ? 'caduca mañana' : `caduca en ${d} días`}`; };
        const renderCaducidadConector = () => conectoresPorCaducar().map(t => `
            <div class="bandeja-caduca"><span>${textoCaducaConector(t)}. Al renovarlo sigue siendo el mismo: no hay que volver a pegarlo.</span>
                <button class="bandeja-btn bandeja-btn-descartar" onclick="renovarConector('${jsAttr(t.hash)}')">renovar un año.</button></div>`).join('');

        async function cambiarPermisoConector(hash, permiso) {
            const t = conectoresAjustes.find(x => x.token_hash === hash);
            if (!t || !Array.isArray(t.permisos)) return;
            const permisos = t.permisos.includes(permiso) ? t.permisos.filter(p => p !== permiso) : [...t.permisos, permiso];
            if (!permisos.length) { showToast('Deja al menos un permiso, o revoca la conexión'); return; }
            const { error } = await sb.from('conector_tokens').update({ permisos }).eq('token_hash', hash);
            if (error) { console.error(error); showToast('No se pudo cambiar el permiso', true); return; }
            cargarConectoresAjustes();
        }

        async function renombrarConector(hash) {
            const t = conectoresAjustes.find(x => x.token_hash === hash);
            if (!t) return;
            const nombre = (prompt('Nombre de la conexión', t.nombre) || '').trim().slice(0, 60);
            if (!nombre || nombre === t.nombre) return;
            if (CONECTOR_ESPECIALES.includes(nombre.toLowerCase())) { showToast('Ese nombre está reservado', true); return; }
            const { error } = await sb.from('conector_tokens').update({ nombre }).eq('token_hash', hash);
            if (error) { console.error(error); showToast('No se pudo renombrar', true); return; }
            cargarConectoresAjustes();
        }

        async function crearConector(nombre) {
            const { data: { user } } = await sb.auth.getUser();
            if (!user) return;
            const bytes = crypto.getRandomValues(new Uint8Array(32));
            const token = [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
            const hashBuf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
            const token_hash = [...new Uint8Array(hashBuf)].map(b => b.toString(16).padStart(2, '0')).join('');
            const lectura = nombre === 'solo lectura';
            const { error } = await sb.from('conector_tokens').insert({ token_hash, user_id: user.id, nombre, ...(lectura ? { permisos: ['leer', 'dinero'] } : {}) });
            if (error) { console.error(error); showToast('No se pudo crear el enlace', true); return; }
            const url = CONECTOR_URL + token;
            const pasosClaude = `<li>En claude.ai (o la app de escritorio): <b>Ajustes → Conectores → Añadir conector personalizado</b>.</li><li>Ponle de nombre <b>Bitácora</b> y pega el enlace como URL del servidor. Sin OAuth.</li><li>En un chat, activa Bitácora en el menú de herramientas y pregunta: «¿qué tengo esta semana?».</li><li>Una vez añadido en la web, también funciona en la app del móvil.</li>`;
            const pasosChatgpt = `<li>En chatgpt.com: <b>Ajustes → Aplicaciones y conectores → Avanzado</b> y activa el <b>modo desarrollador</b>.</li><li>Vuelve a <b>Aplicaciones y conectores → Crear</b>, ponle de nombre <b>Bitácora</b>, pega el enlace como URL y elige «Sin autenticación».</li><li>En un chat, elige Bitácora en el menú «+» y pregunta: «¿cómo van mis gastos?».</li>`;
            showModal(`
                <div class="modal-title">${lectura ? 'enlace de solo lectura' : `enlace para ${nombre === 'claude' ? 'Claude' : 'ChatGPT'}`}.</div>
                <div class="finance-modal-note" style="margin-bottom:10px">Es tu llave personal: quien lo tenga puede ${lectura ? 'leer tu Bitácora, también tus finanzas, pero no apuntar, cambiar ni borrar nada' : 'leer y escribir en tu Bitácora'}. Solo se enseña ahora; si lo pierdes, crea otro y revoca este. Dura un año y te avisamos antes. En Ajustes, conexiones, puedes quitarle permisos (por ejemplo, el dinero).</div>
                <div class="conector-url"><code>${escapeHtml(url)}</code></div>
                <button class="btn-modal-primary" style="margin:10px 0 16px" onclick="navigator.clipboard.writeText('${url}').then(() => showToast('Enlace copiado'))">copiar enlace.</button>
                ${lectura ? `<b>en claude.</b><ol class="conector-pasos">${pasosClaude}</ol><b>en chatgpt.</b><ol class="conector-pasos">${pasosChatgpt}</ol>` : `<ol class="conector-pasos">${nombre === 'claude' ? pasosClaude : pasosChatgpt}</ol>`}
            `);
            cargarConectoresAjustes();
        }

        async function revocarConector(hash) {
            if (!confirm('¿Revocar este enlace? Claude o ChatGPT dejarán de poder acceder con él.')) return;
            const { error } = await sb.from('conector_tokens').delete().eq('token_hash', hash);
            if (error) { showToast('No se pudo revocar', true); return; }
            showToast('Enlace revocado');
            cargarConectoresAjustes();
        }

