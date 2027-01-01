// Copia de js/libro-inversion.js hecha por scripts/libro-servidor.mjs: no se edita a mano.
// ============================================================
//  LIBRO DE UNA CUENTA DE INVERSIÓN (01-01-2027): todo su recorrido, cada apunte con su fecha y de dónde sale el dato, para
//  saber cuánto está de verdad en los fondos y cuánto espera en efectivo, qué se perdió al cambiar de fondos y si cuadra
//  con las cifras reales del banco. Vive en financeProfile.investmentAccounts[].libro: { eventos, fotos, cambios, nota }.
//  Solo cálculo, sin pantalla ni variables de la app: el conector usa una copia exacta (supabase/functions/_shared/
//  libro-inversion.js, la hace «node scripts/libro-servidor.mjs»), para que lo que ensaya la IA sea lo que se ve aquí.
// ============================================================
const INV_LIBRO_TIPOS = {
    ingreso: 'ingreso', retirada: 'retirada', compra: 'compra', venta: 'venta', traspaso_sale: 'sale por traspaso', traspaso_entra: 'entra por traspaso',
    comision: 'comisión', interes: 'interés', retencion: 'retención'
};
// Lo que cada apunte hace con el efectivo. Un traspaso entre fondos no pasa por la cuenta.
const INV_LIBRO_EFECTIVO = { ingreso: 1, retirada: -1, compra: -1, venta: 1, traspaso_sale: 0, traspaso_entra: 0, comision: -1, interes: 1, retencion: -1 };
const INV_LIBRO_MAX = 1500;

