// ---- papelera de 30 días (28-12) ----
// Lo que se borra se quita al momento, con «deshacer.» en el aviso, y se queda aquí 30 días. No hay que tocar cada
// función de borrar: las de la lista de abajo se envuelven. Se mira cómo estaban esos bloques antes y después, y la
// diferencia (el mismo parche con el que deshace el conector) guarda lo quitado, su sitio y los vínculos que se soltaron.
let papelera = [];
const PAPELERA_DIAS = 30, PAPELERA_MAXIMO = 200, PAPELERA_LETRAS = 400000;
const PAPELERA_FINANZAS = new Set(['financePro', 'financeProfile']);
// función: [qué es, bloques que toca (primero el de lo borrado), nombre si no se saca de lo quitado]
const PAPELERA_BORRADOS = {
    deleteEntry: ['entrada', ['entries']], deleteTripFromManager: ['viaje', ['entries']], borrarCitaLaboral: ['cita', ['agendaLaboral']],
    borrarDeSerie: ['evento que se repite', ['entries'], (id, alcance) => { const e = entradaPorId(id); return e ? e.title + (alcance === 'dia' ? `, solo el ${apuntarFechaTexto(e.date)}` : '') : ''; }],
    deleteTripReserva: ['reserva', ['entries']], deleteTripPlace: ['lugar', ['entries']], deleteItineraryItem: ['itinerario', ['entries']], deleteTripList: ['lista de un viaje', ['entries']], deleteTripListItem: ['cosa de una lista', ['entries']],
    deletePlannerItem: ['tarea', ['dayPlanner', 'studies']], deleteBacklogTask: ['tarea sin día', ['dayPlanner']], deleteRecurringTask: ['tarea recurrente', ['recurringTasks']],
    listaBorrarCaja: ['lista', ['listasPanorama']], listaBorrarTarea: ['tarea de una lista', ['listasPanorama']], listaQuitarHechas: ['tareas hechas', ['listasPanorama']],
    deleteHabit: ['rutina', ['habits']], eliminarNotaSuelta: ['nota', ['notes'], id => { const n = notes.find(x => x.id === id); return n ? notaNombre(n) : ''; }], deleteInboxItem: ['captura', ['inbox']], deletePrompt: ['prompt', ['prompts']],
    deleteSubject: ['asignatura', ['studies', 'entries', 'dayPlanner']], removeSubjectItem: ['examen o trabajo', ['studies', 'entries', 'dayPlanner']], removeScheduleBlock: ['clase', ['studies']], deleteQuickNote: ['nota rápida', ['studies']],
    borrarCuatri: ['cuatrimestre', ['studies']], borrarCarrera: ['carrera', ['studies'], () => studies.carrera?.grado || 'la carrera'],
    borrarEstMazo: ['mazo', ['estudiar']], borrarEstTarjeta: ['tarjeta', ['estudiar']], estTemaQuitar: ['tema', ['estudiar']], borrarTest: ['test', ['estudiar']],
    borrarClaseProfe: ['clase', ['profesorado']], borrarSesionProfe: ['tarea de clase', ['profesorado']], borrarColumnaProfe: ['columna de notas', ['profesorado']], profeBorrarAlumno: ['alumno', ['profesorado']], profeBorrarDeber: ['deber', ['profesorado']], profeBorrarPlantilla: ['plantilla', ['profesorado']],
    deleteFinanceProTransaction: ['movimiento', ['financePro']], financeProQuitarSobrantes: ['movimientos', ['financePro']], deleteFinanceProCategory: ['categoría', ['financePro']], deleteFinanceProRule: ['regla', ['financePro'], id => { const r = (financePro.rules || []).find(x => x.id === id); return r?.texto || r?.text || r?.contains || 'regla de importación'; }],
    deleteFinanceProProgramado: ['programado', ['financePro']], eliminarCuentaPro: ['cuenta', ['financePro'], k => financePro.accounts[k]?.name], borrarHistoricoFuente: ['histórico', ['financePro'], id => financePro.historico?.fuentes?.[id]?.nombre],
    deleteFinanceCustomAccount: ['cuenta', ['financeProfile']], deleteFinanceSavingsGoal: ['meta de ahorro', ['financeProfile']], removeWishlistItem: ['deseo', ['financeProfile']], removeBudgetAllocation: ['presupuesto', ['financeProfile']], deleteBudgetHistoryMonth: ['planificación de un mes', ['financeProfile'], mes => financeMonthLabel(mes)],
    deleteInvestmentAccount: ['cuenta de inversión', ['financeProfile']], borrarInvInteres: ['interés', ['financeProfile']], borrarInvOperacion: ['operación', ['financeProfile']], borrarInvApunte: ['apunte', ['financeProfile']], borrarInvPosicion: ['posición', ['financeProfile']],
    suscripcionBorrar: ['suscripción', ['entries']],
    borrarCompraHistorial: ['compra', ['listaCompra'], id => { const c = listaCompra?.historial?.find(x => x.id === id); return `compra${c?.tienda ? ' en ' + c.tienda : ''}`; }], borrarCompraItem: ['producto', ['listaCompra']], compraBorrarLista: ['lista de la compra', ['listaCompra']], borrarReceta: ['receta', ['listaCompra']], borrarPlato: ['plato', ['listaCompra']],
    borrarCategoriaEnlace: ['categoría', ['linkCategories', 'links']], deleteLink: ['enlace', ['links']],
    borrarProyectoTarea: ['tarea de un proyecto', ['entries']], proyectoQuitarApunte: ['apunte del diario', ['entries']], proyectoQuitarFase: ['fase', ['entries']],
    deleteCultureList: ['lista de ocio', ['cultureLists']], deleteCollectible: ['coleccionable', ['collectibles']], borrarPedido: ['pedido', ['pedidos']],
    quitarOfertaCarrera: ['oferta', ['centroCarrera']], quitarPerfilCarrera: ['perfil', ['centroCarrera']], quitarInformeCarrera: ['informe', ['centroCarrera']],
    deleteTagEverywhere: ['etiqueta', ['entries'], tag => '#' + tag],
};
// Las listas de Panorama ya tienen su propia barra de «deshacer.».
const PAPELERA_CON_AVISO_PROPIO = new Set(['listaBorrarCaja', 'listaBorrarTarea', 'listaQuitarHechas']);

