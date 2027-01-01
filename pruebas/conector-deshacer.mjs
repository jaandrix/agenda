// Deshacer lo que hizo la IA quita solo eso: se aplica cada operación del conector, se cambia otra cosa del mismo sitio
// después y se deshace. El resultado tiene que ser el mismo que si la operación no hubiera existido. También: una
// operación que falla no frena a las demás ni deja nada a medias, y las líneas guardadas con el formato de antes (sin
// `parche`) y las de la app de iPhone se siguen deshaciendo. Todos los datos son inventados.
//     node --test pruebas/conector-deshacer.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { cargarApp } from './finanzas.mjs';

const raiz = new URL('../', import.meta.url);
const { ctx, run } = cargarApp();
for (const f of ['coleccionables', 'estudiar', 'test', 'profesorado', 'profesorado-aula']) vm.runInContext(readFileSync(new URL(`js/bajo-demanda/${f}.js`, raiz), 'utf8'), ctx, { filename: f });
run(`
cargarBajoDemanda = async () => {}; showToast = t => { globalThis.__aviso = t; }; avisoVivo = (t, d) => { globalThis.__aviso = t + '. ' + d; }; render = () => {}; renderAllNavs = () => {}; refrescarBandeja = () => {}; repintarTrasModal = () => {};
saveData = async () => {}; confirm = t => { globalThis.__pregunta = t; return true; };
globalThis.__datos = () => {
    const h = todayISO(), d = n => { const x = new Date(h + 'T12:00:00'); x.setDate(x.getDate() + n); return isoLocal(x); };
    globalThis.H = h; globalThis.D = d; globalThis.MES = h.slice(0, 7);
    registroConector = []; apuntesRecientes = []; bandejaPendiente = []; inbox = []; dailyEffort = { [h]: 3 };
    entries = [
        { id: 'ev', type: 'event', title: 'Cena', date: h, time: '21:00', endTime: '23:00', eventType: 'social', tags: [] },
        { id: 'vi', type: 'travel', title: 'Roma', destination: 'Roma', startDate: d(5), endDate: d(9), date: d(5), expenses: [{ id: 'g1', concepto: 'hotel', amount: 100 }], places: [], itinerario: [{ id: 'i1', titulo: 'Museo', dia: d(5) }], listas: [], transportes: [], alojamientos: [], tags: [] },
        { id: 'pr', type: 'project', title: 'Web', tareas: [{ id: 'pt', texto: 'a', estado: 'curso', faseId: 'pf' }, { id: 'pt2', texto: 'segunda', estado: 'pendiente', faseId: 'pf' }], fases: [{ id: 'pf', nombre: 'uno', fecha: '', hecha: false }], diario: [], tasks: [{ text: 'a', done: false }, { text: 'segunda', done: false }], tags: [] },
        { id: 'go', type: 'goal', title: 'Leer 20', goalType: 'numeric', currentValue: 5, targetValue: 20, milestones: [{ text: 'uno', done: false }], tags: [] },
        { id: 'bo', type: 'book', title: 'Novela', status: 'Leyendo', tags: [] },
        { id: 'mo', type: 'movie', title: 'Peli', rating: 0, tags: [] },
        { id: 'su', type: 'subscription', title: 'Revista', amount: 5, renewalDay: 3, active: true, tags: [] },
    ];
    financePro = { enabled: true, accounts: { efectivo: { name: 'Efectivo', balance0: 0 }, bancos: { name: 'Banco', balance0: 500 }, online: { name: 'Online', balance0: 0 } }, categories: financeProDefaultCategories(), transactions: [{ id: 'tx1', date: h, account: 'bancos', type: 'expense', amount: 10, category: 'cat_comida', note: 'uno', manual: true }, { id: 'tx2', date: h, account: 'online', type: 'expense', amount: 20, note: 'dos', manual: true, needsReview: true }], categoryBudgets: {}, rules: [], programados: [] };
    financeProfile = { cash: 0, emergency: 1000, invested: 0, wishlist: [], budgetPlans: { [h.slice(0, 7)]: { salary: 1200, contributions: 0, allocations: [{ id: 'ba1', label: 'comida', amount: 200, categoryId: 'cat_comida' }] } }, budgetHistory: [], history: [],
        investmentAccounts: [{ id: 'inv1', name: 'Fondo A', contributions: [{ month: h.slice(0, 7), amount: 200, value: 1000, guardado: true }] }, { id: 'inv2', name: 'Broker', contributions: [], posiciones: [{ id: 'pos', tipo: 'etf', fuente: 'yahoo', idPrecio: 'AAA', simbolo: 'AAA', nombre: 'Etf', operaciones: [{ id: 'op0', fecha: d(-20), tipo: 'compra', cantidad: 1, precio: 100, comision: 0 }] }] }] };
    ensureLongTermData(); financeProfile.wishlist = [{ id: 'w', title: 'Bici', price: 300 }];
    habits = [{ id: 'h1', texto: 'Correr', activo: true, completadas: {} }, { id: 'h2', texto: 'Agua', activo: true, completadas: {} }];
    recurringTasks = [{ id: 'r1', texto: 'basura', activo: true, frecuencia: 'diaria', completadas: {} }];
    notes = [{ id: 'n1', date: h, title: 'idea', content: 'texto', createdAt: 'x' }];
    links = [{ id: 'li', title: 'Web', url: 'https://ejemplo.es', categoryId: '' }]; collectibleCategories = [{ id: 'ca', name: 'Cartas' }]; collectibles = []; pedidos = [];
    const hoyP = currentPlannerDayKey(); globalThis.HP = hoyP; globalThis.MP = (() => { const x = new Date(hoyP + 'T12:00:00'); x.setDate(x.getDate() + 1); return isoLocal(x); })();
    dayPlanner = { days: { [hoyP]: [{ id: 'pl1', time: '10:00', title: 'llamar', notes: '', done: false }, { id: 'pl2', time: '18:00', title: 'otra', notes: '', done: false }] }, backlog: [{ id: 'bl', title: 'taller', notes: '', done: false }] };
    studies = { subjects: [{ id: 's1', name: 'Estadística', exams: [{ id: 'ex1', title: 'Final', date: d(20), time: '10:00', weight: '60', grade: '' }], assignments: [{ id: 'as1', title: 'Memoria', date: d(3), done: false }] }], schedule: { lun: [{ time: '09:00', subject: 'Estadística' }], mar: [], mie: [], jue: [], vie: [], sab: [], dom: [] }, quickNotes: [] };
    studies.subjects[0].assignments.forEach(a => syncAssignmentPlannerItem(studies.subjects[0], a)); syncExamCalendarEvent(studies.subjects[0], 'exams', studies.subjects[0].exams[0]);
    listaCompra = { listas: [{ id: 'l1', nombre: 'súper', items: [{ id: 'ci', texto: 'Leche', hecho: false }] }], historial: [], aprendido: {}, frecuentes: {}, recetas: [{ id: 're', nombre: 'Lentejas', ingredientes: [{ texto: 'lentejas' }], pasos: 'cocer', notas: '' }], plan: { [h]: [{ id: 'pp', momento: 'comida', nombre: 'Lentejas', ingredientes: [] }] } }; datosCompra();
    listasPanorama = [{ id: 'lst', titulo: 'casa', tareas: [{ id: 'lt', texto: 'pintar', hecha: false, hijos: [] }] }];
    profesorado = { clases: [{ id: 'c1', nombre: '2ºB', horario: {}, alumnos: [], evaluaciones: [], calificaciones: {}, deberes: [] }], sesiones: [{ id: 'se', claseId: 'c1', fecha: h, titulo: 'tema 1', hecha: false, orden: 0 }, { id: 'se2', claseId: 'c1', fecha: d(1), titulo: 'tema 2', hecha: false, orden: 0 }], festivos: [], nombresFestivos: {} }; datosProfe();
    estudiar = { mazos: [{ id: 'm', nombre: 'Historia' }], tarjetas: [{ id: 'ta', mazoId: 'm', tipo: 'basica', frente: 'a', reverso: 'b', creada: 1 }], temas: [], repasos: {}, plan: {}, diario: {}, tests: [] }; datosEstudiar(); datosTests();
    agendaLaboral = { enPrincipal: true, horario: { 1: { ini: '09:00', fin: '17:00' } }, citas: [{ id: 'lab_1', titulo: 'reunión', fecha: d(1), ini: '10:00' }] }; datosLaboral();
    centroCarrera = null; datosCarrera(); centroCarrera.perfiles = [{ id: 'pf1', nombre: 'Analista' }]; centroCarrera.ofertas = [{ id: 'of1', titulo: 'Técnico', empresa: 'X', estado: 'nueva' }];
    entries.filter(e => e.type === 'project').forEach(proyectoDatos); entries.filter(e => e.type === 'project').forEach(p => { p.tasks = p.tareas.map(x => ({ text: x.texto, done: x.estado === 'hecha' })); });
    filteredEntries = [...entries]; resetDayPlannerIfNeeded(); invSincronizarMovimientos(); invAplicarPrecios(); syncInvestedTotal(); actualizarHistorialPresupuestos();
};
const FUERA = new Set(['updatedAt', 'actualizado', 'refsConector', 'history', 'historialPresupuestos', 'createdAt', 'hechaEn', 'deMovimientos']); // sellos y cachés que la app rehace sola
const limpia = v => { if (Array.isArray(v)) return v.map(limpia); if (v && typeof v === 'object') { const o = {}; Object.keys(v).sort().forEach(k => { if (v[k] !== undefined && v[k] !== '' && v[k] !== null && !(Array.isArray(v[k]) && !v[k].length) && !(k === 'arrastrado' && !v[k]) && !FUERA.has(k)) o[k] = limpia(v[k]); }); return o; } return v; };
globalThis.__foto = () => { const o = {}; Object.keys(DATOS_SINCRONIZADOS).forEach(k => { if (!PARCHE_FUERA.has(k)) o[k] = DATOS_SINCRONIZADOS[k][0](); }); return JSON.parse(JSON.stringify(limpia(o))); };
globalThis.__dif = (a, b, r = '', o = []) => { if (JSON.stringify(a) === JSON.stringify(b)) return o; if (a && b && typeof a === 'object' && typeof b === 'object') { new Set([...Object.keys(a), ...Object.keys(b)]).forEach(k => __dif(a[k], b[k], r + '.' + k, o)); return o; } o.push(r + ': ' + String(JSON.stringify(a)).slice(0, 90) + ' en vez de ' + String(JSON.stringify(b)).slice(0, 90)); return o; };
globalThis.T = id => { const l = localizarTareaConector(id); return l && l.lista[l.i]; };
globalThis.EN = id => entries.find(e => e.id === id);
globalThis.INV = id => financeProfile.investmentAccounts.find(c => c.id === id);
globalThis.TX = id => financePro.transactions.find(t => t.id === id);
`);

