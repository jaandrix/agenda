        // ============================================================
        //  INIT
        // ============================================================
        let appInitialized = false;
        let cicloAppIniciado = false;
        function cuandoEsteOcioso(fn, tope = 5000) {
            const hacer = () => { try { const r = fn(); if (r?.catch) r.catch(e => console.error(e)); } catch (e) { console.error(e); } };
            if ('requestIdleCallback' in window) requestIdleCallback(hacer, { timeout: tope });
            else setTimeout(hacer, 800);
        }

        async function init() {
            loadTheme();
            loadFontPref();
            initMobileShell();
            const loaded = await loadData();
            // El menú se pintó al cargar nucleo.js, antes de tener los datos:
            // sin repintarlo, los apartados opcionales activados (universidad,
            // profesorado...) no aparecían hasta tocar su interruptor.
            renderAllNavs();
            if (loaded) {
                try { if (localStorage.getItem('bitacora-pomodoro')) cargarBajoDemanda('repaso').catch(() => {}); } catch (_) { /* sin almacenamiento */ }
                setTimeout(comprobarBienvenida, 700);
                setTimeout(() => comprobarAvisosDeArranque().catch(e => console.error(e)), 2500);
                if (modoSinConexion) setTimeout(() => showToast('Sin conexión: estás viendo la copia guardada en este dispositivo.'), 900);
                else if (copiaPendiente) saveData().catch(e => console.error(e));
                prepararFinanzasYGuardar();
                objetivosRevisarYGuardar();
                // Pasar los ajustes de saldo antiguos a la marca se hacía al pintar Finanzas (y guardaba desde el pintado).
                if (financeProUnificarAjustes()) saveData().catch(e => console.error(e));
                if (examenesAEstudios()) { repintarTrasModal(); saveData().catch(e => console.error(e)); }
                convertirCinesEnPeliculas();
                // «reintentar.» vuelve a llamar a init: los escuchadores y el intervalo, una sola vez.
                if (!cicloAppIniciado) {
                    cicloAppIniciado = true;
                    setInterval(convertirCinesEnPeliculas, 5 * 60000);
                    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { refrescarAlVolver(); alVolverEscalonado(); } else ocultoDesde = { hora: Date.now(), dia: todayISO() }; });
                    window.addEventListener('pageshow', e => { if (e.persisted) refrescarAlVolver(true); });
                    window.addEventListener('focus', sincronizarDesdeNube);
                }
                // Lo de fondo, cuando el móvil está libre (antes a 1,5 y 2,5 s fijos, justo cuando se empieza a tocar).
                cuandoEsteOcioso(aplicarBandejaConector, 4000);
                cuandoEsteOcioso(actualizarAnalisisIA, 7000);
                cuandoEsteOcioso(revisarCumplesRegalo, 9000);
                papeleraLimpiar();
                compartidoDesdeUrl();
                presentarDesdeUrl();
                setTimeout(despensaDesdeUrl, 1200);
                setTimeout(apuntarRecibido, 600);
                if (/[?&]semana\b/.test(location.search)) {
                    history.replaceState(null, '', location.pathname);
                    setTimeout(openResumenSemana, 900);
                }
            }
            // Lo social no bloquea el primer pintado: va en paralelo y, al
            // llegar, repinta solo las vistas que lo enseñan. Recomendaciones,
            // viajes y listas compartidas usan los amigos para los nombres.
            const sociales = (async () => {
                await Promise.all([cargarCodigoAmigo(), cargarAmigos(), cargarNombrePublico(), cargarMiPerfil()]);
                await Promise.all([cargarRecomendaciones(), cargarSolicitudesAmistad(), cargarViajesCompartidos(), cargarListasOcioCompartidas()]);
            })();

            // El modo desarrollador empieza encendido solo en la cuenta del creador (se recuerda en la cuenta).
            devModeActive = cuentaDesarrollador;
            document.body.classList.toggle('dev-mode', devModeActive);

            if (window.innerWidth <= 768) {
                document.querySelector('.menu-hamburger').style.display = 'block';
            }

            if (!appInitialized) {
                appInitialized = true;
                setTimeout(precargarApartados, 2500);

                document.getElementById('mobile-menu-overlay').addEventListener('click', function() {
                    if (this.classList.contains('open')) toggleMobileMenu();
                });

                let resizeTimer;
                window.addEventListener('resize', () => {
                    clearTimeout(resizeTimer);
                    resizeTimer = setTimeout(() => {
                        const isMobile = window.innerWidth <= 768;
                        document.querySelector('.menu-hamburger').style.display = isMobile ? 'block' :
                        'none';
                    }, 200);
                });
            }

            if (!loaded) {
                document.body.classList.remove('pwa', 'mobile-standalone');
                document.getElementById('content').innerHTML =
                    `<div class="empty-state">
                        
                        <div class="empty-title">${navigator.onLine === false || redSinRespuesta ? 'sin conexión y aún sin copia en este dispositivo.' : 'no se pudieron cargar tus datos.'}</div>
                        <div class="empty-sub">${navigator.onLine === false || redSinRespuesta ? 'Ábrela una vez con internet: a partir de ahí guarda una copia y se abre también sin red.' : 'Revisa tu conexión a internet y vuelve a intentarlo. No se ha modificado nada en la nube.'}</div>
                        <button class="btn-secondary" style="margin-top:12px" onclick="init()">reintentar.</button>
                    </div>`;
                return;
            }

            requestAnimationFrame(() => {
                render();
                requestAnimationFrame(() => setTimeout(contarArranque, 0));
                updateHeaderClock();
                updateSidebarProgress();
                // La PWA no enseña el reloj con segundos: allí basta con una vez por minuto.
                // El reloj, cada segundo; el progreso del día (y el cambio de día), cada minuto. Con la pestaña oculta, nada.
                if (!window._headerClockTimer) window._headerClockTimer = setInterval(() => { if (!document.hidden) updateHeaderClock(); }, mobileStandaloneActive ? 60000 : 1000);
                if (!window._sidebarProgressTimer) window._sidebarProgressTimer = setInterval(() => { if (!document.hidden) updateSidebarProgress(); }, 60000);
                updatePageTitle();
                updateAddButton();
                maybeShowDailyAlert();
                if (!window._dailyAlertTimer) window._dailyAlertTimer = setInterval(maybeShowDailyAlert, 60000);
                runDailyBackupCheck();
                updateNotifBadge();
                if (!window._notifTimer) window._notifTimer = setInterval(refreshNotifData, 90000);
                bitacoraNativeSyncSnapshot();
                handleWidgetDeepLink();
            });
            sociales.then(() => {
                updateNotifBadge();
                if (['friends', 'culture', 'travels', 'home'].includes(currentView)) render();
            });
        }

        if (window.location.hash) {
            const view = window.location.hash.replace('#', '');
            if (view && view !== 'calendar') {
                currentView = view;
            }
        } else {
            currentView = 'calendar';
        }

        // Con la app en segundo plano (sobre todo la del iPhone) nada se repinta: al
        // volver seguían la hora, el saludo y el día de cuando se dejó. Si ha pasado
        // un rato se repinta, y si ya es otro día se vuelve a hoy. No se toca si se
        // está escribiendo en un campo de la página, para no perder lo escrito.
        let ocultoDesde = null;
        // Todo a la vez competía con el primer fotograma al volver. Si la app se vuelve a ocultar, lo que falte se cancela.
        let temporizadoresVolver = [];
        function alVolverEscalonado() {
            temporizadoresVolver.forEach(clearTimeout);
            const siVisible = fn => () => { if (document.visibilityState === 'visible') fn(); };
            temporizadoresVolver = [
                setTimeout(siVisible(sincronizarDesdeNube), 120),
                setTimeout(siVisible(() => { aplicarBandejaConector(); }), 600),
                setTimeout(siVisible(() => { convertirCinesEnPeliculas(); actualizarAnalisisIA(); }), 1500),
            ];
        }

        // Una versión nueva bajada de fondo por el service worker se aplica al volver a la app tras un rato fuera (como el
        // repintado de abajo), nunca mientras se está usando ni con algo abierto.
        let versionNuevaLista = false;
        navigator.serviceWorker?.addEventListener('message', e => {
            if (e.data?.tipo !== 'version-nueva' || versionNuevaLista) return;
            versionNuevaLista = true;
            showToast('Hay una versión nueva: se pondrá al volver a la app.');
        });
        function refrescarAlVolver(forzar) {
            if (versionNuevaLista && ocultoDesde && Date.now() - ocultoDesde.hora >= 30000 && !modalEnPantalla()) { location.reload(); return; }
            const fuera = ocultoDesde;
            ocultoDesde = null;
            if (!forzar && (!fuera || Date.now() - fuera.hora < 30000)) return;
            const activo = document.activeElement;
            if (activo && activo.matches('input, textarea, [contenteditable="true"]') && activo.closest('#content, #mobile-shell')) return;
            if (!fuera || fuera.dia !== todayISO()) {
                mobileDiaSel = null;
                mobileMes = null;
                plannerDayOffset = 0;
                mobileVerHechas = false;
            }
            repintarTrasModal();
        }