function invLibroCent(v) { return Math.round((Number(v) || 0) * 100) / 100; }
function invLibroFecha(v) { const t = String(v || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(t) && !isNaN(new Date(t + 'T12:00:00')) ? t : null; }
function invLibroNumero(v) { return v === undefined || v === null || v === '' || !isFinite(Number(v)) ? undefined : Number(v); }
function invLibroFondo(x) { return String(x.isin || x.fondo || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' '); }
function invLibroQuitarVacios(o) { Object.keys(o).forEach(k => { if (o[k] === undefined || o[k] === '' || o[k] === null || o[k] === false) delete o[k]; }); return o; }

// Lo que llega (del conector o de un campo) con su forma fija. Lo que no se entiende no entra, y se dice por qué.
function invLibroLimpiar(crudo, semilla) {
    const texto = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
    const rechazos = [], lista = v => (Array.isArray(v) ? v : []);
    const id = (x, p, i) => texto(x.id, 40) || `${p}${semilla || 'x'}_${i}`;
    const eventos = lista(crudo?.eventos).slice(0, INV_LIBRO_MAX).map((e, i) => {
        const fecha = invLibroFecha(e?.fecha), importe = invLibroNumero(e?.importe), tipo = String(e?.tipo || '');
        const mal = !fecha ? 'la fecha no va como AAAA-MM-DD' : !INV_LIBRO_TIPOS[tipo] ? `«${texto(tipo, 30)}» no es un tipo` : !(importe > 0) ? 'el importe tiene que ser mayor que cero (el tipo ya dice si suma o resta)'
            : /^(compra|venta|traspaso_)/.test(tipo) && !invLibroFondo(e) ? 'falta el fondo' : '';
        if (mal) { rechazos.push(`apunte ${i + 1}: ${mal}`); return null; }
        const part = invLibroNumero(e.participaciones), precio = invLibroNumero(e.precio);
        return invLibroQuitarVacios({
            id: id(e, 'lb_', i), fecha, tipo, importe: invLibroCent(importe), fondo: texto(e.fondo, 90), isin: texto(e.isin, 20).toUpperCase(), participaciones: part > 0 ? part : undefined,
            precio: precio > 0 ? precio : undefined, grupo: texto(e.grupo, 30), efectivoDespues: invLibroNumero(e.efectivo_despues ?? e.efectivoDespues), fuente: texto(e.fuente, 120), nota: texto(e.nota, 200), estimado: e.estimado === true
        });
    }).filter(Boolean);
    const fotos = lista(crudo?.fotos).slice(0, 400).map((f, i) => {
        const fecha = invLibroFecha(f?.fecha);
        let total = invLibroNumero(f?.total), fondos = invLibroNumero(f?.fondos), efectivo = invLibroNumero(f?.efectivo);
        // Con dos de las tres cifras sale la que falta.
        if (total === undefined && fondos !== undefined && efectivo !== undefined) total = fondos + efectivo;
        if (fondos === undefined && total !== undefined && efectivo !== undefined) fondos = total - efectivo;
        if (efectivo === undefined && total !== undefined && fondos !== undefined) efectivo = total - fondos;
        const mal = !fecha ? 'la fecha no va como AAAA-MM-DD' : total === undefined && fondos === undefined && efectivo === undefined ? 'no trae ninguna cifra' : '';
        if (mal) { rechazos.push(`foto ${i + 1}: ${mal}`); return null; }
        if (Math.abs(total - fondos - efectivo) > .02) { rechazos.push(`foto ${i + 1}: ${total} no es ${fondos} más ${efectivo}`); return null; }
        const c = v => v === undefined ? undefined : invLibroCent(v);
        const detalle = lista(f.detalle).slice(0, 30).filter(x => invLibroFondo(x) && invLibroNumero(x.valor) >= 0).map(x => invLibroQuitarVacios({ fondo: texto(x.fondo, 90), isin: texto(x.isin, 20).toUpperCase(), valor: invLibroCent(x.valor) }));
        return invLibroQuitarVacios({ id: id(f, 'lf_', i), fecha, total: c(total), fondos: c(fondos), efectivo: c(efectivo), detalle: detalle.length ? detalle : undefined, fuente: texto(f.fuente, 120), estimado: f.estimado === true });
    }).filter(Boolean);
    const cambios = lista(crudo?.cambios).slice(0, 20).map((c, i) => {
        const desde = invLibroFecha(c?.desde), hasta = invLibroFecha(c?.hasta);
        if (!desde || !hasta || hasta < desde) { rechazos.push(`cambio ${i + 1}: las fechas desde y hasta no valen`); return null; }
        const sinCambio = invLibroNumero(c.sin_cambio ?? c.sinCambio);
        return invLibroQuitarVacios({ id: id(c, 'lc_', i), desde, hasta, de: texto(c.de, 60), a: texto(c.a, 60), sinCambio: sinCambio > 0 ? invLibroCent(sinCambio) : undefined, fuente: texto(c.fuente, 160), nota: texto(c.nota, 300) });
    }).filter(Boolean);
    return { libro: invLibroQuitarVacios({ eventos, fotos, cambios, nota: texto(crudo?.nota, 600) }), rechazos };
}

// modo: reemplazar (el libro entero), anadir (suma, y lo que traiga un id que ya está lo corrige) o quitar (por id).
function invLibroUnir(actual, op) {
    const base = { eventos: [], fotos: [], cambios: [], ...(actual || {}) }, nuevo = op.libro || {};
    if (op.modo === 'reemplazar') return { eventos: [], fotos: [], cambios: [], ...nuevo };
    if (op.modo === 'quitar') { const ids = new Set(op.ids || []); return { ...base, eventos: base.eventos.filter(x => !ids.has(x.id)), fotos: base.fotos.filter(x => !ids.has(x.id)), cambios: base.cambios.filter(x => !ids.has(x.id)) }; }
    const suma = (a, b) => { const m = new Map(a.map(x => [x.id, x])); (b || []).forEach(x => m.set(x.id, x)); return [...m.values()]; };
    return { ...base, eventos: suma(base.eventos, nuevo.eventos), fotos: suma(base.fotos, nuevo.fotos), cambios: suma(base.cambios, nuevo.cambios), ...(nuevo.nota ? { nota: nuevo.nota } : {}) };
}

// Recorre el libro. «envios» son los traspasos que Bitácora tiene en sus movimientos ([{ fecha, importe }], en negativo lo que
// vuelve), para comprobar que lo que salió de tu banco es lo que llegó. El coste sigue el orden de compra (FIFO, el que pide
// Hacienda) y un traspaso se lo lleva al fondo nuevo: no es una venta y no hay ganancia que declarar.
function invLibroCalcular(libro, envios) {
    const C = invLibroCent, avisos = [], ventas = [], fondos = {}, transito = {};
    const porFecha = l => (l || []).map((x, i) => [x, i]).sort((a, b) => a[0].fecha < b[0].fecha ? -1 : a[0].fecha > b[0].fecha ? 1 : a[1] - b[1]).map(x => x[0]);
    const eventos = porFecha(libro?.eventos), fotos = porFecha(libro?.fotos);
    const t = { ingreso: 0, retirada: 0, compra: 0, venta: 0, traspaso_sale: 0, traspaso_entra: 0, comision: 0, interes: 0, retencion: 0 };
    let efectivo = 0, desfase = 0, realizado = 0;
    const de = e => { const k = invLibroFondo(e), f = fondos[k] = fondos[k] || { nombre: '', isin: '', lotes: [], coste: 0 }; if (e.fondo) f.nombre = e.fondo; if (e.isin) f.isin = e.isin; return f; };
    const nombre = f => f.nombre || f.isin;
    // Saca participaciones por orden de compra y devuelve lo que costaron. Sin participaciones en el dato, sale el fondo entero.
    const saca = (f, e) => {
        const hay = f.lotes.reduce((s, l) => s + l.q, 0);
        if (!f.lotes.length) { avisos.push({ fecha: e.fecha, texto: `sale dinero de ${nombre(f)} y no consta que entrara antes.` }); return e.importe; }
        if (!e.participaciones || f.lotes.some(l => !l.q)) {
            if (!e.participaciones) avisos.push({ fecha: e.fecha, texto: `${INV_LIBRO_TIPOS[e.tipo]} de ${nombre(f)} sin participaciones: cuenta como si saliera entero.` });
            const c = f.lotes.reduce((s, l) => s + l.coste, 0); f.lotes = []; return c;
        }
        if (e.participaciones > hay * 1.0001 + 1e-6) avisos.push({ fecha: e.fecha, texto: `salen ${e.participaciones} participaciones de ${nombre(f)} y solo había ${Math.round(hay * 1e6) / 1e6}.` });
        let q = e.participaciones, coste = 0;
        while (q > 1e-9 && f.lotes.length) {
            const l = f.lotes[0], x = Math.min(q, l.q), c = l.coste * x / l.q;
            coste += c; l.coste -= c; l.q -= x; q -= x;
            if (l.q <= 1e-9) { coste += l.coste; f.lotes.shift(); }
        }
        return coste;
    };
    const cuadra = (real, calculado, fecha, fuente) => {
        const d = C(real - calculado);
        if (Math.abs(d) > .02) avisos.push({ fecha, euros: d, texto: `había ${d > 0 ? 'más' : 'menos'} efectivo del que sale de los apuntes${fuente ? ` (${fuente})` : ''}.` });
        desfase = C(desfase + d);
        return real;
    };
    const meses = {};
    const mes = f => meses[f.slice(0, 7)] = meses[f.slice(0, 7)] || { mes: f.slice(0, 7), ingresado: 0 };
    const cierra = f => { const m = mes(f); m.efectivo = C(efectivo); m.invertido = C(t.compra - t.venta); };
    let i = 0;
    const hastaDia = dia => {
        for (; i < eventos.length && eventos[i].fecha <= dia; i++) {
            const e = eventos[i], imp = e.importe, f = invLibroFondo(e) && /^(compra|venta|traspaso_)/.test(e.tipo) ? de(e) : null, clave = e.grupo || e.fecha;
            t[e.tipo] += imp;
            efectivo += INV_LIBRO_EFECTIVO[e.tipo] * imp;
            if (e.participaciones && e.precio && Math.abs(e.participaciones * e.precio - imp) > Math.max(.05, imp * .01)) avisos.push({ fecha: e.fecha, euros: C(imp - e.participaciones * e.precio), texto: `${INV_LIBRO_TIPOS[e.tipo]} de ${nombre(f || { nombre: 'la cuenta' })}: las participaciones por su precio no dan el importe.` });
            if (e.tipo === 'ingreso' || e.tipo === 'retirada') mes(e.fecha).ingresado = C(mes(e.fecha).ingresado + (e.tipo === 'ingreso' ? imp : -imp));
            if (e.tipo === 'compra') f.lotes.push({ q: e.participaciones || 0, coste: imp });
            if (e.tipo === 'venta') { const c = C(saca(f, e)); realizado += imp - c; ventas.push({ fecha: e.fecha, activo: nombre(f), cantidad: e.participaciones || 0, adquisicion: c, transmision: imp, ganancia: C(imp - c) }); }
            if (e.tipo === 'traspaso_sale') { const x = transito[clave] = transito[clave] || { coste: 0, importe: 0, fecha: e.fecha }; x.coste += saca(f, e); x.importe += imp; x.fecha = e.fecha; }
            if (e.tipo === 'traspaso_entra') {
                // Sin grupo, la entrada es de la salida más antigua que siga en camino: suelen ser de días distintos.
                const k = transito[clave] || e.grupo ? clave : Object.keys(transito).find(c => transito[c].importe > .02), x = transito[k];
                if (!x || x.importe <= 0) { avisos.push({ fecha: e.fecha, texto: `entra un traspaso en ${nombre(f)} sin su salida: cuenta a lo que entró.` }); f.lotes.push({ q: e.participaciones || 0, coste: imp }); }
                else {
                    // Si una salida se reparte entre varios fondos, cada uno se lleva su parte del coste y el último lo que quede.
                    const quedan = eventos.slice(i + 1).some(s => s.tipo === 'traspaso_entra' && (e.grupo ? s.grupo === k : !s.grupo && (s.fecha === k || imp < x.importe * .97)));
                    const c = quedan ? x.coste * Math.min(1, imp / x.importe) : x.coste;
                    f.lotes.push({ q: e.participaciones || 0, coste: c });
                    x.coste -= c; x.importe -= imp;
                    if (!quedan) delete transito[k];
                }
            }
            if (e.efectivoDespues !== undefined) efectivo = cuadra(e.efectivoDespues, efectivo, e.fecha, e.fuente);
            if (i + 1 >= eventos.length || eventos[i + 1].fecha !== e.fecha) { if (efectivo < -.02) avisos.push({ fecha: e.fecha, euros: C(efectivo), texto: 'el efectivo queda por debajo de cero: falta algún ingreso.' }); cierra(e.fecha); }
        }
    };
    fotos.forEach(f => {
        hastaDia(f.fecha);
        if (f.efectivo !== undefined && eventos.length) efectivo = cuadra(f.efectivo, efectivo, f.fecha, f.fuente);
        else if (f.efectivo !== undefined) efectivo = f.efectivo;
        cierra(f.fecha);
        const m = mes(f.fecha); m.foto = f;
    });
    hastaDia('9999-12-31');
    Object.values(transito).forEach(x => { if (x.importe > .02) avisos.push({ fecha: x.fecha, euros: -C(x.importe), texto: 'sale un traspaso y no consta que entrara en otro fondo.' }); });
    const ultimo = [eventos[eventos.length - 1]?.fecha, fotos[fotos.length - 1]?.fecha].filter(Boolean).sort().pop() || null;
    const ingresado = C(t.ingreso - t.retirada);
    if (Array.isArray(envios) && envios.length && ultimo && (t.ingreso || t.retirada)) {
        // Un traspaso tarda en llegar: lo de los últimos tres días no se echa en falta.
        const limite = new Date(ultimo + 'T12:00:00'); limite.setDate(limite.getDate() - 3);
        const iso = `${limite.getFullYear()}-${String(limite.getMonth() + 1).padStart(2, '0')}-${String(limite.getDate()).padStart(2, '0')}`;
        const suma = f => C(envios.filter(x => x.fecha <= f).reduce((s, x) => s + x.importe, 0)), d = C(ingresado - suma(ultimo));
        if (Math.abs(d) > .02 && Math.abs(ingresado - suma(iso)) > .02) avisos.push({ fecha: ultimo, euros: d, texto: d > 0 ? 'llegó más dinero a la cuenta del que consta en tus movimientos.' : 'consta más dinero enviado en tus movimientos del que llegó a la cuenta.' });
    }
    const conFoto = [...fotos].reverse().find(f => f.detalle), vale = x => conFoto?.detalle.find(d => invLibroFondo(d) === x)?.valor;
    const lista = Object.entries(fondos).map(([k, f]) => ({
        nombre: nombre(f), isin: f.isin, participaciones: Math.round(f.lotes.reduce((s, l) => s + l.q, 0) * 1e6) / 1e6, coste: C(f.lotes.reduce((s, l) => s + l.coste, 0)), valor: f.lotes.length ? vale(k) : undefined
    })).filter(f => f.coste > .004 || f.participaciones > 0).sort((a, b) => (b.valor ?? b.coste) - (a.valor ?? a.coste));
    return {
        efectivo: C(efectivo), fondos: lista, invertido: C(t.compra - t.venta), ingresado, intereses: C(t.interes), retenciones: C(t.retencion), comisiones: C(t.comision), realizado: C(realizado), ventas,
        meses: Object.values(meses).sort((a, b) => a.mes < b.mes ? -1 : 1), avisos: avisos.sort((a, b) => a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0), desfase, ultimo,
        estimados: eventos.filter(e => e.estimado).length + fotos.filter(f => f.estimado).length, ultimaFoto: fotos[fotos.length - 1] || null,
        cambios: porFecha((libro?.cambios || []).map(c => ({ ...c, fecha: c.desde }))).map(c => invLibroCambio(c, eventos))
    };
}

// Un cambio de cartera: lo que valían los fondos de salida, lo que llegó a los de destino y por dónde se fue la diferencia.
// Un fondo intermedio (entra y sale durante el cambio) aporta lo que ganó o perdió mientras estuvo el dinero en él; lo demás
// es lo que se quedó por el camino entre una venta y su compra. Solo cuentan los traspasos: las compras del mes van aparte.
function invLibroCambio(c, eventos) {
    const C = invLibroCent, dentro = eventos.filter(e => e.fecha >= c.desde && e.fecha <= c.hasta), sale = {}, entra = {};
    dentro.forEach(e => { const k = invLibroFondo(e); if (e.tipo === 'traspaso_sale') sale[k] = (sale[k] || 0) + e.importe; if (e.tipo === 'traspaso_entra') entra[k] = (entra[k] || 0) + e.importe; });
    const suma = (l, q) => C(Object.entries(l).reduce((s, [k, v]) => s + (q(k) ? v : 0), 0));
    const antes = suma(sale, k => !(k in entra)), despues = suma(entra, k => !(k in sale));
    const intermedios = C(suma(sale, k => k in entra) - suma(entra, k => k in sale)), camino = C(suma(entra, () => true) - suma(sale, () => true));
    const comisiones = C(dentro.filter(e => e.tipo === 'comision').reduce((s, e) => s + e.importe, 0));
    const f = dentro.filter(e => e.tipo === 'traspaso_sale').map(e => e.fecha), g = dentro.filter(e => e.tipo === 'traspaso_entra').map(e => e.fecha);
    const dias = f.length && g.length ? Math.max(0, Math.round((new Date(g[g.length - 1] + 'T12:00:00') - new Date(f[0] + 'T12:00:00')) / 864e5)) : 0;
    return { ...c, antes, despues, diferencia: C(despues - antes), camino, intermedios, comisiones, dias, completo: antes > 0 && despues > 0, ...(c.sinCambio ? { frenteASeguir: C(despues - c.sinCambio) } : {}) };
}

// Cuánto de la cuenta está en los fondos y cuánto en efectivo, con el dato más reciente: el libro o el correo del mes (que da
// la cartera sin lo que espera a invertirse). Lo enviado después de ese día aún no ha comprado nada: es efectivo.
function invLibroReparto(acc, valor, envios) {
    const C = invLibroCent, libro = acc.libro && ((acc.libro.eventos || []).length || (acc.libro.fotos || []).length) ? invLibroCalcular(acc.libro, envios) : null;
    const finDeMes = m => `${m}-${String(new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0).getDate()).padStart(2, '0')}`;
    const conCorreo = (acc.contributions || []).filter(c => isFinite(Number(c.correo?.valor)) && Number(c.correo.valor) > 0 && Number(c.value) > 0 && Number(c.value) - Number(c.correo.valor) > -.02).sort((a, b) => a.month < b.month ? -1 : 1).pop();
    const delLibro = libro && (libro.ultimaFoto?.efectivo !== undefined || (acc.libro.eventos || []).length);
    const correo = conCorreo && { fecha: finDeMes(conCorreo.month), mes: conCorreo.month, efectivo: C(Number(conCorreo.value) - Number(conCorreo.correo.valor)), invertido: isFinite(Number(conCorreo.correo.gananciasInicio)) && conCorreo.correo.gananciasInicio !== null ? C(Number(conCorreo.correo.valor) - Number(conCorreo.correo.gananciasInicio)) : null };
    const base = delLibro && (!correo || libro.ultimo >= correo.fecha) ? { fecha: libro.ultimo, efectivo: libro.efectivo, invertido: (acc.libro.eventos || []).length ? libro.invertido : correo ? correo.invertido : null } : correo;
    if (!base || !(valor > 0)) return libro ? { libro } : null;
    const despues = C((envios || []).filter(x => x.fecha > base.fecha).reduce((s, x) => s + x.importe, 0));
    const efectivo = Math.min(valor, Math.max(0, C(base.efectivo + despues))), fondos = C(valor - efectivo);
    const ganancia = base.invertido > 0 ? C(fondos - base.invertido) : null;
    return { fecha: base.fecha, mes: base.mes, origen: base === correo ? 'correo' : 'libro', efectivo, fondos, invertido: base.invertido, ganancia, pct: ganancia === null ? null : ganancia / base.invertido * 100, libro };
}

// Los meses con foto toman su valor real (el de la última del mes, más lo enviado después); el resto no se toca.
function invLibroPonerValores(acc, envios) {
    const fotos = {};
    (acc.libro?.fotos || []).filter(f => f.total !== undefined).sort((a, b) => a.fecha < b.fecha ? -1 : 1).forEach(f => { fotos[f.fecha.slice(0, 7)] = f; });
    acc.contributions = acc.contributions || [];
    acc.contributions.forEach(c => { if (!fotos[c.month]) delete c.deLibro; });
    Object.entries(fotos).forEach(([m, f]) => {
        let c = acc.contributions.find(x => x.month === m);
        if (!c) acc.contributions.push(c = { month: m, amount: 0 });
        c.value = invLibroCent(f.total + (envios || []).filter(x => x.fecha > f.fecha && x.fecha.slice(0, 7) === m).reduce((s, x) => s + x.importe, 0));
        c.deLibro = true;
        delete c.desdeCorreo;
    });
    acc.contributions.sort((a, b) => a.month < b.month ? -1 : 1);
}

export { INV_LIBRO_TIPOS, INV_LIBRO_EFECTIVO, INV_LIBRO_MAX, invLibroCent, invLibroFecha, invLibroNumero, invLibroFondo, invLibroQuitarVacios, invLibroLimpiar, invLibroUnir, invLibroCalcular, invLibroCambio, invLibroReparto, invLibroPonerValores };
