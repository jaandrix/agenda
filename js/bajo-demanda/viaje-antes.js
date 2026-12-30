// ============================================================
//  ANTES DE IRTE. Desde la ficha de un viaje: lo que ya tienes apuntado para esas fechas, reunido y con enlace a cada
//  cosa. Es una lista, no un plan: nada cambia si no se pulsa su botón, y lo que cambia se puede deshacer.
// ============================================================
let irteViajeId = null, irteFunciones = [], irteAbiertos = new Set();

const irteDia = iso => fechaEs(iso, { weekday: 'short', day: 'numeric', month: 'short' }).replace(/[,.]/g, '');
const irteCorto = iso => fechaEs(iso, { day: 'numeric', month: 'short' }).replace('.', '');
const irteHora = (ini, fin) => ini ? (fin ? ` de ${ini} a ${fin}` : ` a las ${ini}`) : '';
// «lun 12 a las 9:00, mié 14 a las 9:00 y 3 más.»
function irteDias(veces) {
    const l = veces.slice(0, 3).map(v => irteDia(v.dia) + irteHora(v.ini, v.fin));
    const mas = veces.length - l.length;
    return mas ? `${l.join(', ')} y ${mas} más` : l.join(', ');
}

// Los grupos de lo que hay entre las fechas del viaje; con el viaje empezado, desde hoy. Cada línea:
// { titulo, meta, abrir, acciones: [[texto, función]] }.
function irteGrupos(t) {
    const hoy = todayISO(), sale = t.startDate, vuelve = t.endDate || t.startDate, desde = sale > hoy ? sale : hoy;
    const dias = [];
    for (let d = desde; d <= vuelve && dias.length < 400; d = servMasDias(d, 1)) dias.push(d);
    const dentro = f => !!f && f >= desde && f <= vuelve;
    const bordes = f => f === sale ? ', el día que sales' : f === vuelve ? ', el día que vuelves' : '';
    const grupos = [], poner = (id, titulo, lineas, nota) => { if (lineas.length) grupos.push({ id, titulo, lineas, nota }); };

    const prep = viajePreparativos(t);
    if (prep.total > prep.hechos) poner('preparar', 'por preparar.', [{ titulo: `${prep.total - prep.hechos} ${prep.total - prep.hechos === 1 ? 'cosa' : 'cosas'} sin marcar en las listas del viaje`, abrir: () => irAViajeListas() }]);
    poner('documentos', 'documentos que caducan antes de que vuelvas.', entries.filter(e => e.type === 'document' && e.date && e.date <= vuelve).sort((a, b) => a.date.localeCompare(b.date))
        .map(e => ({ titulo: e.title || 'documento', meta: e.date < hoy ? `caducó el ${irteCorto(e.date)} de ${e.date.slice(0, 4)}` : `caduca el ${irteDia(e.date)}`, abrir: () => openEntryDetail(e.id) })));

    const eventos = new Map(), trabajo = new Map(), clases = new Map();
    const sumar = (mapa, clave, dato, vez) => { if (!mapa.has(clave)) mapa.set(clave, { ...dato, veces: [] }); mapa.get(clave).veces.push(vez); };
    dias.forEach(d => {
        getDayAllEntries(d).forEach(e => {
            const id = String(e.id);
            if (e._recurringPayment || e._tarea || e.linkedItemId || id === t.id || id.startsWith('srv_') || isCalendarLogEntry(e) || !['event', 'birthday', 'travel'].includes(e.type)) return;
            const titulo = e.type === 'birthday' ? `cumpleaños de ${e.title}` : e.type === 'travel' ? `otro viaje: ${e.title || e.destination || 'sin título'}` : e.title || 'sin título';
            sumar(eventos, e._serie || id, { titulo, id }, { dia: d, ini: e.time, fin: e.endTime });
        });
        if (!laboralEnPrincipal()) citasLaborales(d).forEach(c => sumar(eventos, c.id, { titulo: c.titulo || 'cita de trabajo', id: c.id }, { dia: d, ini: c.ini, fin: c.fin }));
        const conHorario = horarioLaboralDefinido(), h = conHorario ? horarioLaboralDia(d) : null, laborable = ![0, 6].includes(servDia(d).getDay());
        if (conHorario ? h : laborable) entries.filter(e => e.type === 'work' && e.startDate && e.startDate <= d && (!e.endDate || e.endDate >= d))
            .forEach(e => sumar(trabajo, e.id, { titulo: e.company || e.title || 'trabajo', id: e.id, conHorario }, { dia: d, ini: h?.ini, fin: h?.fin, festivo: !!festivoDe(d) }));
        diaClases(d).forEach(c => sumar(clases, `${c.doy ? 1 : 0}|${c.titulo}`, { titulo: c.titulo, doy: c.doy }, { dia: d, ini: c.ini, fin: c.fin }));
    });

    const abrirAsignatura = s => () => openSubjectDetail(s.id);
    const entregas = asignaturasEnCurso().flatMap(s => [
        ...(s.exams || []).filter(x => dentro(x.date) && (x.grade === '' || x.grade == null)).map(x => ({ x, s, tipo: 'examen' })),
        ...(s.assignments || []).filter(x => dentro(x.date) && !x.done && (x.grade === '' || x.grade == null)).map(x => ({ x, s, tipo: 'entrega' })),
    ]).sort((a, b) => (a.x.date + (a.x.time || '')).localeCompare(b.x.date + (b.x.time || '')));
    poner('entregas', 'exámenes y entregas.', entregas.map(({ x, s, tipo }) => ({ titulo: `${tipo}: ${x.title || 'sin título'}`, meta: `${s.name}, ${irteDia(x.date)}${irteHora(x.time)}${bordes(x.date)}`, abrir: abrirAsignatura(s) })));
    poner('eventos', 'en el calendario.', [...eventos.values()].map(e => ({ titulo: e.titulo, meta: irteDias(e.veces) + (e.veces.length === 1 ? bordes(e.veces[0].dia) : ''), abrir: () => openEntryDetail(e.id) })), 'Puede que algo de aquí sea del propio viaje.');
    poner('clases', 'clases.', [...clases.values()].map(c => ({ titulo: c.titulo, meta: `${c.veces.length} ${c.veces.length === 1 ? 'clase' : 'clases'}${c.doy ? ' que das' : ''}: ${irteDias(c.veces)}`, abrir: () => irteIr(c.doy ? 'profesorado' : 'studies') })));
    poner('trabajo', 'trabajo.', [...trabajo.values()].map(w => {
        const fest = w.veces.filter(v => v.festivo).length;
        return { titulo: w.titulo, meta: `${w.veces.length} ${w.veces.length === 1 ? 'día' : 'días'}${w.conHorario ? ' de tu horario' : ' entre semana (sin horario puesto)'}${fest ? `, ${fest} en festivo` : ''}: ${irteDias(w.veces)}`, abrir: () => irteIr('work') };
    }));

    const antes = servMasDias(sale, -1) >= currentPlannerDayKey() ? servMasDias(sale, -1) : null, despues = servMasDias(vuelve, 1);
    const tareas = Object.keys(dayPlanner?.days || {}).filter(dentro).sort().flatMap(k => (dayPlanner.days[k] || []).filter(x => !x.done && !x.linkedAssignmentId).map(x => ({ x, k })));
    poner('tareas', 'tareas.', tareas.map(({ x, k }) => ({
        titulo: x.title || 'tarea', meta: irteDia(k) + irteHora(x.time) + (x.fechaLimite ? `, límite el ${irteDia(x.fechaLimite)}` : ''),
        abrir: () => openAddPlannerItem(x.id, Math.round((servDia(k) - servDia(currentPlannerDayKey())) / 864e5)),
        acciones: [...(antes ? [[`pasar al ${irteDia(antes)}, antes de salir`, () => irteMoverTarea(x.id, k, antes)]] : []), [`pasar al ${irteDia(despues)}, a la vuelta`, () => irteMoverTarea(x.id, k, despues)]],
    })));

    const pausable = (x, titulo, toca, abrir) => {
        const p = (x.pausas || []).find(y => y.viaje === t.id && y.hasta);
        const veces = dias.filter(d => !enPausa(x, d) && toca(d));
        if (!p && !veces.length) return null;
        return { titulo, meta: p ? `en pausa del ${irteCorto(p.desde)} al ${irteCorto(p.hasta)}` : `${veces.length} ${veces.length === 1 ? 'día' : 'días'}`, abrir,
            acciones: [p ? ['quitar la pausa', () => irtePausa(x, false)] : ['parar esos días', () => irtePausa(x, true)]] };
    };
    poner('rutinas', 'rutinas.', habits.filter(h => h.activo !== false).map(h => pausable(h, h.texto || 'rutina', d => rutinaToca(h, d), () => openRutina(h.id))).filter(Boolean), 'Pararlas no rompe la racha, y vuelven solas al acabar el viaje.');
    poner('recurrentes', 'tareas que se repiten.', recurringTasks.filter(r => r.activo).map(r => pausable(r, r.texto || 'tarea', d => recurrenteTocaFecha(r, d), () => openManageRecurringTasks())).filter(Boolean));

    const cifra = n => blurFinances ? '' : `, ${financeMoney(n)}`;
    poner('cobros', 'cobros previstos.', [
        ...cobrosEntre(desde, vuelve).map(c => ({ f: c.fecha, titulo: c.e.title || 'cargo', meta: irteDia(c.fecha) + cifra(c.importe), abrir: () => openEntryDetail(c.e.id) })),
        ...(financePro?.programados || []).filter(p => dentro(p.date)).map(p => ({ f: p.date, titulo: p.note || 'gasto programado', meta: irteDia(p.date) + cifra(Number(p.amount) || 0), abrir: () => openFinanceProProgramadosModal() })),
    ].sort((a, b) => a.f.localeCompare(b.f)));

    const plan = listaCompra?.plan || {};
    poner('platos', 'platos planificados.', dias.flatMap(d => (plan[d] || []).map(p => ({ titulo: p.nombre || 'plato', meta: `${p.momento ? p.momento + ', ' : ''}${irteDia(d)}${bordes(d)}`, abrir: () => openPlato(d, p.id), acciones: [['quitar', () => irteQuitarPlato(d, p.id)]] }))), 'Al quitar un plato, lo que ya pasaste a la lista de la compra se queda en la lista.');

    const llega = p => p.estado !== 'entregado' && (!p.fechaEstimada || p.fechaEstimada <= vuelve);
    poner('envios', 'envíos por llegar.', pedidos.filter(llega).sort((a, b) => (a.fechaEstimada || '9999').localeCompare(b.fechaEstimada || '9999')).map(p => ({
        titulo: p.nombre || p.titulo || p.tienda || 'pedido', meta: !p.fechaEstimada ? 'sin fecha estimada' : p.fechaEstimada < hoy ? `debía llegar el ${irteDia(p.fechaEstimada)}` : `llega el ${irteDia(p.fechaEstimada)}${p.fechaEstimada < desde ? ', antes de salir' : ''}`,
        abrir: () => cargarBajoDemanda('envios').then(() => openPedido(p.id), () => showToast('No se pudo abrir. Inténtalo otra vez.', true)),
    })));
    return grupos;
}

