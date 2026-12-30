// Objetivos en el iPhone: js/objetivos.js mide, propone el nombre y decide qué cambia; aquí se devuelve como datos. Va en
// el mismo contexto que Finanzas (MotorFinanzas.swift), que ya tiene los movimientos y las cuentas. Las funciones copiadas
// tienen que ser iguales que las de la web: pruebas/objetivos-ios.mjs lo comprueba.
// copiadas-inicio
// js/planificador.js
function currentPlannerDayKey(date = new Date(), offsetDays = 0) {
    const d = new Date(date);
    if (d.getHours() < 4) d.setDate(d.getDate() - 1);
    d.setDate(d.getDate() + offsetDays);
    return isoLocal(d);
}
function enPausa(x, iso) { return (x.pausas || []).some(p => iso >= p.desde && iso <= p.hasta); }
function rutinaHoy() { return currentPlannerDayKey(); }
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
function rutinaSemanaEnPausa(h, lunes) {
    for (let i = 0; i < 7; i++) if (enPausa(h, servMasDias(lunes, i))) return true;
    return false;
}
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
// js/servicios.js
const servDia = iso => new Date(iso + 'T12:00:00');
const servMasDias = (iso, k) => { const d = servDia(iso); d.setDate(d.getDate() + k); return isoLocal(d); };
// js/documentos.js
function diasHasta(iso) {
    return Math.round((new Date(iso + 'T12:00:00') - new Date(todayISO() + 'T12:00:00')) / 86400000);
}
// js/notas-objetivos.js
function goalNumber(v) {
    return Number(v || 0).toLocaleString('es-ES', { maximumFractionDigits: 2 });
}
// copiadas-fin
// El guardado de la web repasa los objetivos; aquí lo pide la app (objetivosDatos), que es quien tiene rutinas y notas.
objetivosRevisar = function () { return false; };
(function () {
    var texto = function (h) { return String(h || '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'"); };
    var copia = function (v) { return JSON.parse(JSON.stringify(v)); };
    var dia = function (f) { return fechaEs(f, { day: 'numeric', month: 'short', year: f.slice(0, 4) === todayISO().slice(0, 4) ? undefined : 'numeric' }); };
    // { poner, quitar }: los campos del objetivo que cambian de `antes` a `despues`.
    var diferencia = function (antes, despues) {
        var poner = {}, quitar = [];
        Object.keys(despues).forEach(function (k) { if (despues[k] !== undefined && JSON.stringify(despues[k]) !== JSON.stringify(antes[k])) poner[k] = despues[k]; });
        Object.keys(antes).forEach(function (k) { if (despues[k] === undefined) quitar.push(k); });
        return { poner: poner, quitar: quitar };
    };
    var buscar = function (id) {
        var g = entries.find(function (e) { return String(e.id) === String(id) && e.type === 'goal'; });
        if (!g) throw new Error('Ese objetivo ya no está.');
        return g;
    };
    var uno = function (g) {
        var m = objetivoMedida(g), f = objetivoFuente(g), fin = objetivoFin(g), ref = f && f.refs && f.refs().find(function (r) { return r[0] === g.auto.ref; });
        return {
            id: String(g.id), automatico: !!g.auto, dinero: objetivoEsDinero(g), grupo: f ? f.grupo : 'mano', pct: m.pct === null ? null : m.pct,
            avance: texto(objetivoTextoAvance(g, m)), tiempo: objetivoTextoTiempo(g), vencido: !objetivoHecho(g) && !!fin && fin < todayISO(), fin: fin,
            perdido: !!m.perdido, sinFecha: m.sinFecha || 0, cuenta: f ? f.nombre.replace('.', '') + (ref ? ' («' + ref[1] + '»)' : '') : '',
            contado: (m.items || []).filter(function (x) { return x.titulo; }).slice(0, 12).map(function (x) { return { titulo: String(x.titulo), dia: x.fecha ? dia(x.fecha) : 'sin fecha' }; }),
            llega: !!f && !objetivoHecho(g) && !m.perdido && m.meta > 0 && m.actual >= m.meta && g.auto.reabierto !== m.meta
        };
    };
    var datos = function (habitos, notas, estudios, repaso) {
        habits = (habitos && JSON.parse(habitos)) || [];
        notes = (notas && JSON.parse(notas)) || [];
        studies = (estudios && JSON.parse(estudios)) || { subjects: [] };
        estudiar = (repaso && JSON.parse(repaso)) || null;
    };
    var borrador = function (d) {
        var g = d.id ? buscar(d.id) : null;
        objetivoBorrador = { id: d.id || null, titulo: d.titulo || '', modo: d.modo, fuente: d.fuente || '', ref: d.ref || '', desde: d.desde || '', limite: d.limite || '',
            meta: d.meta || '', actual: d.actual || '', unidad: d.unidad || '', plazo: d.plazo || 'short', hitos: '', etiquetas: '', notas: d.notas || '' };
        return g;
    };
    globalThis.__fin.objetivosDatos = function (a, b, c, d) {
        datos(a, b, c, d);
        var anio = todayISO().slice(0, 4), desdes = [[anio + '-01-01', 'este año']];
        if (todayISO().slice(5, 7) >= '11') desdes.push([objetivoAnio(1), 'en ' + objetivoAnio(1).slice(0, 4)]);
        desdes.push([todayISO(), 'desde hoy'], ['', 'desde siempre']);
        return JSON.stringify({
            objetivos: entries.filter(function (e) { return e.type === 'goal'; }).map(uno),
            fuentes: Object.keys(OBJETIVO_FUENTES).map(function (k) {
                var f = OBJETIVO_FUENTES[k];
                return { id: k, nombre: f.nombre.replace('.', ''), grupo: OBJETIVO_GRUPOS[f.grupo].replace('.', ''), periodo: !!(f.lista || f.periodo), unidad: f.grupo === 'dinero' ? 'euros' : k === 'racha' ? 'días seguidos' : f.varias,
                    refs: f.refs ? f.refs().map(function (r) { return { id: String(r[0]), nombre: String(r[1] || '') }; }) : null };
            }).filter(function (f) { return !f.refs || f.refs.length; }),
            desdes: desdes.map(function (x) { return { id: x[0], nombre: x[1] }; }),
            desdeInicial: todayISO().slice(5, 7) === '12' ? objetivoAnio(1) : anio + '-01-01'
        });
    };
    // Lo que dice el editor mientras se escribe: el nombre propuesto y cuánto llevas ya.
    globalThis.__fin.objetivosVista = function (json) {
        borrador(JSON.parse(json));
        return JSON.stringify({ titulo: objetivoTituloPropuesto(), nota: texto(objetivoVistaPrevia()) });
    };
    // Lo que hace guardarObjetivo en la web, como campos que cambian.
    globalThis.__fin.objetivosGuardar = function (json) {
        var d = JSON.parse(json), g = borrador(d), nuevo = objetivoDeBorrador(), titulo = (d.titulo || '').trim() || objetivoTituloPropuesto();
        if (nuevo.goalType === 'numeric' && !(nuevo.targetValue > 0)) throw new Error('Pon una meta mayor que cero.');
        if (!titulo) throw new Error('Ponle un nombre.');
        var antes = g ? copia(g) : {}, r = g ? copia(g) : { categoryId: 'cat_general', tags: [], milestones: [], date: todayISO(), status: 'Pendiente' };
        r.title = titulo; r.term = objetivoBorrador.plazo; r.notes = d.notas || ''; r.goalType = nuevo.goalType;
        ['targetValue', 'unit', 'auto', 'limite'].forEach(function (k) { if (nuevo[k] === undefined || nuevo[k] === '') delete r[k]; else r[k] = nuevo[k]; });
        if (nuevo.goalType !== 'numeric') delete r.currentValue; else if (!nuevo.auto) r.currentValue = nuevo.currentValue;
        r.type = 'goal';
        var huella = function (x) { return JSON.stringify([Number(x.targetValue) || 0, x.auto && x.auto.fuente, x.auto && x.auto.ref, (x.auto && x.auto.desde) || '']); };
        var misma = !!g && huella(g) === huella(nuevo);
        if (misma && r.auto && g.auto && g.auto.reabierto) r.auto.reabierto = g.auto.reabierto;
        // Subir la meta de uno conseguido lo vuelve a abrir.
        if (g && objetivoHecho(r) && !misma && nuevo.goalType === 'numeric') { r.status = 'En progreso'; delete r.completadoEn; }
        if (!objetivoHecho(r) && nuevo.goalType === 'numeric') {
            if (r.auto) { var m = objetivoMedida(r); if (!m.perdido) r.currentValue = m.actual; }
            if (r.currentValue >= r.targetValue && !(r.auto && r.auto.reabierto === r.targetValue)) objetivoPonerHecho(r);
            else if (r.currentValue > 0) r.status = 'En progreso';
        }
        delete r.type; delete antes.type;
        return JSON.stringify(diferencia(antes, r));
    };
    // Marcar como conseguido, volver a abrir o fijar en «lo primero.»; `llega` guarda también lo que llevaba ese día.
    globalThis.__fin.objetivosCambiar = function (id, que) {
        var g = buscar(id), r = copia(g);
        if (que === 'fijar') { if (r.fijado) delete r.fijado; else r.fijado = true; }
        else if (que === 'abrir') objetivoReabrir(r);
        else { if (r.auto) { var m = objetivoMedida(r); if (!m.perdido) r.currentValue = m.actual; } objetivoPonerHecho(r); }
        return JSON.stringify(diferencia(g, r));
    };
})();
