// Pruebas de la fusión entre dispositivos (datos.js) con la app real cargada en Node: node --test pruebas/sincronizar.mjs.
// Las lanza también comprobar.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cargarApp } from './finanzas.mjs';

// El cliente de Supabase de estas pruebas es el que ponga cada una en globalThis.__sb.
const hueco = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : hueco(), apply: () => hueco() });
let nubePrueba = null;
const { ctx, run } = cargarApp({ supabase: { createClient: () => new Proxy({}, { get: (t, k) => nubePrueba?.[k] || hueco()[k] }) }, ponerNube: n => { nubePrueba = n; } });
const fusionar = (base, local, nube) => {
    ctx.__f = { base, local, nube };
    return run(`(() => {
        datosBase = { dayPlanner: JSON.parse(JSON.stringify(__f.base)) };
        dayPlanner = JSON.parse(JSON.stringify(__f.local));
        resetDayPlannerIfNeeded();
        aplicarFusionConNube({ dayPlanner: JSON.parse(JSON.stringify(__f.nube)) });
        return JSON.parse(JSON.stringify(dayPlanner));
    })()`);
};
const hoy = run('currentPlannerDayKey()'), ayer = run('currentPlannerDayKey(new Date(), -1)');
const tarea = extra => ({ id: 'planner_1', title: 'llamar', notes: '', done: false, ...extra });

test('una tarea marcada en el ordenador sigue marcada cuando el móvil la arrastra a hoy', () => {
    const r = fusionar({ days: { [ayer]: [tarea()] }, backlog: [] },
        { days: { [ayer]: [tarea()] }, backlog: [] },
        { days: { [hoy]: [tarea({ arrastrado: true, done: true, hechaEn: 1 })] }, backlog: [] });
    assert.equal(r.days[hoy].find(t => t.id === 'planner_1')?.done, true);
});

test('una tarea marcada ayer en el ordenador no vuelve a hoy sin marcar', () => {
    const r = fusionar({ days: { [ayer]: [tarea()] }, backlog: [] },
        { days: { [ayer]: [tarea()] }, backlog: [] },
        { days: { [ayer]: [tarea({ done: true, hechaEn: 1 })] }, backlog: [] });
    assert.equal((r.days[hoy] || []).some(t => t.id === 'planner_1' && !t.done), false);
});

test('una tarea marcada en el ordenador y otra añadida en el móvil se quedan las dos', () => {
    const r = fusionar({ days: { [hoy]: [tarea()] }, backlog: [] },
        { days: { [hoy]: [tarea(), { id: 'planner_2', title: 'comprar', notes: '', done: false }] }, backlog: [] },
        { days: { [hoy]: [tarea({ done: true, hechaEn: 1 })] }, backlog: [] });
    assert.equal(r.days[hoy].find(t => t.id === 'planner_1')?.done, true);
    assert.ok(r.days[hoy].some(t => t.id === 'planner_2'));
});

const fusionarListas = (base, local, nube) => {
    ctx.__f = { base, local, nube };
    // Se pasa como texto: los arreglos del contexto de la app no son los de Node y deepEqual los daría por distintos.
    return JSON.parse(run(`(() => {
        datosBase = { listasPanorama: JSON.parse(JSON.stringify(__f.base)) };
        listasPanorama = JSON.parse(JSON.stringify(__f.local));
        aplicarFusionConNube({ listasPanorama: JSON.parse(JSON.stringify(__f.nube)) });
        listasNormalizar();
        return JSON.stringify(listasPanorama);
    })()`));
};
const nodo = (id, texto, hijos = [], extra = {}) => ({ id, texto, hecha: false, hijos, ...extra });
const cajas = () => [
    { id: 'lst_a', titulo: 'casa', tareas: [nodo('lt_1', 'pintar', [nodo('lt_2', 'comprar pintura')])] },
    { id: 'lst_b', titulo: 'trabajo', tareas: [nodo('lt_3', 'informe')] },
];

test('listas: dos dispositivos que tocan cajas distintas no se pisan', () => {
    const local = cajas(); local[0].tareas[0].hijos[0].hecha = true;
    const nube = cajas(); nube[1].tareas.push(nodo('lt_4', 'llamar'));
    const r = fusionarListas(cajas(), local, nube);
    assert.equal(r.find(c => c.id === 'lst_a').tareas[0].hijos[0].hecha, true);
    assert.deepEqual(r.find(c => c.id === 'lst_b').tareas.map(t => t.id), ['lt_3', 'lt_4']);
});

