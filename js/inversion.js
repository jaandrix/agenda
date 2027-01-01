        // ============================================================
        //  FICHA DE UNA CUENTA DE INVERSIÓN (04-11): el mes que toca (hereda lo del mes anterior y solo se guarda al
        //  pulsar «guardar.»), las rentabilidades, la proyección si mantienes el ritmo (y con 50 € más al mes) y el
        //  histórico. Los datos son los de siempre (financeProfile.investmentAccounts[].contributions: month, amount,
        //  value); el correo mensual del banco añade «correo» por el conector (op inversion) y nunca pisa lo guardado.
        // ============================================================
        let invFichaCuenta = null;
        let invFichaMes = null;
        let invAjustesAbiertos = false;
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
                    if (c.guardado || c.deLibro || !c.correo || (!c.desdeCorreo && !sinValor)) return;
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

        // Qué clase de cuenta es, que decide lo que tiene sentido enseñar (29-12): bitcoin salía con una línea suave al 6 %
        // durante 25 años, como si fuera un plazo fijo. «volatil»: criptomonedas o acciones sueltas pesan un 30 % o más, o el
        // riesgo es alto; nada de previsiones, solo dónde estás y qué pasaría si el precio se mueve. «remunerada»: rinde
        // intereses. «fondo»: lo diversificado, lo único que se proyecta, y siempre como un margen, no como una línea.
        function invCaracter(acc) {
            const pos = (acc.posiciones || []).filter(p => (p.operaciones || []).length);
            if (pos.length) {
                const peso = l => l.reduce((s, p) => { const d = invPosicionDatos(p); return s + (d.valor === null ? d.coste : d.valor); }, 0);
                const total = peso(pos);
                if (total > 0 && peso(pos.filter(p => p.tipo === 'cripto' || p.tipo === 'accion')) / total >= .3) return 'volatil';
            }
            if (acc.esEmergencia || (Number(acc.tae) > 0 && !pos.length)) return 'remunerada';
            return acc.riesgo === 'alto' ? 'volatil' : 'fondo';
        }
        // El riesgo que se enseña: con criptomonedas o acciones sueltas es alto, diga lo que diga el ajuste.
        function invRiesgo(acc) { return (acc.posiciones || []).length && invCaracter(acc) === 'volatil' ? 'alto' : acc.riesgo; }

        function invSigno(v, texto) { return `${v > 0.004 ? '+' : v < -0.004 ? '−' : ''}${texto}`; }
        function invClase(v) { return v > 0.004 ? 'inv-sube' : v < -0.004 ? 'inv-baja' : ''; }

        // Cómo ha ido de verdad: el valor día a día si tiene precio de mercado, o mes a mes, y lo que has puesto, a trazos.
        function invHistoriaPuntos(acc, d) {
            const dias = Object.keys(acc.diario || {}).sort();
            if (dias.length >= 5) {
                const tras = invTraspasos(acc).map(t => [t.date, (t.type === 'income' ? -1 : 1) * Math.abs(Number(t.amount) || 0)]);
                const ops = (acc.posiciones || []).flatMap(p => (p.operaciones || []).map(o => [o.fecha, (o.tipo === 'venta' ? -1 : 1) * o.cantidad * o.precio + (Number(o.comision) || 0)]));
                const mov = tras.length ? tras : ops;
                return dias.slice(-365).map(f => ({ f, valor: Number(acc.diario[f]) || 0, puesto: mov.filter(([x]) => x <= f).reduce((s, [, v]) => s + v, 0) }));
            }
            return d.meses.filter(m => m.value !== null).map(m => ({ f: m.c.month + '-28', valor: m.value, puesto: m.aportado, mes: true }));
        }
        // Leer un punto de la gráfica pasando el dedo o el ratón: la fecha y las cifras salen en el pie.
        const invPuntosAttr = l => escapeHtml(JSON.stringify(l.map(([x, a, b]) => [Math.round(x * 1000) / 1000, a, b])));
        function invGrafLeer(el, ev) {
            const pie = el.nextElementSibling, r = el.getBoundingClientRect(), donde = (ev.clientX - r.left) / r.width;
            el._puntos = el._puntos || JSON.parse(el.dataset.puntos);
            const p = el._puntos.reduce((a, b) => Math.abs(b[0] - donde) < Math.abs(a[0] - donde) ? b : a);
            if (el._pie === undefined) el._pie = pie.innerHTML;
            let raya = el.querySelector('.inv-graf-raya');
            if (!raya) { raya = document.createElement('i'); raya.className = 'inv-graf-raya'; el.append(raya); }
            raya.style.left = `${p[0] * 100}%`;
            pie.innerHTML = `<span><b>${escapeHtml(p[1])}</b></span><span>${escapeHtml(p[2])}.</span>`;
        }
        function invGrafSoltar(el) {
            if (el._pie === undefined) return;
            el.nextElementSibling.innerHTML = el._pie;
            el._pie = undefined;
            el.querySelector('.inv-graf-raya')?.remove();
        }
        function invHistoriaHtml(acc, d) {
            const p = invHistoriaPuntos(acc, d);
            if (p.length < 3) return '';
            const todos = p.flatMap(x => [x.valor, x.puesto]).filter(v => v > 0);
            let min = Math.min(...todos), max = Math.max(...todos);
            const aire = Math.max((max - min) * .12, max * .01);
            min = Math.max(0, min - aire); max += aire;
            const W = 640, H = 170, x = i => i / (p.length - 1) * W, y = v => H - (Math.max(min, v) - min) / (max - min) * H;
            const camino = k => p.map((q, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(q[k]).toFixed(1)}`).join('');
            const nombre = q => q.mes ? financeMonthLabel(q.f.slice(0, 7)).toLowerCase().replace(/ de (\d)/, ' $1') : invFechaCorta(q.f);
            const alto = p.reduce((a, b) => b.valor > a.valor ? b : a), bajo = p.reduce((a, b) => b.valor < a.valor ? b : a);
            return `<section class="inv-bloque">
                <div class="inv-bloque-cab"><h3>cómo ha ido.</h3><div class="inv-leyenda"><span><i></i>lo que vale.</span><span><i class="puesto"></i>lo que has puesto.</span></div></div>
                <div class="inv-graf" data-puntos="${invPuntosAttr(p.map((q, i) => [x(i) / W, nombre(q), `vale ${financeMoney(q.valor)}, puesto ${financeMoney(q.puesto)}`]))}" onpointermove="invGrafLeer(this, event)" onpointerdown="invGrafLeer(this, event)" onpointerleave="invGrafSoltar(this)"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Valor de la cuenta desde ${nombre(p[0])}: el más alto, ${financeMoney(alto.valor)}; el más bajo, ${financeMoney(bajo.valor)}.">
                    <path class="puesto" d="${camino('puesto')}"/><path class="base" d="${camino('valor')}"/></svg></div>
                <div class="inv-graf-pie"><span>${nombre(p[0])}</span><span>entre ${financeMoney(bajo.valor)} y ${financeMoney(alto.valor)}.</span><span>${nombre(p[p.length - 1])}</span></div>
            </section>`;
        }

        // Para lo que sube y baja mucho: cuánto tendrías si el precio se mueve, en vez de una previsión que nadie puede hacer.
        function invEscenariosHtml(acc, d) {
            if (!(d.valor > 0) || !(d.aportado > 0)) return '';
            const pos = (acc.posiciones || []).filter(p => (p.operaciones || []).length);
            const cripto = pos.some(p => p.tipo === 'cripto');
            const efectivo = invValorConPosiciones(acc)?.efectivo || 0, expuesto = d.valor - efectivo;
            const casos = (cripto ? [-70, -30, 0, 30, 70] : [-50, -20, 0, 20, 50]).map(pct => { const v = efectivo + expuesto * (1 + pct / 100); return { pct, v, g: v - d.aportado }; });
            const max = casos[4].v;
            const uno = pos.length === 1 ? pos[0] : null, u = uno && invPosicionDatos(uno);
            const nombre = uno ? escapeHtml((uno.nombre || uno.simbolo || '').toLowerCase()) : '';
            const empate = u && u.precio && u.cantidad > 0 && Math.abs(u.medio - u.precio.eur) / u.precio.eur > .001
                ? (u.medio > u.precio.eur ? `Para recuperar lo que te costó, ${nombre} tendría que subir a <b>${financeMoney(u.medio)}</b> (${invPct((u.medio / u.precio.eur - 1) * 100)}).`
                    : `Ganas mientras ${nombre} esté por encima de <b>${financeMoney(u.medio)}</b>, tu coste medio: hoy está un ${Math.abs((1 - u.medio / u.precio.eur) * 100).toFixed(1).replace('.', ',')} % más arriba.`) : '';
            return `<section class="inv-bloque">
                <div class="inv-bloque-cab"><h3>si el precio se mueve.</h3></div>
                <div class="inv-casos">${casos.map(c => `<div class="inv-caso ${c.pct ? '' : 'hoy'}"><span>${c.pct ? invPct(c.pct, 0) : 'hoy.'}</span><i><u style="width:${(c.v / max * 100).toFixed(1)}%"></u></i><b>${financeMoney(c.v)}</b><em class="${invClase(c.g)}">${invSigno(c.g, financeMoney(Math.abs(c.g)))}</em></div>`).join('')}</div>
                <p class="inv-texto">${empate} ${cripto ? 'Caídas así ya han pasado: bitcoin perdió más del 70 % desde su máximo en 2018 y en 2022.' : ''} No es una previsión: nadie sabe hacia dónde irá.</p>
            </section>`;
        }

        // Solo para lo diversificado y con aportaciones regulares: un margen entre ir peor y mejor, no una línea segura.
        const INV_MARGEN = 3;
        function invTasa(acc) { const v = Number(acc.rentabilidad); return acc.rentabilidad !== undefined && acc.rentabilidad !== '' && isFinite(v) ? v : invRentabilidadSupuesta(); }
        function invProyeccionHtml(acc, d) {
            const R = invTasa(acc), A = d.ultimaAportacion, P = d.valor;
            const plazos = acc.horizonte === 'medio' ? [1, 3, 5, 10] : [5, 10, 20, 25], total = plazos[3] * 12;
            const en = n => ({ peor: invFuturo(P, A, R - INV_MARGEN, n), base: invFuturo(P, A, R, n), mejor: invFuturo(P, A, R + INV_MARGEN, n), puesto: P + A * n });
            const serie = []; for (let n = 0; n <= total; n += 3) serie.push({ n, ...en(n) });
            const max = Math.max(1, ...serie.map(s => s.mejor));
            const W = 640, H = 190, x = n => n / total * W, y = v => H - Math.max(0, v) / max * H;
            const linea = (k, l = serie) => l.map(s => `${x(s.n).toFixed(1)},${y(s[k]).toFixed(1)}`).join('L');
            const filas = plazos.map(a => ({ a, ...en(a * 12) }));
            return `<p class="inv-texto">Aportando <b>${financeMoney(A)}</b> al mes, ${(acc.posiciones || []).some(p => p.plan?.aportacion) ? 'lo que dice tu plan' : 'tu media de los últimos meses'}, y con un <label class="inv-tasa"><input type="number" step="0.5" min="-10" max="15" value="${R}" onchange="invCambiarTasa(this.value)" aria-label="Rentabilidad anual supuesta"> %</label> al año. La franja va ${INV_MARGEN} puntos por debajo y por encima.</p>
                <div class="inv-graf alta" data-puntos="${invPuntosAttr(serie.filter(s => s.n % 12 === 0).map(s => [s.n / total, s.n ? `en ${s.n / 12} ${s.n === 12 ? 'año' : 'años'}` : 'hoy', `entre ${financeMoney(s.peor)} y ${financeMoney(s.mejor)}`]))}" onpointermove="invGrafLeer(this, event)" onpointerdown="invGrafLeer(this, event)" onpointerleave="invGrafSoltar(this)"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Dentro de ${plazos[3]} años, entre ${financeMoney(filas[3].peor)} y ${financeMoney(filas[3].mejor)}.">
                    <path class="franja" d="M${linea('mejor')}L${linea('peor', [...serie].reverse())}Z"/>
                    <path class="puesto" d="M${linea('puesto')}"/><path class="base" d="M${linea('base')}"/></svg></div>
                <div class="inv-graf-pie"><span>hoy</span><span>dentro de ${plazos[3]} años</span></div>
                <div class="inv-tabla-caja"><table class="inv-tabla inv-tabla-proy">
                    <thead><tr><th>dentro de.</th><th>pones tú.</th><th>si va peor.</th><th>al ${String(R).replace('.', ',')} %.</th><th>si va mejor.</th></tr></thead>
                    <tbody>${filas.map(f => `<tr><td>${f.a} ${f.a === 1 ? 'año' : 'años'}</td><td>${financeMoney(f.puesto)}</td><td>${financeMoney(f.peor)}</td><td><b>${financeMoney(f.base)}</b></td><td>${financeMoney(f.mejor)}</td></tr>`).join('')}</tbody>
                </table></div>
                <p class="inv-texto">Es una suposición, no una previsión, y no descuenta la inflación. Con ${INV_EXTRA} € más al mes, dentro de ${plazos[1]} años serían unos ${financeMoney(invFuturo(P, A + INV_EXTRA, R, plazos[1] * 12) - filas[1].base)} más.</p>`;
        }

        // Lo que importa de cada clase de cuenta, en una fila de datos.
        function invClavesHtml(acc, d, caracter) {
            const claves = [];
            const pos = (acc.posiciones || []).filter(p => (p.operaciones || []).length);
            const u = pos.length === 1 ? invPosicionDatos(pos[0]) : null;
            const conDatos = d.meses.filter(m => m.rent !== null).length - 1;
            if (caracter === 'remunerada') {
                const tae = Number(acc.tae) || 0;
                if (tae) claves.push(['tae.', `${String(tae).replace('.', ',')} %`], ['al mes, ya con retención.', `unos ${financeMoney(d.valor * tae / 1200 * .81)}`]);
                if (acc.esEmergencia && typeof saludColchones === 'function') { try { const k = saludColchones(); if (k.esencialesMes && k.cubre) claves.push(['tu fondo cubre.', `${String(k.cubre).replace('.', ',')} ${k.cubre === 1 ? 'mes' : 'meses'} de gastos`]); } catch (e) { /* sin gastos suficientes */ } }
            } else if (u) {
                claves.push(['tienes.', `${u.cantidad.toLocaleString('es-ES', { maximumFractionDigits: 8 })} ${escapeHtml(pos[0].simbolo || '')}`], ['te costó de media.', financeMoney(u.medio)]);
                if (u.precio) claves.push(['precio ahora.', financeMoney(u.precio.eur)]);
                if (u.precio && u.precio.cambio24h !== null && u.precio.cambio24h !== undefined) claves.push(['hoy.', invPct(u.precio.cambio24h, 2), invClase(u.precio.cambio24h)]);
            } else {
                claves.push(['has puesto.', financeMoney(d.aportado)]);
                if (d.ultimaAportacion > 0) claves.push(['aportas al mes.', financeMoney(d.ultimaAportacion)]);
                if (conDatos >= 3) claves.push(['media al mes.', invPct(d.media, 2), invClase(d.media)]);
                if (conDatos >= 12) claves.push(['al año.', invPct(d.anual), invClase(d.anual)]);
            }
            return claves.length ? `<dl class="inv-claves">${claves.map(([t, v, c]) => `<div><dt>${t}</dt><dd class="${c || ''}">${v}</dd></div>`).join('')}</dl>` : '';
        }

        function invMesHtml(acc, d) {
            const hoy = financeMonthKey();
            const mes = invFichaMes || hoy;
            const existe = (acc.contributions || []).find(c => c.month === mes);
            const anterior = [...(acc.contributions || [])].filter(c => c.month < mes).sort((a, b) => b.month.localeCompare(a.month))[0];
            const heredado = !existe && anterior;
            const movMes = invTraspasosPorMes(acc)[mes];
            const aportacion = movMes ? movMes.suma : existe ? Number(existe.amount) || 0 : anterior ? Number(anterior.amount) || 0 : '';
            const distinto = movMes && existe?.guardado && Math.abs((Number(existe.amount) || 0) - movMes.suma) > 0.005;
            // El valor no se hereda: traer el del mes anterior ya escrito hacía que se guardara sin cambiarlo (pasó en
            // noviembre: salió una pérdida de 453 € que no existía). Se enseña al lado como referencia, con lo esperable.
            const valor = existe && existe.value !== undefined && existe.value !== null && existe.value !== '' ? existe.value : '';
            const ref = invReferencia(acc, d, mes, aportacion);
            const estado = existe?.deLibro ? 'del recorrido de la cuenta, con la cifra real de ese mes.' : existe?.guardado ? `guardado${existe.guardadoEn ? ' el ' + new Date(existe.guardadoEn + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long' }) : ''}.`
                : existe?.desdeCorreo ? 'rellenado con el correo del banco y tus movimientos: revísalo y guárdalo.'
                : existe?.deMovimientos ? 'aportación de tus movimientos: falta el valor de la cuenta.'
                : existe ? 'apuntado.' : heredado ? `sin guardar: trae lo de ${financeMonthLabel(anterior.month).toLowerCase()}.` : 'sin guardar.';
            const opcionesMes = [...new Set([hoy, mes, ...d.meses.map(m => m.c.month)])].sort().reverse();
            return `<section class="inv-bloque inv-mes">
                    <div class="inv-bloque-cab"><h3>el mes.</h3>
                        <select class="modal-input inv-mes-sel" onchange="invElegirMes(this.value)" aria-label="Mes">${opcionesMes.map(m => `<option value="${m}" ${m === mes ? 'selected' : ''}>${escapeHtml(financeMonthLabel(m).toLowerCase())}</option>`).join('')}</select>
                    </div>
                    <div class="inv-mes-campos">
                        <label><span class="modal-label">aportación del mes (€)</span><input id="inv-aportacion" class="modal-input" type="number" min="0" step="0.01" value="${aportacion}" placeholder="0,00" ${movMes ? 'readonly title="Sale de tus movimientos de este mes"' : ''}></label>
                        <label><span class="modal-label">valor de la cuenta (€)</span><input id="inv-valor" class="modal-input" type="number" min="0" step="0.01" value="${valor}" placeholder="tu saldo total hoy"></label>
                        <button class="btn-modal-primary" onclick="invGuardarMes()">guardar.</button>
                    </div>
                    ${movMes ? `<div class="inv-traspasos"><span>de tus movimientos.</span>${movMes.lista.map(t => `<span>${invFechaCorta(t.date)} ${t.type === 'income' ? '−' : ''}${financeMoney(Math.abs(Number(t.amount) || 0))}</span>`).join('')}${movMes.lista.length > 1 ? `<b>${financeMoney(movMes.suma)} en total.</b>` : ''}</div>` : ''}
                    ${distinto ? `<div class="inv-aviso">Guardaste ${financeMoney(Number(existe.amount) || 0)} de aportación, pero tus movimientos de este mes suman ${financeMoney(movMes.suma)}. <button class="vista-btn" onclick="invUsarMovimientos('${mes}')">usar ${financeMoney(movMes.suma)}.</button></div>` : ''}
                    ${ref && !existe?.guardado ? `<div class="inv-referencia"><span>${ref.texto}</span>${ref.valor !== null && Math.abs(ref.valor - Number(valor || 0)) > 0.5 ? `<button class="vista-btn" onclick="document.getElementById('inv-valor').value='${ref.valor.toFixed(2)}'">usar ${financeMoney(ref.valor)}.</button>` : ''}</div>` : ''}
                    <div class="inv-estado ${existe?.guardado && !distinto ? 'ok' : ''}">${escapeHtml(estado)}${existe?.correo ? ` Según el correo, la cartera valía ${financeMoney(existe.correo.valor)}${existe.value !== undefined && Number(existe.value) - Number(existe.correo.valor) > 0.5 ? `: ${financeMoney(Number(existe.value) - Number(existe.correo.valor))} esperan a invertirse` : ''}.` : ''}</div>
                </section>`;
        }

        function invHistoricoHtml(acc, d) {
            const meses = [...d.meses].reverse(), auto = !!invValorConPosiciones(acc);
            if (!meses.length || (auto && meses.length < 2)) return '';
            const mes = invFichaMes || financeMonthKey(), porMes = invTraspasosPorMes(acc);
            const cartera = meses.some(m => m.c.correo), rent = meses.some(m => m.rent !== null && m !== d.meses[0]);
            const origen = c => c.deLibro ? 'del recorrido de la cuenta' : c.guardado ? 'guardado por ti' : c.deCotizacion ? 'del mercado' : c.desdeCorreo ? 'del correo' : c.deMovimientos ? 'de tus movimientos' : 'a mano';
            return `<section class="inv-bloque">
                <div class="inv-bloque-cab"><h3>mes a mes.</h3>${auto ? '' : '<span class="inv-sub">pulsa un mes para corregirlo.</span>'}</div>
                <div class="inv-tabla-caja"><table class="inv-tabla inv-tabla-meses">
                    <thead><tr><th>mes.</th><th>aportas.</th><th>valor.</th><th>ganancia total.</th>${rent ? '<th>ese mes.</th>' : ''}${cartera ? '<th>cartera.</th>' : ''}</tr></thead>
                    <tbody>${meses.map(m => `<tr class="${m.c.month === mes && !auto ? 'actual' : ''}" ${auto ? '' : `onclick="invElegirMes('${m.c.month}', true)" data-mes="${m.c.month}"`} title="${origen(m.c)}">
                        <td>${auto ? invMesCorto(m.c.month) : `<button type="button" class="inv-mes-btn">${invMesCorto(m.c.month)}</button>`}</td>
                        <td class="${porMes[m.c.month] && Math.abs(porMes[m.c.month].suma - m.amount) > 0.005 ? 'finance-negative' : ''}" title="${porMes[m.c.month] ? escapeHtml(porMes[m.c.month].lista.map(t => invFechaCorta(t.date) + ' ' + financeMoney(Math.abs(Number(t.amount) || 0))).join(', ')) : ''}">${m.amount ? financeMoney(m.amount) : ''}</td>
                        <td><b>${m.value === null ? '' : financeMoney(m.value)}</b></td>
                        <td class="${invClase(m.ganancia)}">${m.ganancia === null ? '' : invSigno(m.ganancia, financeMoney(Math.abs(m.ganancia)))}</td>
                        ${rent ? `<td class="${m === d.meses[0] ? '' : invClase(m.rent)}">${m.rent === null || m === d.meses[0] ? '' : invPct(m.rent, 2)}</td>` : ''}
                        ${cartera ? `<td>${m.c.correo ? financeMoney(m.c.correo.valor) : ''}</td>` : ''}
                    </tr>`).join('')}</tbody>
                </table></div>
            </section>`;
        }

        function invMenu(boton, id) {
            const acc = invCuenta(id);
            if (!acc) return;
            abrirMenuAcciones(boton, [
                ['apuntar una compra o venta', () => openInvOperacion(id)],
                ['apuntar un interés', () => openInvInteres(id)],
                ...(acc.posiciones || []).length ? [] : [['apuntar el efectivo de hoy', () => openInvEfectivo(id)]],
                ...acc.libro ? [['ver el recorrido', () => openInvRecorrido(id)]] : [],
                ['ajustes de la cuenta', () => { invAjustesAbiertos = true; invRepintar(); invLlevarA('.inv-ajustes-caja'); }],
                ['revisar con claude', () => abrirTareaClaude('inversion')]
            ]);
        }

        function invFichaHtml(acc) {
            const d = invDatos(acc), caracter = invCaracter(acc);
            const conPosiciones = !!invValorConPosiciones(acc);
            const vacia = !d.meses.length && !conPosiciones;
            const proyecta = caracter === 'fondo' && acc.horizonte !== 'corto' && d.ultimaAportacion > 0 && d.valor > 0;
            return `<div class="inv-ficha" data-inv-cuenta="${escapeHtml(acc.id)}">
                <div class="inv-cab">
                    <div><div class="modal-title">${escapeHtml(conPunto(acc.name))}</div>${invEtiquetas(acc) ? `<p>${escapeHtml(invEtiquetas(acc))}.</p>` : ''}</div>
                    <div class="inv-cab-acciones">
                        <button class="vista-icono-btn" title="más acciones" aria-label="más acciones" onclick="invMenu(this,'${jsAttr(acc.id)}')"><i class='ico ico-puntos' aria-hidden=true></i></button>
                        <button class="modal-close" title="cerrar" onclick="closeModal()"><i class='ico ico-x' aria-hidden=true></i></button>
                    </div>
                </div>
                ${vacia ? `<div class="vista-vacio inv-vacia"><b>esta cuenta está por estrenar.</b><span>Si compras algo concreto (bitcoin, una acción, un etf), apunta la compra y su valor irá al día solo. Si es un fondo o una cuenta, pon cada mes lo que vale.</span><button class="vista-btn principal" onclick="openInvOperacion('${jsAttr(acc.id)}')">apuntar una compra.</button></div>`
                    : `<div class="inv-valor"><b>${financeMoney(d.valor)}</b><span>${Math.abs(d.ganancia) < .005 ? `lo mismo que has puesto, ${financeMoney(d.aportado)}.` : `<strong class="${invClase(d.ganancia)}">${invSigno(d.ganancia, financeMoney(Math.abs(d.ganancia)))}${d.acumulada === null ? '' : ` (${invPct(d.acumulada)})`}</strong> sobre los ${financeMoney(d.aportado)} que has puesto.`}</span></div>
                ${invClavesHtml(acc, d, caracter)}`}
                ${invDentroHtml(acc, d)}
                ${invHistoriaHtml(acc, d)}
                ${(acc.posiciones || []).length ? invPosicionesHtml(acc) : ''}
                ${caracter === 'volatil' ? invEscenariosHtml(acc, d) : ''}
                ${caracter === 'remunerada' || (acc.intereses || []).length ? invInteresesHtml(acc) : ''}
                ${conPosiciones ? '' : invMesHtml(acc, d)}
                ${proyecta ? `<section class="inv-bloque"><div class="inv-bloque-cab"><h3>si mantienes el ritmo.</h3></div><div id="inv-proy">${invProyeccionHtml(acc, d)}</div></section>` : ''}
                ${invHistoricoHtml(acc, d)}
                ${invAjustesHtml(acc)}
            </div>`;
        }

        function openFichaInversion(id, mes) {
            const acc = invCuenta(id);
            if (!acc) return;
            invFichaCuenta = id;
            invFichaMes = mes || financeMonthKey();
            invAjustesAbiertos = false;
            if (invSincronizarMovimientos()) { syncInvestedTotal(); invalidarCachesDerivadas(); saveData().catch(e => console.error(e)); }
            showModal(invFichaHtml(acc));
            if (typeof modoCapa === 'function') modoCapa('detalle');
            if (mes && mes !== financeMonthKey()) trasAbrirModal(() => invLlevarA('.inv-mes'));
        }

        // Otras hojas (rentabilidades, resumen fiscal, cuentas conjuntas) comparten el estilo .inv-ficha: la de una cuenta
        // se reconoce por data-inv-cuenta. Sin eso, el repaso de precios de cada minuto las cambiaba por la última cuenta.
        const invFichaAbierta = () => document.querySelector('#modal-container .inv-ficha[data-inv-cuenta]');
        function invRepintar() {
            const acc = invCuenta(invFichaCuenta), caja = invFichaAbierta();
            if (!acc || !caja) return;
            caja.outerHTML = invFichaHtml(acc);
        }

        // Algo a medias en la ficha: un campo con el foco o con un valor distinto del que se pintó.
        function invFichaOcupada(caja) {
            return caja.contains(document.activeElement) && document.activeElement.matches('input, textarea, .selector-btn')
                || !!selectorAbierto || [...caja.querySelectorAll('input:not([type=checkbox]):not([type=radio])')].some(i => i.value !== i.defaultValue);
        }

        const invMesCorto = mes => escapeHtml(financeMonthLabel(mes).toLowerCase().replace(/ de (\d)/, ' $1'));

        // Cambiar de mes solo rehace el bloque del mes: con la ficha entera repintada, la hoja saltaba a cualquier sitio.
        function invElegirMes(mes, llevar) {
            const acc = invCuenta(invFichaCuenta), caja = invFichaAbierta(), bloque = caja?.querySelector('.inv-mes');
            if (!acc || !bloque) return;
            invFichaMes = mes;
            const enSelector = bloque.contains(document.activeElement) || !!selectorAbierto;
            bloque.outerHTML = invMesHtml(acc, invDatos(acc));
            caja.querySelectorAll('.inv-tabla-meses tr[data-mes]').forEach(f => f.classList.toggle('actual', f.dataset.mes === mes));
            // El desplegable propio sustituye al nativo justo después de pintar.
            requestAnimationFrame(() => {
                if (enSelector) caja.querySelector('.inv-mes .selector-btn')?.focus({ preventScroll: true });
                if (!llevar) return;
                invLlevarA('.inv-mes');
                if (!ES_TACTIL) caja.querySelector('#inv-valor')?.focus({ preventScroll: true });
            });
        }

        // Sube la hoja hasta un bloque y lo deja entero, justo debajo de la cabecera, con un tinte breve para encontrarlo.
        function invLlevarA(selector) {
            const el = document.querySelector('#modal-container ' + selector);
            if (!el) return;
            el.scrollIntoView({ block: 'start', behavior: vtReducido() ? 'auto' : 'smooth' });
            el.classList.remove('inv-senal');
            void el.offsetWidth;
            el.classList.add('inv-senal');
        }

        let invTasaTemporizador = null;
        function invCambiarTasa(v) {
            const n = Number(String(v).replace(',', '.'));
            if (!isFinite(n)) return;
            const acc = invCuenta(invFichaCuenta), caja = document.getElementById('inv-proy');
            if (!acc) return;
            acc.rentabilidad = Math.max(-10, Math.min(15, n));
            if (caja) caja.innerHTML = invProyeccionHtml(acc, invDatos(acc));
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
            delete fila.deLibro;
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
            if (document.visibilityState === 'visible' && (currentView === 'finances' || invFichaAbierta())) invActualizarPrecios();
        }, 60000);

        // Repinta solo lo que enseña precios: el panel de patrimonio y la ficha abierta.
        function invPintarPrecios() {
            const panel = document.getElementById('fin-patrimonio');
            if (panel) panel.outerHTML = renderFinanzasPatrimonio();
            const panelMovil = document.getElementById('m-patrimonio');
            if (panelMovil) panelMovil.outerHTML = renderPatrimonioMovil();
            const ficha = invFichaAbierta();
            if (ficha && !invFichaOcupada(ficha)) invRepintar();
        }

        function invEtiquetas(acc) {
            return [acc.esEmergencia ? 'fondo de emergencia' : '', INV_HORIZONTE[acc.horizonte], INV_RIESGO[invRiesgo(acc)], acc.enPatrimonio === false ? 'fuera del patrimonio' : ''].filter(Boolean).join(', ');
        }

        // ---- en la ficha de la cuenta ----
        function invAjustesHtml(acc) {
            const id = jsAttr(acc.id);
            const sel = (campo, opciones, vacio) => `<select class="modal-input" onchange="invCambiarAjuste('${id}','${campo}',this.value)">
                <option value="">${vacio}</option>${Object.entries(opciones).map(([k, t]) => `<option value="${k}" ${acc[campo] === k ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
            const campo = (t, html) => `<label><span class="modal-label">${t}</span>${html}</label>`;
            return `<details class="inv-bloque inv-ajustes-caja" ${invAjustesAbiertos ? 'open' : ''} ontoggle="invAjustesAbiertos=this.open">
                <summary><h3>ajustes de la cuenta.</h3><i class='ico ico-der' aria-hidden=true></i></summary>
                <div class="inv-ajustes">
                    ${campo('nombre', `<input type="text" class="modal-input" maxlength="60" value="${escapeHtml(acc.name || '')}" onchange="invCambiarAjuste('${id}','nombre',this.value)">`)}
                    ${campo('para qué es', `<select class="modal-input" onchange="invCambiarAjuste('${id}','esEmergencia',this.value==='emergencia')"><option value="inversion" ${acc.esEmergencia ? '' : 'selected'}>inversión</option><option value="emergencia" ${acc.esEmergencia ? 'selected' : ''}>fondo de emergencia</option></select>`)}
                    ${campo('plazo', sel('horizonte', INV_HORIZONTE, 'sin plazo'))}
                    ${campo('riesgo', sel('riesgo', INV_RIESGO, 'sin riesgo'))}
                    ${campo('tae (%), si da intereses', `<input type="number" class="modal-input" step="0.01" min="0" max="100" value="${acc.tae != null && acc.tae !== '' ? escapeHtml(String(acc.tae)) : ''}" placeholder="2,5" onchange="invCambiarAjuste('${id}','tae',this.value)">`)}
                    ${acc.esEmergencia ? '' : `<label class="inv-ajuste-check"><input type="checkbox" ${acc.enPatrimonio === false ? '' : 'checked'} onchange="invCambiarAjuste('${id}','enPatrimonio',this.checked)"><span>cuenta en tu patrimonio.</span></label>`}
                </div>
                <button class="asig-enlace inv-eliminar" onclick="deleteInvestmentAccount('${id}')">eliminar la cuenta.</button>
                ${invRiesgo(acc) === 'alto' && acc.riesgo && acc.riesgo !== 'alto' ? `<p class="inv-texto">La tienes como ${INV_RIESGO[acc.riesgo]}, pero lo que hay dentro son ${(acc.posiciones || []).some(p => p.tipo === 'cripto') ? 'criptomonedas' : 'acciones sueltas'}: Bitácora la trata como riesgo alto.</p>` : ''}
            </details>`;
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
                    <thead><tr><th>fecha.</th><th>bruto.</th><th>retención.</th><th>neto.</th>${lista.some(i => i.nota) ? '<th>nota.</th>' : ''}<th></th></tr></thead>
                    <tbody>${lista.map(i => `<tr>
                        <td>${invFechaCorta(i.fecha)} ${i.fecha.slice(0, 4)}</td>
                        <td>${financeMoney(i.bruto)}</td>
                        <td>${financeMoney(i.retencion)}</td>
                        <td><b>+${financeMoney(i.neto)}</b></td>
                        ${lista.some(x => x.nota) ? `<td>${escapeHtml(i.nota || '')}</td>` : ''}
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
            commitFinanceChange(() => {
                const acc = invCuenta(accId);
                if (!acc || !invQuitarInteres(acc, intId)) return false;
            }, { ok: () => { invPintarPrecios(); } });
        }

        function invPosicionesHtml(acc) {
            const v = invValorConPosiciones(acc);
            // Con varias, la que más pesa primero y cuánto es de la cuenta (lo que está sin invertir también cuenta).
            const vale = p => { const d = invPosicionDatos(p); return Math.max(0, d.valor === null ? d.coste : d.valor); };
            const pos = [...(acc.posiciones || [])].sort((a, b) => vale(b) - vale(a));
            const total = pos.reduce((s, p) => s + vale(p), 0) + Math.max(0, v?.efectivo || 0);
            const peso = n => total > 0 ? n / total * 100 : 0, pesoTxt = n => { const x = peso(n); return x > 0 && x < 1 ? 'menos del 1 %' : `${Math.round(x)} %`; };
            const trozos = pos.length > 1 ? [...pos.map(p => [p.nombre || p.simbolo, vale(p)]), ...(v?.efectivo > 0 ? [['sin invertir', v.efectivo]] : [])].filter(x => x[1] > 0) : [];
            const fecha = p => { const pr = invPrecio(p); return pr ? new Date(pr.en).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''; };
            return `<section class="inv-bloque">
                <div class="inv-bloque-cab"><h3>${pos.length === 1 ? 'tu posición.' : 'posiciones.'}</h3>
                    <button class="vista-btn" onclick="openInvOperacion('${jsAttr(acc.id)}')"><i class='ico ico-mas' aria-hidden=true></i>compra o venta.</button></div>
                ${trozos.length > 1 ? `<div class="inv-reparto" role="img" aria-label="${escapeHtml('Reparto de la cuenta: ' + trozos.map(([n, x]) => `${n}, ${pesoTxt(x)}`).join('; '))}">${trozos.map(([n, x]) => `<i class="${n === 'sin invertir' ? 'resto' : ''}" style="flex-grow:${peso(x).toFixed(2)}" title="${escapeHtml(n)}, ${pesoTxt(x)}"></i>`).join('')}</div>` : ''}
                <div class="inv-pos-lista">${pos.map(p => {
                    const d = invPosicionDatos(p), plan = p.plan || {};
                    const meta = plan.objetivo > 0 && d.precio ? `objetivo ${financeMoney(plan.objetivo)}, ${d.precio.eur >= plan.objetivo ? 'ya alcanzado' : 'le falta un ' + ((plan.objetivo / d.precio.eur - 1) * 100).toFixed(0) + ' %'}` : '';
                    return `<button type="button" class="inv-pos-fila" onclick="openInvPosicion('${jsAttr(acc.id)}','${jsAttr(p.id)}')" title="Ver sus operaciones y su plan">
                        <span class="inv-pos-nombre"><b>${escapeHtml(p.nombre || p.simbolo)}</b><span>${escapeHtml([trozos.length > 1 ? pesoTxt(vale(p)) : '', INV_TIPO[p.tipo], `${(p.operaciones || []).length} ${(p.operaciones || []).length === 1 ? 'operación' : 'operaciones'}`, meta].filter(Boolean).join(', '))}</span></span>
                        <span class="inv-pos-precio">${d.precio ? `<b>${financeMoney(d.precio.eur)}</b><span class="${invClase(d.precio.cambio24h)}">${d.precio.cambio24h === null || d.precio.cambio24h === undefined ? '' : invPct(d.precio.cambio24h, 2) + ' hoy'}</span>` : '<b>sin precio.</b><span>cuenta a coste</span>'}</span>
                        <span class="inv-pos-valor"><b>${financeMoney(d.valor === null ? d.coste : d.valor)}</b><span class="${invClase(d.ganancia)}">${d.ganancia === null ? '' : `${invSigno(d.ganancia, financeMoney(Math.abs(d.ganancia)))}`}</span></span>
                    </button>`;
                }).join('')}</div>
                ${v ? `<p class="inv-texto">${v.efectivo ? `Más ${financeMoney(v.efectivo)} sin invertir en la cuenta. ` : ''}${v.sinPrecio ? 'Lo que no tiene precio cuenta a lo que costó.' : `Precio de ${escapeHtml(fecha(pos.find(p => invPrecio(p)) || pos[0]))}; se pone al día cada minuto con Finanzas abierta.`}</p>` : ''}
            </section>`;
        }

        // ---- qué hay dentro: los fondos y el efectivo que espera (libro-inversion.js) ----
        const invEnvios = acc => invTraspasos(acc).map(t => ({ fecha: t.date, importe: (t.type === 'income' ? -1 : 1) * Math.abs(Number(t.amount) || 0) }));
        const invImporte = v => invSigno(v, financeMoney(Math.abs(v)));
        function invDentroHtml(acc, d) {
            if ((acc.posiciones || []).length || (!acc.libro && invCaracter(acc) !== 'fondo')) return '';
            const r = invLibroReparto(acc, d.valor, invEnvios(acc));
            if (!r) return '';
            const id = jsAttr(acc.id), l = r.libro, pct = v => `${(v / d.valor * 100).toFixed(1).replace('.', ',')} %`;
            const fila = (clase, nombre, v) => `<div class="inv-dentro-fila"><i class="${clase}" aria-hidden="true"></i><span>${nombre}</span><small>${pct(v)}</small><b>${financeMoney(v)}</b></div>`;
            const cuando = r.origen === 'correo' ? `Según el correo de ${financeMonthLabel(r.mes).toLowerCase()}` : r.fecha ? `Según su recorrido, hasta el ${invFechaCorta(r.fecha)}` : '';
            return `${r.fondos === undefined ? '' : `<section class="inv-bloque">
                <div class="inv-bloque-cab"><h3>qué hay dentro.</h3></div>
                <div class="inv-reparto" aria-hidden="true">${r.fondos > 0 ? `<i style="flex-grow:${r.fondos}"></i>` : ''}${r.efectivo > 0 ? `<i class="resto" style="flex-grow:${r.efectivo}"></i>` : ''}</div>
                <div class="inv-dentro">${fila('', 'en los fondos.', r.fondos)}${fila('resto', 'efectivo, sin invertir.', r.efectivo)}</div>
                <dl class="inv-claves">
                    ${r.ganancia === null ? '' : `<div><dt>lo invertido ha dado.</dt><dd class="${invClase(r.ganancia)}">${invImporte(r.ganancia)} (${invPct(r.pct, 2)})</dd></div>`}
                    ${l?.comisiones ? `<div><dt>comisiones pagadas.</dt><dd>${financeMoney(l.comisiones)}</dd></div>` : ''}
                    ${l?.intereses ? `<div><dt>intereses del efectivo.</dt><dd>${financeMoney(l.intereses - l.retenciones)}</dd></div>` : ''}
                </dl>
                <p class="inv-texto">${cuando}. Lo que envías después cuenta como efectivo hasta que conste su compra.</p>
            </section>`}
            ${l?.fondos.length ? `<section class="inv-bloque">
                <div class="inv-bloque-cab"><h3>los fondos.</h3></div>
                <div class="inv-dentro sin-punto">${l.fondos.map(f => `<div class="inv-dentro-fila"><span>${escapeHtml(f.nombre)}<small>${[f.participaciones ? `${f.participaciones.toLocaleString('es-ES', { maximumFractionDigits: 4 })} participaciones` : '', f.valor === undefined ? '' : `costó ${financeMoney(f.coste)}`].filter(Boolean).join(', ')}</small></span><b>${f.valor === undefined ? `costó ${financeMoney(f.coste)}` : financeMoney(f.valor)}</b></div>`).join('')}</div>
            </section>` : ''}
            ${l ? l.cambios.map(invCambioHtml).join('') + invCuadreHtml(l, id) : ''}`;
        }

        function invCambioHtml(c) {
            const titulo = c.de && c.a ? `de ${c.de} a ${c.a}.` : 'cambio de cartera.';
            const fila = (t, v, signo) => `<div class="inv-dentro-fila"><span>${t}</span><b class="${signo ? invClase(v) : ''}">${signo ? invImporte(v) : financeMoney(v)}</b></div>`;
            return `<section class="inv-bloque">
                <div class="inv-bloque-cab"><h3>${escapeHtml(titulo)}</h3><span class="inv-sub">${invFechaCorta(c.desde)} a ${invFechaCorta(c.hasta)}${c.dias ? `, ${c.dias} ${c.dias === 1 ? 'día' : 'días'} de cambio` : ''}.</span></div>
                ${c.completo ? `<div class="inv-dentro sin-punto">
                    ${fila('salió de los fondos de antes.', c.antes)}${fila('llegó a los de ahora.', c.despues)}
                    ${fila('diferencia.', c.diferencia, true)}
                    ${Math.abs(c.intermedios) > .004 ? fila('de ella, lo que se movieron los fondos de paso.', c.intermedios, true) : ''}
                    ${Math.abs(c.camino) > .004 && Math.abs(c.intermedios) > .004 ? fila('y lo que se quedó entre una venta y su compra.', c.camino, true) : ''}
                    ${c.comisiones ? fila('comisiones cobradas esos días, aparte.', -c.comisiones, true) : ''}
                    ${c.frenteASeguir !== undefined ? fila('frente a haberte quedado donde estabas.', c.frenteASeguir, true) : ''}
                </div>` : '<p class="inv-texto">Faltan apuntes: no consta lo que salió o lo que llegó.</p>'}
                ${c.nota ? `<p class="inv-texto">${escapeHtml(c.nota)}</p>` : ''}
            </section>`;
        }

        function invCuadreHtml(l, id) {
            const con = l.avisos;
            return `<section class="inv-bloque">
                <div class="inv-bloque-cab"><h3>${con.length ? 'esto no cuadra.' : 'todo cuadra.'}</h3><button class="vista-btn" onclick="openInvRecorrido('${id}')">ver el recorrido.</button></div>
                ${con.length ? `<ul class="inv-cuadre">${con.slice(0, 12).map(a => `<li><span>${invFechaCorta(a.fecha)}</span><p>${escapeHtml(a.texto)}</p><b>${a.euros === undefined ? '' : invImporte(a.euros)}</b></li>`).join('')}</ul>${con.length > 12 ? `<p class="inv-texto">Y ${con.length - 12} más.</p>` : ''}`
                    : '<p class="inv-texto">Los apuntes dan las mismas cifras que el banco.</p>'}
                ${l.estimados ? `<p class="inv-texto">${l.estimados === 1 ? 'Un dato es estimado' : `${l.estimados} datos son estimados`}: en el recorrido van marcados.</p>` : ''}
            </section>`;
        }

        // Todo el recorrido, de lo último a lo primero. Un apunte suelto se quita con la X; lo demás lo reescribe tu IA.
        function openInvRecorrido(accId) {
            const acc = invCuenta(accId);
            if (!acc?.libro) return;
            const filas = [...(acc.libro.eventos || []).map(x => ({ ...x, clase: INV_LIBRO_TIPOS[x.tipo] })), ...(acc.libro.fotos || []).map(x => ({ ...x, clase: 'cifra real' }))]
                .sort((a, b) => a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0);
            const importe = x => x.tipo ? `${{ 1: '+', '-1': '−', 0: '' }[INV_LIBRO_EFECTIVO[x.tipo]]}${financeMoney(x.importe)}` : financeMoney(x.total ?? x.fondos ?? x.efectivo);
            const detalle = x => [x.fondo || x.isin, x.participaciones ? `${x.participaciones.toLocaleString('es-ES', { maximumFractionDigits: 6 })} participaciones` : '', !x.tipo && x.fondos !== undefined && x.efectivo !== undefined ? `${financeMoney(x.fondos)} en fondos y ${financeMoney(x.efectivo)} en efectivo` : '', x.nota, x.fuente, x.estimado ? 'estimado' : ''].filter(Boolean).join(', ');
            let anio = '';
            openSheet({ mode: 'detalle', volver: () => openFichaInversion(accId), content: `<div class="inv-ficha">
                <div class="modal-title">recorrido de ${escapeHtml(acc.name)}.</div>
                ${acc.libro.nota ? `<p class="inv-texto">${escapeHtml(acc.libro.nota)}</p>` : ''}
                <ol class="inv-recorrido">${filas.map(x => { const a = x.fecha.slice(0, 4), cab = a === anio ? '' : `<li class="anio">${a}</li>`; anio = a; return `${cab}<li><span>${invFechaCorta(x.fecha)}</span><div><b>${escapeHtml(x.clase)}</b>${detalle(x) ? `<small>${escapeHtml(detalle(x))}</small>` : ''}</div><b class="cifra-der">${importe(x)}</b><button class="vista-icono-btn" title="quitar" aria-label="quitar ${escapeHtml(x.clase)} del ${invFechaCorta(x.fecha)}" onclick="borrarInvApunte('${jsAttr(accId)}','${jsAttr(x.id)}')"><i class='ico ico-x' aria-hidden=true></i></button></li>`; }).join('') || '<li class="anio">sin apuntes.</li>'}</ol>
            </div>` });
        }

        function invPonerLibro(acc, libro) {
            if (libro && ['eventos', 'fotos', 'cambios'].some(k => (libro[k] || []).length)) acc.libro = libro; else delete acc.libro;
            invLibroPonerValores(acc, invEnvios(acc));
            invSincronizarMovimientos();
            syncInvestedTotal();
            invalidarCachesDerivadas();
        }

        function borrarInvApunte(accId, apunteId) {
            commitFinanceChange(() => {
                const acc = invCuenta(accId);
                if (!acc?.libro) return false;
                invPonerLibro(acc, invLibroUnir(acc.libro, { modo: 'quitar', ids: [apunteId] }));
            }, { ok: () => { invPintarPrecios(); if (invCuenta(accId)?.libro) openInvRecorrido(accId); else openFichaInversion(accId); } });
        }

        function openInvEfectivo(accId) {
            const acc = invCuenta(accId);
            if (!acc) return;
            openSheet({ mode: 'compacta', content: `<div class="inv-op">
                <div class="modal-title">efectivo de hoy.</div>
                <p class="finance-modal-note" style="margin-top:0">Lo que tu banco enseña ahora en ${escapeHtml(acc.name)} sin invertir. El resto cuenta como invertido.</p>
                <div class="horario-form-horas">
                    <label><span class="modal-label">efectivo (€)</span><input id="inv-efectivo" class="modal-input" type="text" inputmode="decimal" placeholder="86,20"></label>
                    <label><span class="modal-label">en los fondos (€, opcional)</span><input id="inv-en-fondos" class="modal-input" type="text" inputmode="decimal" placeholder="1.420,00"></label>
                </div>
                <button class="btn-modal-primary" style="margin-top:14px" onclick="guardarInvEfectivo('${jsAttr(accId)}',this)">guardar.</button>
            </div>` });
            enfocarSiTeclado(() => document.getElementById('inv-efectivo'));
        }

        function guardarInvEfectivo(accId, boton) {
            const lee = q => { const v = (document.getElementById(q)?.value || '').trim(); return v === '' ? undefined : invNumero(v); };
            const efectivo = lee('inv-efectivo'), fondos = lee('inv-en-fondos');
            if (!(efectivo >= 0) || (fondos !== undefined && !(fondos >= 0))) { showToast('Pon el efectivo que hay', true); return; }
            const { libro } = invLibroLimpiar({ fotos: [{ fecha: todayISO(), efectivo, fondos, fuente: 'a mano' }] }, Date.now().toString(36));
            commitFinanceChange(() => {
                const acc = invCuenta(accId);
                if (!acc) return false;
                invPonerLibro(acc, invLibroUnir(acc.libro, { modo: 'anadir', libro }));
            }, { boton, ok: () => { invPintarPrecios(); openFichaInversion(accId); showToast('Efectivo guardado'); } });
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
            commitFinanceChange(() => {
                const p = (invCuenta(accId)?.posiciones || []).find(x => x.id === posId);
                if (!p) return false;
                p.operaciones = (p.operaciones || []).filter(o => o.id !== opId);
                invAplicarPrecios();
            }, { ok: () => openInvPosicion(accId, posId) });
        }

        function borrarInvPosicion(accId, posId) {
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
                [String(financeProfile.emergencyName || '').trim().toLowerCase() || 'fondo de emergencia', financeProfile.emergency],
                ['reserva de vacaciones', financeProfile.vacation],
                ...(Number(financeProfile.estabilizacion?.saldo) > 0 ? [['reserva de estabilización', financeProfile.estabilizacion.saldo]] : []),
                ...(financeProfile.customAccounts || []).map(a => [String(a.name || 'cuenta').toLowerCase(), a.balance, a.id]),
            ].filter(([, v, id]) => Number(v) > 0 || id).map(([nombre, v, id]) => ({ nombre, valor: invRedondo(v), ...(id ? { mano: id } : {}) }));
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

        // La misma lista en el escritorio y en el móvil (29-12, captura de Alejandro): una sola línea por cuenta, con el
        // porcentaje en su columna y a tamaño normal en vez de una coletilla gris debajo del importe. El color de cada grupo
        // es el de su trozo de la barra, así que la leyenda sobra.
        function todoTuDineroGrupos() {
            const g = finPatrimonioGrupos();
            const conj = (typeof cuentasConjuntas !== 'undefined' ? cuentasConjuntas : []).filter(c => !c.archivada);
            const inv = x => ({ nombre: x.acc.name, valor: x.valor, pct: x.aportado > 0 && Math.abs(x.ganancia) >= .005 ? x.ganancia / x.aportado * 100 : null, clic: `openFichaInversion('${jsAttr(x.acc.id)}')`, titulo: `${invSigno(x.ganancia, financeMoney(Math.abs(x.ganancia)))} sobre lo que has puesto` });
            const dentro = g.inversiones.filter(x => x.acc.enPatrimonio !== false), fuera = g.inversiones.filter(x => x.acc.enPatrimonio === false);
            const cuentas = financeProCuentas().filter(k => !financePro.accounts[k]?.oculta || Math.abs(financeProAccountBalance(k)) >= .005);
            return { g, total: invRedondo(g.liquido + g.sumaAhorro + g.dentro + g.fuera), grupos: [
                { id: 'liq', nombre: 'líquido', suma: g.liquido, mas: ['nueva cuenta', 'openNuevaCuentaProModal()'], filas: cuentas.map(k => ({ nombre: financePro.accounts[k]?.name || k, valor: financeProAccountBalance(k), cuenta: k })) },
                ...(conj.length ? [{ id: 'con', nombre: 'conjuntas', suma: typeof saldoConjuntasTotal === 'function' ? saldoConjuntasTotal() : 0, aparte: true, mas: ['nueva cuenta conjunta', 'openNuevaCuentaConjunta()'], filas: conj.map(c => {
                    const s = conjuntaSaldo(c), p = conjuntaMiParte(c), otros = (c.miembros || []).filter(m => m.user_id !== copiaUid).map(m => m.nombre).join(', ');
                    return { nombre: c.nombre, valor: p, nota: Math.abs(p - s) >= .01 ? `de ${financeMoney(s)}` : '', titulo: otros ? 'con ' + otros : 'cuenta compartida', clic: `openCuentaConjunta('${jsAttr(c.id)}')` };
                }) }] : []),
                { id: 'aho', nombre: 'apartado', suma: g.sumaAhorro, mas: ['nueva cuenta remunerada de emergencia', 'openAddInvestmentAccountModal(true)'], vacio: 'sin dinero apartado.', filas: [...g.ahorro.map(x => ({ ...x, clic: x.mano ? `openCustomAccountEditor('${jsAttr(x.mano)}')` : 'openMonthlyFinanceUpdate()', titulo: 'cambiar el saldo' })), ...g.emergenciaCuentas.map(inv)] },
                { id: 'inv', nombre: 'invertido', suma: g.dentro, mas: ['nueva cuenta de inversión', 'openAddInvestmentAccountModal()'], vacio: 'sin cuentas de inversión.', filas: dentro.map(inv) },
                ...(fuera.length ? [{ id: 'fue', nombre: 'fuera del patrimonio', suma: g.fuera, filas: fuera.map(inv) }] : []),
            ] };
        }

        function todoTuDineroHtml(id, clase) {
            const { g, total, grupos } = todoTuDineroGrupos();
            if ([...g.emergenciaCuentas, ...g.inversiones].some(x => x.vivo)) setTimeout(() => invActualizarPrecios(), 0);
            const trozos = grupos.filter(x => !x.aparte && x.suma > 0);
            const fila = x => {
                const cuerpo = `<span class="tud-nombre">${escapeHtml(String(x.nombre).toLowerCase())}.</span>${x.cuenta ? `<span class="tud-acciones">
                        <button class="vista-icono-btn" title="ajustar el saldo" aria-label="ajustar el saldo de ${escapeHtml(x.nombre)}" onclick="openFinanceProBalanceAdjustModal('${jsAttr(x.cuenta)}')"><i class='ico ico-lapiz' aria-hidden=true></i></button>
                        <button class="vista-icono-btn" title="nuevo movimiento" aria-label="movimiento en ${escapeHtml(x.nombre)}" onclick="openFinanceProTransactionModal(null,'${jsAttr(x.cuenta)}')"><i class='ico ico-mas' aria-hidden=true></i></button></span>` : `<span class="tud-pct ${invClase(x.pct)}">${x.nota || (x.pct === null || x.pct === undefined ? '' : invPct(x.pct))}</span>`}<b class="tud-valor">${financeMoney(x.valor)}</b>`;
                return x.clic ? `<button type="button" class="tud-fila" onclick="${x.clic}"${x.titulo ? ` title="${escapeHtml(x.titulo)}"` : ''}>${cuerpo}</button>` : `<div class="tud-fila">${cuerpo}</div>`;
            };
            return `<section class="${clase}" id="${id}">
                <div class="tud-cab"><h3>todo tu dinero.</h3><b>${financeMoney(total)}</b>${g.fuera ? `<p>De ahí, <strong>${financeMoney(patrimonioOperativo())}</strong> son tu patrimonio.</p>` : ''}</div>
                ${total > 0 && trozos.length > 1 ? `<div class="tud-barra" aria-hidden="true">${trozos.map(x => `<i class="${x.id}" style="flex-grow:${x.suma}"></i>`).join('')}</div>` : ''}
                ${grupos.map(x => `<div class="tud-grupo" style="--c:var(--${x.id})">
                    <div class="tud-grupo-cab"><h4><i class="${x.id}" aria-hidden="true"></i><span><span class="tud-marca">${x.nombre}.</span></span></h4>${x.mas ? `<button class="vista-icono-btn" aria-label="${x.mas[0]}" title="${x.mas[0]}" onclick="${x.mas[1]}"><i class='ico ico-mas' aria-hidden=true></i></button>` : ''}<span class="tud-pct">${!x.aparte && total > 0 && x.suma > 0 ? Math.round(x.suma / total * 100) + ' %' : ''}</span><b class="tud-valor tud-marca">${financeMoney(x.suma)}</b></div>
                    ${x.filas.length ? x.filas.map(fila).join('') : `<p class="tud-vacio">${x.vacio || ''}</p>`}
                </div>`).join('')}
            </section>`;
        }

        function renderFinanzasPatrimonio() {
            if (typeof cargarCuentasConjuntas === 'function' && !cuentasConjuntasCargadas) setTimeout(() => cargarCuentasConjuntas(), 0);
            return todoTuDineroHtml('fin-patrimonio', 'fin-patrimonio tud');
        }
        // En el móvil, un mosaico (01-01-2027, elegido por Alejandro): dos cuentas por fila con su color de grupo. El total va
        // arriba, en la gráfica. Tocar una cuenta abre su hoja, con ajustar el saldo y apuntar dentro.
        function renderPatrimonioMovil() {
            const { g, total, grupos } = todoTuDineroGrupos();
            if ([...g.emergenciaCuentas, ...g.inversiones].some(x => x.vivo)) setTimeout(() => invActualizarPrecios(), 0);
            const trozos = grupos.filter(x => !x.aparte && x.suma > 0);
            const importe = v => { const [e, c] = financeMoney(v).split(','); return c ? `${e}<small>,${c}</small>` : e; };
            const casilla = (x, id, sola) => `<button type="button" class="m-cas${sola ? ' sola' : ''}${financeMoney(x.valor).length > 12 ? ' larga' : ''}" onclick="${x.cuenta ? `openCuentaMovil('${jsAttr(x.cuenta)}')` : x.clic}"><span class="m-cas-nombre"><i class="${id}" aria-hidden="true"></i><span>${escapeHtml(x.nombre)}</span>${x.nota ? `<em class="tud-pct">${x.nota}</em>` : x.pct == null ? '' : `<em class="tud-pct ${invClase(x.pct)}">${invPct(x.pct)}</em>`}</span><b>${importe(x.valor)}</b></button>`;
            return `<section class="tud m-mosaico" id="m-patrimonio">
                ${total > 0 && trozos.length > 1 ? `<div class="tud-barra" aria-hidden="true">${trozos.map(x => `<i class="${x.id}" style="flex-grow:${x.suma}"></i>`).join('')}</div>` : ''}
                ${grupos.filter(x => x.filas.length).map(x => `<div class="m-mos-cab"><span>${x.nombre}.</span>${x.filas.length > 1 ? `<span>${financeMoney(x.suma)}</span>` : ''}</div>
                <div class="m-mos-grupo">${x.filas.map(f => casilla(f, x.id, x.filas.length === 1)).join('')}${x.filas.length > 1 && x.filas.length % 2 && x.mas ? `<button type="button" class="m-cas-mas" aria-label="${x.mas[0]}" onclick="${x.mas[1]}">+ cuenta.</button>` : ''}</div>`).join('')}
                <button type="button" class="m-mos-nueva" onclick="openTipoCuentaNueva(this)">+ añadir otra cuenta.</button>
            </section>`;
        }
        function openTipoCuentaNueva(boton) {
            abrirMenuAcciones(boton, [['banco o efectivo.', () => openNuevaCuentaProModal()], ['conjunta con alguien.', () => openNuevaCuentaConjunta()], ['ahorro remunerado.', () => openAddInvestmentAccountModal(true)], ['inversión.', () => openAddInvestmentAccountModal()]]);
        }
        function openCuentaMovil(k) {
            const nombre = financePro.accounts[k]?.name || k, ultimos = financeProOrdenados().filter(t => t.account === k || t.transferTo === k).slice(0, 6);
            openSheet({ mode: 'detalle', content: `
                <div class="modal-title">${escapeHtml(nombre)}.</div>
                <div class="cta-hoja-saldo">${financeMoney(financeProAccountBalance(k))}</div>
                <div class="cta-hoja-acc">
                    <button class="btn-modal-primary" onclick="openFinanceProTransactionModal(null,'${jsAttr(k)}')">+ movimiento.</button>
                    <button class="btn-secondary" onclick="openFinanceProBalanceAdjustModal('${jsAttr(k)}')">ajustar el saldo.</button>
                </div>
                ${ultimos.length ? `<div class="m-lista">${ultimos.map(mobileFinFilaMov).join('')}</div>` : '<p class="tud-vacio">todavía no hay movimientos en esta cuenta.</p>'}` });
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

        // Si el recorrido de la cuenta trae sus intereses, mandan ellos: sumarlos a los apuntados sueltos los contaría dos veces.
        function invInteresesFiscales(acc) {
            const l = (acc.libro?.eventos || []).filter(e => e.tipo === 'interes' || e.tipo === 'retencion');
            if (!l.some(e => e.tipo === 'interes')) return acc.intereses || [];
            return l.map(e => e.tipo === 'interes' ? { fecha: e.fecha, bruto: e.importe, retencion: 0, neto: e.importe } : { fecha: e.fecha, bruto: 0, retencion: e.importe, neto: -e.importe });
        }

        function invResumenFiscalDatos(anio) {
            const pref = String(anio || new Date().getFullYear());
            const cuentas = financeProfile.investmentAccounts || [];
            const interesesPorCuenta = [];
            let totBruto = 0, totRet = 0, totNeto = 0;
            cuentas.forEach(acc => {
                const lista = invInteresesFiscales(acc).filter(i => String(i.fecha || '').startsWith(pref));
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
                if (acc.libro) invLibroCalcular(acc.libro).ventas.filter(v => v.fecha.startsWith(pref)).forEach(v => { totGanancia = invRedondo(totGanancia + v.ganancia); ventas.push({ cuenta: acc.name, simbolo: '', ...v }); });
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
                invInteresesFiscales(a).forEach(i => { if (/^\d{4}/.test(i.fecha || '')) anios.add(i.fecha.slice(0, 4)); });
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
                        <select class="modal-input inv-mes-sel" onchange="openResumenFiscal(this.value)" aria-label="Año fiscal">
                            ${d.anios.map(a => `<option value="${escapeHtml(a)}" ${a === d.anio ? 'selected' : ''}>${escapeHtml(a)}</option>`).join('')}
                        </select>
                        <button class="modal-close" onclick="closeModal()"><i class='ico ico-x' aria-hidden=true></i></button>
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