const IRTE_VER = 6;
function renderAntesDeIrte() {
    const t = getTrip(irteViajeId);
    if (!t) return '<p class="cabe-linea">Este viaje ya no está.</p>';
    irteFunciones = [];
    const boton = fn => irteFunciones.push(fn) - 1;
    const grupos = irteGrupos(t);
    if (!grupos.length) return '<p class="irte-nada">No tienes nada apuntado para esas fechas.</p>';
    return grupos.map(g => {
        const ver = irteAbiertos.has(g.id) ? g.lineas : g.lineas.slice(0, IRTE_VER);
        return `<section class="irte-grupo"><h3>${escapeHtml(g.titulo)}${g.lineas.length > 1 ? ` <span>${g.lineas.length}</span>` : ''}</h3>
            ${ver.map(l => `<div class="irte-fila">
                <button type="button" class="irte-linea" onclick="irteFunciones[${boton(l.abrir)}]()"><b>${escapeHtml(l.titulo)}</b>${l.meta ? `<small>${escapeHtml(l.meta)}.</small>` : ''}</button>
                ${l.acciones ? `<div class="irte-acciones">${l.acciones.map(([texto, fn]) => `<button type="button" class="pl-enlace" aria-label="${escapeHtml(`${texto}: ${l.titulo}`)}" onclick="irteFunciones[${boton(fn)}]()">${escapeHtml(texto)}.</button>`).join('')}</div>` : ''}
            </div>`).join('')}
            ${ver.length < g.lineas.length ? `<button type="button" class="pl-enlace irte-mas" onclick="irteAbiertos.add('${g.id}');irteRepintar()">ver ${g.lineas.length - ver.length} más.</button>` : ''}
            ${g.nota ? `<p class="irte-nota">${escapeHtml(g.nota)}</p>` : ''}</section>`;
    }).join('');
}

