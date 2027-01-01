// La papelera (js/papelera.js) con la app real en Node: node --test pruebas/papelera.mjs. La lanza también comprobar.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { cargarApp } from './finanzas.mjs';

const { ctx, run } = cargarApp({ confirm: () => { throw new Error('ha preguntado'); } });
const cargar = f => vm.runInContext(readFileSync(new URL(`../js/bajo-demanda/${f}.js`, import.meta.url), 'utf8'), ctx, { filename: f });
['estudiar', 'test', 'profesorado', 'profesorado-aula', 'coleccionables', 'actualizaciones'].forEach(cargar);
run(`document = new Proxy(document, { get: (t, k) => ['getElementById', 'querySelector'].includes(k) ? () => null : t[k] }); papeleraEnvolver(); showToast = () => {}; globalThis.__aviso = null; showToastConDeshacer = (m, f) => { __aviso = [m, f]; }; saveData = async () => true;
    papeleraRefrescarAbierto = () => {}; closeModal = showModal = ponerModal = openSheet = () => {};`);

const sembrar = () => run(`(() => {
    const hoy = currentPlannerDayKey();
    entries = [
        { id: 'e1', type: 'event', title: 'dentista', date: hoy, time: '10:00', eventType: 'salud', notes: 'con [[n1]]', tags: ['salud', 'casa'] },
        { id: 'e2', type: 'event', title: 'yoga', date: hoy, time: '18:00', eventType: 'deportes', repite: { cada: 'semana' } },
        { id: 'v1', type: 'travel', title: 'Lisboa', startDate: hoy, endDate: hoy, vuelos: [{ id: 'r1', titulo: 'ida' }], places: [{ id: 'p1', nombre: 'Belém' }], itinerario: [{ id: 'i1', titulo: 'tranvía' }], listas: [{ id: 'l1', nombre: 'maleta', items: [{ id: 'li1', texto: 'cargador' }, { id: 'li2', texto: 'abrigo' }] }] },
        { id: 'evt_x1', type: 'event', eventType: 'estudios', title: 'Examen: final (Historia)', date: hoy, linkedItemId: 'x1', linkedSubjectId: 's1', linkedKind: 'exams' },
        { id: 'sub1', type: 'subscription', title: 'música', amount: 10, category: 'cat_ocio' },
        { id: 'pr1', type: 'project', title: 'web', fases: [{ id: 'f1', nombre: 'diseño' }, { id: 'f2', nombre: 'montar' }], tareas: [{ id: 't1', texto: 'boceto', estado: 'pendiente', faseId: 'f1' }, { id: 't2', texto: 'color', estado: 'hecha', faseId: 'f1' }], siguienteId: 't1', diario: [{ id: 'd1', texto: 'empezado', fecha: hoy }], tasks: [{ text: 'boceto', done: false }, { text: 'color', done: true }] },
    ];
    filteredEntries = [...entries];
    dayPlanner = { days: { [hoy]: [{ id: 'pl1', title: 'comprar', time: '09:00', done: false }, { id: 'pl2', title: 'trabajo pendiente', time: '12:00', done: false, linkedAssignmentId: 'a1' }, { id: 'pl3', title: 'leer', time: '13:00', done: false }] }, backlog: [{ id: 'b1', title: 'taller', done: false }, { id: 'b2', title: 'banco', done: false }] };
    recurringTasks = [{ id: 'rt1', title: 'regar', frecuencia: 'diaria' }];
    habits = [{ id: 'h1', texto: 'estirar', activo: true, completadas: { [hoy]: true } }];
    notes = [{ id: 'n1', suelta: true, date: '', content: 'una idea larga' }];
    inbox = [{ id: 'in1', text: 'mirar esto' }]; prompts = [{ id: 'pm1', title: 'resumen', content: 'x' }];
    studies = { subjects: [{ id: 's1', name: 'Historia', cuatrimestre: 'q1', exams: [{ id: 'x1', title: 'final', date: hoy, grade: '' }], assignments: [{ id: 'a1', title: 'ensayo', date: hoy, done: false }] }, { id: 's2', name: 'Arte', cuatrimestre: 'q1', exams: [], assignments: [] }],
        schedule: { lun: [{ time: '09:00', subject: 'Historia' }, { time: '11:00', subject: 'Arte' }], mar: [], mie: [], jue: [], vie: [], sab: [], dom: [] }, quickNotes: [{ id: 'qn1', text: 'preguntar' }], carrera: { grado: 'Historia', actual: 'q1', cuatrimestres: [{ id: 'q1', nombre: 'primero' }, { id: 'q2', nombre: 'segundo' }] } };
    estudiar = { temas: [{ id: 'te1', texto: 'tema 1' }], mazos: [{ id: 'm1', nombre: 'fechas' }], tarjetas: [{ id: 'ta1', mazoId: 'm1', frente: '1492' }, { id: 'ta2', mazoId: 'm1', frente: '1789' }], repasos: { 'ta1:a': { due: hoy }, 'ta2:a': { due: hoy } }, tests: [{ id: 'tt1', titulo: 'repaso', preguntas: [] }] };
    datosEstudiar();
    profesorado = { clases: [{ id: 'c1', nombre: '2.º A' }, { id: 'c2', nombre: '3.º B' }], sesiones: [{ id: 'se1', claseId: 'c1', fecha: hoy, titulo: 'lectura', hecha: false, orden: 0 }, { id: 'se2', claseId: 'c2', fecha: hoy, titulo: 'verbos', hecha: null, orden: 0 }], festivos: [], nombresFestivos: {}, plantillas: [{ id: 'pt1', nombre: 'trimestre', tareas: [] }] };
    datosProfe();
    Object.assign(profeClase('c1'), { alumnos: [{ id: 'al1', nombre: 'Ada' }, { id: 'al2', nombre: 'Luis' }], evaluaciones: [{ id: 'ev1', nombre: 'examen', max: 10 }], calificaciones: { ev1: { al1: 9, al2: 6 } }, deberes: [{ id: 'db1', titulo: 'ficha', evaluacionId: 'ev1', entregados: { al1: true } }] });
    profeFicha = { ...(typeof profeFicha === 'object' && profeFicha || {}), id: 'c1' };
    financePro = { enabled: true, accounts: { efectivo: { name: 'Efectivo', balance0: 0 }, bancos: { name: 'Banco', balance0: 0 }, online: { name: 'Online', balance0: 0 }, extra: { name: 'Hucha', balance0: 5 } }, categories: [{ id: 'k1', name: 'comida' }, { id: 'k2', name: 'casa' }], transactions: [{ id: 'tx1', date: hoy, account: 'bancos', type: 'expense', amount: 12, category: 'k1', note: 'pan' }, { id: 'tx2', date: hoy, account: 'bancos', type: 'expense', amount: 30, category: 'k2', note: 'luz' }], categoryBudgets: {}, rules: [{ id: 'ru1', texto: 'traspaso', cuenta: 'online' }], programados: [{ id: 'pg1', note: 'seguro', amount: 90 }], historico: { fuentes: { h1: { nombre: 'otra app', meses: {} } } } };
    financeProfile = { ...financeProfile, customAccounts: [{ id: 'ca1', name: 'sobre' }, { id: 'ca2', name: 'caja' }], chartSeries: [{ id: 'cs1', accountKeys: ['ca1', 'ca2'] }, { id: 'cs2', accountKeys: ['ca1'] }], savingsGoals: [{ id: 'sg1', name: 'bici' }], wishlist: [{ id: 'w1', name: 'cámara' }], budgetPlans: { [financeMonthKey()]: { allocations: [{ id: 'al_1', name: 'súper', amount: 200 }] } }, budgetHistory: [{ month: '2026-01', allocations: [] }],
        investmentAccounts: [{ id: 'iv1', name: 'fondo', contributions: [{ month: '2026-01', amount: 100 }], libro: { eventos: [{ id: 'lb1', fecha: '2026-01-02', tipo: 'ingreso', importe: 100 }, { id: 'lb2', fecha: '2026-01-03', tipo: 'interes', importe: 1 }], fotos: [], cambios: [] }, posiciones: [{ id: 'po1', nombre: 'índice', operaciones: [{ id: 'op1', fecha: '2026-01-02', tipo: 'compra', cantidad: 1, precio: 100 }, { id: 'op2', fecha: '2026-02-02', tipo: 'compra', cantidad: 1, precio: 100 }] }] }] };
    listaCompra = { listas: [{ id: 'lc1', nombre: 'súper', items: [{ id: 'it1', texto: 'leche' }] }, { id: 'lc2', nombre: 'bazar', items: [] }], actual: 'lc1', historial: [{ id: 'hc1', tienda: 'la plaza', fecha: hoy, items: [] }], recetas: [{ id: 're1', nombre: 'lentejas', ingredientes: [] }], plan: { [hoy]: [{ id: 'pt', nombre: 'sopa', momento: 'cena' }] }, aprendido: {}, frecuentes: {} };
    datosCompra();
    links = [{ id: 'ln1', title: 'campus', url: 'https://ejemplo.es', categoryId: 'lk1' }, { id: 'ln2', title: 'mapa', url: 'https://ejemplo.org' }]; linkCategories = [{ id: 'lk1', name: 'estudio' }];
    cultureLists = [{ id: 'cl1', name: 'verano', entryIds: [] }]; collectibles = [{ id: 'co1', name: 'moneda' }]; pedidos = [{ id: 'pe1', nombre: 'libro' }];
    agendaLaboral = { enPrincipal: true, horario: {}, citas: [{ id: 'lab_1', titulo: 'reunión', fecha: hoy, inicio: '09:00' }] };
    centroCarrera = { ofertas: [{ id: 'of1', titulo: 'becaria' }], perfiles: [{ id: 'pf1', nombre: 'datos' }], informes: [{ id: 'if1', titulo: 'junio' }] }; datosCarrera();
    listasPanorama = [{ id: 'ls1', titulo: 'casa', tareas: [{ id: 'lt1', texto: 'pintar', hecha: true, hijos: [{ id: 'lt2', texto: 'brocha', hecha: true, hijos: [] }] }, { id: 'lt3', texto: 'lijar', hecha: false, hijos: [] }] }]; listasNormalizar();
    papelera = []; invalidarCachesDerivadas(); invSincronizarMovimientos(); invAplicarPrecios(); syncInvestedTotal(); actualizarHistorialPresupuestos();
    // Lo que se rellena al leer por primera vez se rellena ya, para comparar igual con igual.
    getBudgetPlanForMonth(financeMonthKey()); proyectoAbierto = 'pr1'; if (typeof proyectoActual === 'function') proyectoActual(); longtermViewMonth = null;
    __aviso = null;
    return hoy;
})()`);
const FOTO = `JSON.stringify(Object.keys(DATOS_SINCRONIZADOS).filter(k => k !== 'papelera').map(k => { const v = JSON.parse(JSON.stringify(DATOS_SINCRONIZADOS[k][0]() ?? null)); if (k === 'financeProfile') ['invested', 'investedFuera', 'history'].forEach(c => delete v[c]); if (k === 'dayPlanner') Object.values(v.days).forEach(l => l.sort((a, b) => a.time.localeCompare(b.time))); return [k, canonico(v)]; }))`;

