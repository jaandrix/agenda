        // ============================================================
        //  FICHA DE UNA CUENTA DE INVERSIÓN (04-11): el mes que toca (hereda lo del mes anterior y solo se guarda al
        //  pulsar «guardar.»), las rentabilidades, la proyección si mantienes el ritmo (y con 50 € más al mes) y el
        //  histórico. Los datos son los de siempre (financeProfile.investmentAccounts[].contributions: month, amount,
        //  value); el correo mensual del banco añade «correo» por el conector (op inversion) y nunca pisa lo guardado.
        // ============================================================
        let invFichaCuenta = null;
        let invFichaMes = null;
        const INV_HORIZONTES = [5, 10, 15, 20, 25];
        const INV_EXTRA = 50;

        // A qué cuenta de inversión va un movimiento (auditoría F-12): la que diga el propio movimiento
        // (investmentAccountId, se elige al editarlo) y, si no dice ninguna, la única cuyo texto (traspasoTexto) sale en
        // el concepto o la única cuenta que haya. Si encajan dos no se adivina: antes el mismo traspaso contaba en las dos.
        function invCuentaDeMovimiento(t) {
            const cuentas = financeProfile.investmentAccounts || [];
            if (t.investmentAccountId && cuentas.some(a => a.id === t.investmentAccountId)) return t.investmentAccountId;
            const clave = a => financeProNormalizar(a.traspasoTexto || '').trim();
            const texto = financeProNormalizar(`${t.note || ''} ${t.bankNote || ''}`);
            const coinciden = cuentas.filter(a => clave(a) && texto.includes(clave(a)));
            if (coinciden.length) return coinciden.length === 1 ? coinciden[0].id : null;
            return cuentas.length === 1 && !clave(cuentas[0]) ? cuentas[0].id : null;
        }

        // Las aportaciones salen de los movimientos: lo que va a «a tu inversión» menos lo que vuelve de ella, sumado por
        // mes (dos traspasos en un mes son una aportación de su suma). Cada movimiento cuenta en una sola cuenta
        // (invCuentaDeMovimiento). Menos de 1 € no cuenta: son las transferencias de prueba al abrir la cuenta.
        function invTraspasos(acc) {
            return (financePro.transactions || []).filter(t => financeProEsInversion(t) && Math.abs(Number(t.amount) || 0) >= 1 && /^\d{4}-\d{2}/.test(t.date || '')
                && invCuentaDeMovimiento(t) === acc.id)
                .sort((a, b) => a.date.localeCompare(b.date));
        }
        function invTraspasosPorMes(acc) {
            const porMes = {};
            invTraspasos(acc).forEach(t => {
                const m = t.date.slice(0, 7);
                (porMes[m] = porMes[m] || { suma: 0, lista: [] }).lista.push(t);
                porMes[m].suma = Math.round((porMes[m].suma + (t.type === 'income' ? -1 : 1) * Math.abs(Number(t.amount) || 0)) * 100) / 100;
            });
            // De una cuenta no se saca antes de haber puesto: los meses del principio que solo restan son de otra
            // inversión anterior (pasó con tres rescates de enero, antes de abrir la cuenta en mayo) y no cuentan.
            let acumulado = 0;
            for (const m of Object.keys(porMes).sort()) {
                acumulado += porMes[m].suma;
                if (acumulado > 0) break;
                delete porMes[m];
                acumulado = 0;
            }
            return porMes;
        }

        // Pone en cada mes la aportación de sus movimientos (salvo en los guardados a mano, que solo se avisan) y pasa los
        // meses del correo a saldo total: el correo da la cartera y lo invertido, no el dinero enviado que espera a
        // invertirse, así que el saldo total es lo enviado hasta ese mes más la ganancia desde el inicio que da el correo.
        // Devuelve si ha cambiado algo.
        function invSincronizarMovimientos() {
            let cambio = false;
            (financeProfile.investmentAccounts || []).forEach(acc => {
                const antes = JSON.stringify(acc.contributions || []);
                const porMes = invTraspasosPorMes(acc);
                acc.contributions = acc.contributions || [];
                const meses = new Set([...Object.keys(porMes), ...acc.contributions.filter(c => c.deMovimientos).map(c => c.month)]);
                meses.forEach(m => {
                    const suma = porMes[m]?.suma || 0;
                    const c = acc.contributions.find(x => x.month === m);
                    if (!c) { if (suma) acc.contributions.push({ month: m, amount: suma, deMovimientos: true }); return; }
                    if (c.guardado) return;
                    const antesAmt = Number(c.amount) || 0;
                    c.amount = suma;
                    c.deMovimientos = true;
                    if (c.deInteres && c.value !== undefined && c.value !== null && c.value !== '') {
                        c.value = invRedondo(Number(c.value) + (suma - antesAmt));
                    }
                });
                acc.contributions = acc.contributions.filter(c => !(c.deMovimientos && !c.guardado && !c.amount && !c.correo && (c.value === undefined || c.value === null || c.value === '')));
                let enviado = 0;
                [...acc.contributions].sort((a, b) => a.month.localeCompare(b.month)).forEach(c => {
                    enviado = Math.round((enviado + (Number(c.amount) || 0)) * 100) / 100;
                    // Solo los meses rellenados por el correo: un valor apuntado a mano (aunque no se pulsara «guardar.»)
                    // no se toca nunca.
                    // Solo donde no hay valor tuyo: los meses rellenados por el correo y los que existían sin valor (la fila la
                    // creó antes un traspaso y el correo llegó después: auditoría F-09). Un valor apuntado a mano no se toca.
                    const sinValor = c.value === undefined || c.value === null || c.value === '';
                    if (c.guardado || !c.correo || (!c.desdeCorreo && !sinValor)) return;
                    const g = Number(c.correo.gananciasInicio);
                    c.value = isFinite(g) && c.correo.gananciasInicio !== null && c.correo.gananciasInicio !== '' ? Math.round((enviado + g) * 100) / 100 : Number(c.correo.valor);
                });
                if (JSON.stringify(acc.contributions) !== antes) cambio = true;
            });
            return cambio;
        }

        function invFechaCorta(iso) { return new Date(iso + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', ''); }

        function invCuenta(id) { return (financeProfile.investmentAccounts || []).find(a => a.id === id) || null; }
        function invRentabilidadSupuesta() { const v = Number(financeProfile.inversionRentabilidad); return isFinite(v) && v > -50 && v < 50 && financeProfile.inversionRentabilidad !== undefined ? v : 6; }
        function invPct(v, dec = 1) { return v === null || !isFinite(v) ? 'sin datos' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(dec).replace('.', ',')} %`; }

        // Rentabilidad de cada mes con el método de Dietz (la aportación cuenta la mitad del mes), la media, la acumulada
        // sobre lo aportado y la anual equivalente encadenando los meses.
        function invDatos(acc) {
            const filas = [...(acc.contributions || [])].sort((a, b) => a.month.localeCompare(b.month));
            let aportado = 0, previo = null;
            const meses = filas.map(c => {
                const amount = Number(c.amount) || 0;
                aportado += amount;
                const value = c.value === undefined || c.value === null || c.value === '' ? null : Number(c.value);
                let rent = null;
                if (value !== null) {
                    const base = previo === null ? amount : previo + amount / 2;
                    if (base > 0) rent = (value - (previo || 0) - amount) / base * 100;
                    previo = value;
                }
                return { c, amount, aportado, value, ganancia: value === null ? null : value - aportado, rent };
            });
            const conRent = meses.filter(m => m.rent !== null && (meses.indexOf(m) > 0));
            const media = conRent.length ? conRent.reduce((s, m) => s + m.rent, 0) / conRent.length : null;
            const encadenado = conRent.reduce((p, m) => p * (1 + m.rent / 100), 1);
            const anual = conRent.length ? (Math.pow(encadenado, 12 / conRent.length) - 1) * 100 : null;
            const ultimo = [...meses].reverse().find(m => m.value !== null) || null;
            // Lo enviado después del último valor apuntado (el mes en curso, aún sin valor) ya está en la cuenta: cuenta
            // por lo que es hasta que pongas el valor, para que la ganancia no baje de golpe a principio de mes.
            const valor = ultimo ? ultimo.value + (aportado - ultimo.aportado) : aportado;
            const acumulada = aportado > 0 && ultimo ? (valor - aportado) / aportado * 100 : null;
            // Si sus posiciones tienen aportación periódica en el plan, la proyección usa esa (pasada a mes), no la última.
            const POR_MES = { semana: 52 / 12, mes: 1, trimestre: 1 / 3 };
            const planMes = (acc.posiciones || []).reduce((s, p) => s + (Number(p.plan?.aportacion) || 0) * (POR_MES[p.plan?.cada] || 0), 0);
            // Sin plan, el ritmo es la media de los últimos 6 meses cerrados (los meses sin aportar cuentan como 0): la última
            // aportación sola podía ser una compra suelta y la proyección la repetía cada mes. Con posiciones y sin plan, 0.
            const ritmo = () => {
                if ((acc.posiciones || []).length) return 0;
                const hoy = financeMonthKey(), porMes = {};
                filas.forEach(c => { porMes[c.month] = (porMes[c.month] || 0) + (Number(c.amount) || 0); });
                const previos = [];
                const d = new Date(Number(hoy.slice(0, 4)), Number(hoy.slice(5, 7)) - 1, 1);
                for (let i = 0; i < 6; i++) {
                    d.setMonth(d.getMonth() - 1);
                    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
                    if (filas.length && k < filas[0].month) break;
                    previos.push(porMes[k] || 0);
                }
                if (!previos.length) return porMes[hoy] || 0;
                return Math.round(previos.reduce((s, v) => s + v, 0) / previos.length * 100) / 100;
            };
            const ultimaAportacion = planMes > 0 ? Math.round(planMes * 100) / 100 : ritmo();
            return { meses, aportado, valor, ganancia: valor - aportado, acumulada, media, anual, ultimaAportacion };
        }

        // Valor futuro con aportación mensual fija y la rentabilidad anual pasada a mensual compuesta
        function invFuturo(inicial, mensual, anualPct, meses) {
            const r = Math.pow(1 + anualPct / 100, 1 / 12) - 1;
            const f = Math.pow(1 + r, meses);
            return r === 0 ? inicial + mensual * meses : inicial * f + mensual * (f - 1) / r;
        }

        function invProyeccionHtml(d) {
            const R = invRentabilidadSupuesta();
            const A = d.ultimaAportacion, P = d.valor;
            const total = 25 * 12;
            const puntos = n => ({ base: invFuturo(P, A, R, n), mas: invFuturo(P, A + INV_EXTRA, R, n), puesto: P + A * n });
            const serie = []; for (let n = 0; n <= total; n += 3) serie.push({ n, ...puntos(n) });
            const max = Math.max(1, ...serie.map(s => s.mas));
            const W = 600, H = 220, x = n => n / total * W, y = v => H - v / max * H;
            const camino = clave => serie.map((s, i) => `${i ? 'L' : 'M'}${x(s.n).toFixed(1)},${y(s[clave]).toFixed(1)}`).join(' ');
            const filas = INV_HORIZONTES.map(a => ({ a, ...puntos(a * 12) }));
            return `
                <div class="inv-proy-cab">
                    <p class="inv-texto">Aportando <b>${financeMoney(A)}</b> al mes (tu media de los últimos meses, o el plan de tus posiciones) desde los <b>${financeMoney(P)}</b> de hoy, con un <label class="inv-tasa"><input type="number" step="0.5" min="-20" max="30" value="${R}" onchange="invCambiarTasa(this.value)" aria-label="Rentabilidad anual supuesta"> %</label> anual.</p>
                    <div class="inv-leyenda"><span><i class="base"></i>si mantienes el ritmo.</span><span><i class="mas"></i>con ${INV_EXTRA}\u00a0€ más al mes.</span><span><i class="puesto"></i>lo que pones tú.</span></div>
                </div>
                <div class="inv-graf">
                    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Proyección a 25 años: ${financeMoney(filas[4].base)} manteniendo el ritmo, ${financeMoney(filas[4].mas)} con ${INV_EXTRA}\u00a0€ más al mes.">
                        <path class="area" d="${camino('mas')} L${W},${H} L0,${H} Z"/>
                        <path class="puesto" d="${camino('puesto')}"/>
                        <path class="base" d="${camino('base')}"/>
                        <path class="mas" d="${camino('mas')}"/>
                        ${INV_HORIZONTES.map(a => `<line class="marca" x1="${x(a * 12)}" x2="${x(a * 12)}" y1="0" y2="${H}"/>`).join('')}
                    </svg>
                    ${INV_HORIZONTES.map(a => `<span class="inv-graf-anio" style="left:${(x(a * 12) / W * 100).toFixed(1)}%">${a} años</span>`).join('')}
                </div>
                <table class="inv-tabla inv-tabla-proy">
                    <thead><tr><th>dentro de.</th><th>pones tú.</th><th>si mantienes el ritmo.</th><th>con ${INV_EXTRA}\u00a0€ más.</th><th>diferencia.</th></tr></thead>
                    <tbody>${filas.map(f => `<tr><td>${f.a} años</td><td>${financeMoney(f.puesto)}</td><td><b>${financeMoney(f.base)}</b></td><td><b>${financeMoney(f.mas)}</b></td><td class="inv-dif">+${financeMoney(f.mas - f.base)}</td></tr>`).join('')}</tbody>
                </table>`;
        }

        function invFichaHtml(acc) {
            const d = invDatos(acc);
            const hoy = financeMonthKey();
            const mes = invFichaMes || hoy;
            const existe = (acc.contributions || []).find(c => c.month === mes);
            const anterior = [...(acc.contributions || [])].filter(c => c.month < mes).sort((a, b) => b.month.localeCompare(a.month))[0];
            const heredado = !existe && anterior;
            const porMes = invTraspasosPorMes(acc);
            const movMes = porMes[mes];
            const aportacion = movMes ? movMes.suma : existe ? Number(existe.amount) || 0 : anterior ? Number(anterior.amount) || 0 : '';
            const distinto = movMes && existe?.guardado && Math.abs((Number(existe.amount) || 0) - movMes.suma) > 0.005;
            // El valor no se hereda: traer el del mes anterior ya escrito hacía que se guardara sin cambiarlo (pasó en
            // noviembre: salió una pérdida de 453 € que no existía). Se enseña al lado como referencia, con lo esperable.
            const valor = existe && existe.value !== undefined && existe.value !== null && existe.value !== '' ? existe.value : '';
            const ref = invReferencia(acc, d, mes, aportacion);
            const estado = existe?.guardado ? `guardado${existe.guardadoEn ? ' el ' + new Date(existe.guardadoEn + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long' }) : ''}.`
                : existe?.desdeCorreo ? 'rellenado con el correo del banco y tus movimientos: revísalo y guárdalo.'
                : existe?.deMovimientos ? 'aportación de tus movimientos: falta el valor de la cuenta.'
                : existe ? 'apuntado.' : heredado ? `sin guardar: trae lo de ${financeMonthLabel(anterior.month).toLowerCase()}.` : 'sin guardar.';
            const meses = [...d.meses].reverse();
            const opcionesMes = [...new Set([hoy, ...meses.map(m => m.c.month)])].sort().reverse();
            return `<div class="inv-ficha">
                <div class="inv-cab">
                    <div class="modal-title">${escapeHtml(acc.name)}.</div>
                    <div class="inv-cab-acciones">
                        <button class="vista-btn" title="Abre Claude con la tarea escrita: revisa los correos del banco y apunta los meses que falten" onclick="abrirTareaClaude('inversion')">revisar con claude.</button>
                        <button class="lt-icon-circle" title="Cerrar" onclick="closeModal()"><i class='ico ico-x' aria-hidden=true></i></button>
                    </div>
                </div>
                <div class="inv-cifras">
                    <div><span>vale hoy.</span><b>${financeMoney(d.valor)}</b></div>
                    <div><span>has aportado.</span><b>${financeMoney(d.aportado)}</b></div>
                    <div><span>ganancia acumulada.</span><b class="${d.ganancia < 0 ? 'finance-negative' : ''}">${d.ganancia >= 0 ? '+' : '−'}${financeMoney(Math.abs(d.ganancia))}</b><small>lo que ha puesto el fondo, no tú.</small></div>
                    <div><span>rentabilidad acumulada.</span><b class="${d.acumulada < 0 ? 'finance-negative' : ''}">${invPct(d.acumulada, 2)}</b><small>sobre todo lo aportado.</small></div>
                    <div><span>media al mes.</span><b>${invPct(d.media, 2)}</b><small>${d.anual === null ? '' : `${invPct(d.anual)} al año`}</small></div>
                </div>

                ${invAjustesHtml(acc)}
                ${invPosicionesHtml(acc)}
                ${invInteresesHtml(acc)}
                ${invValorConPosiciones(acc) ? '' : `<section class="inv-bloque inv-mes">
                    <div class="inv-bloque-cab"><h3>el mes.</h3>
                        <select class="inv-mes-sel" onchange="invFichaMes=this.value;invRepintar()" aria-label="Mes">${opcionesMes.map(m => `<option value="${m}" ${m === mes ? 'selected' : ''}>${escapeHtml(financeMonthLabel(m).toLowerCase())}</option>`).join('')}</select>
                    </div>
                    <div class="inv-mes-campos">
                        <label><span>aportación del mes.</span><input id="inv-aportacion" class="modal-input" type="number" min="0" step="0.01" value="${aportacion}" placeholder="0,00" ${movMes ? 'readonly title="Sale de tus movimientos de este mes"' : ''}></label>
                        <label><span>valor de la cuenta.</span><input id="inv-valor" class="modal-input" type="number" min="0" step="0.01" value="${valor}" placeholder="tu saldo total hoy"></label>
                        <button class="btn-modal-primary" onclick="invGuardarMes()">guardar.</button>
                    </div>
                    ${movMes ? `<div class="inv-traspasos"><span>de tus movimientos.</span>${movMes.lista.map(t => `<span>${invFechaCorta(t.date)} ${t.type === 'income' ? '−' : ''}${financeMoney(Math.abs(Number(t.amount) || 0))}</span>`).join('')}${movMes.lista.length > 1 ? `<b>${financeMoney(movMes.suma)} en total.</b>` : ''}</div>` : ''}
                    ${distinto ? `<div class="inv-aviso">Guardaste ${financeMoney(Number(existe.amount) || 0)} de aportación, pero tus movimientos de este mes suman ${financeMoney(movMes.suma)}. <button class="vista-btn" onclick="invUsarMovimientos('${mes}')">usar ${financeMoney(movMes.suma)}.</button></div>` : ''}
                    ${ref ? `<div class="inv-referencia">${ref.texto}${ref.valor !== null && Math.abs(ref.valor - Number(valor || 0)) > 0.5 ? ` <button class="vista-btn" onclick="document.getElementById('inv-valor').value='${ref.valor.toFixed(2)}'">usar ${financeMoney(ref.valor)}.</button>` : ''}</div>` : ''}
                    <div class="inv-estado ${existe?.guardado && !distinto ? 'ok' : ''}">${escapeHtml(estado)}${existe?.correo ? ` Según el correo, la cartera valía ${financeMoney(existe.correo.valor)}${existe.value !== undefined && Number(existe.value) - Number(existe.correo.valor) > 0.5 ? `: ${financeMoney(Number(existe.value) - Number(existe.correo.valor))} esperan a invertirse` : ''}.` : ''}</div>
                </section>`}

                <section class="inv-bloque">
                    <div class="inv-bloque-cab"><h3>si mantienes el ritmo.</h3></div>
                    <div id="inv-proy">${invProyeccionHtml(d)}</div>
                </section>

                <section class="inv-bloque">
                    <div class="inv-bloque-cab"><h3>histórico.</h3><span class="inv-sub">${meses.length} ${meses.length === 1 ? 'mes' : 'meses'}.</span></div>
                    ${meses.length ? `<div class="inv-tabla-caja"><table class="inv-tabla">
                        <thead><tr><th>mes.</th><th>aportación.</th><th>aportado.</th><th>valor.</th><th>ganancia.</th><th>mes.</th><th>cartera.</th><th></th></tr></thead>
                        <tbody>${meses.map(m => `<tr class="${m.c.month === mes ? 'actual' : ''}" onclick="invFichaMes='${m.c.month}';invRepintar()" title="Editar ${escapeHtml(financeMonthLabel(m.c.month).toLowerCase())}">
                            <td>${escapeHtml(financeMonthLabel(m.c.month).toLowerCase())}</td>
                            <td class="${porMes[m.c.month] && Math.abs(porMes[m.c.month].suma - m.amount) > 0.005 ? 'finance-negative' : ''}" title="${porMes[m.c.month] ? escapeHtml(porMes[m.c.month].lista.map(t => invFechaCorta(t.date) + ' ' + financeMoney(Math.abs(Number(t.amount) || 0))).join(', ')) : ''}">${financeMoney(m.amount)}${porMes[m.c.month] && porMes[m.c.month].lista.length > 1 ? `<small class="inv-veces">${porMes[m.c.month].lista.length} traspasos</small>` : ''}</td>
                            <td>${financeMoney(m.aportado)}</td>
                            <td><b>${m.value === null ? '' : financeMoney(m.value)}</b></td>
                            <td class="${m.ganancia < 0 ? 'finance-negative' : ''}">${m.ganancia === null ? '' : (m.ganancia >= 0 ? '+' : '−') + financeMoney(Math.abs(m.ganancia))}</td>
                            <td>${m.rent === null || m === d.meses[0] ? '' : invPct(m.rent, 2)}</td>
                            <td>${m.c.correo ? financeMoney(m.c.correo.valor) : ''}</td>
                            <td class="inv-origen">${m.c.guardado ? 'guardado.' : m.c.deCotizacion ? 'del mercado.' : m.c.desdeCorreo ? 'del correo.' : m.c.deMovimientos ? 'de movimientos.' : 'a mano.'}</td>
                        </tr>`).join('')}</tbody>
                    </table></div>` : '<div class="finance-empty-line">Todavía no hay meses. Apunta el primero arriba.</div>'}
                </section>
            </div>`;
        }

        function openFichaInversion(id) {
            const acc = invCuenta(id);
            if (!acc) return;
            invFichaCuenta = id;
            invFichaMes = financeMonthKey();
            if (invSincronizarMovimientos()) { syncInvestedTotal(); invalidarCachesDerivadas(); saveData().catch(e => console.error(e)); }
            showModal(invFichaHtml(acc));
            if (typeof modoCapa === 'function') modoCapa('detalle');
        }

        function invRepintar() {
            const acc = invCuenta(invFichaCuenta);
            const caja = document.querySelector('#modal-container .inv-ficha');
            if (!acc || !caja) return;
            caja.outerHTML = invFichaHtml(acc);
        }

        let invTasaTemporizador = null;
        function invCambiarTasa(v) {
            const n = Number(String(v).replace(',', '.'));
            if (!isFinite(n)) return;
            financeProfile.inversionRentabilidad = Math.max(-20, Math.min(30, n));
            const acc = invCuenta(invFichaCuenta), caja = document.getElementById('inv-proy');
            if (acc && caja) caja.innerHTML = invProyeccionHtml(invDatos(acc));
            clearTimeout(invTasaTemporizador);
            invTasaTemporizador = setTimeout(() => saveData().catch(e => console.error(e)), 800);
        }

        // Lo esperable para el valor de un mes: con el correo, lo enviado hasta ese mes más la ganancia desde el inicio que
        // da el banco; sin correo, el valor del último mes apuntado más lo aportado desde entonces.
        function invReferencia(acc, d, mes, aportacion) {
            const fila = d.meses.find(m => m.c.month === mes);
            const g = Number(fila?.c.correo?.gananciasInicio);
            if (fila && fila.c.correo && Number.isFinite(g) && fila.c.correo.gananciasInicio !== null) {
                const v = Math.round((fila.aportado + g) * 100) / 100;
                return { valor: v, texto: `Según el correo, tu saldo total era de unos <b>${financeMoney(v)}</b>: la cartera (${financeMoney(Number(fila.c.correo.valor) || 0)}) más lo que esperaba a invertirse.` };
            }
            const previo = [...d.meses].reverse().find(m => m.c.month < mes && m.value !== null);
            if (!previo) return null;
            const sumado = (Number(aportacion) || 0) + d.meses.filter(m => m.c.month > previo.c.month && m.c.month < mes).reduce((s, m) => s + m.amount, 0);
            const v = Math.round((previo.value + sumado) * 100) / 100;
            return { valor: v, texto: `Como referencia: en ${escapeHtml(financeMonthLabel(previo.c.month).toLowerCase())} valía ${financeMoney(previo.value)}; con lo aportado desde entonces, unos <b>${financeMoney(v)}</b> si el fondo no se ha movido. Pon el saldo total que te dé tu banco.` };
        }

        async function invGuardarMes() {
            const acc = invCuenta(invFichaCuenta);
            if (!acc) return;
            const mes = invFichaMes || financeMonthKey();
            const movMes = invTraspasosPorMes(acc)[mes];
            const aportacion = movMes ? movMes.suma : Number(document.getElementById('inv-aportacion')?.value);
            const valorTxt = document.getElementById('inv-valor')?.value;
            if (!isFinite(aportacion) || aportacion < 0) { showToast('Pon la aportación del mes', true); return; }
            if (valorTxt === '' || !isFinite(Number(valorTxt))) { showToast('Pon el valor de la cuenta', true); return; }
            // Un valor muy lejos de lo esperable suele ser un error al teclear o el del mes anterior: se pregunta antes.
            const ref = invReferencia(acc, invDatos(acc), mes, aportacion);
            if (ref && ref.valor > 0 && Math.abs(Number(valorTxt) - ref.valor) / ref.valor > 0.1
                && !confirm(`Lo esperable este mes es unos ${financeMoney(ref.valor)} y has puesto ${financeMoney(Number(valorTxt))} (${Number(valorTxt) < ref.valor ? 'una pérdida' : 'una subida'} de más del 10 %). ¿Lo guardo así?`)) return;
            acc.contributions = acc.contributions || [];
            const previo = acc.contributions.find(c => c.month === mes);
            const fila = { ...(previo || {}), month: mes, amount: Math.round(aportacion * 100) / 100, value: Math.round(Number(valorTxt) * 100) / 100, guardado: true, guardadoEn: todayISO() };
            delete fila.desdeCorreo;
            if (movMes) fila.deMovimientos = true; else delete fila.deMovimientos;
            acc.contributions = acc.contributions.filter(c => c.month !== mes).concat(fila);
            syncInvestedTotal();
            if (mes === financeMonthKey() && typeof refreshCurrentMonthSnapshot === 'function') refreshCurrentMonthSnapshot();
            invRepintar();
            invalidarCachesDerivadas();
            try { await saveData(); showToast(`${financeMonthLabel(mes)} guardado`); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        async function invUsarMovimientos(mes) {
            const acc = invCuenta(invFichaCuenta);
            const movMes = acc && invTraspasosPorMes(acc)[mes];
            const c = movMes && (acc.contributions || []).find(x => x.month === mes);
            if (!c) return;
            c.amount = movMes.suma;
            c.deMovimientos = true;
            invSincronizarMovimientos();
            syncInvestedTotal();
            invalidarCachesDerivadas();
            invRepintar();
            try { await saveData(); showToast(`Aportación de ${financeMonthLabel(mes).toLowerCase()}: ${financeMoney(movMes.suma)}`); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        // Un botón que pone a Claude a trabajar: abre claude.ai con la tarea ya escrita. Claude usa tus conectores (Gmail y
        // Bitácora), comprueba qué falta y lo hace; tú solo tienes que enviar el mensaje.
        const TAREAS_CLAUDE = {
            inversion: 'Revisa en mi Gmail los correos de MyInvestor con el asunto «Rentabilidad de tu cartera» (de comunicaciones@myinvestor.es). Cada correo es de un mes (el que dice el asunto, no el día en que llega). Para cada uno, saca el valor de la cartera, las aportaciones del mes y del año, las ganancias y la rentabilidad del mes, del año y desde el inicio, y apúntalo con la herramienta «inversion» del conector de Bitácora (cuenta MyInvestor, mes AAAA-MM), del más antiguo al más reciente. La herramienta no toca lo que yo guardé a mano. No escribas en Gmail. Al acabar, dime en una tabla qué meses has apuntado.'
        };
        function abrirTareaClaude(clave) {
            const texto = TAREAS_CLAUDE[clave];
            if (!texto) return;
            window.open('https://claude.ai/new?q=' + encodeURIComponent(texto), '_blank', 'noopener');
        }

        // ============================================================
        //  POSICIONES Y PRECIOS EN DIRECTO (08-12). Dentro de cada cuenta de inversión:
        //    horizonte 'corto' | 'medio' | 'largo', riesgo 'bajo' | 'medio' | 'alto' y enPatrimonio (false: cuenta en
        //    tus activos pero no en el patrimonio del objetivo; lo volátil, como la cripto, se puede sacar de ahí).
        //    posiciones: [{ id, tipo: 'cripto'|'accion'|'etf'|'fondo', fuente: 'coingecko'|'yahoo', idPrecio, simbolo,
        //      nombre, operaciones: [{ id, fecha, tipo: 'compra'|'venta', cantidad, precio, comision }],
        //      plan: { motivo, objetivo, salida, aportacion, cada } }]
        //    diario: { 'AAAA-MM-DD': valor } (una foto al día, para la gráfica).
        //  El precio llega de la función cotizaciones (CoinGecko y Yahoo) al abrir Finanzas y cada minuto mientras está
        //  abierta; se guarda en este dispositivo (localStorage) y el valor del mes de la cuenta se pone con él.
        // ============================================================
        const INV_HORIZONTE = { corto: 'corto plazo', medio: 'medio plazo', largo: 'largo plazo' };
        const INV_RIESGO = { bajo: 'riesgo bajo', medio: 'riesgo medio', alto: 'riesgo alto' };
        const INV_TIPO = { cripto: 'cripto', accion: 'acción', etf: 'etf', fondo: 'fondo' };
        let invPrecios = (() => { try { return JSON.parse(localStorage.getItem('bitacora-precios') || '{}') || {}; } catch (e) { return {}; } })();
        let invPreciosPedidos = 0;
        const invRedondo = v => Math.round((Number(v) || 0) * 100) / 100;
        const invNuevoId = p => p + Date.now() + '_' + Math.random().toString(36).slice(2, 6);

        // Con una sola cuenta de inversión, todo traspaso «a tu inversión» es suyo (invCuentaDeMovimiento). Al crear la
        // segunda esa regla deja de valer y la primera perdería sus aportaciones: antes se le fijan las suyas, salvo las
        // que nombran a la nueva. La nueva reconoce sus traspasos por su nombre (traspasoTexto).
        function invCrearCuenta(nombre, notas, esEmergencia) {
            const cuentas = financeProfile.investmentAccounts = financeProfile.investmentAccounts || [];
            const clave = financeProNormalizar(nombre).trim();
            if (cuentas.length === 1) {
                const unica = cuentas[0];
                (financePro.transactions || []).forEach(t => {
                    if (!financeProEsInversion(t) || t.investmentAccountId || invCuentaDeMovimiento(t) !== unica.id) return;
                    if (clave && financeProNormalizar(`${t.note || ''} ${t.bankNote || ''}`).includes(clave)) return;
                    t.investmentAccountId = unica.id;
                });
            }
            const acc = {
                id: invNuevoId('inv_'),
                name: nombre,
                notes: notas || '',
                contributions: [],
                ...(clave ? { traspasoTexto: clave } : {}),
                ...(esEmergencia ? { esEmergencia: true, horizonte: 'corto', riesgo: 'bajo' } : {})
            };
            cuentas.push(acc);
            return acc;
        }

        function invPrecio(p) { return invPrecios[`${p.fuente}:${p.idPrecio}`] || null; }

        // Coste medio: una venta saca coste al precio medio y deja la diferencia como ganancia realizada; la comisión es coste.
        function invPosicionDatos(p) {
            let cantidad = 0, coste = 0, realizado = 0, comprado = 0, vendido = 0;
            [...(p.operaciones || [])].sort((a, b) => String(a.fecha).localeCompare(String(b.fecha))).forEach(o => {
                const q = Number(o.cantidad) || 0, pr = Number(o.precio) || 0, com = Number(o.comision) || 0;
                if (o.tipo === 'venta') {
                    const medio = cantidad > 0 ? coste / cantidad : 0;
                    const ingreso = q * pr - com;
                    realizado += ingreso - medio * q;
                    coste -= medio * Math.min(q, cantidad);
                    cantidad -= q;
                    vendido += ingreso;
                } else {
                    cantidad += q;
                    coste += q * pr + com;
                    comprado += q * pr + com;
                }
            });
            cantidad = Math.max(0, Math.round(cantidad * 1e10) / 1e10);
            const precio = invPrecio(p);
            const valor = precio ? cantidad * precio.eur : null;
            return { cantidad, coste: invRedondo(coste), medio: cantidad > 0 ? coste / cantidad : 0, precio, valor: valor === null ? null : invRedondo(valor),
                ganancia: valor === null ? null : invRedondo(valor - coste), pct: valor === null || coste <= 0 ? null : (valor - coste) / coste * 100,
                realizado: invRedondo(realizado), comprado: invRedondo(comprado), vendido: invRedondo(vendido) };
        }

        // Valor de una cuenta con posiciones: lo que valen hoy (sin precio, a coste) más el efectivo que queda en ella, que
        // es lo aportado desde tus movimientos menos lo invertido. Si aún no está el traspaso importado, no hay efectivo.
        function invValorConPosiciones(acc) {
            const pos = (acc.posiciones || []).filter(p => (p.operaciones || []).length);
            if (!pos.length) return null;
            let valor = 0, neto = 0;
            pos.forEach(p => { const d = invPosicionDatos(p); valor += d.valor === null ? d.coste : d.valor; neto += d.comprado - d.vendido; });
            const efectivo = Math.max(0, invRedondo(investmentAccountInvested(acc) - neto));
            return { valor: invRedondo(valor + efectivo), efectivo, sinPrecio: pos.some(p => !invPrecio(p)) };
        }

        // Con precios nuevos, el valor de este mes de cada cuenta con posiciones (como si lo apuntaras tú) y la foto del día.
        // Devuelve si hay una foto nueva del día, que es lo único que merece guardarse en la nube.
        function invAplicarPrecios() {
            const mes = financeMonthKey(), hoy = todayISO();
            let fotoNueva = false;
            (financeProfile.investmentAccounts || []).forEach(acc => {
                const v = invValorConPosiciones(acc);
                if (!v) return;
                acc.contributions = acc.contributions || [];
                let c = acc.contributions.find(x => x.month === mes);
                if (!c) { c = { month: mes, amount: 0 }; acc.contributions.push(c); }
                c.value = v.valor;
                c.deCotizacion = true;
                acc.diario = acc.diario && typeof acc.diario === 'object' ? acc.diario : {};
                if (acc.diario[hoy] === undefined) fotoNueva = true;
                acc.diario[hoy] = v.valor;
                const dias = Object.keys(acc.diario).sort();
                dias.slice(0, Math.max(0, dias.length - 1100)).forEach(d => delete acc.diario[d]);
            });
            syncInvestedTotal();
            invalidarCachesDerivadas();
            return fotoNueva;
        }

        async function invActualizarPrecios(forzar) {
            const pos = (financeProfile.investmentAccounts || []).flatMap(a => a.posiciones || []).filter(p => p.fuente && p.idPrecio);
            if (!pos.length || (!forzar && Date.now() - invPreciosPedidos < 55000) || modoSinConexion) return;
            invPreciosPedidos = Date.now();
            try {
                const { data: { session } } = await sb.auth.getSession();
                if (!session) return;
                const r = await fetch(`${SUPABASE_URL}/functions/v1/cotizaciones`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
                    body: JSON.stringify({ cripto: pos.filter(p => p.fuente === 'coingecko').map(p => p.idPrecio), valores: pos.filter(p => p.fuente === 'yahoo').map(p => p.idPrecio) }) });
                if (!r.ok) return;
                const d = await r.json();
                Object.entries(d.cripto || {}).forEach(([k, v]) => { if (v) invPrecios['coingecko:' + k] = v; });
                Object.entries(d.valores || {}).forEach(([k, v]) => { if (v) invPrecios['yahoo:' + k] = v; });
                try { localStorage.setItem('bitacora-precios', JSON.stringify(invPrecios)); } catch (e) { /* sin almacenamiento */ }
                if (invAplicarPrecios()) saveData().catch(e => console.error(e));
                invPintarPrecios();
            } catch (e) { console.error(e); }
        }
        // Solo con Finanzas a la vista y la app en primer plano: los precios no se piden en segundo plano.
        if (!window._invPreciosTimer) window._invPreciosTimer = setInterval(() => {
            if (document.visibilityState === 'visible' && (currentView === 'finances' || document.querySelector('#modal-container .inv-ficha'))) invActualizarPrecios();
        }, 60000);

        // Repinta solo lo que enseña precios: el panel de patrimonio y la ficha abierta.
        function invPintarPrecios() {
            const panel = document.getElementById('fin-patrimonio');
            if (panel) panel.outerHTML = renderFinanzasPatrimonio();
            const panelMovil = document.getElementById('m-patrimonio');
            if (panelMovil) panelMovil.outerHTML = renderPatrimonioMovil();
            if (document.querySelector('#modal-container .inv-ficha')) invRepintar();
        }

        function invEtiquetas(acc) {
            return [acc.esEmergencia ? 'fondo de emergencia' : '', INV_HORIZONTE[acc.horizonte], INV_RIESGO[acc.riesgo], acc.enPatrimonio === false ? 'fuera del patrimonio' : ''].filter(Boolean).join(', ');
        }

        // ---- en la ficha de la cuenta ----
        function invAjustesHtml(acc) {
            const sel = (campo, opciones, vacio) => `<select class="inv-ajuste" onchange="invCambiarAjuste('${jsAttr(acc.id)}','${campo}',this.value)" aria-label="${campo}">
                <option value="">${vacio}</option>${Object.entries(opciones).map(([k, t]) => `<option value="${k}" ${acc[campo] === k ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
            return `<div class="inv-ajustes">
                <label class="inv-ajuste-tae">nombre. <input type="text" class="inv-ajuste" maxlength="60" value="${escapeHtml(acc.name || '')}" onchange="invCambiarAjuste('${jsAttr(acc.id)}','nombre',this.value)"></label>
                <select class="inv-ajuste" onchange="invCambiarAjuste('${jsAttr(acc.id)}','esEmergencia',this.value==='emergencia')" aria-label="tipo de cuenta">
                    <option value="inversion" ${acc.esEmergencia ? '' : 'selected'}>inversión</option>
                    <option value="emergencia" ${acc.esEmergencia ? 'selected' : ''}>emergencia</option>
                </select>
                ${sel('horizonte', INV_HORIZONTE, 'sin horizonte')}
                ${sel('riesgo', INV_RIESGO, 'sin riesgo')}
                <label class="inv-ajuste-tae">tae (%). <input type="number" step="0.01" min="0" max="100" value="${acc.tae != null && acc.tae !== '' ? escapeHtml(String(acc.tae)) : ''}" placeholder="ej. 2,5" onchange="invCambiarAjuste('${jsAttr(acc.id)}','tae',this.value)"></label>
                ${acc.esEmergencia ? '' : `<label class="inv-ajuste-check"><input type="checkbox" ${acc.enPatrimonio === false ? '' : 'checked'} onchange="invCambiarAjuste('${jsAttr(acc.id)}','enPatrimonio',this.checked)"> cuenta en tu patrimonio.</label>`}
            </div>`;
        }

        function invCambiarAjuste(id, campo, valor) {
            commitFinanceChange(() => {
                const acc = invCuenta(id);
                if (!acc) return false;
                if (campo === 'nombre') {
                    // Los movimientos se enlazan por id o por traspasoTexto, que no cambia: el nombre es solo lo que se lee.
                    const nombre = String(valor || '').trim().slice(0, 60);
                    if (!nombre || nombre === acc.name) return false;
                    if ((financeProfile.investmentAccounts || []).some(a => a !== acc && financeProNormalizar(a.name || '').trim() === financeProNormalizar(nombre).trim())) { showToast('Ya hay otra cuenta con ese nombre', true); return false; }
                    acc.name = nombre;
                } else if (campo === 'esEmergencia') {
                    if (valor) {
                        acc.esEmergencia = true;
                        delete acc.enPatrimonio;
                        if (!acc.horizonte) acc.horizonte = 'corto';
                        if (!acc.riesgo) acc.riesgo = 'bajo';
                    } else {
                        delete acc.esEmergencia;
                    }
                    syncInvestedTotal();
                    if (typeof refreshCurrentMonthSnapshot === 'function') refreshCurrentMonthSnapshot();
                } else if (campo === 'tae') {
                    const num = Number(String(valor || '').replace(',', '.'));
                    if (Number.isFinite(num) && num > 0 && num <= 100) acc.tae = invRedondo(num);
                    else delete acc.tae;
                } else if (campo === 'enPatrimonio') { if (valor) delete acc.enPatrimonio; else acc.enPatrimonio = false; syncInvestedTotal(); }
                else if (valor) acc[campo] = valor; else delete acc[campo];
            }, { ok: () => invPintarPrecios() });
        }

        // ---- intereses de cuentas remuneradas ----
        // Se guardan como ganancia de la cuenta (suben el valor sin tocar lo aportado ni contar como ingreso del mes),
        // conservando bruto y retención para el resumen fiscal.
        function invValorBaseMes(acc, mes) {
            const filas = [...(acc.contributions || [])].sort((a, b) => a.month.localeCompare(b.month));
            const conValor = filas.filter(c => c.month < mes && c.value !== undefined && c.value !== null && c.value !== '');
            if (!conValor.length) {
                return invRedondo(filas.filter(c => c.month <= mes).reduce((s, c) => s + (Number(c.amount) || 0), 0));
            }
            const previo = conValor[conValor.length - 1];
            const despues = filas.filter(c => c.month > previo.month && c.month <= mes).reduce((s, c) => s + (Number(c.amount) || 0), 0);
            return invRedondo((Number(previo.value) || 0) + despues);
        }

        function invAnadirInteres(acc, datos) {
            const fecha = /^\d{4}-\d{2}-\d{2}$/.test(String(datos.fecha || '')) ? String(datos.fecha) : todayISO();
            const neto = invRedondo(Math.abs(Number(datos.neto) || 0));
            if (!(neto > 0)) return null;
            const bruto = datos.bruto !== undefined && datos.bruto !== '' && Number(datos.bruto) > 0 ? invRedondo(Math.abs(Number(datos.bruto))) : neto;
            const retencion = datos.retencion !== undefined && datos.retencion !== '' && Number(datos.retencion) >= 0 ? invRedondo(Math.abs(Number(datos.retencion))) : invRedondo(Math.max(0, bruto - neto));
            const item = { id: datos.id || invNuevoId('int_'), fecha, bruto, retencion, neto, ...(datos.nota ? { nota: String(datos.nota).trim() } : {}) };
            acc.intereses = (acc.intereses || []).concat(item).sort((a, b) => a.fecha.localeCompare(b.fecha));
            const mes = fecha.slice(0, 7);
            acc.contributions = acc.contributions || [];
            let c = acc.contributions.find(x => x.month === mes);
            if (!c) {
                const base = invValorBaseMes(acc, mes);
                c = { month: mes, amount: 0, value: invRedondo(base + neto), deInteres: true };
                acc.contributions.push(c);
            } else {
                const sinValor = c.value === undefined || c.value === null || c.value === '';
                const base = sinValor ? invValorBaseMes(acc, mes) : Number(c.value);
                c.value = invRedondo(base + neto);
                if (sinValor) c.deInteres = true;
            }
            syncInvestedTotal();
            if (mes === financeMonthKey() && typeof refreshCurrentMonthSnapshot === 'function') refreshCurrentMonthSnapshot();
            return item;
        }

        function invQuitarInteres(acc, intId) {
            const item = (acc.intereses || []).find(i => i.id === intId);
            if (!item) return null;
            acc.intereses = (acc.intereses || []).filter(i => i.id !== intId);
            const mes = String(item.fecha || '').slice(0, 7);
            const c = (acc.contributions || []).find(x => x.month === mes);
            if (c && c.value !== undefined && c.value !== null && c.value !== '') {
                c.value = invRedondo(Math.max(0, Number(c.value) - (Number(item.neto) || 0)));
            }
            syncInvestedTotal();
            if (mes === financeMonthKey() && typeof refreshCurrentMonthSnapshot === 'function') refreshCurrentMonthSnapshot();
            return item;
        }

        function invInteresesHtml(acc) {
            const lista = [...(acc.intereses || [])].sort((a, b) => b.fecha.localeCompare(a.fecha));
            const anio = String(new Date().getFullYear());
            const delAnio = lista.filter(i => String(i.fecha || '').startsWith(anio));
            const totBruto = invRedondo(delAnio.reduce((s, i) => s + (Number(i.bruto) || 0), 0));
            const totRet = invRedondo(delAnio.reduce((s, i) => s + (Number(i.retencion) || 0), 0));
            const totNeto = invRedondo(delAnio.reduce((s, i) => s + (Number(i.neto) || 0), 0));
            const tae = Number(acc.tae) || 0;
            const valActual = investmentAccountValue(acc);
            const estAnualBruto = tae > 0 && valActual > 0 ? invRedondo(valActual * tae / 100) : 0;
            const estMesBruto = estAnualBruto > 0 ? invRedondo(estAnualBruto / 12) : 0;
            const estMesNeto = estMesBruto > 0 ? invRedondo(estMesBruto * 0.81) : 0;
            const taeTxt = tae > 0
                ? `<p class="inv-texto">Remuneración actual: <b>${String(tae).replace('.', ',')} % tae</b>${estAnualBruto > 0 ? ` (unos ${financeMoney(estAnualBruto)} brutos al año, ${financeMoney(estMesBruto)} al mes, ${financeMoney(estMesNeto)} netos estimados tras 19 % de retención).` : '.'}</p>`
                : '';
            return `<section class="inv-bloque">
                <div class="inv-bloque-cab"><h3>intereses.</h3>
                    <button class="vista-btn" onclick="openInvInteres('${jsAttr(acc.id)}')"><i class='ico ico-mas' aria-hidden=true></i>interés.</button></div>
                ${taeTxt}
                ${lista.length ? `${delAnio.length ? `<p class="inv-texto">En ${anio}: <b>+${financeMoney(totNeto)}</b> netos (${financeMoney(totBruto)} brutos, ${financeMoney(totRet)} de retención).</p>` : ''}
                <div class="inv-tabla-caja"><table class="inv-tabla">
                    <thead><tr><th>fecha.</th><th>bruto.</th><th>retención.</th><th>neto.</th><th>nota.</th><th></th></tr></thead>
                    <tbody>${lista.map(i => `<tr>
                        <td>${invFechaCorta(i.fecha)} ${i.fecha.slice(0, 4)}</td>
                        <td>${financeMoney(i.bruto)}</td>
                        <td>${financeMoney(i.retencion)}</td>
                        <td><b>+${financeMoney(i.neto)}</b></td>
                        <td>${escapeHtml(i.nota || '')}</td>
                        <td><button class="vista-icono-btn" aria-label="borrar interés" title="borrar interés" onclick="borrarInvInteres('${jsAttr(acc.id)}','${jsAttr(i.id)}')"><i class='ico ico-x' aria-hidden=true></i></button></td>
                    </tr>`).join('')}</tbody>
                </table></div>` : '<div class="finance-empty-line">Sin intereses apuntados. Los abonos de intereses suben la ganancia de la cuenta sin contar como ingreso del mes ni como aportación.</div>'}
            </section>`;
        }

        function openInvInteres(accId) {
            const acc = invCuenta(accId);
            if (!acc) return;
            openSheet({ mode: 'compacta', content: `<div class="inv-op">
                <div class="modal-title">apuntar interés.</div>
                <p class="finance-modal-note" style="margin-top:0">${escapeHtml(acc.name)}.</p>
                <div class="horario-form-horas">
                    <label><span class="modal-label">fecha</span><input id="inv-int-fecha" class="modal-input" type="date" value="${todayISO()}"></label>
                    <label><span class="modal-label">neto recibido (€)</span><input id="inv-int-neto" class="modal-input" type="text" inputmode="decimal" placeholder="1,86" oninput="invInteresRecalcular('neto')"></label>
                </div>
                <div class="horario-form-horas">
                    <label><span class="modal-label">bruto (€, opcional)</span><input id="inv-int-bruto" class="modal-input" type="text" inputmode="decimal" placeholder="2,30" oninput="invInteresRecalcular('bruto')"></label>
                    <label><span class="modal-label">retención (€, opcional)</span><input id="inv-int-ret" class="modal-input" type="text" inputmode="decimal" placeholder="0,44" oninput="invInteresRecalcular('ret')"></label>
                </div>
                <div class="modal-label">nota (opcional)</div>
                <input id="inv-int-nota" class="modal-input" placeholder="Ej. intereses mensuales 2,5 %">
                <button class="btn-modal-primary" style="margin-top:14px" onclick="guardarInvInteres('${jsAttr(acc.id)}',this)">guardar.</button>
            </div>` });
            enfocarSiTeclado(() => document.getElementById('inv-int-neto'));
        }

        function invInteresRecalcular(origen) {
            const num = id => { const s = (document.getElementById(id)?.value || '').trim().replace(',', '.'); return s === '' ? null : Number(s); };
            const b = num('inv-int-bruto'), r = num('inv-int-ret'), n = num('inv-int-neto');
            if (origen === 'bruto' && b !== null && isFinite(b) && r !== null && isFinite(r)) {
                const el = document.getElementById('inv-int-neto');
                if (el) el.value = String(invRedondo(Math.max(0, b - r))).replace('.', ',');
            } else if (origen === 'ret' && b !== null && isFinite(b) && r !== null && isFinite(r)) {
                const el = document.getElementById('inv-int-neto');
                if (el) el.value = String(invRedondo(Math.max(0, b - r))).replace('.', ',');
            } else if (origen === 'neto' && b !== null && isFinite(b) && n !== null && isFinite(n)) {
                const el = document.getElementById('inv-int-ret');
                if (el) el.value = String(invRedondo(Math.max(0, b - n))).replace('.', ',');
            }
        }

        function guardarInvInteres(accId, boton) {
            const num = id => { const s = (document.getElementById(id)?.value || '').trim().replace(',', '.'); return s === '' ? '' : Number(s); };
            const fecha = document.getElementById('inv-int-fecha')?.value || todayISO();
            const neto = num('inv-int-neto'), bruto = num('inv-int-bruto'), retencion = num('inv-int-ret');
            const nota = (document.getElementById('inv-int-nota')?.value || '').trim();
            if (!(Number(neto) > 0)) { showToast('Pon el importe neto recibido', true); return; }
            commitFinanceChange(() => {
                const acc = invCuenta(accId);
                if (!acc) return false;
                if (!invAnadirInteres(acc, { fecha, bruto, retencion, neto, nota })) return false;
            }, { boton, ok: () => { invPintarPrecios(); openFichaInversion(accId); showToast('Interés guardado'); } });
        }

        function borrarInvInteres(accId, intId) {
            if (!confirm('¿Borrar este interés? Se restará del valor de ese mes.')) return;
            commitFinanceChange(() => {
                const acc = invCuenta(accId);
                if (!acc || !invQuitarInteres(acc, intId)) return false;
            }, { ok: () => { invPintarPrecios(); showToast('Interés borrado'); } });
        }

        function invPosicionesHtml(acc) {
            const pos = acc.posiciones || [];
            const v = invValorConPosiciones(acc);
            const fecha = p => { const pr = invPrecio(p); return pr ? new Date(pr.en).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''; };
            return `<section class="inv-bloque">
                <div class="inv-bloque-cab"><h3>posiciones.</h3>
                    <button class="vista-btn" onclick="openInvOperacion('${jsAttr(acc.id)}')"><i class='ico ico-mas' aria-hidden=true></i>compra o venta.</button></div>
                ${pos.length ? `<div class="inv-tabla-caja"><table class="inv-tabla inv-posiciones">
                    <thead><tr><th>activo.</th><th>cantidad.</th><th>coste medio.</th><th>precio.</th><th>valor.</th><th>ganancia.</th><th>hoy.</th></tr></thead>
                    <tbody>${pos.map(p => {
                        const d = invPosicionDatos(p);
                        return `<tr onclick="openInvPosicion('${jsAttr(acc.id)}','${jsAttr(p.id)}')" title="Ver sus operaciones y su plan">
                            <td><b>${escapeHtml(p.nombre || p.simbolo)}</b><small>${escapeHtml([p.simbolo, INV_TIPO[p.tipo]].filter(Boolean).join(', '))}</small></td>
                            <td>${d.cantidad.toLocaleString('es-ES', { maximumFractionDigits: 8 })}</td>
                            <td>${financeMoney(d.medio)}</td>
                            <td>${d.precio ? financeMoney(d.precio.eur) : '<span class="inv-sin">sin precio.</span>'}<small>${escapeHtml(fecha(p))}</small></td>
                            <td><b>${d.valor === null ? financeMoney(d.coste) : financeMoney(d.valor)}</b></td>
                            <td class="${d.ganancia < 0 ? 'finance-negative' : ''}">${d.ganancia === null ? '' : `${d.ganancia >= 0 ? '+' : '−'}${financeMoney(Math.abs(d.ganancia))}<small>${invPct(d.pct, 2)}</small>`}</td>
                            <td class="${d.precio?.cambio24h < 0 ? 'finance-negative' : ''}">${d.precio?.cambio24h === null || d.precio?.cambio24h === undefined ? '' : invPct(d.precio.cambio24h, 2)}</td>
                        </tr>`;
                    }).join('')}</tbody>
                </table></div>
                ${v ? `<p class="inv-texto">${v.efectivo ? `Más ${financeMoney(v.efectivo)} de efectivo sin invertir en la cuenta. ` : ''}${v.sinPrecio ? 'Lo que no tiene precio cuenta a lo que costó.' : 'Precios de CoinGecko y Yahoo Finance, se ponen al día cada minuto con Finanzas abierta.'}</p>` : ''}`
                : '<div class="finance-empty-line">Sin posiciones. Si en esta cuenta compras activos concretos (bitcoin, una acción, un ETF), apúntalos y su valor irá al día solo.</div>'}
            </section>`;
        }

        // ---- apuntar una compra o una venta ----
        let invOpBorrador = null;
        let invBuscarTemporizador = null;
        function openInvOperacion(accId, posId) {
            const acc = invCuenta(accId);
            if (!acc) return;
            const p = posId ? (acc.posiciones || []).find(x => x.id === posId) : null;
            invOpBorrador = { accId, activo: p ? { fuente: p.fuente, id: p.idPrecio, simbolo: p.simbolo, nombre: p.nombre, tipo: p.tipo, posId: p.id } : null };
            openSheet({ mode: 'editor', content: `<div class="inv-op">
                <div class="modal-title">compra o venta.</div>
                <p class="finance-modal-note" style="margin-top:0">${escapeHtml(acc.name)}.</p>
                <div class="modal-label">activo</div>
                <div id="inv-op-activo">${invOpActivoHtml()}</div>
                <div class="finance-pro-type-tabs" id="inv-op-tipo"><button class="active" data-tipo="compra" onclick="invOpTipo(this)">compra.</button><button data-tipo="venta" onclick="invOpTipo(this)">venta.</button></div>
                <div class="horario-form-horas">
                    <label><span class="modal-label">cantidad</span><input id="inv-op-cantidad" class="modal-input" type="text" inputmode="decimal" placeholder="0,006827"></label>
                    <label><span class="modal-label">precio por unidad en euros</span><input id="inv-op-precio" class="modal-input" type="text" inputmode="decimal" placeholder="${p && invPrecio(p) ? String(invPrecio(p).eur).replace('.', ',') : '43.787,72'}"></label>
                </div>
                <div class="horario-form-horas">
                    <label><span class="modal-label">comisión en euros</span><input id="inv-op-comision" class="modal-input" type="text" inputmode="decimal" placeholder="0,00"></label>
                    <label><span class="modal-label">fecha</span><input id="inv-op-fecha" class="modal-input" type="date" value="${todayISO()}"></label>
                </div>
                <button class="btn-modal-primary" style="margin-top:14px" onclick="guardarInvOperacion(this)">guardar.</button>
            </div>` });
        }

        function invOpActivoHtml() {
            const a = invOpBorrador?.activo;
            if (a) return `<div class="inv-op-elegido"><b>${escapeHtml(a.nombre)}</b><span>${escapeHtml([a.simbolo, INV_TIPO[a.tipo]].filter(Boolean).join(', '))}</span>${a.posId ? '' : `<button class="vista-icono-btn" aria-label="cambiar de activo" onclick="invOpBorrador.activo=null;document.getElementById('inv-op-activo').innerHTML=invOpActivoHtml()"><i class='ico ico-x' aria-hidden=true></i></button>`}</div>`;
            return `<input id="inv-op-buscar" class="modal-input" placeholder="bitcoin, VWCE, un ISIN..." oninput="invOpBuscar(this.value)" autocomplete="off"><div id="inv-op-resultados" class="inv-op-resultados"></div>`;
        }

        function invOpBuscar(texto) {
            clearTimeout(invBuscarTemporizador);
            const caja = document.getElementById('inv-op-resultados');
            if (!caja) return;
            if (String(texto).trim().length < 2) { caja.innerHTML = ''; return; }
            invBuscarTemporizador = setTimeout(async () => {
                caja.innerHTML = '<div class="finance-empty-line">buscando.</div>';
                try {
                    const { data: { session } } = await sb.auth.getSession();
                    const r = await fetch(`${SUPABASE_URL}/functions/v1/cotizaciones`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` }, body: JSON.stringify({ buscar: texto }) });
                    const d = await r.json();
                    window._invResultados = d.resultados || [];
                    caja.innerHTML = window._invResultados.length ? window._invResultados.map((x, i) => `<button class="inv-op-resultado" onclick="invOpElegir(${i})"><b>${escapeHtml(x.nombre)}</b><span>${escapeHtml([x.simbolo, INV_TIPO[x.tipo], x.mercado].filter(Boolean).join(', '))}</span></button>`).join('') : '<div class="finance-empty-line">no aparece nada.</div>';
                } catch (e) { caja.innerHTML = '<div class="finance-empty-line">no se ha podido buscar.</div>'; }
            }, 350);
        }

        function invOpElegir(i) {
            const x = (window._invResultados || [])[i];
            if (!x || !invOpBorrador) return;
            invOpBorrador.activo = { fuente: x.fuente, id: x.id, simbolo: x.simbolo, nombre: x.nombre, tipo: x.tipo };
            document.getElementById('inv-op-activo').innerHTML = invOpActivoHtml();
        }

        function invOpTipo(boton) {
            document.querySelectorAll('#inv-op-tipo button').forEach(b => b.classList.toggle('active', b === boton));
        }

        function invNumero(texto) {
            const t = String(texto || '').trim().replace(/\s/g, '');
            if (!t) return NaN;
            return Number(/,\d+$/.test(t) ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, ''));
        }

        // Campos en euros: «60.000» son sesenta mil, no 60 (en cantidades y precios un punto sigue siendo decimal).
        function invEuros(texto) {
            const t = String(texto || '').trim().replace(/\s/g, '');
            return /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t) ? Number(t.replace(/\./g, '').replace(',', '.')) : invNumero(t);
        }

        // La única entrada para apuntar una operación: la usan la ficha y el conector (op 'posicion').
        function invApuntarOperacion(acc, activo, op) {
            acc.posiciones = Array.isArray(acc.posiciones) ? acc.posiciones : [];
            let p = acc.posiciones.find(x => (activo.posId && x.id === activo.posId) || (x.fuente === activo.fuente && String(x.idPrecio).toLowerCase() === String(activo.id).toLowerCase()));
            if (!p) {
                p = { id: invNuevoId('pos_'), tipo: activo.tipo || 'accion', fuente: activo.fuente, idPrecio: activo.id, simbolo: activo.simbolo || '', nombre: activo.nombre || activo.simbolo || activo.id, operaciones: [] };
                acc.posiciones.push(p);
            }
            const o = { id: invNuevoId('op_'), fecha: op.fecha, tipo: op.tipo === 'venta' ? 'venta' : 'compra', cantidad: Number(op.cantidad), precio: Number(op.precio), comision: Number(op.comision) || 0 };
            p.operaciones.push(o);
            return { p, o };
        }

        function guardarInvOperacion(boton) {
            const b = invOpBorrador;
            const acc = b && invCuenta(b.accId);
            if (!acc) return;
            if (!b.activo) { showToast('Elige el activo', true); return; }
            const cantidad = invNumero(document.getElementById('inv-op-cantidad')?.value);
            const precio = invNumero(document.getElementById('inv-op-precio')?.value);
            const comision = invNumero(document.getElementById('inv-op-comision')?.value) || 0;
            const fecha = document.getElementById('inv-op-fecha')?.value;
            const tipo = document.querySelector('#inv-op-tipo button.active')?.dataset.tipo || 'compra';
            if (!(cantidad > 0) || !(precio > 0)) { showToast('Pon la cantidad y el precio por unidad', true); return; }
            if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha || '')) { showToast('Pon la fecha', true); return; }
            if (tipo === 'venta') {
                const p = (acc.posiciones || []).find(x => x.fuente === b.activo.fuente && x.idPrecio === b.activo.id);
                if (!p || invPosicionDatos(p).cantidad + 1e-9 < cantidad) { showToast('No tienes tanta cantidad para vender', true); return; }
            }
            commitFinanceChange(() => { invApuntarOperacion(acc, b.activo, { fecha, tipo, cantidad, precio, comision }); invAplicarPrecios(); }, {
                boton, ok: () => { closeModal(); invActualizarPrecios(true); showToast(tipo === 'venta' ? 'Venta apuntada' : 'Compra apuntada'); }
            });
        }

        // ---- una posición: sus operaciones y su plan ----
        function openInvPosicion(accId, posId) {
            const acc = invCuenta(accId), p = (acc?.posiciones || []).find(x => x.id === posId);
            if (!p) return;
            const d = invPosicionDatos(p), plan = p.plan || {};
            openSheet({ mode: 'editor', content: `<div class="inv-pos">
                <div class="modal-title">${escapeHtml(p.nombre)}.</div>
                <p class="finance-modal-note" style="margin-top:0">${escapeHtml([p.simbolo, INV_TIPO[p.tipo], acc.name].filter(Boolean).join(', '))}. Tienes ${d.cantidad.toLocaleString('es-ES', { maximumFractionDigits: 8 })} a ${financeMoney(d.medio)} de media${d.realizado ? `, y ${d.realizado >= 0 ? 'ganaste' : 'perdiste'} ${financeMoney(Math.abs(d.realizado))} en lo que vendiste` : ''}.</p>
                <div class="modal-label">operaciones</div>
                <div class="inv-ops">${[...(p.operaciones || [])].sort((a, b) => b.fecha.localeCompare(a.fecha)).map(o => `<div class="inv-op-fila"><span>${invFechaCorta(o.fecha)}</span><b>${o.tipo}.</b><span>${Number(o.cantidad).toLocaleString('es-ES', { maximumFractionDigits: 8 })} a ${financeMoney(o.precio)}${o.comision ? `, ${financeMoney(o.comision)} de comisión` : ''}</span><button class="vista-icono-btn" aria-label="borrar esta operación" onclick="borrarInvOperacion('${jsAttr(accId)}','${jsAttr(posId)}','${jsAttr(o.id)}')"><i class='ico ico-x' aria-hidden=true></i></button></div>`).join('')}</div>
                <button class="vista-btn" style="margin-top:8px" onclick="openInvOperacion('${jsAttr(accId)}','${jsAttr(posId)}')"><i class='ico ico-mas' aria-hidden=true></i>compra o venta.</button>
                <div class="modal-label" style="margin-top:18px">por qué la tienes</div>
                <textarea id="inv-plan-motivo" class="modal-input" rows="2" maxlength="400" placeholder="Diversificar, apuesta a largo plazo...">${escapeHtml(plan.motivo || '')}</textarea>
                <div class="horario-form-horas">
                    <label><span class="modal-label">precio objetivo en euros</span><input id="inv-plan-objetivo" class="modal-input" type="text" inputmode="decimal" value="${plan.objetivo ? String(plan.objetivo).replace('.', ',') : ''}" placeholder="opcional"></label>
                    <label><span class="modal-label">aportación periódica en euros</span><input id="inv-plan-aportacion" class="modal-input" type="text" inputmode="decimal" value="${plan.aportacion ? String(plan.aportacion).replace('.', ',') : ''}" placeholder="opcional"></label>
                </div>
                <div class="horario-form-horas">
                    <label><span class="modal-label">cada</span><select id="inv-plan-cada" class="modal-input">${[['', 'sin aportación'], ['semana', 'semana'], ['mes', 'mes'], ['trimestre', 'trimestre']].map(([k, t]) => `<option value="${k}" ${(plan.cada || '') === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
                    <label><span class="modal-label">cuándo venderías</span><input id="inv-plan-salida" class="modal-input" maxlength="160" value="${escapeHtml(plan.salida || '')}" placeholder="si baja un 30 %, en 2030..."></label>
                </div>
                <button class="btn-modal-primary" style="margin-top:14px" onclick="guardarInvPlan('${jsAttr(accId)}','${jsAttr(posId)}',this)">guardar el plan.</button>
                <button class="btn-secondary" style="margin-top:8px;color:var(--c-dc2626)" onclick="borrarInvPosicion('${jsAttr(accId)}','${jsAttr(posId)}')">eliminar posición.</button>
            </div>` });
        }

        function guardarInvPlan(accId, posId, boton) {
            const motivo = document.getElementById('inv-plan-motivo')?.value.trim() || '';
            const objetivo = invEuros(document.getElementById('inv-plan-objetivo')?.value);
            const aportacion = invEuros(document.getElementById('inv-plan-aportacion')?.value);
            const cada = document.getElementById('inv-plan-cada')?.value || '';
            const salida = document.getElementById('inv-plan-salida')?.value.trim() || '';
            commitFinanceChange(() => {
                const p = (invCuenta(accId)?.posiciones || []).find(x => x.id === posId);
                if (!p) return false;
                const plan = { motivo, salida, ...(objetivo > 0 ? { objetivo } : {}), ...(aportacion > 0 && cada ? { aportacion, cada } : {}) };
                if (Object.values(plan).some(Boolean)) p.plan = plan; else delete p.plan;
            }, { boton, ok: () => { closeModal(); invPintarPrecios(); showToast('Plan guardado'); } });
        }

        function borrarInvOperacion(accId, posId, opId) {
            if (!confirm('¿Borrar esta operación?')) return;
            commitFinanceChange(() => {
                const p = (invCuenta(accId)?.posiciones || []).find(x => x.id === posId);
                if (!p) return false;
                p.operaciones = (p.operaciones || []).filter(o => o.id !== opId);
                invAplicarPrecios();
            }, { ok: () => openInvPosicion(accId, posId) });
        }

        function borrarInvPosicion(accId, posId) {
            if (!confirm('¿Eliminar esta posición con todas sus operaciones? No borra nada de tus movimientos.')) return;
            commitFinanceChange(() => {
                const acc = invCuenta(accId);
                if (!acc) return false;
                acc.posiciones = (acc.posiciones || []).filter(p => p.id !== posId);
                invAplicarPrecios();
            }, { ok: () => { closeModal(); invPintarPrecios(); } });
        }

        // ---- todo tu dinero (pestaña «cuentas.» de Finanzas) ----
        // Una sola vista con lo que tienes, sin repetir cifras: lo líquido (tus cuentas), lo apartado (emergencia,
        // vacaciones, reserva y cuentas a mano) y lo invertido, cada cuenta con su horizonte y su riesgo. Lo que está
        // «fuera del patrimonio» suma en el total de activos pero no en el patrimonio del objetivo.
        function finPatrimonioGrupos() {
            const ahorro = [
                [String(financeProfile.emergencyName || '').trim().toLowerCase() || 'fondo de emergencia', financeProfile.emergency, "openFinanceTargetEditor()"],
                ['reserva de vacaciones', financeProfile.vacation, null],
                ...(Number(financeProfile.estabilizacion?.saldo) > 0 ? [['reserva de estabilización', financeProfile.estabilizacion.saldo, null]] : []),
                ...(financeProfile.customAccounts || []).map(a => [String(a.name || 'cuenta').toLowerCase(), a.balance, null]),
            ].filter(([, v]) => Number(v) > 0).map(([nombre, v]) => ({ nombre, valor: invRedondo(v) }));
            const todasInv = (financeProfile.investmentAccounts || []).map(acc => {
                const valor = invRedondo(investmentAccountValue(acc)), aportado = invRedondo(investmentAccountInvested(acc));
                return { acc, valor, aportado, ganancia: invRedondo(valor - aportado), vivo: !!invValorConPosiciones(acc) };
            });
            const emergenciaCuentas = todasInv.filter(x => x.acc.esEmergencia);
            const inversiones = todasInv.filter(x => !x.acc.esEmergencia);
            const suma = l => invRedondo(l.reduce((s, x) => s + x.valor, 0));
            const liquido = saldoLiquido();
            return { liquido, ahorro, emergenciaCuentas, sumaAhorro: invRedondo(suma(ahorro) + suma(emergenciaCuentas)), inversiones, dentro: suma(inversiones.filter(x => x.acc.enPatrimonio !== false)), fuera: suma(inversiones.filter(x => x.acc.enPatrimonio === false)) };
        }

        function renderFinanzasPatrimonio() {
            const g = finPatrimonioGrupos();
            const total = invRedondo(g.liquido + g.sumaAhorro + g.dentro + g.fuera);
            const partes = [['líquido', g.liquido, 'liq'], ['apartado', g.sumaAhorro, 'aho'], ['invertido', g.dentro, 'inv'], ['fuera del patrimonio', g.fuera, 'fue']].filter(([, v]) => v > 0);
            if ([...g.emergenciaCuentas, ...g.inversiones].some(x => x.vivo)) setTimeout(() => invActualizarPrecios(), 0);
            if (typeof cargarCuentasConjuntas === 'function' && !cuentasConjuntasCargadas) setTimeout(() => cargarCuentasConjuntas(), 0);
            const conjLista = (typeof cuentasConjuntas !== 'undefined' ? cuentasConjuntas : []).filter(c => !c.archivada);
            const conjTotal = typeof saldoConjuntasTotal === 'function' ? saldoConjuntasTotal() : 0;
            const filaInv = x => `<button class="fin-cuenta fin-cuenta-inv" onclick="openFichaInversion('${jsAttr(x.acc.id)}')">
                        <span class="fin-cuenta-nombre">${escapeHtml(x.acc.name.toLowerCase())}.</span>
                        <span class="fin-cuenta-saldo">${financeMoney(x.valor)}<small class="${x.ganancia < 0 ? 'finance-negative' : ''}">${x.ganancia >= 0 ? '+' : '−'}${financeMoney(Math.abs(x.ganancia))}${x.aportado > 0 ? `, ${invPct(x.ganancia / x.aportado * 100)}` : ''}</small></span>
                    </button>`;
            return `<section class="fin-patrimonio" id="fin-patrimonio">
                <div class="fin-pat-cab">
                    <div><span>todo tu dinero.</span><b>${financeMoney(total)}</b></div>
                    ${g.fuera ? `<div><span>tu patrimonio.</span><b>${financeMoney(patrimonioOperativo())}</b><small>sin lo que has sacado de él.</small></div>` : ''}
                </div>
                ${total > 0 ? `<div class="fin-pat-reparto" role="img" aria-label="${escapeHtml(partes.map(([n, v]) => `${n} ${Math.round(v / total * 100)} %`).join(', '))}">${partes.map(([, v, c]) => `<i class="${c}" style="width:${(v / total * 100).toFixed(2)}%"></i>`).join('')}</div>
                <div class="fin-pat-leyenda">${partes.map(([n, v, c]) => `<span><i class="${c}"></i>${n} ${Math.round(v / total * 100)} %</span>`).join('')}</div>` : ''}
                <div class="fin-pat-grupo"><div class="fin-pat-grupo-cab"><h4>líquido.</h4><span>${financeMoney(g.liquido)}</span><button class="vista-icono-btn" aria-label="nueva cuenta" title="nueva cuenta" onclick="openNuevaCuentaProModal()"><i class='ico ico-mas' aria-hidden=true></i></button></div>${renderFinanceProCuentasFilas()}</div>
                ${conjLista.length ? `<div class="fin-pat-grupo"><div class="fin-pat-grupo-cab"><h4>conjuntas.</h4><span>${financeMoney(conjTotal)}</span><button class="vista-icono-btn" aria-label="nueva cuenta conjunta" title="nueva cuenta conjunta" onclick="openNuevaCuentaConjunta()"><i class='ico ico-mas' aria-hidden=true></i></button></div>
                    <div class="finance-panel fin-cuentas">${conjLista.map(c => {
                        const s = conjuntaSaldo(c), p = conjuntaMiParte(c);
                        const otros = (c.miembros || []).filter(m => m.user_id !== copiaUid).map(m => m.nombre).join(', ');
                        return `<button class="fin-cuenta fin-cuenta-inv" onclick="openCuentaConjunta('${jsAttr(c.id)}')">
                            <span class="fin-cuenta-nombre">${escapeHtml(c.nombre.toLowerCase())}.<small>${otros ? 'con ' + escapeHtml(otros) : 'cuenta compartida'}</small></span>
                            <span class="fin-cuenta-saldo">${financeMoney(p)}${Math.abs(p - s) >= 0.01 ? `<small>de ${financeMoney(s)}</small>` : ''}</span>
                        </button>`;
                    }).join('')}</div>
                </div>` : ''}
                <div class="fin-pat-grupo"><div class="fin-pat-grupo-cab"><h4>apartado.</h4><span>${financeMoney(g.sumaAhorro)}</span><button class="vista-icono-btn" aria-label="nueva cuenta remunerada de emergencia" title="nueva cuenta remunerada de emergencia" onclick="openAddInvestmentAccountModal(true)"><i class='ico ico-mas' aria-hidden=true></i></button></div>
                    ${g.ahorro.length || g.emergenciaCuentas.length ? `<div class="finance-panel fin-cuentas">${g.ahorro.map(x => `<button type="button" class="fin-cuenta fin-cuenta-simple fin-cuenta-edit" title="Editar saldo de ${escapeHtml(x.nombre)}" onclick="openMonthlyFinanceUpdate()"><span class="fin-cuenta-nombre">${escapeHtml(x.nombre)}.</span><span class="fin-cuenta-saldo">${financeMoney(x.valor)}</span></button>`).join('')}${g.emergenciaCuentas.map(filaInv).join('')}</div>` : '<div class="finance-empty-line">Sin dinero apartado.</div>'}
                </div>
                <div class="fin-pat-grupo"><div class="fin-pat-grupo-cab"><h4>invertido.</h4><span>${financeMoney(invRedondo(g.dentro + g.fuera))}</span><button class="vista-icono-btn" aria-label="nueva cuenta de inversión" title="nueva cuenta de inversión" onclick="openAddInvestmentAccountModal()"><i class='ico ico-mas' aria-hidden=true></i></button></div>
                    ${g.inversiones.length ? `<div class="finance-panel fin-cuentas">${g.inversiones.map(filaInv).join('')}</div>` : '<div class="finance-empty-line">Sin cuentas de inversión.</div>'}
                </div>
            </section>`;
        }

        function renderPatrimonioMovil() {
            const g = finPatrimonioGrupos();
            const total = invRedondo(g.liquido + g.sumaAhorro + g.dentro + g.fuera);
            const fila = (nombre, valor, extra, clic) => `<div class="m-fila ${clic ? 'm-fila-toque' : ''}" ${clic ? `role="button" tabindex="0" onclick="${clic}"` : ''}><div class="m-fila-cuerpo"><div class="m-fila-titulo">${escapeHtml(nombre)}.</div>${extra ? `<div class="m-fila-meta">${escapeHtml(extra)}</div>` : ''}</div><span class="m-fila-cifra">${financeMoney(valor)}</span></div>`;
            const filaInvMovil = x => fila(x.acc.name.toLowerCase(), x.valor, `${x.ganancia >= 0 ? '+' : '−'}${financeMoney(Math.abs(x.ganancia))}${invEtiquetas(x.acc) ? ', ' + invEtiquetas(x.acc) : ''}${x.vivo ? ', en directo' : ''}`, `openFichaInversion('${jsAttr(x.acc.id)}')`);
            if ([...g.emergenciaCuentas, ...g.inversiones].some(x => x.vivo)) setTimeout(() => invActualizarPrecios(), 0);
            return `<div id="m-patrimonio">
                <div class="m-bloque-cab"><div class="m-etiqueta">todo tu dinero.</div><span class="m-fila-meta">${financeMoney(total)}</span></div>
                <div class="m-lista">
                    ${financeProCuentas().map(k => fila((financePro.accounts[k]?.name || k).toLowerCase(), financeProAccountBalance(k), '', '')).join('')}
                    ${g.ahorro.map(x => fila(x.nombre, x.valor, 'apartado', '')).join('')}
                    ${g.emergenciaCuentas.map(filaInvMovil).join('')}
                    ${g.inversiones.map(filaInvMovil).join('')}
                </div>
            </div>`;
        }

        // ---- resumen fiscal anual (IRPF del ahorro en España: intereses + ventas por método FIFO) ----
        function invIrpfAhorro(base) {
            let resto = Math.max(0, Number(base) || 0), cuota = 0;
            const tramos = [[6000, 0.19], [44000, 0.21], [150000, 0.23], [100000, 0.27], [Infinity, 0.28]];
            for (const [ancho, tipo] of tramos) {
                if (resto <= 0) break;
                const trozo = Math.min(resto, ancho);
                cuota += trozo * tipo;
                resto -= trozo;
            }
            return invRedondo(cuota);
        }

        function invResumenFiscalDatos(anio) {
            const pref = String(anio || new Date().getFullYear());
            const cuentas = financeProfile.investmentAccounts || [];
            const interesesPorCuenta = [];
            let totBruto = 0, totRet = 0, totNeto = 0;
            cuentas.forEach(acc => {
                const lista = (acc.intereses || []).filter(i => String(i.fecha || '').startsWith(pref));
                if (!lista.length) return;
                const bruto = invRedondo(lista.reduce((s, i) => s + (Number(i.bruto) || 0), 0));
                const retencion = invRedondo(lista.reduce((s, i) => s + (Number(i.retencion) || 0), 0));
                const neto = invRedondo(lista.reduce((s, i) => s + (Number(i.neto) || 0), 0));
                totBruto = invRedondo(totBruto + bruto);
                totRet = invRedondo(totRet + retencion);
                totNeto = invRedondo(totNeto + neto);
                interesesPorCuenta.push({ cuenta: acc.name, n: lista.length, bruto, retencion, neto, sinRetencion: bruto > 0 && retencion === 0 });
            });
            const ventas = [];
            let totGanancia = 0;
            cuentas.forEach(acc => {
                (acc.posiciones || []).forEach(p => {
                    const ops = [...(p.operaciones || [])].sort((a, b) => String(a.fecha || '').localeCompare(String(b.fecha || '')));
                    const lotes = [];
                    ops.forEach(o => {
                        const q = Number(o.cantidad) || 0, pr = Number(o.precio) || 0, com = Number(o.comision) || 0;
                        if (!(q > 0)) return;
                        if (o.tipo !== 'venta') {
                            lotes.push({ q, unit: (q * pr + com) / q });
                        } else {
                            let porVender = q, adq = 0;
                            while (porVender > 1e-12 && lotes.length) {
                                const l = lotes[0];
                                const toma = Math.min(porVender, l.q);
                                adq += toma * l.unit;
                                l.q -= toma;
                                porVender -= toma;
                                if (l.q <= 1e-12) lotes.shift();
                            }
                            const trans = invRedondo(q * pr - com);
                            const adqR = invRedondo(adq);
                            const gan = invRedondo(trans - adqR);
                            if (String(o.fecha || '').startsWith(pref)) {
                                totGanancia = invRedondo(totGanancia + gan);
                                ventas.push({ cuenta: acc.name, activo: p.nombre || p.simbolo, simbolo: p.simbolo || '', fecha: o.fecha, cantidad: q, adquisicion: adqR, transmision: trans, ganancia: gan });
                            }
                        }
                    });
                });
            });
            const baseAhorro = invRedondo(Math.max(0, totBruto + totGanancia));
            const cuota = invIrpfAhorro(baseAhorro);
            const resultado = invRedondo(cuota - totRet);
            const anios = new Set([String(new Date().getFullYear())]);
            cuentas.forEach(a => {
                (a.intereses || []).forEach(i => { if (/^\d{4}/.test(i.fecha || '')) anios.add(i.fecha.slice(0, 4)); });
                (a.posiciones || []).forEach(p => (p.operaciones || []).forEach(o => { if (o.tipo === 'venta' && /^\d{4}/.test(o.fecha || '')) anios.add(o.fecha.slice(0, 4)); }));
            });
            return { anio: pref, anios: [...anios].sort().reverse(), interesesPorCuenta, totBruto, totRet, totNeto, ventas, totGanancia, baseAhorro, cuota, resultado };
        }

        function openResumenFiscal(anio) {
            const d = invResumenFiscalDatos(anio);
            const haySinRet = d.interesesPorCuenta.some(x => x.sinRetencion);
            showModal(`<div class="inv-ficha">
                <div class="inv-cab">
                    <div class="modal-title">resumen fiscal ${escapeHtml(d.anio)}.</div>
                    <div class="inv-cab-acciones">
                        <select class="inv-mes-sel" onchange="openResumenFiscal(this.value)" aria-label="Año fiscal">
                            ${d.anios.map(a => `<option value="${escapeHtml(a)}" ${a === d.anio ? 'selected' : ''}>${escapeHtml(a)}</option>`).join('')}
                        </select>
                        <button class="lt-icon-circle" title="Cerrar" onclick="closeModal()"><i class='ico ico-x' aria-hidden=true></i></button>
                    </div>
                </div>
                <div class="inv-cifras">
                    <div><span>intereses brutos.</span><b>${financeMoney(d.totBruto)}</b><small>${financeMoney(d.totRet)} retenidos.</small></div>
                    <div><span>ventas (fifo).</span><b class="${d.totGanancia < 0 ? 'finance-negative' : ''}">${d.totGanancia >= 0 ? '+' : '−'}${financeMoney(Math.abs(d.totGanancia))}</b><small>${d.ventas.length} ${d.ventas.length === 1 ? 'operación' : 'operaciones'}.</small></div>
                    <div><span>base del ahorro.</span><b>${financeMoney(d.baseAhorro)}</b><small>tramos irpf españa.</small></div>
                    <div><span>estimación irpf.</span><b>${d.resultado >= 0 ? '+' : '−'}${financeMoney(Math.abs(d.resultado))}</b><small>${d.resultado >= 0 ? 'a pagar tras retenciones.' : 'a devolver.'}</small></div>
                </div>
                ${haySinRet ? `<div class="inv-aviso">Alguna cuenta tiene intereses con 0,00 € de retención (habitual en brókeres con IBAN extranjero): conviene revisarlos en el borrador de la Renta.</div>` : ''}
                <section class="inv-bloque">
                    <div class="inv-bloque-cab"><h3>rendimientos del capital mobiliario (intereses).</h3></div>
                    ${d.interesesPorCuenta.length ? `<div class="inv-tabla-caja"><table class="inv-tabla">
                        <thead><tr><th>cuenta.</th><th>abonos.</th><th>bruto.</th><th>retención.</th><th>neto.</th></tr></thead>
                        <tbody>${d.interesesPorCuenta.map(x => `<tr><td><b>${escapeHtml(x.cuenta)}</b></td><td>${x.n}</td><td>${financeMoney(x.bruto)}</td><td>${financeMoney(x.retencion)}</td><td><b>${financeMoney(x.neto)}</b></td></tr>`).join('')}</tbody>
                    </table></div>` : '<div class="finance-empty-line">sin intereses registrados en este año.</div>'}
                </section>
                <section class="inv-bloque">
                    <div class="inv-bloque-cab"><h3>ganancias y pérdidas patrimoniales (fifo).</h3></div>
                    ${d.ventas.length ? `<div class="inv-tabla-caja"><table class="inv-tabla">
                        <thead><tr><th>fecha.</th><th>activo.</th><th>cuenta.</th><th>adquisición.</th><th>transmisión.</th><th>ganancia.</th></tr></thead>
                        <tbody>${d.ventas.map(v => `<tr><td>${invFechaCorta(v.fecha)}</td><td><b>${escapeHtml(v.activo)}</b></td><td>${escapeHtml(v.cuenta)}</td><td>${financeMoney(v.adquisicion)}</td><td>${financeMoney(v.transmision)}</td><td class="${v.ganancia < 0 ? 'finance-negative' : ''}"><b>${v.ganancia >= 0 ? '+' : '−'}${financeMoney(Math.abs(v.ganancia))}</b></td></tr>`).join('')}</tbody>
                    </table></div>` : '<div class="finance-empty-line">sin ventas registradas en este año.</div>'}
                </section>
                <p class="finance-modal-note" style="margin-top:8px">Cálculo orientativo con los tramos estatales del ahorro en España de 2026 (19 % a 28 %) y método FIFO. No es asesoramiento fiscal ni sustituye a los datos de la Agencia Tributaria.</p>
                <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
                    <button class="vista-btn" onclick="copiarResumenFiscalMd('${jsAttr(d.anio)}')">copiar resumen.</button>
                    <button class="vista-btn" onclick="exportarResumenFiscalCSV('${jsAttr(d.anio)}')">exportar csv.</button>
                </div>
            </div>`);
            if (typeof modoCapa === 'function') modoCapa('detalle');
        }

        async function copiarResumenFiscalMd(anio) {
            const d = invResumenFiscalDatos(anio);
            const lines = [
                `# Resumen fiscal ${d.anio} (Bitácora)`,
                '',
                `- Intereses brutos: ${financeMoney(d.totBruto)} (retención: ${financeMoney(d.totRet)}, neto: ${financeMoney(d.totNeto)})`,
                `- Ganancias/pérdidas patrimoniales (FIFO): ${financeMoney(d.totGanancia)}`,
                `- Base del ahorro estimada: ${financeMoney(d.baseAhorro)}`,
                `- Cuota orientativa IRPF ahorro: ${financeMoney(d.cuota)}`,
                `- Diferencia tras retenciones: ${financeMoney(d.resultado)} (${d.resultado >= 0 ? 'a ingresar' : 'a devolver'})`,
                '',
                '## Intereses por cuenta',
                ...(d.interesesPorCuenta.length ? d.interesesPorCuenta.map(x => `- ${x.cuenta}: bruto ${financeMoney(x.bruto)}, retención ${financeMoney(x.retencion)}, neto ${financeMoney(x.neto)}`) : ['- Sin intereses.']),
                '',
                '## Ventas (FIFO)',
                ...(d.ventas.length ? d.ventas.map(v => `- ${v.fecha}, ${v.activo} (${v.cuenta}): adquisición ${financeMoney(v.adquisicion)}, transmisión ${financeMoney(v.transmision)}, ganancia ${financeMoney(v.ganancia)}`) : ['- Sin ventas.'])
            ];
            try { await navigator.clipboard.writeText(lines.join('\n')); showToast('Resumen fiscal copiado'); }
            catch (_) { showToast('No se pudo copiar al portapapeles', true); }
        }

        function exportarResumenFiscalCSV(anio) {
            const d = invResumenFiscalDatos(anio);
            const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
            const filas = [['Tipo', 'Fecha/Año', 'Cuenta', 'Concepto/Activo', 'Bruto/Adquisicion', 'Retencion/Transmision', 'Neto/Ganancia']];
            d.interesesPorCuenta.forEach(x => filas.push(['Intereses', d.anio, x.cuenta, `${x.n} abonos`, x.bruto.toFixed(2), x.retencion.toFixed(2), x.neto.toFixed(2)]));
            d.ventas.forEach(v => filas.push(['Venta FIFO', v.fecha, v.cuenta, v.activo, v.adquisicion.toFixed(2), v.transmision.toFixed(2), v.ganancia.toFixed(2)]));
            const blob = new Blob(['\uFEFF' + filas.map(r => r.map(esc).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `resumen-fiscal-${d.anio}.csv`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        }