// `sb` es una constante de nucleo.js: para dar una bandeja de mentira se evalúa la misma función con otro `sb` a mano.

// nombre: [operación, lo que la persona cambia después]
const CASOS = {
    'evento nuevo': [`{ tipo: 'evento', titulo: 'x', fecha: H, hora: '10:00' }`, `EN('ev').title = 'mía'`],
    'tarea nueva': [`{ tipo: 'tarea', titulo: 'x', fecha: HP, hora: '11:00' }`, `T('pl1').title = 'mía'`],
    'tarea sin día': [`{ tipo: 'tarea', titulo: 'y' }`, `dayPlanner.backlog.push({ id: 'mia', title: 'mía', done: false })`],
    'gasto': [`{ tipo: 'movimiento', type: 'expense', importe: 5, concepto: 'x', fecha: H, cuenta: 'bancos' }`, `TX('tx1').amount = 11`],
    'traspaso': [`{ tipo: 'movimiento', clase: 'traspaso', importe: 5, fecha: H, cuenta: 'bancos', aCuenta: 'online' }`, `TX('tx1').amount = 11`],
    'ahorro al fondo y otro ahorro después': [`{ tipo: 'movimiento', clase: 'ahorro', type: 'expense', importe: 50, fecha: H, cuenta: 'bancos', emergencia: true }`, `financeProfile.emergency += 30`],
    'aportación a inversión': [`{ tipo: 'movimiento', clase: 'inversion', type: 'expense', importe: 50, fecha: H, cuenta: 'bancos', cuentaInversionId: 'inv2' }`, `INV('inv1').notes = 'mía'`],
    'corregir un movimiento': [`{ tipo: 'editar_movimiento', id: 'tx2', cambios: { amount: 99, category: 'cat_ocio' }, resumen: 'dos' }`, `TX('tx2').note = 'mía'; TX('tx1').amount = 11`],
    'corregir un movimiento que suma al fondo, y otro ahorro después': [`{ tipo: 'editar_movimiento', id: 'tx2', cambios: { ahorro: true }, emergencia: 20, resumen: 'dos' }`, `financeProfile.emergency += 30`],
    'fondo: ponerle nombre': [`{ tipo: 'fondo', nombre: 'colchón' }`, `financeProfile.emergency = 1500`],
    'fondo: marcar una cuenta': [`{ tipo: 'fondo', cuentaEmergencia: 'Fondo A' }`, `INV('inv1').notes = 'mía'; INV('inv2').riesgo = 'alto'`],
    'nota': [`{ tipo: 'nota', texto: 'hola' }`, `notes[0].content += ' y lo mío'`],
    'nota de un día sin nota': [`{ tipo: 'nota', texto: 'hola', fecha: D(-3) }`, `notes[0].content += ' y lo mío'`],
    'lista de la compra': [`{ tipo: 'compra', cosas: ['pan'] }`, `listaCompra.listas[0].items.push({ id: 'mio', texto: 'Sal', hecho: false })`],
    'enlace': [`{ tipo: 'enlace', titulo: 'x', url: 'https://x.es' }`, `links.find(l => l.id === 'li').title = 'mía'`],
    'deseo nuevo': [`{ tipo: 'deseo', titulo: 'x', precio: 5 }`, `financeProfile.wishlist.find(w => w.id === 'w').price = 200`],
    'deseo quitado': [`{ tipo: 'deseo', accion: 'quitar', id: 'w' }`, `financeProfile.wishlist.push({ id: 'mio', title: 'mío', price: 1 })`],
    'rutina nueva': [`{ tipo: 'habito', accion: 'crear', texto: 'x' }`, `habits.find(h => h.id === 'h1').texto = 'mía'`],
    'rutina en pausa': [`{ tipo: 'habito', id: 'h1', activo: false }`, `habits.find(h => h.id === 'h1').texto = 'mía'`],
    'recurrente nueva': [`{ tipo: 'tarea_recurrente', accion: 'crear', datos: { texto: 'x', frecuencia: 'diaria' } }`, `recurringTasks[0].texto = 'mía'`],
    'recurrente en pausa': [`{ tipo: 'tarea_recurrente', id: 'r1', activo: false }`, `recurringTasks[0].completadas[H] = true`],
    'el día: esfuerzo y rutinas': [`{ tipo: 'dia', fecha: H, esfuerzo: 5, hechos: ['h1'], noHechos: [] }`, `habits[1].completadas[H] = true`],
    'objetivo: progreso, y un hito propio después': [`{ tipo: 'objetivo', id: 'go', accion: 'progreso', actual: 9 }`, `EN('go').milestones.push({ text: 'mío', done: false })`],
    'objetivo: hitos, y uno propio después': [`{ tipo: 'objetivo', id: 'go', accion: 'hitos', hitos: ['de la ia'] }`, `EN('go').milestones.push({ text: 'mío', done: false }); EN('go').currentValue = 7`],
    'objetivo: hito hecho': [`{ tipo: 'objetivo', id: 'go', accion: 'hito_hecho', hito: 'uno' }`, `EN('go').milestones.push({ text: 'mío', done: true })`],
    'objetivo: quitar un hito': [`{ tipo: 'objetivo', id: 'go', accion: 'hito_quitar', hito: 'uno' }`, `EN('go').currentValue = 8`],
    'presupuesto: sueldo de un mes sin plan, y una casilla propia después': [`{ tipo: 'presupuesto', accion: 'sueldo', mes: MES, sueldo: 1000 }`, `financeProfile.budgetPlans[MES].allocations.push({ id: 'mia', label: 'mía', amount: 50, categoryId: 'cat_ocio' })`],
    'presupuesto: casillas': [`{ tipo: 'presupuesto', accion: 'poner', mes: MES, cambios: [{ casillaId: 'ba1', importe: 300 }, { categoriaId: 'cat_ocio', importe: 40 }] }`, `financeProfile.budgetPlans[MES].salary = 1300`],
    'presupuesto: quitar una casilla': [`{ tipo: 'presupuesto', accion: 'quitar', mes: MES, casillaId: 'ba1' }`, `financeProfile.budgetPlans[MES].salary = 1300`],
    'inversión: foto del correo en un mes a mano': [`{ tipo: 'inversion', cuentaId: 'inv1', mes: MES, correo: { valor: 1500, aportadoMes: 100 } }`, `INV('inv1').contributions[0].value = 1100; syncInvestedTotal()`],
    'inversión: foto de un mes nuevo': [`{ tipo: 'inversion', cuentaId: 'inv1', mes: '2026-02', correo: { valor: 1500, aportadoMes: 100 } }`, `INV('inv1').notes = 'mía'`],
    'posición: dos compras y se deshace la primera': [`{ tipo: 'posicion', accion: 'operacion', cuentaId: 'inv2', activo: { fuente: 'yahoo', id: 'AAA', nombre: 'Etf' }, operacion: { fecha: H, tipo: 'compra', cantidad: 2, precio: 110 } }`, `INV('inv2').posiciones[0].operaciones.push({ id: 'mia', fecha: H, tipo: 'compra', cantidad: 3, precio: 120, comision: 0 }); invAplicarPrecios()`],
    'posición: activo nuevo': [`{ tipo: 'posicion', accion: 'operacion', cuentaId: 'inv2', activo: { fuente: 'yahoo', id: 'BBB', nombre: 'Otro' }, operacion: { fecha: H, tipo: 'compra', cantidad: 2, precio: 110 } }`, `INV('inv2').riesgo = 'alto'`],
    'recorrido de una cuenta': [`{ tipo: 'libro_inversion', cuentaId: 'inv1', modo: 'reemplazar', libro: { eventos: [{ fecha: H, tipo: 'ingreso', importe: 200 }], fotos: [{ fecha: H, total: 1010, efectivo: 10 }] } }`, `INV('inv1').riesgo = 'alto'`],
    'posición: etiquetas de la cuenta': [`{ tipo: 'posicion', accion: 'cuenta', cuentaId: 'inv1', horizonte: 'corto', riesgo: 'bajo' }`, `INV('inv1').notes = 'mía'`],
    'posición: plan': [`{ tipo: 'posicion', accion: 'plan', cuentaId: 'inv2', activo: { fuente: 'yahoo', id: 'AAA' }, plan: { motivo: 'x' } }`, `INV('inv2').posiciones[0].operaciones[0].comision = 2; invAplicarPrecios()`],
    'interés, y el valor del mes sube después': [`{ tipo: 'posicion', accion: 'interes', cuentaId: 'inv1', interes: { fecha: H, neto: 10 } }`, `INV('inv1').contributions[0].value += 25; syncInvestedTotal()`],
    'proyecto nuevo': [`{ tipo: 'proyecto', accion: 'crear', titulo: 'x', tareas: ['a'] }`, `EN('pr').title = 'mío'`],
    'proyecto: tareas': [`{ tipo: 'proyecto', proyectoId: 'pr', accion: 'tareas', tareas: ['b'] }`, `EN('pr').tareas[0].texto = 'mía'; EN('pr').tasks[0].text = 'mía'`],
    'proyecto: completar': [`{ tipo: 'proyecto', proyectoId: 'pr', accion: 'completar', tarea: 'a' }`, `EN('pr').tareas.push({ id: 'mia', texto: 'mía', estado: 'pendiente', faseId: null }); EN('pr').tasks.push({ text: 'mía', done: false })`],
    'proyecto: mover a una fase nueva': [`{ tipo: 'proyecto', proyectoId: 'pr', accion: 'mover', tarea: 'segunda', fase: 'dos' }`, `EN('pr').tareas.push({ id: 'mia', texto: 'mía', estado: 'pendiente', faseId: 'pf' }); EN('pr').tasks.push({ text: 'mía', done: false })`],
    'proyecto: quitar una tarea': [`{ tipo: 'proyecto', proyectoId: 'pr', accion: 'quitar', tarea: 'segunda' }`, `EN('pr').tareas[0].estado = 'hecha'; EN('pr').tasks[0].done = true`],
    'proyecto: diario': [`{ tipo: 'proyecto', proyectoId: 'pr', accion: 'apunte', texto: 'x' }`, `EN('pr').notes = 'mía'`],
    'laboral: horario, y una cita propia después': [`{ tipo: 'laboral', accion: 'horario', dias: [{ dia: 2, ini: '08:00', fin: '15:00' }], quitar: [1] }`, `agendaLaboral.citas.push({ id: 'lab_mia', titulo: 'mía', fecha: H })`],
    'laboral: cita, y otra propia después': [`{ tipo: 'laboral', accion: 'cita_crear', cita: { titulo: 'x', fecha: H, ini: '10:00' } }`, `agendaLaboral.citas.push({ id: 'lab_mia', titulo: 'mía', fecha: H }); agendaLaboral.horario[3] = { ini: '09:00', fin: '14:00' }`],
    'laboral: mover una cita': [`{ tipo: 'laboral', accion: 'cita_mover', id: 'lab_1', cambios: { fecha: D(4), ini: '12:00' } }`, `agendaLaboral.citas[0].titulo = 'mía'`],
    'laboral: quitar una cita': [`{ tipo: 'laboral', accion: 'cita_quitar', id: 'lab_1' }`, `agendaLaboral.horario[3] = { ini: '09:00', fin: '14:00' }`],
    'horario de clase': [`{ tipo: 'clase', accion: 'anadir', dia: 'lun', hora: '12:00', texto: 'x' }`, `studies.schedule.mar.push({ time: '10:00', subject: 'mía' })`],
    'quitar una clase': [`{ tipo: 'clase', accion: 'quitar', dia: 'lun', hora: '09:00', texto: 'Estadística' }`, `studies.schedule.mar.push({ time: '10:00', subject: 'mía' })`],
    'examen nuevo': [`{ tipo: 'estudio_crear', lista: 'exams', subjectId: 's1', item: { title: 'x', date: D(9) } }`, `studies.subjects[0].name = 'mía'`],
    'nota de un examen': [`{ tipo: 'estudio_editar', lista: 'exams', subjectId: 's1', id: 'ex1', cambios: { grade: '8' }, resumen: 'Final' }`, `studies.subjects[0].exams[0].weight = '50'`],
    'fecha de un trabajo': [`{ tipo: 'estudio_editar', lista: 'assignments', subjectId: 's1', id: 'as1', cambios: { date: D(6) }, resumen: 'Memoria' }`, `studies.subjects[0].assignments[0].weight = '50'`],
    'cambiar un evento': [`{ tipo: 'editar_evento', id: 'ev', cambios: { date: D(2), time: '20:00' } }`, `EN('ev').title = 'mía'`],
    'cambiar una tarea': [`{ tipo: 'editar_tarea', id: 'pl1', cambios: { titulo: 'z' }, resumen: 'llamar' }`, `T('pl1').notes = 'mía'; T('pl2').title = 'mía'`],
    'mover una tarea': [`{ tipo: 'editar_tarea', id: 'pl2', cambios: { fecha: MP, hora: '12:00' }, resumen: 'otra' }`, `T('pl2').notes = 'mía'`],
    'tarea a pendientes': [`{ tipo: 'editar_tarea', id: 'pl2', cambios: { sinFecha: true }, resumen: 'otra' }`, `T('pl1').title = 'mía'`],
    'tarea hecha': [`{ tipo: 'editar_tarea', id: 'pl2', cambios: { hecha: true }, resumen: 'otra' }`, `T('pl2').notes = 'mía'`],
    'borrar un movimiento': [`{ tipo: 'borrar', coleccion: 'movimiento', id: 'tx1' }`, `TX('tx2').amount = 21`],
    'borrar un evento': [`{ tipo: 'borrar', coleccion: 'evento', id: 'ev' }`, `EN('vi').title = 'mía'`],
    'borrar una nota': [`{ tipo: 'borrar', coleccion: 'nota', id: 'n1' }`, `links[0].title = 'mía'`],
    'borrar una tarea': [`{ tipo: 'borrar', coleccion: 'tarea', id: 'pl1' }`, `T('pl2').title = 'mía'`],
    'borrar algo de un viaje': [`{ tipo: 'borrar', coleccion: 'viaje', viajeId: 'vi', id: 'i1' }`, `EN('vi').title = 'mía'`],
    'cambiar una nota': [`{ tipo: 'cambiar', coleccion: 'nota', id: 'n1', cambios: { title: 'z' } }`, `notes[0].content = 'mía'`],
    'coleccionable': [`{ tipo: 'coleccionable', nombre: 'x', categoria: 'ca' }`, `collectibles.push({ id: 'mio', name: 'mío', category: 'ca' })`],
    'plato': [`{ tipo: 'plato', accion: 'anadir', fecha: H, momento: 'cena', nombre: 'x' }`, `listaCompra.plan[H][0].nombre = 'mío'`],
    'plato quitado': [`{ tipo: 'plato', accion: 'quitar', fecha: H, id: 'pp' }`, `listaCompra.recetas[0].notas = 'mía'`],
    'ocio nuevo': [`{ tipo: 'ocio', entryType: 'book', titulo: 'x', datos: { status: 'Leyendo' } }`, `EN('bo').notes = 'mía'`],
    'ocio terminado': [`{ tipo: 'ocio', id: 'bo', entryType: 'book', titulo: 'Novela', datos: { status: 'Terminado', endDate: H, rating: 5 } }`, `EN('bo').notes = 'mía'`],
    'receta nueva a la lista': [`{ tipo: 'receta', nombre: 'Tortilla', ingredientes: ['3 huevos'], a_la_lista: true }`, `listaCompra.listas[0].items.push({ id: 'mio', texto: 'Sal', hecho: false })`],
    'receta cambiada': [`{ tipo: 'receta', nombre: 'Lentejas', ingredientes: ['400 g lentejas'], pasos: ['remojar'] }`, `listaCompra.recetas.push({ id: 'mia', nombre: 'Mía', ingredientes: [] })`],
    'ticket': [`{ tipo: 'ticket', tienda: 'Tienda', fecha: H, total: 3, lineas: [{ producto: 'leche', importe: 1, de_lista: 'Leche', seccion: 'lacteos' }, { producto: 'galletas', importe: 2, seccion: 'aperitivo' }] }`, `listaCompra.listas[0].items.push({ id: 'mio', texto: 'Sal', hecho: false }); listaCompra.aprendido.sal = 'otros'`],
    'listas: crear una': [`{ tipo: 'listas', accion: 'crear_lista', id: 'nueva', titulo: 'x', tareas: [{ id: 'nn', texto: 'a', hecha: false, hijos: [] }] }`, `listasPanorama[0].titulo = 'mía'`],
    'listas: título, y una tarea propia después': [`{ tipo: 'listas', accion: 'lista', lista: 'lst', titulo: 'x' }`, `listasPanorama[0].tareas.push({ id: 'mia', texto: 'mía', hecha: false, hijos: [] })`],
    'listas: borrar una': [`{ tipo: 'listas', accion: 'borrar_lista', lista: 'lst' }`, `links[0].title = 'mía'`],
    'carrera: preferencias, y una oferta propia después': [`{ tipo: 'carrera', accion: 'preferencias', preferencias: { zona: 'x' } }`, `centroCarrera.ofertas.push({ id: 'mia', titulo: 'mía' })`],
    'carrera: oferta': [`{ tipo: 'carrera', accion: 'oferta', oferta: { titulo: 'x', empresa: 'y' } }`, `centroCarrera.ofertas[0].estado = 'enviada'`],
    'carrera: cambiar una oferta': [`{ tipo: 'carrera', accion: 'oferta_editar', id: 'of1', cambios: { estado: 'enviada' } }`, `centroCarrera.ofertas[0].notas = 'mía'`],
    'carrera: quitar un perfil': [`{ tipo: 'carrera', accion: 'quitar_perfil', id: 'pf1' }`, `centroCarrera.ofertas[0].estado = 'enviada'`],
    'profesorado: sesión': [`{ tipo: 'profe', accion: 'sesion_crear', claseId: 'c1', fecha: H, titulo: 'x' }`, `profesorado.sesiones[0].titulo = 'mía'`],
    'profesorado: mover una sesión': [`{ tipo: 'profe', accion: 'sesion_mover', id: 'se2', fecha: D(8) }`, `profesorado.sesiones.find(s => s.id === 'se2').titulo = 'mía'`],
    'profesorado: no lectivo, y otro propio después': [`{ tipo: 'profe', accion: 'no_lectivo', fechas: [D(3)], motivo: 'x', correr: false }`, `profesorado.festivos.push(D(4))`],
    'profesorado: deberes': [`{ tipo: 'profe', accion: 'deberes', claseId: 'c1', titulo: 'x', puesto: H, entrega: D(2) }`, `profesorado.sesiones[0].titulo = 'mía'`],
    'tarjetas': [`{ tipo: 'tarjetas', mazo: 'Nuevo', tarjetas: [{ frente: 'x', reverso: 'y' }] }`, `estudiar.tarjetas[0].reverso = 'mía'`],
    'test': [`{ tipo: 'test', titulo: 'x', preguntas: [{ pregunta: 'a', opciones: ['1', '2'], correcta: 0 }] }`, `estudiar.tarjetas[0].reverso = 'mía'`],
    'suscripción cambiada': [`{ tipo: 'entrada_editar', entryType: 'subscription', id: 'su', datos: { amount: 9 } }`, `EN('su').renewalDay = 9`],
    'documento nuevo': [`{ tipo: 'entrada_crear', entryType: 'document', datos: { title: 'x', date: D(5) } }`, `EN('su').renewalDay = 9`],
    'envío': [`{ tipo: 'pedido', titulo: 'x', datos: { titulo: 'x' } }`, `links[0].title = 'mía'`],
    'correo': [`{ tipo: 'correo', asunto: 'x' }`, `T('bl').title = 'mía'`],
    'Siri, varias cosas': [`{ tipo: 'apuntar', texto: 'cena mañana a las 21 y gasté 12 euros en gasolina' }`, `EN('ev').title = 'mía'`],
    'extracto importado': [`{ tipo: 'importar', cuenta: 'bancos', csv: 'Fecha;Concepto;Importe;Saldo\\n' + H.split('-').reverse().join('/') + ';TIENDA X;-7,30;482,70' }`, `TX('tx2').amount = 21`],
};