const CASOS = {
    deleteEntry: `'e1'`, deleteTripFromManager: `'v1'`, borrarCitaLaboral: `'lab_1'`, borrarDeSerie: `'e2','serie'`, deleteTripReserva: `'v1','vuelos','r1'`, deleteTripPlace: `'v1','p1'`, deleteItineraryItem: `'v1','i1'`, deleteTripList: `'v1','l1'`, deleteTripListItem: `'v1','l1','li1'`,
    deletePlannerItem: `'pl1',0`, deleteBacklogTask: `'b1'`, deleteRecurringTask: `'rt1'`, listaBorrarCaja: `'ls1'`, listaQuitarHechas: `'ls1'`, deleteHabit: `'h1'`, eliminarNotaSuelta: `'n1'`, deleteInboxItem: `'in1'`, deletePrompt: `'pm1'`,
    deleteSubject: `'s1'`, removeSubjectItem: `'s1','exams',0`, removeScheduleBlock: `'lun',0`, deleteQuickNote: `'qn1'`, borrarCuatri: `'q1'`, borrarCarrera: ``, borrarEstMazo: `'m1'`, borrarEstTarjeta: `'ta1'`, estTemaQuitar: `'te1'`, borrarTest: `'tt1'`,
    borrarClaseProfe: `'c1'`, borrarSesionProfe: `'se1'`, borrarColumnaProfe: `'ev1'`, profeBorrarAlumno: `'al1'`, profeBorrarDeber: `'db1'`, profeBorrarPlantilla: `'pt1'`,
    deleteFinanceProTransaction: `'tx1'`, deleteFinanceProCategory: `'k1'`, deleteFinanceProRule: `'ru1'`, deleteFinanceProProgramado: `'pg1'`, eliminarCuentaPro: `'extra'`, borrarHistoricoFuente: `'h1'`,
    deleteFinanceCustomAccount: `'ca1'`, deleteFinanceSavingsGoal: `'sg1'`, removeWishlistItem: `'w1'`, removeBudgetAllocation: `'al_1'`, deleteBudgetHistoryMonth: `'2026-01'`, deleteInvestmentAccount: `'iv1'`, borrarInvOperacion: `'iv1','po1','op1'`, borrarInvApunte: `'iv1','lb1'`, borrarInvPosicion: `'iv1','po1'`,
    suscripcionBorrar: `'sub1'`, borrarCompraHistorial: `'hc1'`, borrarCompraItem: `'it1'`, compraBorrarLista: `'lc2'`, borrarReceta: `'re1'`, borrarPlato: `currentPlannerDayKey(),'pt'`, borrarCategoriaEnlace: `'lk1'`, deleteLink: `'ln1'`,
    borrarProyectoTarea: `'t1'`, proyectoQuitarApunte: `'d1'`, proyectoQuitarFase: `'f1'`, deleteCultureList: `'cl1'`, deleteCollectible: `'co1'`, borrarPedido: `'pe1'`, quitarOfertaCarrera: `'of1'`, quitarPerfilCarrera: `'pf1'`, quitarInformeCarrera: `'if1'`, deleteTagEverywhere: `'casa'`,
};