function openAntesDeIrte(id) {
    const t = getTrip(id);
    if (!t?.startDate) return;
    irteViajeId = id;
    irteAbiertos = new Set();
    resetDayPlannerIfNeeded();
    openSheet({ mode: 'detalle', content: `
        <div class="modal-title">antes de irte.</div>
        <p class="cabe-linea">${escapeHtml(t.title || t.destination || 'viaje')}, ${escapeHtml(formatTravelRange(t.startDate, t.endDate))}. Esto es lo que ya tienes apuntado para esos días. Nada se mueve solo.</p>
        <div id="irte-cuerpo">${renderAntesDeIrte()}</div>` });
}
function irteRepintar() {
    const c = document.getElementById('irte-cuerpo');
    if (!c) return;
    c.innerHTML = renderAntesDeIrte();
    // El botón pulsado ya no existe: sin esto, con teclado se perdía el sitio.
    const hoja = c.closest('.modal-sheet');
    if (hoja && !hoja.contains(document.activeElement)) { hoja.tabIndex = -1; hoja.focus({ preventScroll: true }); }
}

function irteIr(vista) { closeModal(); switchView(vista); }
function irAViajeListas() { closeModal(); tripManagerTab = 'listas'; if (window._openTripId === irteViajeId && currentView === 'travels') render(); else switchView('travels', () => { window._openTripId = irteViajeId; render(); }); }