for (const [nombre, [op, luego]] of Object.entries(CASOS)) test(`deshacer: ${nombre}`, async () => {
    run('__datos()');
    run(`${luego}; globalThis.__esperado = __foto(); __datos(); globalThis.__antes = __foto()`);
    run(`globalThis.__linea = aplicarOpSegura(${op}, 'ia_prueba'); if (__linea) registrarLineaConector(__linea, 'auto')`);
    assert.ok(run('__linea && __linea.origen === "auto"'), 'se aplica: ' + run('JSON.stringify(__linea)'));
    assert.ok(run('__linea.deshacer'), 'se puede deshacer');
    assert.ok(run('__dif(__foto(), __antes).length') > 0, 'cambia algo');
    // Como en la app: entre medias ha pasado por la nube (JSON) y se ha repintado.
    run(`registroConector = JSON.parse(JSON.stringify(registroConector)); ${luego}`);
    await run(`deshacerConector('ia_prueba')`);
    assert.equal(run('registroConector.find(l => l.id === "ia_prueba").deshecho'), true);
    assert.deepEqual([...run('__dif(__foto(), __esperado)')], []);
});

test('lo que se cambió después en el mismo campo se respeta, y se dice', async () => {
    run(`__datos(); registrarLineaConector(aplicarOpSegura({ tipo: 'editar_evento', id: 'ev', cambios: { date: D(2), time: '20:00', title: 'ia' } }, 'ia_a'), 'auto'); EN('ev').time = '19:00'`);
    await run(`deshacerConector('ia_a')`);
    assert.deepEqual({ ...run(`({ t: EN('ev').title, f: EN('ev').date === D(2), h: EN('ev').time })`) }, { t: 'Cena', f: true, h: '19:00' });
    assert.match(run('__aviso'), /menos lo que habías cambiado después/);
});