for (const [fn, args] of Object.entries(CASOS)) test(`${fn}: borra sin preguntar y al deshacer queda todo igual`, async () => {
    sembrar();
    const antes = run(FOTO);
    try { await run(`${fn}(${args})`); } catch (e) { if (/ha preguntado/.test(e.message)) throw e; }
    assert.notEqual(run(FOTO), antes, 'no ha borrado nada');
    assert.equal(run('papelera.length'), 1);
    assert.ok(run('papelera[0].nombre.length') > 1 && !/undefined|null/.test(run('papelera[0].nombre')));
    assert.equal(await run('papeleraRestaurar(papelera[0].id)'), true);
    const a = JSON.parse(antes), d = JSON.parse(run(FOTO));
    a.forEach(([k, v], i) => assert.equal(d[i][1], v, k));
    assert.equal(run('papelera.length'), 0);
});

// El DOM de mentira hace fallar algún pintado después de borrar; aquí solo importan los datos.
const borrar = async id => { try { await run(`deleteEntry('${id}')`); } catch { } };

test('todas las funciones de la lista existen y están envueltas', () => {
    const mal = JSON.parse(run(`JSON.stringify(Object.keys(PAPELERA_BORRADOS).filter(k => !window[k]?.conPapelera))`));
    assert.deepEqual(mal, []);
    const sinCaso = JSON.parse(run(`JSON.stringify(Object.keys(PAPELERA_BORRADOS))`)).filter(k => !(k in CASOS));
    assert.deepEqual(sinCaso.sort(), ['borrarInvInteres', 'financeProQuitarSobrantes', 'listaBorrarTarea']);
});