function papeleraEnvolver() {
    Object.entries(PAPELERA_BORRADOS).forEach(([nombre, [tipo, claves, titulo]]) => {
        const original = window[nombre];
        // El sustituto de lo que aún no se ha bajado no borra nada: se envuelve la función de verdad cuando llega.
        if (typeof original !== 'function' || original.conPapelera || original.sustituto) return;
        const envuelta = function (...args) {
            const antes = papeleraFoto(claves);
            let texto = '';
            try { texto = titulo ? titulo(...args) || '' : ''; } catch (e) { /* sin nombre */ }
            // Todas borran antes de su primer await: al volver de la llamada, lo quitado ya no está.
            try { return original.apply(this, args); } finally { try {
                const it = papeleraGuardar(parcheDeFotos(antes, papeleraFoto(claves), new Set()), tipo, texto);
                if (it && !PAPELERA_CON_AVISO_PROPIO.has(nombre)) showToastConDeshacer(`Borrado: ${it.nombre}.`, () => papeleraRestaurar(it.id));
            } catch (e) { console.error('Papelera:', e); } }
        };
        envuelta.conPapelera = true;
        window[nombre] = envuelta;
    });
}
function papeleraFoto(claves) {
    if (claves.includes('dayPlanner')) resetDayPlannerIfNeeded();
    return new Map(claves.map(k => [k, JSON.stringify(DATOS_SINCRONIZADOS[k][0]())]));
}

