// «Tu gente» en el iPhone: js/bajo-demanda/gente.js calcula (quién es quién, planes, cuentas) y cambia las fichas; aquí
// se le da lo que en la web pone el resto de la app y se devuelve como datos. Las funciones copiadas tienen que ser
// iguales que las de la web: pruebas/gente-ios.mjs lo comprueba.
var entries = [], notes = [], perfilPersonal = null, gruposGastos = [], socialYo = null, blurFinances = false, socialGente = true;
// copiadas-inicio
// js/nucleo.js
const isoLocal = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const FMT_FECHAS = new Map();
function todayISO() { return isoLocal(new Date()); }
function fechaEs(fecha, opciones) {
    const d = fecha instanceof Date ? fecha : new Date(fecha + 'T12:00:00');
    if (isNaN(d)) return 'Invalid Date';
    const clave = JSON.stringify(opciones);
    let f = FMT_FECHAS.get(clave);
    if (!f) FMT_FECHAS.set(clave, f = new Intl.DateTimeFormat('es-ES', opciones));
    return f.format(d);
}
function isCalendarLogEntry(e) {
    return !!(e && (e.calendarLog === true || /^(weekly_task_done_|planner_done_|recurring_done_)/.test(e.id || '')));
}
// js/servicios.js
const servDia = iso => new Date(iso + 'T12:00:00');
const servMasDias = (iso, k) => { const d = servDia(iso); d.setDate(d.getDate() + k); return isoLocal(d); };
// js/calendario.js
function cumpleEnAnio(birthDate, anio) {
    const md = String(birthDate).slice(5, 10), y = Number(anio);
    return `${anio}-${md === '02-29' && new Date(y, 1, 29).getMonth() !== 1 ? '02-28' : md}`;
}
function aniosQueCumple(e, date) {
    const n = e.birthDate && !e.sinAnio ? Number(String(date).slice(0, 4)) - parseInt(e.birthDate.split('-')[0]) : null;
    return n >= 0 ? n : null;
}
function repiteToca(e, iso) {
    const r = e?.repite, base = e?.date || '';
    if (!r || !base || iso < base) return false;
    if (iso === base) return true;
    if ((r.hasta && iso > r.hasta) || (r.salvo || []).includes(iso)) return false;
    if (r.cada === 'dia') return true;
    const dia = f => new Date(f + 'T12:00:00').getDay();
    if (r.cada === 'semana') return (r.dias?.length ? r.dias : [dia(base)]).includes(dia(iso));
    const ancla = r.ancla || base;
    if (r.cada === 'anio') return cumpleEnAnio(ancla, iso.slice(0, 4)) === iso;
    if (r.cada !== 'mes') return false;
    const ultimo = new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)), 0).getDate();
    return Number(iso.slice(8)) === Math.min(Number(ancla.slice(8, 10)), ultimo);
}
function repiteOcurrencia(e, iso) {
    return iso === e.date ? e : { ...e, id: `${e.id}@${iso}`, date: iso, _serie: e.id, _primero: e.date };
}
function repiteEntre(e, desde, hasta, max = 400) {
    const dias = [], d = new Date((desde > e.date ? desde : e.date) + 'T12:00:00');
    for (let n = 0; n < 800 && dias.length < max; n++, d.setDate(d.getDate() + 1)) {
        const iso = isoLocal(d);
        if ((hasta && iso > hasta) || (e.repite.hasta && iso > e.repite.hasta && iso > e.date)) break;
        if (repiteToca(e, iso)) dias.push(repiteOcurrencia(e, iso));
    }
    return dias;
}
function repiteTexto(e) {
    const r = e?.repite;
    if (!r) return '';
    const NOMBRES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
    const ancla = r.ancla || e._primero || e.date;
    const dias = [...(r.dias?.length ? r.dias : [new Date(ancla + 'T12:00:00').getDay()])].sort((a, b) => (a + 6) % 7 - (b + 6) % 7).map(d => NOMBRES[d]);
    const base = r.cada === 'dia' ? 'cada día'
        : r.cada === 'semana' ? (dias.length === 7 ? 'cada día' : `cada ${dias.length > 1 ? dias.slice(0, -1).join(', ') + ' y ' : ''}${dias[dias.length - 1]}`)
        : r.cada === 'mes' ? `cada mes, el día ${Number(ancla.slice(8, 10))}` : `cada año, el ${fechaEs(ancla, { day: 'numeric', month: 'long' })}`;
    return base + (r.hasta ? `, hasta el ${fechaEs(r.hasta, { day: 'numeric', month: 'long', year: 'numeric' })}` : '');
}
// js/notas-objetivos.js
function cartaCerrada(n) { return !!n?.carta && !n.carta.abierta; }
// js/social.js
function miMiembro(g) { return g.miembros.find(m => m.user_id === socialYo) || null; }
const aCentimos = x => Math.round(Number(x) * 100);
function saldosGrupo(g) {
    const s = Object.fromEntries(g.miembros.map(m => [m.id, 0]));
    g.gastos.forEach(x => {
        const signo = x.tipo === 'ingreso' ? -1 : 1;
        if (s[x.pagado_por] !== undefined) s[x.pagado_por] += signo * aCentimos(x.importe);
        (x.reparto || []).forEach(r => { if (s[r.miembro] !== undefined) s[r.miembro] -= signo * aCentimos(r.importe); });
    });
    return s;
}
function comoSaldar(g) {
    const s = saldosGrupo(g);
    const deudores = Object.entries(s).filter(([, v]) => v < 0).map(([id, v]) => ({ id, v: -v })).sort((a, b) => b.v - a.v);
    const acreedores = Object.entries(s).filter(([, v]) => v > 0).map(([id, v]) => ({ id, v })).sort((a, b) => b.v - a.v);
    const pagos = [];
    let i = 0, j = 0;
    while (i < deudores.length && j < acreedores.length) {
        const c = Math.min(deudores[i].v, acreedores[j].v);
        if (c > 0) pagos.push({ de: deudores[i].id, a: acreedores[j].id, centimos: c });
        deudores[i].v -= c; acreedores[j].v -= c;
        if (!deudores[i].v) i++;
        if (!acreedores[j].v) j++;
    }
    return pagos;
}
// copiadas-fin