test('lo que cambió después de borrar se respeta, y lo que iba dentro de algo borrado avisa', async () => {
    sembrar();
    await run(`deleteTripPlace('v1','p1')`);
    run(`entries.find(e => e.id === 'v1').title = 'Oporto'`);
    await run(`deleteTripFromManager('v1')`);
    assert.equal(await run(`papeleraRestaurar(papelera.find(x => x.tipo === 'lugar').id)`), false);
    assert.equal(run('papelera.length'), 2);
    await run(`papeleraRestaurar(papelera.find(x => x.tipo === 'viaje').id)`);
    assert.equal(await run(`papeleraRestaurar(papelera[0].id)`), true);
    assert.deepEqual(JSON.parse(run(`JSON.stringify([entries.find(e => e.id === 'v1').title, entries.find(e => e.id === 'v1').places.length])`)), ['Oporto', 1]);
});

test('si Finanzas no puede guardar, el movimiento sigue y la papelera queda vacía', async () => {
    sembrar();
    run(`saveData = async () => { throw new Error('x'); }`);
    await run(`deleteFinanceProTransaction('tx1')`);
    run(`saveData = async () => true`);
    assert.deepEqual(JSON.parse(run(`JSON.stringify([financePro.transactions.length, papelera.length])`)), [2, 0]);
});

