        // ============================================================
        //  RENDER: INVESTMENTS
        // ============================================================
        // ============================================================
        //  FINANZAS: HUB
        // ============================================================
        // toLocaleString con opciones crea un formateador nuevo en cada
        // llamada, y Finanzas formatea decenas de importes y meses por
        // pintado: se crean una sola vez y se reutilizan (mismo resultado).
        const FMT_EUROS = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        const FMT_MES_ANIO = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' });

        function financeMoney(value) {
            return FMT_EUROS.format(Number(value || 0)) + '\u00a0€';
        }

        function financeMonthKey(date = new Date()) {
            return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        }

        function financeMonthLabel(key) {
            const [y, m] = String(key).split('-').map(Number);
            if (!y || !m) return key;
            return FMT_MES_ANIO.format(new Date(y, m - 1, 1));
        }

        // Tres cifras con nombre fijo (auditoría F-02): antes cada pantalla sumaba su propio trozo de financePro y
        // financeProfile, y el total de un snapshot no cuadraba con sus cuentas.
        //   saldoLiquido: lo que hay hoy en todas las cuentas de Finanzas (financePro.accounts), solo lo ya contabilizado.
        //     El saldo que se escribía a mano en el sistema antiguo (financeProfile.cash) ya no se usa.
        //   patrimonioOperativo: saldo líquido + inversión + fondo de emergencia. Es «el patrimonio» y su objetivo.
        //   activosTotales: patrimonio operativo + reserva de vacaciones + cuentas a mano (customAccounts).
        // Todas a céntimos, para que las piezas sumen exactamente su total.
        function finRedondo(n) {
            return Math.round((Number(n) || 0) * 100) / 100;
        }

        function fondoEmergenciaCuentas() {
            return finRedondo((financeProfile.investmentAccounts || [])
                .filter(a => a.esEmergencia && a.enPatrimonio !== false)
                .reduce((s, a) => s + investmentAccountValue(a), 0));
        }

        function fondoEmergenciaTotal() {
            return finRedondo(finRedondo(financeProfile.emergency) + fondoEmergenciaCuentas());
        }

        function saldoLiquido() {
            const pro = typeof financeProSaldos === 'function' ? Object.values(financeProSaldos()).reduce((s, v) => s + v, 0) : 0;
            const conj = typeof saldoConjuntasTotal === 'function' ? saldoConjuntasTotal() : 0;
            return finRedondo(pro + conj);
        }

        function patrimonioOperativo() {
            return finRedondo(saldoLiquido() + finRedondo(financeProfile.invested) + fondoEmergenciaTotal());
        }

        function activosTotales() {
            return finRedondo(getAllAccounts().reduce((s, a) => s + a.balance, 0));
        }

        function financeTargetTotal() {
            return Number(financeProfile.cashTarget || 0) + Number(financeProfile.investedTarget || 0) + Number(financeProfile.emergencyTarget || 0);
        }

        function financeRecurringTotal() {
            return entries.filter(e => cobroEsRecurrente(e) && e.active !== false).reduce((s, e) => s + cobroAlMes(e), 0);
        }

        // Todas las cuentas con saldo: las 4 fijas de siempre + las que el
        // usuario haya añadido. "key" identifica cada una para usarla en
        // financeSnapshot y en las líneas configurables de la gráfica.
        function getAllAccounts() {
            return [
                { key: 'cash', label: 'Tus cuentas', balance: saldoLiquido() },
                { key: 'emergency', label: 'Fondo de emergencia', balance: fondoEmergenciaTotal() },
                { key: 'vacation', label: 'Reserva de vacaciones', balance: finRedondo(financeProfile.vacation) },
                ...(Number(financeProfile.estabilizacion?.saldo) > 0 ? [{ key: 'estabilizacion', label: 'Reserva de estabilización', balance: finRedondo(financeProfile.estabilizacion.saldo) }] : []),
                { key: 'invested', label: 'Inversiones', balance: finRedondo(financeProfile.invested) },
                ...(Number(financeProfile.investedFuera) > 0 ? [{ key: 'investedFuera', label: 'Inversión fuera del patrimonio', balance: finRedondo(financeProfile.investedFuera) }] : []),
                ...(financeProfile.customAccounts || []).map(a => ({ key: a.id, label: a.name, balance: finRedondo(a.balance) }))
            ];
        }

        // total es el patrimonio operativo (cash + invested + emergency) y activos, la suma de accounts.
        function financeSnapshot() {
            const accounts = {};
            getAllAccounts().forEach(a => { accounts[a.key] = a.balance; });
            const cash = accounts.cash, invested = accounts.invested, emergency = accounts.emergency;
            return {
                month: financeMonthKey(),
                date: new Date().toISOString(),
                cash, invested, emergency,
                vacation: accounts.vacation,
                safe: finRedondo(cash + emergency),
                total: finRedondo(cash + invested + emergency),
                activos: finRedondo(Object.values(accounts).reduce((s, v) => s + v, 0)),
                accounts
            };
        }

        // Mantiene siempre un punto para el mes en curso en el histórico,
        // arrancando con las cifras en vivo. Si el mes ya cambió desde el
        // último registro, crea el nuevo punto (el mes anterior queda
        // "congelado" tal y como estaba) sin necesidad de acción manual.
        function ensureCurrentMonthHistory() {
            const month = financeMonthKey();
            const history = Array.isArray(financeProfile.history) ? financeProfile.history : [];
            const i = history.findIndex(h => h.month === month);
            if (i >= 0) {
                const nueva = financeSnapshot(), vieja = history[i];
                if (['cash', 'invested', 'emergency', 'vacation', 'activos'].every(k => Math.abs(Number(vieja[k] || 0) - Number(nueva[k] || 0)) < 0.005)) return false;
                history[i] = { ...vieja, ...nueva };
                return true;
            }
            financeProfile.history = [...history, financeSnapshot()]
                .sort((a, b) => String(a.month).localeCompare(String(b.month)))
                .slice(-36);
            return true;
        }

        function financePctChange(current, previous) {
            if (previous === null || previous === undefined || Number(previous) === 0) return null;
            return ((Number(current) - Number(previous)) / Math.abs(Number(previous))) * 100;
        }

        const FINANCE_EYE_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M1.1 12S4.8 5 12 5s10.9 7 10.9 7-3.7 7-10.9 7-10.9-7-10.9-7z"/><circle cx="12" cy="12" r="3"/></svg>';
        const FINANCE_EYE_OFF_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.6 10.6 0 0 1 12 5c6 0 9.5 5.5 9.9 7a10.9 10.9 0 0 1-3 3.9M6.2 6.2C3.6 7.9 1.9 10.7 1.1 12c.7 1.2 4.2 7 10.9 7 1.6 0 3-.3 4.2-.8"/><path d="M9.5 9.7a3 3 0 0 0 4.2 4.2"/></svg>';

        // Iconos de las cuentas de Finanzas — mismo trazo/estilo que los
        // iconos de ojo de arriba, para que todo el dashboard comparta un
        // único lenguaje visual (stroke, sin relleno).
        const FINANCE_ICON_CASH = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="6" width="19" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.4"/><path d="M6 9h.01M18 15h.01"/></svg>';
        const FINANCE_ICON_TREND = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 16.5l6.2-6.2 4 4L21 6.5"/><path d="M15 6.5h6v6"/></svg>';
        const FINANCE_ICON_CARD = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5.5" width="19" height="13" rx="2.5"/><path d="M2.5 10h19"/><path d="M6 14.5h4"/></svg>';
        const FINANCE_ICON_STAR = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5l2.95 6.1 6.55.7-4.9 4.5 1.3 6.5L12 16.9l-5.9 3.4 1.3-6.5-4.9-4.5 6.55-.7z"/></svg>';
        const FINANCE_ICON_TARGET = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.7"/><circle cx="12" cy="12" r="0.9" fill="currentColor"/></svg>';
        const FINANCE_ICON_CHART = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 21V10M11 21V4M18 21v-7"/><path d="M2.5 21h19"/></svg>';
        const FINANCE_ICON_GLOBE = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.8 2.5 4.3 5.7 4.3 9s-1.5 6.5-4.3 9c-2.8-2.5-4.3-5.7-4.3-9s1.5-6.5 4.3-9z"/></svg>';
        const FINANCE_ICON_SWAP = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3v14M7 17l-3.5-3.5M7 17l3.5-3.5"/><path d="M17 21V7M17 7l3.5 3.5M17 7l-3.5 3.5"/></svg>';
        const FINANCE_ICON_STATS = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="M7 15l4-5 3 3 5-7"/></svg>';

        // Iconos propios de los botones de "Planificación a futuro" — sólidos
        // (fill, no stroke), pensados para verse grandes y de alto contraste
        // sobre el fondo de la tarjeta, al estilo de las tarjetas de
        // referencia (nombre arriba, icono grande abajo).
        const FINANCE_ICON_PULSE = '<svg viewBox="0 0 120 80" fill="currentColor"><rect x="2" y="6" width="15" height="68" rx="7.5"/><rect x="23" y="13" width="15" height="54" rx="7.5"/><rect x="44" y="20" width="13" height="40" rx="6.5"/><rect x="63" y="27" width="11" height="26" rx="5.5"/><rect x="80" y="32" width="9" height="16" rx="4.5"/><rect x="95" y="35.5" width="7" height="9" rx="3.5"/></svg>';
        const FINANCE_ICON_GROWTH_BARS = '<svg viewBox="0 0 100 80" fill="currentColor"><rect x="2" y="50" width="22" height="28" rx="9"/><rect x="32" y="28" width="22" height="50" rx="9"/><rect x="62" y="2" width="22" height="76" rx="9"/></svg>';
        const FINANCE_ICON_CROSSHAIR = '<svg viewBox="0 0 100 100" fill="none"><rect x="45" y="1" width="10" height="20" rx="5" fill="currentColor"/><rect x="45" y="79" width="10" height="20" rx="5" fill="currentColor"/><rect x="1" y="45" width="20" height="10" rx="5" fill="currentColor"/><rect x="79" y="45" width="20" height="10" rx="5" fill="currentColor"/><circle cx="50" cy="50" r="23" stroke="currentColor" stroke-width="9"/><circle cx="50" cy="50" r="9" fill="currentColor"/></svg>';
        const FINANCE_ICON_ARROW_UP = '<svg viewBox="0 0 100 100" fill="none"><path d="M25 75 L75 25 M50 22 H78 V50" stroke="currentColor" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/></svg>';
        // Misma familia sólida/geométrica que los tres anteriores, para las
        // 4 TARJETA BITACORA de "Otros ahorros" (fondo de emergencia,
        // vacaciones, gastos recurrentes, coleccionables) — inspirados en
        // las 4 referencias que se pidió replicar.
        const FINANCE_ICON_ASTERISK_BOLD = '<svg viewBox="0 0 100 100" fill="currentColor"><path d="M44 2 H56 V38 L84 18 L90 28 L60 46 L90 64 L84 74 L56 56 V98 H44 V56 L16 74 L10 64 L40 46 L10 28 L16 18 L44 38 Z"/></svg>';
        const FINANCE_ICON_FAN_BOLD = '<svg viewBox="0 0 100 100" fill="currentColor"><g transform="translate(50,96)"><path d="M0 0 L-6 -84 Q0 -91 6 -84 Z" transform="rotate(-60)"/><path d="M0 0 L-6 -84 Q0 -91 6 -84 Z" transform="rotate(-36)"/><path d="M0 0 L-6 -84 Q0 -91 6 -84 Z" transform="rotate(-12)"/><path d="M0 0 L-6 -84 Q0 -91 6 -84 Z" transform="rotate(12)"/><path d="M0 0 L-6 -84 Q0 -91 6 -84 Z" transform="rotate(36)"/><path d="M0 0 L-6 -84 Q0 -91 6 -84 Z" transform="rotate(60)"/></g></svg>';
        const FINANCE_ICON_REFRESH_BOLD = '<svg viewBox="0 0 100 100" fill="none"><path d="M50 12 A38 38 0 0 1 88 50" stroke="currentColor" stroke-width="13" stroke-linecap="round"/><path d="M50 88 A38 38 0 0 1 12 50" stroke="currentColor" stroke-width="13" stroke-linecap="round"/><path d="M78 30 L91 27 L93 42 Z" fill="currentColor"/><path d="M22 70 L9 73 L7 58 Z" fill="currentColor"/></svg>';
        const FINANCE_ICON_CLUSTER_BOLD = (() => {
            const petal = '<circle cx="50" cy="18" r="9"/><rect x="46" y="26" width="8" height="14" rx="4"/>';
            const angles = [0, 60, 120, 180, 240, 300];
            return `<svg viewBox="0 0 100 100" fill="currentColor"><circle cx="50" cy="50" r="12"/>${angles.map(a => `<g transform="rotate(${a} 50 50)">${petal}</g>`).join('')}</svg>`;
        })();

        // ============================================================
        //  FINANZAS PRO — iconos de categoría: el set dibujado por el
        //  usuario (rejilla de 48, relleno con borde de 1,5 redondeado y
        //  algunos trazos de 3,5 sin relleno). Se copian tal cual.
        // ============================================================
        function financeProSvgIcon(inner) {
            return `<svg viewBox="0 0 48 48" width="16" height="16" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round">${inner}</svg>`;
        }
        const FINANCE_PRO_CATEGORY_ICON_SET = [
            { key: 'food', label: 'Comida y bebida', svg: financeProSvgIcon('<rect x="14" y="5" width="4" height="9" rx="2"/><rect x="24" y="5" width="4" height="9" rx="2"/><path d="M7 19h26v5a13 13 0 0 1-26 0z"/><path d="M33 24h3a5 5 0 0 1 0 10h-4" stroke="currentColor" stroke-width="3.5" fill="none" stroke-linecap="butt"/>') },
            { key: 'home', label: 'Vivienda', svg: financeProSvgIcon('<path fill-rule="evenodd" d="M24 5 5 21v22h38V21zM18.5 43v-8a5.5 5.5 0 0 1 11 0v8z"/>') },
            { key: 'car', label: 'Transporte', svg: financeProSvgIcon('<path d="M13 24l3.5-10a2 2 0 0 1 1.9-1.4h11.2a2 2 0 0 1 1.9 1.4L35 24z"/><rect x="5" y="27" width="38" height="10" rx="5"/><circle cx="14" cy="38" r="5"/><circle cx="34" cy="38" r="5"/>') },
            { key: 'bag', label: 'Compras', svg: financeProSvgIcon('<path d="M9 21h13v22H13a4 4 0 0 1-4-4z"/><path d="M26 21h13v18a4 4 0 0 1-4 4H26z"/><path d="M17 20v-4a7 7 0 0 1 14 0v4" stroke="currentColor" stroke-width="3.5" fill="none" stroke-linecap="butt"/>') },
            { key: 'ticket', label: 'Ocio', svg: financeProSvgIcon('<path fill-rule="evenodd" d="M8 12h32a3 3 0 0 1 3 3v6a4 4 0 0 0 0 8v6a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3v-6a4 4 0 0 0 0-8v-6a3 3 0 0 1 3-3zM27 17h3v4h-3zM27 23h3v4h-3zM27 29h3v4h-3z"/>') },
            { key: 'heart', label: 'Salud', svg: financeProSvgIcon('<path fill-rule="evenodd" d="M24 42C9 32 5 24.5 5 17.5a9.5 9.5 0 0 1 19-3.5 9.5 9.5 0 0 1 19 3.5C43 24.5 39 32 24 42zM22 19h4v5h5v4h-5v5h-4v-5h-5v-4h5z"/>') },
            { key: 'phone', label: 'Comunicación', svg: financeProSvgIcon('<path fill-rule="evenodd" d="M19 5h10a6 6 0 0 1 6 6v26a6 6 0 0 1-6 6H19a6 6 0 0 1-6-6V11a6 6 0 0 1 6-6zM18 11h12v19H18zM24 33.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"/>') },
            { key: 'bank', label: 'Comisiones e impuestos', svg: financeProSvgIcon('<circle cx="14" cy="14" r="8"/><circle cx="34" cy="34" r="8"/><path d="M35 7L13 41" stroke="currentColor" stroke-width="3.5" fill="none" stroke-linecap="butt"/>') },
            { key: 'book', label: 'Educación', svg: financeProSvgIcon('<path d="M22 12C18 9 10 8 5 10v26c5-2 13-1 17 2z"/><path d="M26 12c4-3 12-4 17-2v26c-5-2-13-1-17 2z"/>') },
            { key: 'family', label: 'Familia y mascotas', svg: financeProSvgIcon('<circle cx="15" cy="15" r="6.5"/><path d="M4 41a11 11 0 0 1 22 0z"/><circle cx="36.5" cy="21" r="5"/><path d="M29 41a7.5 7.5 0 0 1 15 0z"/>') },
            { key: 'briefcase', label: 'Sueldo / trabajo', svg: financeProSvgIcon('<path d="M7 17h34a3 3 0 0 1 3 3v6H4v-6a3 3 0 0 1 3-3z"/><path d="M4 29h40v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z"/><path d="M18 16v-2a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v2" stroke="currentColor" stroke-width="3.5" fill="none" stroke-linecap="butt"/><rect x="21" y="24" width="6" height="8" rx="2"/>') },
            { key: 'coin', label: 'Ingreso extra', svg: financeProSvgIcon('<rect x="7" y="7" width="27" height="9" rx="4.5"/><rect x="14" y="19" width="27" height="9" rx="4.5"/><rect x="7" y="31" width="27" height="9" rx="4.5"/><circle cx="40" cy="12" r="3.5"/>') },
            { key: 'trend', label: 'Inversiones', svg: financeProSvgIcon('<rect x="6" y="27" width="9" height="15" rx="4.5"/><rect x="19.5" y="17" width="9" height="25" rx="4.5"/><rect x="33" y="6" width="9" height="36" rx="4.5"/>') },
            { key: 'gift', label: 'Regalos', svg: financeProSvgIcon('<circle cx="17" cy="9" r="4.5"/><circle cx="31" cy="9" r="4.5"/><rect x="6" y="15" width="16.5" height="8" rx="3"/><rect x="25.5" y="15" width="16.5" height="8" rx="3"/><rect x="9" y="26" width="13.5" height="16" rx="3"/><rect x="25.5" y="26" width="13.5" height="16" rx="3"/>') },
            { key: 'repeat', label: 'Reembolsos', svg: financeProSvgIcon('<path d="M10 24A14 14 0 0 1 33 13.3" stroke="currentColor" stroke-width="3.5" fill="none" stroke-linecap="butt"/><path d="M36.9 8.7L38.4 17.8 29.1 17.9z"/><path d="M38 24A14 14 0 0 1 15 34.7" stroke="currentColor" stroke-width="3.5" fill="none" stroke-linecap="butt"/><path d="M11.1 39.3L9.6 30.2 18.9 30.1z"/>') },
            { key: 'plane', label: 'Viajes', svg: financeProSvgIcon('<path d="M24 4c2 0 3.5 2 3.5 5v10l14 9v5l-14-4v8l4 3v3.5L24 38.5 16.5 43.5V40l4-3v-8l-14 4v-5l14-9V9c0-3 1.5-5 3.5-5z"/>') },
            { key: 'paw', label: 'Mascotas', svg: financeProSvgIcon('<path d="M24 25c-7 0-12 6-12 10.5 0 3 2.5 4.5 5 4.5 2.5 0 4-1.5 7-1.5s4.5 1.5 7 1.5c2.5 0 5-1.5 5-4.5C36 31 31 25 24 25z"/><ellipse cx="10.5" cy="23" rx="4" ry="5.5"/><ellipse cx="18.5" cy="13.5" rx="4.3" ry="6"/><ellipse cx="29.5" cy="13.5" rx="4.3" ry="6"/><ellipse cx="37.5" cy="23" rx="4" ry="5.5"/>') },
            { key: 'dumbbell', label: 'Deporte', svg: financeProSvgIcon('<rect x="14" y="21" width="20" height="6"/><rect x="8" y="12" width="7" height="24" rx="3.5"/><rect x="33" y="12" width="7" height="24" rx="3.5"/><rect x="3" y="18" width="3.5" height="12" rx="1.75"/><rect x="41.5" y="18" width="3.5" height="12" rx="1.75"/>') },
            { key: 'laptop', label: 'Tecnología', svg: financeProSvgIcon('<path fill-rule="evenodd" d="M12 9h24a4 4 0 0 1 4 4v18a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4V13a4 4 0 0 1 4-4zM14 15h20v12H14z"/><path d="M3 38h42v1a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5z"/>') },
            { key: 'sparkle', label: 'Bienestar y belleza', svg: financeProSvgIcon('<path d="M22 5c1.5 11 5 14.5 16 19-11 4.5-14.5 8-16 19-1.5-11-5-14.5-16-19 11-4.5 14.5-8 16-19z"/><path d="M38 4c.6 4 2 5.4 5 6-3 .6-4.4 2-5 6-.6-4-2-5.4-5-6 3-.6 4.4-2 5-6z"/><path d="M39 33c.5 3 1.5 4 4 4.5-2.5.5-3.5 1.5-4 4.5-.5-3-1.5-4-4-4.5 2.5-.5 3.5-1.5 4-4.5z"/>') },
            { key: 'key', label: 'Alquileres', svg: financeProSvgIcon('<path fill-rule="evenodd" d="M14 14a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM14 20.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z"/><rect x="22" y="21.5" width="22" height="5" rx="2.5"/><rect x="33" y="27" width="4" height="8" rx="2"/><rect x="40" y="27" width="4" height="6" rx="2"/>') },
            { key: 'star', label: 'Coleccionables', svg: financeProSvgIcon('<polygon stroke-width="4.5" points="24,7 29,18.1 41.1,19.4 32.1,27.6 34.6,39.6 24,33.5 13.4,39.6 15.9,27.6 6.9,19.4 19,18.1"/>') },
            { key: 'fuel', label: 'Gasolina', svg: financeProSvgIcon('<path fill-rule="evenodd" d="M11 5h18a3 3 0 0 1 3 3v33H8V8a3 3 0 0 1 3-3zM14 10h12v9H14z"/><rect x="5" y="42" width="30" height="4" rx="2"/><path d="M32 18h2.5a3.5 3.5 0 0 1 3.5 3.5V34a2.5 2.5 0 0 0 5 0V20l-5-5" stroke="currentColor" stroke-width="3.5" fill="none" stroke-linecap="butt"/>') },
            { key: 'other', label: 'Otros', svg: financeProSvgIcon('<rect x="6" y="6" width="16" height="16" rx="5"/><circle cx="34" cy="14" r="8"/><circle cx="14" cy="34" r="8"/><rect x="26" y="26" width="16" height="16" rx="5"/>') }
        ];
        function financeProCategoryIconSvg(key) {
            return (FINANCE_PRO_CATEGORY_ICON_SET.find(i => i.key === key) || FINANCE_PRO_CATEGORY_ICON_SET[FINANCE_PRO_CATEGORY_ICON_SET.length - 1]).svg;
        }

        // Cabecera de panel con icono de color — mismo lenguaje visual que
        // las tarjetas de cuentas, para que cada panel de Finanzas se
        // identifique de un vistazo (gráfica, previsión, inversión, metas).
        function financePanelHeadIcon(iconSvg, iconClass, kicker, title) {
            return `<div class="finance-panel-head-icon"><div class="finance-metric-icon ${iconClass}" style="width:32px;height:32px;margin:0">${iconSvg}</div><div><h3>${escapeHtml(title)}</h3><div class="finance-kicker">${escapeHtml(kicker)}</div></div></div>`;
        }

        // Con las cifras ocultas se tapa cualquier importe o porcentaje que se pinte, esté donde esté. Antes se iban
        // añadiendo clases a una lista y cada pantalla nueva dejaba alguno a la vista.
        const FINANCE_CIFRA = /[+\-−]?\s?\d[\d.,]*\s?(?:€|%)/;
        const FINANCE_EUROS = /[+\-−]?\s?\d[\d.,]*\s?€/;
        function financeTaparCifras(raiz, cifra = FINANCE_CIFRA) {
            const nodos = [], paso = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
            while (paso.nextNode()) { const n = paso.currentNode; if (cifra.test(n.nodeValue) && !n.parentElement.closest('.cifra, option, script, style, textarea')) nodos.push(n); }
            nodos.forEach(n => {
                if (n.parentElement.closest('svg')) { n.parentElement.classList.add('cifra'); return; }
                const partes = n.nodeValue.split(new RegExp(`(${cifra.source})`)), trozo = document.createDocumentFragment();
                partes.forEach((p, i) => {
                    if (!p) return;
                    if (i % 2 === 0) { trozo.append(p); return; }
                    const s = document.createElement('span'); s.className = 'cifra'; s.textContent = p; trozo.append(s);
                });
                n.replaceWith(trozo);
            });
        }
        // Se vigila Finanzas entera (también sus ventanas y la versión móvil) y, fuera de ella, el dinero de Panorama y del
        // inicio del móvil. Se llama al acabar cada pintado: al salir de Finanzas deja de mirar.
        let financeVigia = null;
        function financeVigilarCifras() {
            financeVigia?.disconnect();
            financeVigia = null;
            document.body.classList.toggle('cifras-ocultas', blurFinances);
            if (!blurFinances) return;
            const enFinanzas = currentView === 'finances', movil = mobileStandaloneActive;
            if (!enFinanzas && currentView !== 'home' && !(movil && currentView === 'calendar')) return;
            const cifra = enFinanzas ? FINANCE_CIFRA : FINANCE_EUROS;
            const raices = [document.getElementById(movil ? 'mobile-shell' : 'content'), enFinanzas && document.getElementById('modal-container')].filter(Boolean);
            const mirar = () => raices.forEach(r => financeVigia.observe(r, { childList: true, subtree: true, characterData: true }));
            financeVigia = new MutationObserver(cambios => {
                const tocados = new Set();
                cambios.forEach(c => { if (c.type === 'characterData') tocados.add(c.target.parentElement); else if (c.addedNodes.length) tocados.add(c.target); });
                financeVigia.disconnect();
                tocados.forEach(n => { if (n?.isConnected) financeTaparCifras(n, cifra); });
                mirar();
            });
            raices.forEach(r => financeTaparCifras(r, cifra));
            mirar();
        }

        // Cambia solo la clase "blurred" y el icono del botón sobre el DOM ya
        // pintado (en vez de volver a llamar a render(), que sustituiría
        // todo el contenido y perdería la animación de transición del blur).
        async function toggleBlurFinances() {
            blurFinances = !blurFinances;
            const dash = document.querySelector('.finance-dashboard');
            if (dash) {
                dash.classList.toggle('blurred', blurFinances);
                financeVigilarCifras();
                const btn = dash.querySelector('.finance-blur-toggle');
                if (btn) {
                    btn.title = blurFinances ? 'Mostrar cifras' : 'Ocultar cifras';
                    btn.innerHTML = blurFinances ? FINANCE_EYE_OFF_ICON : FINANCE_EYE_ICON;
                }
            } else {
                render();
            }
            try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        // Sustituye (o crea) el punto del mes en curso en el histórico por
        // uno fresco con las cifras en vivo. Se llama desde cualquier sitio
        // que edite una cuenta fuera del flujo de "Actualizar este mes",
        // para que la gráfica nunca se quede desincronizada de lo que el
        // usuario ve en las tarjetas.
        function refreshCurrentMonthSnapshot() {
            const snap = financeSnapshot();
            const history = Array.isArray(financeProfile.history) ? financeProfile.history : [];
            const withoutCurrent = history.filter(h => h.month !== snap.month);
            financeProfile.history = [...withoutCurrent, snap].sort((a, b) => String(a.month).localeCompare(String(b.month))).slice(-36);
        }

        async function saveFinanceDashboard() {
            refreshCurrentMonthSnapshot();
            try { await saveData(); showToast('Finanzas actualizadas'); render(); }
            catch (e) { console.error(e); showToast('No se pudieron guardar las finanzas', true); }
        }

        // ============================================================
        //  CUENTAS (minimalista): Fondo indexado + Gastos recurrentes
        // ============================================================
        function openFinanceTargetEditor() {
            const liq = saldoLiquido(), emer = fondoEmergenciaTotal(), inv = finRedondo(financeProfile.invested);
            const actual = patrimonioOperativo();
            const target = financeTargetTotal();
            const pct = target > 0 ? Math.min(100, Math.round(actual / target * 100)) : 0;
            const cam = typeof finResCaminoObjetivo === 'function' ? finResCaminoObjetivo() : null;
            let diagnostico = 'Define tus metas por bloque para ver si tu ritmo actual te lleva a ellas.';
            if (target > 0) {
                if (actual >= target) diagnostico = `Objetivo alcanzado (${financeMoney(actual)} de ${financeMoney(target)}). Puedes subir tu meta para el próximo tramo.`;
                else if (cam && cam.ritmo > 0) {
                    const m = cam.mesesHasta;
                    const sugerido12 = finRedondo(actual + cam.ritmo * 12);
                    const tono = m <= 24 ? 'Objetivo bien ajustado a tu ritmo.' : m <= 48 ? 'Objetivo exigente pero alcanzable si mantienes el ritmo.' : `Objetivo muy largo plazo (${m} meses). A tu ritmo (+${financeMoney(cam.ritmo)}/mes), una meta realista a 1 año sería ${financeMoney(sugerido12)}.`;
                    diagnostico = `A tu ritmo de los últimos meses (+${financeMoney(cam.ritmo)}/mes), llegarías en unos ${m} ${m === 1 ? 'mes' : 'meses'}. ${tono}`;
                } else {
                    diagnostico = `Te faltan ${financeMoney(target - actual)}. En los últimos meses tu patrimonio no ha crecido de media; revisa si la meta está ajustada o prioriza el ahorro mensual.`;
                }
            }
            showModal(`
                <div class="modal-title">objetivo de patrimonio.</div>
                <div style="margin-bottom:14px;padding:12px 14px;border-radius:10px;background:var(--bg-main);border:1px solid var(--border-subtle)">
                    <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:6px">
                        <span style="font-size:12px;color:var(--text-secondary)">progreso actual.</span>
                        <b>${financeMoney(actual)}${target > 0 ? ` / ${financeMoney(target)} (${pct} %)` : ''}</b>
                    </div>
                    ${target > 0 ? `<div style="height:6px;border-radius:4px;background:var(--border-subtle);overflow:hidden;margin-bottom:8px"><div style="height:100%;width:${pct}%;background:var(--text-primary)"></div></div>` : ''}
                    <div style="font-size:12px;color:var(--text-secondary);line-height:1.45">${escapeHtml(diagnostico)}</div>
                </div>
                <div class="modal-label">Tus cuentas líquidas (€), hoy ${financeMoney(liq)}</div>
                <input id="finance-target-cash" class="modal-input" type="number" min="0" step="0.01" value="${Number(financeProfile.cashTarget || 0)}">
                <div class="modal-label">Fondo de emergencia (€), hoy ${financeMoney(emer)}</div>
                <input id="finance-target-emergency" class="modal-input" type="number" min="0" step="0.01" value="${Number(financeProfile.emergencyTarget || 0)}">
                <div class="modal-label">Inversión (€), hoy ${financeMoney(inv)}</div>
                <input id="finance-target-invested" class="modal-input" type="number" min="0" step="0.01" value="${Number(financeProfile.investedTarget || 0)}">
                <button class="btn-modal-primary" style="margin-top:8px" onclick="saveFinanceTargetEditor()">guardar objetivo.</button>
            `);
        }

        async function saveFinanceTargetEditor() {
            financeProfile.cashTarget = Math.max(0, Number(document.getElementById('finance-target-cash')?.value) || 0);
            financeProfile.emergencyTarget = Math.max(0, Number(document.getElementById('finance-target-emergency')?.value) || 0);
            financeProfile.investedTarget = Math.max(0, Number(document.getElementById('finance-target-invested')?.value) || 0);
            closeModal();
            await saveFinanceDashboard();
        }

        function openRecurringExpensesModal() {
            showModal(`
                <div class="modal-title">Gastos recurrentes</div>
                <div class="finance-recurring-modal-cols">
                    ${renderRecurringColumn('subscription','Suscripciones',"<i class='ico ico-repetir' aria-hidden=true></i>")}
                    ${renderRecurringColumn('fixed_expense','Gastos fijos',"<i class='ico ico-lista' aria-hidden=true></i>")}
                </div>
                <button class="btn-secondary" style="width:auto;margin-top:16px" onclick="closeModal()">cerrar.</button>
            `);
        }

        function financeCollectiblesTotal() {
            return (Array.isArray(collectibles) ? collectibles : []).reduce((s, c) => s + (Number(c.value) || 0), 0);
        }

        // ============================================================
        //  CORREGIR REGISTROS: permite rellenar/ajustar a mano los
        //  3 meses anteriores de la gráfica (el mes en curso se
        //  actualiza solo con ensureCurrentMonthHistory).
        // ============================================================
        function financeRecentEditableMonths() {
            const months = [];
            const now = new Date();
            for (let i = 1; i <= 3; i++) {
                months.push(financeMonthKey(new Date(now.getFullYear(), now.getMonth() - i, 1)));
            }
            return months;
        }

        function openFinanceHistoryCorrectionModal() {
            const months = financeRecentEditableMonths();
            const history = Array.isArray(financeProfile.history) ? financeProfile.history : [];
            const accounts = getAllAccounts();
            const rows = months.map(m => {
                const h = history.find(x => x.month === m);
                const acc = h && h.accounts && typeof h.accounts === 'object' ? h.accounts : {};
                const fields = accounts.map(a => `
                    <div>
                        <div class="modal-label">${escapeHtml(a.label)}</div>
                        <input class="modal-input finance-correction-input" data-month="${m}" data-field="${a.key}" type="number" min="0" step="0.01" value="${acc[a.key] !== undefined ? acc[a.key] : ''}" placeholder="0.00">
                    </div>`).join('');
                return `
                    <div class="finance-correction-row">
                        <div class="finance-correction-month">${escapeHtml(financeMonthLabel(m))}</div>
                        <div class="finance-correction-inputs">${fields}</div>
                    </div>`;
            }).join('');
            showModal(`
                <div class="modal-title">Corregir registros</div>
                <div class="finance-modal-note" style="margin-bottom:12px">Ajusta o rellena el saldo de cada cuenta para los 3 meses anteriores. Deja en blanco lo que no sepas. El mes actual se actualiza solo con tus cifras en vivo.</div>
                ${rows}
                <button class="btn-modal-primary" onclick="saveFinanceHistoryCorrection()">guardar correcciones.</button>
            `);
        }

        // Guarda un desglose por cuenta completo (igual que financeSnapshot())
        // para cada mes corregido — no solo "safe"/"total" — así cualquier
        // línea que el usuario configure en la gráfica (incluidas cuentas
        // propias o Inversión) tiene datos reales también en estos meses,
        // en vez de caer a 0 por no tener un desglose "accounts".
        // Punto de partida del desglose por cuenta de un mes histórico: si
        // ya tenía .accounts se reutiliza tal cual; si es un registro
        // antiguo sin desglose, se reconstruye desde sus campos planos
        // (cash/emergency/vacation/invested) en vez de partir de cero —
        // si no, corregir un solo campo borraría el resto a 0.
        function financeHistoryEntryAccountsBaseline(base) {
            if (base.accounts && typeof base.accounts === 'object') return { ...base.accounts };
            return { cash: base.cash, emergency: base.emergency, vacation: base.vacation, invested: base.invested };
        }

        async function saveFinanceHistoryCorrection() {
            const byMonth = {};
            document.querySelectorAll('.finance-correction-input').forEach(inp => {
                const m = inp.dataset.month, f = inp.dataset.field;
                byMonth[m] = byMonth[m] || {};
                byMonth[m][f] = inp.value === '' ? null : Math.max(0, Number(inp.value) || 0);
            });
            let history = Array.isArray(financeProfile.history) ? [...financeProfile.history] : [];
            Object.keys(byMonth).forEach(m => {
                const fields = byMonth[m];
                if (Object.values(fields).every(v => v === null)) return;
                const idx = history.findIndex(h => h.month === m);
                const base = idx >= 0 ? history[idx] : { month: m, date: new Date().toISOString() };
                const accounts = financeHistoryEntryAccountsBaseline(base);
                Object.keys(fields).forEach(key => { if (fields[key] !== null) accounts[key] = fields[key]; });
                const cash = Number(accounts.cash || 0);
                const emergency = Number(accounts.emergency || 0);
                const vacation = Number(accounts.vacation || 0);
                const invested = Number(accounts.invested || 0);
                const entry = { ...base, month: m, cash, emergency, vacation, invested, safe: cash + emergency, total: cash + emergency + invested, accounts };
                if (idx >= 0) history[idx] = entry; else history.push(entry);
            });
            financeProfile.history = history.sort((a, b) => String(a.month).localeCompare(String(b.month))).slice(-36);
            closeModal();
            try { await saveData(); showToast('Registros corregidos'); render(); }
            catch (e) { console.error(e); showToast('No se pudieron guardar los registros', true); }
        }

        // ============================================================
        //  MOVIMIENTOS: ingresos y gastos puntuales (sueldo, extras, compras...)
        //  Sustituye a "+ Ingreso puntual". Cada movimiento ajusta el
        //  Efectivo automáticamente y queda registrado en el historial.
        // ============================================================

        // ============================================================
        //  METAS DE AHORRO
        // ============================================================
        function openFinanceSavingsGoalModal(id) {
            const goal = id ? (financeProfile.savingsGoals || []).find(g => g.id === id) : null;
            showModal(`
                <div class="modal-title">${goal ? 'Editar meta' : 'nueva meta de ahorro'}</div>
                <div class="modal-label">Nombre</div>
                <input id="savings-goal-name" class="modal-input" value="${goal ? escapeHtml(goal.name) : ''}" placeholder="Ej: Viaje a Japón">
                <div class="modal-label">Objetivo (€)</div>
                <input id="savings-goal-target" class="modal-input" type="number" min="0" step="0.01" value="${goal ? goal.target : ''}" placeholder="0.00">
                <div class="modal-label">Ahorrado hasta ahora (€)</div>
                <input id="savings-goal-current" class="modal-input" type="number" min="0" step="0.01" value="${goal ? goal.current : '0'}" placeholder="0.00">
                <button class="btn-modal-primary" onclick="saveFinanceSavingsGoal('${goal ? goal.id : ''}')">${goal ? 'Guardar' : 'Crear meta'}</button>
                ${goal ? `<button class="btn-secondary" style="margin-top:8px" onclick="deleteFinanceSavingsGoal('${goal.id}')">eliminar meta.</button>` : ''}
            `);
            enfocarSiTeclado(() => document.getElementById('savings-goal-name'));
        }

        async function saveFinanceSavingsGoal(id) {
            const name = document.getElementById('savings-goal-name')?.value.trim();
            const target = Number(document.getElementById('savings-goal-target')?.value);
            const current = Number(document.getElementById('savings-goal-current')?.value) || 0;
            if (!name || !(target > 0)) { showToast('Indica nombre y objetivo válidos', true); return; }
            financeProfile.savingsGoals = Array.isArray(financeProfile.savingsGoals) ? financeProfile.savingsGoals : [];
            if (id) {
                const goal = financeProfile.savingsGoals.find(g => g.id === id);
                if (goal) { goal.name = name; goal.target = target; goal.current = current; }
            } else {
                financeProfile.savingsGoals.push({ id: 'goal_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), name, target, current });
            }
            closeModal();
            await saveFinanceDashboard();
        }

        async function deleteFinanceSavingsGoal(id) {
            financeProfile.savingsGoals = (financeProfile.savingsGoals || []).filter(g => g.id !== id);
            closeModal();
            await saveFinanceDashboard();
        }

        function renderFinanceSavingsGoals() {
            const goals = financeProfile.savingsGoals || [];
            return `
            <section class="finance-panel" id="finance-savings-section">
                <div class="finance-panel-head">${financePanelHeadIcon(FINANCE_ICON_TARGET, 'fin-pink', 'A largo plazo', 'Metas de ahorro')}<button class="finance-icon-btn" title="Nueva meta" onclick="openFinanceSavingsGoalModal()">+</button></div>
                ${goals.length ? goals.map(g => {
                    const pct = g.target > 0 ? Math.min(100, (g.current / g.target) * 100) : 0;
                    return `
                    <div class="finance-budget-row" onclick="openFinanceSavingsGoalModal('${g.id}')">
                        <div class="finance-budget-row-head">
                            <span>${escapeHtml(g.name)}</span>
                            <span>${financeMoney(g.current)} / ${financeMoney(g.target)}</span>
                        </div>
                        <div class="finance-progress"><span style="width:${pct}%"></span></div>
                    </div>`;
                }).join('') : `<div class="finance-empty-line">Sin metas todavía. Añade una para ahorrar con un objetivo concreto en mente.</div>`}
            </section>`;
        }

        // ============================================================
        //  CUENTAS PROPIAS
        // ============================================================
        function openFinanceAccountsConfig() {
            showModal(`
                <div class="modal-title">Cuentas propias</div>
                <div style="font-size:12px;color:var(--text-secondary);margin-bottom:12px">Efectivo, Emergencia, Vacaciones e Inversión son fijas. Aquí puedes añadir otras con nombre y saldo libres (p. ej. "Cripto" o "Ahorro coche").</div>
                <div id="finance-custom-accounts-list">${renderFinanceCustomAccountsList()}</div>
                <div class="modal-label" style="margin-top:14px">Nueva cuenta</div>
                <input id="finance-new-account-name" class="modal-input" placeholder="Nombre">
                <input id="finance-new-account-balance" class="modal-input" type="number" step="0.01" placeholder="Saldo inicial (€)">
                <button class="btn-modal-primary" onclick="addFinanceCustomAccount()">+ añadir cuenta.</button>
            `);
        }

        function renderFinanceCustomAccountsList() {
            const accounts = financeProfile.customAccounts || [];
            if (!accounts.length) return `<div class="finance-empty-line">Aún no tienes cuentas propias.</div>`;
            return accounts.map(a => `
                <div class="finance-budget-row" style="display:flex;justify-content:space-between;align-items:center;cursor:default">
                    <span>${escapeHtml(a.name)}</span>
                    <span style="display:flex;gap:8px;align-items:center">
                        <strong style="font-variant-numeric:tabular-nums">${financeMoney(a.balance)}</strong>
                        <button class="btn-secondary" style="width:auto;padding:2px 8px;font-size:11px" onclick="openCustomAccountEditor('${a.id}', true)"><i class='ico ico-lapiz' aria-hidden=true></i></button>
                        <button class="btn-secondary" style="width:auto;padding:2px 8px;font-size:11px;color:var(--c-dc2626)" onclick="deleteFinanceCustomAccount('${a.id}')"><i class='ico ico-x' aria-hidden=true></i></button>
                    </span>
                </div>`).join('');
        }

        async function addFinanceCustomAccount() {
            const name = document.getElementById('finance-new-account-name')?.value.trim();
            const balance = Number(document.getElementById('finance-new-account-balance')?.value) || 0;
            if (!name) { showToast('Ponle un nombre a la cuenta', true); return; }
            financeProfile.customAccounts = financeProfile.customAccounts || [];
            financeProfile.customAccounts.push({ id: 'acc_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), name, balance });
            const list = document.getElementById('finance-custom-accounts-list');
            if (list) list.innerHTML = renderFinanceCustomAccountsList();
            document.getElementById('finance-new-account-name').value = '';
            document.getElementById('finance-new-account-balance').value = '';
            if (currentView === 'finances') render();
            try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        // returnToList: true cuando se abre desde dentro del modal "Cuentas
        // propias" (que se reemplazaría al abrir este modal encima) — así
        // saber si hay que volver a él al guardar, o simplemente cerrar.
        function openCustomAccountEditor(id, returnToList) {
            const acc = (financeProfile.customAccounts || []).find(a => a.id === id);
            if (!acc) return;
            window._customAcctEditorReturnToList = !!returnToList;
            showModal(`
                <div class="modal-title">Editar cuenta</div>
                <div class="modal-label">Nombre</div>
                <input id="edit-acc-name" class="modal-input" value="${escapeHtml(acc.name)}">
                <div class="modal-label">Saldo actual (€)</div>
                <input id="edit-acc-balance" class="modal-input" type="number" step="0.01" value="${Number(acc.balance || 0)}">
                <button class="btn-modal-primary" onclick="saveCustomAccountEditor('${id}')">guardar.</button>
                <button class="btn-secondary" style="margin-top:8px;color:var(--c-dc2626)" onclick="deleteFinanceCustomAccount('${id}')">eliminar cuenta.</button>
            `);
            enfocarSiTeclado(() => document.getElementById('edit-acc-name'));
        }

        async function saveCustomAccountEditor(id) {
            const acc = (financeProfile.customAccounts || []).find(a => a.id === id);
            if (!acc) return;
            const name = document.getElementById('edit-acc-name')?.value.trim();
            if (!name) { showToast('Ponle un nombre a la cuenta', true); return; }
            acc.name = name;
            acc.balance = Number(document.getElementById('edit-acc-balance')?.value) || 0;
            if (window._customAcctEditorReturnToList) openFinanceAccountsConfig(); else closeModal();
            if (currentView === 'finances') { refreshCurrentMonthSnapshot(); render(); }
            try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        async function deleteFinanceCustomAccount(id) {
            financeProfile.customAccounts = (financeProfile.customAccounts || []).filter(a => a.id !== id);
            // Quita también esa cuenta de cualquier línea de la gráfica que la usara.
            financeProfile.chartSeries = (financeProfile.chartSeries || [])
                .map(s => ({ ...s, accountKeys: s.accountKeys.filter(k => k !== id) }))
                .filter(s => s.accountKeys.length);
            const list = document.getElementById('finance-custom-accounts-list');
            if (list) list.innerHTML = renderFinanceCustomAccountsList();
            else if (window._customAcctEditorReturnToList) openFinanceAccountsConfig();
            else closeModal();
            if (currentView === 'finances') { refreshCurrentMonthSnapshot(); render(); }
            try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        function openMonthlyFinanceUpdate() {
            const monthKey = financeMonthKey();
            const fc = financeProfile.forecastProfile || {};
            const forecast = Number(financeProfile.salaryForecast?.[monthKey] || fc.salary || 0);
            const existingSalary = financeProfile.salaryReal?.[monthKey];
            window._financeUpdateBefore = patrimonioOperativo();

            showModal(`
                <div class="modal-title">Actualizar ${escapeHtml(financeMonthLabel(monthKey))}</div>
                <div style="font-size:12px;color:var(--text-secondary);margin-bottom:14px">Rellena solo lo que sepas ahora mismo: no hace falta que sea exacto ni completo.</div>

                <div class="modal-label">Sueldo recibido este mes${forecast > 0 ? ` (previsto: ${financeMoney(forecast)})` : ''}</div>
                <input id="mfu-salario" class="modal-input" type="number" step="0.01" placeholder="0.00" value="${existingSalary !== undefined ? existingSalary : (forecast || '')}">

                <div class="modal-label" style="margin-top:14px">Fondo de emergencia</div>
                <input id="mfu-emergency" class="modal-input" type="number" step="0.01" value="${financeProfile.emergency || 0}">
                <div class="modal-label" style="margin-top:8px">Vacaciones</div>
                <input id="mfu-vacation" class="modal-input" type="number" step="0.01" value="${financeProfile.vacation || 0}">

                <button class="btn-modal-primary" style="margin-top:16px" onclick="saveMonthlyFinanceUpdate('${monthKey}')">guardar actualización.</button>
            `);
        }

        async function saveMonthlyFinanceUpdate(monthKey) {
            const salario = Number(document.getElementById('mfu-salario')?.value);
            const emergency = Number(document.getElementById('mfu-emergency')?.value);
            const vacation = Number(document.getElementById('mfu-vacation')?.value);
            const before = window._financeUpdateBefore ?? patrimonioOperativo();

            // El sueldo real de cada mes se guarda aparte de la previsión,
            // para poder comparar "lo previsto" con "lo que de verdad cobré"
            // sin que uno pise al otro.
            if (salario > 0) {
                financeProfile.salaryReal = financeProfile.salaryReal || {};
                financeProfile.salaryReal[monthKey] = salario;
            }

            if (Number.isFinite(emergency)) financeProfile.emergency = Math.max(0, emergency);
            if (Number.isFinite(vacation)) financeProfile.vacation = Math.max(0, vacation);

            // El cierre mensual sustituye el snapshot automático de este mes
            // por uno fiel a lo que el usuario acaba de confirmar.
            const snap = financeSnapshot();
            financeProfile.history = Array.isArray(financeProfile.history) ? financeProfile.history : [];
            const idx = financeProfile.history.findIndex(h => h.month === monthKey);
            if (idx >= 0) financeProfile.history[idx] = snap; else financeProfile.history.push(snap);
            financeProfile.history.sort((a, b) => String(a.month).localeCompare(String(b.month)));

            financeProfile.ultimoCierreMensual = monthKey;
            const after = patrimonioOperativo();

            closeModal();
            render();
            try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }

            const delta = after - before;
            showModal(`
                <div class="modal-title">Actualización guardada</div>
                <div style="text-align:center;padding:12px 0">
                    <div style="font-size:12px;color:var(--text-secondary)">Patrimonio operativo</div>
                    <div style="font-size:24px;font-weight:700;margin:8px 0">De ${financeMoney(before)} a ${financeMoney(after)}</div>
                    <div style="font-size:15px;font-weight:600;color:${delta >= 0 ? 'var(--c-10b981)' : 'var(--c-dc2626)'}">${delta >= 0 ? '+' : ''}${financeMoney(delta)} este mes</div>
                </div>
                <button class="btn-modal-primary" onclick="closeModal()">aceptar.</button>
            `);
        }

        // ============================================================
        //  INVERSIÓN A LARGO PLAZO: aportaciones vs. valor actual
        // ============================================================
        // ============================================================
        //  LARGO PLAZO: varias cuentas de inversión + planificación del
        //  sueldo mensual, todo dentro de un único popup ("largo plazo.").
        //  Sustituye al antiguo modelo de un solo valor (financeProfile.
        //  invested como número suelto); ahora es la suma de las cuentas
        //  registradas — migrateToInvestmentAccounts() trae los datos
        //  antiguos como la primera cuenta la primera vez que se carga.
        // ============================================================
        function investmentAccountInvested(acc) {
            return (acc.contributions || []).reduce((s, c) => s + Number(c.amount || 0), 0);
        }
        function investmentAccountValue(acc) {
            // Con posiciones y precio de todas, el valor es el de mercado (inversion.js, invValorConPosiciones).
            const vivo = typeof invValorConPosiciones === 'function' ? invValorConPosiciones(acc) : null;
            if (vivo && !vivo.sinPrecio) return vivo.valor;
            const withValue = (acc.contributions || []).filter(c => c.value !== undefined && c.value !== null && c.value !== '');
            // Sin ninguna valoración todavía, lo enviado ya está en la cuenta (auditoría F-03: valía 0 € y el patrimonio
            // caía lo aportado hasta escribir el primer valor).
            if (!withValue.length) return (acc.contributions || []).reduce((s, c) => s + (Number(c.amount) || 0), 0);
            withValue.sort((a, b) => a.month.localeCompare(b.month));
            const ultimo = withValue[withValue.length - 1];
            const despues = (acc.contributions || []).filter(c => c.month > ultimo.month).reduce((s, c) => s + (Number(c.amount) || 0), 0);
            return (Number(ultimo.value) || 0) + despues;
        }
        // financeProfile.invested sigue siendo la cifra que usan el resto de
        // cálculos de patrimonio (patrimonioOperativo, historial...) — se
        // recalcula aquí después de cualquier cambio en las cuentas, en vez
        // de tocar los ~15 sitios que ya la leen.
        // Una cuenta con enPatrimonio === false (lo volátil, como la cripto) suma en tus activos pero no en el patrimonio del
        // objetivo: va aparte, en investedFuera.
        function syncInvestedTotal() {
            const cuentas = financeProfile.investmentAccounts || [];
            financeProfile.invested = finRedondo(cuentas.filter(a => a.enPatrimonio !== false && !a.esEmergencia).reduce((s, a) => s + investmentAccountValue(a), 0));
            const fuera = cuentas.filter(a => a.enPatrimonio === false && !a.esEmergencia).reduce((s, a) => s + investmentAccountValue(a), 0);
            if (fuera) financeProfile.investedFuera = finRedondo(fuera); else delete financeProfile.investedFuera;
        }
        function migrateToInvestmentAccounts() {
            if (Array.isArray(financeProfile.investmentAccounts)) return;
            const oldContribs = Array.isArray(financeProfile.investmentContributions) ? financeProfile.investmentContributions : [];
            const hasOldData = oldContribs.length > 0 || Number(financeProfile.invested) > 0;
            if (!hasOldData) { financeProfile.investmentAccounts = []; return; }
            const contributions = oldContribs.map(c => ({ month: c.month, amount: Number(c.amount) || 0 }));
            const currentMonth = financeMonthKey();
            const currentEntry = contributions.find(c => c.month === currentMonth);
            if (currentEntry) currentEntry.value = Number(financeProfile.invested || 0);
            else contributions.push({ month: currentMonth, amount: 0, value: Number(financeProfile.invested || 0) });
            financeProfile.investmentAccounts = [{
                id: 'inv_' + Date.now(),
                name: (financeProfile.investedNote || '').split(',')[0].trim().slice(0, 40) || 'Mi inversión',
                notes: financeProfile.investedNote || '',
                contributions
            }];
            syncInvestedTotal();
        }

        function financeInvestmentStats() {
            const accounts = financeProfile.investmentAccounts || [];
            const totalAportado = accounts.reduce((s, a) => s + investmentAccountInvested(a), 0);
            const valorActual = accounts.reduce((s, a) => s + investmentAccountValue(a), 0);
            const gain = valorActual - totalAportado;
            const gainPct = totalAportado > 0 ? (gain / totalAportado) * 100 : null;
            const months = new Set();
            accounts.forEach(a => (a.contributions || []).forEach(c => months.add(c.month)));
            return { meses: months.size, totalAportado, valorActual, gain, gainPct, cuentas: accounts.length };
        }

        // ---- Popup "largo plazo." ----
        function ensureLongTermData() {
            if (!Array.isArray(financeProfile.budgetHistory)) financeProfile.budgetHistory = [];
            if (!financeProfile.budgetPlans || typeof financeProfile.budgetPlans !== 'object') {
                // Migración desde el modelo antiguo (un único borrador sin
                // mes asociado) al nuevo, indexado por mes.
                financeProfile.budgetPlans = {};
                const old = financeProfile.budgetPlanning;
                if (old && typeof old === 'object' && (old.salary || (Array.isArray(old.allocations) && old.allocations.length))) {
                    financeProfile.budgetPlans[financeMonthKey()] = { salary: Number(old.salary) || 0, allocations: Array.isArray(old.allocations) ? old.allocations : [] };
                }
            }
            if (!Array.isArray(financeProfile.investmentAccounts)) migrateToInvestmentAccounts();
            if (!Array.isArray(financeProfile.wishlist)) financeProfile.wishlist = [];
        }

        // Suma de lo sobrante (sueldo sin asignar) de todos los meses ya
        // grabados/cerrados — el criterio de la wishlist compara cada
        // precio contra este colchón acumulado "a mes vencido", nunca
        // contra el mes en curso (que puede seguir cambiando).
        function wishlistAvailableSavings() {
            const hist = financeProfile.budgetHistory || [];
            const total = hist.reduce((sum, h) => sum + (Number(h.saved) || 0), 0);
            return Math.max(0, total);
        }

        function getBudgetPlanForMonth(month) {
            if (!financeProfile.budgetPlans[month] || typeof financeProfile.budgetPlans[month] !== 'object') {
                financeProfile.budgetPlans[month] = { salary: 0, contributions: 0, allocations: [] };
            }
            if (!Array.isArray(financeProfile.budgetPlans[month].allocations)) financeProfile.budgetPlans[month].allocations = [];
            if (!Number.isFinite(financeProfile.budgetPlans[month].contributions)) financeProfile.budgetPlans[month].contributions = 0;
            asegurarCasillasAutomaticas(financeProfile.budgetPlans[month], month);
            return financeProfile.budgetPlans[month];
        }

        // Lo mismo para pintar, sin crear ni tocar nada guardado (auditoría F-05: pintar Finanzas creaba el plan del
        // mes y sus casillas automáticas). Se crea de verdad al editarlo.
        function budgetPlanParaVer(month) {
            const guardado = financeProfile.budgetPlans?.[month];
            const plan = guardado && typeof guardado === 'object' ? JSON.parse(JSON.stringify(guardado)) : { salary: 0, contributions: 0, allocations: [] };
            if (!Array.isArray(plan.allocations)) plan.allocations = [];
            if (!Number.isFinite(plan.contributions)) plan.contributions = 0;
            asegurarCasillasAutomaticas(plan, month);
            return plan;
        }

        // Suscripciones y gastos fijos entran solos en el presupuesto de cada
        // mes como dos casillas al final, con el importe ya sumado. Si el
        // usuario quita una, ese mes no vuelve (autoQuitadas); si todavía no
        // tenía ninguna suscripción, aparece en cuanto la tenga. Mientras
        // el usuario no toque el importe
        // (limiteManual) sigue la suma actual; al editarlo pasa a ser su
        // límite. "Gastado" son los cargos de ese mes vinculados a esas
        // suscripciones o gastos fijos (recurringEntryId), automáticos o ya
        // conciliados con el extracto.
        const BUDGET_CASILLAS_AUTO = { subscription: 'suscripciones', fixed_expense: 'gastos fijos' };

        // Lo que se cobra ese mes: un seguro anual pesa entero en su mes y nada en los otros once. «apartar» es lo que
        // saldría al mes guardando poco a poco para los que no son mensuales.
        function budgetAutoCargos(tipo, month) {
            return entries.filter(e => e.type === tipo && e.active !== false && (cobroDe(e).cada === 1 || (cobroToca(e, month) && suscripcionVigente(e, cobroFecha(e, month)))));
        }

        function budgetAutoResumen(tipo, month = financeMonthKey()) {
            const cargos = budgetAutoCargos(tipo, month);
            const apartar = entries.filter(e => e.type === tipo && e.active !== false && cobroDe(e).cada > 1).reduce((s, e) => s + cobroAlMes(e), 0);
            return { total: Math.round(cargos.reduce((s, e) => s + cobroDe(e).importe, 0) * 100) / 100, n: cargos.length, apartar: Math.round(apartar * 100) / 100 };
        }

        function budgetAutoGastado(tipo, month) {
            const ids = new Set(entries.filter(e => e.type === tipo).map(e => e.id));
            return (financePro.transactions || [])
                .filter(t => t.type === 'expense' && financeProCicloMes(t) === month && ids.has(t.recurringEntryId))
                .reduce((s, t) => Math.round((s + (Number(t.amount) || 0)) * 100) / 100, 0);
        }

        // banco: el extracto ya lo confirma · anotado: cargo automático que
        // el extracto todavía no ha confirmado · falta: pasó el día de cargo
        // (con 3 de margen) y no hay nada · pronto: aún no toca.
        // «no»: ese mes no se cobra (los que no son mensuales).
        function recurrenteEstadoMes(e, month) {
            const txs = (financePro.transactions || []).filter(t => t.recurringEntryId === e.id && financeProCicloMes(t) === month);
            if (txs.some(t => !financeProEsAuto(t))) return 'banco';
            const [y, m] = month.split('-').map(Number);
            if (!cobroToca(e, month) || (cobroDe(e).cada > 1 && !suscripcionVigente(e, cobroFecha(e, month)))) return 'no';
            const dia = Number(cobroFecha(e, month).slice(8, 10));
            const limite = new Date(y, m - 1, dia + 3);
            if (txs.length) return new Date() >= limite ? 'falta' : 'anotado';
            return new Date() >= limite ? 'falta' : 'pronto';
        }

        // El id sale del mes y no de la hora: dos dispositivos (o pintar y luego editar) crean la misma casilla.
        function asegurarCasillasAutomaticas(plan, month) {
            Object.keys(BUDGET_CASILLAS_AUTO).forEach(tipo => {
                if (plan.autoQuitadas?.[tipo] || plan.allocations.some(a => a.auto === tipo)) return;
                const r = budgetAutoResumen(tipo, month);
                if (!r.n) return;
                plan.allocations.push({ id: 'ba_auto_' + tipo + '_' + (month || Date.now()), label: BUDGET_CASILLAS_AUTO[tipo], amount: r.total, categoryId: '', auto: tipo });
            });
            plan.allocations.forEach(a => { if (a.auto && !a.limiteManual) a.amount = budgetAutoResumen(a.auto, month).total; });
        }

        // Mes que se está viendo/editando en el popup — vuelve al actual
        // cada vez que se abre, se mueve con las flechas del navegador.
        let longtermViewMonth = null;

        function longtermMonthOffset(month, delta) {
            const [y, m] = month.split('-').map(Number);
            return financeMonthKey(new Date(y, m - 1 + delta, 1));
        }

        function setLongtermViewMonth(month) {
            longtermViewMonth = month;
            const el = document.getElementById('longterm-planning-section');
            if (el) el.outerHTML = renderBudgetPlanningSection();
        }

        function renderLongTermMonthNav(month) {
            return `<div class="longterm-month-nav">
                <button class="lt-nav-btn" onclick="setLongtermViewMonth('${longtermMonthOffset(month, -1)}')" title="Mes anterior"><i class='ico ico-izq' aria-hidden=true></i></button>
                <div class="longterm-month-nav-label">${escapeHtml(financeMonthLabel(month))}</div>
                <button class="lt-nav-btn" onclick="setLongtermViewMonth('${longtermMonthOffset(month, 1)}')" title="Mes siguiente"><i class='ico ico-der' aria-hidden=true></i></button>
            </div>`;
        }

        function openLongTermModal() {
            ensureLongTermData();
            longtermViewMonth = financeMonthKey();
            showModal(renderLongTermModalBody());
        }

        // Fila de 12 puntos (uno por mes del año) — relleno = mes con
        // alguna aportación de inversión registrada, en color de acento =
        // mes actual, vacío = todavía sin nada. Lectura del año de un
        // vistazo, como la tarjeta-heatmap de la referencia visual.
        function renderLongTermYearDots() {
            const year = new Date().getFullYear();
            const currentMonth = new Date().getMonth();
            const monthsWithData = new Set();
            (financeProfile.investmentAccounts || []).forEach(acc => (acc.contributions || []).forEach(c => { if (String(c.month).startsWith(String(year))) monthsWithData.add(c.month); }));
            const dots = Array.from({ length: 12 }, (_, i) => {
                const mk = `${year}-${String(i + 1).padStart(2, '0')}`;
                const isCurrent = i === currentMonth;
                const hasData = monthsWithData.has(mk);
                const cls = isCurrent ? 'lt-dot-today' : hasData ? 'lt-dot-filled' : '';
                return `<span class="lt-dot ${cls}" title="${escapeHtml(financeMonthLabel(mk))}"></span>`;
            }).join('');
            return `<div class="lt-dots-row">${dots}</div>`;
        }

        function renderLongTermModalBody() {
            const stats = financeInvestmentStats();
            const month = longtermViewMonth || financeMonthKey();
            const { income, assigned } = budgetPlanningRemaining();
            const pctAssigned = income > 0 ? Math.min(100, Math.round((assigned / income) * 100)) : 0;
            return `
            <div class="longterm-modal">
                <div class="longterm-modal-head">
                    <div class="longterm-modal-title">largo plazo.</div>
                    <div class="longterm-modal-head-actions">
                        <button class="vista-icono-btn" title="Nueva cuenta de inversión" aria-label="nueva cuenta de inversión" onclick="openAddInvestmentAccountModal()"><i class='ico ico-mas' aria-hidden=true></i></button>
                        <button class="modal-close" onclick="closeModal()"><i class='ico ico-x' aria-hidden=true></i></button>
                    </div>
                </div>

                <div class="longterm-grid">
                    <div class="lt-card lt-card-number">
                        <div class="lt-card-number-value">${pctAssigned} %</div>
                        <div class="lt-card-title">sueldo asignado.</div>
                        <div class="lt-card-sub">${escapeHtml(financeMonthLabel(month).toLowerCase())}.</div>
                    </div>
                    <div class="lt-card lt-card-number">
                        <div class="lt-card-number-value">${financeMoney(stats.valorActual)}</div>
                        <div class="lt-card-title">carteras de inversiones a largo.</div>
                        <div class="lt-card-sub">${stats.cuentas} cuenta${stats.cuentas === 1 ? '' : 's'}</div>
                    </div>
                </div>

                <div class="lt-card lt-card-heatmap">
                    <div class="lt-card-title" style="margin-bottom:10px">meses con seguimiento.</div>
                    ${renderLongTermYearDots()}
                </div>

                <div class="lt-card" id="longterm-planning-section">
                    <div class="longterm-section-head"><div class="longterm-section-title">planificación del sueldo.</div></div>
                    <div class="finance-empty-line" style="margin:8px 0">Ahora está junto a los presupuestos, en Finanzas: el sueldo, cómo lo repartes y cómo va cada categoría, en una sola vista.</div>
                    <button class="longterm-cta" onclick="presupuestoAbrir()">abrir la planificación.</button>
                </div>

                <div class="lt-card">
                    <div class="longterm-section-head">
                        <div class="longterm-section-title">cuentas de inversión.</div>
                    </div>
                    <div id="longterm-accounts-list">
                        ${stats.cuentas ? (financeProfile.investmentAccounts || []).map(a => renderInvestmentAccountRow(a)).join('') : '<div class="finance-empty-line" style="margin:8px 0">Todavía no tienes ninguna cuenta.</div>'}
                    </div>
                    <button class="finance-oneoff-btn" style="margin-top:8px" onclick="openAddInvestmentAccountModal()">+ nueva cuenta.</button>
                </div>

                ${stats.totalAportado ? `
                <div class="lt-strip">
                    <div>
                        <div class="lt-strip-label">aportado en total.</div>
                        <div class="lt-strip-value">${financeMoney(stats.totalAportado)}</div>
                    </div>
                    <span class="lt-strip-icon">${FINANCE_ICON_TREND}</span>
                </div>` : ''}

                ${renderWishlistSection()}
            </div>`;
        }

        // -- Whishlist --
        // Marca cada deseo como ya alcanzable (✓) o todavía no (✕)
        // comparando su precio contra el colchón de sueldo sin asignar
        // acumulado en los meses ya cerrados (wishlistAvailableSavings) —
        // nunca contra el mes en curso, que aún puede cambiar.
        function renderWishlistSection() {
            ensureLongTermData();
            const available = wishlistAvailableSavings();
            const items = financeProfile.wishlist || [];
            return `
            <div class="lt-card">
                <div class="longterm-section-head">
                    <div class="longterm-section-title">whishlist.</div>
                    <div class="wishlist-available" title="Sueldo sin asignar acumulado en los meses ya cerrados">${financeMoney(available)} disponibles</div>
                </div>
                <div id="wishlist-list">
                    ${items.length ? items.map(it => renderWishlistRow(it, available)).join('') : '<div class="finance-empty-line" style="margin:8px 0">Todavía no has añadido nada: apunta aquí lo que te gustaría comprarte más adelante.</div>'}
                </div>
                <button class="finance-oneoff-btn" style="margin-top:8px" onclick="addWishlistItem()">+ añadir deseo.</button>
            </div>`;
        }

        function renderWishlistRow(item, available) {
            const price = Number(item.price) || 0;
            const affordable = price > 0 && available >= price;
            return `
            <div class="wishlist-row">
                <input class="modal-input wishlist-label" value="${escapeHtml(item.title || '')}" placeholder="Ej. Auriculares, viaje, videoconsola..." oninput="updateWishlistItem('${item.id}','title',this.value,false)" onchange="updateWishlistItem('${item.id}','title',this.value,true)">
                <input class="modal-input wishlist-price" type="number" min="0" step="0.01" value="${item.price || ''}" placeholder="0.00" oninput="updateWishlistItem('${item.id}','price',this.value,false)" onchange="updateWishlistItem('${item.id}','price',this.value,true)">
                <span id="wishlist-badge-${item.id}" class="wishlist-badge ${affordable ? 'wishlist-badge-yes' : 'wishlist-badge-no'}" title="${affordable ? 'Ya es buen momento para comprarlo' : 'Todavía no es buen momento'}"><i class="ico ${affordable ? 'ico-ok' : 'ico-x'}" aria-hidden="true"></i></span>
                <button class="doc-action-delete-btn" title="Eliminar" onclick="removeWishlistItem('${item.id}')"><i class='ico ico-x' aria-hidden=true></i></button>
                <small id="wishlist-horas-${item.id}" class="wishlist-horas">${wishlistHoras(price)}</small>
            </div>`;
        }

        const wishlistHoras = precio => { const h = horasTrabajo(precio); return h && `${h} de tu trabajo.`; };

        function refreshWishlistBadge(id) {
            const badge = document.getElementById('wishlist-badge-' + id);
            if (!badge) return;
            const it = (financeProfile.wishlist || []).find(x => x.id === id);
            if (!it) return;
            const price = Number(it.price) || 0;
            const affordable = price > 0 && wishlistAvailableSavings() >= price;
            badge.className = 'wishlist-badge ' + (affordable ? 'wishlist-badge-yes' : 'wishlist-badge-no');
            badge.title = affordable ? 'Ya es buen momento para comprarlo' : 'Todavía no es buen momento';
            badge.innerHTML = `<i class="ico ${affordable ? 'ico-ok' : 'ico-x'}" aria-hidden="true"></i>`;
            const horas = document.getElementById('wishlist-horas-' + id);
            if (horas) horas.textContent = wishlistHoras(price);
        }

        function renderWishlistList() {
            const available = wishlistAvailableSavings();
            const items = financeProfile.wishlist || [];
            return items.length ? items.map(it => renderWishlistRow(it, available)).join('') : '<div class="finance-empty-line" style="margin:8px 0">Todavía no has añadido nada: apunta aquí lo que te gustaría comprarte más adelante.</div>';
        }

        function addWishlistItem() {
            ensureLongTermData();
            financeProfile.wishlist.push({ id: 'wl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), title: '', price: 0 });
            const el = document.getElementById('wishlist-list');
            if (el) el.innerHTML = renderWishlistList();
        }

        async function updateWishlistItem(id, field, value, persist) {
            const items = financeProfile.wishlist || [];
            const it = items.find(x => x.id === id);
            if (!it) return;
            it[field] = field === 'price' ? Math.max(0, Number(value) || 0) : value;
            if (field === 'price') refreshWishlistBadge(id);
            if (persist) { try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); } }
        }

        async function removeWishlistItem(id) {
            financeProfile.wishlist = (financeProfile.wishlist || []).filter(it => it.id !== id);
            const el = document.getElementById('wishlist-list');
            if (el) el.innerHTML = renderWishlistList();
            try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        // -- Planificación del sueldo --
        function budgetPlanningRemaining() {
            ensureLongTermData();
            const plan = getBudgetPlanForMonth(longtermViewMonth || financeMonthKey());
            const salary = Number(plan.salary) || 0;
            const contributions = Number(plan.contributions) || 0;
            const income = salary + contributions;
            const assigned = plan.allocations.reduce((s, a) => s + (Number(a.amount) || 0), 0);
            return { salary, contributions, income, assigned, remaining: income - assigned };
        }

        function renderBudgetPlanningSection() {
            ensureLongTermData();
            const month = longtermViewMonth || financeMonthKey();
            const recorded = (financeProfile.budgetHistory || []).find(h => h.month === month);

            if (recorded) {
                return `
                <div class="lt-card" id="longterm-planning-section">
                    <div class="longterm-section-head">
                        <div class="longterm-section-title">planificación del sueldo.</div>
                        <button class="finance-icon-btn" title="Editar este mes" onclick="editBudgetHistoryMonth('${month}')"><i class='ico ico-lapiz' aria-hidden=true></i></button>
                    </div>
                    ${renderLongTermMonthNav(month)}
                    <div class="finance-empty-line" style="margin:10px 0">Mes ya grabado: esto es lo que previste entonces frente a lo que pasó de verdad.</div>
                    ${renderBudgetHistoryMonthTable(recorded)}
                </div>`;
            }

            const plan = getBudgetPlanForMonth(month);
            return `
            <div class="lt-card" id="longterm-planning-section">
                <div class="longterm-section-head">
                    <div class="longterm-section-title">planificación del sueldo.</div>
                    <button class="finance-icon-btn" title="Heredar la previsión del mes anterior" onclick="inheritPreviousMonthPlan()">↺</button>
                </div>
                ${renderLongTermMonthNav(month)}
                <div class="modal-label">sueldo esperado o recibido:</div>
                <input id="budget-salary-input" class="modal-input" type="number" min="0" step="0.01" value="${plan.salary || ''}" placeholder="0.00" oninput="updateBudgetSalary(this.value,false)" onchange="updateBudgetSalary(this.value,true)">
                <div class="modal-label">aportaciones:</div>
                <input id="budget-contributions-input" class="modal-input" type="number" min="0" step="0.01" value="${plan.contributions || ''}" placeholder="0.00" oninput="updateBudgetContributions(this.value,false)" onchange="updateBudgetContributions(this.value,true)">
                <div id="budget-allocations-list">${renderBudgetAllocationsList()}</div>
                <button class="finance-oneoff-btn" style="margin-top:8px" onclick="addBudgetAllocation()">+ añadir casilla.</button>
                <div id="budget-remaining-bar">${renderBudgetRemainingBar()}</div>
                <button class="longterm-cta" onclick="recordBudgetMonth()">grabar datos.</button>
            </div>`;
        }

        function renderBudgetAllocationsList() {
            ensureLongTermData();
            const plan = getBudgetPlanForMonth(longtermViewMonth || financeMonthKey());
            const cats = (financePro.categories || []).filter(c => c.type === 'expense');
            if (!plan.allocations.length) return '<div class="finance-empty-line" style="margin:8px 0">Sin casillas todavía: añade una por cada sitio al que quieras llevar el sueldo (alquiler, ahorro, ocio...).</div>';
            return `
                <div class="budget-alloc-row budget-alloc-row-head">
                    <span>Casilla</span><span>Previsto</span><span>Categoría</span><span>Gastado</span><span></span>
                </div>
                ${[...plan.allocations.filter(a => !a.auto), ...plan.allocations.filter(a => a.auto)].map(a => renderBudgetAllocationRow(a, cats)).join('')}`;
        }

        function renderBudgetAllocationRow(a, cats) {
            const month = longtermViewMonth || financeMonthKey();
            if (a.auto) {
                const r = budgetAutoResumen(a.auto, month);
                const gastado = budgetAutoGastado(a.auto, month);
                const nombre = a.auto === 'subscription' ? (r.n === 1 ? 'suscripción' : 'suscripciones') : (r.n === 1 ? 'gasto fijo' : 'gastos fijos');
                return `
            <div class="budget-alloc-row budget-alloc-row-auto">
                <div class="budget-alloc-auto-label"><span>${escapeHtml(a.label)}.</span><small>${r.n} ${nombre}, ${financeMoney(r.total)}</small></div>
                <input class="modal-input budget-alloc-amount" type="number" min="0" step="0.01" value="${a.amount || ''}" placeholder="0.00" title="Límite de presupuesto" oninput="updateBudgetAllocation('${a.id}','amount',this.value,false)" onchange="updateBudgetAllocation('${a.id}','amount',this.value,true)">
                <div class="budget-alloc-auto-tag">automático.</div>
                <div class="budget-alloc-spent${Number(a.amount) > 0 && gastado > Number(a.amount) ? ' over' : ''}">${financeMoney(gastado)}</div>
                <button class="doc-action-delete-btn" title="Quitar de este mes" onclick="removeBudgetAllocation('${a.id}')"><i class='ico ico-x' aria-hidden=true></i></button>
            </div>`;
            }
            // Gasto real hasta ahora este mes en la categoría vinculada —
            // para poder ajustar el importe previsto sobre la marcha en
            // vez de descubrir la desviación al grabar el mes.
            const pres = a.categoryId ? financeProPresupuestoConDevoluciones(a.categoryId, month, a.amount, typeof presCuentaDeCasillas === 'function' ? presCuentaDeCasillas(a.categoryId, [a])?.id : null) : null;
            const spent = pres ? pres.gastado : null;
            const over = pres && Number(a.amount) > 0 && pres.gastado > pres.limite;
            return `
            <div class="budget-alloc-row">
                <input class="modal-input budget-alloc-label" value="${escapeHtml(a.label || '')}" placeholder="Ej. Alquiler, Ahorro..." oninput="updateBudgetAllocation('${a.id}','label',this.value,false)" onchange="updateBudgetAllocation('${a.id}','label',this.value,true)">
                <input class="modal-input budget-alloc-amount" type="number" min="0" step="0.01" value="${a.amount || ''}" placeholder="0.00" oninput="updateBudgetAllocation('${a.id}','amount',this.value,false)" onchange="updateBudgetAllocation('${a.id}','amount',this.value,true)">
                <select class="modal-input budget-alloc-cat" onchange="updateBudgetAllocation('${a.id}','categoryId',this.value,true)">
                    <option value="">Sin vincular</option>
                    ${cats.map(c => `<option value="${c.id}" ${a.categoryId === c.id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
                </select>
                <div class="budget-alloc-spent${over ? ' over' : ''}">${spent != null ? financeMoney(spent) : '—'}${pres?.devuelto > 0 ? `<small title="Lo devuelto este mes amplía lo que puedes gastar en esta casilla">+${financeMoney(pres.devuelto)} devuelto.</small>` : ''}</div>
                <button class="doc-action-delete-btn" title="Eliminar" onclick="removeBudgetAllocation('${a.id}')"><i class='ico ico-x' aria-hidden=true></i></button>
            </div>`;
        }

        function renderBudgetRemainingBar() {
            const { income, assigned, remaining } = budgetPlanningRemaining();
            return `<div class="longterm-remaining-bar ${remaining < 0 ? 'over' : ''}">
                <span>Ingresos <strong>${financeMoney(income)}</strong></span>
                <span>Asignado <strong>${financeMoney(assigned)}</strong></span>
                <span class="longterm-remaining-highlight">Sin asignar <strong>${financeMoney(remaining)}</strong></span>
            </div>`;
        }

        function refreshBudgetRemainingBar() {
            const el = document.getElementById('budget-remaining-bar');
            if (el) el.innerHTML = renderBudgetRemainingBar();
        }

        async function updateBudgetSalary(value, persist) {
            const plan = getBudgetPlanForMonth(longtermViewMonth || financeMonthKey());
            plan.salary = Math.max(0, Number(value) || 0);
            refreshBudgetRemainingBar();
            if (persist) { try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); } }
        }

        // Ingresos variables (regalos, ayudas puntuales...) que también hay
        // que presupuestar cada mes, aparte del sueldo — se suman al mismo
        // total repartible entre casillas (ver budgetPlanningRemaining).
        async function updateBudgetContributions(value, persist) {
            const plan = getBudgetPlanForMonth(longtermViewMonth || financeMonthKey());
            plan.contributions = Math.max(0, Number(value) || 0);
            refreshBudgetRemainingBar();
            if (persist) { try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); } }
        }

        async function updateBudgetAllocation(id, field, value, persist) {
            const plan = getBudgetPlanForMonth(longtermViewMonth || financeMonthKey());
            const a = plan.allocations.find(x => x.id === id);
            if (!a) return;
            a[field] = field === 'amount' ? Math.max(0, Number(value) || 0) : value;
            if (field === 'amount' && a.auto) a.limiteManual = true;
            if (field === 'amount') refreshBudgetRemainingBar();
            if (field === 'categoryId') {
                // La columna "Gastado" depende de la categoría vinculada —
                // hay que recalcularla, no basta con la barra de restante.
                const listEl = document.getElementById('budget-allocations-list');
                if (listEl) listEl.innerHTML = renderBudgetAllocationsList();
            }
            if (persist) { try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); } }
        }

        function addBudgetAllocation() {
            const plan = getBudgetPlanForMonth(longtermViewMonth || financeMonthKey());
            plan.allocations.push({ id: 'ba_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), label: '', amount: 0, categoryId: '' });
            const listEl = document.getElementById('budget-allocations-list');
            if (listEl) listEl.innerHTML = renderBudgetAllocationsList();
            refreshBudgetRemainingBar();
        }

        async function removeBudgetAllocation(id) {
            const plan = getBudgetPlanForMonth(longtermViewMonth || financeMonthKey());
            const quitada = plan.allocations.find(a => a.id === id);
            if (quitada?.auto) plan.autoQuitadas = { ...(plan.autoQuitadas || {}), [quitada.auto]: true };
            plan.allocations = plan.allocations.filter(a => a.id !== id);
            const listEl = document.getElementById('budget-allocations-list');
            if (listEl) listEl.innerHTML = renderBudgetAllocationsList();
            refreshBudgetRemainingBar();
            try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        // Copia la previsión (sueldo + casillas) del mes INMEDIATAMENTE
        // anterior al que se está viendo — ya sea un mes grabado en el
        // historial o un borrador todavía sin grabar — sobre el mes actual.
        async function inheritPreviousMonthPlan() {
            const month = longtermViewMonth || financeMonthKey();
            const prevMonth = longtermMonthOffset(month, -1);
            const fromHistory = (financeProfile.budgetHistory || []).find(h => h.month === prevMonth);
            const fromPlan = financeProfile.budgetPlans ? financeProfile.budgetPlans[prevMonth] : null;
            const source = fromHistory || fromPlan;
            if (!source || (!source.salary && !source.contributions && !(source.allocations || []).length)) { showToast('No hay previsión guardada de ' + financeMonthLabel(prevMonth), true); return; }
            financeProfile.budgetPlans[month] = {
                salary: Number(source.salary) || 0,
                contributions: Number(source.contributions) || 0,
                allocations: (source.allocations || []).map(a => ({ ...a, id: 'ba_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6) })),
                autoQuitadas: { ...(source.autoQuitadas || {}) }
            };
            const el = document.getElementById('longterm-planning-section');
            if (el) el.outerHTML = renderBudgetPlanningSection();
            try { await saveData(); showToast('Previsión heredada de ' + financeMonthLabel(prevMonth)); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        // "grabar datos.": calcula el gasto real del mes que se está
        // viendo por cada casilla vinculada a una categoría (sumando los
        // movimientos de Finanzas PRO), y lo archiva junto a lo previsto.
        // Funciona igual para el mes actual, uno pasado sin grabar
        // todavía, o uno futuro que estés preparando por adelantado (en
        // ese caso el "real" saldrá a 0 hasta que ese mes llegue de verdad).
        async function recordBudgetMonth() {
            const month = longtermViewMonth || financeMonthKey();
            const plan = getBudgetPlanForMonth(month);
            if (!plan.allocations.length && !plan.salary && !plan.contributions) { showToast('Añade el sueldo, las aportaciones o al menos una casilla antes de grabar', true); return; }
            if (!confirm(`¿Grabar la planificación de ${financeMonthLabel(month)}? Pasará al historial: podrás reabrirla si hace falta.`)) return;
            const actuals = {};
            plan.allocations.forEach(a => {
                // financeProCategorySpend ya descuenta devoluciones/reembolsos
                // (ingresos de la categoría de ingreso con el mismo nombre).
                actuals[a.id] = a.auto ? budgetAutoGastado(a.auto, month) : a.categoryId ? financeProCategorySpend(a.categoryId, month) : null;
            });
            // El sueldo + aportaciones sin asignar a ninguna casilla se
            // archiva como ahorro de ese mes, en vez de perderse sin más al
            // reiniciar la planificación.
            // Lo mismo que enseña el presupuesto (financeBudgetUnifiedModel), no una cuenta aparte: con aportaciones reales
            // mayores que las previstas, la pantalla decía 500 € sin asignar y se archivaban 200 (auditoría F-04).
            const modelo = typeof financeBudgetUnifiedModel === 'function' ? financeBudgetUnifiedModel(month, plan) : null;
            const assigned = plan.allocations.reduce((s, a) => s + (Number(a.amount) || 0), 0);
            const saved = modelo ? Math.max(0, modelo.remaining) : Math.max(0, (Number(plan.salary) || 0) + (Number(plan.contributions) || 0) - assigned);
            financeProfile.budgetHistory = (financeProfile.budgetHistory || []).filter(h => h.month !== month);
            financeProfile.budgetHistory.push({
                month, salary: plan.salary, contributions: modelo ? modelo.contributions : plan.contributions,
                allocations: plan.allocations.map(a => ({ ...a })),
                actuals, saved, recordedAt: new Date().toISOString()
            });
            financeProfile.budgetHistory = financeProfile.budgetHistory.sort((a, b) => a.month.localeCompare(b.month)).slice(-36);
            delete financeProfile.budgetPlans[month];
            const el = document.getElementById('longterm-planning-section');
            if (el) el.outerHTML = renderBudgetPlanningSection();
            if (currentView === 'finances') render();
            try { await saveData(); showToast('Mes grabado'); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        function renderBudgetHistoryMonthTable(h) {
            const totalPrevisto = h.allocations.reduce((s, a) => s + Number(a.amount || 0), 0);
            const totalReal = h.allocations.reduce((s, a) => s + (h.actuals[a.id] != null ? Number(h.actuals[a.id]) : 0), 0);
            return `
            ${h.contributions ? `<div class="finance-empty-line" style="margin-bottom:10px">Ingresos: sueldo ${financeMoney(h.salary || 0)} + aportaciones ${financeMoney(h.contributions)}</div>` : ''}
            <table class="budget-history-table">
                <tr><th>Casilla</th><th>Previsto</th><th>Real</th><th>Diferencia</th></tr>
                ${h.allocations.map(a => {
                    const real = h.actuals[a.id];
                    const diff = real != null ? Number(a.amount || 0) - real : null;
                    return `<tr>
                        <td>${escapeHtml(a.label || '(sin nombre)')}</td>
                        <td>${financeMoney(a.amount || 0)}</td>
                        <td>${real != null ? financeMoney(real) : '—'}</td>
                        <td class="${diff != null ? (diff >= 0 ? 'finance-positive' : 'finance-negative') : ''}">${diff != null ? (diff >= 0 ? '+' : '') + financeMoney(diff) : '—'}</td>
                    </tr>`;
                }).join('')}
                <tr class="budget-history-total-row"><td>Total</td><td>${financeMoney(totalPrevisto)}</td><td>${financeMoney(totalReal)}</td><td>${financeMoney(totalPrevisto - totalReal)}</td></tr>
            </table>
            ${h.saved ? `<div class="finance-empty-line" style="margin-top:10px">Sin asignar a ninguna casilla, ahorrado: <strong style="color:var(--text-primary)">${financeMoney(h.saved)}</strong></div>` : ''}
            <button class="finance-oneoff-btn" style="margin-top:10px;color:var(--c-c2455c);border-color:var(--c-c2455c)" onclick="deleteBudgetHistoryMonth('${h.month}')">eliminar registro.</button>`;
        }

        // Un mes "grabado" no es definitivo: se puede sacar de vuelta a
        // planificación editable para seguir tocándolo, o borrar sin más.
        async function editBudgetHistoryMonth(month) {
            const hist = financeProfile.budgetHistory || [];
            const entry = hist.find(h => h.month === month);
            if (!entry) return;
            if (!confirm('¿Editar este mes? Vuelve a planificación editable (sustituyendo lo que tuvieras ahí) y sale del historial hasta que lo grabes de nuevo.')) return;
            financeProfile.budgetHistory = hist.filter(h => h.month !== month);
            financeProfile.budgetPlans[month] = { salary: entry.salary, contributions: entry.contributions || 0, allocations: entry.allocations.map(a => ({ ...a })) };
            longtermViewMonth = month;
            const el = document.getElementById('longterm-planning-section');
            if (el) el.outerHTML = renderBudgetPlanningSection();
            try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        async function deleteBudgetHistoryMonth(month) {
            financeProfile.budgetHistory = (financeProfile.budgetHistory || []).filter(h => h.month !== month);
            const el = document.getElementById('longterm-planning-section');
            if (el) el.outerHTML = renderBudgetPlanningSection();
            try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        // -- Cuentas de inversión --
        function renderInvestmentAccountRow(acc) {
            const invested = investmentAccountInvested(acc);
            const value = investmentAccountValue(acc);
            const gain = value - invested;
            const monthKey = financeMonthKey();
            const updatedThisMonth = (acc.contributions || []).some(c => c.month === monthKey);
            return `
            <div class="investment-account-row">
                <span class="lt-dot ${updatedThisMonth ? 'lt-dot-today' : ''}" title="${updatedThisMonth ? 'Actualizada este mes' : 'Sin actualizar este mes'}"></span>
                <div class="investment-account-main" role="button" tabindex="0" onclick="openFichaInversion('${acc.id}')" onkeydown="if(event.key==='Enter'){event.preventDefault();this.click()}" style="cursor:pointer">
                    <div class="investment-account-name">${escapeHtml(acc.name)}</div>
                    <div class="investment-account-meta">${financeMoney(invested)} aportado${gain !== 0 ? `, ${gain >= 0 ? '+' : ''}${financeMoney(gain)}` : ''}</div>
                </div>
                <div class="investment-account-value">${financeMoney(value)}</div>
                <button class="finance-oneoff-btn" style="width:auto" onclick="openFichaInversion('${acc.id}')">abrir.</button>
                <button class="doc-action-delete-btn" title="Eliminar cuenta" onclick="deleteInvestmentAccount('${acc.id}')"><i class='ico ico-x' aria-hidden=true></i></button>
            </div>`;
        }

        function openAddInvestmentAccountModal(esEmergenciaDefecto) {
            showModal(`
                <div class="modal-title">${esEmergenciaDefecto ? 'nueva cuenta remunerada.' : 'nueva cuenta de inversión.'}</div>
                <div class="modal-label">Nombre</div>
                <input id="inv-acc-name" class="modal-input" placeholder="${esEmergenciaDefecto ? 'Ej. Trade Republic (Emergencia), MyInvestor remunerada...' : 'Ej. Fondo indexado MSCI World, MyInvestor...'}">
                <div class="modal-label">Tipo</div>
                <select id="inv-acc-tipo" class="modal-input">
                    <option value="inversion" ${esEmergenciaDefecto ? '' : 'selected'}>Inversión</option>
                    <option value="emergencia" ${esEmergenciaDefecto ? 'selected' : ''}>Fondo de emergencia (remunerado)</option>
                </select>
                <div class="modal-label">Notas (opcional)</div>
                <input id="inv-acc-notes" class="modal-input" placeholder="Ej. ISIN, bróker, TAE...">
                <button class="btn-modal-primary" onclick="saveNewInvestmentAccount()">crear cuenta.</button>
            `);
            enfocarSiTeclado(() => document.getElementById('inv-acc-name'));
        }

        async function saveNewInvestmentAccount() {
            const name = (document.getElementById('inv-acc-name')?.value || '').trim();
            if (!name) { showToast('Ponle un nombre a la cuenta', true); return; }
            const notes = (document.getElementById('inv-acc-notes')?.value || '').trim();
            const esEmergencia = document.getElementById('inv-acc-tipo')?.value === 'emergencia';
            invCrearCuenta(name, notes, esEmergencia);
            syncInvestedTotal();
            openLongTermModal();
            try { await saveData(); showToast('Cuenta creada'); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        async function deleteInvestmentAccount(id) {
            financeProfile.investmentAccounts = (financeProfile.investmentAccounts || []).filter(a => a.id !== id);
            syncInvestedTotal();
            openLongTermModal();
            try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        // Mismo ritual que el antiguo "una vez al mes": aportación + valor
        // total a fecha de hoy, con opción de corregir los 2 meses
        // anteriores si se te olvidó registrarlo a tiempo.
        function openAccountMonthlyUpdate(accountId, monthKey) {
            const acc = (financeProfile.investmentAccounts || []).find(a => a.id === accountId);
            if (!acc) return;
            monthKey = monthKey || financeMonthKey();
            const now = new Date();
            const monthOptions = [0, 1, 2].map(back => financeMonthKey(new Date(now.getFullYear(), now.getMonth() - back, 1)));
            const existing = (acc.contributions || []).find(c => c.month === monthKey);
            showModal(`
                <div class="modal-title">${escapeHtml(acc.name)}</div>
                <div class="modal-label">Mes</div>
                <select class="modal-input" onchange="openAccountMonthlyUpdate('${accountId}',this.value)">
                    ${monthOptions.map(m => `<option value="${m}" ${m === monthKey ? 'selected' : ''}>${escapeHtml(financeMonthLabel(m))}</option>`).join('')}
                </select>
                <div class="modal-label">Aportación de ${escapeHtml(financeMonthLabel(monthKey))} (€)</div>
                <input id="inv-acc-update-amount" class="modal-input" type="number" min="0" step="0.01" value="${existing ? existing.amount : ''}" placeholder="0.00">
                <div class="modal-label">Valor total de la cuenta a fecha de hoy (€)</div>
                <input id="inv-acc-update-value" class="modal-input" type="number" min="0" step="0.01" value="${existing && existing.value !== undefined ? existing.value : ''}" placeholder="0.00">
                <button class="btn-modal-primary" style="margin-top:10px" onclick="saveAccountMonthlyUpdate('${accountId}','${monthKey}')">guardar.</button>
            `);
            enfocarSiTeclado(() => document.getElementById('inv-acc-update-amount'));
        }

        async function saveAccountMonthlyUpdate(accountId, monthKey) {
            const acc = (financeProfile.investmentAccounts || []).find(a => a.id === accountId);
            if (!acc) return;
            const amount = Math.max(0, Number(document.getElementById('inv-acc-update-amount')?.value) || 0);
            const valueRaw = document.getElementById('inv-acc-update-value')?.value;
            const value = valueRaw === '' ? undefined : Math.max(0, Number(valueRaw) || 0);
            acc.contributions = (acc.contributions || []).filter(c => c.month !== monthKey);
            const entry = { month: monthKey, amount };
            if (value !== undefined) entry.value = value;
            acc.contributions.push(entry);
            syncInvestedTotal();
            if (monthKey === financeMonthKey()) refreshCurrentMonthSnapshot();
            closeModal();
            openLongTermModal();
            try { await saveData(); showToast('Aportación guardada'); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        // Lo que antes hacía el pintado de Finanzas (auditoría F-05: abrir la pantalla cambiaba datos y guardaba, y el
        // resultado dependía de qué dispositivo la abría primero). Es un paso aparte, antes de pintar y al arrancar, y
        // se puede repetir: la segunda vez no cambia nada. No guarda: devuelve si hay algo que guardar.
        function prepararFinanzas() {
            let cambio = false;
            if (!financePro.enabled) { financePro.enabled = true; cambio = true; }
            if (financeProValidarMovimientos()) cambio = true;
            if (!Array.isArray(financeProfile.investmentAccounts) || !financeProfile.budgetPlans || !Array.isArray(financeProfile.budgetHistory) || !Array.isArray(financeProfile.wishlist)) { ensureLongTermData(); cambio = true; }
            if (typeof invSincronizarMovimientos === 'function' && invSincronizarMovimientos()) { syncInvestedTotal(); cambio = true; }
            if (cobrosNormalizar()) cambio = true;
            if (ensureRecurringProCharges()) cambio = true;
            if (ensureCurrentMonthHistory()) cambio = true;
            if (actualizarHistorialPresupuestos()) cambio = true;
            if (cambio && typeof invalidarCachesDerivadas === 'function') invalidarCachesDerivadas();
            return cambio;
        }

        // Escrituras de Finanzas: o se guardan enteras o no se quedan (auditoría F-07; mismo patrón que
        // saveFinanceBudgetDraft). Antes se cambiaba la memoria y se repintaba sin esperar: si el servidor fallaba, el
        // cambio seguía a la vista, viajaba en el siguiente guardado y reintentar podía duplicarlo. mutar() devuelve
        // false para no seguir (dato no válido); si lanza o falla saveData(), Finanzas y entries vuelven a la foto de
        // antes. Sin red no falla: saveData deja la copia pendiente. Una escritura a la vez (dos toques seguidos, una).
        let financeGuardando = false;
        async function commitFinanceChange(mutar, { ok, error = 'No se pudo guardar. Todo sigue como estaba.', boton } = {}) {
            if (financeGuardando) return false;
            const foto = { financePro: structuredClone(financePro), financeProfile: structuredClone(financeProfile), entries: structuredClone(entries), papelera };
            financeGuardando = true;
            if (boton) boton.disabled = true;
            let resultado;
            try {
                resultado = mutar();
                if (resultado === false) return false;
                if (typeof filteredEntries !== 'undefined') filteredEntries = [...entries];
                invalidarCachesDerivadas();
                await saveData();
            } catch (e) {
                console.error(e);
                financePro = foto.financePro; financeProfile = foto.financeProfile; entries = foto.entries; papelera = foto.papelera;
                if (typeof filteredEntries !== 'undefined') filteredEntries = [...entries];
                invalidarCachesDerivadas();
                showToast(error, true);
                return false;
            } finally {
                financeGuardando = false;
                if (boton) boton.disabled = false;
            }
            if (ok) showToast(typeof ok === 'function' ? ok(resultado) : ok);
            return true;
        }

        function prepararFinanzasYGuardar() {
            if (prepararFinanzas()) saveData().catch(e => console.error(e));
        }

        function renderFinances() {
            return renderFinanceProDashboard();
        }

        // ============================================================
        //  FINANZAS PRO — activación y navegación
        // ============================================================
        // Paleta fija — cada categoría por defecto tiene su propio color,
        // así se distinguen entre sí de un vistazo en la lista de
        // movimientos (antes solo había color de ingreso/gasto, igual
        // para todas las categorías).
        const FINANCE_PRO_PALETTE = ['#ef4444', '#f97316', '#f59e0b', '#84cc16', '#22c55e', '#10b981', '#14b8a6', '#06b6d4', '#3b82f6', '#6366f1', '#8b5cf6', '#a855f7', '#d946ef', '#ec4899', '#f43f5e', '#78716c'];

        function financeProDefaultCategories() {
            return [
                { id: 'cat_comida', name: 'Comida y bebida', icon: 'food', type: 'expense', color: FINANCE_PRO_PALETTE[0] },
                { id: 'cat_vivienda', name: 'Vivienda', icon: 'home', type: 'expense', color: FINANCE_PRO_PALETTE[1] },
                { id: 'cat_transporte', name: 'Transporte', icon: 'car', type: 'expense', color: FINANCE_PRO_PALETTE[2] },
                { id: 'cat_compras', name: 'Compras', icon: 'bag', type: 'expense', color: FINANCE_PRO_PALETTE[3] },
                { id: 'cat_ocio', name: 'Ocio', icon: 'ticket', type: 'expense', color: FINANCE_PRO_PALETTE[4] },
                { id: 'cat_salud', name: 'Salud', icon: 'heart', type: 'expense', color: FINANCE_PRO_PALETTE[5] },
                { id: 'cat_comunicacion', name: 'Comunicación', icon: 'phone', type: 'expense', color: FINANCE_PRO_PALETTE[6] },
                { id: 'cat_finanzas_gasto', name: 'Comisiones e impuestos', icon: 'bank', type: 'expense', color: FINANCE_PRO_PALETTE[7] },
                { id: 'cat_educacion', name: 'Educación', icon: 'book', type: 'expense', color: FINANCE_PRO_PALETTE[8] },
                { id: 'cat_familia', name: 'Familia y mascotas', icon: 'family', type: 'expense', color: FINANCE_PRO_PALETTE[9] },
                { id: 'cat_otros_gasto', name: 'Otros gastos', icon: 'other', type: 'expense', color: FINANCE_PRO_PALETTE[15] },
                { id: 'cat_sueldo', name: 'Sueldo', icon: 'briefcase', type: 'income', color: FINANCE_PRO_PALETTE[10] },
                { id: 'cat_extra', name: 'Trabajo extra', icon: 'coin', type: 'income', color: FINANCE_PRO_PALETTE[11] },
                { id: 'cat_inversion_ing', name: 'Inversiones', icon: 'trend', type: 'income', color: FINANCE_PRO_PALETTE[12] },
                { id: 'cat_regalo', name: 'Aportaciones', icon: 'gift', type: 'income', color: FINANCE_PRO_PALETTE[13] },
                { id: 'cat_reembolso', name: 'Reembolsos', icon: 'repeat', type: 'income', color: FINANCE_PRO_PALETTE[14] },
                { id: 'cat_otros_ingreso', name: 'Otros ingresos', icon: 'other', type: 'income', color: FINANCE_PRO_PALETTE[15] },
                { id: 'cat_viajes', name: 'Viajes y vacaciones', icon: 'plane', type: 'expense', color: FINANCE_PRO_PALETTE[8] },
                { id: 'cat_mascotas', name: 'Mascotas', icon: 'paw', type: 'expense', color: FINANCE_PRO_PALETTE[9] },
                { id: 'cat_deporte', name: 'Deporte', icon: 'dumbbell', type: 'expense', color: FINANCE_PRO_PALETTE[2] },
                { id: 'cat_tecnologia', name: 'Tecnología', icon: 'laptop', type: 'expense', color: FINANCE_PRO_PALETTE[6] },
                { id: 'cat_bienestar', name: 'Bienestar y belleza', icon: 'sparkle', type: 'expense', color: FINANCE_PRO_PALETTE[13] },
                { id: 'cat_alquileres', name: 'Alquileres', icon: 'key', type: 'income', color: FINANCE_PRO_PALETTE[7] },
                // No son gastos reales (son dinero que sigue siendo tuyo,
                // solo que en otra forma) pero necesitan aparecer en la
                // lista de "Gastos" para poder categorizar ahí el dinero
                // que sale de la cuenta corriente hacia un bróker o una
                // compra de coleccionables al importar movimientos.
                { id: 'cat_inversion_gasto', name: 'Inversiones', icon: 'trend', type: 'expense', color: FINANCE_PRO_PALETTE[12] },
                { id: 'cat_coleccionables', name: 'Coleccionables', icon: 'star', type: 'expense', color: FINANCE_PRO_PALETTE[14] },
                { id: 'cat_gasolina', name: 'Gasolina', icon: 'fuel', type: 'expense', color: FINANCE_PRO_PALETTE[2] },
                // Contrapartida de ingreso con el mismo nombre que su gasto
                // — para poder registrar ahí devoluciones/reembolsos (un
                // amigo pagándote su parte de la cuenta) o dinero que
                // vuelve (vender un coleccionable), y que Bitácora lo reste
                // del gasto real de esa categoría en vez de sumarlo aparte
                // como si fuera un ingreso nuevo (ver financeProCategorySpend).
                { id: 'cat_comida_ing', name: 'Comida y bebida', icon: 'food', type: 'income', color: FINANCE_PRO_PALETTE[0] },
                { id: 'cat_coleccionables_ing', name: 'Coleccionables', icon: 'star', type: 'income', color: FINANCE_PRO_PALETTE[14] }
            ];
        }

        const FINANCE_PRO_ACCOUNT_KEYS = ['efectivo', 'bancos', 'online'];

