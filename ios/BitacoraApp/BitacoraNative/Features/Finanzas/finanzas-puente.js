// Finanzas de la app nativa con el código de la web (MotorFinanzas.swift). Las cifras salen de las mismas funciones que
// pintan la PWA del móvil (renderMobileFinances, renderFinanzasResumen, renderPresupuestoMovil...): aquí solo se
// devuelven como datos en vez de HTML. Las escrituras no se guardan desde aquí: se ejecuta lo mismo que la web sobre
// una copia y se devuelve la diferencia, que la app convierte en operaciones (CambioFinanzas).
(function () {
    var g = globalThis;
    var n2 = function (v) { return Math.round((Number(v) || 0) * 100) / 100; };
    var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

    // `cambio`: la última llamada dejó el estado cambiado (MotorFinanzas lo lee para olvidar lo calculado).
    var cambio = false;
    function invalidar() {
        financeSaldosCache = null;
        if (typeof invalidarCachesDerivadas === 'function') { try { invalidarCachesDerivadas(); } catch (e) {} }
    }

    function foto() {
        return { pro: JSON.stringify(financePro), perfil: JSON.stringify(financeProfile), entries: JSON.stringify(entries) };
    }

    // Lo que cambió entre dos fotos: movimientos y entradas por id y campo; el resto de financePro y financeProfile por
    // clave de primer nivel. Las cifras viajan tal cual (JSON), sin pasar por Double en Swift.
    function porId(lista) {
        var m = {};
        (lista || []).forEach(function (x, i) { m[x && x.id != null ? String(x.id) : '#' + i] = x; });
        return m;
    }
    function diffLista(antes, despues) {
        var a = porId(antes), d = porId(despues), r = { anadir: [], cambiar: [], quitar: [] };
        Object.keys(a).forEach(function (id) { if (!(id in d)) r.quitar.push(id); });
        (despues || []).forEach(function (x, i) {
            var id = x && x.id != null ? String(x.id) : '#' + i;
            if (!(id in a)) { r.anadir.push(x); return; }
            var y = a[id];
            if (JSON.stringify(x) === JSON.stringify(y)) return;
            var poner = {}, quitar = [];
            Object.keys(x).forEach(function (k) { if (JSON.stringify(x[k]) !== JSON.stringify(y[k])) poner[k] = x[k]; });
            Object.keys(y).forEach(function (k) { if (!(k in x)) quitar.push(k); });
            r.cambiar.push({ id: id, poner: poner, quitar: quitar });
        });
        return r;
    }
    function diffObjeto(antes, despues, saltar) {
        var r = {};
        var a = antes || {}, d = despues || {};
        Object.keys(d).forEach(function (k) { if (k !== saltar && JSON.stringify(d[k]) !== JSON.stringify(a[k])) r[k] = d[k] === undefined ? null : d[k]; });
        Object.keys(a).forEach(function (k) { if (k !== saltar && !(k in d)) r[k] = null; });
        return r;
    }
    function diferencia(f) {
        var pro0 = JSON.parse(f.pro), perfil0 = JSON.parse(f.perfil), ent0 = JSON.parse(f.entries);
        var pro1 = JSON.parse(JSON.stringify(financePro)), perfil1 = JSON.parse(JSON.stringify(financeProfile)), ent1 = JSON.parse(JSON.stringify(entries));
        var tx = diffLista(pro0.transactions, pro1.transactions);
        // F-07 (0.26): un movimiento del banco que la importación unió a otro (un apunte a mano, un pendiente) viaja
        // también entero en `siFalta`: si al llegar a la nube ese otro ya no está (se borró en otro dispositivo), entra
        // como movimiento del banco en vez de perderse sin avisar.
        if (tx.cambiar.length) {
            var nuevos = porId(pro1.transactions);
            tx.cambiar.forEach(function (c) {
                var t = nuevos[c.id];
                if (t && (t.conciliado || t.importLote || t.bankNote) && typeof t.date === 'string') c.siFalta = t;
            });
        }
        // Para no duplicar si la operación se vuelve a aplicar sobre una nube que ya tiene la misma fila (otra importación
        // del mismo extracto en la web): las claves con las que la web la reconoce y cuántas había antes.
        // Con `vez` contada aquí, Swift no tiene que decodificar todo financePro en el hilo principal para contarla.
        if (tx.anadir.length) {
            var cuenta = {};
            (pro0.transactions || []).forEach(function (t) { clavesTx(t).forEach(function (k) { cuenta[k] = (cuenta[k] || 0) + 1; }); });
            // Todas las claves y no solo la primera (F-07): un traspaso importado desde Revolut en un dispositivo y desde
            // Ibercaja en otro coincide por la clave de la otra cuenta, no por la suya.
            tx.anadir = tx.anadir.map(function (t) {
                var ks = clavesTx(t);
                if (!ks.length) return { t: t };
                var veces = ks.map(function (k) { return cuenta[k] || 0; });
                ks.forEach(function (k) { cuenta[k] = (cuenta[k] || 0) + 1; });
                return { t: t, clave: ks[0], vez: veces[0], claves: ks, veces: veces };
            });
        }
        return {
            movimientos: tx,
            pro: diffObjeto(pro0, pro1, 'transactions'),
            perfil: diffObjeto(perfil0, perfil1, null),
            entradas: diffLista(ent0, ent1)
        };
    }
    // Lo mismo que ClaveImportacion.claves en Swift (Dinero.decimal y NSDecimalNumber.stringValue para la cifra).
    function cifraClave(v) {
        if (typeof v === 'number') return isFinite(v) ? String(v) : null;
        if (typeof v !== 'string') return null;
        var s = v.trim();
        if (!s || !/^[0-9.,+-]+$/.test(s)) return null;
        if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(/,/g, '.');
        if ((s.match(/\./g) || []).length > 1) return null;
        var n = Number(s);
        return isFinite(n) ? String(n) : null;
    }
    function clavesTx(t) {
        if (!t || typeof t !== 'object' || typeof t.date !== 'string') return [];
        var cifra = cifraClave(t.amount);
        if (cifra === null) return [];
        var nota = typeof t.bankNote === 'string' ? t.bankNote : typeof t.note === 'string' ? t.note : '';
        var r = [];
        if (typeof t.account === 'string') r.push([t.account, t.date, cifra, nota].join('|'));
        if (typeof t.transferTo === 'string' && t.transferTo) r.push([t.transferTo, t.date, cifra, nota].join('|'));
        ['claveImport', 'claveImport2'].forEach(function (k) { if (typeof t[k] === 'string' && t[k]) r.push(t[k]); });
        return r;
    }
    function vacia(d) {
        return !d.movimientos.anadir.length && !d.movimientos.cambiar.length && !d.movimientos.quitar.length
            && !Object.keys(d.pro).length && !Object.keys(d.perfil).length
            && !d.entradas.anadir.length && !d.entradas.cambiar.length && !d.entradas.quitar.length;
    }
    // Ejecuta una función de la web y devuelve lo que cambió. El estado se queda ya cambiado (escritura incremental): la
    // app lo recibe por la cola como cualquier escritura, y al volver, `cargar` ve que es lo mismo y no recalcula nada.
    // Si la operación no llegara a la cola, `cargar` encuentra la diferencia y vuelve a lo del documento.
    function enCopia(fn) {
        var f = foto();
        var res;
        try { res = fn(); } catch (e) { restaurar(f); throw e; }
        var d = diferencia(f);
        var hay = !vacia(d);
        if (hay) { cambio = true; invalidar(); }
        return { resultado: res === undefined ? null : res, cambios: hay ? d : null };
    }
    function restaurar(f) {
        financePro = JSON.parse(f.pro); financeProfile = JSON.parse(f.perfil); entries = JSON.parse(f.entries);
        if (typeof filteredEntries !== 'undefined') filteredEntries = entries.slice();
        invalidar();
    }

    // «Regalos» como categoría de gasto (0.20, pedido de Alejandro). La de ingreso `cat_regalo` se llama «Aportaciones»
    // desde hace tiempo; esta es otra, con id fijo para que dos dispositivos no la creen dos veces. Si ya hay una de gasto
    // que se llame así, no se toca.
    function asegurarRegalos() {
        var hay = financePro.categories.some(function (c) { return c.id === 'cat_regalos_gasto' || (c.type === 'expense' && financeProNormalizar(c.name || '') === 'regalos'); });
        if (!hay) financePro.categories.push({ id: 'cat_regalos_gasto', name: 'Regalos', icon: 'gift', type: 'expense', color: FINANCE_PRO_PALETTE[13] });
    }

    function nombreCuenta(k) { return (financePro.accounts && financePro.accounts[k] && financePro.accounts[k].name) || k || ''; }
    function fechaCorta(iso) {
        var d = new Date((iso || todayISO()) + 'T12:00:00');
        return d.getDate() + ' ' + MESES[d.getMonth()].slice(0, 3);
    }
    // 0.27 (pendiente de la 0.26): los traspasos emparejados antes de acb8a46 llevan la fecha en que el banco de origen los
    // asienta, no la de la recarga, y el extracto de Revolut de un fin de mes con recargas no cuadra. Se propone (nunca
    // solo) lo mismo que hace ahora financeProEmparejarTraspasos: la fecha de la otra mitad (su clave, en claveImport, es
    // de la cuenta de destino y de hasta 4 días antes) y la clave propia en claveImport2, para que reimportar el banco de
    // origen lo siga reconociendo. Con claveImport2 ya ocupada no se propone: no habría dónde guardar la clave propia.
    function traspasosConFechaDelBanco() {
        var r = [];
        financePro.transactions.forEach(function (t) {
            if (t.type !== 'transfer' || !t.transferTo || t.claveImport2 || !t.claveImport || !t.date) return;
            var p = String(t.claveImport).split('|');
            if (p.length < 4 || p[0] !== t.transferTo || !/^\d{4}-\d{2}-\d{2}$/.test(p[1]) || p[1] >= t.date) return;
            if (Math.abs(Number(p[2]) - Number(t.amount)) >= 0.005) return;
            if ((new Date(t.date + 'T12:00:00') - new Date(p[1] + 'T12:00:00')) / 86400000 > 4) return;
            r.push({ t: t, fecha: p[1] });
        });
        return r;
    }
    function ponerFechaTraspaso(ids) {
        var n = 0;
        traspasosConFechaDelBanco().forEach(function (x) {
            if (ids && ids.indexOf(String(x.t.id)) < 0) return;
            var t = x.t, nota = t.bankNote != null ? t.bankNote : (t.note != null ? t.note : '');
            t.claveImport2 = t.account + '|' + t.date + '|' + t.amount + '|' + nota;
            t.date = x.fecha;
            delete t.orden; delete t.hora;
            n++;
        });
        return n === 1 ? 'Un traspaso con la fecha de la recarga.' : n + ' traspasos con la fecha de la recarga.';
    }

    function fila(t) {
        var cat = financeProNeutro(t) ? { name: financeProEtiquetaNeutro(t).replace(/\.$/, '') } : financeProCategoryById(t.category);
        return {
            id: String(t.id), fecha: t.date || '', dia: fechaCorta(t.date), tipo: t.type || '',
            titulo: String(t.note || t.bankNote || (cat && cat.name) || 'movimiento'),
            pendiente: !!t.pendiente,
            meta: [cat && cat.name, financePro.accounts[t.account] && financePro.accounts[t.account].name].filter(Boolean).join(', ').toLowerCase(),
            importe: Number(t.amount) || 0, cifra: String(Number(t.amount) || 0),
            cuenta: t.account || '', destino: t.transferTo || '', categoria: t.category || '', nota: String(t.note || ''),
            hora: t.hora || '', futuro: !!(t.date && t.date > todayISO()), neutro: financeProNeutro(t), revisar: !!t.needsReview,
            icono: t.type === 'transfer' ? '' : financeProNeutro(t) ? (financeProEsInversion(t) ? 'trend' : 'coin') : (cat && cat.icon) || 'other',
            color: t.type === 'transfer' || financeProNeutro(t) ? '' : (cat && cat.color) || '',
            categoriaNombre: String((cat && cat.name) || '').toLowerCase()
        };
    }
    function porAjustar() {
        return {
            n: financeProPendingReviewCount(),
            incidencias: financeProIncidencias().map(function (i) { return { nota: String(i.nota || i.id || 'sin nombre'), motivo: String(i.motivo || '') }; })
        };
    }

    var RANGOS = FINANCE_PRO_CHART_RANGES;
    function grafica(rangoKey, verId) {
        var rango = RANGOS.find(function (r) { return r.key === rangoKey; }) || RANGOS[2];
        var ver = FINANCE_GRAF_VER.find(function (x) { return x.id === verId; }) || FINANCE_GRAF_VER[0];
        var g = financeGrafSerie(rango.months, ver.id), serie = g.serie;
        var periodo = rango.months === 1 ? 'en el último mes' : rango.months === 12 ? 'en el último año' : rango.months ? 'en los últimos ' + rango.months + ' meses' : 'desde el primer movimiento';
        return {
            rango: rango.key, rangos: RANGOS.map(function (r) { return { key: r.key, corto: r.corto, largo: r.label }; }),
            ver: ver.id, vistas: FINANCE_GRAF_VER.map(function (x) { return { id: x.id, nombre: x.nombre }; }), sub: ver.sub,
            inversionDesde: financeProfile.inversionDesde || '',
            total: g.total, cambio: serie.length > 1 ? g.total - serie[0].v : 0, periodo: periodo,
            serie: serie.map(function (p) { return [p.f, n2(p.v)]; })
        };
    }

    function ritmo() {
        var ahora = new Date(), mes = financeMonthKey();
        var pasado = new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1);
        var mesPasado = pasado.getFullYear() + '-' + String(pasado.getMonth() + 1).padStart(2, '0');
        var dia = ahora.getDate(), diasMes = new Date(ahora.getFullYear(), ahora.getMonth() + 1, 0).getDate();
        var g1 = 0, antes = 0;
        financePro.transactions.forEach(function (x) {
            if (x.type !== 'expense' || financeProNeutro(x) || x.viaje) return;
            var clave = String(x.date || '').slice(0, 7);
            if (clave === mes) g1 += Number(x.amount) || 0;
            else if (clave === mesPasado && Number(String(x.date).slice(8)) <= dia) antes += Number(x.amount) || 0;
        });
        if (!g1 && !antes) return null;
        return { gasto: g1, antes: antes, dif: g1 - antes, dia: dia, mesPasado: MESES[pasado.getMonth()], previsto: dia >= 5 ? Math.round(g1 / dia * diasMes) : null };
    }

    // «cada año, el 15 mar 2027»; vacío si es mensual, que se enseña por su día. Los meses van de MESES y no de Intl («sept»):
    // Cobro.swift escribe lo mismo.
    function cobroCuandoPuente(e) {
        var c = cobroDe(e), hoy = todayISO(), f = cobroProximo(e, hoy);
        if (c.cada === 1) return '';
        return cobroCadaTexto(c.cada) + (f ? ', el ' + Number(f.slice(8)) + ' ' + MESES[Number(f.slice(5, 7)) - 1].slice(0, 3) + (f.slice(0, 4) !== hoy.slice(0, 4) ? ' ' + f.slice(0, 4) : '') : '');
    }

    // 3.2: suscripcionesPrevistas (como mobileFinCargos): los de este mes que el banco aún no ha cobrado, «por cobrar».
    function cargos(max) {
        var l = suscripcionesPrevistas(14);
        return {
            total: l.reduce(function (t, x) { return t + x.importe; }, 0),
            lista: l.slice(0, max).map(function (x) {
                return { id: String(x.e.id), titulo: String(x.e.title || ''), importe: x.importe,
                    cuando: x.faltan < 0 ? 'por cobrar' : x.faltan === 0 ? 'hoy' : x.faltan === 1 ? 'mañana' : x.fecha.getDate() + ' ' + MESES[x.fecha.getMonth()].slice(0, 3) };
            })
        };
    }

    function avisosPresupuesto() {
        return asistPresupuestosAlerta().slice(0, 3).map(function (x) {
            return { nombre: String(x.nombre || x.cat.name).toLowerCase(), pct: Math.round(x.pct * 100), queda: x.limite - x.gastado, dias: x.quedanDias };
        });
    }

    function detectadas() {
        var siguen = entries.filter(function (e) { return e.type === 'subscription'; }).map(function (e) {
            var c = suscripcionCobrosTrasBaja(e);
            if (!c.length) return null;
            return { id: String(e.id), titulo: String(e.title || ''), desde: suscripcionFechaCorta(suscripcionBajaAbierta(e).desde), n: c.length, importe: Number(c[0].amount) || 0, fecha: suscripcionFechaCorta(c[0].date) };
        }).filter(Boolean);
        return {
            siguenCobrando: siguen,
            propuestas: asistSuscripcionesDetectadas().slice(0, 3).map(function (s) { return { clave: s.clave, nombre: s.nombre, importe: s.importe, dia: s.dia, meses: s.meses }; })
        };
    }

    // 3.2: lo que ha cambiado el saldo de cada cuenta en los últimos 60 días (con lo mismo que cuenta en el saldo).
    function tendencias() {
        var desde = isoLocal(new Date(Date.now() - 60 * 864e5)), r = {};
        financePro.transactions.forEach(function (t) {
            if (!t.date || t.date <= desde || !financeProCuentaEnSaldo(t)) return;
            var v = Number(t.amount) || 0;
            if (t.type === 'transfer') { r[t.account] = (r[t.account] || 0) - v; if (t.transferTo) r[t.transferTo] = (r[t.transferTo] || 0) + v; }
            else r[t.account] = (r[t.account] || 0) + (t.type === 'income' ? v : -v);
        });
        return r;
    }

    function logo(e) { return typeof e.logo === 'string' && e.logo.indexOf('data:image/') === 0 ? e.logo : ''; }

    // «todo tu dinero.» (renderPatrimonioMovil, js/inversion.js): líquido, apartado, invertido y fuera del patrimonio.
    function patrimonioDatos() {
        var g = finPatrimonioGrupos();
        return {
            total: n2(g.liquido + g.sumaAhorro + g.dentro + g.fuera), patrimonio: g.fuera ? n2(patrimonioOperativo()) : null,
            liquido: n2(g.liquido), apartado: n2(g.sumaAhorro), dentro: n2(g.dentro), fuera: n2(g.fuera),
            ahorro: g.ahorro.map(function (x) { return { nombre: String(x.nombre), valor: n2(x.valor) }; }),
            inversiones: (g.emergenciaCuentas || []).concat(g.inversiones || []).map(function (x) {
                return { id: String(x.acc.id), nombre: String(x.acc.name || 'inversión').toLowerCase(), valor: n2(x.valor), aportado: n2(x.aportado),
                    ganancia: n2(x.ganancia), pct: x.aportado > 0 ? x.ganancia / x.aportado * 100 : null, etiquetas: String(invEtiquetas(x.acc) || ''),
                    vivo: !!x.vivo, fuera: x.acc.enPatrimonio === false };
            })
        };
    }
    function posicionDatos(p) {
        var d = invPosicionDatos(p), plan = p.plan || {};
        return {
            id: String(p.id), nombre: String(p.nombre || p.simbolo || p.idPrecio || 'activo'), simbolo: String(p.simbolo || ''), tipo: String(INV_TIPO[p.tipo] || ''),
            fuente: String(p.fuente || ''), idPrecio: String(p.idPrecio || ''), cantidad: d.cantidad, coste: d.coste, medio: n2(d.medio),
            precio: d.precio ? Number(d.precio.eur) : null, precioEn: d.precio && d.precio.en ? String(d.precio.en) : '',
            cambio24h: d.precio && d.precio.cambio24h != null ? Number(d.precio.cambio24h) : null,
            valor: d.valor, ganancia: d.ganancia, pct: d.pct, realizado: d.realizado,
            operaciones: (p.operaciones || []).slice().sort(function (a, b) { return String(b.fecha).localeCompare(String(a.fecha)); }).map(function (o) {
                return { id: String(o.id), fecha: String(o.fecha), dia: invFechaCorta(o.fecha), tipo: o.tipo === 'venta' ? 'venta' : 'compra',
                    cantidad: Number(o.cantidad) || 0, precio: Number(o.precio) || 0, comision: Number(o.comision) || 0 };
            }),
            plan: { motivo: String(plan.motivo || ''), salida: String(plan.salida || ''), objetivo: Number(plan.objetivo) || null, aportacion: Number(plan.aportacion) || null, cada: String(plan.cada || '') }
        };
    }
    // Euros como se escriben aquí: «60.000» son sesenta mil (invNumero lo leía como 60). Las cantidades van con invNumero:
    // «1.234» bitcoin es uno y pico.
    function euros(t) {
        var x = String(t == null ? '' : t).trim().replace(/\s/g, '');
        return /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(x) ? Number(x.replace(/\./g, '').replace(',', '.')) : invNumero(x);
    }
    function cuentaInv(id) {
        var acc = invCuenta(id);
        if (!acc) throw new Error('Esa inversión ya no está');
        return acc;
    }

    var pestanas = {
        cuentas: function (o) {
            var t = financeProMonthTotals(financeMonthKey());
            return {
                grafica: grafica(o.rango, o.ver),
                porAjustar: porAjustar(), avisosPresupuesto: avisosPresupuesto(), detectadas: detectadas(),
                ingresos: t.income, gastos: t.expense,
                ratio: t.income > 0 ? t.expense / t.income : (t.expense > 0 ? 1 : 0),
                ritmo: ritmo(),
                cuentas: (function () {
                    var t = tendencias();
                    return financeProCuentas().map(function (k) {
                        var saldo = financeProAccountBalance(k), d = n2(t[k] || 0);
                        // Estable si cambió menos de 10 € o del 2 % de lo que había hace 60 días.
                        var dir = Math.abs(d) >= Math.max(10, Math.abs(saldo - d) * 0.02) ? (d > 0 ? 1 : -1) : 0;
                        return { id: k, nombre: String(nombreCuenta(k)).toLowerCase(), saldo: saldo, cambio60: d, tendencia: dir };
                    });
                })(),
                cargos: cargos(3),
                ultimos: financeProOrdenados().slice(0, 5).map(fila),
                salud: saludResumen(),
                patrimonio: typeof finPatrimonioGrupos === 'function' ? patrimonioDatos() : null
            };
        },
        movimientos: function (o) {
            var todos = financeProOrdenados();
            var n = Math.max(30, o.n || 30);
            return { total: todos.length, porAjustar: porAjustar(), filas: todos.slice(0, n).map(fila), anioActual: new Date().getFullYear() };
        },
        planificacion: function () {
            var month = financeMonthKey();
            var p = presupuestoPlanDe(month);
            var m = financeBudgetUnifiedModel(month, p.plan, p.recorded);
            return {
                ingresos: m.income,
                categorias: m.categories.map(function (c) {
                    var cat = financeProCategoryById(c.categoryId);
                    return { id: String(c.categoryId), nombre: String(c.name), planned: c.planned, spent: c.spent, available: c.available, refunded: c.refunded,
                        lastMonth: c.lastMonth, casillas: c.allocations.length, percentage: c.percentage, status: c.status, remaining: c.remaining,
                        estado: presupuestoEstadoTexto(c), color: (cat && cat.color) || '', icono: (cat && cat.icon) || '' };
                }),
                otros: m.unlinkedAllocations.map(function (a) { return { label: String(a.label || 'sin nombre'), amount: Number(a.amount) || 0 }; })
            };
        },
        resumen: function () {
            var mesPanel = function (desp, conSueldo) {
                var mes = finResMes(desp), t = financeProMonthTotals(mes.clave);
                return { nombre: mes.nombre, entra: t.income, sale: t.expense, sueldo: conSueldo ? finResSueldoPrevisto(mes.clave) : 0, falta: conSueldo ? finResSueldoPorEntrar(mes.clave) : 0 };
            };
            var meses = finResHistoricoAhorro();
            var conTasa = meses.filter(function (x) { return x.tasa !== null; });
            var hoy = new Date();
            var camino = finResCaminoObjetivo();
            var fechaObj = camino.mesesHasta ? (function () { var d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + camino.mesesHasta); return MESES[d.getMonth()] + ' ' + d.getFullYear(); })() : '';
            var dia = hoy.getDate();
            var subs = entries.filter(function (e) {
                return (e.type === 'subscription' || e.type === 'fixed_expense') && e.active !== false && cobroDe(e).importe > 0 && (e.type !== 'subscription' || suscripcionVigente(e, todayISO()));
            }).map(function (e) {
                var d = cobroDe(e).dia;
                if (cobroDe(e).cada > 1) { var f = cobroProximo(e, todayISO()); return { e: e, d: d, faltan: f ? cobroDias(todayISO(), f) : 9999 }; }
                return { e: e, d: d, faltan: d >= dia ? d - dia : d + new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).getDate() - dia };
            }).sort(function (a, b) { return a.faltan - b.faltan; });
            // Fin de mes: lo mismo que finResPanelPrevision.
            var mes = financeMonthKey(), previsto = finResFinDeMes(), saldo = previsto.saldo;
            var diasMes = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).getDate();
            var gastos = [1, 2, 3].map(function (i) { return financeProMonthTotals(finResMes(-i).clave).expense; }).filter(function (v) { return v > 0; });
            var medio = gastos.length ? gastos.reduce(function (s, v) { return s + v; }, 0) / gastos.length : 0;
            var cats = {};
            financePro.transactions.forEach(function (t) { if (t.type === 'expense' && t.date && t.date.indexOf(mes) === 0 && !financeProNeutro(t)) cats[t.category || ''] = (cats[t.category || ''] || 0) + (Number(t.amount) || 0); });
            var top = Object.entries(cats).sort(function (a, b) { return b[1] - a[1]; })[0];
            return {
                esteMes: mesPanel(0, true), mesAnterior: mesPanel(-1, false),
                ahorro: {
                    meses: meses.map(function (x) { return { nombre: x.nombre, anio: x.anio, tasa: x.tasa }; }),
                    media: conTasa.length > 1 ? conTasa.reduce(function (s, x) { return s + x.tasa; }, 0) / conTasa.length : null,
                    enCurso: { nombre: MESES[hoy.getMonth()], anio: hoy.getFullYear(), tasa: finResTasaAhorro(financeMonthKey()) },
                    anioActual: hoy.getFullYear()
                },
                objetivo: { puntos: camino.puntos.map(function (p) { return [p.m, n2(p.v)]; }), actual: camino.actual, ritmo: camino.ritmo, objetivo: camino.objetivo, mesesHasta: camino.mesesHasta, conseguido: camino.conseguido, fecha: fechaObj },
                activos: finResActivos().map(function (f) { return { nombre: String(f.nombre).toLowerCase(), valor: f.valor, pct: f.pct === undefined || (f.pct !== null && !isFinite(f.pct)) ? null : f.pct, cambio: f.cambio == null ? null : f.cambio, ficha: f.ficha || '' }; }),
                suscripciones: subs.map(function (x) { return { id: String(x.e.id), titulo: String(x.e.title || 'sin nombre'), tipo: String(x.e.type), importe: cobroDe(x.e).importe, alMes: cobroAlMes(x.e), dia: x.d, faltan: x.faltan, cuando: cobroCuandoPuente(x.e) }; }),
                prevision: { fin: previsto.fin, ultimoDia: diasMes, fijos: previsto.comp.totalCobros, programados: previsto.comp.totalProgramados, planes: previsto.comp.totalPlanes, variable: previsto.variable, porEntrar: previsto.porEntrar, colchon: medio ? (saldo + Number(financeProfile.emergency || 0)) / medio : null, top: top ? String((financeProCategoryById(top[0]) || {}).name || 'sin categoría').toLowerCase() : '' }
            };
        }
    };

    function gestorSuscripciones() {
        var subs = entries.filter(function (e) { return e.type === 'subscription'; });
        var hoyDia = new Date().getDate();
        var faltan = function (e) { if (cobroDe(e).cada > 1) { var f = cobroProximo(e, todayISO()); return f ? cobroDias(todayISO(), f) : 9999; } var d = Number(e.renewalDay) || 1; return d >= hoyDia ? d - hoyDia : d + 31 - hoyDia; };
        var activas = subs.filter(function (e) { return e.active !== false; }).sort(function (a, b) { return faltan(a) - faltan(b); });
        var deBaja = subs.filter(function (e) { return e.active === false; });
        return {
            activas: activas.map(function (e) { return { id: String(e.id), titulo: String(e.title || ''), importe: cobroDe(e).importe, alMes: cobroAlMes(e), dia: cobroDe(e).dia, faltan: faltan(e), cuando: cobroCuandoPuente(e) }; }),
            deBaja: deBaja.map(function (e) {
                var b = suscripcionBajaAbierta(e), c = suscripcionCobrosTrasBaja(e);
                return { id: String(e.id), titulo: String(e.title || ''), importe: cobroDe(e).importe, desde: b ? suscripcionFechaCorta(b.desde) : '', cobro: c.length ? { importe: Number(c[0].amount) || 0, fecha: suscripcionFechaCorta(c[0].date) } : null };
            })
        };
    }

    function buscar(f) {
        var txs = financeProOrdenados();
        if (f.account) txs = txs.filter(function (t) { return t.account === f.account || t.transferTo === f.account; });
        if (f.year) txs = txs.filter(function (t) { return String(t.date).slice(0, 4) === f.year; });
        if (f.month) txs = txs.filter(function (t) { return String(t.date).slice(5, 7) === f.month; });
        if (f.category === '__none__') txs = txs.filter(function (t) { return !t.category && !financeProNeutro(t) && t.type !== 'transfer'; });
        else if (f.category) txs = txs.filter(function (t) { return t.category === f.category; });
        if ((f.search || '').trim()) {
            var q = f.search.trim().toLowerCase();
            txs = txs.filter(function (t) {
                var cat = financeProCategoryById(t.category);
                return [cat ? cat.name : '', t.note || '', nombreCuenta(t.account), t.transferTo ? nombreCuenta(t.transferTo) : ''].join(' ').toLowerCase().indexOf(q) >= 0;
            });
        }
        var grupos = {};
        txs.forEach(function (t) { var m = String(t.date).slice(0, 7); (grupos[m] = grupos[m] || []).push(t); });
        return {
            total: txs.length, vacio: financePro.transactions.length ? 'Ningún movimiento coincide con este filtro.' : 'Todavía no hay movimientos. Añade uno o importa un extracto bancario.',
            anios: financeProTxFilterYears().map(String),
            cuentas: FINANCE_PRO_ACCOUNT_KEYS.map(function (k) { return { id: k, nombre: String(nombreCuenta(k)) }; }),
            categorias: (financePro.categories || []).map(function (c) { return { id: String(c.id), nombre: String(c.name || c.id) }; }),
            grupos: Object.keys(grupos).sort().reverse().map(function (m) {
                var l = grupos[m];
                var inc = l.filter(function (t) { return t.type === 'income' && !financeProNeutro(t); }).reduce(function (s, t) { return s + Number(t.amount); }, 0);
                var exp = l.filter(function (t) { return t.type === 'expense' && !financeProNeutro(t); }).reduce(function (s, t) { return s + Number(t.amount); }, 0);
                return { mes: m, titulo: financeMonthLabel(m), neto: inc - exp, filas: l.slice(0, 400).map(fila), mas: Math.max(0, l.length - 400) };
            })
        };
    }

    // ---- importar ----
    var imp = null;
    var ultimoCuadre = null;
    function vistaImport() {
        if (!imp) return null;
        renderFinanceProImportFilas(imp);
        var filas = financeProFilasDelExtracto(imp);
        var nFuera = filas.filter(function (f) { return f.fuera; }).length;
        var n = filas.length - imp.excluidas.size;
        var conSaldo = false;
        try { conSaldo = !!financeProTieneSaldo(imp); } catch (e) {}
        var fo = imp.formato || {};
        var repetido = financeProLoteRepetido(imp);
        return {
            cuenta: imp.mapping.account, cuentaDetectada: !!imp.cuentaDetectada, confirmada: financeProCuentaConfirmada(imp),
            cuentas: financeProCuentasImportables().map(function (k) { return { id: k, nombre: String(nombreCuenta(k)) }; }),
            nuevas: n, ya: filas.length - n - nFuera, fuera: nFuera, total: filas.length,
            boton: financeProTextoBotonImport(imp),
            filas: filas.map(function (f) {
                return { fila: f.fila, fecha: f.date || '', dia: f.date ? financeDateLabelShort(f.date) : 'sin fecha', concepto: String(f.desc || '').slice(0, 60),
                    importe: Number.isFinite(f.val) ? f.val : null, fuera: f.fuera || '', ya: imp.yaApuntadas.has(f.fila), marcada: !imp.excluidas.has(f.fila),
                    posible: imp.posibles && imp.posibles.has(f.fila) ? String(imp.cuadraAntes ? imp.posibles.get(f.fila).replace('Si lo es, desmárcala.', 'Como ya cuadra, sale desmarcada.') : imp.posibles.get(f.fila)) : '', bloqueada: !!f.bloqueada };
            }),
            conSaldo: conSaldo,
            formato: { fechas: fo.fechas || 'dmy', decimal: fo.decimal || '', dudaFechas: !!fo.dudaFechas && !fo.fechasElegidas, dudaDecimal: !!fo.dudaDecimal && !fo.decimalElegido, preguntaFechas: !!fo.dudaFechas, preguntaDecimal: !!fo.dudaDecimal },
            repetido: repetido ? new Date(repetido.cuando).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' }) : ''
        };
    }

    // Lo que la web normaliza al cargar (loadData en datos.js), sin guardar: así las cifras parten de lo mismo.
    function normalizar(n) {
        var fp = n.perfil;
        if (!fp || typeof fp !== 'object') fp = n.perfil = { cash: 0, cashTarget: 0, invested: 0, investedTarget: 0, emergency: 0, emergencyTarget: 0, vacation: 0, vacationTarget: 0, salaryForecast: {}, history: [] };
        fp.salaryForecast = fp.salaryForecast || {};
        ['history', 'oneOffIncome', 'movements', 'customAccounts', 'investmentContributions', 'chartSeries', 'savingsGoals'].forEach(function (k) { if (!Array.isArray(fp[k])) fp[k] = []; });
        ['salaryReal', 'budgets'].forEach(function (k) { if (!fp[k] || typeof fp[k] !== 'object') fp[k] = {}; });
        fp.recordatorioDia = Number.isFinite(fp.recordatorioDia) ? fp.recordatorioDia : null;
        fp.ultimoCierreMensual = fp.ultimoCierreMensual || null;
        var p = n.pro;
        if (!p || typeof p !== 'object') p = n.pro = {};
        p.enabled = true;
        p.accounts = (p.accounts && typeof p.accounts === 'object') ? p.accounts : {};
        ['efectivo', 'bancos', 'online'].forEach(function (k) { p.accounts[k] = p.accounts[k] || { name: k[0].toUpperCase() + k.slice(1), balance0: 0 }; });
        p.categories = Array.isArray(p.categories) && p.categories.length ? p.categories : financeProDefaultCategories();
        financeProDefaultCategories().forEach(function (def) { if (!p.categories.some(function (c) { return c.id === def.id; })) p.categories.push(def); });
        var regalo = p.categories.find(function (c) { return c.id === 'cat_regalo'; });
        if (regalo && regalo.name === 'Regalos') regalo.name = 'Aportaciones';
        p.transactions = Array.isArray(p.transactions) ? p.transactions : [];
        p.categoryBudgets = (p.categoryBudgets && typeof p.categoryBudgets === 'object') ? p.categoryBudgets : {};
        p.rules = Array.isArray(p.rules) ? p.rules : [];
        p.programados = Array.isArray(p.programados) ? p.programados : [];
        if (!Array.isArray(n.ent)) n.ent = [];
    }
    // Igualdad de JSON (lo que no es JSON, como undefined, cuenta como que no está). Se sale en la primera diferencia.
    function igual(a, b) {
        if (a === b) return true;
        if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
        var la = Array.isArray(a);
        if (la !== Array.isArray(b)) return false;
        if (la) {
            if (a.length !== b.length) return false;
            for (var i = 0; i < a.length; i++) if (!igual(a[i], b[i])) return false;
            return true;
        }
        var na = 0, nb = 0, k;
        for (k in a) {
            if (a[k] === undefined) continue;
            na++;
            if (!igual(a[k], b[k])) return false;
        }
        for (k in b) if (b[k] !== undefined) nb++;
        return na === nb;
    }

    // ---- presupuestos (js/presupuesto.js): el borrador de la app, sobre el plan de la web ----
    // El borrador de Swift solo lleva lo que se edita (sueldo, aportaciones y casillas: id, nombre, importe, categoría,
    // `auto` y `limiteManual`); el plan se rehace sobre el de la web conservando lo demás de cada casilla, como
    // enterFinanceBudgetEdit + updateFinanceBudgetDraft + presupuestoQuitarCasilla + presupuestoHeredar.
    function presMes(m) { return /^\d{4}-\d{2}$/.test(m || '') ? m : financeMonthKey(); }
    function presBorrador(plan) {
        return {
            salary: Number(plan.salary) || 0, contributions: Number(plan.contributions) || 0, heredado: false,
            autoQuitadas: Object.assign({}, plan.autoQuitadas || {}),
            allocations: (plan.allocations || []).map(function (a) {
                var x = { id: String(a.id), label: String(a.label || ''), amount: Number(a.amount) || 0, categoryId: String(a.categoryId || '') };
                if (a.auto) x.auto = String(a.auto);
                if (a.limiteManual) x.limiteManual = true;
                return x;
            })
        };
    }
    function presPlan(month, b) {
        var base = b.heredado ? {} : JSON.parse(JSON.stringify(presupuestoPlanDe(month).plan));
        var originales = base.allocations || [], antes = {};
        originales.forEach(function (a) { antes[String(a.id)] = a; });
        var plan = Object.assign(base, { salary: Math.max(0, Number(b.salary) || 0), contributions: Math.max(0, Number(b.contributions) || 0) });
        plan.allocations = (b.allocations || []).map(function (x) {
            var a = Object.assign({}, antes[x.id] || {}, { id: x.id, label: String(x.label || ''), amount: Math.max(0, Number(x.amount) || 0) });
            if (a.auto || x.auto) { a.auto = a.auto || x.auto; if (x.limiteManual) a.limiteManual = true; }
            else a.categoryId = String(x.categoryId || '');
            return a;
        });
        var quitadas = Object.assign({}, b.autoQuitadas || {});
        originales.forEach(function (a) { if (a.auto && !plan.allocations.some(function (x) { return x.id === String(a.id); })) quitadas[a.auto] = true; });
        if (Object.keys(quitadas).length || plan.autoQuitadas) plan.autoQuitadas = quitadas;
        return plan;
    }
    function presVista(month, plan) {
        var m = financeBudgetUnifiedModel(month, plan, null);
        var cats = {};
        m.categories.forEach(function (c) {
            cats[c.categoryId] = { nombre: String(c.name), gastado: c.spent, devuelto: c.refunded, disponible: c.available, estado: presupuestoEstadoTexto(c), status: c.status, mesPasado: c.lastMonth };
        });
        var comp = {};
        m.commitments.forEach(function (c) { comp[String(c.allocation.id)] = { nombre: String(c.nombre), n: c.n, alMes: budgetAutoResumen(c.tipo, month).total, cargado: c.charged }; });
        var rec = presupuestoPlanDe(month).recorded;
        return {
            mes: month, titulo: financeMonthLabel(month), cerrado: !!rec,
            ingresos: m.income, aportacionesReales: m.contributionsReal, presupuestos: m.manualAssigned, compromisos: m.commitmentsAssigned, sinAsignar: m.remaining,
            categorias: cats, comprometido: comp,
            opciones: (financePro.categories || []).filter(function (c) { return c.type === 'expense'; }).map(function (c) { return { id: String(c.id), nombre: String(c.name || c.id), icono: c.icon || 'other', color: c.color || '' }; })
        };
    }

    g.__fin = {
        // `comparar`: si lo que llega es lo mismo que ya hay (la vuelta de una escritura propia, una sincronización que no
        // trae nada nuevo), se queda todo como está y no se recalcula nada. La comparación es exacta, campo a campo.
        cargar: function (pro, ent, perfil, inv, comparar) {
            var n = {
                pro: pro ? JSON.parse(pro) : financePro,
                ent: ent ? JSON.parse(ent) : [],
                perfil: perfil ? JSON.parse(perfil) : financeProfile,
                inv: inv && typeof investmentData !== 'undefined' ? JSON.parse(inv) : undefined
            };
            normalizar(n);
            if (comparar && igual(n.pro, financePro) && igual(n.ent, entries) && igual(n.perfil, financeProfile)
                && (n.inv === undefined || igual(n.inv, investmentData))) return 'igual';
            financePro = n.pro; entries = n.ent; financeProfile = n.perfil;
            if (n.inv !== undefined) investmentData = n.inv;
            if (typeof filteredEntries !== 'undefined') filteredEntries = entries.slice();
            invalidar();
            return 'nuevo';
        },
        invalidar: function () { invalidar(); return true; },
        cambio: function () { var c = cambio; cambio = false; return c; },
        preparar: function () { return JSON.stringify(enCopia(function () { var r = prepararFinanzas(); asegurarRegalos(); return r; })); },
        pestana: function (tab, opciones) { return JSON.stringify(pestanas[tab](JSON.parse(opciones || '{}'))); },
        // 3.9: lo de la pestaña cuentas que no está portado a Swift (CalculoFinanzas): salud y suscripciones detectadas.
        cuentasExtra: function () { return JSON.stringify({ salud: saludResumen(), detectadas: detectadas() }); },
        serie: function (rango, extras) { return JSON.stringify(grafica(rango, !!extras)); },
        buscar: function (f) { return JSON.stringify(buscar(JSON.parse(f))); },
        gestor: function () { return JSON.stringify(gestorSuscripciones()); },
        // openFinanceProReviewModal: los que esperan categoría.
        revisar: function () { return JSON.stringify(financeProOrdenados().filter(function (t) { return t.needsReview; }).slice(0, 300).map(fila)); },
        permitir: function (precio) { return JSON.stringify(asistPermitir(Number(precio) || 0)); },
        // Suscripciones: lo mismo que suscripcionDarDeBaja / DarDeAlta / CobroVisto / Borrar, devuelto como cambios.
        // saveEntry (entradas.js) para una suscripción o un gasto fijo: mismos campos, mezcla con la entrada de antes, el logo
        // se vuelve a buscar si cambia el nombre o la web, el estado pasa por suscripcionCambiarEstado y lo nuevo lleva altaDesde.
        guardarSuscripcion: function (datos) {
            var f = JSON.parse(datos);
            return JSON.stringify(enCopia(function () {
                var type = f.tipo === 'fixed_expense' ? 'fixed_expense' : 'subscription';
                var entry = { id: f.id, title: String(f.titulo || '').trim(), type: type, date: '', categoryId: getCategoryIdForType(type), tags: [] };
                entry.amount = parseFloat(f.importe) || 0;
                entry.renewalDay = parseInt(f.dia) || 1;
                entry.active = f.activa !== false;
                entry.proAccount = f.cuenta || '';
                entry.vigilar = !!f.vigilar;
                var deAntes = entries.find(function (e) { return String(e.id) === String(f.id); });
                // Sin «cada» (o sin una fecha buena) se queda la periodicidad que tuviera: el importe y el día se cambian dentro de «cobro».
                if (f.cada && cobroDesdeFormulario({}, deAntes, { importe: 1, cada: f.cada, dia: 1, proximo: f.proximo || '' }) === '') cobroDesdeFormulario(entry, deAntes, { importe: entry.amount, vigilar: entry.vigilar, cada: f.cada, dia: entry.renewalDay, proximo: f.proximo || '', aviso: deAntes ? deAntes.avisoCobro : undefined });
                else if (deAntes && cobroDe(deAntes).cada > 1) cobroPoner(entry, { cada: cobroDe(deAntes).cada, mes: deAntes.cobro.mes, importe: entry.amount, dia: entry.renewalDay, vigilar: entry.vigilar });
                var web = String(f.web || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#]/)[0];
                var idx = entries.findIndex(function (e) { return String(e.id) === String(f.id); });
                var previa = idx >= 0 ? entries[idx] : null;
                entry.date = (previa && previa.date) || todayISO();
                if (previa) { entry.tags = previa.tags || []; }
                if (!previa || previa.title !== entry.title || (previa.logoDominio || '') !== web) { entry.logo = undefined; entry.logoIntento = undefined; }
                entry.logoDominio = web || undefined;
                if (previa) {
                    var nueva = Object.assign({}, previa, entry);
                    Object.keys(nueva).forEach(function (k) { if (nueva[k] === undefined) delete nueva[k]; });
                    entries[idx] = nueva;
                    if ((previa.active !== false) !== (entry.active !== false)) { nueva.active = previa.active; suscripcionCambiarEstado(nueva, entry.active !== false); }
                } else {
                    entry.altaDesde = todayISO();
                    Object.keys(entry).forEach(function (k) { if (entry[k] === undefined) delete entry[k]; });
                    entries.push(entry);
                }
                return true;
            }));
        },
        suscripcionDatos: function (id) {
            var e = entries.find(function (x) { return String(x.id) === id; });
            return JSON.stringify(e ? { id: String(e.id), tipo: e.type, titulo: e.title || '', importe: String(cobroDe(e).cada > 1 ? cobroDe(e).importe : e.amount != null ? e.amount : ''), dia: cobroDe(e).dia, activa: e.active !== false, cuenta: e.proAccount || '', vigilar: cobroDe(e).vigilar, web: e.logoDominio || '', cada: cobroDe(e).cada, proximo: cobroDe(e).cada > 1 ? cobroProximo(e, todayISO()) || cobroFecha(e, cobroDe(e).mes) : '' } : null);
        },
        // openFinanceProTransactionModal: el borrador del editor con lo que hace falta para pintarlo.
        movimientoDatos: function (id, tipo) {
            var t = id ? financePro.transactions.find(function (x) { return String(x.id) === id; }) : null;
            var d = t ? Object.assign({}, t, { category: t.category || '', transferTo: t.transferTo || '', note: t.note || '' })
                : { type: tipo === 'income' ? 'income' : 'expense', account: FINANCE_PRO_ACCOUNT_KEYS[0], date: todayISO(), amount: '', category: '', note: '', transferTo: '' };
            return JSON.stringify({
                existe: !!t,
                tipo: d.type, fecha: d.date || todayISO(), importe: d.amount === '' || d.amount == null ? '' : String(d.amount).replace('.', ','),
                cuenta: d.account || FINANCE_PRO_ACCOUNT_KEYS[0], destino: d.transferTo || '', categoria: d.category || '', nota: d.note || '',
                viaje: !!d.viaje, viajeId: d.viajeId || '', ahorro: !!d.ahorro, inversion: d.investmentAccountId || '', hora: d.hora || '',
                ajuste: financeProEsAjuste(d), categoriaAuto: !!(d.categoriaAuto && d.category), pendiente: !!d.pendiente,
                banco: t ? String(t.bankNote || (!t.manual ? t.note || '' : '')) : '',
                cuentas: FINANCE_PRO_ACCOUNT_KEYS.map(function (k) { return { id: k, nombre: String(nombreCuenta(k)) }; }),
                categorias: financePro.categories.map(function (c) { return { id: String(c.id), nombre: String(c.name || c.id), tipo: c.type || '', icono: c.icon || 'other', color: c.color || '' }; }),
                viajes: financeProViajesConFecha().map(function (v) { return { id: String(v.id), nombre: String(financeProNombreViaje(v)) }; }),
                inversiones: (financeProfile.investmentAccounts || []).map(function (a) { return { id: String(a.id), nombre: String(a.name || 'inversión') }; })
            });
        },
        // ¿Es de la categoría Inversiones? (para enseñar «a qué inversión.»)
        esInversion: function (tipo, categoria) { return JSON.stringify(financeProEsInversion({ type: tipo, category: categoria })); },
        // saveFinanceProTransaction, sin pantalla: mismas reglas al crear y al editar.
        guardarMovimiento: function (datos) {
            var d = JSON.parse(datos);
            return JSON.stringify(enCopia(function () {
                var amount = Math.abs(financeProParseEuroAmount(d.importe));
                if (!(amount > 0)) throw new Error('Introduce un importe válido');
                if (d.tipo === 'transfer' && (!d.destino || d.destino === d.cuenta)) throw new Error('Elige una cuenta destino distinta');
                var esInv = financeProEsInversion({ type: d.tipo, category: d.categoria });
                var entry = {
                    id: d.id || ('ptx_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7)),
                    date: d.fecha || todayISO(), account: d.cuenta, type: d.tipo, amount: amount,
                    category: d.tipo === 'transfer' ? undefined : (d.categoria || undefined),
                    investmentAccountId: d.inversion && esInv ? d.inversion : undefined,
                    transferTo: d.tipo === 'transfer' ? d.destino : undefined,
                    note: (d.nota || '').trim() || undefined,
                    viaje: d.tipo === 'expense' && d.viaje ? true : undefined,
                    viajeId: d.tipo === 'expense' && d.viaje && d.viajeId ? d.viajeId : undefined,
                    ahorro: d.tipo !== 'transfer' && d.ahorro ? true : undefined,
                    hora: d.hora || financeProHoraAhora(d.fecha || todayISO())
                };
                var prev = financePro.transactions.find(function (t) { return String(t.id) === String(entry.id); });
                if (prev) ['manual', 'recurringEntryId', 'cicloMes', 'programadoId', 'conciliado', 'bankNote', 'pendiente', 'noDuplicadoDe', 'claveImport', 'ajuste', 'orden'].forEach(function (k) { if (prev[k] !== undefined) entry[k] = prev[k]; });
                else entry.manual = true;
                if (prev && !prev.manual && !prev.bankNote && prev.note && entry.note !== prev.note) entry.bankNote = prev.note;
                if (prev && !prev.manual && !prev.claveImport) {
                    var clave = prev.account + '|' + prev.date + '|' + prev.amount + '|' + (prev.bankNote != null ? prev.bankNote : (prev.note != null ? prev.note : ''));
                    var nueva = entry.account + '|' + entry.date + '|' + entry.amount + '|' + (entry.bankNote != null ? entry.bankNote : (entry.note != null ? entry.note : ''));
                    if (clave !== nueva) entry.claveImport = clave;
                }
                Object.keys(entry).forEach(function (k) { if (entry[k] === undefined) delete entry[k]; });
                var idx = financePro.transactions.findIndex(function (t) { return String(t.id) === String(entry.id); });
                if (idx >= 0) financePro.transactions[idx] = entry; else financePro.transactions.push(entry);
                return entry.category ? financeProAutoCategorizar() : 0;
            }));
        },
        borrarMovimiento: function (id) {
            return JSON.stringify(enCopia(function () { financePro.transactions = financePro.transactions.filter(function (t) { return String(t.id) !== id; }); return true; }));
        },
        // Gastos del mes por categoría, con el mes anterior al lado. Sin lo neutro (financeProNeutro: ahorro, ajustes e
        // inversión) ni los traspasos (no son gasto).
        gastosMes: function (mes) {
            var month = presMes(mes), prev = longtermMonthOffset(month, -1);
            var suma = {}, n = {}, antes = {}, meses = {};
            financePro.transactions.forEach(function (t) {
                if (t.type !== 'expense' || financeProNeutro(t) || typeof t.date !== 'string') return;
                var m = t.date.slice(0, 7), k = t.category || '', v = Number(t.amount) || 0;
                meses[m] = true;
                if (m === month) { suma[k] = (suma[k] || 0) + v; n[k] = (n[k] || 0) + 1; }
                else if (m === prev) antes[k] = (antes[k] || 0) + v;
            });
            var total = 0, totalAntes = 0;
            Object.keys(suma).forEach(function (k) { total += suma[k]; });
            Object.keys(antes).forEach(function (k) { totalAntes += antes[k]; });
            var cats = Object.keys(suma).map(function (k) {
                var c = financeProCategoryById(k);
                return { id: k, nombre: String((c && c.name) || 'sin categoría').toLowerCase(), icono: (c && c.icon) || 'other', color: (c && c.color) || '',
                    total: n2(suma[k]), anterior: n2(antes[k] || 0), n: n[k] };
            }).sort(function (a, b) { return b.total - a.total; });
            var lista = Object.keys(meses).sort();
            return JSON.stringify({
                mes: month, titulo: financeMonthLabel(month), anteriorNombre: MESES[Number(prev.slice(5)) - 1],
                total: n2(total), totalAnterior: n2(totalAntes), categorias: cats,
                mesAnterior: lista.length && lista[0] < month ? prev : '', mesSiguiente: month < financeMonthKey() ? longtermMonthOffset(month, 1) : ''
            });
        },
        // ---- objetivo de patrimonio (openFinanceTargetEditor / saveFinanceTargetEditor) ----
        objetivoDatos: function () {
            return JSON.stringify({ cuentas: Number(financeProfile.cashTarget || 0), emergencia: Number(financeProfile.emergencyTarget || 0), inversion: Number(financeProfile.investedTarget || 0) });
        },
        guardarObjetivo: function (datos) {
            var a = JSON.parse(datos);
            return JSON.stringify(enCopia(function () {
                financeProfile.cashTarget = Math.max(0, Number(a.cuentas) || 0);
                financeProfile.emergencyTarget = Math.max(0, Number(a.emergencia) || 0);
                financeProfile.investedTarget = Math.max(0, Number(a.inversion) || 0);
                refreshCurrentMonthSnapshot();
                return true;
            }));
        },
        // ponerInversionDesde (la gráfica con inversión y emergencia).
        inversionDesde: function (fecha) {
            return JSON.stringify(enCopia(function () { financeProfile.inversionDesde = /^\d{4}-\d{2}-\d{2}$/.test(fecha || '') ? fecha : null; return true; }));
        },
        // ---- ficha de una cuenta de inversión (js/inversion.js) ----
        // openFichaInversion: al abrirla, las aportaciones que salen de los movimientos se ponen al día.
        inversionAbrir: function (id) {
            return JSON.stringify(enCopia(function () { if (invCuenta(id) && invSincronizarMovimientos()) syncInvestedTotal(); return true; }));
        },
        inversionDatos: function (id, mes) {
            var acc = invCuenta(id);
            if (!acc) throw new Error('Esa inversión ya no está');
            var d = invDatos(acc), hoy = financeMonthKey(), m = presMes(mes || hoy);
            var existe = (acc.contributions || []).find(function (c) { return c.month === m; });
            var anterior = (acc.contributions || []).filter(function (c) { return c.month < m; }).sort(function (a, b) { return b.month.localeCompare(a.month); })[0];
            var heredado = !existe && anterior;
            var movMes = invTraspasosPorMes(acc)[m];
            var aportacion = movMes ? movMes.suma : existe ? Number(existe.amount) || 0 : anterior ? Number(anterior.amount) || 0 : null;
            var distinto = !!(movMes && existe && existe.guardado && Math.abs((Number(existe.amount) || 0) - movMes.suma) > 0.005);
            var valor = existe && existe.value !== undefined && existe.value !== null && existe.value !== '' ? Number(existe.value) : null;
            var ref = invReferencia(acc, d, m, aportacion || 0);
            var largo = function (iso) { var x = new Date(iso + 'T12:00:00'); return x.getDate() + ' de ' + MESES[x.getMonth()]; };
            var estado = existe && existe.guardado ? 'guardado' + (existe.guardadoEn ? ' el ' + largo(existe.guardadoEn) : '') + '.'
                : existe && existe.desdeCorreo ? 'rellenado con el correo del banco y tus movimientos: revísalo y guárdalo.'
                : existe && existe.deMovimientos ? 'aportación de tus movimientos: falta el valor de la cuenta.'
                : existe ? 'apuntado.' : heredado ? 'sin guardar: trae lo de ' + financeMonthLabel(anterior.month).toLowerCase() + '.' : 'sin guardar.';
            var R = invTasa(acc), A = d.ultimaAportacion, P = d.valor;
            var texto = function (h) { return String(h || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(); };
            var orden = [hoy].concat(d.meses.map(function (x) { return x.c.month; }));
            var meses = orden.filter(function (x, i) { return orden.indexOf(x) === i; }).sort().reverse();
            return JSON.stringify({
                nombre: String(acc.name || 'inversión'),
                valor: d.valor, aportado: d.aportado, ganancia: d.ganancia, acumulada: d.acumulada, media: d.media, anual: d.anual,
                mes: m, mesTitulo: financeMonthLabel(m).toLowerCase(), meses: meses.map(function (x) { return { id: x, titulo: financeMonthLabel(x).toLowerCase() }; }),
                aportacion: aportacion, deMovimientos: !!movMes,
                movimientos: movMes ? movMes.lista.map(function (t) { return { dia: invFechaCorta(t.date), importe: (t.type === 'income' ? -1 : 1) * Math.abs(Number(t.amount) || 0) }; }) : [],
                distinto: distinto, guardadoAportacion: existe ? Number(existe.amount) || 0 : 0, sumaMovimientos: movMes ? movMes.suma : 0,
                valorMes: valor, referencia: ref ? { valor: ref.valor, texto: texto(ref.texto) } : null, estado: estado,
                correo: existe && existe.correo ? Number(existe.correo.valor) || 0 : null,
                tasa: R, extra: INV_EXTRA, ultimaAportacion: A,
                caracter: invCaracter(acc),
                // Como en la web: con criptomonedas o acciones, una remunerada o a corto plazo, no se dibuja un futuro.
                proyeccion: (invCaracter(acc) !== 'fondo' || acc.horizonte === 'corto' ? [] : acc.horizonte === 'medio' ? [1, 3, 5, 10] : [5, 10, 15, 20, 25]).map(function (a) { var n = a * 12; return { anios: a, puesto: P + A * n, base: invFuturo(P, A, R, n), mas: invFuturo(P, A + INV_EXTRA, R, n) }; }),
                historico: d.meses.slice().reverse().map(function (x, i, l) {
                    return { mes: x.c.month, titulo: financeMonthLabel(x.c.month).toLowerCase(), aportacion: x.amount, aportado: x.aportado, valor: x.value, ganancia: x.ganancia,
                        rent: x === d.meses[0] ? null : x.rent, origen: x.c.guardado ? 'guardado.' : x.c.desdeCorreo ? 'del correo.' : x.c.deMovimientos ? 'de movimientos.' : 'a mano.' };
                })
            });
        },
        // invGuardarMes, sin preguntar: la app pregunta antes si el valor se aleja más de un 10 % de la referencia.
        inversionGuardarMes: function (id, mes, aportacionTxt, valorTxt) {
            return JSON.stringify(enCopia(function () {
                var acc = invCuenta(id);
                if (!acc) throw new Error('Esa inversión ya no está');
                var m = presMes(mes);
                var movMes = invTraspasosPorMes(acc)[m];
                var aportacion = movMes ? movMes.suma : Number(String(aportacionTxt).replace(',', '.'));
                if (!isFinite(aportacion) || aportacion < 0 || (!movMes && String(aportacionTxt).trim() === '')) throw new Error('Pon la aportación del mes');
                var valor = Number(String(valorTxt).replace(',', '.'));
                if (String(valorTxt).trim() === '' || !isFinite(valor)) throw new Error('Pon el valor de la cuenta');
                acc.contributions = acc.contributions || [];
                var previo = acc.contributions.find(function (c) { return c.month === m; });
                var fila = Object.assign({}, previo || {}, { month: m, amount: Math.round(aportacion * 100) / 100, value: Math.round(valor * 100) / 100, guardado: true, guardadoEn: todayISO() });
                delete fila.desdeCorreo;
                if (movMes) fila.deMovimientos = true; else delete fila.deMovimientos;
                acc.contributions = acc.contributions.filter(function (c) { return c.month !== m; }).concat(fila);
                syncInvestedTotal();
                if (m === financeMonthKey()) refreshCurrentMonthSnapshot();
                return financeMonthLabel(m) + ' guardado';
            }));
        },
        inversionUsarMovimientos: function (id, mes) {
            return JSON.stringify(enCopia(function () {
                var acc = invCuenta(id), m = presMes(mes);
                var movMes = acc && invTraspasosPorMes(acc)[m];
                var c = movMes && (acc.contributions || []).find(function (x) { return x.month === m; });
                if (!c) return false;
                c.amount = movMes.suma;
                c.deMovimientos = true;
                invSincronizarMovimientos();
                syncInvestedTotal();
                return true;
            }));
        },
        inversionTasa: function (v, id) {
            return JSON.stringify(enCopia(function () {
                var n = Number(String(v).replace(',', '.'));
                if (!isFinite(n)) throw new Error('Pon un número');
                n = Math.max(-20, Math.min(30, n));
                // Cada cuenta lleva la suya, como en la web.
                if (id) cuentaInv(id).rentabilidad = n; else financeProfile.inversionRentabilidad = n;
                return true;
            }));
        },
        // ---- posiciones, horizonte, riesgo y precios (08-12, js/inversion.js) ----
        inversionPosiciones: function (id) {
            var acc = cuentaInv(id), v = invValorConPosiciones(acc);
            return JSON.stringify({ horizonte: String(acc.horizonte || ''), riesgo: String(acc.riesgo || ''), enPatrimonio: acc.enPatrimonio !== false,
                efectivo: v ? v.efectivo : 0, sinPrecio: v ? !!v.sinPrecio : false, posiciones: (acc.posiciones || []).map(posicionDatos) });
        },
        // invCambiarAjuste: horizonte y riesgo ('' lo quita) o enPatrimonio ('true' / 'false').
        inversionAjuste: function (id, campo, valor) {
            return JSON.stringify(enCopia(function () {
                var acc = cuentaInv(id);
                if (campo === 'nombre') {
                    var nombre = String(valor || '').trim().slice(0, 60);
                    if (!nombre) throw new Error('ponle un nombre a la cuenta.');
                    if ((financeProfile.investmentAccounts || []).some(function (a) { return a !== acc && financeProNormalizar(a.name || '').trim() === financeProNormalizar(nombre).trim(); })) throw new Error('ya hay otra cuenta con ese nombre.');
                    acc.name = nombre;
                } else if (campo === 'enPatrimonio') { if (valor === 'true') delete acc.enPatrimonio; else acc.enPatrimonio = false; syncInvestedTotal(); }
                else if (campo === 'horizonte' || campo === 'riesgo') { if (valor) acc[campo] = valor; else delete acc[campo]; }
                else throw new Error('Ajuste desconocido');
                return true;
            }));
        },
        // saveAddInvestmentAccount con invCrearCuenta (la primera cuenta conserva sus traspasos al crear la segunda).
        inversionCrear: function (nombre, notas) {
            return JSON.stringify(enCopia(function () {
                var n = String(nombre || '').trim();
                if (!n) throw new Error('Ponle un nombre a la cuenta');
                var acc = invCrearCuenta(n, String(notas || '').trim());
                syncInvestedTotal();
                return String(acc.id);
            }));
        },
        // guardarInvOperacion: activo {fuente, id, simbolo, nombre, tipo, posId?}; op {tipo, cantidad, precio, comision, fecha}.
        inversionOperacion: function (id, activoTxt, opTxt) {
            return JSON.stringify(enCopia(function () {
                var acc = cuentaInv(id), activo = JSON.parse(activoTxt || 'null'), op = JSON.parse(opTxt || '{}');
                if (!activo || !activo.fuente || !activo.id) throw new Error('Elige el activo');
                var cantidad = invNumero(op.cantidad), precio = euros(op.precio), comision = euros(op.comision) || 0;
                var tipo = op.tipo === 'venta' ? 'venta' : 'compra';
                if (!(cantidad > 0) || !(precio > 0)) throw new Error('Pon la cantidad y el precio por unidad');
                if (!/^\d{4}-\d{2}-\d{2}$/.test(op.fecha || '')) throw new Error('Pon la fecha');
                if (tipo === 'venta') {
                    var p = (acc.posiciones || []).find(function (x) { return (activo.posId && x.id === activo.posId) || (x.fuente === activo.fuente && x.idPrecio === activo.id); });
                    if (!p || invPosicionDatos(p).cantidad + 1e-9 < cantidad) throw new Error('No tienes tanta cantidad para vender');
                }
                invApuntarOperacion(acc, activo, { fecha: op.fecha, tipo: tipo, cantidad: cantidad, precio: precio, comision: comision });
                invAplicarPrecios();
                return tipo === 'venta' ? 'Venta apuntada.' : 'Compra apuntada.';
            }));
        },
        inversionPlan: function (id, posId, planTxt) {
            return JSON.stringify(enCopia(function () {
                var p = (cuentaInv(id).posiciones || []).find(function (x) { return x.id === posId; });
                if (!p) throw new Error('Esa posición ya no está');
                var a = JSON.parse(planTxt || '{}');
                var objetivo = euros(a.objetivo), aportacion = euros(a.aportacion), cada = String(a.cada || '');
                var plan = { motivo: String(a.motivo || '').trim().slice(0, 400), salida: String(a.salida || '').trim().slice(0, 160) };
                if (objetivo > 0) plan.objetivo = objetivo;
                if (aportacion > 0 && cada) { plan.aportacion = aportacion; plan.cada = cada; }
                if (Object.keys(plan).some(function (k) { return !!plan[k]; })) p.plan = plan; else delete p.plan;
                return 'Plan guardado.';
            }));
        },
        inversionBorrarOperacion: function (id, posId, opId) {
            return JSON.stringify(enCopia(function () {
                var p = (cuentaInv(id).posiciones || []).find(function (x) { return x.id === posId; });
                if (!p) throw new Error('Esa posición ya no está');
                p.operaciones = (p.operaciones || []).filter(function (o) { return o.id !== opId; });
                invAplicarPrecios();
                return true;
            }));
        },
        inversionBorrarPosicion: function (id, posId) {
            return JSON.stringify(enCopia(function () {
                var acc = cuentaInv(id);
                acc.posiciones = (acc.posiciones || []).filter(function (p) { return p.id !== posId; });
                invAplicarPrecios();
                return true;
            }));
        },
        // Lo que hay que pedir a la función cotizaciones (invActualizarPrecios).
        inversionPreciosPedir: function () {
            var pos = (financeProfile.investmentAccounts || []).reduce(function (l, a) { return l.concat(a.posiciones || []); }, []).filter(function (p) { return p.fuente && p.idPrecio; });
            var unicos = function (l) { return l.filter(function (x, i) { return l.indexOf(x) === i; }); };
            return JSON.stringify({
                cripto: unicos(pos.filter(function (p) { return p.fuente === 'coingecko'; }).map(function (p) { return String(p.idPrecio); })),
                valores: unicos(pos.filter(function (p) { return p.fuente === 'yahoo'; }).map(function (p) { return String(p.idPrecio); }))
            });
        },
        // Los precios que llegan de cotizaciones (o los guardados en el iPhone). Como la web, solo se guarda en la nube la
        // foto del día (la primera de cada día); el resto se queda en la memoria del motor.
        inversionPrecios: function (txt) {
            var d = JSON.parse(txt || '{}');
            Object.keys(d.cripto || {}).forEach(function (k) { if (d.cripto[k]) invPrecios['coingecko:' + k] = d.cripto[k]; });
            Object.keys(d.valores || {}).forEach(function (k) { if (d.valores[k]) invPrecios['yahoo:' + k] = d.valores[k]; });
            var hoy = todayISO();
            var nueva = (financeProfile.investmentAccounts || []).some(function (a) { return invValorConPosiciones(a) && !(a.diario && a.diario[hoy] !== undefined); });
            if (nueva) return JSON.stringify(enCopia(function () { invAplicarPrecios(); return true; }));
            invAplicarPrecios();
            cambio = true;
            invalidar();
            return JSON.stringify({ resultado: true, cambios: null });
        },
        // ---- presupuestos del mes en el móvil ----
        presupuestoDatos: function (mes) {
            var month = presMes(mes);
            var plan = presupuestoPlanDe(month).plan;
            return JSON.stringify({ borrador: presBorrador(plan), vista: presVista(month, plan), mesAnterior: longtermMonthOffset(month, -1), mesSiguiente: longtermMonthOffset(month, 1) });
        },
        presupuestoModelo: function (mes, borrador) {
            var month = presMes(mes);
            return JSON.stringify(presVista(month, presPlan(month, JSON.parse(borrador))));
        },
        presupuestoHeredar: function (mes) {
            var month = presMes(mes);
            var prev = longtermMonthOffset(month, -1);
            var fuente = (financeProfile.budgetHistory || []).find(function (h) { return h.month === prev; }) || (financeProfile.budgetPlans || {})[prev];
            if (!fuente || (!fuente.salary && !fuente.contributions && !(fuente.allocations || []).length)) throw new Error('No hay planificación de ' + financeMonthLabel(prev));
            var b = presBorrador({ salary: fuente.salary, contributions: fuente.contributions, autoQuitadas: fuente.autoQuitadas,
                allocations: (fuente.allocations || []).map(function (a) { return Object.assign({}, a, { id: 'ba_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6) }); }) });
            b.heredado = true;
            return JSON.stringify(b);
        },
        // saveFinanceBudgetDraft: una sola escritura de budgetPlans[mes].
        guardarPresupuesto: function (mes, borrador) {
            var month = presMes(mes);
            var plan = presPlan(month, JSON.parse(borrador));
            return JSON.stringify(enCopia(function () {
                if (!financeProfile.budgetPlans || typeof financeProfile.budgetPlans !== 'object') financeProfile.budgetPlans = {};
                financeProfile.budgetPlans[month] = JSON.parse(JSON.stringify(plan));
                return true;
            }));
        },
        // ---- «más opciones.» (mobileFinMenu): lo que enseñan sus modales, como datos ----
        // Los duplicados solo cuando se abren (findFinanceProDuplicates es cuadrático: casi 1 s con 3.000 movimientos en Node).
        gestion: function (conDuplicados) {
            var dup = conDuplicados ? findFinanceProDuplicates() : [];
            var pos = conDuplicados ? findFinanceProPosiblesDuplicados(dup) : [];
            var item = function (t) {
                var cat = financeProCategoryById(t.category);
                return { id: String(t.id), texto: nombreCuenta(t.account) + ', ' + financeDateLabelShort(t.date) + (cat ? ', ' + cat.name : ''), nota: String(t.note || ''), tipo: t.type, importe: Number(t.amount) || 0 };
            };
            return JSON.stringify({
                cuentas: FINANCE_PRO_ACCOUNT_KEYS.map(function (k) { return { id: k, nombre: String(nombreCuenta(k)), saldo0: Number(financePro.accounts[k].balance0 || 0), saldo: financeProAccountBalance(k) }; }),
                categorias: financePro.categories.map(function (c) { return { id: String(c.id), nombre: String(c.name || ''), tipo: c.type || '', color: c.color || '', icono: c.icon || 'other' }; }),
                paleta: FINANCE_PRO_PALETTE,
                reglas: (financePro.rules || []).map(function (r) { return { id: String(r.id), texto: String(r.matchText || ''), cuenta: String(nombreCuenta(r.otherAccount)), activa: !!r.enabled }; }),
                duplicados: dup.map(function (p) { return [item(p[0]), item(p[1])]; }),
                posibles: pos.map(function (p) { return [item(p[0]), item(p[1])]; })
            });
        },
        dividirCandidatos: function (origen, palabras) {
            dividirCat = { origen: origen, nombre: '', palabras: palabras, fuera: new Set() };
            var l = dividirCategoriaCandidatos();
            dividirCat = null;
            return JSON.stringify(l.map(function (t) { return { id: String(t.id), dia: financeDateLabelShort(t.date), concepto: String(t.note || t.bankNote || 'movimiento'), importe: Number(t.amount) || 0 }; }));
        },
        // 0.25, salud de Finanzas (js/finanzas-salud.js): todo lo de la hoja «salud.» en una lectura.
        salud: function (opciones) {
            var o = JSON.parse(opciones || '{}');
            var filaP = function (p) { var f = fila(p.t); f.propuesta = p.tipo; f.motivo = String(p.motivo || ''); f.con = p.con ? fila(p.con) : null; return f; };
            var mes = financeMonthKey();
            var c = saludColchones();
            var propuestas = saludPropuestas();
            var ingresoCobro = Number(o.ingreso) > 0 ? Number(o.ingreso) : (c.estabilizacion.base || finResSueldoPrevisto(mes) || 0);
            var a = saludAjustes();
            return JSON.stringify({
                avisos: saludAvisos(),
                propuestas: propuestas.slice(0, 150).map(filaP),
                porRevisar: saludPorRevisar(propuestas).slice(0, 150).map(function (p) { var f = fila(p.t); f.motivo = p.motivo; f.bizum = /bizum/i.test(p.t.bankNote || p.t.note || ''); return f; }),
                bizumsRecibidos: saludBizumsRecibidos().length,
                presupuesto: saludPresupuestoAvisos(mes),
                futuros: saludPresupuestosFuturos().map(function (x) { return { mes: x.mes, titulo: financeMonthLabel(x.mes), duplicados: x.duplicados.length, suscripcionesFuera: x.suscripcionesFuera, fijosFuera: x.fijosFuera, exceso: x.exceso, ingresos: x.ingresos, asignado: x.asignado }; }),
                colchones: c,
                costeNeto: saludCosteNeto(o.mes || mes),
                semanal: saludSemanal(),
                cierre: saludCierre(o.cierre || null),
                reparto: saludReparto(ingresoCobro),
                suscripciones: saludSuscripcionesRevisar(),
                deseos: saludDeseos(),
                fechasTraspaso: traspasosConFechaDelBanco().slice(0, 150).map(function (x) {
                    var f = fila(x.t);
                    return { id: f.id, titulo: f.titulo, meta: f.meta, importe: f.importe, dia: f.dia, nuevoDia: fechaCorta(x.fecha) };
                }),
                ajustes: { mesesObjetivo: a.mesesObjetivo, umbralFondo: a.umbralFondo, extraEmergencia: a.extraEmergencia, ordinario: a.ordinario, tramos: a.tramos, avisos: { semanal: !!a.avisos.semanal, cierre: !!a.avisos.cierre, trimestral: !!a.avisos.trimestral } },
                cuentas: financeProCuentas().map(function (k) { return { id: k, nombre: String(nombreCuenta(k)) }; }),
                categorias: financePro.categories.map(function (x) { return { id: String(x.id), nombre: String(x.name || x.id), tipo: x.type || '', icono: x.icon || 'other', color: x.color || '' }; })
            });
        },
        // Las compras que puede devolver un ingreso, para elegir a mano.
        saludCompras: function (id) {
            var t = financePro.transactions.find(function (x) { return String(x.id) === id; });
            return JSON.stringify(saludComprasCandidatas(t, 8).map(function (x) { return fila(x.t); }));
        },
        fondoDatos: function (id) { return JSON.stringify(saludFichaFondo(id)); },
        saludAccion: function (nombre, datos) {
            var d = JSON.parse(datos || '{}');
            if (nombre === 'fechaTraspaso') return JSON.stringify(enCopia(function () { return ponerFechaTraspaso(d.ids || null); }));
            return JSON.stringify(enCopia(function () { return saludAccion(nombre, d); }));
        },
        // La foto de antes de importar (financeFotoFinanzas), para «deshacer importación.».
        foto: function () { return JSON.stringify(financeFotoFinanzas()); },
        accion: function (nombre, datos) {
            var a = JSON.parse(datos || '{}');
            return JSON.stringify(enCopia(function () {
                switch (nombre) {
                case 'cuentas':
                    a.cuentas.forEach(function (c) {
                        if (!financePro.accounts[c.id]) return;
                        var n = String(c.nombre || '').trim();
                        if (n) financePro.accounts[c.id].name = n;
                        financePro.accounts[c.id].balance0 = Number(String(c.saldo0).replace(',', '.')) || 0;
                    });
                    return true;
                case 'ajustarSaldo':
                    var target = financeProParseEuroAmount(String(a.saldo));
                    if (!Number.isFinite(target)) throw new Error('Introduce un importe válido');
                    var diff = Math.round((target - financeProAccountBalance(a.cuenta)) * 100) / 100;
                    if (Math.abs(diff) < 0.01) return 'El saldo ya coincidía';
                    financePro.transactions.push({ id: 'ptx_adj_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7), date: todayISO(), account: a.cuenta, type: diff > 0 ? 'income' : 'expense', amount: Math.abs(diff), note: 'Ajuste de saldo', ajuste: true });
                    return 'Saldo ajustado, ' + (diff > 0 ? '+' : '-') + financeMoney(Math.abs(diff));
                case 'restablecer':
                    financePro.accounts = { efectivo: { name: 'Efectivo', balance0: 0 }, bancos: { name: 'Bancos', balance0: 0 }, online: { name: 'Online', balance0: 0 } };
                    financePro.categories = financeProDefaultCategories();
                    financePro.transactions = []; financePro.categoryBudgets = {}; financePro.rules = []; financePro.programados = []; financePro.historialPresupuestos = {};
                    if (a.alcance === 'todo') financeProfile = financeProfileVacio();
                    return true;
                case 'categoria':
                    var nombreCat = String(a.nombre || '').trim();
                    if (!nombreCat) throw new Error('Ponle un nombre a la categoría');
                    financePro.categories.push({ id: 'cat_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), name: nombreCat, icon: FINANCE_PRO_CATEGORY_ICON_SET.some(function (i) { return i.key === a.icono; }) ? a.icono : 'other', color: a.color || FINANCE_PRO_PALETTE[0], type: a.tipo === 'income' ? 'income' : 'expense' });
                    return true;
                case 'borrarCategoria':
                    financePro.categories = financePro.categories.filter(function (c) { return String(c.id) !== a.id; });
                    financePro.transactions.forEach(function (t) { if (String(t.category) === a.id) delete t.category; });
                    return true;
                case 'dividir':
                    dividirCat = { origen: a.origen, nombre: String(a.nombre || '').trim(), palabras: a.palabras, fuera: new Set(a.fuera || []) };
                    var mover = dividirCategoriaCandidatos().filter(function (t) { return !dividirCat.fuera.has(String(t.id)); });
                    if (!mover.length || !dividirCat.nombre) { dividirCat = null; throw new Error('Nada que mover'); }
                    var origen = financeProCategoryById(dividirCat.origen);
                    var destino = financePro.categories.find(function (c) { return c.type === 'expense' && financeProNormalizar(c.name) === financeProNormalizar(dividirCat.nombre); });
                    if (!destino) {
                        var usados = new Set(financePro.categories.map(function (c) { return c.color; }));
                        destino = { id: 'cat_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), name: dividirCat.nombre, icon: (origen && origen.icon) || 'other', color: FINANCE_PRO_PALETTE.find(function (c) { return !usados.has(c); }) || FINANCE_PRO_PALETTE[0], type: 'expense' };
                        financePro.categories.push(destino);
                    }
                    mover.forEach(function (t) { t.category = destino.id; t.needsReview = false; delete t.categoriaAuto; });
                    dividirCat = null;
                    return mover.length + ' movimientos pasan de «' + ((origen && origen.name) || 'la categoría') + '» a «' + destino.name + '».';
                case 'regla':
                    var texto = String(a.texto || '').trim();
                    if (!texto) throw new Error('Escribe el texto a buscar en el concepto');
                    financePro.rules.push({ id: 'prule_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7), enabled: true, matchText: texto, otherAccount: a.cuenta });
                    return true;
                case 'activarRegla':
                    var r = financePro.rules.find(function (x) { return String(x.id) === a.id; });
                    if (r) r.enabled = !r.enabled;
                    return true;
                case 'borrarRegla':
                    financePro.rules = financePro.rules.filter(function (x) { return String(x.id) !== a.id; });
                    return true;
                case 'fusionar':
                    var x1 = financePro.transactions.find(function (t) { return String(t.id) === a.a; });
                    var x2 = financePro.transactions.find(function (t) { return String(t.id) === a.b; });
                    if (!x1 || !x2) return false;
                    var puntos = function (t) { return (t.manual ? 4 : 0) + (t.category ? 2 : 0) + (t.needsReview ? -1 : 0); };
                    var base = puntos(x1) >= puntos(x2) ? x1 : x2, otra = base === x1 ? x2 : x1;
                    if (otra.note) base.bankNote = otra.bankNote || otra.note;
                    if (!base.note && otra.note) base.note = otra.note;
                    if (!base.category && otra.category) { base.category = otra.category; base.needsReview = false; }
                    if (!base.recurringEntryId && otra.recurringEntryId) { base.recurringEntryId = otra.recurringEntryId; base.cicloMes = financeProCicloMes(otra); }
                    if (otra.pendiente) base.pendiente = true;
                    base.conciliado = true;
                    financePro.transactions = financePro.transactions.filter(function (t) { return t !== otra; });
                    return true;
                case 'noDuplicado':
                    var y1 = financePro.transactions.find(function (t) { return String(t.id) === a.a; });
                    var y2 = financePro.transactions.find(function (t) { return String(t.id) === a.b; });
                    if (!y1 || !y2) return false;
                    y1.noDuplicadoDe = (y1.noDuplicadoDe || []).concat([y2.id]);
                    y2.noDuplicadoDe = (y2.noDuplicadoDe || []).concat([y1.id]);
                    return true;
                // openFinanceProCuadre: los tres arreglos de un cuadre que no cuadra.
                case 'cuadreQuitar':
                    var ids = new Set((a.ids || []).map(String));
                    if (!ids.size) return false;
                    financePro.transactions = financePro.transactions.filter(function (t) { return !ids.has(String(t.id)); });
                    invalidar();
                    var c1 = ultimoCuadre, saldo = c1 ? Math.round(financeProAccountBalance(c1.cuenta) * 100) / 100 : 0;
                    return ids.size + (ids.size === 1 ? ' movimiento quitado. ' : ' movimientos quitados. ') + (c1 && Math.abs(saldo - c1.esperado) < 0.005 ? 'Cuadra con el extracto.' : 'Saldo: ' + financeMoney(saldo) + '.');
                case 'cuadreAjustar':
                    var c2 = ultimoCuadre;
                    if (!c2) return false;
                    var d2 = financeProDiferenciaCuadre(c2);
                    if (Math.abs(d2) < 0.005) return false;
                    financePro.transactions.push({ id: 'ptx_adj_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7), date: c2.hasta, account: c2.cuenta, type: d2 > 0 ? 'income' : 'expense', amount: Math.abs(d2), note: 'Ajuste de saldo', ajuste: true });
                    ultimoCuadre = null;
                    return 'Saldo ajustado al del extracto: ' + financeMoney(c2.esperado);
                case 'cuadreFijar':
                    var c3 = ultimoCuadre;
                    if (!c3) return false;
                    var d3 = financeProDiferenciaCuadre(c3);
                    if (Math.abs(d3) < 0.005) return false;
                    financePro.accounts[c3.cuenta].balance0 = Math.round((Number(financePro.accounts[c3.cuenta].balance0 || 0) + d3) * 100) / 100;
                    ultimoCuadre = null;
                    return financeProCuentaNombre(c3.cuenta) + ' empieza ahora con ' + financeMoney(financePro.accounts[c3.cuenta].balance0) + ' y cuadra con el extracto: ' + financeMoney(c3.esperado);
                case 'volver':
                    // financeAplicarVuelta: Finanzas como en la foto, y en las entradas solo la cuenta y el concepto del banco.
                    var foto = a.foto;
                    if (!foto || !foto.financePro) throw new Error('Esa copia ya no está');
                    if (!foto.recurrentes && Array.isArray(foto.entradas)) { foto.recurrentes = {}; foto.entradas.forEach(function (e) { if (e && e.id) foto.recurrentes[e.id] = { proAccount: e.proAccount, conceptoBanco: e.conceptoBanco }; }); }
                    financePro = JSON.parse(JSON.stringify(foto.financePro));
                    entries.forEach(function (e) {
                        var rr = foto.recurrentes && foto.recurrentes[e.id];
                        if (!rr) return;
                        ['proAccount', 'conceptoBanco'].forEach(function (k) { if (rr[k] === undefined) delete e[k]; else e[k] = rr[k]; });
                    });
                    return true;
                }
                throw new Error('acción desconocida');
            }));
        },
        suscripcion: function (id, accion) {
            return JSON.stringify(enCopia(function () {
                var e = entries.find(function (x) { return String(x.id) === id; });
                if (!e) return false;
                if (accion === 'baja') suscripcionCambiarEstado(e, false);
                else if (accion === 'alta') suscripcionCambiarEstado(e, true);
                else if (accion === 'visto') e.cobrosVistos = Array.from(new Set((e.cobrosVistos || []).concat(suscripcionCobrosTrasBaja(e).map(function (t) { return t.id; }))));
                else if (accion === 'borrar') entries = entries.filter(function (x) { return String(x.id) !== id; });
                return true;
            }));
        },
        // asistAnadirSuscripcion / asistIgnorarSuscripcion sin repintar ni guardar.
        detectada: function (clave, accion, nuevoId) {
            return JSON.stringify(enCopia(function () {
                if (accion === 'ignorar') { financePro.suscripcionesIgnoradas = Array.from(new Set((financePro.suscripcionesIgnoradas || []).concat([clave]))); return true; }
                var s = asistSuscripcionesDetectadas().find(function (x) { return x.clave === clave; });
                if (!s) return false;
                var nombre = s.nombre.charAt(0).toUpperCase() + s.nombre.slice(1);
                entries.push({ id: nuevoId, type: 'subscription', title: nombre, amount: s.importe, renewalDay: s.dia, active: true, proAccount: s.cuenta, conceptoBanco: asistNorm(s.concepto), categoryId: getCategoryIdForType('subscription'), tags: [], date: todayISO() });
                return nombre;
            }));
        },
        logoPendientes: function () {
            var mes = isoLocal(new Date(Date.now() - 30 * 86400000));
            return JSON.stringify(entries.filter(function (e) {
                return (e.type === 'subscription' || e.type === 'fixed_expense') && (e.title || '').trim() && (e.logo === undefined || (e.logo === false && (e.logoIntento || '') < mes));
            }).slice(0, 8).map(function (e) { return { id: String(e.id), q: e.title.trim(), dominio: e.logoDominio || logoDominioConocido(e.title) || '', adivinar: e.type === 'subscription' }; }));
        },
        logos: function () {
            var r = {};
            entries.forEach(function (e) { if ((e.type === 'subscription' || e.type === 'fixed_expense') && logo(e)) r[String(e.id)] = logo(e); });
            return JSON.stringify(r);
        },
        importarPreparar: function (texto, cuenta) {
            var datos = texto;
            try { var p = JSON.parse(texto); if (Array.isArray(p)) datos = p; } catch (e) {}
            imp = financeProPrepararImport(datos, cuenta || undefined);
            return JSON.stringify(vistaImport());
        },
        importarCuenta: function (k) {
            if (financeProCuentasImportables().indexOf(k) < 0) return JSON.stringify(vistaImport());
            imp.mapping.account = k; imp.excluidas = null; imp.cuentaConfirmada = true; return JSON.stringify(vistaImport());
        },
        importarFormato: function (clave, valor) { financeProElegirFormato(imp, clave, valor); return JSON.stringify(vistaImport()); },
        importarConfirmar: function () { imp.cuentaConfirmada = true; return JSON.stringify(vistaImport()); },
        importarFila: function (fila, marcada) {
            fila = Number(fila); marcada = marcada === true || marcada === 'true';
            var f = financeProFilasDelExtracto(imp)[fila];
            if (f && f.bloqueada) return JSON.stringify(vistaImport());
            imp.excluidas = new Set(imp.excluidas);
            if (marcada) imp.excluidas.delete(fila); else imp.excluidas.add(fila);
            return JSON.stringify(vistaImport());
        },
        importarEjecutar: function () {
            if (!imp || !financeProListoParaImportar(imp)) throw new Error(imp && !financeProCuentaConfirmada(imp) ? 'Elige la cuenta primero' : 'Elige el formato de fechas e importes primero');
            var r = enCopia(function () {
                renderFinanceProImportFilas(imp);
                var antes = financePro.transactions.length;
                var x = financeProEjecutarImport(imp);
                // Como confirmFinanceProImport: tras importar, cuadre con el saldo del extracto y fuera los duplicados claros.
                invalidar();
                var cuadre = financeProCuadreExtracto(imp);
                var quitados = cuadre ? financeProResolverDuplicados(cuadre) : 0;
                if (quitados) { invalidar(); cuadre = financeProCuadreExtracto(imp); }
                ultimoCuadre = cuadre && !cuadre.cuadra ? JSON.parse(JSON.stringify(cuadre)) : null;
                var marcadosCuadre = cuadre && !cuadre.cuadra ? financeProSobrantesQueCuadran(cuadre) : new Set();
                var detalle = ultimoCuadre ? {
                    desde: financeDateLabelShort(cuadre.desde), hasta: financeDateLabelShort(cuadre.hasta),
                    sobran: (cuadre.sobran || []).map(function (t) { return { id: String(t.id), dia: financeDateLabelShort(t.date), concepto: String(t.note || t.bankNote || (financeProCategoryById(t.category) || {}).name || 'movimiento'), tipo: t.type, importe: Number(t.amount) || 0, marcado: marcadosCuadre.has(t.id), motivo: financeProPorQueSobra(t, cuadre) }; }),
                    faltan: (cuadre.faltan || []).map(function (f) { return { dia: financeDateLabelShort(f.fechas[0]), concepto: String(f.desc || ''), importe: Number(f.val) || 0 }; })
                } : null;
                return { nuevos: financePro.transactions.length - antes, texto: financeProResumenImport(x), quitados: quitados || 0,
                    cuadre: cuadre ? { cuadra: !!cuadre.cuadra, esperado: cuadre.esperado, actual: cuadre.actual, diff: cuadre.diff || 0, saldoBanco: cuadre.saldoBanco != null ? cuadre.saldoBanco : null, retenido: cuadre.retenido || 0, cuenta: String(nombreCuenta(cuadre.cuenta)), detalle: detalle } : null };
            });
            imp = null;
            return JSON.stringify(r);
        }
    };
})();