(function () {
    var campos = {}, error = '', abierta = null, mensaje = '';
    var g = globalThis;
    // Los formularios de la web se leen con getElementById: aquí, de lo que manda la app.
    g.document = { getElementById: function (id) { return id in campos ? { value: campos[id] } : null; } };
    g.enfocarSiTeclado = function () {}; g.closeModal = function () {}; g.pintarSocial = function () {}; g.openSheet = function () {};
    g.showToast = function (t, mal) { if (mal) error = t; };
    g.genteGuardar = function (t) { mensaje = t || ''; };
    g.openPersona = function (clave) { abierta = clave; };

    var lee = function (t, si) { var v = t ? JSON.parse(t) : null; return v === null || v === undefined ? si : v; };
    var corta = function (f) { return f ? genteFecha(f) : 'sin fecha'; };
    var plan = function (x) {
        var e = x.e;
        return { id: String(e.id), titulo: e.title || e.destination || 'plan', tipo: e.type === 'travel' ? 'viaje' : 'evento', fecha: x.f || '',
            meta: [e.type === 'travel' ? 'viaje' : '', corta(x.f), e.repite ? repiteTexto(e) : ''].filter(Boolean).join(', ') };
    };
    var limpio = function (n) { return String(n.content || '').replace(/<[^>]*>/g, ' ').trim(); };
    var buscar = function (clave) { return genteLista().find(function (p) { return p.clave === clave; }); };

    g.__gente = {
        cargar: function (e, n, p, tapar) { entries = lee(e, []); notes = lee(n, []); perfilPersonal = lee(p, null); blurFinances = !!tapar; return true; },
        grupos: function (t, yo) { gruposGastos = lee(t, []); socialYo = yo; return true; },
        lista: function () {
            var lista = genteLista(), hoy = todayISO();
            return JSON.stringify({
                personas: lista.map(function (p) {
                    var c = genteCumple(p), x = gentePlanes(p);
                    var detalle = [p.reg && p.reg.relacion, c && c.faltan <= 30 ? (c.faltan ? 'cumple el ' + genteFecha(c.prox) : 'hoy es su cumpleaños') : '',
                        x.futuros[0] && x.futuros[0].f ? 'próximo plan, ' + genteFecha(x.futuros[0].f) : x.pasados[0] ? 'último plan, ' + genteFecha(x.pasados[0].f) : ''].filter(Boolean).join('. ');
                    return { clave: p.clave, nombre: p.nombre, detalle: detalle ? detalle + '.' : c ? 'cumple el ' + genteFecha(c.prox) + '.' : '', oculta: !!(p.reg && p.reg.oculta),
                        busca: Array.from(p.normas).concat(genteNorm(p.reg && p.reg.relacion)).join(' ') };
                }),
                parecidas: genteParecidas(lista).slice(0, 3).map(function (x) { return { a: x[0].clave, b: x[1].clave, nombreA: x[0].nombre, nombreB: x[1].nombre }; })
            });
        },
        ficha: function (clave) {
            var p = buscar(clave);
            if (!p) return 'null';
            var r = p.reg || {}, c = genteCumple(p), x = gentePlanes(p);
            return JSON.stringify({
                clave: p.clave, nombre: p.nombre, alias: r.alias || [], relacion: r.relacion || '', gustos: r.gustos || '', evitar: r.evitar || '', notas: r.notas || '', oculta: !!r.oculta,
                cumple: c ? fechaEs(p.cumple.birthDate || p.cumple.date, { day: 'numeric', month: 'long' }) + ', ' + (c.faltan ? 'en ' + c.faltan + (c.faltan === 1 ? ' día' : ' días') : 'es hoy') + (c.anios ? '. cumple ' + c.anios : '') + '.' : '',
                regalos: (r.regalos || []).map(function (q) { return { id: q.id, texto: q.texto, hecho: !!q.hecho, meta: q.hecho ? 'regalado' + (q.fecha ? ' el ' + genteFecha(q.fecha) : '') + '.' : '' }; }),
                posibles: p.posibles.map(function (e) {
                    return e._nota ? { id: String(e.id), titulo: e.title || limpio(e).slice(0, 60) || 'nota', tipo: 'nota', fecha: '', meta: 'nota' }
                        : e.g ? { id: String(e.id), titulo: e.g.nombre, tipo: 'grupo', fecha: '', meta: 'grupo de gastos' }
                        : plan({ e: e, f: e.date || e.startDate || '' });
                }),
                futuros: x.futuros.map(plan), pasados: x.pasados.map(plan),
                cuentas: genteCuentas(p).map(function (q) { return { id: q.g.id, titulo: q.g.nombre, centimos: q.centimos }; }),
                enNotas: p.notas.map(function (n) { return { id: String(n.id), titulo: n.title || limpio(n).slice(0, 60) || 'nota', tipo: 'nota', fecha: '', meta: n.date ? genteFecha(String(n.date).slice(0, 10)) : '' }; }),
                tapar: blurFinances
            });
        },
        // Un cambio pedido por la app: lo hace gente.js y vuelve solo lo que cambia en `personas`, campo a campo.
        cambiar: function (t) {
            var d = JSON.parse(t), antes = genteDatos().reduce(function (m, p) { m[p.id] = JSON.parse(JSON.stringify(p)); return m; }, {});
            campos = {}; error = ''; mensaje = ''; abierta = null;
            var p = d.clave ? buscar(d.clave) : null, otra = d.otra ? buscar(d.otra) : null;
            if (d.clave && !p) return JSON.stringify({ error: 'Esa persona ya no está.' });
            genteFicha = d.clave || null;
            if (d.que === 'marcar') genteMarcar(p, d.id, !!d.es);
            else if (d.que === 'regaloNuevo') { campos['gente-regalo'] = d.texto || ''; genteRegaloNuevo(p); }
            else if (d.que === 'regaloMarcar' || d.que === 'regaloQuitar') genteRegalo(p, d.id, d.que === 'regaloQuitar' ? 'quitar' : 'marcar');
            else if (d.que === 'distintas' && otra) genteDistintas(p, otra);
            else if (d.que === 'unir' && otra) genteUnir(p, otra);
            else if (d.que === 'ocultar') genteOcultar(d.clave);
            else if (d.que === 'guardar') { ['nombre', 'alias', 'relacion', 'gustos', 'evitar', 'notas'].forEach(function (k) { campos['gente-' + k] = d[k] || ''; }); guardarPersona(d.clave || undefined); }
            if (error) return JSON.stringify({ error: error });
            var ahora = genteDatos(), vivas = {}, cambios = [];
            ahora.forEach(function (n) {
                vivas[n.id] = 1;
                var v = antes[n.id] || {}, poner = {}, quitar = [];
                Object.keys(n).forEach(function (k) { if (k !== 'id' && JSON.stringify(n[k]) !== JSON.stringify(v[k])) poner[k] = n[k]; });
                Object.keys(v).forEach(function (k) { if (!(k in n)) quitar.push(k); });
                if (Object.keys(poner).length || quitar.length) cambios.push({ id: n.id, poner: poner, quitar: quitar });
            });
            return JSON.stringify({ cambios: cambios, borrar: Object.keys(antes).filter(function (id) { return !vivas[id]; }), clave: abierta || genteFicha || '', mensaje: mensaje });
        }
    };
})();