async function irteGuardar(mensaje, deshacer) {
    irteRepintar();
    repintarTrasModal();
    if (deshacer) showToastConDeshacer(mensaje, () => { deshacer(); irteGuardar('Deshecho.'); }); else showToast(mensaje);
    try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
}

function irteMoverTarea(id, de, a) {
    const x = (dayPlanner.days[de] || []).find(y => y.id === id);
    if (!x) return irteRepintar();
    const { arrastrado, fechaPrevista } = x;
    const pasar = (origen, destino) => {
        const l = dayPlanner.days[origen] || [], i = l.findIndex(y => y.id === id);
        if (i < 0) return null;
        const [tarea] = l.splice(i, 1);
        (dayPlanner.days[destino] = dayPlanner.days[destino] || []).push(tarea);
        return tarea;
    };
    // Moverla a mano es una decisión nueva: deja de contar como arrastrada.
    const movida = pasar(de, a);
    delete movida.fechaPrevista;
    movida.arrastrado = false;
    irteGuardar(`Tarea al ${irteDia(a)}.`, () => { const y = pasar(a, de); if (y) { y.arrastrado = arrastrado; if (fechaPrevista) y.fechaPrevista = fechaPrevista; } });
}

// `viaje` distingue esta pausa de la semana de mínimos, que tiene su aviso y su «terminar» aparte.
function irtePausa(x, parar) {
    const t = getTrip(irteViajeId), previas = x.pausas;
    const otras = (previas || []).filter(p => p.viaje !== t.id);
    const nuevas = parar ? [...otras, { id: 'pausa_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), viaje: t.id, desde: t.startDate > rutinaHoy() ? t.startDate : rutinaHoy(), hasta: t.endDate || t.startDate }] : otras;
    const dejar = l => { if (l?.length) x.pausas = l; else delete x.pausas; };
    dejar(nuevas);
    irteGuardar(parar ? 'Parada durante el viaje.' : 'Sin pausa.', () => dejar(previas));
}

function irteQuitarPlato(dia, id) {
    const plan = datosCompra().plan, p = (plan[dia] || []).find(y => y.id === id);
    if (!p) return irteRepintar();
    plan[dia] = plan[dia].filter(y => y !== p);
    if (!plan[dia].length) delete plan[dia];
    irteGuardar('Plato quitado.', () => { (plan[dia] = plan[dia] || []).push(p); });
}
