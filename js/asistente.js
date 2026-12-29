        // ============================================================
        //  ASISTENTE: lo que Bitácora hace por su cuenta con tus datos.
        //  Resumen de la semana, presupuesto con aviso suave, suscripciones
        //  que se repiten en el banco, «¿me lo puedo permitir?», respuestas
        //  en el buscador y la tarea de regalo antes de cada cumpleaños.
        // ============================================================

        const ASIST_MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
        const asistNorm = t => stripAccents(String(t || '').toLowerCase()).replace(/\s+/g, ' ').trim();
        const asistDias = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000);
        const asistSumar = (iso, k) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + k); return isoLocal(d); };
        const asistFecha = (iso, larga) => new Date(iso + 'T12:00:00').toLocaleDateString('es-ES', larga ? { weekday: 'long', day: 'numeric', month: 'long' } : { day: 'numeric', month: 'short' }).replace('.', '');

        // Gasto real (sin traspasos ni bolsillos de ahorro) entre dos fechas.
        function asistGasto(desde, hasta, filtro) {
            return financePro.transactions.filter(t => t.type === 'expense' && !financeProNeutro(t) && t.date >= desde && t.date <= hasta && (!filtro || filtro(t)));
        }

        // ------------------------------------------------------------
        //  LO QUE CUESTA UN PLAN (28-12). «coste» en el evento o el viaje:
        //  { previsto, gastos: [ids] }. Los gastos de un viaje siguen siendo
        //  los de siempre (t.viaje y t.viajeId); los de un evento van en su
        //  lista y no en el movimiento: editarlo desde una app sin actualizar
        //  rehace el movimiento y se perdería la unión. La hoja es
        //  js/bajo-demanda/coste-plan.js.
        // ------------------------------------------------------------
        const planTienePrecio = e => e.type === 'event' || e.type === 'travel';
        const planIds = e => Array.isArray(e.coste?.gastos) ? e.coste.gastos.map(String) : [];

        function planGastos(e) {
            if (e.type === 'travel') return financeProGastosDelViaje(e);
            const ids = new Set(planIds(e));
            return ids.size ? financePro.transactions.filter(t => t.type === 'expense' && ids.has(String(t.id))).sort((a, b) => a.date.localeCompare(b.date)) : [];
        }

        function planCoste(e) {
            const gastos = planGastos(e);
            const unido = gastos.reduce((s, t) => s + (Number(t.amount) || 0), 0);
            const aMano = e.type === 'travel' ? (e.expenses || []).reduce((s, x) => s + (Number(x.amount) || 0), 0) : 0;
            const previsto = Math.max(0, Number(e.coste?.previsto) || 0);
            const total = Math.round((unido + aMano) * 100) / 100;
            return { gastos, aMano, previsto, total, queda: Math.round(Math.max(0, previsto - total) * 100) / 100 };
        }

        // En la ficha del evento, como «Aviso»: la cifra si la hay y el botón que abre la hoja.
        function planCampoFicha(e) {
            const c = planCoste(e);
            const texto = c.previsto && c.total ? `${financeMoney(c.total)} de ${financeMoney(c.previsto)} previstos.` : c.previsto ? `${financeMoney(c.previsto)} previstos.` : c.total ? `${financeMoney(c.total)}.` : 'sin apuntar.';
            return detailField('Lo que cuesta', `<span class="evento-aviso-fila">${texto}<button class="evento-aviso-btn" onclick="openCostePlan('${jsAttr(e.id)}')">${c.previsto || c.total ? 'ver.' : 'apuntar.'}</button></span>`);
        }

        // Al fundir dos movimientos (el apuntado a mano y el del banco), el plan sigue al que se queda.
        function planCambiarGasto(viejo, nuevo) {
            entries.forEach(e => {
                if (planIds(e).includes(String(viejo))) e.coste = { ...e.coste, gastos: [...new Set(planIds(e).map(id => id === String(viejo) ? String(nuevo) : id))] };
            });
        }

        const planFechas = e => e.type === 'travel' ? [e.startDate || '', e.endDate || e.startDate || ''] : [e.date || '', e.endDate > e.date ? e.endDate : e.date || ''];

        // ------------------------------------------------------------
        //  TU MES, YA COMPROMETIDO (28-12): lo que va a salir de tus cuentas
        //  de aquí a fin de mes aunque no hagas nada más. Tres cosas que no se
        //  pisan: los cobros que no han llegado, los gastos programados y, de
        //  los planes con precio, lo que falta por pagar. Un viaje que acaba
        //  el mes que viene cuenta entero.
        // ------------------------------------------------------------
        function mesComprometido() {
            const hoy = todayISO(), fin = cobroFechaFinMes(hoy);
            const cobros = cobrosPendientesMes().map(x => ({ texto: x.e.title || 'sin nombre', fecha: x.fecha, importe: x.importe }));
            const programados = (financePro.programados || []).filter(p => p.date > hoy && p.date <= fin && Number(p.amount) > 0)
                .map(p => ({ texto: p.note || 'gasto programado', fecha: p.date, importe: Number(p.amount) }));
            // Un plan cuyo pago ya está programado (mismo importe, dentro de sus fechas) se cuenta una sola vez.
            const usados = new Set();
            const planes = entries.filter(e => planTienePrecio(e) && Number(e.coste?.previsto) > 0).map(e => {
                const [ini, ult] = planFechas(e), queda = ini && ini <= fin && ult >= hoy ? planCoste(e).queda : 0;
                return { texto: e.title || e.destination || 'plan', fecha: ini, importe: queda, ult };
            }).filter(p => p.importe > 0).sort((a, b) => a.fecha.localeCompare(b.fecha)).filter(p => {
                const i = programados.findIndex((g, k) => !usados.has(k) && Math.abs(g.importe - p.importe) < 0.005 && g.fecha >= p.fecha && g.fecha <= p.ult);
                if (i < 0) return true;
                usados.add(i);
                return false;
            });
            const suma = l => Math.round(l.reduce((s, x) => s + x.importe, 0) * 100) / 100;
            const r = { cobros, programados, planes, totalCobros: suma(cobros), totalProgramados: suma(programados), totalPlanes: suma(planes) };
            r.total = Math.round((r.totalCobros + r.totalProgramados + r.totalPlanes) * 100) / 100;
            return r;
        }

        function cobroFechaFinMes(iso) {
            return isoLocal(new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)), 0, 12));
        }

        function renderComprometidoLista(c) {
            const hoy = todayISO();
            const cuando = (x, plan) => x.fecha < hoy ? (plan ? 'en marcha' : `era el ${asistFecha(x.fecha)}, aún no ha llegado`) : x.fecha === hoy ? 'hoy' : `el ${asistFecha(x.fecha)}`;
            const grupo = (nombre, l, plan) => l.map(x => `<div class="comp-fila"><span>${escapeHtml(x.texto)}<small>${nombre}, ${cuando(x, plan)}.</small></span><b>${financeMoney(x.importe)}</b></div>`).join('');
            return grupo('cobro previsto', c.cobros) + grupo('programado', c.programados) + grupo('lo que falta por pagar del plan', c.planes, true);
        }

        function renderMesComprometido(c) {
            if (!c.total) return '<div><span>ya comprometido.</span><b>nada más este mes</b></div>';
            return `<details class="comp"><summary><span>ya comprometido.</span><b>${financeMoney(c.total)}</b></summary>${renderComprometidoLista(c)}</details>`;
        }

        // ------------------------------------------------------------
        //  RESUMEN DE LA SEMANA (también llega el domingo a las 20:00 como
        //  aviso; el aviso abre la app en ?semana).
        // ------------------------------------------------------------
        function openResumenSemana() {
            const hoy = todayISO();
            const dias = Array.from({ length: 7 }, (_, i) => asistSumar(hoy, i + (new Date().getDay() === 0 ? 1 : 0)));
            const filasDia = dias.map(d => {
                const cosas = getDayAllEntries(d).filter(e => !isCalendarLogEntry(e) && e.type !== 'work').map(e => {
                    if (e.type === 'birthday') return `cumpleaños de ${escapeHtml(e.title)}`;
                    return `${e.time ? `<b>${escapeHtml(e.time)}</b> ` : ''}${escapeHtml(e.title || '')}`;
                });
                cobrosEntre(d, d).forEach(x => cosas.push(`cargo de ${escapeHtml(x.e.title)}, ${financeMoney(x.importe)}`));
                const fest = typeof festivoDe === 'function' ? festivoDe(d) : null;
                if (fest) cosas.unshift(`<b>festivo</b>, ${escapeHtml(fest.nombre)}`);
                return cosas.length ? `<div class="asist-dia"><span>${asistFecha(d, true)}.</span><div>${cosas.map(c => `<div>${c}</div>`).join('')}</div></div>` : '';
            }).filter(Boolean);
            const desde = asistSumar(hoy, -6);
            const gastoSemana = asistGasto(desde, hoy).reduce((s, t) => s + Number(t.amount), 0);
            const semanas = Array.from({ length: 8 }, (_, i) => asistGasto(asistSumar(desde, -7 * (i + 1)), asistSumar(hoy, -7 * (i + 1))).reduce((s, t) => s + Number(t.amount), 0)).filter(v => v > 0);
            const media = semanas.length >= 3 ? semanas.reduce((a, b) => a + b, 0) / semanas.length : null;
            const rutinas = (habits || []).filter(h => h.activo !== false);
            const hechas = rutinas.reduce((s, h) => s + Object.keys(h.completadas || {}).filter(k => k >= desde && k <= hoy && h.completadas[k]).length, 0);
            const pasada = [
                `<div><b>${financeMoney(gastoSemana)}</b> gastados en los últimos 7 días${media ? `, ${gastoSemana > media * 1.15 ? 'más' : gastoSemana < media * 0.85 ? 'menos' : 'lo'} ${Math.abs(gastoSemana - media) / media < 0.15 ? 'normal en ti' : `de lo normal (unos ${financeMoney(media)} por semana)`}` : ''}.</div>`,
                rutinas.length ? `<div><b>${hechas}</b> ${hechas === 1 ? 'vez' : 'veces'} cumpliste tus rutinas.</div>` : '',
            ].join('');
            const cargos = cobrosEntre(dias[0], dias[6]);
            showModal(`
                <div class="modal-title">tu semana.</div>
                <div class="asist-bloque-cab">lo que viene.</div>
                ${filasDia.length ? `<div class="asist-dias">${filasDia.join('')}</div>` : '<p class="finance-modal-note">Nada apuntado para los próximos siete días.</p>'}
                ${cargos.length ? `<p class="finance-modal-note">${cargos.length} ${cargos.length === 1 ? 'cargo' : 'cargos'} por ${financeMoney(cargos.reduce((s, x) => s + x.importe, 0))} esta semana.</p>` : ''}
                ${typeof renderLineaFestivos === 'function' ? renderLineaFestivos('asist-linea') : ''}
                <div class="asist-bloque-cab">la que acaba.</div>
                <div class="asist-pasada">${pasada}</div>
            `);
        }

        // ------------------------------------------------------------
        //  PRESUPUESTO SUAVE: una línea, sin notificación, cuando una
        //  categoría pasa del 80 % de su presupuesto del mes. El límite es el
        //  de las casillas de Largo plazo de este mes vinculadas a esa
        //  categoría. Es el único límite: el de «categorías.» se quitó el 29-10
        //  porque convivir con dos confundía.
        // ------------------------------------------------------------
        function asistLimitesDelMes(mes) {
            const limites = {};
            const casillas = (financeProfile?.budgetPlans?.[mes]?.allocations || []).filter(a => a.categoryId && !a.auto && Number(a.amount) > 0);
            const porCat = {};
            casillas.forEach(a => { (porCat[a.categoryId] = porCat[a.categoryId] || []).push(a); });
            Object.entries(porCat).forEach(([id, l]) => {
                const cuenta = typeof presCuentaDeCasillas === 'function' ? presCuentaDeCasillas(id, l) : null;
                limites[id] = { limite: l.reduce((s, a) => s + Number(a.amount), 0), nombre: l.length === 1 ? (l[0].label || '').trim() : '', ...(cuenta ? { cuenta: cuenta.id } : {}) };
            });
            return limites;
        }

        function asistPresupuestosAlerta() {
            const mes = financeMonthKey();
            const hoy = new Date();
            const quedanDias = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).getDate() - hoy.getDate() + 1;
            return Object.entries(asistLimitesDelMes(mes)).filter(([id]) => financeProCategoryById(id)).map(([id, l]) => {
                const { gastado, limite } = financeProPresupuestoConDevoluciones(id, mes, l.limite, l.cuenta);
                return { cat: financeProCategoryById(id), nombre: l.nombre, gastado, limite, pct: limite ? gastado / limite : 0, quedanDias };
            }).filter(x => x.pct >= 0.8).sort((a, b) => b.pct - a.pct);
        }

        function renderAvisoPresupuestos() {
            const lista = asistPresupuestosAlerta();
            if (!lista.length) return '';
            return `<div class="asist-presupuesto">${lista.slice(0, 3).map(x => {
                const queda = x.limite - x.gastado;
                const nombre = escapeHtml((x.nombre || x.cat.name).toLowerCase());
                return `<div>${queda >= 0
                    ? `vas al <b>${Math.round(x.pct * 100)} %</b> en ${nombre}: quedan ${financeMoney(queda)} para ${x.quedanDias} ${x.quedanDias === 1 ? 'día' : 'días'}.`
                    : `${nombre} se ha pasado <b>${financeMoney(-queda)}</b> del presupuesto este mes.`}</div>`;
            }).join('')}</div>`;
        }

        // ------------------------------------------------------------
        //  SUSCRIPCIONES QUE SE REPITEN EN EL BANCO (la misma regla que la
        //  herramienta del conector): mismo concepto en 3 meses o más, con
        //  importe parecido y sin dar de alta. «No es» lo deja de proponer.
        // ------------------------------------------------------------
        function asistClaveCargo(t) {
            return asistNorm(t.bankNote ?? t.note).replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim().split(' ').slice(0, 3).join(' ');
        }

        // «NETFLIX.COM 866-579» → «Netflix».
        function asistNombreBonito(t) {
            let n = String(t || '').replace(/\.(com|es|net|org|io|tv)\b.*$/i, '').replace(/[*#]|\b\d[\d\s-]{3,}\b/g, ' ').replace(/\s+/g, ' ').trim();
            if (n && n === n.toUpperCase()) n = n.toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase());
            return n || String(t || '');
        }

        function asistSuscripcionesDetectadas() {
            const desde = asistSumar(todayISO(), -245);
            const ignoradas = new Set(financePro.suscripcionesIgnoradas || []);
            const recurrentes = entries.filter(e => e.type === 'subscription' || e.type === 'fixed_expense');
            const yaDada = k => recurrentes.some(e => (e.conceptoBanco && k.includes(asistNorm(e.conceptoBanco).split(' ')[0])) || asistNorm(e.title).split(/[^a-z0-9]+/).some(w => w.length >= 4 && k.includes(w)));
            const grupos = {};
            financePro.transactions.forEach(t => {
                if (t.type !== 'expense' || !t.date || t.date < desde || t.recurringEntryId || financeProNeutro(t)) return;
                const k = asistClaveCargo(t);
                if (k.length >= 3) (grupos[k] = grupos[k] || []).push(t);
            });
            const res = [];
            Object.entries(grupos).forEach(([k, l]) => {
                const meses = new Set(l.map(t => t.date.slice(0, 7)));
                if (meses.size < 3 || ignoradas.has(k) || yaDada(k)) return;
                const importes = l.map(t => Number(t.amount) || 0).sort((a, b) => a - b);
                const mediana = importes[Math.floor(importes.length / 2)];
                const parecidos = importes.filter(v => Math.abs(v - mediana) <= Math.max(1, mediana * 0.1)).length;
                if (parecidos / importes.length < 0.8 || l.length > meses.size * 2) return;
                const dias = l.map(t => Number(t.date.slice(8, 10))).sort((a, b) => a - b);
                const ultimo = l.slice().sort(financeProCompararMov).pop();
                res.push({ clave: k, nombre: asistNombreBonito(ultimo.note || ultimo.bankNote || k), importe: Math.round(mediana * 100) / 100, dia: dias[Math.floor(dias.length / 2)], meses: meses.size, cuenta: ultimo.account, concepto: ultimo.bankNote || ultimo.note || '' });
            });
            return res.sort((a, b) => b.meses - a.meses);
        }

        function renderSuscripcionesDetectadas() {
            const lista = asistSuscripcionesDetectadas();
            const siguenCobrando = renderAvisosCobroTrasBaja() + renderAvisosSubida();
            if (!lista.length && !siguenCobrando) return '';
            return `<div class="asist-suscripciones">${siguenCobrando}${lista.slice(0, 3).map(s => `
                <div class="asist-suscripcion">
                    <div><b>¿${escapeHtml(s.nombre)} es una suscripción?</b><span>unos ${financeMoney(s.importe)} cada mes, hacia el día ${s.dia} (${s.meses} meses seguidos).</span></div>
                    <div class="asist-suscripcion-botones"><button class="pedido-btn" onclick="asistAnadirSuscripcion('${jsAttr(s.clave)}')">añadir.</button><button class="pedido-btn" onclick="asistIgnorarSuscripcion('${jsAttr(s.clave)}')">no es.</button></div>
                </div>`).join('')}</div>`;
        }

        async function asistAnadirSuscripcion(clave) {
            const s = asistSuscripcionesDetectadas().find(x => x.clave === clave);
            if (!s) return;
            const nombre = s.nombre.charAt(0).toUpperCase() + s.nombre.slice(1);
            entries.push({ id: 'sub_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), type: 'subscription', title: nombre, amount: s.importe, renewalDay: s.dia, active: true, proAccount: s.cuenta, conceptoBanco: asistNorm(s.concepto), categoryId: getCategoryIdForType('subscription'), tags: [], date: todayISO() });
            filteredEntries = [...entries];
            render();
            try { await saveData(); showToast(`${nombre} añadida a suscripciones`); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        async function asistIgnorarSuscripcion(clave) {
            financePro.suscripcionesIgnoradas = [...new Set([...(financePro.suscripcionesIgnoradas || []), clave])];
            render();
            try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        // ------------------------------------------------------------
        //  ¿ME LO PUEDO PERMITIR? Lo que tienes, menos lo que te queda por
        //  gastar este mes a tu ritmo y lo ya comprometido (mesComprometido).
        // ------------------------------------------------------------
        function asistPermitir(precio) {
            const saldo = saldoLiquido();
            const r = financeRitmoDatos();
            const diasMes = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate();
            const resto = r.suficiente ? Math.max(0, r.proyeccion - r.llevas) : (r.dia ? r.llevas / r.dia * (diasMes - r.dia) : 0);
            const detalle = mesComprometido();
            const queda = saldo - resto - detalle.total;
            const tras = queda - precio;
            const colchon = (financeProfile?.budgetHistory || []).reduce((s, h) => s + (Number(h.saved) || 0), 0);
            const holgura = Math.max(100, (r.suficiente ? r.totalNormal : resto) * 0.25);
            const veredicto = tras >= holgura ? 'si' : tras >= 0 ? 'justo' : 'no';
            return { saldo, resto, cargos: detalle.totalCobros, programado: detalle.totalProgramados, planes: detalle.totalPlanes, detalle, queda, tras, colchon, veredicto, suficiente: r.suficiente, quedanDias: diasMes - new Date().getDate() };
        }

        function openPuedoPermitirme(importe) {
            showModal(`
                <div class="modal-title">¿me lo puedo permitir?</div>
                <input id="asist-permitir" class="modal-input" type="text" inputmode="decimal" autocomplete="off" placeholder="¿cuánto cuesta? 0,00 €" value="${importe ? escapeHtml(String(importe).replace('.', ',')) : ''}" oninput="pintarPuedoPermitirme()">
                <div id="asist-permitir-res"></div>
                ${renderHorasTrabajo()}
            `);
            pintarPuedoPermitirme();
            enfocarSiTeclado(() => document.getElementById('asist-permitir'));
        }

        function pintarPuedoPermitirme() {
            const caja = document.getElementById('asist-permitir-res');
            if (!caja) return;
            const precio = Math.abs(financeProParseEuroAmount(document.getElementById('asist-permitir')?.value || ''));
            if (!(precio > 0)) { caja.innerHTML = '<p class="finance-modal-note">Escribe el precio y te digo cómo quedaría tu mes con tu ritmo de gasto, los cobros que faltan, lo que tienes programado y los planes con precio.</p>'; return; }
            const p = asistPermitir(precio);
            const titulo = { si: 'sí, sin problema.', justo: 'sí, pero justo.', no: 'este mes, mejor no.' }[p.veredicto];
            const linea = (t, v) => `<div class="asist-permitir-linea"><span>${t}</span><b>${v}</b></div>`;
            caja.innerHTML = `
                <div class="asist-veredicto asist-${p.veredicto}"><b>${titulo}</b><span>${p.tras >= 0 ? `Te quedarían unos ${financeMoney(p.tras)} hasta fin de mes (${p.quedanDias} ${p.quedanDias === 1 ? 'día' : 'días'}).` : `Te faltarían unos ${financeMoney(-p.tras)} para llegar a fin de mes.`}</span></div>
                ${linea('tienes en tus cuentas', financeMoney(p.saldo))}
                ${linea(p.suficiente ? 'lo que sueles gastar de aquí a fin de mes' : 'a tu ritmo de este mes, hasta fin de mes', '−' + financeMoney(p.resto))}
                ${p.cargos ? linea('suscripciones y gastos fijos que faltan', '−' + financeMoney(p.cargos)) : ''}
                ${p.programado ? linea('gastos programados', '−' + financeMoney(p.programado)) : ''}
                ${p.planes ? linea('planes con precio de este mes', '−' + financeMoney(p.planes)) : ''}
                ${linea('esto', '−' + financeMoney(precio))}
                ${horasTrabajo(precio) ? linea('en horas de tu trabajo', horasTrabajo(precio)) : ''}
                ${p.detalle.total ? `<details class="comp"><summary><span>de qué sale lo que falta por pagar.</span><b>${financeMoney(p.detalle.total)}</b></summary>${renderComprometidoLista(p.detalle)}</details>` : ''}
                ${p.veredicto === 'no' && p.colchon >= precio ? `<p class="finance-modal-note">Tu sueldo sin asignar de otros meses (${financeMoney(p.colchon)}) sí lo cubriría.</p>` : ''}
                ${!p.suficiente ? '<p class="finance-modal-note">Con un par de meses de movimientos, el cálculo usa lo que es normal en ti y no solo este mes.</p>' : ''}`;
        }

        // ------------------------------------------------------------
        //  EN HORAS DE TU TRABAJO (28-12): financeProfile.valorHora =
        //  { activo, sueldo, horas } (neto al mes y horas a la semana). Apagado
        //  de serie; si falta un dato, no sale en ningún sitio.
        // ------------------------------------------------------------
        function horasTrabajo(precio) {
            const v = financeProfile.valorHora, sueldo = Number(v?.sueldo), semana = Number(v?.horas);
            if (!v?.activo || !(sueldo > 0) || !(semana > 0) || !(precio > 0)) return '';
            const minutos = Math.round(precio / (sueldo / (semana * 52 / 12)) * 60);
            if (minutos < 1) return 'menos de un minuto';
            const h = Math.floor(minutos / 60), m = minutos % 60;
            if (h >= 100) return `${Math.round(minutos / 60).toLocaleString('es-ES')} h`;
            return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
        }

        function renderHorasTrabajo() {
            const v = financeProfile.valorHora || {};
            const n = x => Number(x) > 0 ? String(x).replace('.', ',') : '';
            return `<details class="comp horas-trabajo"><summary><span>ver los precios en horas de tu trabajo.</span><b>${v.activo ? 'sí' : 'no'}</b></summary>
                <label class="modal-label" for="horas-sueldo">sueldo neto al mes (€)</label>
                <input id="horas-sueldo" class="modal-input" type="text" inputmode="decimal" autocomplete="off" placeholder="1.300,00" value="${n(v.sueldo)}">
                <label class="modal-label" for="horas-semana">horas que trabajas a la semana</label>
                <input id="horas-semana" class="modal-input" type="text" inputmode="decimal" autocomplete="off" placeholder="40" value="${n(v.horas)}">
                <p class="finance-modal-note">Se ve aquí y en tus deseos. Si las pagas están aparte, cuenta el sueldo de un mes normal.</p>
                <div class="subs-fila-botones"><button class="btn-secondary" onclick="guardarHorasTrabajo(true, this)">${v.activo ? 'guardar.' : 'activar.'}</button>${v.activo ? '<button class="btn-secondary" onclick="guardarHorasTrabajo(false, this)">quitar.</button>' : ''}</div>
            </details>`;
        }

        async function guardarHorasTrabajo(activo, boton) {
            const leer = id => Math.abs(financeProParseEuroAmount(document.getElementById(id)?.value || '')) || 0;
            const sueldo = leer('horas-sueldo'), horas = leer('horas-semana');
            if (activo && !(sueldo > 0 && horas > 0 && horas <= 100)) { showToast('Escribe tu sueldo neto y tus horas a la semana (hasta 100)', true); return; }
            const hecho = await commitFinanceChange(() => {
                financeProfile.valorHora = { ...(financeProfile.valorHora || {}), ...(activo ? { sueldo, horas } : {}), activo };
            }, { ok: activo ? 'Verás los precios también en horas' : 'Ya no se ven en horas', boton });
            if (!hecho) return;
            const caja = document.querySelector('.horas-trabajo');
            if (caja) caja.outerHTML = renderHorasTrabajo();
            pintarPuedoPermitirme();
            repintarTrasModal();
        }

        // ------------------------------------------------------------
        //  RESPUESTAS EN EL BUSCADOR: «¿cuándo fue la última vez que fui al
        //  dentista?», «¿cuánto gasté en gasolina en septiembre?», «¿cuándo
        //  es el examen de estadística?», «¿cuántas veces fui al cine este
        //  año?», «¿puedo permitirme 300 €?». Todo con tus datos, en el
        //  dispositivo.
        // ------------------------------------------------------------
        const ASIST_VACIAS = new Set('el la los las un una unos unas de del al a en con que me mi mis tu he ha hay fue fui fuimos estuve era es son voy vamos tengo tenemos ultima ultimo vez veces cuando cuanto cuanta cuantos cuantas gaste gastado gastamos llevo lleva este esta mes ano semana pasado pasada por para y o se le lo'.split(' '));

        function asistPeriodo(q) {
            const hoy = new Date();
            const iso = d => isoLocal(d);
            if (/\beste mes\b/.test(q)) return { desde: iso(new Date(hoy.getFullYear(), hoy.getMonth(), 1, 12)), hasta: todayISO(), nombre: 'este mes' };
            if (/\bmes pasado\b/.test(q)) return { desde: iso(new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1, 12)), hasta: iso(new Date(hoy.getFullYear(), hoy.getMonth(), 0, 12)), nombre: 'el mes pasado' };
            if (/\besta semana\b/.test(q)) return { desde: asistSumar(todayISO(), -((hoy.getDay() + 6) % 7)), hasta: todayISO(), nombre: 'esta semana' };
            if (/\beste ano\b/.test(q)) return { desde: `${hoy.getFullYear()}-01-01`, hasta: todayISO(), nombre: 'este año' };
            if (/\bano pasado\b/.test(q)) return { desde: `${hoy.getFullYear() - 1}-01-01`, hasta: `${hoy.getFullYear() - 1}-12-31`, nombre: 'el año pasado' };
            const m = q.match(/\b(?:en|de)\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)(?:\s+(?:de\s+)?(\d{4}))?\b/);
            if (m) {
                const mes = ASIST_MESES.indexOf(m[1]);
                const anio = m[2] ? Number(m[2]) : (mes > hoy.getMonth() ? hoy.getFullYear() - 1 : hoy.getFullYear());
                return { desde: iso(new Date(anio, mes, 1, 12)), hasta: iso(new Date(anio, mes + 1, 0, 12)), nombre: `en ${m[1]}${m[2] ? ' de ' + m[2] : ''}` };
            }
            return null;
        }

        function asistPalabras(q) {
            return q.replace(/\b(este|esta|el|la)\s+(mes|semana|ano)(\s+pasad[oa])?\b/g, ' ').replace(/\b(?:en|de)\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)(\s+(de\s+)?\d{4})?\b/g, ' ')
                .split(/[^a-z0-9ñ]+/).filter(w => w.length >= 3 && !ASIST_VACIAS.has(w));
        }

        // Lo que tiene fecha y texto: eventos y entradas, tareas del
        // planificador y movimientos de Finanzas.
        function asistCosasConFecha() {
            const cosas = [];
            entries.forEach(e => {
                if (isCalendarLogEntry(e) || NON_CALENDAR_TYPES.includes(e.type)) return;
                const fecha = e.date || e.startDate;
                if (fecha) cosas.push({ fecha, hora: e.time || '', titulo: e.title || '', texto: asistNorm([e.title, e.place, e.notes, e.eventType].join(' ')), donde: 'calendario' });
            });
            (studies?.subjects || []).forEach(s => {
                (s.exams || []).forEach(x => x.date && cosas.push({ fecha: x.date, hora: x.time || '', titulo: `${x.title || 'examen'} de ${s.name}`, texto: asistNorm(`examen ${x.title} ${s.name}`), donde: 'calendario' }));
                (s.assignments || []).forEach(x => x.date && cosas.push({ fecha: x.date, hora: '', titulo: `entrega de ${x.title || 'trabajo'} (${s.name})`, texto: asistNorm(`entrega trabajo ${x.title} ${s.name}`), donde: 'calendario' }));
            });
            financePro.transactions.forEach(t => t.date && cosas.push({ fecha: t.date, hora: t.hora || '', titulo: t.note || t.bankNote || 'movimiento', texto: asistNorm([t.note, t.bankNote, financeProCategoryById(t.category)?.name].join(' ')), donde: 'finanzas', importe: t.type === 'expense' ? Number(t.amount) : 0 }));
            return cosas;
        }

        function asistCoincide(texto, palabras) {
            return palabras.length && palabras.every(w => texto.includes(w) || (w.length > 4 && texto.includes(w.slice(0, -1))));
        }

        function responderPregunta(consulta) {
            const q = asistNorm(consulta).replace(/[¿?¡!.,]/g, ' ').replace(/\s+/g, ' ').trim();
            if (q.length < 6) return null;
            const hoy = todayISO();
            const pregunta = /^(cuando|cuanto|cuanta|cuantos|cuantas|que|puedo|me puedo|ultima vez)\b/.test(q) || consulta.trim().endsWith('?');
            if (!pregunta) return null;

            const permitir = q.match(/\b(?:puedo|me puedo)\s+permitir(?:me)?\b.*?(\d+(?:[.,]\d{1,2})?)/);
            if (permitir) {
                const precio = Number(permitir[1].replace(',', '.'));
                const p = asistPermitir(precio);
                return { texto: `${{ si: 'Sí, sin problema', justo: 'Sí, pero justo', no: 'Este mes, mejor no' }[p.veredicto]}: ${p.tras >= 0 ? `te quedarían unos ${financeMoney(p.tras)} hasta fin de mes` : `te faltarían unos ${financeMoney(-p.tras)}`}. Toca para ver el detalle.`, accion: () => openPuedoPermitirme(precio) };
            }

            if (/^(cuanto|cuanta)\s+(he gastado|gaste|llevo gastado|me he gastado|me gaste|gastamos|hemos gastado)\b/.test(q)) {
                const periodo = asistPeriodo(q) || asistPeriodo('este mes');
                const palabras = asistPalabras(q.replace(/^(cuanto|cuanta)\s+(he gastado|gaste|llevo gastado|me he gastado|me gaste|gastamos|hemos gastado)\s*/, ''));
                const lista = asistGasto(periodo.desde, periodo.hasta, palabras.length ? t => asistCoincide(asistNorm([t.note, t.bankNote, financeProCategoryById(t.category)?.name].join(' ')), palabras) : null);
                const total = lista.reduce((s, t) => s + Number(t.amount), 0);
                return { texto: `${financeMoney(total)}${palabras.length ? ` en ${palabras.join(' ')}` : ''} ${periodo.nombre}${lista.length ? ` (${lista.length} ${lista.length === 1 ? 'movimiento' : 'movimientos'})` : ''}.`, vista: 'finances' };
            }

            if (/^cuantas veces\b/.test(q)) {
                const periodo = asistPeriodo(q);
                const palabras = asistPalabras(q.replace(/^cuantas veces\s*/, ''));
                if (!palabras.length) return null;
                const lista = asistCosasConFecha().filter(c => c.fecha <= hoy && (!periodo || (c.fecha >= periodo.desde && c.fecha <= periodo.hasta)) && asistCoincide(c.texto, palabras));
                const dias = [...new Set(lista.map(c => c.fecha))].sort();
                if (!dias.length) return { texto: `No encuentro ${palabras.join(' ')} ${periodo ? periodo.nombre : 'en tus datos'}.` };
                const ultima = dias[dias.length - 1];
                return { texto: `${dias.length} ${dias.length === 1 ? 'vez' : 'veces'} ${periodo ? periodo.nombre : 'en total'}; la última, el ${asistFecha(ultima, true)}.`, fecha: ultima };
            }

            if (/\bultima vez\b/.test(q)) {
                const palabras = asistPalabras(q.replace(/^.*?\bultima vez\b\s*(que\s+)?/, ''));
                if (!palabras.length) return null;
                const c = asistCosasConFecha().filter(x => x.fecha <= hoy && asistCoincide(x.texto, palabras)).sort((a, b) => (b.fecha + b.hora).localeCompare(a.fecha + a.hora))[0];
                if (!c) return { texto: `No encuentro ninguna vez de ${palabras.join(' ')} en tus datos.` };
                const hace = asistDias(c.fecha, hoy);
                return { texto: `El ${asistFecha(c.fecha, true)} (${hace === 0 ? 'hoy' : hace === 1 ? 'ayer' : `hace ${hace} días`}): «${c.titulo}».`, fecha: c.fecha };
            }

            if (/^cuando\s+(es|son|tengo|toca|empieza|sera|hay)\b/.test(q)) {
                const palabras = asistPalabras(q.replace(/^cuando\s+(es|son|tengo|toca|empieza|sera|hay)\s*/, '').replace(/\bcumple(anos)?\b/, 'cumple'));
                if (!palabras.length) return null;
                const cumple = palabras.includes('cumple') && entries.filter(e => e.type === 'birthday' && e.birthDate && asistCoincide(asistNorm(e.title), palabras.filter(w => w !== 'cumple')))[0];
                if (cumple) {
                    let f = cumpleEnAnio(cumple.birthDate, hoy.slice(0, 4));
                    if (f < hoy) f = cumpleEnAnio(cumple.birthDate, Number(hoy.slice(0, 4)) + 1);
                    const d = asistDias(hoy, f);
                    return { texto: `El cumpleaños de ${cumple.title} es el ${asistFecha(f, true)} (${d === 0 ? 'hoy' : d === 1 ? 'mañana' : `en ${d} días`}).`, fecha: f };
                }
                const c = asistCosasConFecha().filter(x => x.fecha >= hoy && x.donde === 'calendario' && asistCoincide(x.texto, palabras)).sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora))[0];
                if (!c) return { texto: `No veo nada próximo de ${palabras.join(' ')}.` };
                const d = asistDias(hoy, c.fecha);
                return { texto: `El ${asistFecha(c.fecha, true)}${c.hora ? ` a las ${c.hora}` : ''} (${d === 0 ? 'hoy' : d === 1 ? 'mañana' : `en ${d} días`}): «${c.titulo}».`, fecha: c.fecha };
            }

            if (/^cuanto\s+(tengo|me queda|dinero tengo)\b/.test(q)) {
                return { texto: `Tienes ${financeMoney(saldoLiquido())} entre tus cuentas.`, vista: 'finances' };
            }
            return null;
        }

        // ------------------------------------------------------------
        //  CUMPLEAÑOS CON ANTELACIÓN: una semana antes, una tarea «pensar
        //  regalo» en tareas pendientes, una sola vez por cumpleaños y año.
        // ------------------------------------------------------------
        async function revisarCumplesRegalo() {
            if (preferenciasAvisos?.regalos === false || !Array.isArray(dayPlanner?.backlog)) return;
            const hoy = todayISO();
            let nuevas = 0;
            entries.filter(e => e.type === 'birthday' && e.birthDate).forEach(e => {
                let f = cumpleEnAnio(e.birthDate, hoy.slice(0, 4));
                if (f < hoy) f = cumpleEnAnio(e.birthDate, Number(hoy.slice(0, 4)) + 1);
                const d = asistDias(hoy, f);
                if (d < 1 || d > 7 || e.regaloAviso === f.slice(0, 4)) return;
                e.regaloAviso = f.slice(0, 4);
                dayPlanner.backlog.unshift({ id: `regalo_${e.id}_${f.slice(0, 4)}`, title: `Pensar regalo para ${e.title}`, notes: `cumple el ${asistFecha(f, true)}`, done: false });
                nuevas++;
            });
            if (!nuevas) return;
            render();
            try { await saveData(); } catch (err) { console.error(err); }
        }