test('deshacer una cuenta de inversión creada por la ia no se lleva lo que se añadió después', async () => {
    run(`__datos(); registrarLineaConector(aplicarOpSegura({ tipo: 'posicion', accion: 'operacion', cuenta: 'Nueva', activo: { fuente: 'yahoo', id: 'BBB', nombre: 'Otro' }, operacion: { fecha: H, tipo: 'compra', cantidad: 2, precio: 110 } }, 'ia_a'), 'auto');
        financeProfile.investmentAccounts.find(c => c.name === 'Nueva').posiciones[0].operaciones.push({ id: 'mia', fecha: H, tipo: 'compra', cantidad: 1, precio: 100, comision: 0 })`);
    await run(`deshacerConector('ia_a')`);
    assert.deepEqual([...run(`financeProfile.investmentAccounts.find(c => c.name === 'Nueva').posiciones[0].operaciones.map(o => o.id)`)], ['mia']);
});

test('una tarea arrastrada a otro día por la app se sigue pudiendo deshacer', async () => {
    run(`__datos(); registrarLineaConector(aplicarOpSegura({ tipo: 'editar_tarea', id: 'pl1', cambios: { titulo: 'ia' }, resumen: 'x' }, 'ia_a'), 'auto');
        const t = T('pl1'); dayPlanner.days[HP] = dayPlanner.days[HP].filter(x => x !== t); dayPlanner.days[MP] = [{ ...t, arrastrado: true, fechaPrevista: HP }]`);
    await run(`deshacerConector('ia_a')`);
    assert.equal(run(`T('pl1').title`), 'llamar');
    assert.equal(run(`dayPlanner.days[MP].length`), 1);
});