test('listas: una subtarea añadida en cada lado a la misma tarea se quedan las dos', () => {
    const local = cajas(); local[0].tareas[0].hijos.push(nodo('lt_5', 'rodillo'));
    const nube = cajas(); nube[0].tareas[0].hijos.push(nodo('lt_6', 'cinta'));
    const r = fusionarListas(cajas(), local, nube);
    assert.deepEqual(r[0].tareas[0].hijos.map(t => t.id), ['lt_2', 'lt_5', 'lt_6']);
});

test('listas: una caja borrada en un lado y sin tocar en el otro se va', () => {
    const local = cajas().slice(0, 1);
    const r = fusionarListas(cajas(), local, cajas());
    assert.deepEqual(r.map(c => c.id), ['lst_a']);
});

test('listas: una tarea movida de padre en un lado y editada en el otro no sale dos veces', () => {
    const local = cajas(); const [sub] = local[0].tareas[0].hijos.splice(0, 1); local[1].tareas.push(sub);
    const nube = cajas(); nube[0].tareas[0].hijos[0].texto = 'comprar pintura blanca';
    const r = fusionarListas(cajas(), local, nube);
    const ids = JSON.stringify(r).match(/"lt_2"/g) || [];
    assert.equal(ids.length, 1);
});

test('un trabajo que cambia de fecha no deja su tarea vieja arrastrándose (inglés a las 17:45, 25-11)', () => {
    const entrega = run('currentPlannerDayKey(new Date(), 2)');
    run(`studies = { subjects: [{ id: 's_ing', name: 'Inglés.', exams: [], assignments: [{ id: 'w1', title: 'Task 2', date: '${entrega}', time: '17:45', done: false }] }], schedule: {} }`);
    const vieja = extra => ({ id: 'planner_assign_w1', time: '17:45', title: 'trabajo pendiente. Task 2', notes: '', done: false,
        arrastrado: true, fechaPrevista: '2026-11-20', linkedAssignmentId: 'w1', ...extra });
    const nueva = { id: 'planner_assign_w1', time: '17:45', title: 'trabajo pendiente. Task 2', notes: '', done: false, arrastrado: false, linkedAssignmentId: 'w1' };
    const r = fusionar({ days: { [hoy]: [vieja()] }, backlog: [] },
        { days: { [entrega]: [nueva] }, backlog: [] },
        { days: { [hoy]: [vieja({ title: 'Entrega: Task 2' })] }, backlog: [] });
    const copias = Object.entries(r.days).flatMap(([dia, l]) => l.filter(t => t.id === 'planner_assign_w1').map(() => dia));
    assert.deepEqual(copias, [entrega]);
});

test('con la sesión cerrada desde otro dispositivo, guardar no falla: queda pendiente y avisa', async () => {
    const r = await run(`(async () => {
        const antes = doSaveData;
        let guardada = false, avisos = 0;
        const copiaAntes = guardarCopiaLocal, avisoAntes = avisarSesionCerrada;
        copiaUid = 'usuario_prueba';
        datosBase = datosBase || {};
        // sb es un objeto de mentira en estas pruebas: doSaveData falla como cuando getUser no trae usuario.
        doSaveData = async () => { throw Object.assign(new Error('No hay sesión activa'), { sinSesion: true }); };
        guardarCopiaLocal = async () => { guardada = copiaPendiente; };
        avisarSesionCerrada = () => { avisos++; };
        let fallo = null;
        try { await saveData(); } catch (e) { fallo = String(e.message || e); }
        doSaveData = antes; guardarCopiaLocal = copiaAntes; avisarSesionCerrada = avisoAntes;
        const pendiente = copiaPendiente;
        copiaPendiente = false; copiaUid = null;
        return JSON.stringify({ fallo, guardada, avisos, pendiente });
    })()`);
    assert.deepEqual(JSON.parse(r), { fallo: null, guardada: true, avisos: 1, pendiente: true });
});

// Los casos se pasan como texto: los arreglos del contexto de la app no son los de Node.
const tres = (base, local, nube) => { ctx.__t = JSON.stringify([base, local, nube]); return JSON.parse(run('JSON.stringify(fusionarTresBandas(...JSON.parse(__t)))')); };