// Lo que falta ahora de lo que quitó el parche. `sinSitio`: algo iba dentro de otra cosa que ya no está.
function papeleraMirarParche(p, ahora, r = { quitados: [], faltan: 0, sinSitio: false }, camino = 0) {
    if (!p) return r;
    if (p.o) Object.keys(p.o).forEach(k => papeleraMirarParche(p.o[k], esObjetoPlano(ahora) ? ahora[k] : undefined, r, camino + (esObjetoPlano(ahora) ? 0 : 1)));
    else if (p.l) {
        const claves = Array.isArray(ahora) ? parcheClaves(ahora) : [];
        p.l.forEach(c => {
            const i = claves.indexOf(c.k);
            if (c.p) papeleraMirarParche(c.p, i < 0 ? undefined : ahora[i], r, camino + (i < 0 ? 1 : 0));
            else if (!c.mas) { r.quitados.push(c.a); if (i < 0) { r.faltan++; if (camino) r.sinSitio = true; } }
            else if (i >= 0) r.cambios = true;
        });
    } else if (!('d' in p) && p.a && typeof p.a === 'object') { r.quitados.push(p.a); if (ahora == null) { r.faltan++; if (camino) r.sinSitio = true; } }
    return r;
}
function papeleraMirar(it) {
    const r = { quitados: [], faltan: 0, sinSitio: false };
    Object.entries(it.parche || {}).forEach(([k, p]) => {
        if (DATOS_SINCRONIZADOS[k]) papeleraMirarParche(p, k === 'dayPlanner' ? plannerEnLista(dayPlanner) : DATOS_SINCRONIZADOS[k][0](), r);
    });
    // Quitar un solo día de una serie no quita nada: apunta la excepción.
    r.queda = r.quitados.length ? r.faltan > 0 : !!r.cambios;
    return r;
}
function papeleraNombre(x, tipo) {
    if (typeof x === 'string') return x;
    const t = x && [x.title, x.titulo, x.nombre, x.name, x.texto, x.text, x.label, x.concepto, x.note, x.bankNote, x.subject, x.frente, x.anverso, x.content].find(v => typeof v === 'string' && v.trim());
    return t ? t.trim().split('\n')[0] : tipo;
}
function papeleraGuardar(parche, tipo, nombre) {
    if (!Object.keys(parche).length) return null;
    // Como volverá de la nube: sin los `undefined`.
    parche = clonarDatos(parche);
    const it = { id: 'pap_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7), cuando: new Date().toISOString(), tipo, nombre: '', parche };
    const { quitados, queda } = papeleraMirar(it);
    if (!queda) return null;
    it.nombre = String(nombre || papeleraNombre(quitados[0], tipo)).slice(0, 90);
    papelera = papeleraVigente([it, ...papelera]);
    return it;
}
// Se quita sola lo caducado, lo que ya ha vuelto por otro camino y, si pesa demasiado, lo más antiguo.
function papeleraVigente(lista) {
    const limite = Date.now() - PAPELERA_DIAS * 864e5;
    let letras = 0;
    return [...lista].sort((a, b) => String(b.cuando).localeCompare(String(a.cuando))).filter((it, i) => {
        if (!it?.id || !it.parche || !(Date.parse(it.cuando) > limite) || i >= PAPELERA_MAXIMO) return false;
        letras += JSON.stringify(it).length;
        return !i || letras <= PAPELERA_LETRAS;
    });
}
function papeleraLimpiar() {
    const r = papeleraVigente(papelera);
    if (r.length !== papelera.length) papelera = r;
}

// Al deshacer desde una lista abierta en una hoja, render() no la toca: se rehace lo que esté a la vista.
function papeleraRefrescarAbierto() {
    const poner = (id, html) => { const el = document.getElementById(id); if (el) el.innerHTML = html(); };
    poner('recurring-tasks-list', () => renderRecurringTasksManageList());
    poner('finance-pro-cat-list', () => renderFinanceProCategoryList());
    poner('finance-pro-rules-list', () => renderFinanceProRulesList());
    poner('finance-custom-accounts-list', () => renderFinanceCustomAccountsList());
    poner('finance-programados-body', () => renderFinanceProProgramadosBody());
    poner('finance-pro-tx-modal-list', () => renderFinanceProTransactionList(true));
    poner('wishlist-list', () => renderWishlistList());
    poner('budget-allocations-list', () => renderBudgetAllocationsList());
    poner('gestor-suscripciones', () => renderGestorSuscripciones());
    studies.subjects.forEach(s => {
        if (!document.getElementById(`asig-cifras-${s.id}`)) return;
        refreshSubjectItemsBlock(s, 'exams');
        refreshSubjectItemsBlock(s, 'assignments');
        refreshSubjectDetailStats(s);
    });
}

async function papeleraRestaurar(id) {
    const it = papelera.find(x => x.id === id);
    if (!it) return false;
    const { queda, sinSitio } = papeleraMirar(it);
    if (queda && sinSitio) { showToast('Iba dentro de algo que también has borrado: recupera eso antes.', true); return false; }
    const volver = () => {
        if (queda) deshacerParche({ parche: it.parche });
        papelera = papelera.filter(x => x.id !== id);
        filteredEntries = [...entries];
        invalidarCachesDerivadas();
    };
    if (Object.keys(it.parche).some(k => PAPELERA_FINANZAS.has(k))) {
        if (!await commitFinanceChange(volver)) return false;
        repintarTrasModal();
    } else {
        volver();
        repintarTrasModal();
        try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); return false; }
    }
    try { papeleraRefrescarAbierto(); } catch (e) { console.error('Papelera:', e); }
    showToast(queda ? `Recuperado: ${it.nombre}.` : 'Ya estaba en su sitio.');
    return true;
}
papeleraEnvolver();