test('las líneas de antes, sin parche, se deshacen y avisan de lo que se pierde', async () => {
    run(`__datos(); const l = aplicarOpSegura({ tipo: 'laboral', accion: 'horario', dias: [{ dia: 2, ini: '08:00', fin: '15:00' }] }, 'ia_a'); delete l.deshacer.parche; registrarLineaConector(l, 'auto')`);
    await run(`deshacerConector('ia_a')`);
    assert.equal(run('agendaLaboral.horario[2]'), undefined);
    assert.match(run('__pregunta'), /lo que hayas tocado ahí después se pierde/);
});

test('las líneas que escribe la app de iPhone se deshacen', async () => {
    run(`__datos(); EN('go').currentValue = 9; T('pl1').title = 'ia';
        registroConector = [{ id: 'a', tipo: 'objetivo', resumen: 'x', deshacer: { accion: 'restaurar', id: 'go', antes: { currentValue: 5 } } }, { id: 'b', tipo: 'cambio', resumen: 'x', deshacer: { accion: 'tarea', id: 'pl1', antes: { item: { id: 'pl1', time: '10:00', title: 'llamar', notes: '', done: false }, dia: HP, i: 0 } } }]`);
    await run(`deshacerConector('a', true)`); await run(`deshacerConector('b', true)`);
    assert.equal(run(`EN('go').currentValue`), 5);
    assert.equal(run(`T('pl1').title`), 'llamar');
    assert.equal(run(`dayPlanner.days[HP].filter(t => t.id === 'pl1').length`), 1);
});