test('listas sin id: lo añadido en cada dispositivo se queda, y lo quitado en uno se quita', () => {
    const c = (dia, hora) => ({ dia, hora });
    assert.deepEqual(tres([c(1, '9')], [c(1, '9'), c(2, '10')], [c(1, '9'), c(3, '11')]), [c(1, '9'), c(2, '10'), c(3, '11')]);
    assert.deepEqual(tres([c(1, '9'), c(2, '9')], [c(2, '9'), c(4, '9')], [c(1, '9'), c(2, '9'), c(3, '9')]), [c(2, '9'), c(4, '9'), c(3, '9')]);
    // El mismo añadido en los dos no sale dos veces.
    assert.deepEqual(tres([], [c(1, '9')], [c(1, '9'), c(2, '9')]), [c(1, '9'), c(2, '9')]);
    // Un hito marcado en cada lado: mismo largo, se comparan puesto a puesto.
    const h = (t, hecho) => ({ t, hecho });
    assert.deepEqual(tres([h('a', false), h('b', false)], [h('a', true), h('b', false)], [h('a', false), h('b', true)]), [h('a', true), h('b', true)]);
    // Quitar uno y añadir otro en un lado mientras el otro edita: nada se mezcla entre elementos distintos.
    assert.deepEqual(tres(['x', 'y'], ['y', 'z'], ['x', 'w']), ['z', 'w']);
});

test('una tarea pasada a mañana en un dispositivo y editada en el otro queda una vez, con los dos cambios', () => {
    const manana = run('currentPlannerDayKey(new Date(), 1)');
    const r = fusionar({ days: { [hoy]: [tarea()] }, backlog: [] },
        { days: { [hoy]: [], [manana]: [tarea()] }, backlog: [] },
        { days: { [hoy]: [tarea({ title: 'llamar a Marta' })] }, backlog: [] });
    const donde = Object.entries(r.days).flatMap(([d, l]) => l.filter(t => t.id === 'planner_1').map(t => [d, t.title]));
    assert.deepEqual(donde, [[manana, 'llamar a Marta']]);
});

test('comparar dos valores da lo mismo que comparar su JSON con las claves ordenadas', () => {
    assert.equal(run(`(() => {
        const canonico = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, c) => (o[c] = x[c], o), {}) : x);
        let s = 7; const azar = n => (s = (s * 1103515245 + 12345) % 2147483648) % n;
        const hojas = [0, -0, 1, 1.5, NaN, Infinity, '', 'a', 'b', true, false, null, undefined];
        const crear = h => { const t = azar(h > 0 ? 5 : 3); if (t < 3) return hojas[azar(hojas.length)];
            if (t === 3) return Array.from({ length: azar(4) }, () => crear(h - 1));
            const o = {}; for (let i = azar(4); i > 0; i--) o['abcd'[azar(4)]] = crear(h - 1); return o; };
        let mal = 0, iguales = 0;
        for (let i = 0; i < 40000; i++) {
            const a = crear(3), b = i % 2 ? crear(3) : (a === undefined ? a : JSON.parse(canonico(a)));
            const esperado = canonico(a) === canonico(b);
            iguales += esperado;
            if (mismoValor(a, b) !== esperado) mal++;
        }
        const f = new Date(5); if (!mismoValor({ f }, { f: f.toJSON() })) mal++;
        return iguales > 15000 ? mal : -1;
    })()`), 0);
});