test('se va sola a los 30 días y no crece sin límite', async () => {
    sembrar();
    await borrar('e1');
    run(`papelera[0].cuando = new Date(Date.now() - 31 * 864e5).toISOString(); papeleraLimpiar()`);
    assert.equal(run('papelera.length'), 0);
    run(`for (let i = 0; i < 260; i++) entries.push({ id: 'z' + i, type: 'event', title: 'z' + i, date: '2026-01-01', notes: 'x'.repeat(i > 250 ? 90000 : 10) })`);
    for (let i = 0; i < 260; i++) await borrar('z' + i);
    assert.ok(run('papelera.length') <= 200 && run('JSON.stringify(papelera).length') < 520000, String(run('papelera.length')));
    assert.equal(run('papelera[0].nombre'), 'z259');
});

// Dos dispositivos: cada uno parte de la misma base; se funde lo que dejó el otro en la nube.
const fundir = (base, local, nube) => { ctx.__f = { base, local, nube }; return JSON.parse(run(`(() => { const F = JSON.parse(JSON.stringify(__f)); datosBase = F.base; entries = F.local.entries; papelera = F.local.papelera; aplicarFusionConNube(F.nube); return JSON.stringify({ entries, papelera }); })()`)); };
const estado = () => JSON.parse(run('JSON.stringify({ entries, papelera })'));
test('lo borrado en un dispositivo no reaparece y lo recuperado no se vuelve a borrar', async () => {
    sembrar();
    const base = estado();
    await borrar('e1');
    const borrado = estado();
    let otro = fundir(base, base, borrado);
    assert.equal(otro.entries.some(e => e.id === 'e1'), false);
    assert.equal(otro.papelera.length, 1);
    // El otro lo recupera desde su papelera y este, que lo borró, lo recibe de vuelta.
    run('entries = JSON.parse(JSON.stringify(entries))');
    await run(`papeleraRestaurar(papelera[0].id)`);
    const recuperado = estado();
    const aqui = fundir(borrado, borrado, recuperado);
    assert.equal(aqui.entries.some(e => e.id === 'e1'), true);
    assert.equal(aqui.papelera.length, 0);
    otro = fundir(recuperado, recuperado, aqui);
    assert.equal(otro.entries.some(e => e.id === 'e1'), true);
    // Vaciar en uno no la devuelve desde el otro.
    assert.equal(fundir(borrado, borrado, { ...borrado, papelera: [] }).papelera.length, 0);
});

test('borrar los datos de alumnos de fin de curso no deja a ninguno en la papelera', () => {
    const t = readFileSync(new URL('../js/bajo-demanda/profesorado-aula.js', import.meta.url), 'utf8');
    assert.match(t, /clases\.forEach\(profeQuitarDatosAlumnos\);[\s\S]{0,200}papelera = papelera\.filter\(p => !\['alumno', 'columna de notas'\]/);
});