test('la línea nueva conserva lo que lee la app de iPhone', () => {
    run(`__datos(); globalThis.__l = aplicarOpSegura({ tipo: 'editar_tarea', id: 'pl1', cambios: { titulo: 'ia' }, resumen: 'x' }, 'ia_a')`);
    assert.deepEqual({ a: run('__l.deshacer.accion'), id: run('__l.deshacer.id'), t: run('__l.deshacer.antes.item.title'), i: run('__l.deshacer.antes.i') }, { a: 'tarea', id: 'pl1', t: 'llamar', i: 0 });
});

test('una operación mal formada no frena a las demás, no deja nada a medias y queda dicho', async () => {
    run(`__datos(); globalThis.__borradas = [];
        const filas = [{ id: '1', op: { tipo: 'proyecto', accion: 'crear', titulo: 'roto', tareas: 'una,dos' } }, { id: '2', op: { tipo: 'editar_evento', id: 'no-existe', cambios: { title: 'x' } } }, { id: '3', op: { tipo: 'tarea', titulo: 'buena' } }, { id: '4', op: { tipo: 'enlace' } }, { id: '5', op: { tipo: 'posicion', accion: 'operacion', cuenta: 'Fantasma', activo: {} } }];
        globalThis.__sb = { from: () => ({ select: () => ({ order: async () => ({ data: filas, error: null }) }), delete: () => ({ in: async (c, ids) => { __borradas.push(...ids); return { error: null }; } }) }) }`);
    await run(`(() => { const sb = __sb; return eval('(' + aplicarBandejaConector + ')')(); })()`);
    assert.deepEqual(JSON.parse(run('JSON.stringify(bandejaPendiente.map(f => f.id))')), ['5'], 'las inversiones esperan');
    assert.equal(run('__borradas.length'), 4, 'ninguna se queda atascada en el servidor');
    assert.match(run('__aviso'), /sin aplicar/);
    await run(`(() => { const sb = __sb; return eval('(' + validarBandeja + ')')(['5']); })()`);
    assert.ok(run(`T('ia_3')`), 'la buena se aplica');
    assert.equal(run(`entries.some(e => e.title === 'roto')`), false);
    assert.equal(run(`financeProfile.investmentAccounts.some(c => c.name === 'Fantasma')`), false, 'ni la cuenta a medias');
    const lineas = Object.fromEntries(run('JSON.stringify(registroConector)') ? JSON.parse(run('JSON.stringify(registroConector)')).map(l => [l.id, l]) : []);
    for (const id of ['ia_1', 'ia_2', 'ia_5']) { assert.equal(lineas[id]?.origen, 'fallido', id); assert.match(lineas[id].resumen, /^no se ha podido aplicar/); assert.equal(lineas[id].deshacer, null); }
    assert.equal(lineas.ia_3.origen, 'auto');
});