// Un servidor pequeño en memoria para probar doSaveData entero.
const conNube = async (preparar, guion) => {
    ctx.__log = [];
    return JSON.parse(await run(`(async () => {
        const huella = v => 'h' + JSON.stringify(v);
        const nube = { fila: ${JSON.stringify(preparar)}, copias: [], log: [], fallar: null };
        const todas = () => Object.fromEntries(Object.entries(nube.fila).map(([k, v]) => [k, huella(v)]));
        const copia = v => JSON.parse(JSON.stringify(v));
        const cadena = tabla => { const e = { op: 'select', datos: null }; const p = new Proxy(function () {}, { get: (t, k) => {
            if (k === 'then') return (ok) => { if (tabla !== 'bitacora_snapshots') return ok({ data: null, error: null });
                if (e.op === 'insert') { if (nube.fallar === 'copia') return ok({ error: { message: 'sin sitio' } }); nube.copias.push(copia(e.datos)); return ok({ error: null }); }
                return ok({ data: nube.copias.map((c, i) => ({ id: i })), error: null }); };
            return (...a) => { if (k === 'insert') { e.op = 'insert'; e.datos = a[0]; } return p; }; } }); return p; };
        ponerNube({ auth: { getUser: async () => ({ data: { user: { id: 'u' } }, error: null }) }, from: cadena, rpc: async (n, a) => {
            if (n === 'leer_bitacora') { nube.log.push('todo'); return { data: { data: copia(nube.fila), huellas: todas() }, error: null }; }
            if (n === 'leer_bitacora_cambios') { const h = todas(), d = {}; Object.keys(h).forEach(k => { if (a.p_huellas[k] !== h[k]) d[k] = copia(nube.fila[k]); }); nube.log.push(Object.keys(d).sort().join()); return { data: { data: d, huellas: h }, error: null }; }
            if (n === 'guardar_bitacora') { if (nube.fallar === 'escribir') { nube.fallar = null; return { error: { message: 'error del servidor' } }; }
                const h = todas(); if (Object.entries(a.p_huellas).some(([k, v]) => (h[k] || '') !== v)) return { data: false, error: null };
                Object.assign(nube.fila, copia(a.p_patch)); return { data: true, error: null }; }
            return { data: null, error: null }; } });
        copiaUid = 'u'; copiaPendiente = false; nubeVista = null; semanaCopiada = ''; lecturaPorCambios = true;
        Object.keys(DATOS_SINCRONIZADOS).forEach(k => { if (k in nube.fila) DATOS_SINCRONIZADOS[k][1](copia(nube.fila[k])); });
        ponerDatosBase(Object.fromEntries(Object.keys(DATOS_SINCRONIZADOS).map(k => [k, clonarDatos(DATOS_SINCRONIZADOS[k][0]())])));
        const respirar = async () => { for (let i = 0; i < 20; i++) await null; };
        try { return JSON.stringify(await (${guion})(nube, respirar)); } finally { ponerNube(null); copiaUid = null; datosBase = null; nubeVista = null; semanaCopiada = ''; }
    })()`));
};
const FILA = { notes: [{ id: 'n1', text: 'uno' }], userName: 'Ana', links: [], _meta: { lastSnapshotWeek: '' }, apuntes: [] };

test('la copia semanal se guarda con los datos, una vez, y si falla se reintenta', async () => {
    const r = await conNube(FILA, `async (nube, respirar) => {
        nube.fallar = 'copia';
        notes.push({ id: 'n2', text: 'dos' }); await doSaveData(); await respirar();
        const trasFallo = [nube.copias.length, nube.fila._meta.lastSnapshotWeek];
        nube.fallar = null;
        notes.push({ id: 'n3', text: 'tres' }); await doSaveData(); await respirar();
        const hecha = [nube.copias.length, nube.copias[0]?.data.notes.length, nube.copias[0]?.week_key === isoWeekKey()];
        notes.push({ id: 'n4', text: 'cuatro' }); await doSaveData(); await respirar();
        return { trasFallo, hecha, final: [nube.copias.length, nube.fila._meta.lastSnapshotWeek === isoWeekKey()] };
    }`);
    assert.deepEqual(r, { trasFallo: [0, ''], hecha: [1, 3, true], final: [1, true] });
});

test('guardar baja solo los bloques que han cambiado, y lo que cambia otro dispositivo llega', async () => {
    const r = await conNube(FILA, `async (nube) => {
        semanaCopiada = nube.fila._meta.lastSnapshotWeek = isoWeekKey();
        notes[0].text = 'uno y medio'; await doSaveData();
        await doSaveData();
        nube.fila.links = [{ id: 'l1', url: 'x' }];
        userName = 'Ana María'; await doSaveData();
        return { log: nube.log, links: links.length, fila: [nube.fila.notes[0].text, nube.fila.userName, nube.fila.links.length] };
    }`);
    assert.equal(r.log[0], 'todo');
    // En la primera se escriben también los bloques que la cuenta aún no tenía; a partir de ahí, solo lo cambiado.
    assert.equal(r.log[1].includes('userName'), false);
    assert.equal(r.log[2], 'links');
    assert.equal(r.links, 1);
    assert.deepEqual(r.fila, ['uno y medio', 'Ana María', 1]);
});

test('un guardado que falla después de leer no pisa luego lo que cambió otro dispositivo', async () => {
    const r = await conNube(FILA, `async (nube) => {
        nube.fila.userName = 'Ana (móvil)';
        nube.fallar = 'escribir';
        notes[0].text = 'cambiada aquí';
        let fallo = ''; try { await doSaveData(); } catch (e) { fallo = e.message; }
        nube.fila.userName = 'Ana (móvil, otra vez)';
        await doSaveData();
        return { fallo, fila: [nube.fila.userName, nube.fila.notes[0].text], memoria: userName };
    }`);
    assert.deepEqual(r, { fallo: 'error del servidor', fila: ['Ana (móvil, otra vez)', 'cambiada aquí'], memoria: 'Ana (móvil, otra vez)' });
});
