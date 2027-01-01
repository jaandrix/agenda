        // ============================================================
        //  RENDER
        // ============================================================
        // Uso anónimo de los apartados (GoatCounter, sin cookies ni datos personales): una marca «apartado/<vista>»
        // al abrir cada uno (como mucho una cada 30 min por vista) y, una vez al día, «uso/activo» y el dispositivo.
        // Así se sabe qué apartados se usan. Los dispositivos del creador no cuentan (se marcan al entrar en modo
        // desarrollador) para no tapar el uso real.
        let usoUltimaVista = null;
        function contarApartado(view) {
            const gc = window.goatcounter;
            if (view === usoUltimaVista || !gc?.count || devModeActive) return;
            usoUltimaVista = view;
            try {
                if (localStorage.getItem('bitacora-uso-no-contar') === '1') return;
                const marcas = JSON.parse(sessionStorage.getItem('bitacora-uso') || '{}');
                if (Date.now() - (marcas[view] || 0) < 30 * 60000) return;
                marcas[view] = Date.now();
                sessionStorage.setItem('bitacora-uso', JSON.stringify(marcas));
                gc.count({ path: 'apartado/' + view, title: NAV_VIEW_LABELS[view] || view, event: true });
                const hoy = todayISO();
                if (localStorage.getItem('bitacora-uso-dia') !== hoy) {
                    localStorage.setItem('bitacora-uso-dia', hoy);
                    gc.count({ path: 'uso/activo', title: 'abre la app', event: true });
                    gc.count({ path: 'uso/' + (mobileStandaloneActive ? 'movil' : 'escritorio'), title: mobileStandaloneActive ? 'móvil' : 'escritorio', event: true });
                }
            } catch (e) { /* sin almacenamiento o sin red: no se cuenta */ }
        }

        function render() {
            // Repintar mientras la hoja baja y el velo se aclara cambiaba lo de detrás en mitad del cierre (95 sitios
            // hacen closeModal() y luego render()): se deja para cuando el modal ha desaparecido del todo.
            if (document.querySelector('#modal-container .modal-overlay[data-cerrando]')) { repintarAlCerrar = true; return; }
            invalidateLinkableIndex();
            financeSaldosCache = null;
            if (currentView === 'studies' && !apartadoVisible('studies')) currentView = estudiosVistaInicial() || 'calendar';
            if (!apartadoVisible(currentView)) currentView = 'calendar';
            // Lo que hay en pantalla se queda hasta que llega el archivo de la vista (suele ser cuestión de milisegundos).
            const grupoPorCargar = vistaPorCargar(currentView);
            if (grupoPorCargar) { cargarVistaYPintar(grupoPorCargar); return; }
            const suave = suaveAntes();
            contarApartado(currentView);
            actualizarFranjaEjemplo();
            pintarAvatarCabecera();
            const content = document.getElementById('content');
            // En el móvil #content está oculto y lo pinta renderMobileShell:
            // construir aquí también la versión de escritorio era trabajo
            // doble (y dejaba ids repetidos). Solo se lanzan las cargas de
            // datos que rellenan esos apartados, como antes.
            if (currentView === 'finances') prepararFinanzasYGuardar();
            if (currentView === 'goals') objetivosRevisarYGuardar();
            if (mobileStandaloneActive) {
                if (content.firstChild) content.innerHTML = '';
                ({
                    documents: () => loadDocuments(),
                    friends: () => loadFriendsViewData(),
                    suggestions: () => loadMySuggestions(),
                    bandeja: () => { if (!aplicandoBandeja && Date.now() - bandejaUltimaLectura > 15000) setTimeout(aplicarBandejaConector, 0); },
                    settings: () => {
                        if (typeof pwaSyncInstallButton === 'function') pwaSyncInstallButton();
                        loadSettingsSubscriptionInfo();
                        cargarConectoresAjustes();
                        loadSettingsPushInfo();
                    },
                })[currentView]?.();
            }
            else if (currentView === 'calendar') content.innerHTML = renderCalendar();
            else if (currentView === 'home') content.innerHTML = renderHome();
            else if (currentView === 'culture') content.innerHTML = renderCulture();
            else if (currentView === 'travels') { content.innerHTML = renderTravels();
                if (window._openTripId && tripManagerTab === 'documentos') loadTripDocuments(window._openTripId);
                if (window._openTripId && tripManagerTab === 'mapa') { const t = getTrip(window._openTripId); if (t) setTimeout(() => initTripMap(t), 0); } }
            else if (currentView === 'work') content.innerHTML = renderWork();
            else if (currentView === 'projects') content.innerHTML = renderProjects();
            else if (currentView === 'events') content.innerHTML = renderEvents();
            else if (currentView === 'documents') { content.innerHTML = renderDocuments();
                loadDocuments(); }
            else if (currentView === 'finances') { content.innerHTML = renderFinances();
                financeDibujarGrafica(); }
            else if (currentView === 'tags') content.innerHTML = renderTagsView();
            else if (currentView === 'graph') content.innerHTML = renderGraph();
            else if (currentView === 'notes') content.innerHTML = renderNotes();
            else if (currentView === 'goals') content.innerHTML = renderGoals();
            else if (currentView === 'planner') content.innerHTML = renderPlanner();
            else if (currentView === 'habits') content.innerHTML = renderHabits();
            else if (currentView === 'collectibles') content.innerHTML = renderCollectibles();
            else if (currentView === 'friends') { content.innerHTML = renderFriendsView();
                loadFriendsViewData(); }
            else if (currentView === 'studies') content.innerHTML = renderStudies();
            else if (currentView === 'links') content.innerHTML = renderLinks();
            else if (currentView === 'actualizaciones') content.innerHTML = renderActualizaciones();
            else if (currentView === 'transporte') { content.innerHTML = renderTransporte(); transporteTrasPintar(); }
            else if (currentView === 'universidad') content.innerHTML = renderUniversidad();
            else if (currentView === 'profesorado') content.innerHTML = renderProfesorado();
            else if (currentView === 'compra') content.innerHTML = renderCompra();
            else if (currentView === 'estudiar') content.innerHTML = renderEstudiar();
            else if (currentView === 'suggestions') { content.innerHTML = renderSuggestions(); loadMySuggestions(); }
            else if (currentView === 'avisos') content.innerHTML = renderAvisosApartado();
            else if (currentView === 'bandeja') { content.innerHTML = renderBandeja(); if (!aplicandoBandeja && Date.now() - bandejaUltimaLectura > 15000) setTimeout(aplicarBandejaConector, 0); }
            else if (currentView === 'settings') { content.innerHTML = renderSettings();
                if (typeof pwaSyncInstallButton === 'function') pwaSyncInstallButton();
                loadSettingsSubscriptionInfo();
                cargarConectoresAjustes();
                loadSettingsPushInfo(); }
            updateAddButton();
            updateFabIcon();

            if (mobileStandaloneActive) renderMobileShell(); else { financeVigilarCifras(); marPintar(); }
            suaveDespues(suave);
        }

        // ============================================================
        //  RENDER: CALENDAR
        // ============================================================
        let calYear = new Date().getFullYear();
        let calMonth = new Date().getMonth();
        let calViewMode = 'month'; // 'day' | 'week' | 'month'
        let calSelectedDate = todayISO();
        const CAL_MONTH_NAMES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
            'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
        ];
        const CAL_DAY_LETTERS = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];

        // Los del 29 de febrero se celebran el 28 los años que no lo tienen (como los cargos del día 31 en un mes corto).
        function cumpleEnAnio(birthDate, anio) {
            const md = String(birthDate).slice(5, 10), y = Number(anio);
            return `${anio}-${md === '02-29' && new Date(y, 1, 29).getMonth() !== 1 ? '02-28' : md}`;
        }

        // Los años que cumple el día que se está mirando, no los de hoy: en diciembre, enero ya es el año que viene.
        function aniosQueCumple(e, date) {
            const n = e.birthDate && !e.sinAnio ? Number(String(date).slice(0, 4)) - parseInt(e.birthDate.split('-')[0]) : null;
            return n >= 0 ? n : null;
        }

        function viajeConRango(e) {
            return e.type === 'travel' && !!e.startDate && e.endDate > e.startDate;
        }

        // ============================================================
        //  EVENTOS QUE SE REPITEN
        //  Se guarda un solo evento con `repite`: { cada: 'dia' | 'semana' | 'mes' | 'anio', dias: [0-6, domingo es 0],
        //  hasta, salvo: [fechas quitadas], ancla } y sus días se calculan al pintar. `date` es siempre su primer día.
        //  Cada día posterior es una copia con el id «<id>@<fecha>» (entradaPorId la rehace). `ancla` guarda el primer
        //  día original cuando se quita ese: sin ella, una del día 31 que pasa a empezar en febrero se quedaría en el 28.
        //  La misma cuenta está en supabase/functions/_shared/repeticion.ts (pruebas/eventos-repetidos.mjs las compara).
        // ============================================================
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
        // Los días de una serie entre dos fechas, incluido el primero. Sin `hasta`, mira dos años (basta para «cada año»).
        function repiteEntre(e, desde, hasta, max = 400) {
            const dias = [], d = new Date((desde > e.date ? desde : e.date) + 'T12:00:00');
            for (let n = 0; n < 800 && dias.length < max; n++, d.setDate(d.getDate() + 1)) {
                const iso = isoLocal(d);
                if ((hasta && iso > hasta) || (e.repite.hasta && iso > e.repite.hasta && iso > e.date)) break;
                if (repiteToca(e, iso)) dias.push(repiteOcurrencia(e, iso));
            }
            return dias;
        }
        // Lo que se repite en un día; el primer día de cada serie no, que ya sale por su fecha como cualquier evento.
        function repetidosDelDia(iso, lista = entries) {
            return lista.filter(e => e.repite && e.type === 'event' && e.date !== iso && repiteToca(e, iso)).map(e => repiteOcurrencia(e, iso));
        }
        function entradaPorId(id) {
            const e = entries.find(x => x.id === id);
            const m = !e && /^(.+)@(\d{4}-\d{2}-\d{2})$/.exec(String(id));
            const serie = m && entries.find(x => x.id === m[1]);
            return e || (serie && repiteToca(serie, m[2]) ? repiteOcurrencia(serie, m[2]) : undefined);
        }
        // En una lista por fechas, una serie sale una vez, en su próximo día (o en el primero si ya terminó).
        const eventoEnLista = e => (e.repite && repiteEntre(e, todayISO(), '', 1)[0]) || e;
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

        // Los minutos en que acaba algo que empieza a `ini`: pasa de 1440 si termina de madrugada (hasta doce horas
        // después). null si no tiene fin o no cuadra.
        function calFin(ini, fin) {
            const a = calMinutos(ini), b = calMinutos(fin);
            if (a === null || b === null || a === b) return null;
            return b > a ? b : b + 1440 - a <= 720 ? b + 1440 : null;
        }

        // Con qué otro evento se pisa uno, mirando sus días de los próximos dos meses. Un evento sin hora de fin cuenta solo
        // como su hora de inicio. No entran los partidos que añade Bitácora, los viajes ni el trabajo de cada día.
        function eventoQueSePisa(ev) {
            const hoy = todayISO(), ini = calMinutos(ev.time);
            if (!ev.date || ini === null) return null;
            const tope = new Date(hoy + 'T12:00:00'); tope.setDate(tope.getDate() + 60);
            const dias = ev.repite ? repiteEntre(ev, hoy, isoLocal(tope), 61).map(x => x.date) : ev.date >= hoy ? [ev.date] : [];
            const fin = calFin(ev.time, ev.endTime) ?? ini, ix = indiceEntradas();
            for (const dia of dias) {
                const otro = getDayAllEntries(dia, ix).find(o => {
                    if (o.type !== 'event' || o.id === ev.id || o._serie === ev.id || String(o.id).startsWith('srv_')) return false;
                    const a = calMinutos(o.time), b = calFin(o.time, o.endTime) ?? a;
                    return a !== null && (a === ini || (a < fin && ini < b));
                });
                if (otro) return { otro, dia };
            }
            return null;
        }
        function avisoSePisa(ev) {
            const c = eventoQueSePisa(ev);
            if (!c) return '';
            const hora = c.otro.endTime ? `de ${c.otro.time} a ${c.otro.endTime}` : `a las ${c.otro.time}`;
            return `Guardado. Se pisa con «${c.otro.title}», ${hora}${c.dia === ev.date ? '' : `, el ${fechaEs(c.dia, { day: 'numeric', month: 'long' })}`}`;
        }

        // Los avisos de un evento, en minutos de antelación. Sin `avisos`, el de siempre: una hora antes.
        const AVISOS_EVENTO = [[0, 'a la hora'], [10, '10 min antes'], [30, '30 min antes'], [60, 'una hora antes'], [120, '2 horas antes'], [1440, 'un día antes'], [2880, '2 días antes'], [10080, 'una semana antes']];
        function avisosDeEvento(e) {
            if (e?.sinAviso) return [];
            const l = [...new Set((Array.isArray(e?.avisos) ? e.avisos : []).filter(n => Number.isFinite(n) && n >= 0 && n <= 10080))];
            return l.length ? l.sort((a, b) => a - b) : [60];
        }
        const avisosTexto = l => l.map(n => (AVISOS_EVENTO.find(a => a[0] === n) || [0, `${n} min antes`])[1]).join(', ');

        function getRecurringCalendarEntries(dateStr, cobros = entries, series = entries) {
            const day = Number(String(dateStr).slice(8, 10));
            if (!day) return [];
            const year = Number(String(dateStr).slice(0, 4));
            const month = Number(String(dateStr).slice(5, 7));
            const daysInMonth = new Date(year, month, 0).getDate();
            return cobros.filter(e => {
                if (!cobroEsRecurrente(e) || !suscripcionVigente(e, dateStr)) return false;
                const c = cobroDe(e);
                if (c.cada === 1 && !Number(e.renewalDay)) return false;
                return Math.min(c.dia, daysInMonth) === day && cobroToca(e, String(dateStr).slice(0, 7));
            }).map(e => ({ ...e, amount: cobroDe(e).importe, date: dateStr, _recurringPayment: true })).concat(repetidosDelDia(dateStr, series), citasLaboralesCalendario(dateStr), serviciosCalendario(dateStr));
        }

        // Con dos años (una semana a caballo de Nochevieja), los cumpleaños salen en el suyo.
        function buildEntriesByDate(year, yearFin = year) {
            const entriesByDate = {};
            const poner = (fecha, e) => (entriesByDate[fecha] = entriesByDate[fecha] || []).push(e);
            entries.forEach(e => {
                if (NON_CALENDAR_TYPES.includes(e.type)) return;
                if (isCalendarLogEntry(e)) return;
                if (e.type === 'birthday' && e.birthDate) {
                    for (let y = year; y <= yearFin; y++) poner(cumpleEnAnio(e.birthDate, y), e);
                    return;
                }
                if (viajeConRango(e)) {
                    const fin = e.endDate < `${yearFin}-12-31` ? e.endDate : `${yearFin}-12-31`;
                    const d = new Date((e.startDate > `${year}-01-01` ? e.startDate : `${year}-01-01`) + 'T12:00:00');
                    for (let iso = isoLocal(d); iso <= fin; d.setDate(d.getDate() + 1), iso = isoLocal(d)) poner(iso, e);
                    return;
                }
                const date = e.date || e.startDate || '';
                if (date) poner(date, e);
            });
            return entriesByDate;
        }

        function greetingText() {
            const h = new Date().getHours();
            if (h < 6) return 'buenas noches.';
            if (h < 13) return 'buenos días.';
            if (h < 20) return 'buenas tardes.';
            return 'buenas noches.';
        }

        // Mes → semana → día es acercarse: la vista nueva crece desde lo
        // que se pulsó; volver atrás es alejarse.
        const CAL_NIVEL_ZOOM = { month: 0, week: 1, day: 2 };

        function setCalView(mode) {
            const antes = CAL_NIVEL_ZOOM[calViewMode], despues = CAL_NIVEL_ZOOM[mode];
            const tipo = despues > antes ? 'acercar' : despues < antes ? 'alejar' : 'fundido';
            vtOrigenEnContenido();
            // Desde el mes, la semana y el día se abren en lo que se está viendo: hoy si es el mes en curso. El último día
            // pulsado podía ser de otro mes o de hace semanas.
            if (calViewMode === 'month' && mode !== 'month') {
                const visto = `${calYear}-${String(calMonth + 1).padStart(2, '0')}`, hoy = todayISO();
                calSelectedDate = hoy.startsWith(visto) ? hoy : calSelectedDate.startsWith(visto) ? calSelectedDate : `${visto}-01`;
            }
            conTransicion(tipo, () => { calViewMode = mode; render(); });
        }

        // Si cambia el día con la app abierta y se estaba mirando el mes de hoy, se pasa al nuevo: el 1 de enero la
        // cabecera decía «1 de enero» sobre la cuadrícula de diciembre. Si se miraba otro mes, no se mueve.
        let calUltimoHoy = todayISO();
        function calSeguirHoy() {
            const hoy = todayISO();
            if (hoy === calUltimoHoy) return;
            if (`${calYear}-${String(calMonth + 1).padStart(2, '0')}` === calUltimoHoy.slice(0, 7)) {
                calYear = Number(hoy.slice(0, 4));
                calMonth = Number(hoy.slice(5, 7)) - 1;
                if (calSelectedDate === calUltimoHoy) calSelectedDate = hoy;
            }
            calUltimoHoy = hoy;
        }

        function selectCalDate(dateStr) {
            calSelectedDate = dateStr;
            window._selectedDate = dateStr;
            const d = new Date(dateStr + 'T12:00:00');
            calYear = d.getFullYear();
            calMonth = d.getMonth();
            render();
        }

        // ============================================================
        //  VISTA ANUAL (calendario de puntos, un punto por día)
        // ============================================================
        // Puntuación de esfuerzo (1-5) por día: cuánto te esforzaste ese día
        // en cumplir tus objetivos. Se puntúa pulsando su bolita en la
        // vista "esfuerzo." del calendario anual.
        let dailyEffort = {};

        // ============================================================
        //  ESFUERZO (antes el calendario anual de bolitas, con vistas de
        //  días y viajes que no se usaban): una bolita por día del año,
        //  más intensa cuanto más te esforzaste. El selector va debajo de
        //  la rejilla, con hoy elegido de entrada, para puntuar sin abrir
        //  otro modal encima.
        // ============================================================
        const ESFUERZO_PALABRAS = ['', 'flojo', 'justo', 'normal', 'bien', 'a tope'];
        let esfuerzoDia = null;

        function abrirCalendarioAnual() {
            yearCalYear = new Date().getFullYear();
            esfuerzoDia = todayISO();
            if (document.getElementById('anual-overlay')) return;
            vtCortar();
            const origen = document.querySelector('.year-cal-btn');
            const r = origen?.getBoundingClientRect();
            const overlay = document.createElement('div');
            overlay.id = 'anual-overlay';
            overlay.className = 'anual-overlay';
            overlay.style.setProperty('--dx', r ? Math.round(r.left + r.width / 2 - window.innerWidth / 2) + 'px' : '0px');
            overlay.style.setProperty('--dy', r ? Math.round(r.top + r.height / 2 - window.innerHeight / 2) + 'px' : '0px');
            overlay.innerHTML = `<button class="anual-cerrar" onclick="cerrarCalendarioAnual()" aria-label="Cerrar"><i class='ico ico-x' aria-hidden=true></i></button><div class="anual-flotante" id="anual-flotante">${renderCalendarioAnual()}</div>`;
            overlay.addEventListener('click', e => { if (e.target === overlay) cerrarCalendarioAnual(); });
            document.body.appendChild(overlay);
            document.addEventListener('keydown', cerrarCalendarioAnualConTecla, true);
            requestAnimationFrame(() => requestAnimationFrame(() => overlay.classList.add('abierto')));
        }

        function cerrarCalendarioAnualConTecla(e) {
            if (e.key !== 'Escape' || document.querySelector('#modal-container .modal-overlay')) return;
            e.stopPropagation();
            cerrarCalendarioAnual();
        }

        function cerrarCalendarioAnual() {
            const overlay = document.getElementById('anual-overlay');
            if (!overlay || overlay.classList.contains('cerrando')) return;
            overlay.classList.add('cerrando');
            overlay.classList.remove('abierto');
            document.removeEventListener('keydown', cerrarCalendarioAnualConTecla, true);
            setTimeout(() => overlay.remove(), 420);
        }

        function refrescarCalendarioAnual() {
            const cont = document.getElementById('anual-flotante');
            if (cont) cont.innerHTML = renderCalendarioAnual();
        }

        function cambiarYearCal(delta) {
            yearCalYear += delta;
            const hoy = todayISO();
            esfuerzoDia = String(yearCalYear) === hoy.slice(0, 4) ? hoy : null;
            refrescarCalendarioAnual();
        }

        function yearCalDias() {
            const dias = [];
            const hoy = todayISO();
            for (let m = 0; m < 12; m++) {
                const n = new Date(yearCalYear, m + 1, 0).getDate();
                for (let d = 1; d <= n; d++) {
                    const iso = `${yearCalYear}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                    dias.push({ iso, m, d, futuro: iso > hoy, hoy: iso === hoy });
                }
            }
            return dias;
        }

        const esfuerzoMedia = l => l.length ? (l.reduce((a, b) => a + b, 0) / l.length).toLocaleString('es-ES', { maximumFractionDigits: 1 }) : '';

        function renderYearCalResumen() {
            const notas = yearCalDias().map(x => dailyEffort[x.iso]).filter(Boolean);
            if (!notas.length) return `todavía sin días puntuados en ${yearCalYear}.`;
            const mes = todayISO().slice(0, 7);
            const delMes = Object.entries(dailyEffort).filter(([k]) => k.startsWith(mes)).map(([, v]) => v);
            return `${notas.length} ${notas.length === 1 ? 'día puntuado' : 'días puntuados'}, media ${esfuerzoMedia(notas)}${String(yearCalYear) === mes.slice(0, 4) && delMes.length ? `, ${esfuerzoMedia(delMes)} este mes` : ''}.`;
        }

        function renderEsfuerzoSelector() {
            if (!esfuerzoDia) return `<div class="esf-selector esf-vacio">Toca un día para puntuarlo.</div>`;
            const actual = dailyEffort[esfuerzoDia] || 0;
            const fecha = esfuerzoDia === todayISO() ? 'hoy' : `el ${new Date(esfuerzoDia + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')}`;
            return `<div class="esf-selector">
                <div class="esf-pregunta"><span>¿cómo fue ${escapeHtml(fecha)}?</span>${actual ? `<button class="esf-quitar" onclick="setDailyEffort('${esfuerzoDia}', 0)">quitar.</button>` : ''}</div>
                <div class="esf-botones">${[1, 2, 3, 4, 5].map(n => `<button class="esf-btn ${actual === n ? 'on' : ''}" data-n="${n}" onclick="setDailyEffort('${esfuerzoDia}', ${n})"><b>${n}</b><span>${ESFUERZO_PALABRAS[n]}</span></button>`).join('')}</div>
            </div>`;
        }

        function renderCalendarioAnual() {
            const dias = yearCalDias();
            const meses = ['e', 'f', 'm', 'a', 'm', 'j', 'j', 'a', 's', 'o', 'n', 'd'];
            let filas = '';
            for (let m = 0; m < 12; m++) {
                const delMes = dias.filter(x => x.m === m);
                const celdas = delMes.map(x => `<span class="anual-estrella" style="--o:${x.m + x.d}" data-fecha="${x.iso}" title="${x.iso}"${x.futuro ? ' data-futuro' : ''}${x.hoy ? ' data-hoy' : ''}${dailyEffort[x.iso] ? ` data-esfuerzo="${dailyEffort[x.iso]}"` : ''}${x.iso === esfuerzoDia ? ' data-sel' : ''}></span>`).join('');
                filas += `<div class="anual-fila"><span class="anual-mes">${meses[m]}</span><div class="anual-dias">${celdas}</div><span class="esf-media-mes" data-mes="${m}">${esfuerzoMedia(delMes.map(x => dailyEffort[x.iso]).filter(Boolean))}</span></div>`;
            }
            return `
                <div class="esf-titulo">esfuerzo.</div>
                <div class="anual-cabecera">
                    <button class="anual-flecha" onclick="cambiarYearCal(-1)" aria-label="Año anterior"><i class='ico ico-izq' aria-hidden=true></i></button>
                    <div class="anual-anio">${yearCalYear}</div>
                    <button class="anual-flecha" onclick="cambiarYearCal(1)" aria-label="Año siguiente"><i class='ico ico-der' aria-hidden=true></i></button>
                </div>
                <div class="anual-resumen" id="anual-resumen">${renderYearCalResumen()}</div>
                <div class="anual-grid" data-vista="esfuerzo" onclick="clickEstrellaAnual(event)">${filas}</div>
                <div id="esf-selector">${renderEsfuerzoSelector()}</div>
                <div class="anual-leyenda">${[1, 2, 3, 4, 5].map(n => `<span class="anual-leyenda-item"><span class="anual-estrella" data-esfuerzo="${n}"></span>${ESFUERZO_PALABRAS[n]}</span>`).join('')}</div>`;
        }

        function clickEstrellaAnual(e) {
            const estrella = e.target.closest('.anual-estrella');
            if (!estrella || estrella.hasAttribute('data-futuro')) return;
            esfuerzoDia = estrella.dataset.fecha;
            document.querySelectorAll('#anual-flotante .anual-estrella[data-sel]').forEach(x => x.removeAttribute('data-sel'));
            estrella.setAttribute('data-sel', '');
            document.getElementById('esf-selector').innerHTML = renderEsfuerzoSelector();
        }

        async function setDailyEffort(dateStr, value) {
            if (value > 0) dailyEffort[dateStr] = value; else delete dailyEffort[dateStr];
            const estrella = document.querySelector(`#anual-flotante .anual-estrella[data-fecha="${dateStr}"]`);
            if (estrella) { if (value > 0) estrella.dataset.esfuerzo = value; else estrella.removeAttribute('data-esfuerzo'); }
            const resumen = document.getElementById('anual-resumen');
            if (resumen) resumen.innerHTML = renderYearCalResumen();
            const sel = document.getElementById('esf-selector');
            if (sel) sel.innerHTML = renderEsfuerzoSelector();
            const media = document.querySelector(`#anual-flotante .esf-media-mes[data-mes="${Number(dateStr.slice(5, 7)) - 1}"]`);
            if (media && dateStr.startsWith(String(yearCalYear))) media.textContent = esfuerzoMedia(Object.entries(dailyEffort).filter(([k]) => k.startsWith(dateStr.slice(0, 7))).map(([, v]) => v));
            try { await saveData(); } catch (e) { console.error('Error guardando el esfuerzo diario:', e); showToast('No se pudo guardar en la nube', true); }
        }

        // ============================================================
        //  RENDER: HOME (calendario estilo Stoic)
        // ============================================================
        // "En este día, hace...": entradas y notas de exactamente el mismo día
        // y mes (en años anteriores). Se guarda id+tipo (no solo título) para
        // poder abrir directamente la entrada/nota original al pulsarla.
        // Fija el mediodía al parsear fechas sin hora ("YYYY-MM-DD") para que
        // getMonth()/getDate() no se desplacen un día en zonas horarias por
        // detrás de UTC (mismo patrón ya usado en el resto de la app).
        function parseFechaSegura(raw) {
            const soloFecha = /^\d{4}-\d{2}-\d{2}$/.test(raw);
            return new Date(soloFecha ? raw + 'T12:00:00' : raw);
        }

        function buildOnThisDayItems() {
            const hoy = new Date();
            const mes = hoy.getMonth(), dia = hoy.getDate(), anioActual = hoy.getFullYear();
            const esMismoDia = d => d && d.getMonth() === mes && d.getDate() === dia && d.getFullYear() < anioActual;
            const items = [];

            (Array.isArray(entries) ? entries : []).forEach(e => {
                // Los «Completado: ...» que deja marcar una tarea no son un recuerdo.
                if (e.calendarLog || e.sinAnio || /^(planner_done_|recurring_done_)/.test(e.id || '')) return;
                const raw = e.date || e.startDate || e.createdAt;
                if (!raw) return;
                const d = parseFechaSegura(raw);
                if (isNaN(d) || !esMismoDia(d)) return;
                items.push({
                    id: e.id,
                    kind: 'entry',
                    title: e.title || e.destination || e.company || 'Entrada',
                    type: (TYPE_LABELS[e.type] || e.type || 'Entrada'),
                    year: d.getFullYear()
                });
            });

            (Array.isArray(notes) ? notes : []).forEach(n => {
                const raw = n.date || n.createdAt;
                if (!raw) return;
                const d = parseFechaSegura(raw);
                if (isNaN(d) || !esMismoDia(d)) return;
                items.push({
                    id: n.id,
                    kind: 'note',
                    title: n.title || (typeof formatNoteTitle === 'function' ? formatNoteTitle(n.date) : 'Nota'),
                    type: 'Nota',
                    year: d.getFullYear()
                });
            });

            return items.sort((a, b) => b.year - a.year);
        }

        function openOnThisDayItem(kind, id) {
            if (kind === 'entry' && typeof openEntryDetail === 'function') openEntryDetail(id);
            else if (kind === 'note' && typeof openReadNote === 'function') openReadNote(id);
        }

        // Quitado del calendario el 30-10 (a Alejandro le molestaba a la vista); desde el 22-11 vuelve como un botón
        // discreto al final del planificador de hoy, como el de la luz, que abre los recuerdos en una hoja.
        function renderEnEsteDiaBoton() {
            const n = buildOnThisDayItems().length;
            return n ? `<button class="luz-boton" onclick="openEnEsteDia()">en este día, ${n === 1 ? 'un recuerdo' : n + ' recuerdos'}.</button>` : '';
        }
        function openEnEsteDia() {
            const items = buildOnThisDayItems();
            const anioActual = new Date().getFullYear();
            const fecha = new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'long' });
            openSheet({ content: `<div class="modal-title">en este día.<button class="modal-close" onclick="closeModal()" aria-label="Cerrar"><i class='ico ico-x' aria-hidden=true></i></button></div>
                <p class="finance-modal-note" style="margin-top:0">Lo que pasó un ${escapeHtml(fecha)} de otros años.</p>
                <div class="este-dia">${items.map(it => {
                    const anios = anioActual - it.year;
                    return `<button type="button" class="este-dia-fila" onclick="closeModal(); openOnThisDayItem('${jsAttr(it.kind)}','${jsAttr(it.id)}')">
                        <span class="este-dia-hace">hace ${anios === 1 ? 'un año' : anios + ' años'}</span>
                        <span class="este-dia-txt"><b>${escapeHtml(it.title)}</b><small>${escapeHtml(String(it.type || '').toLowerCase())}, ${it.year}.</small></span>
                    </button>`;
                }).join('') || '<p class="finance-modal-note">Nada de otros años en un día como hoy.</p>'}</div>`, mode: 'detalle' });
        }

        // ============================================================
        //  TIEMPO (Home): icono y temperatura de la ciudad elegida, sin
        //  fondo. Open-Meteo: gratis, sin clave ni registro. Se guarda en el
        //  navegador para pintarlo al instante y se renueva cada 30 min; al
        //  pulsarlo, máximas y mínimas y cambio de ciudad.
        // ============================================================
        const TIEMPO_CACHE = 'bitacora-tiempo';
        let tiempoActual = null;
        let tiempoCargando = false;

        // Iconos sólidos y geométricos, como el resto de la app; heredan el
        // color del texto (sin fondo).
        const TIEMPO_NUBE = 'M24 78h50a18 18 0 0 0 3-35.7A25 25 0 0 0 29 39a19.5 19.5 0 0 0-5 39z';
        const TIEMPO_ICONOS = {
            sol: '<circle cx="50" cy="50" r="20"/><g>' + [0, 45, 90, 135, 180, 225, 270, 315].map(a => `<rect x="46.5" y="8" width="7" height="15" rx="3.5" transform="rotate(${a} 50 50)"/>`).join('') + '</g>',
            luna: '<path d="M60 12a38 38 0 1 0 28 64A32 32 0 0 1 60 12z"/>',
            claros: '<circle cx="36" cy="34" r="15"/>' + [0, 60, 120, 180, 240, 300].map(a => `<rect x="33.5" y="6" width="5" height="9" rx="2.5" transform="rotate(${a} 36 34)"/>`).join('') + `<path d="M34 84h44a15 15 0 0 0 2.5-29.8A21 21 0 0 0 40 55.5a14.3 14.3 0 0 0-6 28.5z"/>`,
            nube: `<path d="${TIEMPO_NUBE}"/>`,
            niebla: '<rect x="14" y="30" width="72" height="9" rx="4.5"/><rect x="22" y="46" width="64" height="9" rx="4.5"/><rect x="14" y="62" width="60" height="9" rx="4.5"/>',
            lluvia: '<path d="M24 62h50a16 16 0 0 0 3-31.7A22 22 0 0 0 30 31a15.5 15.5 0 0 0-6 31z"/><rect x="32" y="70" width="6" height="16" rx="3" transform="rotate(15 35 78)"/><rect x="48" y="70" width="6" height="16" rx="3" transform="rotate(15 51 78)"/><rect x="64" y="70" width="6" height="16" rx="3" transform="rotate(15 67 78)"/>',
            nieve: '<path d="M24 62h50a16 16 0 0 0 3-31.7A22 22 0 0 0 30 31a15.5 15.5 0 0 0-6 31z"/><circle cx="34" cy="76" r="4.5"/><circle cx="50" cy="84" r="4.5"/><circle cx="66" cy="76" r="4.5"/>',
            tormenta: '<path d="M24 58h50a16 16 0 0 0 3-31.7A22 22 0 0 0 30 27a15.5 15.5 0 0 0-6 31z"/><path d="M52 60 38 80h10l-4 16 16-22H50l6-14z"/>',
        };

        function tiempoTipo(code, esDia) {
            if (code === 0) return esDia ? 'sol' : 'luna';
            if (code === 1 || code === 2) return esDia ? 'claros' : 'nube';
            if (code === 3) return 'nube';
            if (code === 45 || code === 48) return 'niebla';
            if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'lluvia';
            if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'nieve';
            if (code >= 95) return 'tormenta';
            return 'nube';
        }

        const TIEMPO_TEXTO = { sol: 'despejado', luna: 'despejado', claros: 'intervalos de nubes', nube: 'nuboso', niebla: 'niebla', lluvia: 'lluvia', nieve: 'nieve', tormenta: 'tormenta' };

        function tiempoIcono(tipo, tam = 20) {
            return `<svg width="${tam}" height="${tam}" viewBox="0 0 100 100" fill="currentColor" aria-hidden="true">${TIEMPO_ICONOS[tipo] || TIEMPO_ICONOS.nube}</svg>`;
        }

        function tiempoClave() {
            return ciudadTiempo ? `${ciudadTiempo.lat.toFixed(3)},${ciudadTiempo.lon.toFixed(3)}` : '';
        }

        function contenidoTiempoWidget() {
            if (!tiempoActual) return '';
            const tipo = tiempoTipo(tiempoActual.code, tiempoActual.esDia);
            const sensacion = Number.isFinite(tiempoActual.sensacion) ? ` <small class="tiempo-sensacion">(${Math.round(tiempoActual.sensacion)}°)</small>` : '';
            return `${tiempoIcono(tipo)}<span>${Math.round(tiempoActual.temp)}°${sensacion}</span>`;
        }

        function renderTiempoWidget() {
            // Sin ciudad elegida no se inventa el tiempo de ninguna: solo un botón suave para elegirla.
            if (!ciudadTiempo) return `<button class="tiempo-widget sin-ciudad" onclick="openTiempo()" title="Elige tu ciudad para ver el tiempo" aria-label="Elige tu ciudad para ver el tiempo">${tiempoIcono('claros', 18)}<span>tu ciudad.</span></button>`;
            if (!tiempoActual) {
                try { const g = JSON.parse(localStorage.getItem(TIEMPO_CACHE) || 'null'); if (g && g.clave === tiempoClave()) tiempoActual = g; } catch (e) { /* sin almacenamiento: se pide a la red */ }
            }
            if (!tiempoActual || Date.now() - tiempoActual.hora > 30 * 60000 || !('sensacion' in tiempoActual)) setTimeout(() => cargarTiempo(!tiempoActual || !('sensacion' in tiempoActual)), 0);
            const c = ciudadTiempo;
            const desc = tiempoActual ? `${c.nombre}: ${TIEMPO_TEXTO[tiempoTipo(tiempoActual.code, tiempoActual.esDia)]}, ${Math.round(tiempoActual.temp)}°${Number.isFinite(tiempoActual.sensacion) ? `, sensación de ${Math.round(tiempoActual.sensacion)}°` : ''}` : c.nombre;
            return `<button class="tiempo-widget" onclick="openTiempo()" title="${escapeHtml(desc)}" aria-label="${escapeHtml(desc)}">${contenidoTiempoWidget()}</button>`;
        }

        async function cargarTiempo(forzar) {
            if (tiempoCargando || !ciudadTiempo) return;
            const clave = tiempoClave();
            if (!forzar && tiempoActual && tiempoActual.clave === clave && Date.now() - tiempoActual.hora < 30 * 60000) return;
            tiempoCargando = true;
            try {
                const c = ciudadTiempo;
                const url = `https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lon}&current=temperature_2m,apparent_temperature,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=4&timezone=auto`;
                const r = await fetch(url).then(x => x.json());
                if (!r?.current) return;
                tiempoActual = {
                    clave, hora: Date.now(), temp: r.current.temperature_2m, sensacion: r.current.apparent_temperature, code: r.current.weather_code, esDia: r.current.is_day === 1,
                    dias: (r.daily?.time || []).map((f, i) => ({ fecha: f, code: r.daily.weather_code[i], max: r.daily.temperature_2m_max[i], min: r.daily.temperature_2m_min[i], lluvia: r.daily.precipitation_probability_max?.[i] }))
                };
                try { localStorage.setItem(TIEMPO_CACHE, JSON.stringify(tiempoActual)); } catch (e) { /* sin almacenamiento */ }
                document.querySelectorAll('.tiempo-widget').forEach(b => { b.innerHTML = contenidoTiempoWidget(); });
                if (document.getElementById('tiempo-modal')) document.getElementById('tiempo-modal').innerHTML = renderTiempoModal();
            } catch (e) {
                console.error('Tiempo:', e);
            } finally {
                tiempoCargando = false;
            }
        }

        function renderTiempoModal() {
            const elegir = nombre => `
                <div class="tiempo-ciudad">
                    <div class="modal-label">ciudad.</div>
                    <input class="modal-input" id="tiempo-ciudad-input" value="${escapeHtml(nombre)}" placeholder="Busca tu ciudad…" oninput="buscarCiudadTiempo(this.value)">
                    <div id="tiempo-ciudad-resultados"></div>
                </div>`;
            if (!ciudadTiempo) return `<p class="finance-modal-note" style="margin-top:0">Elige tu ciudad para ver el tiempo de hoy y de los próximos días.</p>${elegir('')}`;
            if (!tiempoActual) return '<div class="finance-modal-note">Cargando la previsión…</div>';
            const tipo = tiempoTipo(tiempoActual.code, tiempoActual.esDia);
            const hoy = tiempoActual.dias?.[0];
            const nombreDia = f => fechaEs(f, { weekday: 'short' }).replace('.', '');
            return `
                <div class="tiempo-ahora">
                    ${tiempoIcono(tipo, 56)}
                    <div>
                        <div class="tiempo-ahora-temp">${Math.round(tiempoActual.temp)}°${Number.isFinite(tiempoActual.sensacion) ? ` <small class="tiempo-sensacion">(sensación de ${Math.round(tiempoActual.sensacion)}°)</small>` : ''}</div>
                        <div class="tiempo-ahora-desc">${TIEMPO_TEXTO[tipo]}.${hoy ? ` máx ${Math.round(hoy.max)}°, mín ${Math.round(hoy.min)}°` : ''}</div>
                    </div>
                </div>
                ${(tiempoActual.dias || []).length > 1 ? `
                <div class="tiempo-dias">
                    ${tiempoActual.dias.slice(1).map(d => `
                        <div class="tiempo-dia">
                            <span>${nombreDia(d.fecha)}.</span>
                            ${tiempoIcono(tiempoTipo(d.code, true), 22)}
                            <b>${Math.round(d.max)}°</b><small>${Math.round(d.min)}°</small>
                        </div>`).join('')}
                </div>` : ''}
                ${elegir(ciudadTiempo.nombre)}`;
        }

        function openTiempo() {
            showModal(`<div class="modal-title">tiempo.</div><div id="tiempo-modal">${renderTiempoModal()}</div>`);
            cargarTiempo();
        }

        let tiempoBusquedaTimer;
        function buscarCiudadTiempo(texto) {
            clearTimeout(tiempoBusquedaTimer);
            const el = document.getElementById('tiempo-ciudad-resultados');
            if (!el) return;
            if (texto.trim().length < 2) { el.innerHTML = ''; return; }
            tiempoBusquedaTimer = setTimeout(async () => {
                try {
                    const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(texto.trim())}&count=5&language=es&format=json`).then(x => x.json());
                    window._tiempoCiudades = r.results || [];
                    el.innerHTML = window._tiempoCiudades.length ? window._tiempoCiudades.map((c, i) => `
                        <button class="tiempo-ciudad-opcion" onclick="elegirCiudadTiempo(${i})">${escapeHtml(c.name)}<small>${escapeHtml([c.admin1, c.country].filter(Boolean).join(', '))}</small></button>`).join('')
                        : '<div class="finance-modal-note">No encuentro esa ciudad.</div>';
                } catch (e) { el.innerHTML = '<div class="finance-modal-note">No se ha podido buscar ahora.</div>'; }
            }, 300);
        }

        async function elegirCiudadTiempo(i) {
            const c = (window._tiempoCiudades || [])[i];
            if (!c) return;
            ciudadTiempo = { nombre: c.name, lat: c.latitude, lon: c.longitude };
            tiempoActual = null;
            const el = document.getElementById('tiempo-modal');
            if (el) el.innerHTML = renderTiempoModal();
            await cargarTiempo(true);
            render();
            try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        let calAnimClave = null;
        let portadaSaludada = false;
        function renderPortadaSaludo() {
            const nombre = userName && userName.trim() ? escapeHtml(userName.trim().split(/\s+/)[0].toLowerCase()) : 'tú';
            const palabras = `${greetingText().replace(/\.$/, '')},`.split(' ');
            // Las palabras suben una a una solo la primera vez de la sesión; al volver a la portada ya no.
            const animar = !portadaSaludada;
            portadaSaludada = true;
            const trozo = (t, i) => `<span class="ps-palabra" style="--i:${i}">${t}</span>`;
            const fecha = new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
            return `<header class="portada-saludo ${animar ? 'animar' : ''}">
                <h2>${palabras.map(trozo).join(' ')} ${trozo(`<a href="javascript:void(0)" class="username-link" onclick="editUserName()" title="cambiar tu nombre.">${nombre}</a><span class="ps-punto">.</span>`, palabras.length)}</h2>
                <p class="ps-fecha" style="--i:${palabras.length + 1}">${escapeHtml(fecha)}. ${marQuedan()}</p>
            </header>`;
        }

        // Lo que se elige en el «···» del calendario: `servicios.calendario` (sincronizado). Todo apagado si no se toca.
        const calPref = () => servicios.calendario || {};
        function calPrefPoner(cambios) {
            servicios.calendario = { ...calPref(), ...cambios };
            repintarTrasModal();
            return servGuardarDatos();
        }
        // ============================================================
        //  CALENDARIOS SUSCRITOS
        //  La dirección de un .ics, su nombre y su color van en servicios.calendario.suscritos (sincronizado); lo
        //  descargado, en localStorage de cada dispositivo (bitacora-ics-<id>: { url, t, ev }). Es una capa aparte: se ve
        //  en el calendario y nada más, no pasa por `entries` ni por getDayAllEntries, así que no avisa, no cuenta en
        //  Panorama ni se pisa con lo tuyo. Suscribirse, cambiarlos y descargarlos: js/bajo-demanda/calendarios.js.
        // ============================================================
        const SUSCRITOS_CADA = 6 * 3600e3;
        const suscritosMemoria = {};
        let suscritosMirado = 0;
        const calSuscritos = () => (Array.isArray(calPref().suscritos) ? calPref().suscritos : []).filter(c => c?.id);
        function suscritoLeer(c) {
            const m = suscritosMemoria[c.id];
            if (m && m.url === c.url) return m;
            const g = servLeer('bitacora-ics-' + c.id), vale = g?.url === c.url && Array.isArray(g.ev);
            const nuevo = suscritosMemoria[c.id] = { url: c.url, t: vale ? g.t || 0 : 0, ev: vale ? g.ev : [], dias: {} };
            nuevo.ev.forEach((e, i) => { (nuevo.dias[e.date] = nuevo.dias[e.date] || []).push(i); });
            return nuevo;
        }
        // Lo que se pinta en un día además de lo tuyo.
        function capasDelDia(iso) {
            const tareas = tareasDelDia(iso), lista = calSuscritos().filter(c => !c.oculto);
            if (!lista.length) return tareas;
            suscritosAlDia(lista);
            return tareas.concat(lista.flatMap(c => { const m = suscritoLeer(c); return (m.dias[iso] || []).map(i => ({ ...m.ev[i], id: `sus_${c.id}_${i}`, type: 'event', _sus: c })); }));
        }

        // Las tareas del planificador que ya tienen día, si se eligen en el «···». El planificador solo guarda de hoy en
        // adelante (lo pasado se archiva o se arrastra), así que en días pasados no hay. En la app del móvil no hace falta:
        // su inicio ya las enseña y se marcan allí.
        const CAL_TAREAS_POR_DEFECTO = false;
        const calVerTareas = () => calPref().tareas ?? CAL_TAREAS_POR_DEFECTO;
        function tareasDelDia(iso) {
            const lista = !mobileStandaloneActive && calVerTareas() && dayPlanner.days?.[iso];
            if (!Array.isArray(lista)) return [];
            const offset = Math.round((new Date(iso + 'T12:00:00') - new Date(currentPlannerDayKey() + 'T12:00:00')) / 864e5);
            if (offset < 0) return [];
            // La entrega de un trabajo ya sale como evento ese día, y lo apuntado dos veces, una.
            const clave = x => `${String(x.title || '').trim().toLowerCase()}|${x.time || ''}`;
            const deEseDia = entries.filter(e => e.type === 'event' && e.date === iso && !isCalendarLogEntry(e));
            const yaEsta = new Set(deEseDia.map(clave)), trabajos = new Set(deEseDia.map(e => e.linkedItemId).filter(Boolean));
            return lista.filter(it => it && !yaEsta.has(clave(it)) && !trabajos.has(it.linkedAssignmentId))
                .map(it => ({ id: 'tar_' + it.id, type: 'tarea', title: it.title || '', time: it.time || '', notes: it.notes || '', _tarea: { id: it.id, offset, hecha: !!it.done } }));
        }
        const tareaCasilla = e => `<button type="button" class="cal-tarea-check ${e._tarea.hecha ? 'on' : ''}" role="checkbox" aria-checked="${e._tarea.hecha}" aria-label="Hecha: ${escapeHtml(e.title)}" onclick="event.stopPropagation();marcarTareaCal(this,'${jsAttr(e._tarea.id)}',${e._tarea.offset})"></button>`;
        const tareaAbrir = e => `event.stopPropagation();abrirTareaCal('${jsAttr(e._tarea.id)}',${e._tarea.offset})`;
        function marcarTareaCal(b, id, offset) {
            const on = b.classList.toggle('on');
            b.setAttribute('aria-checked', String(on));
            b.closest('.es-tarea')?.classList.toggle('hecha', on);
            // Con la página del día abierta, el calendario de debajo se repinta al cerrarla.
            mobileMarcarRapido = modalEnPantalla();
            togglePlannerItemDone(id, offset);
            mobileMarcarRapido = false;
        }
        function abrirTareaCal(id, offset) {
            openAddPlannerItem(id, offset);
            repintarAlCerrar = true;
        }
        // Al pintar, como mucho cada diez minutos, mira si alguno lleva más de seis horas sin bajarse y lo baja de fondo.
        function suscritosAlDia(lista) {
            if (Date.now() - suscritosMirado < 600e3 || navigator.onLine === false) return;
            suscritosMirado = Date.now();
            const viejos = lista.filter(c => Date.now() - suscritoLeer(c).t > SUSCRITOS_CADA);
            if (viejos.length) setTimeout(() => cargarBajoDemanda('calendarios').then(() => suscritosBajar(viejos)).catch(() => {}), 1500);
        }

        function abrirMenuCalendario(boton) {
            abrirMenuAcciones(boton, [
                [calVerTareas() ? 'ocultar tareas.' : 'ver tareas.', () => calPrefPoner({ tareas: !calVerTareas() })],
                ...(calViewMode === 'month' && matchMedia('(min-width: 1100px)').matches ? [[calPref().titulos ? 'ver solo puntos en el mes.' : 'ver títulos en el mes.', () => calPrefPoner({ titulos: !calPref().titulos })]] : []),
                ['calendarios suscritos.', () => openCalendariosSuscritos()],
                ['importar calendario.', () => openEventsImportModal()],
            ]);
        }

        // Si lo que se ve (el mes, la semana o el día) es lo de hoy.
        function calEnHoy() {
            const hoy = todayISO();
            if (calViewMode === 'month') return `${calYear}-${String(calMonth + 1).padStart(2, '0')}` === hoy.slice(0, 7);
            const lunes = f => servMasDias(f, -((new Date(f + 'T12:00:00').getDay() + 6) % 7));
            return calViewMode === 'week' ? lunes(calSelectedDate) === lunes(hoy) : calSelectedDate === hoy;
        }
        function calIrHoy() {
            const hoy = todayISO();
            const visto = calViewMode === 'month' ? `${calYear}-${String(calMonth + 1).padStart(2, '0')}` : calSelectedDate;
            conTransicion(visto < hoy ? 'adelante' : 'atras', () => selectCalDate(hoy));
        }

        function renderCalendar() {
            calSeguirHoy();
            let html = `<div class="cal-home">${renderPortadaSaludo()}`;
            html += `<div class="cal-fila">
                <div class="culture-tabs">
                    ${[['day','día.'],['week','semana.'],['month','mes.']].map(([id,label]) => `
                        <button class="culture-tab ${calViewMode===id?'active':''}" onclick="setCalView('${id}')">${label}</button>
                    `).join('')}
                </div>
                <button class="year-cal-btn" onclick="abrirCalendarioAnual()" title="Esfuerzo" aria-label="Esfuerzo">
                    <svg width="16" height="16" viewBox="0 0 100 100" fill="currentColor"><circle cx="20" cy="20" r="11"/><circle cx="50" cy="20" r="11"/><circle cx="80" cy="20" r="11"/><circle cx="20" cy="50" r="11"/><circle cx="50" cy="50" r="11"/><circle cx="80" cy="50" r="11"/><circle cx="20" cy="80" r="11"/><circle cx="50" cy="80" r="11"/><circle cx="80" cy="80" r="11"/></svg>
                </button>
                <button class="year-cal-btn" onclick="abrirMenuCalendario(this)" title="Opciones del calendario" aria-label="Opciones del calendario" aria-haspopup="menu" aria-expanded="false"><i class='ico ico-puntos' aria-hidden=true></i></button>
                ${calEnHoy() ? '' : '<button class="cal-ir-hoy" onclick="calIrHoy()">hoy.</button>'}
                ${renderTiempoWidget()}
            </div>`;

            const body = calViewMode === 'month' ? renderCalMonth() : calViewMode === 'week' ? renderCalWeek() : renderCalDay();
            // La rejilla se anima solo al cambiar de vista o de periodo, no en
            // cada repintado (al guardar algo, al marcar un día...).
            const clave = `${calViewMode}|${(body.match(/data-cal-date="(\d{4}-\d{2}-\d{2})"/) || [])[1] || calSelectedDate}`;
            const animar = calAnimClave !== clave;
            calAnimClave = clave;
            html += `<div class="cal-cuerpo">${body}</div>`;

            html += `</div>`;
            return html;
        }

        function changeMonth(delta) {
            conTransicion(delta > 0 ? 'adelante' : 'atras', () => {
                calMonth += delta;
                if (calMonth < 0) { calMonth = 11;
                    calYear--; }
                if (calMonth > 11) { calMonth = 0;
                    calYear++; }
                render();
            });
        }

        function renderCalMonth() {
            const entriesByDate = buildEntriesByDate(calYear);

            for (let d = 1; d <= new Date(calYear, calMonth + 1, 0).getDate(); d++) {
                const dateStr = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                const recurring = [...getRecurringCalendarEntries(dateStr), ...capasDelDia(dateStr)];
                if (recurring.length) entriesByDate[dateStr] = [...(entriesByDate[dateStr] || []), ...recurring];
            }

            const today = todayISO();
            // Un solo día entra en el orden del tabulador (el elegido, hoy o el 1); entre días se va con las flechas.
            const mesVisto = `${calYear}-${String(calMonth + 1).padStart(2, '0')}`;
            const conFoco = [calSelectedDate, today].find(x => x.startsWith(mesVisto)) || `${mesVisto}-01`;
            const dayNames = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

            const firstDay = new Date(calYear, calMonth, 1).getDay();
            const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
            const offset = (firstDay + 6) % 7;

            const prevMonth = new Date(calYear, calMonth, 0);
            const daysInPrevMonth = prevMonth.getDate();

            const linea = renderLineaFestivos('cal-linea', true);
            let html = `
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
                <button class="cal-nav-arrow" onclick="changeMonth(-1)" aria-label="Mes anterior"><i class='ico ico-izq' aria-hidden=true></i></button>
                <span style="font-size:17px;font-weight:600;color:var(--text-primary)">${CAL_MONTH_NAMES[calMonth]} ${calYear}</span>
                <button class="cal-nav-arrow" onclick="changeMonth(1)" aria-label="Mes siguiente"><i class='ico ico-der' aria-hidden=true></i></button>
            </div>
            ${linea}
            <div class="vt-interior ${calPref().titulos ? 'cal-con-titulos' : ''}" style="--filas:${Math.ceil((offset + daysInMonth) / 7)};${linea ? '--linea:60px;' : ''}display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:3px">`;

            dayNames.forEach(d => {
                html +=
                    `<div style="text-align:center;font-size:10px;font-weight:600;text-transform:uppercase;color:var(--text-secondary);padding:6px 0 10px 0">${d}</div>`;
            });

            for (let i = 0; i < offset; i++) {
                const day = daysInPrevMonth - offset + i + 1;
                html +=
                    `<div style="background:transparent;border-radius:16px;padding:5px 4px 6px 4px;min-height:54px;text-align:center;border:1px solid transparent"><span style="font-size:13px;font-weight:600;opacity:0.3;color:var(--text-secondary)">${day}</span></div>`;
            }

            for (let d = 1; d <= daysInMonth; d++) {
                const dateStr =
                    `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                const isToday = dateStr === today;
                const dayEntries = entriesByDate[dateStr] || [];

                // Un punto por evento (no uno por color distinto) para que
                // el número de puntos refleje cuántos eventos hay ese día,
                // de un vistazo, sin tener que abrirlo.
                const barsHtml = dayEntries.slice(0, 4).map(e => {
                    if (e._tarea) return `<span class="cal-punto-tarea ${e._tarea.hecha ? 'hecha' : ''}"></span>`;
                    const cat = categories.find(c => c.id === e.categoryId);
                    const color = cat ? tintaCategoria(cat.color) : 'var(--text-muted)';
                    return `<span style="width:5px;height:5px;border-radius:50%;display:block;background:${calPuntoColor(e, color)};flex-shrink:0"></span>`;
                }).join('');

                const extra = dayEntries.length > 4 ?
                    `<span style="font-size:8px;line-height:5px;color:var(--text-secondary);flex-shrink:0">+${dayEntries.length - 4}</span>` :
                    '';

                const festivo = festivoDe(dateStr) && !festivosDiscretos() ? festivoDe(dateStr) : null;
                const festivoPunto = festivosDiscretos() && festivoDe(dateStr) ? `<span class="cal-punto-festivo" title="${escapeHtml(festivoDe(dateStr).nombre)}"></span>` : '';
                html += `
                <div class="cal-month-cell ${isToday ? 'is-today' : ''} ${festivo ? 'es-festivo' : ''}" data-cal-date="${dateStr}" role="button" tabindex="${dateStr === conFoco ? 0 : -1}" aria-label="${calEtiquetaDia(dateStr, dayEntries.length)}" ${isToday ? 'aria-current="date"' : ''} onclick="showDayEntries('${dateStr}')" onkeydown="calTeclaDia(event)" ${festivo ? `title="${escapeHtml(festivo.nombre)}"` : ''}>
                    <span class="cal-num" style="font-size:13px;font-weight:600;display:block;margin-bottom:4px;color:var(--text-primary)">${d}</span>
                    ${festivo ? `<span class="cal-festivo">${escapeHtml(festivo.nombre)}</span>` : ''}
                    <div class="cal-puntos" style="display:flex;flex-direction:row;flex-wrap:wrap;gap:3px;align-items:center;justify-content:center">${festivoPunto}${barsHtml}${extra}</div>
                    ${calPref().titulos ? renderCalTitulos(dayEntries) : ''}
                </div>`;
            }

            const totalDays = offset + daysInMonth;
            const remaining = (7 - (totalDays % 7)) % 7;
            for (let d = 1; d <= remaining; d++) {
                html +=
                    `<div style="background:transparent;border-radius:16px;padding:5px 4px 6px 4px;min-height:54px;text-align:center;border:1px solid transparent"><span style="font-size:13px;font-weight:600;opacity:0.3;color:var(--text-secondary)">${d}</span></div>`;
            }

            html += `</div>`;

            return html;
        }

        // Los títulos del mes van siempre junto a los puntos: en ancho se ven unos y en estrecho otros (styles.css).
        function renderCalTitulos(lista) {
            const hora = e => e.time || e.startTime || '';
            const hecha = e => (e._tarea?.hecha ? 1 : 0);
            const orden = [...lista].sort((a, b) => hecha(a) - hecha(b) || hora(a).localeCompare(hora(b)));
            const caben = orden.length > 3 ? 2 : 3;
            return `<div class="cal-titulos" aria-hidden="true">${orden.slice(0, caben).map(e => `<span class="${e._tarea ? `es-tarea ${e._tarea.hecha ? 'hecha' : ''}` : ''}" style="--c:${escapeHtml(calPuntoColor(e, 'var(--text-muted)'))}"><i></i><b>${escapeHtml(e.type === 'work' ? e.company || 'trabajo' : e.title || '')}</b></span>`).join('')}${orden.length > caben ? `<small>${orden.length - caben} más</small>` : ''}</div>`;
        }

        function calEtiquetaDia(fecha, cuantas) {
            const festivo = festivoDe(fecha);
            return escapeHtml([fechaEs(fecha, { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', ''), festivo ? `festivo, ${festivo.nombre}` : '', cuantas ? `${cuantas} ${cuantas === 1 ? 'cosa' : 'cosas'}` : 'nada apuntado'].filter(Boolean).join(', '));
        }

        // preventDefault también frena los atajos globales: fuera de un campo, espacio e intro abren el buscador.
        function calTeclaDia(ev) {
            const celda = ev.currentTarget;
            if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
            if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); showDayEntries(celda.dataset.calDate); return; }
            const paso = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7 }[ev.key];
            if (!paso) return;
            ev.preventDefault();
            const dias = [...document.querySelectorAll('.cal-month-cell[data-cal-date]')];
            const otra = dias[dias.indexOf(celda) + paso];
            if (!otra) return;
            celda.tabIndex = -1;
            otra.tabIndex = 0;
            otra.focus();
        }

        function changeWeek(delta) {
            conTransicion(delta > 0 ? 'adelante' : 'atras', () => {
                const d = new Date(calSelectedDate + 'T12:00:00');
                d.setDate(d.getDate() + delta * 7);
                calSelectedDate = isoLocal(d);
                calYear = d.getFullYear();
                calMonth = d.getMonth();
                render();
            });
        }

        // Semana por horas en el escritorio (11-12, a petición de Alejandro, con Upcoming de referencia): una columna
        // por día, lo que no tiene hora arriba y cada cosa con hora como un bloque de su duración. Sin hora de fin se
        // pinta como una casilla corta, sin inventar cuánto dura. El móvil sigue con la semana en tarjetas.
        const CAL_SEMANA_DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
        const CAL_SEMANA_HORA = 52;
        // Un pastel por tipo de cosa (11-12, Alejandro): se distingue de un vistazo qué es cada bloque. Las tareas y lo
        // que no tiene tipo van en gris. En los temas oscuros el pastel se mezcla con la tarjeta (ver comun.css).
        const CAL_PASTEL = {
            social: '#F6D3DE', teatro: '#E9D9F6', cine: '#E2DAF7', concierto: '#DCD5F5',
            futbol: '#CFEBD6', baloncesto: '#F8DFC6', motogp: '#F6D4CC', deportes: '#D3EDDC',
            estudios: '#D4E3F8', exam: '#D4E3F8', hogar: '#F1E8CF', trabajo: '#F8E2C4', work: '#F8E2C4',
            salud: '#F7D7D2', viajes: '#CBEAE8', travel: '#CBEAE8', birthday: '#FAEDB8',
        };
        function calSemanaColor(e) {
            if (e._sus) return `color-mix(in srgb, ${colorSuscrito(e._sus)} 26%, #fff)`;
            if (e.type === 'event') return CAL_PASTEL[e.eventType] || '#E3E7EE';
            return CAL_PASTEL[e.type] || '#E7E7E7';
        }
        // Los puntos del mes heredan el color de la semana, más hondo para que se vea sobre blanco. En asfalto, su gris.
        const colorSuscrito = c => /^#[0-9a-f]{6}$/i.test(c?.color || '') ? c.color : '#3f7be0';
        function calPuntoColor(e, color) {
            if (e._sus) return colorSuscrito(e._sus);
            if (temaEnGrises()) return colorPunto(color, e.eventType || e.type);
            return paletaPapel(calSemanaColor(e).slice(1), .55, .5, .62);
        }
        function calMinutos(h) {
            const m = /^(\d{1,2}):(\d{2})/.exec(h || '');
            return m ? Math.min(24 * 60, (+m[1]) * 60 + (+m[2])) : null;
        }
        function renderCalSemanaHoras(monday) {
            const today = todayISO();
            const domingo = new Date(monday); domingo.setDate(monday.getDate() + 6);
            const entriesByDate = buildEntriesByDate(monday.getFullYear(), domingo.getFullYear());
            const dias = [];
            let primera = 8 * 60, ultima = 21 * 60;
            for (let i = 0; i < 7; i++) {
                const d = new Date(monday);
                d.setDate(monday.getDate() + i);
                const fecha = isoLocal(d);
                const todas = [...(entriesByDate[fecha] || []), ...getRecurringCalendarEntries(fecha), ...capasDelDia(fecha)];
                const conHora = [], sinHora = [];
                todas.forEach(e => {
                    const ini = calMinutos(e.time || e.startTime);
                    if (ini === null) { sinHora.push(e); return; }
                    let fin = calFin(e.time || e.startTime, e.endTime);
                    const corta = fin === null;
                    fin = corta ? ini + 40 : Math.min(fin, 24 * 60);
                    conHora.push({ e, ini, fin, corta });
                    primera = Math.min(primera, Math.floor(ini / 60) * 60);
                    ultima = Math.max(ultima, Math.ceil(fin / 60) * 60);
                });
                conHora.sort((x, y) => x.ini - y.ini || y.fin - x.fin);
                let grupo = [], finGrupo = -1;
                const cerrar = () => { const n = Math.max(...grupo.map(x => x.carril)) + 1; grupo.forEach(x => x.carriles = n); grupo = []; };
                conHora.forEach(x => {
                    if (grupo.length && x.ini >= finGrupo) cerrar();
                    const ocupados = grupo.filter(y => y.fin > x.ini).map(y => y.carril);
                    let c = 0; while (ocupados.includes(c)) c++;
                    x.carril = c; grupo.push(x); finGrupo = Math.max(finGrupo, x.fin);
                });
                if (grupo.length) cerrar();
                dias.push({ d, fecha, conHora, sinHora, hoy: fecha === today });
            }
            ultima = Math.min(24 * 60, ultima);
            const alto = m => ((m - primera) / 60) * CAL_SEMANA_HORA;
            const abrir = e => e.id ? `event.stopPropagation();openEntryDetail('${jsAttr(e.id)}')` : '';
            const horas = [];
            for (let m = primera; m < ultima; m += 60) horas.push(m);
            const ahora = new Date(), minAhora = ahora.getHours() * 60 + ahora.getMinutes();
            const fin = new Date(monday); fin.setDate(monday.getDate() + 6);
            const titulo = monday.getMonth() === fin.getMonth()
                ? `${monday.getDate()} al ${fin.getDate()} de ${CAL_MONTH_NAMES[monday.getMonth()].toLowerCase()}`
                : `${monday.getDate()} de ${CAL_MONTH_NAMES[monday.getMonth()].toLowerCase()} al ${fin.getDate()} de ${CAL_MONTH_NAMES[fin.getMonth()].toLowerCase()}`;
            const haySinHora = dias.some(x => x.sinHora.length);
            return `
            <div class="cal-sem-nav">
                <button class="cal-nav-arrow" onclick="changeWeek(-1)" aria-label="Semana anterior"><i class='ico ico-izq' aria-hidden=true></i></button>
                <span class="cal-sem-titulo">${titulo}.</span>
                <button class="cal-nav-arrow" onclick="changeWeek(1)" aria-label="Semana siguiente"><i class='ico ico-der' aria-hidden=true></i></button>
            </div>
            <div class="cal-sem vt-interior" style="--hora:${CAL_SEMANA_HORA}px">
                <div class="cal-sem-cab">
                    <span></span>
                    ${dias.map(x => `<button class="cal-sem-dia ${x.hoy ? 'hoy' : ''}" onclick="selectCalDate('${x.fecha}');setCalView('day')"><span>${CAL_SEMANA_DIAS[x.d.getDay()]}</span><b>${x.d.getDate()}</b></button>`).join('')}
                </div>
                ${haySinHora ? `<div class="cal-sem-todo">
                    <span class="cal-sem-etq">todo el día</span>
                    ${dias.map(x => `<div class="cal-sem-todo-col">${x.sinHora.slice(0, 3).map(e => e._tarea ? `<div class="cal-sem-chip es-tarea ${e._tarea.hecha ? 'hecha' : ''}">${tareaCasilla(e)}<button type="button" class="cal-tarea-abrir" onclick="${tareaAbrir(e)}">${escapeHtml(e.title)}</button></div>` : `<button class="cal-sem-chip" style="--c:${calSemanaColor(e)}" onclick="${abrir(e)}">${escapeHtml(e.title || '')}</button>`).join('')}${x.sinHora.length > 3 ? `<button class="cal-sem-mas" onclick="selectCalDate('${x.fecha}');setCalView('day')">${x.sinHora.length - 3} más</button>` : ''}</div>`).join('')}
                </div>` : ''}
                <div class="cal-sem-cuerpo">
                    <div class="cal-sem-rejilla" style="height:${alto(ultima)}px">
                        <div class="cal-sem-horas">${horas.map(m => `<span style="top:${alto(m)}px">${String(m / 60).padStart(2, '0')}:00</span>`).join('')}</div>
                        ${dias.map(x => `<div class="cal-sem-col ${x.hoy ? 'hoy' : ''}" onclick="selectCalDate('${x.fecha}');setCalView('day')">
                            ${x.conHora.map(({ e, ini, fin, corta, carril, carriles }) => e._tarea ? `<div class="cal-sem-ev corta es-tarea ${e._tarea.hecha ? 'hecha' : ''}" style="top:${alto(ini)}px;height:${alto(fin) - alto(ini) - 2}px;left:calc(${carril} * 100% / ${carriles} + 2px);width:calc(100% / ${carriles} - 4px)">${tareaCasilla(e)}<button type="button" class="cal-tarea-abrir" onclick="${tareaAbrir(e)}">${escapeHtml(e.title)}<span>${escapeHtml(e.time)}</span></button></div>` : `<button class="cal-sem-ev ${corta ? 'corta' : ''}" style="top:${alto(ini)}px;height:${Math.max(alto(fin) - alto(ini) - 2, 22)}px;left:calc(${carril} * 100% / ${carriles} + 2px);width:calc(100% / ${carriles} - 4px);--c:${calSemanaColor(e)}" onclick="${abrir(e)}"><b>${escapeHtml(e.title || '')}</b><span>${escapeHtml(e.time || e.startTime || '')}${e.endTime && !corta ? ` a ${escapeHtml(e.endTime)}` : ''}</span></button>`).join('')}
                            ${x.hoy && minAhora >= primera && minAhora <= ultima ? `<div class="cal-sem-ahora" style="top:${alto(minAhora)}px"></div>` : ''}
                        </div>`).join('')}
                    </div>
                </div>
            </div>`;
        }
        function calSemanaColocar() {
            const c = document.querySelector('.cal-sem-cuerpo');
            if (!c || c.dataset.colocado) return;
            c.dataset.colocado = '1';
            const ahora = c.querySelector('.cal-sem-ahora'), ev = c.querySelector('.cal-sem-ev');
            const y = ahora ? ahora.offsetTop - c.clientHeight / 3 : ev ? ev.offsetTop - 24 : 0;
            c.scrollTop = Math.max(0, y);
        }

        function renderCalWeek() {
            const base = new Date(calSelectedDate + 'T12:00:00');
            if (!mobileStandaloneActive && window.matchMedia('(min-width: 769px)').matches) {
                const lunes = new Date(base);
                lunes.setDate(base.getDate() - ((base.getDay() + 6) % 7));
                requestAnimationFrame(calSemanaColocar);
                return renderCalSemanaHoras(lunes);
            }
            const dow = base.getDay();
            const monday = new Date(base);
            monday.setDate(base.getDate() - ((dow + 6) % 7));
            const today = todayISO();
            const domingo = new Date(monday); domingo.setDate(monday.getDate() + 6);
            const entriesByDate = buildEntriesByDate(monday.getFullYear(), domingo.getFullYear());

            let html = `
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
                <button class="cal-nav-arrow" onclick="changeWeek(-1)" aria-label="Semana anterior"><i class='ico ico-izq' aria-hidden=true></i></button>
                <span style="font-size:15px;font-weight:600;color:var(--text-primary)">Semana del ${monday.getDate()} de ${CAL_MONTH_NAMES[monday.getMonth()]}</span>
                <button class="cal-nav-arrow" onclick="changeWeek(1)" aria-label="Semana siguiente"><i class='ico ico-der' aria-hidden=true></i></button>
            </div>
            <div class="cal-week-grid vt-interior">`;

            for (let i = 0; i < 7; i++) {
                const d = new Date(monday);
                d.setDate(monday.getDate() + i);
                const dateStr = isoLocal(d);
                const isToday = dateStr === today;
                const recurring = [...getRecurringCalendarEntries(dateStr), ...capasDelDia(dateStr)];
                const dayEntries = [...(entriesByDate[dateStr] || []), ...recurring];

                html += `
                <div class="cal-week-col ${isToday ? 'is-today' : ''}" onclick="selectCalDate('${dateStr}');setCalView('day')">
                    <div class="cal-week-col-head">
                        <span>${CAL_DAY_LETTERS[d.getDay()]}</span>
                        <span class="cal-week-col-num">${d.getDate()}</span>
                    </div>
                    <div class="cal-week-col-items">
                        ${dayEntries.slice(0, 4).map(e => {
                            if (e._tarea) return `<div class="cal-week-item es-tarea ${e._tarea.hecha ? 'hecha' : ''}">${tareaCasilla(e)}<button type="button" class="cal-tarea-abrir" onclick="${tareaAbrir(e)}">${escapeHtml(e.title)}</button></div>`;
                            const cat = categories.find(c => c.id === e.categoryId);
                            const color = (e._sus && colorSuscrito(e._sus)) || tintaCategoria(cat?.color) || 'var(--text-secondary)';
                            return `<div class="cal-week-item" style="border-left-color:${colorTema(color)}">${escapeHtml(e.title || '')}</div>`;
                        }).join('') || '<div class="cal-week-empty">—</div>'}
                        ${dayEntries.length > 4 ? `<div class="cal-week-more">+${dayEntries.length - 4} más</div>` : ''}
                    </div>
                </div>`;
            }

            html += `</div>`;
            return html;
        }

        function changeDay(delta) {
            conTransicion(delta > 0 ? 'adelante' : 'atras', () => {
                const d = new Date(calSelectedDate + 'T12:00:00');
                d.setDate(d.getDate() + delta);
                calSelectedDate = isoLocal(d);
                calYear = d.getFullYear();
                calMonth = d.getMonth();
                render();
            });
        }

        // Con las tareas escondidas en el calendario, un día con tareas no está vacío: se dice y se pueden ver ahí mismo.
        function calDiaVacio(iso) {
            const n = calVerTareas() || !Array.isArray(dayPlanner.days?.[iso]) ? 0 : dayPlanner.days[iso].filter(t => t && !t.done).length;
            return n ? `<div class="empty-state"><div class="empty-title">sin eventos.</div><div class="empty-sub">Tienes ${n} ${n === 1 ? 'tarea pendiente' : 'tareas pendientes'} en el planificador.</div><button class="vista-btn" style="margin-top:12px" onclick="calPrefPoner({ tareas: true })">ver las tareas aquí.</button></div>`
                : '<div class="empty-state"><div class="empty-title">nada por aquí todavía.</div><div class="empty-sub">No hay nada registrado este día.</div></div>';
        }

        function renderCalDay() {
            const dateObj = new Date(calSelectedDate + 'T12:00:00');
            const dateLabel = dateObj.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
            const body = renderDayEntries(calSelectedDate);

            return `
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
                <button class="cal-nav-arrow" onclick="changeDay(-1)" aria-label="Día anterior"><i class='ico ico-izq' aria-hidden=true></i></button>
                <span class="cal-day-title" style="font-size:15px;font-weight:600;color:var(--text-primary);text-transform:capitalize">${dateLabel}</span>
                <button class="cal-nav-arrow" onclick="changeDay(1)" aria-label="Día siguiente"><i class='ico ico-der' aria-hidden=true></i></button>
            </div>
            <div class="vt-interior">${body || calDiaVacio(calSelectedDate)}</div>`;
        }

        // Evento es negro por defecto: en los temas oscuros sus puntos
        // desaparecían sobre las casillas, así que el negro sigue la tinta.
        function tintaCategoria(color) {
            return /^#0{3}(0{3})?$/i.test(color || '') ? 'var(--text-primary)' : color;
        }

        function showDayEntries(date) {
            window._selectedDate = date;
            calSelectedDate = date;
            const fechaLarga = fechaEs(date, { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');
            const all = [...getDayAllEntries(date), ...capasDelDia(date)];

            showModalDesde(`.cal-month-cell[data-cal-date="${date}"]`, `
                <div class="modal-title day-modal-title">
                    <span>${fechaLarga}.</span>
                    <button class="modal-close" onclick="closeModal()"><i class='ico ico-x' aria-hidden=true></i></button>
                </div>
                ${festivoDe(date) ? `<div class="day-modal-festivo">festivo, ${escapeHtml(festivoDe(date).nombre)}.</div>` : ''}
                ${all.length ? renderDayEntryRows(all, date) : '<p class="dia-vacio">nada este día.</p>'}
                ${renderEntradaTuDia(date)}
                <button class="dia-anadir" onclick="openNewEntryForDay('${date}')">+ añadir.</button>
            `);
            document.querySelector('#modal-container .modal-sheet')?.classList.add('hoja-dia');
        }

        // Deja elegir el tipo con el mismo buscador de captura rápida,
        // pero rellenando la fecha con el día sobre el que se pinchó.
        window._dayPrefillDate = null;
        function openNewEntryForDay(date) {
            // Sin animación de cierre: la hoja de apuntar sale encima en el
            // acto, y la ficha volviendo a su casilla a la vez se veía como un salto.
            vtFichaOrigen = null;
            document.getElementById('modal-container').innerHTML = '';
            openApuntar(date);
        }

        // Las entradas repartidas por día en una pasada. Quien pinta muchos días seguidos lo hace una vez y se lo pasa a
        // getDayAllEntries. No se guarda entre pintados: `entries` se cambia desde decenas de sitios y se quedaría viejo.
        function indiceEntradas() {
            const ix = { dia: {}, cumples: [], viajes: [], trabajos: [], cobros: [], series: [] };
            const poner = (fecha, i) => (ix.dia[fecha] = ix.dia[fecha] || []).push(i);
            entries.forEach((e, i) => {
                if (e.type === 'work') ix.trabajos.push(e);
                if (e.type === 'subscription' || e.type === 'fixed_expense') ix.cobros.push(e);
                if (e.repite) ix.series.push(e);
                if (NON_CALENDAR_TYPES.includes(e.type) || isCalendarLogEntry(e)) return;
                if (e.type === 'birthday' && e.birthDate) ix.cumples.push(i);
                if (viajeConRango(e)) { ix.viajes.push(i); return; }
                if (e.date) poner(e.date, i);
                if (e.startDate && e.startDate !== e.date) poner(e.startDate, i);
            });
            return ix;
        }

        function getDayAllEntries(date, ix = indiceEntradas()) {
            const anio = date.slice(0, 4);
            const dayEntries = [...new Set([
                ...(ix.dia[date] || []),
                ...ix.cumples.filter(i => cumpleEnAnio(entries[i].birthDate, anio) === date),
                ...ix.viajes.filter(i => entries[i].startDate <= date && date <= entries[i].endDate),
            ])].sort((a, b) => a - b).map(i => entries[i]);
            const workDate=new Date(date+'T12:00:00');
            const weekend=workDate.getDay()===0||workDate.getDay()===6;
            // Con horario laboral (Empleo → agenda laboral), se trabaja los
            // días que marca y a sus horas; sin él, de lunes a viernes.
            const horario = horarioLaboralDefinido() ? horarioLaboralDia(date) : null;
            const trabaja = laboralEnPrincipal() && (horarioLaboralDefinido() ? !!horario : !weekend);
            const activeJobs=!trabaja?[]:ix.trabajos.filter(e =>
                e.startDate && e.startDate <= date &&
                (!e.endDate || e.endDate >= date)
            ).map(e => horario ? { ...e, startTime: horario.ini, endTime: horario.fin } : e);
            const recurringEntries = getRecurringCalendarEntries(date, ix.cobros, ix.series);
            return [...dayEntries, ...activeJobs, ...recurringEntries];
        }

        // El modal de un día, como la página de una agenda: lo que hay ese día en orden, con la hora delante y solo los datos
        // que dicen algo (lugar, importe); el «Sin categoría» o «Evento» de cada fila no aportaba nada.
        function renderDayEntryRows(all, date) {
            const horaDe = e => e.time || e.startTime || '';
            const orden = [...all].sort((a, b) => horaDe(a).localeCompare(horaDe(b)));
            const conHoras = orden.some(horaDe);
            return `<div class="dia-filas ${conHoras ? 'con-horas' : ''}">${orden.map(e => {
                if (e._tarea) return `<div class="dia-fila es-tarea ${e._tarea.hecha ? 'hecha' : ''}" onclick="${tareaAbrir(e)}">
                    ${tareaCasilla(e)}
                    ${conHoras ? `<span class="dia-hora">${escapeHtml(e.time)}</span>` : ''}
                    <div class="dia-texto"><button type="button" class="dia-titulo cal-tarea-abrir" onclick="${tareaAbrir(e)}">${escapeHtml(e.title)}</button><div class="dia-meta">tarea${e.notes ? ', ' + linkifyText(e.notes.split('\n')[0]) : ''}</div></div>
                </div>`;
                const cat = categories.find(c => c.id === e.categoryId);
                const color = tintaCategoria(cat?.color) || 'var(--text-secondary)';
                let titulo, meta = '';
                if (e._recurringPayment) {
                    titulo = `Pago: ${escapeHtml(e.title)}`;
                    meta = financeMoney(e.amount);
                } else if (e.type === 'work') {
                    titulo = `Trabajando en ${escapeHtml(e.company || 'empresa sin nombre')}`;
                    meta = [e.endTime ? `hasta las ${escapeHtml(e.endTime)}` : '', escapeHtml(e.position || '')].filter(Boolean).join(', ');
                } else if (e.type === 'birthday') {
                    const anios = aniosQueCumple(e, date);
                    titulo = `cumpleaños de ${escapeHtml(e.title)}${anios === null ? '' : ` (${anios} años)`}`;
                } else {
                    titulo = escapeHtml(e.title);
                    meta = [e._sus ? escapeHtml(e._sus.nombre) : '', e.time && e.endTime ? `hasta las ${escapeHtml(e.endTime)}` : '', escapeHtml(e.place || ''), e.notes ? linkifyText(String(e.notes).split('\n')[0]) : ''].filter(Boolean).join(', ');
                }
                return `<div class="dia-fila" data-open-entry="${escapeHtml(e.id)}">
                    <i class="dia-punto" style="background:${escapeHtml(calPuntoColor(e, color))}"></i>
                    ${conHoras ? `<span class="dia-hora">${escapeHtml(horaDe(e))}</span>` : ''}
                    <div class="dia-texto"><div class="dia-titulo">${titulo}${esPartidoAuto(e) ? ETIQUETA_AUTO : ''}</div>${meta ? `<div class="dia-meta">${meta}</div>` : ''}</div>
                    ${e._sus ? '' : `<button class="dia-quitar" aria-label="Eliminar" onclick="event.stopPropagation();deleteEntry('${jsAttr(e.id)}')"><i class='ico ico-x' aria-hidden=true></i></button>`}
                </div>`;
            }).join('')}</div>`;
        }

        function renderDayEntries(date) {
            const all = [...getDayAllEntries(date), ...capasDelDia(date)];
            if (!all.length) return '';
            const hora = e => e.time || e.startTime || '';
            return `<div class="day-entry-list">${renderDayEntryCards(all.sort((a, b) => hora(a).localeCompare(hora(b))), date)}</div>`;
        }

        // Tarjetas de la vista Día de Home. Distintas de renderDayEntryRows
        // (que sigue usando el popup del calendario mensual/semanal) para
        // poder darles un aspecto propio sin tocar el popup.
        function renderDayEntryCards(all, date) {
            return all.map(e => {
                if (e._tarea) return `
                <div class="day-entry-card es-tarea ${e._tarea.hecha ? 'hecha' : ''}" onclick="${tareaAbrir(e)}">
                    ${tareaCasilla(e)}
                    <div class="day-entry-body">
                        <button type="button" class="day-entry-title cal-tarea-abrir" onclick="${tareaAbrir(e)}">${escapeHtml(e.title)}</button>
                        <div class="day-entry-meta">${e.time ? `a las ${escapeHtml(e.time)}, ` : ''}tarea${e.notes ? ', ' + linkifyText(e.notes) : ''}</div>
                    </div>
                </div>`;
                const cat = categories.find(c => c.id === e.categoryId);
                const color = tintaCategoria(cat?.color) || 'var(--text-secondary)';
                const catName = cat?.name || 'Sin categoría';

                let titleHtml, metaHtml;
                if (e._recurringPayment) {
                    titleHtml = `Pago: ${escapeHtml(e.title)}`;
                    metaHtml = `${e.type === 'subscription' ? 'Suscripción' : 'Gasto fijo'}, ${financeMoney(e.amount)}`;
                } else if (e.type === 'work') {
                    const start = e.startTime || '';
                    const end = e.endTime || '';
                    const scheduleText = (start || end) ? ` de ${start || '--'} a ${end || '--'}` : '';
                    titleHtml = `Trabajando en ${escapeHtml(e.company || 'empresa sin nombre')}${escapeHtml(scheduleText)}`;
                    metaHtml = escapeHtml(e.position || catName);
                } else if (e.type === 'birthday') {
                    const years = aniosQueCumple(e, date);
                    titleHtml = `cumpleaños de ${escapeHtml(e.title)}${years === null ? '' : ` (${years} años)`}`;
                    metaHtml = 'Cumpleaños';
                } else {
                    titleHtml = escapeHtml(e.title);
                    metaHtml = `${e.time ? escapeHtml(e.endTime ? `de ${e.time} a ${e.endTime}` : `a las ${e.time}`) + ', ' : ''}${escapeHtml(e._sus ? e._sus.nombre : catName)}${e.notes ? ', ' + linkifyText(e._sus ? e.notes.split('\n')[0] : e.notes) : ''}`;
                }

                return `
                <div class="day-entry-card" data-open-entry="${escapeHtml(e.id)}">
                    <div class="day-entry-dot" style="background:${escapeHtml(e._sus ? colorSuscrito(e._sus) : colorTema(color))}"></div>
                    <div class="day-entry-body">
                        <div class="day-entry-title">${titleHtml}${esPartidoAuto(e) ? ETIQUETA_AUTO : ''}</div>
                        <div class="day-entry-meta">${metaHtml}</div>
                    </div>
                    ${e._sus ? '' : `<button class="day-entry-delete" title="Eliminar" onclick="event.stopPropagation();deleteEntry('${jsAttr(e.id)}')"><i class='ico ico-x' aria-hidden=true></i></button>`}
                </div>`;
            }).join('');
        }

        // ============================================================
        //  CHECK BIRTHDAYS TODAY
        // ============================================================
        // ============================================================
        //  ALERTA DIARIA
        //  Pop-up diferenciado que resume cumpleaños, exámenes y eventos
        //  del día. Aparece una vez al entrar en la app y, como red de
        //  seguridad, también a las 7:30 si la app ya estaba abierta
        //  desde antes de esa hora.
        // ============================================================
        function getTodayAlerts() {
            const today = todayISO();
            const birthdays = entries.filter(e => e.type === 'birthday' && e.birthDate && cumpleEnAnio(e.birthDate, today.slice(0, 4)) === today);
            const exams = [];
            (studies.subjects || []).forEach(s => (s.exams || []).forEach(ex => {
                if (ex.date === today) exams.push({ subjectId: s.id, subject: s.name, title: ex.title });
            }));
            // Los eventos sincronizados desde un examen (linkedKind==='exams')
            // ya aparecen en el grupo "Exámenes" de arriba; se excluyen aquí
            // para no duplicarlos. Los de "Entrega" (trabajos) sí se listan.
            const events = [...entries, ...repetidosDelDia(today)].filter(e => e.type === 'event' && e.date === today && e.linkedKind !== 'exams' && !isCalendarLogEntry(e));
            return { birthdays, exams, events };
        }

        // Icono de cumpleaños (misma familia TARJETA BITACORA que el resto
        // de chips de línea: bola de tarta con vela, solo relleno).
        const BIRTHDAY_ICON_CAKE = '<svg viewBox="0 0 100 100" fill="currentColor"><path d="M12 46h76v42a6 6 0 0 1-6 6H18a6 6 0 0 1-6-6z"/><path d="M12 60c8-6 16 6 24 0s16 6 24 0 16 6 24 0v10c-8 6-16-6-24 0s-16-6-24 0-16-6-24 0z" opacity=".5"/><rect x="46" y="18" width="8" height="20"/><path d="M50 6c6 6 6 10 0 16-6-6-6-10 0-16z"/></svg>';

        function showDailyAlertPopup() {
            const { birthdays, exams, events } = getTodayAlerts();
            if (!birthdays.length && !exams.length && !events.length) return;

            const row = (icon, title, meta, onclick) => `
                <div class="line-row"${onclick ? ` onclick="${onclick}"` : ' style="cursor:default"'}>
                    <div class="line-row-icon">${icon}</div>
                    <div class="line-row-body">
                        <div class="line-row-title"><span class="line-row-title-text">${title}</span></div>
                        ${meta ? `<div class="line-row-meta">${meta}</div>` : ''}
                    </div>
                </div>`;

            const rows = [
                ...birthdays.map(e => {
                    const years = e.birthDate && !e.sinAnio ? new Date().getFullYear() - parseInt(e.birthDate.split('-')[0]) : null;
                    return row(BIRTHDAY_ICON_CAKE, escapeHtml(e.title), years ? `${years} años` : '');
                }),
                ...exams.map(ex => row(STUDIES_ICON_EXAM, escapeHtml(ex.title || 'Examen'), escapeHtml(ex.subject), "closeModal();switchView('studies')")),
                ...events.map(e => row(EVENT_TYPE_ICONS[e.eventType] || EVENT_TYPE_ICONS.otro, escapeHtml(e.title), e.time ? escapeHtml(e.time) : '', `closeModal();navigateToEntry('${e.id}')`))
            ].join('');

            ponerModal(`
                <div class="modal-overlay" onclick="if(event.target===this)closeModal()">
                    <div class="modal-sheet">
                        <div class="modal-title">tienes esto para hoy.<button class="modal-close" onclick="closeModal()"><i class='ico ico-x' aria-hidden=true></i></button></div>
                        <div class="line-row-list">${rows}</div>
                        <button class="btn-secondary" style="width:100%;margin-top:14px" onclick="closeModal()">entendido.</button>
                    </div>
                </div>`);
        }

        function maybeShowDailyAlert() {
            const today = todayISO();
            if (avisoDiarioVisto === today) return;
            const { birthdays, exams, events } = getTodayAlerts();
            if (!birthdays.length && !exams.length && !events.length) return;
            avisoDiarioVisto = today;
            showDailyAlertPopup();
            saveData().catch(e => console.error(e));
        }