test('lo dicho a Siri que falla queda como tarea', () => {
    run(`__datos(); const a = apuntarTrocear; apuntarTrocear = () => { throw new Error('x'); }; try { globalThis.__l = aplicarOpSegura({ tipo: 'apuntar', texto: 'algo raro' }, 'ia_s'); } finally { apuntarTrocear = a; }`);
    assert.equal(run(`T('ia_s').title`), 'algo raro');
    assert.equal(run('__l.origen'), undefined);
});

test('al validar, la que no se puede aplicar no se lleva a las demás', async () => {
    run(`__datos(); globalThis.__sb = { from: () => ({ delete: () => ({ in: async () => ({ error: null }) }) }) };
        bandejaPendiente = [{ id: '1', op: { tipo: 'editar_movimiento', id: 'nada', cambios: null } }, { id: '2', op: { tipo: 'movimiento', type: 'expense', importe: 5, concepto: 'x', fecha: H, cuenta: 'bancos' } }]`);
    await run(`(() => { const sb = __sb; return eval('(' + validarBandeja + ')')(['1', '2']); })()`);
    assert.ok(run(`TX('ia_2')`));
    assert.equal(run(`registroConector.find(l => l.id === 'ia_1').origen`), 'fallido');
    assert.equal(run('bandejaPendiente.length'), 0);
});

test('aplicar dos veces la misma no la repite ni la da por fallida', () => {
    run(`__datos(); aplicarOpSegura({ tipo: 'enlace', titulo: 'x', url: 'https://x.es' }, 'ia_z')`);
    assert.equal(run(`aplicarOpSegura({ tipo: 'enlace', titulo: 'x', url: 'https://x.es' }, 'ia_z')`), null);
});
