        // ============================================================
        //  FINANZAS — pestaña «resumen.» (04-11): el mes de un vistazo en paneles pequeños. Todo sale de lo que ya
        //  calcula Finanzas (financeProMonthTotals, financeSerieDiaria, financeRitmoDatos, las cuentas de inversión y
        //  el objetivo de patrimonio); aquí solo se compone.
        // ============================================================
        const FIN_RES_MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
        const FIN_RES_FLECHA = { sube: '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M5 1.5 9 8H1z"/></svg>', baja: '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M5 8.5 1 2h8z"/></svg>' };

        function finResMes(desplazamiento) {
            const d = new Date();
            d.setDate(1);
            d.setMonth(d.getMonth() + (desplazamiento || 0));
            return { clave: financeMonthKey(d), nombre: FIN_RES_MESES[d.getMonth()] };
        }

        function finResSueldoPrevisto(mes) {
            try { return Number(presupuestoPlanDe(mes).plan?.salary) || 0; } catch (e) { return 0; }
        }

        // Lo que falta del sueldo: el presupuestado menos lo que ya ha entrado este mes como sueldo (categoría Sueldo o
        // concepto de nómina). Otros ingresos (un Bizum, una devolución) no lo descuentan.
        function finResSueldoPorEntrar(mes) {
            const previsto = finResSueldoPrevisto(mes);
            if (!previsto) return 0;
            const esSueldo = t => /sueldo|n[oó]mina|salario/i.test(financeProCategoryById(t.category)?.name || '') || /n[oó]mina|salario/i.test(t.note || '');
            const cobrado = financePro.transactions.filter(t => t.type === 'income' && t.date?.startsWith(mes) && !financeProNeutro(t) && esSueldo(t)).reduce((s, t) => s + (Number(t.amount) || 0), 0);
            return Math.max(0, previsto - cobrado);
        }

        function finResPct(v) {
            return `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1).replace('.', ',')} %`;
        }

        function finResVariacion(pct) {
            if (pct === null || !isFinite(pct)) return '<span class="fin-res-var neutra">sin datos</span>';
            const clase = Math.abs(pct) < 0.05 ? 'neutra' : pct > 0 ? 'sube' : 'baja';
            return `<span class="fin-res-var ${clase}">${clase === 'neutra' ? '' : FIN_RES_FLECHA[clase]}${finResPct(pct)}</span>`;
        }

        // Saldo de una cuenta hace n días: el de hoy menos lo que ha movido desde entonces (misma regla que financeProSaldos)
        function finResSaldoHace(cuenta, dias) {
            const desde = isoLocal(new Date(Date.now() - dias * 864e5));
            let saldo = financeProAccountBalance(cuenta);
            financePro.transactions.forEach(t => {
                if (!t.date || t.date <= desde || !financeProCuentaEnSaldo(t)) return;
                const imp = Number(t.amount) || 0;
                if (t.type === 'transfer') {
                    if (t.account === cuenta) saldo += imp;
                    if (t.transferTo === cuenta) saldo -= imp;
                } else if (t.account === cuenta) saldo -= (t.type === 'income' ? 1 : -1) * imp;
            });
            return saldo;
        }

        function finResActivos() {
            const filas = financeProCuentas().map(k => {
                const ahora = financeProAccountBalance(k), antes = finResSaldoHace(k, 30);
                // Con una base pequeña o negativa el porcentaje no dice nada (de −3,30 € a 37,85 € salía +1.247 %): se da el
                // cambio en euros.
                const util = antes >= 50;
                return { nombre: financePro.accounts[k]?.name || k, valor: ahora, pct: util ? (ahora - antes) / antes * 100 : null, cambio: util ? null : ahora - antes, nota: '30 días' };
            });
            (financeProfile.investmentAccounts || []).forEach(a => {
                const conValor = (a.contributions || []).filter(c => c.value !== undefined && c.value !== null && c.value !== '').sort((x, y) => x.month.localeCompare(y.month));
                const valor = investmentAccountValue(a);
                const aportado = (a.contributions || []).reduce((s, c) => s + (Number(c.amount) || 0), 0);
                const prev = conValor.length > 1 ? Number(conValor[conValor.length - 2].value) || 0 : null;
                const pct = aportado > 0 ? (valor - aportado) / aportado * 100 : (prev ? (valor - prev) / prev * 100 : null);
                filas.push({ nombre: a.name || 'inversión', valor, pct, nota: aportado > 0 ? 'rentabilidad' : 'último mes', ficha: a.id });
            });
            if (!(financeProfile.investmentAccounts || []).length && Number(financeProfile.invested || 0)) filas.push({ nombre: 'inversión', valor: Number(financeProfile.invested), pct: null, nota: '' });
            const emergencia = Number(financeProfile.emergency || 0);
            if (emergencia) {
                const hist = [...(financeProfile.history || [])].filter(h => h.month < financeMonthKey() && Number(h.emergency)).sort((a, b) => b.month.localeCompare(a.month));
                const prev = hist[0] ? Number(hist[0].emergency) : null;
                filas.push({ nombre: String(financeProfile.emergencyName || '').trim().toLowerCase() || 'fondo de emergencia', valor: emergencia, pct: prev ? (emergencia - prev) / prev * 100 : null, nota: 'último mes' });
            }
            return filas;
        }

        // Patrimonio a fin de cada mes, con inversión y emergencia, y la tendencia de los últimos seis meses
        function finResCaminoObjetivo() {
            const serie = financeSerieDiaria(12, true);
            const porMes = {};
            serie.forEach(p => { porMes[p.f.slice(0, 7)] = p.v; });
            const meses = Object.keys(porMes).sort();
            const puntos = meses.map(m => ({ m, v: porMes[m] }));
            const actual = puntos.length ? puntos[puntos.length - 1].v : patrimonioOperativo();
            const base = puntos.length > 6 ? puntos[puntos.length - 7] : puntos[0];
            const n = base ? puntos.length - 1 - puntos.indexOf(base) : 0;
            const ritmo = n > 0 ? (actual - base.v) / n : 0;
            const objetivo = financeTargetTotal();
            let mesesHasta = null;
            if (objetivo > actual && ritmo > 0) mesesHasta = Math.ceil((objetivo - actual) / ritmo);
            return { puntos, actual, ritmo, objetivo, mesesHasta, conseguido: objetivo > 0 && actual >= objetivo };
        }

        function finResGraficaObjetivo(c) {
            if (c.puntos.length < 2) return '<p class="fin-res-vacio">La previsión aparece en cuanto haya un par de meses de movimientos.</p>';
            const proy = [];
            const horizonte = c.mesesHasta ? Math.min(c.mesesHasta, 36) : 12;
            for (let i = 1; i <= horizonte; i++) proy.push(c.actual + c.ritmo * i);
            const todos = c.puntos.map(p => p.v).concat(proy, c.objetivo > 0 ? [c.objetivo] : []);
            let min = Math.min(...todos), max = Math.max(...todos);
            const hueco = (max - min) * 0.12 || Math.abs(max) * 0.1 || 100;
            min -= hueco; max += hueco;
            const total = c.puntos.length - 1 + proy.length;
            const W = 600, H = 200;
            const x = i => i / total * W, y = v => H - (v - min) / (max - min) * H;
            const real = c.puntos.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
            const i0 = c.puntos.length - 1;
            const prevision = [`M${x(i0).toFixed(1)},${y(c.actual).toFixed(1)}`].concat(proy.map((v, k) => `L${x(i0 + k + 1).toFixed(1)},${y(v).toFixed(1)}`)).join(' ');
            const area = `${real} L${x(i0).toFixed(1)},${H} L0,${H} Z`;
            const yObj = c.objetivo > 0 ? y(c.objetivo) : null;
            const llegada = c.mesesHasta && c.mesesHasta <= 36 ? { x: x(i0 + c.mesesHasta) / W * 100, y: yObj / H * 100 } : null;
            const fecha = c.mesesHasta ? (() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + c.mesesHasta); return `${FIN_RES_MESES[d.getMonth()]} ${d.getFullYear()}`; })() : '';
            const etiquetas = [c.puntos[0].m, c.puntos[i0].m].map(m => FIN_RES_MESES[Number(m.slice(5)) - 1].slice(0, 3) + '.');
            return `<div class="fin-res-graf">
                <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Patrimonio de los últimos meses y su previsión${fecha ? `, llegarías al objetivo en ${fecha}` : ''}.">
                    <path class="area" d="${area}"/>
                    ${yObj !== null ? `<line class="objetivo" x1="0" x2="${W}" y1="${yObj.toFixed(1)}" y2="${yObj.toFixed(1)}"/>` : ''}
                    <line class="hoy" x1="${x(i0).toFixed(1)}" x2="${x(i0).toFixed(1)}" y1="0" y2="${H}"/>
                    <path class="real" d="${real}"/>
                    <path class="prevision" d="${prevision}"/>
                </svg>
                ${yObj !== null ? `<span class="fin-res-graf-obj" style="top:${(yObj / H * 100).toFixed(1)}%">objetivo ${financeMoney(c.objetivo)}</span>` : ''}
                ${llegada ? `<span class="fin-res-graf-punto" style="left:${llegada.x.toFixed(1)}%;top:${llegada.y.toFixed(1)}%"></span><span class="fin-res-graf-fecha" style="left:${llegada.x.toFixed(1)}%;top:${llegada.y.toFixed(1)}%">${fecha}</span>` : ''}
                <span class="fin-res-graf-hoy" style="left:${(x(i0) / W * 100).toFixed(1)}%">hoy</span>
            </div>
            <div class="fin-res-ejes"><span>${etiquetas[0]}</span><span>${etiquetas[1]}</span><span>${c.mesesHasta && c.mesesHasta <= 36 ? fecha : `dentro de ${horizonte} meses`}</span></div>`;
        }

        function finResBarras(entra, sale, previsto, falta) {
            falta = falta || 0;
            const max = Math.max(entra + falta, sale, previsto, 1);
            return `<div class="fin-res-barras">
                <div class="fin-res-barra"><span class="fin-res-barra-nombre">entra.</span><span class="fin-res-barra-pista"><i class="entra" style="width:${(entra / max * 100).toFixed(1)}%"></i>${falta ? `<i class="falta" style="width:${(falta / max * 100).toFixed(1)}%"></i>` : ''}</span><b>${financeMoney(entra)}</b></div>
                <div class="fin-res-barra"><span class="fin-res-barra-nombre">sale.</span><span class="fin-res-barra-pista"><i class="sale" style="width:${(sale / max * 100).toFixed(1)}%"></i></span><b>${financeMoney(sale)}</b></div>
            </div>`;
        }

        function finResPanelMes(titulo, mes, conSueldo) {
            const { income, expense } = financeProMonthTotals(mes.clave);
            const sueldo = conSueldo ? finResSueldoPrevisto(mes.clave) : 0;
            const falta = conSueldo ? finResSueldoPorEntrar(mes.clave) : 0;
            const neto = income - expense;
            return `<section class="finance-panel fin-res-panel">
                <div class="fin-res-cab"><h3>${titulo}</h3><span class="fin-res-sub">${mes.nombre}.</span></div>
                <div class="fin-res-cifra ${neto > 0 ? 'finance-positive' : neto < 0 ? 'finance-negative' : ''}">${neto >= 0 ? '+' : '−'}${financeMoney(Math.abs(neto))}</div>
                <div class="fin-res-nota">${neto >= 0 ? 'te queda' : 'has gastado más de lo que ha entrado'}${falta ? `, y aún falta por entrar ${financeMoney(falta)} del sueldo previsto` : ''}.</div>
                ${finResBarras(income, expense, sueldo, falta)}
                ${conSueldo && sueldo ? `<div class="fin-res-pie"><span>sueldo previsto.</span><b>${financeMoney(sueldo)}</b></div>` : ''}
            </section>`;
        }

        // Tasa de un mes: (ingresos − gastos) / ingresos, con las reglas de financeProMonthTotals (sin traspasos, ahorros,
        // ajustes ni inversión). null si no entró nada.
        function finResTasaAhorro(clave) {
            const { income, expense } = financeProMonthTotals(clave);
            return income > 0 ? (income - expense) / income * 100 : null;
        }

        // La del mes en curso no dice nada hasta cobrar el sueldo: la cifra es la del mes anterior, ya cerrado, y debajo
        // cada mes desde el primero con movimientos en Bitácora.
        function finResHistoricoAhorro() {
            const actual = financeMonthKey();
            const primero = financePro.transactions.reduce((min, t) => {
                const m = typeof t.date === 'string' ? t.date.slice(0, 7) : '';
                return /^\d{4}-\d{2}$/.test(m) && m < min ? m : min;
            }, actual);
            const meses = [];
            const d = new Date(Number(primero.slice(0, 4)), Number(primero.slice(5)) - 1, 1);
            while (financeMonthKey(d) < actual) {
                const clave = financeMonthKey(d);
                meses.push({ clave, nombre: FIN_RES_MESES[d.getMonth()], anio: d.getFullYear(), tasa: finResTasaAhorro(clave) });
                d.setMonth(d.getMonth() + 1);
            }
            return meses;
        }

        function finResFilaAhorro(x, conAnio, enCurso) {
            const ancho = x.tasa === null ? 0 : Math.max(2, Math.min(100, Math.abs(x.tasa)));
            return `<div class="fin-res-ahorro-fila${enCurso ? ' en-curso' : ''}${x.tasa !== null && x.tasa < 0 ? ' negativa' : ''}">
                <span class="fin-res-ahorro-mes">${x.nombre}${conAnio ? ` ${x.anio}` : ''}${enCurso ? ', en curso' : ''}.</span>
                <span class="fin-res-barra-pista"><i style="width:${ancho.toFixed(1)}%"></i></span>
                <b>${x.tasa === null ? 'sin ingresos' : finResPct(x.tasa).replace('+', '')}</b>
            </div>`;
        }

        function finResPanelAhorro() {
            const meses = finResHistoricoAhorro();
            const anterior = meses.length ? meses[meses.length - 1] : null;
            const conTasa = meses.filter(x => x.tasa !== null);
            const media = conTasa.length > 1 ? conTasa.reduce((s, x) => s + x.tasa, 0) / conTasa.length : null;
            const conAnio = meses.length && meses[0].anio !== new Date().getFullYear();
            const hoy = new Date();
            const enCurso = { nombre: FIN_RES_MESES[hoy.getMonth()], anio: hoy.getFullYear(), tasa: finResTasaAhorro(financeMonthKey()) };
            const desde = meses.length ? `${meses[0].nombre}${conAnio ? ` de ${meses[0].anio}` : ''}` : '';
            return `<section class="finance-panel fin-res-panel">
                <div class="fin-res-cab"><h3>tasa de ahorro.</h3><span class="fin-res-sub">${anterior ? `${anterior.nombre}.` : 'de lo que entra.'}</span></div>
                <div class="fin-res-cifra ${anterior?.tasa < 0 ? 'finance-negative' : ''}">${!anterior ? 'sin datos' : anterior.tasa === null ? 'sin ingresos' : finResPct(anterior.tasa).replace('+', '')}</div>
                <div class="fin-res-nota">${!anterior ? 'Aparece al cerrar el primer mes con movimientos.' : `de lo que entró en ${anterior.nombre}, el último mes cerrado${media === null ? '' : `, frente a un ${finResPct(media).replace('+', '')} de media desde ${desde}`}.`}</div>
                <div class="fin-res-ahorro">
                    ${meses.slice().reverse().map(x => finResFilaAhorro(x, conAnio, false)).join('')}
                    ${finResFilaAhorro(enCurso, conAnio, true)}
                </div>
            </section>`;
        }

        function finResPanelObjetivo() {
            const c = finResCaminoObjetivo();
            let frase;
            if (!c.objetivo) frase = `Tu patrimonio es de ${financeMoney(c.actual)}. Ponte un objetivo para ver cuándo llegas.`;
            else if (c.conseguido) frase = `Objetivo conseguido: tienes ${financeMoney(c.actual)} de ${financeMoney(c.objetivo)}.`;
            else if (c.ritmo <= 0) frase = `A este ritmo no llegas: en los últimos meses tu patrimonio ${c.ritmo < 0 ? 'baja' : 'no crece'}. Te faltan ${financeMoney(c.objetivo - c.actual)}.`;
            else frase = `Al ritmo de los últimos meses (${financeMoney(c.ritmo)} al mes) llegarías en ${c.mesesHasta} ${c.mesesHasta === 1 ? 'mes' : 'meses'}. Te faltan ${financeMoney(c.objetivo - c.actual)}.`;
            return `<section class="finance-panel fin-res-panel fin-res-ancho">
                <div class="fin-res-cab"><h3>camino al objetivo.</h3><button class="vista-btn" onclick="openFinanceTargetEditor()">${c.objetivo ? 'cambiar objetivo.' : 'poner objetivo.'}</button></div>
                <div class="fin-res-nota">${frase}</div>
                ${finResGraficaObjetivo(c)}
            </section>`;
        }

        function finResRentabilidades() {
            const anio = String(new Date().getFullYear());
            const mesAct = financeMonthKey();
            const items = [];
            (financeProfile.investmentAccounts || []).forEach(acc => {
                const pos = (acc.posiciones || []).filter(p => (p.operaciones || []).length);
                if (pos.length && typeof invPosicionDatos === 'function') {
                    pos.forEach(p => {
                        const d = invPosicionDatos(p);
                        const valor = d.valor === null ? d.coste : d.valor;
                        const gan = d.ganancia === null ? 0 : d.ganancia;
                        items.push({
                            nombre: (p.nombre || p.simbolo || acc.name).toLowerCase(),
                            sub: acc.name.toLowerCase(),
                            valor, ganancia: gan,
                            pctMes: d.precio?.cambio24h != null ? d.precio.cambio24h : d.pct,
                            pctAnio: d.pct,
                            pctAll: d.pct,
                            ficha: acc.id,
                            meses: []
                        });
                    });
                    return;
                }
                const d = typeof invDatos === 'function' ? invDatos(acc) : null;
                const valor = investmentAccountValue(acc);
                const aportado = investmentAccountInvested(acc);
                const gan = finRedondo(valor - aportado);
                const pctAll = aportado > 0 ? (gan / aportado) * 100 : null;
                let pctMes = null, pctAnio = pctAll;
                if (d && d.meses.length) {
                    const ultimoMes = [...d.meses].reverse().find(m => m.rent !== null);
                    if (ultimoMes) pctMes = ultimoMes.rent;
                    const delAnio = d.meses.filter(m => m.c.month.startsWith(anio) && m.rent !== null);
                    if (delAnio.length) pctAnio = (delAnio.reduce((acc2, m) => acc2 * (1 + m.rent / 100), 1) - 1) * 100;
                }
                if (pctMes === null && (acc.intereses || []).length) {
                    const intMes = (acc.intereses || []).filter(i => String(i.fecha || '').startsWith(mesAct)).reduce((s, i) => s + (Number(i.neto) || 0), 0);
                    if (intMes > 0 && aportado > 0) pctMes = (intMes / aportado) * 100;
                }
                if (pctMes === null) pctMes = pctAll;
                items.push({
                    nombre: (acc.name || 'inversión').toLowerCase(),
                    sub: acc.esEmergencia ? 'emergencia' : 'inversión',
                    valor, ganancia: gan, pctMes, pctAnio, pctAll,
                    ficha: acc.id,
                    meses: d ? d.meses.map(m => ({ mes: m.c.month, valor: m.value, ganancia: m.ganancia, rent: m.rent })) : []
                });
            });
            return items;
        }

        function finResFmtPct(v) {
            if (v === null || v === undefined || !isFinite(v)) return '—';
            return `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2).replace('.', ',')} %`;
        }

        function finResPanelActivos() {
            const filas = finResActivos();
            const rents = finResRentabilidades();
            const liquidas = filas.filter(f => !f.ficha);
            const total = filas.reduce((s, f) => s + f.valor, 0);
            return `<section class="finance-panel fin-res-panel">
                <div class="fin-res-cab"><h3>tus activos.</h3>${rents.length ? `<button class="vista-btn" onclick="openRentabilidadesHistorico()">histórico.</button>` : '<span class="fin-res-sub">en directo.</span>'}</div>
                ${rents.length ? `<div class="fin-res-nota" style="margin-bottom:8px">rentabilidad del mes y entre paréntesis la acumulada del año.</div>
                <div class="fin-res-activos">${rents.map(r => {
                    const sinDatos = r.pctMes === null && r.pctAnio === null;
                    const varHtml = sinDatos
                        ? `<span class="fin-res-var" style="color:var(--text-muted);font-weight:500">sin datos</span>`
                        : `<span class="fin-res-var ${r.pctMes === null ? '' : r.pctMes < 0 ? 'baja' : 'sube'}">${finResFmtPct(r.pctMes)}${r.pctAnio !== null ? ` <small>(${finResFmtPct(r.pctAnio)})</small>` : ''}</span>`;
                    return `
                    <div class="fin-res-activo con-ficha fin-res-activo-rent" role="button" tabindex="0" title="Abrir ficha de ${escapeHtml(r.nombre)}" onclick="openFichaInversion('${jsAttr(r.ficha)}')" onkeydown="if(event.key==='Enter'){event.preventDefault();this.click()}">
                        <span class="fin-res-activo-nombre">${escapeHtml(r.nombre)}.</span>
                        <div class="fin-res-activo-der">
                            <b>${financeMoney(r.valor)}</b>
                            ${varHtml}
                        </div>
                    </div>`;
                }).join('')}
                </div>` : ''}
                ${liquidas.length ? `<div class="fin-res-activos" style="${rents.length ? 'margin-top:10px;padding-top:10px;border-top:1px solid var(--border-subtle)' : ''}">${liquidas.map(f => `
                    <div class="fin-res-activo"><span class="fin-res-activo-nombre">${escapeHtml(f.nombre.toLowerCase())}.</span><b>${financeMoney(f.valor)}</b>${f.pct === null && f.cambio != null && Math.abs(f.cambio) >= 0.5 ? `<span class="fin-res-var ${f.cambio < 0 ? 'baja' : 'sube'}">${f.cambio >= 0 ? '+' : '−'}${financeMoney(Math.abs(f.cambio))}</span>` : finResVariacion(f.pct)}</div>`).join('')}
                </div>` : ''}
                <div class="fin-res-pie"><span>total.</span><b>${financeMoney(total)}</b></div>
            </section>`;
        }

        function openRentabilidadesHistorico() {
            const rents = finResRentabilidades();
            const totVal = finRedondo(rents.reduce((s, r) => s + r.valor, 0));
            const totGan = finRedondo(rents.reduce((s, r) => s + r.ganancia, 0));
            const totCoste = finRedondo(totVal - totGan);
            const pctAllTotal = totCoste > 0 ? (totGan / totCoste) * 100 : null;
            const porMes = {};
            rents.forEach(r => (r.meses || []).forEach(m => {
                if (!porMes[m.mes]) porMes[m.mes] = [];
                porMes[m.mes].push({ nombre: r.nombre, valor: m.valor, ganancia: m.ganancia, rent: m.rent });
            }));
            const meses = Object.keys(porMes).sort().reverse();
            showModal(`<div class="inv-ficha">
                <div class="inv-cab">
                    <div class="modal-title">rentabilidades (all time).</div>
                    <button class="lt-icon-circle" title="Cerrar" onclick="closeModal()"><i class='ico ico-x' aria-hidden=true></i></button>
                </div>
                <div class="inv-cifras">
                    <div><span>valor actual.</span><b>${financeMoney(totVal)}</b></div>
                    <div><span>ganancia total.</span><b class="${totGan < 0 ? 'finance-negative' : ''}">${totGan >= 0 ? '+' : '−'}${financeMoney(Math.abs(totGan))}</b></div>
                    <div><span>rentabilidad global.</span><b class="${pctAllTotal !== null && pctAllTotal < 0 ? 'finance-negative' : ''}">${finResFmtPct(pctAllTotal)}</b></div>
                </div>
                <section class="inv-bloque">
                    <div class="inv-bloque-cab"><h3>resumen por activo.</h3></div>
                    ${rents.length ? `<div class="inv-tabla-caja"><table class="inv-tabla">
                        <thead><tr><th>activo.</th><th>valor.</th><th>mes.</th><th>año.</th><th>all time.</th><th>ganancia.</th></tr></thead>
                        <tbody>${rents.map(r => `<tr onclick="openFichaInversion('${jsAttr(r.ficha)}')" style="cursor:pointer">
                            <td><b>${escapeHtml(r.nombre)}.</b><small>${escapeHtml(r.sub)}</small></td>
                            <td><b>${financeMoney(r.valor)}</b></td>
                            <td class="${r.pctMes !== null && r.pctMes < 0 ? 'finance-negative' : ''}">${finResFmtPct(r.pctMes)}</td>
                            <td class="${r.pctAnio !== null && r.pctAnio < 0 ? 'finance-negative' : ''}">${finResFmtPct(r.pctAnio)}</td>
                            <td class="${r.pctAll !== null && r.pctAll < 0 ? 'finance-negative' : ''}"><b>${finResFmtPct(r.pctAll)}</b></td>
                            <td class="${r.ganancia < 0 ? 'finance-negative' : ''}">${r.ganancia >= 0 ? '+' : '−'}${financeMoney(Math.abs(r.ganancia))}</td>
                        </tr>`).join('')}</tbody>
                    </table></div>` : '<div class="finance-empty-line">Todavía no tienes activos con rentabilidad registrados.</div>'}
                </section>
                ${meses.length ? `<section class="inv-bloque">
                    <div class="inv-bloque-cab"><h3>registro mensual.</h3><span class="inv-sub">${meses.length} ${meses.length === 1 ? 'mes' : 'meses'}.</span></div>
                    <div class="inv-tabla-caja"><table class="inv-tabla">
                        <thead><tr><th>mes.</th><th>activo.</th><th>valor.</th><th>ganancia.</th><th>mes.</th></tr></thead>
                        <tbody>${meses.flatMap(mk => porMes[mk].map(x => `<tr>
                            <td>${escapeHtml(financeMonthLabel(mk).toLowerCase())}</td>
                            <td>${escapeHtml(x.nombre)}.</td>
                            <td>${x.valor === null ? '—' : financeMoney(x.valor)}</td>
                            <td class="${x.ganancia < 0 ? 'finance-negative' : ''}">${x.ganancia === null ? '—' : `${x.ganancia >= 0 ? '+' : '−'}${financeMoney(Math.abs(x.ganancia))}`}</td>
                            <td class="${x.rent !== null && x.rent < 0 ? 'finance-negative' : ''}">${finResFmtPct(x.rent)}</td>
                        </tr>`)).join('')}</tbody>
                    </table></div>
                </section>` : ''}
            </div>`);
            if (typeof modoCapa === 'function') modoCapa('detalle');
        }

        function finResPanelSuscripciones() {
            const hoy = new Date(), dia = hoy.getDate();
            const lista = entries.filter(e => (e.type === 'subscription' || e.type === 'fixed_expense') && e.active !== false && Number(e.amount) > 0
                && (e.type !== 'subscription' || typeof suscripcionVigente !== 'function' || suscripcionVigente(e, todayISO())))
                .map(e => {
                    const d = Number(e.renewalDay) || 1;
                    return { e, d, faltan: d >= dia ? d - dia : d + new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).getDate() - dia };
                })
                .sort((a, b) => a.faltan - b.faltan);
            const mes = lista.reduce((s, x) => s + Number(x.e.amount), 0);
            if (lista.length) suscripcionesPedirLogos();
            return `<section class="finance-panel fin-res-panel fin-res-ancho">
                <div class="fin-res-cab"><h3>suscripciones y fijos.</h3><span class="fin-res-sub">${financeMoney(mes)} al mes, ${financeMoney(mes * 12)} al año.</span></div>
                ${lista.length ? `<div class="fin-res-subs">${lista.map(x => `
                    <div class="fin-res-sub-tesela ${x.faltan <= 3 ? 'pronto' : ''}" role="button" tabindex="0" title="Gestionar ${escapeHtml(x.e.title || '')}" onclick="openGestorSuscripciones()" onkeydown="if(event.key==='Enter'){event.preventDefault();this.click()}">
                        ${logoSuscripcionHtml(x.e, 'fin-res-inicial')}
                        <span class="fin-res-sub-nombre">${escapeHtml(x.e.title || 'sin nombre')}</span>
                        <b>${financeMoney(Number(x.e.amount))}</b>
                        <span class="fin-res-sub-dia">${x.faltan === 0 ? 'hoy.' : x.faltan === 1 ? 'mañana.' : `día ${x.d}, en ${x.faltan} días.`}</span>
                    </div>`).join('')}</div>` : '<p class="fin-res-vacio">No tienes suscripciones ni gastos fijos activos.</p>'}
                <div class="fin-res-pie"><button class="vista-btn" onclick="openGestorSuscripciones()">gestionar suscripciones.</button></div>
            </section>`;
        }

        // Fin de mes: saldo de hoy, menos los fijos que quedan, menos el gasto normal que falta (ritmo), más el sueldo por entrar
        function finResPanelPrevision() {
            const hoy = new Date(), dia = hoy.getDate(), mes = financeMonthKey();
            const saldo = saldoLiquido();
            const diasMes = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).getDate();
            // 3.2: los fijos que el banco aún no ha cobrado este mes (hasta que llega el cargo no están en el saldo).
            const fijos = suscripcionesPorCobrarMes();
            let variable = 0;
            try { const r = financeRitmoDatos(); if (r.suficiente) variable = Math.max(0, r.proyeccion - r.llevas); } catch (e) { /* sin ritmo: solo los fijos */ }
            const porEntrar = finResSueldoPorEntrar(mes);
            const fin = saldo - fijos - variable + porEntrar;
            const gastos = [1, 2, 3].map(i => financeProMonthTotals(finResMes(-i).clave).expense).filter(v => v > 0);
            const medio = gastos.length ? gastos.reduce((s, v) => s + v, 0) / gastos.length : 0;
            const colchon = medio ? (saldo + fondoEmergenciaTotal()) / medio : null;
            const cats = {};
            financePro.transactions.forEach(t => { if (t.type === 'expense' && t.date?.startsWith(mes) && !financeProNeutro(t)) cats[t.category || ''] = (cats[t.category || ''] || 0) + (Number(t.amount) || 0); });
            const top = Object.entries(cats).sort((a, b) => b[1] - a[1])[0];
            return `<section class="finance-panel fin-res-panel">
                <div class="fin-res-cab"><h3>fin de mes.</h3><span class="fin-res-sub">previsión.</span></div>
                <div class="fin-res-cifra ${fin < 0 ? 'finance-negative' : ''}">${financeMoney(fin)}</div>
                <div class="fin-res-nota">en tus cuentas el día ${new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).getDate()}, contando fijos${variable ? ', tu gasto normal' : ''}${porEntrar ? ' y el sueldo por entrar' : ''}.</div>
                <div class="fin-res-lineas">
                    <div><span>fijos que quedan.</span><b>${financeMoney(fijos)}</b></div>
                    ${variable ? `<div><span>gasto normal hasta fin de mes.</span><b>${financeMoney(variable)}</b></div>` : ''}
                    ${porEntrar ? `<div><span>sueldo por entrar.</span><b>${financeMoney(porEntrar)}</b></div>` : ''}
                    ${colchon !== null ? `<div><span>colchón.</span><b>${colchon.toFixed(1).replace('.', ',')} meses</b></div>` : ''}
                    ${top ? `<div><span>donde más gastas.</span><b>${escapeHtml((financeProCategoryById(top[0])?.name || 'sin categoría').toLowerCase())}</b></div>` : ''}
                </div>
            </section>`;
        }

        function renderFinanzasResumen() {
            return `<div class="fin-res">
                ${finResPanelMes('este mes.', finResMes(0), true)}
                ${finResPanelMes('mes anterior.', finResMes(-1), false)}
                ${finResPanelAhorro()}
                ${finResPanelActivos()}
                ${finResPanelObjetivo()}
                ${finResPanelSuscripciones()}
                ${finResPanelPrevision()}
            </div>`;
        }
