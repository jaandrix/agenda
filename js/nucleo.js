        // ============================================================
        //  SUPABASE CONFIG
        // ============================================================
        const SUPABASE_URL = 'https://avdqtnukgbejorieuunj.supabase.co';
        const SUPABASE_ANON_KEY =
            'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImF2ZHF0bnVrZ2Jlam9yaWV1dW5qIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODUzMjcyOTUsImV4cCI6MjEwMDkwMzI5NX0.sq1cepXuBaNT6qygyxKEAhVHJh7G9LZyzaeJBhc7s7s';
        // El almacén se busca en cada uso, y no al crear el cliente, para que «este no es mi ordenador.» pueda cambiarlo
        // justo antes de entrar. Sin almacenamiento en el navegador, la librería usa su memoria, como siempre.
        const almacenSesion = (() => { try { localStorage.getItem('x'); return { getItem: k => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v), removeItem: k => localStorage.removeItem(k) }; } catch (_) { return null; } })();
        const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, almacenSesion ? { auth: { storage: almacenSesion } } : undefined);
        const equipoAjeno = () => !!window.bitacoraAjeno?.activo();

        // Apartados que no hacen falta al arrancar (js/bajo-demanda): se bajan la primera vez que se abren. Su función
        // de entrada empieza siendo un sustituto que carga el archivo y la llama; al cargarse, la de verdad lo
        // reemplaza. Solo vale para archivos a los que nadie más llama al pintar ni desde el conector.
        const VERSION_JS = (document.currentScript?.src.match(/[?&]v=([^&]+)/) || [])[1] || '';
        const BAJO_DEMANDA = { guia: ['guia', 'guia-ia'], dia: ['dia', 'papel'], carta: ['carta'], tumes: ['tumes'], cv: ['cv'], profe: ['profesorado', 'profesorado-aula'], repaso: ['estudiar', 'test'], coleccionables: ['coleccionables'], classroom: ['classroom'], envios: ['actualizaciones'], conexiones: ['conexiones'], metodo: ['metodo'], transporte: ['transporte'], dospasos: ['dos-pasos'], pdf: ['pdf-estudio'], calendarios: ['calendarios'], coste: ['coste-plan'], ensayo: ['ensayo-mes'], irte: ['viaje-antes'], gente: ['gente'], anuario: ['anuario'], papelera: ['papelera-vista'], importar: ['importar-tareas'], presentar: ['presentar-nucleo', 'presentar'], cocina: ['cocina'], recibos: ['recibos'], docsorden: ['documentos-orden'] };
        // Las vistas que los necesitan: render() y la página del móvil los bajan antes de pintar (cargarVistaYPintar). Una
        // operación del conector de estos grupos los carga antes de aplicarse (GRUPO_DE_OP, GRUPO_DE_DESHACER en conector.js).
        const VISTA_GRUPO = { profesorado: 'profe', estudiar: 'repaso', collectibles: 'coleccionables', actualizaciones: 'envios', graph: 'conexiones', goals: 'metodo', transporte: 'transporte' };
        const bajoDemandaCargado = {}, bajoDemandaHecho = {}, vistaCargando = {};
        const vistaPorCargar = vista => { const g = VISTA_GRUPO[vista]; return g && !bajoDemandaHecho[g] ? g : null; };
        function cargarVistaYPintar(grupo) {
            if (vistaCargando[grupo]) return;
            vistaCargando[grupo] = true;
            cargarBajoDemanda(grupo).then(() => { delete vistaCargando[grupo]; repintarTrasModal(); }, () => {
                delete vistaCargando[grupo];
                showToast(navigator.onLine === false ? 'Sin conexión: esto aún no está guardado en el dispositivo.' : 'No se pudo abrir. Inténtalo otra vez.', true);
                if (VISTA_GRUPO[currentView] === grupo) { currentView = 'calendar'; repintarTrasModal(); }
            });
        }
        function cargarBajoDemanda(grupo) {
            return bajoDemandaCargado[grupo] || (bajoDemandaCargado[grupo] = BAJO_DEMANDA[grupo].reduce((cadena, archivo) => cadena.then(() => new Promise((ok, mal) => {
                const sc = document.createElement('script');
                sc.src = `js/bajo-demanda/${archivo}.js?v=${VERSION_JS}`;
                sc.onload = ok;
                sc.onerror = () => mal(new Error('No se pudo cargar ' + archivo));
                document.head.appendChild(sc);
            })), Promise.resolve()).then(() => { bajoDemandaHecho[grupo] = true; papeleraEnvolver(); }, e => { delete bajoDemandaCargado[grupo]; throw e; }));
        }
        [['openGuia', 'guia'], ['descargarGuiaIA', 'guia'], ['openTuMes', 'tumes'], ['openCv', 'cv'], ['openClaseProfe', 'profe'], ['openEditCollectible', 'coleccionables'], ['openClassroom', 'classroom'], ['openDosPasos', 'dospasos'], ['openPdfViewer', 'pdf'], ['openCalendariosSuscritos', 'calendarios'], ['openSuscritoDetalle', 'calendarios'], ['openCostePlan', 'coste'], ['openEnsayoMes', 'ensayo'], ['openLoQueCabe', 'dia'], ['openMinimos', 'dia'], ['openUnaCosa', 'dia'], ['openCierreTranquilo', 'dia'], ['openPapel', 'dia'], ['openCartaLlave', 'carta'], ['openAntesDeIrte', 'irte'], ['openAnuario', 'anuario'], ['openPapelera', 'papelera'], ['openImportarTareas', 'importar'], ['openPresentar', 'presentar'], ['presElegir', 'presentar'], ['openCocina', 'cocina'], ['openRecibos', 'recibos'], ['openFichaDocumento', 'docsorden'], ['openMoverDocumento', 'docsorden'], ['openNuevaCarpeta', 'docsorden'], ['openDocsIA', 'docsorden'], ['docsPreguntar', 'docsorden']].forEach(([nombre, grupo]) => {
            const sustituto = (...args) => cargarBajoDemanda(grupo).then(() => {
                if (window[nombre] !== sustituto) return window[nombre](...args);
            }, () => showToast(navigator.onLine === false ? 'Sin conexión: esto aún no está guardado en el dispositivo.' : 'No se pudo abrir. Inténtalo otra vez.', true));
            sustituto.sustituto = true;
            window[nombre] = sustituto;
        });

        // Fallos que ven los usuarios, contados de forma anónima con GoatCounter (se ven en el pulso, «Uso de la
        // app»): errores sin capturar y avisos de error de la app. Solo se mandan el tipo, nombre, archivo, línea y
        // vista, nunca el mensaje del error o del aviso. Cada fallo, una vez por sesión. Va aquí,
        // en el primer archivo, para enterarse también de los que rompen la carga de otro (la pantalla en blanco).
        const fallosPendientes = [], fallosVistos = new Set();
        let fallosIntentos = 0;
        function contarFallo(error, origen, tipo = 'error', linea = 0) {
            try { if (localStorage.getItem('bitacora-uso-no-contar') === '1') return; } catch (e) { /* sin almacenamiento */ }
            const nombre = tipo === 'toast' ? 'sin-nombre' : (/^[A-Za-z][\w.]{0,39}$/.test(error?.name || '') ? error.name : 'Error');
            if (nombre === 'AbortError') return;
            const ubicacion = String(origen || error?.stack || '');
            const archivo = (ubicacion.match(/\/([\w-]+)\.js(?:[?#:]|$)/) || [])[1] || (tipo === 'toast' ? 'app' : 'otro');
            const numeroLinea = Number(linea) || Number((ubicacion.match(/\.js:(\d+)(?::\d+)?/) || [])[1]) || 0;
            let vista = 'arranque';
            try { vista = currentView || vista; } catch (e) { /* aún no existe */ }
            const ruta = `${tipo}/${archivo}/${nombre}/${numeroLinea || 'sin-linea'}`;
            if (fallosVistos.has(ruta)) return;
            fallosVistos.add(ruta);
            fallosPendientes.push({ path: ruta, title: vista, event: true });
            enviarFallos();
        }
        function enviarFallos() {
            const gc = window.goatcounter;
            if (!gc?.count) { if (fallosIntentos++ < 20) setTimeout(enviarFallos, 3000); return; }
            while (fallosPendientes.length) gc.count(fallosPendientes.shift());
        }
        // Cuánto tarda en abrirse, por tramos y una vez por apertura (GoatCounter, como lo demás: sin cuenta ni datos). No
        // cuenta si hubo que entrar o si la app estaba en segundo plano: ahí el tiempo no es de la app.
        let arranqueNoCuenta = document.hidden;
        document.addEventListener('visibilitychange', () => { if (document.hidden) arranqueNoCuenta = true; });
        const tramoArranque = ms => ms < 1000 ? 'menos-de-1s' : ms < 2000 ? '1-2s' : ms < 4000 ? '2-4s' : ms < 8000 ? '4-8s' : 'mas-de-8s';
        function contarArranque() {
            if (arranqueNoCuenta || devModeActive) return;
            arranqueNoCuenta = true;
            try { if (localStorage.getItem('bitacora-uso-no-contar') === '1') return; } catch (e) { /* sin almacenamiento */ }
            const tramo = tramoArranque(performance.now());
            fallosPendientes.push({ path: `arranque/${mobileStandaloneActive ? 'movil' : 'escritorio'}/${tramo}`, title: 'tarda en abrirse', event: true });
            enviarFallos();
        }
        window.addEventListener('error', e => { if (e.message) contarFallo(e.error, e.filename, 'error', e.lineno); });
        window.addEventListener('unhandledrejection', e => contarFallo(e.reason, e.reason?.stack));

        // Sin red, la librería de Supabase intenta renovar la sesión durante
        // unos 30 s antes de rendirse, y toda llamada que depende de ella
        // (también las consultas) espera: la app se quedaba en «cargando».
        // En el arranque y al guardar, sin red no se pregunta y, con una red
        // que no responde, se deja de esperar y se sigue con la copia local.
        // Si una llamada se queda sin respuesta, las siguientes no vuelven a
        // esperar (el arranque sumaba esperas) hasta que alguna conteste.
        let redSinRespuesta = false;
        function conRed(llamada, ms, vacio) {
            if (navigator.onLine === false || redSinRespuesta) return Promise.resolve({ ...vacio, error: { message: 'Failed to fetch (sin red)' } });
            let espera;
            const tope = new Promise(r => { espera = setTimeout(() => { redSinRespuesta = true; setTimeout(() => { redSinRespuesta = false; }, 20000); r({ ...vacio, error: { message: 'Failed to fetch (sin respuesta)' } }); }, ms); });
            return Promise.race([llamada().then(x => { clearTimeout(espera); redSinRespuesta = false; return x; }), tope]);
        }
        const authConRed = llamada => conRed(llamada, 6000, { data: { user: null, session: null } });
        const consultaConRed = llamada => conRed(llamada, 12000, { data: null });

        // ============================================================
        //  CUENTA
        // ============================================================
        // La web es gratis y con todo; las apps de iPhone y Android se compran una vez en su tienda.
        // Las cuentas anteriores a esta fecha no ven la bienvenida ni la pregunta de los 7 días (estado «legado»).
        const CUENTAS_ANTERIORES = '2026-09-15T00:00:00Z';
        let cuentaActual = null;

        // ============================================================
        //  AUTH FUNCTIONS
        // ============================================================
        async function handleLogin() {
            const email = document.getElementById('login-email').value.trim();
            const password = document.getElementById('login-password').value;
            const errorEl = document.getElementById('login-error');
            const btn = document.getElementById('login-btn');
            errorEl.textContent = '';
            if (!email || !password) { errorEl.textContent = 'Introduce email y contraseña.'; return; }
            btn.disabled = true;
            btn.textContent = 'entrando...';
            // Antes de pedir la sesión: es lo primero que se guardaría en este ordenador.
            window.bitacoraAjeno?.poner(!!document.getElementById('login-ajeno')?.checked);
            const { error } = await sb.auth.signInWithPassword({ email, password });
            btn.disabled = false;
            btn.textContent = 'entrar.';
            if (error) {
                console.error('Error de inicio de sesión:', error);
                const msg = (error.message || '').toLowerCase();
                if (msg.includes('email not confirmed')) {
                    errorEl.textContent = 'Tu cuenta todavía figura como no confirmada en Supabase.';
                } else if (msg.includes('invalid login credentials')) {
                    errorEl.textContent = 'Email o contraseña incorrectos.';
                } else {
                    errorEl.textContent = 'No se pudo iniciar sesión: ' + (error.message || 'error de conexión');
                }
                return;
            }
            await startApp();
        }

        function cambiarSuperficieActiva(activa) {
            const superficies = {
                landing: ['landing-screen'],
                login: ['login-screen'],
                app: ['app', 'fab', 'mobile-menu-overlay', 'mobile-menu-panel', 'mobile-shell']
            };
            Object.entries(superficies).forEach(([nombre, ids]) => ids.forEach(id => {
                const el = document.getElementById(id);
                if (!el) return;
                const inactiva = nombre !== activa;
                el.toggleAttribute('inert', inactiva);
                if (inactiva) el.setAttribute('aria-hidden', 'true');
                else el.removeAttribute('aria-hidden');
            }));
        }

        function resetToLoginScreen() {
            document.getElementById('app').classList.remove('ready');
            cambiarSuperficieActiva('login');
            // Siempre con una página nueva: sin recargar, lo de esta cuenta seguía en memoria y pasaba a la siguiente que
            // entrara en el mismo aparato. En la app instalada se vuelve al acceso; en el navegador, a la portada.
            if (appInstalada()) location.replace('/app/');
            else showLandingScreen();
        }

        // ============================================================
        //  LANDING PÚBLICA
        // ============================================================
        // La portada vive aparte (/, index.html); la app está en /app/. ?portada evita que la portada te devuelva aquí.
        function showLandingScreen() {
            location.href = '/?portada';
        }

        // La tarjeta entra desde abajo y la "b." de la derecha se monta
        // pieza a pieza; se reinicia cada vez que se llega desde la landing.
        function entrarLogin() {
            arranqueNoCuenta = true;
            cambiarSuperficieActiva('login');
            const el = document.getElementById('login-screen');
            el.style.display = 'flex';
            el.classList.remove('entra');
            void el.offsetWidth;
            el.classList.add('entra');
        }

        function goToLogin() {
            entrarLogin();
            showAuthMode('login');
        }

        function goToLanding() {
            showLandingScreen();
        }

        function goToSignup() {
            entrarLogin();
            showAuthMode('signup');
            try {
                const c = sessionStorage.getItem('bitacora-alta-correo');
                const el = document.getElementById('signup-email');
                if (c && el && !el.value) el.value = c;
                sessionStorage.removeItem('bitacora-alta-correo');
            } catch (_) { }
        }

        function openPromoVideo() {
            showModal(`
                <div class="modal-title">Bitácora en 40 segundos<button class="modal-close" onclick="closeModal()"><i class='ico ico-x' aria-hidden=true></i></button></div>
                <div class="promo-video-modal">
                    <video src="promo.mp4" controls autoplay playsinline></video>
                </div>
            `);
        }

        async function handleLogout() {
            // Solo este dispositivo: sin scope, Supabase cierra todas las sesiones y los demás dispositivos dejaban de
            // guardar (17-12). Para cerrarlas todas está «cerrar sesión en todos los dispositivos.».
            const uid = copiaUid;
            if (await quedaSinSubir() && !confirm('Hay cambios que todavía no se han subido a la nube. Si cierras la sesión ahora, se pierden.\n\n¿Cerrar la sesión de todas formas?')) return;
            dejarDeCopiar();
            await sb.auth.signOut({ scope: 'local' }).catch(e => console.error(e));
            await olvidarDispositivo(uid);
            resetToLoginScreen();
        }

        async function handleLogoutAllDevices() {
            const confirmed = confirm('Esto cerrará tu sesión en todos los dispositivos donde hayas iniciado sesión. ¿Continuar?');
            if (!confirmed) return;
            const uid = copiaUid;
            if (await quedaSinSubir() && !confirm('Hay cambios que todavía no se han subido a la nube. Si cierras la sesión ahora, se pierden.\n\n¿Cerrar la sesión de todas formas?')) return;
            // Sin respuesta del servidor las demás sesiones siguen abiertas: no se da por hecho.
            const { error } = await sb.auth.signOut({ scope: 'global' }).catch(e => ({ error: e }));
            if (error) { console.error('Error cerrando sesión global:', error); showToast('No se pudo cerrar la sesión en los demás dispositivos. Inténtalo otra vez con conexión.', true); return; }
            dejarDeCopiar();
            showToast('Sesión cerrada en todos los dispositivos');
            await olvidarDispositivo(uid);
            setTimeout(resetToLoginScreen, 1200);
        }

        // Contraseña nueva: al menos 8 caracteres, no trivial y que no salga en
        // filtraciones conocidas (Have I Been Pwned por rango: solo viajan los 5
        // primeros caracteres de su SHA-1, nunca la contraseña). Si el servicio
        // no responde, no se bloquea el registro.
        async function revisarContrasena(password) {
            if (password.length < 8) return 'La contraseña debe tener al menos 8 caracteres.';
            if (/^(.)\1+$/.test(password) || /^(12345678|password|contraseña|qwertyui)/i.test(password)) return 'Esa contraseña es demasiado fácil de adivinar.';
            try {
                const h = [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(password)))].map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
                const r = await Promise.race([fetch('https://api.pwnedpasswords.com/range/' + h.slice(0, 5)), new Promise((_, mal) => setTimeout(() => mal(new Error('sin respuesta')), 4000))]);
                if (r.ok && (await r.text()).split(/\r?\n/).some(l => l.startsWith(h.slice(5) + ':'))) return 'Esa contraseña ha aparecido en filtraciones de datos de otras webs. Elige otra.';
            } catch (_) { /* sin red o sin respuesta: no bloquea */ }
            return '';
        }

        // El usuario de la sesión se pide una vez y se pasa a loadData (antes se pedía tres veces, una tras otra).
        let usuarioArranque = null;
        async function startApp(usuarioSesion) {
            const boot = document.getElementById('boot-loading');
            if (boot) boot.style.display = 'none';

            let user = usuarioSesion || null;
            if (!user) {
                const { data, error: errorUsuario } = await authConRed(() => sb.auth.getUser());
                user = data?.user || null;
                if (!user && esErrorDeRed(errorUsuario)) user = sesionGuardadaLocal();
            }
            if (!user) { document.body.classList.remove('pwa'); goToLogin(); return; }
            // Va aquí porque por startApp pasan todas las entradas: la contraseña, la recarga y el arranque con la copia local.
            if (segundoPasoPendiente(sesionActual())) { document.body.classList.remove('pwa'); pedirSegundoPaso(); return; }
            usuarioArranque = user;
            cuentaActual = estadoCuenta(user);
            if (cuentaActual.estado !== 'legado') aplicarCodigoAmigoPendiente(user).catch(e => console.error(e));
            try { localStorage.removeItem('bitacora-sub-' + user.id); } catch (_) { /* sin almacenamiento */ }
            const insignia = document.getElementById('beta-insignia');
            if (insignia) insignia.hidden = !(user.created_at && new Date(user.created_at) <= new Date(BETA_FIN));
            // Quien canjeó el código de la beta también es tester, aunque se registrara después.
            const codigoBeta = user.user_metadata?.codigo_beta;
            const comprobarTester = () => sb.rpc('soy_beta_tester').then(({ data }) => { if (data && insignia) insignia.hidden = false; }, () => {});
            if (codigoBeta && insignia?.hidden) sb.rpc('canjear_codigo_beta', { p_codigo: codigoBeta }).then(comprobarTester, comprobarTester);
            else if (insignia?.hidden) comprobarTester();
            cuentaDesarrollador = user.user_metadata?.desarrollador === true;
            try {
                if (localStorage.getItem('bitacora-actividad') !== todayISO()) {
                    localStorage.setItem('bitacora-actividad', todayISO());
                    sb.rpc('marcar_actividad').then(() => {}, () => {});
                }
            } catch (e) { /* sin almacenamiento */ }
            // Sin el tema «oliva.» desbloqueado (p. ej. otra cuenta en este dispositivo), vuelve al de por defecto.
            cargarInvitacion(user).then(() => { if (temaActual() === 'oliva' && !temasDisponibles().includes('oliva')) aplicarClasesTema('asfalto'); }).catch(e => console.error(e));
            if (!temasDisponibles().includes('fundador') && temaActual() === 'fundador') aplicarClasesTema('asfalto');
            if (isMobileStandaloneMode()) document.body.classList.add('pwa');

            document.getElementById('login-screen').style.display = 'none';
            document.getElementById('app').classList.add('ready');
            cambiarSuperficieActiva('app');

            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

            await init();
        }

        // «legado» para las cuentas antiguas (sin bienvenida) y «active» para las demás.
        function estadoCuenta(user) {
            const antigua = user.created_at && new Date(user.created_at) < new Date(CUENTAS_ANTERIORES);
            return { estado: antigua ? 'legado' : 'active', sinRed: !user.created_at };
        }
        // Beta testers: las cuentas que ya existían al abrir la beta y quien entra con el código promocional.
        const BETA_FIN = '2026-10-27T23:59:59+01:00';

        // Pop-up informativo de la pantalla de login: qué es Bitácora, su
        // filosofía y un resumen de lo que ofrece. Contenido estático, sin
        // depender de que haya sesión iniciada ni de datos cargados.
        function openAboutBitacora() {
            showModal(`
                <div class="modal-title">
                    <span>¿Qué es <span style="color:var(--m-acento)">Bitácora</span>?</span>
                    <button class="modal-close" onclick="closeModal()"><i class='ico ico-x' aria-hidden=true></i></button>
                </div>
                <div class="about-modal">
                    <p class="about-intro">Bitácora es un espacio único y tranquilo para reunir tu vida entera: desde tu ocio hasta tu trabajo, pasando por tus rutinas y tu forma de organizarte, sin la sobrecarga de tener una app distinta para cada cosa, y sin el ruido del contenido rápido de siempre. No busca ser perfecta en cada rincón: busca que no tengas que abrir diez apps distintas para saberlo todo de tu vida.</p>

                    <div class="about-grid">
                        <div class="about-feature">
                            
                            <div class="about-feature-title">Tu día a día</div>
                            <div class="about-feature-desc">Calendario, planificador diario, notas y un mapa anual de puntos para ver, de un vistazo, cómo ha sido tu año.</div>
                        </div>
                        <div class="about-feature">
                            
                            <div class="about-feature-title">Ocio</div>
                            <div class="about-feature-desc">Lleva la cuenta de libros, películas, series y videojuegos, y recomiéndaselos a tus amigos dentro de la propia app.</div>
                        </div>
                        <div class="about-feature">
                            
                            <div class="about-feature-title">Viajes</div>
                            <div class="about-feature-desc">Un gestor completo por viaje: lugares que ver, itinerario con horarios, documentos y listas de qué llevar.</div>
                        </div>
                        <div class="about-feature">
                            
                            <div class="about-feature-title">Trabajo y finanzas</div>
                            <div class="about-feature-desc">Historial laboral, unas finanzas completas y seguimiento de tus inversiones.</div>
                        </div>
                        <div class="about-feature">
                            
                            <div class="about-feature-title">Organización</div>
                            <div class="about-feature-desc">Objetivos, proyectos, enlaces y coleccionables: cada aspecto de tu vida tiene su sitio propio.</div>
                        </div>
                        <div class="about-feature">
                            
                            <div class="about-feature-title">Amigos</div>
                            <div class="about-feature-desc">Conecta tu cuenta con la de otras personas mediante un código propio y compartid recomendaciones.</div>
                        </div>
                    </div>

                    <div class="about-footer">
                        <div class="about-footer-title">Accesible desde cualquier sitio, siempre tuyo</div>
                        <div class="about-footer-desc">Funciona desde cualquier ordenador o móvil del mundo con solo iniciar sesión. Tus datos son siempre tuyos: exporta una copia completa cuando quieras, sin depender de nadie.</div>
                    </div>
                </div>
                <button class="btn-modal-primary" onclick="closeModal()">entendido.</button>
            `);
        }

        function showAuthMode(mode) {
            ['login', 'signup', 'forgot', 'reset', 'codigo'].forEach(m => {
                document.getElementById('mode-' + m).style.display = (m === mode) ? 'block' : 'none';
            });
        }

        // ============================================================
        //  VERIFICACIÓN EN DOS PASOS (se activa en js/bajo-demanda/dos-pasos.js)
        // ============================================================
        // Con un factor verificado, la sesión que da la contraseña es de nivel aal1 y pasa a aal2 con el código de la app.
        // Se lee de la propia sesión, sin preguntar a la red: así también se pide al recargar sin haberlo puesto.
        let recuperandoClave = false;
        const factorVerificado = usuario => (usuario?.factors || []).find(f => f.status === 'verified' && f.factor_type === 'totp');
        function nivelSesion(sesion) {
            try { return JSON.parse(atob(sesion.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).aal || 'aal1'; } catch (_) { return 'aal1'; }
        }
        // Sin almacenamiento en el navegador, la sesión solo está en la librería: se guarda la del último aviso.
        let ultimaSesion = null;
        const sesionActual = () => sesionGuardada() || ultimaSesion;
        const segundoPasoPendiente = sesion => !!factorVerificado(sesion?.user) && nivelSesion(sesion) !== 'aal2';

        function pedirSegundoPaso() {
            entrarLogin();
            showAuthMode('codigo');
            const campo = document.getElementById('codigo-2fa');
            campo.value = '';
            document.getElementById('codigo-error').textContent = '';
            // Al recuperar la contraseña se llega aquí antes de que carguen los demás archivos.
            if (typeof enfocarSiTeclado === 'function') enfocarSiTeclado(() => campo);
        }

        // Lo que se escribe o se pega: solo cifras, sin los espacios con que lo enseñan algunas apps.
        const codigoLimpio = texto => String(texto || '').replace(/\D/g, '').slice(0, 6);
        function textoErrorCodigo(error) {
            if (esErrorDeRed(error)) return 'Sin conexión no se puede comprobar el código. Prueba otra vez cuando vuelva.';
            if (error?.status === 429) return 'Demasiados intentos seguidos. Espera un minuto.';
            return 'Ese código no vale. Escribe el que sale ahora en tu app; si sigue fallando, mira que la hora del móvil sea automática.';
        }

        async function handleCodigo() {
            const errorEl = document.getElementById('codigo-error');
            const btn = document.getElementById('codigo-btn');
            const code = codigoLimpio(document.getElementById('codigo-2fa').value);
            errorEl.textContent = '';
            if (code.length !== 6) { errorEl.textContent = 'Son 6 cifras.'; return; }
            if (btn.disabled) return;
            btn.disabled = true;
            btn.textContent = 'comprobando...';
            const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: factorVerificado(sesionActual()?.user)?.id, code }).catch(e => ({ error: e }));
            btn.disabled = false;
            btn.textContent = 'entrar.';
            if (error) { console.error(error); errorEl.textContent = textoErrorCodigo(error); return; }
            if (recuperandoClave) { showAuthMode('reset'); return; }
            await startApp();
        }

        async function cancelarSegundoPaso() {
            await sb.auth.signOut({ scope: 'local' }).catch(e => console.error(e));
            recuperandoClave = false;
            goToLogin();
        }

        function verClaveAlta(ver) {
            const boton = document.getElementById('signup-ver');
            document.getElementById('signup-password').type = ver ? 'text' : 'password';
            boton.textContent = ver ? 'ocultar.' : 'ver.';
            boton.setAttribute('aria-label', ver ? 'ocultar la contraseña' : 'ver la contraseña');
        }

        async function handleSignup() {
            const email = document.getElementById('signup-email').value.trim();
            const password = document.getElementById('signup-password').value;
            const errorEl = document.getElementById('signup-error');
            const successEl = document.getElementById('signup-success');
            const btn = document.getElementById('signup-btn');
            errorEl.textContent = '';
            successEl.textContent = '';

            if (!email || !password) { errorEl.textContent = 'Rellena todos los campos.'; return; }
            { const fallo = await revisarContrasena(password); if (fallo) { errorEl.textContent = fallo; return; } }

            btn.disabled = true;
            btn.textContent = 'creando...';
            const amigo = (document.getElementById('signup-amigo')?.value || '').trim().toUpperCase();
            const { data, error } = await sb.auth.signUp({ email, password, options: amigo ? { data: { codigo_amigo: amigo } } : undefined });
            btn.disabled = false;
            btn.textContent = 'crear cuenta.';

            if (error) { errorEl.textContent = 'No se pudo crear la cuenta: ' + error.message; return; }
            if (data.session) { await startApp(); } else {
                window._altaEmail = email;
                successEl.innerHTML =
                    'Cuenta creada. Revisa tu email (también la carpeta de spam o promociones) para confirmar la cuenta antes de entrar. <button type="button" class="enlace-reenviar" onclick="reenviarConfirmacion(this)">¿no te llega? reenviar.</button>';
                document.getElementById('signup-email').value = '';
                document.getElementById('signup-password').value = '';
                verClaveAlta(false);
            }
        }

        async function reenviarConfirmacion(boton) {
            const email = window._altaEmail;
            if (!email) return;
            boton.disabled = true;
            const { error } = await sb.auth.resend({ type: 'signup', email });
            boton.textContent = error ? (/rate|seconds|later/i.test(error.message) ? 'espera un minuto y vuelve a probar.' : 'no se pudo reenviar.') : 'enviado de nuevo.';
            setTimeout(() => { boton.disabled = false; boton.textContent = '¿no te llega? reenviar.'; }, 60000);
        }

        async function handleForgotPassword() {
            const email = document.getElementById('forgot-email').value.trim();
            const errorEl = document.getElementById('forgot-error');
            const successEl = document.getElementById('forgot-success');
            const btn = document.getElementById('forgot-btn');
            errorEl.textContent = '';
            successEl.textContent = '';

            if (!email) { errorEl.textContent = 'Introduce tu email.'; return; }

            btn.disabled = true;
            btn.textContent = 'enviando...';
            const { error } = await sb.auth.resetPasswordForEmail(email, {
                redirectTo: window.location.origin + window.location.pathname
            });
            btn.disabled = false;
            btn.textContent = 'enviar enlace.';

            if (error) { errorEl.textContent = 'No se pudo enviar el enlace: ' + error.message; return; }
            successEl.textContent =
                'Si el email existe, te hemos enviado un enlace para restablecer tu contraseña.';
        }

        async function handleResetPassword() {
            const password = document.getElementById('reset-password').value;
            const password2 = document.getElementById('reset-password2').value;
            const errorEl = document.getElementById('reset-error');
            const successEl = document.getElementById('reset-success');
            const btn = document.getElementById('reset-btn');
            errorEl.textContent = '';
            successEl.textContent = '';

            if (!password || !password2) { errorEl.textContent = 'Rellena ambos campos.'; return; }
            { const fallo = await revisarContrasena(password); if (fallo) { errorEl.textContent = fallo; return; } }
            if (password !== password2) { errorEl.textContent = 'Las contraseñas no coinciden.'; return; }

            btn.disabled = true;
            btn.textContent = 'guardando...';
            const { error } = await sb.auth.updateUser({ password });
            btn.disabled = false;
            btn.textContent = 'guardar contraseña.';

            if (error) { errorEl.textContent = 'No se pudo actualizar la contraseña: ' + error.message; return; }
            successEl.textContent = 'Contraseña actualizada. Ya puedes usar la app.';
            recuperandoClave = false;
            setTimeout(() => startApp(), 1200);
        }

        document.addEventListener('DOMContentLoaded', () => {
            const pw = document.getElementById('login-password');
            if (pw) pw.addEventListener('keydown', (e) => { if (e.key === 'Enter') handleLogin(); });
            const ajeno = document.getElementById('login-ajeno');
            if (ajeno) ajeno.checked = equipoAjeno();
            document.getElementById('codigo-2fa')?.addEventListener('keydown', e => { if (e.key === 'Enter') handleCodigo(); });
        });

        sb.auth.onAuthStateChange((event, session) => {
            ultimaSesion = session;
            if (event === 'PASSWORD_RECOVERY') {
                document.getElementById('login-screen').style.display = 'flex';
                document.getElementById('app').classList.remove('ready');
                recuperandoClave = true;
                // Con el segundo paso activado, Supabase no deja cambiar la contraseña sin el código.
                if (segundoPasoPendiente(session)) pedirSegundoPaso();
                else showAuthMode('reset');
            }
        });

        // El arranque espera a que estén cargados todos los archivos de js/:
        // startApp acaba llamando a funciones de los últimos (init, en
        // inicio.js), y la sesión puede resolverse antes de que lleguen.
        document.addEventListener('DOMContentLoaded', async () => {
            // Arranque inmediato: con la sesión guardada en el dispositivo y la copia local lista se entra ya, y la
            // sesión se comprueba a la vez. Renovarla tras horas sin abrir pide la red y el logo esperaba hasta 6 s.
            const guardado = sesionGuardadaLocal();
            if (guardado && await copiaLocalLista(guardado.id)) {
                const comprobacion = authConRed(() => sb.auth.getSession());
                document.getElementById('boot-loading').style.display = 'none';
                await startApp(guardado);
                const { data: { session }, error } = await comprobacion;
                // Solo una respuesta clara del servidor (sesión revocada o caducada del todo) saca de la app; sin red, se sigue.
                if (!session && !(navigator.onLine === false || esErrorDeRed(error))) {
                    // Lo que falte por subir se queda en la copia hasta que vuelva a entrar esta cuenta; si no falta nada, se borra.
                    await guardarCopiaLocal();
                    const uid = copiaUid, pendiente = copiaPendiente || quedanCambios();
                    dejarDeCopiar();
                    if (!pendiente && uid) await borrarCopiaLocal(uid);
                    resetToLoginScreen();
                }
                return;
            }
            const { data: { session }, error: errorSesion } = await authConRed(() => sb.auth.getSession());
            document.getElementById('boot-loading').style.display = 'none';
            // Sin red, la sesión caducada no se puede renovar, pero sigue en
            // el dispositivo: se entra con la copia local de los datos.
            if (session || ((navigator.onLine === false || esErrorDeRed(errorSesion)) && sesionGuardadaLocal())) {
                await startApp(session?.user);
            } else {
                document.body.classList.remove('pwa');
                // Quien llega a /app/ viene a entrar (o a crear la cuenta, con ?alta desde la portada): la portada
                // sigue a un "← volver." de distancia.
                if (new URLSearchParams(location.search).has('alta')) goToSignup();
                else goToLogin();
            }
        });

        // ============================================================
        //  CONSTANTS & DATA
        // ============================================================
        let entries = [];
        let categories = [];
        let notes = [];
        let prompts = [];
        let editId = null;
        let editType = null;
        let filteredEntries = [];
        let userName = '';
        let investmentData = { rate: 7, funds: [] };
        let inbox = [];
        // Lo que Claude o ChatGPT han hecho a través del conector, con lo
        // necesario para deshacerlo (ver aplicarOpConector). Lo más nuevo
        // primero; se guardan las últimas REGISTRO_CONECTOR_MAX.
        let registroConector = [];
        // Pedidos de "envíos." (lógica en actualizaciones.js).
        let pedidos = [];
        // Reflexiones semanales del método (metodo.js): {semana, bien, mal, cambio, fecha}.
        let hansei = [];
        // Perfil y apartados opcionales (Ajustes → apartados.):
        // { perfil: 'estudiante' | 'trabajador' | 'ambos', opcionales: { collectibles: bool } }.
        let apartadosConfig = null;
        // Datos del CV (cv.js): contacto, formación, idiomas, habilidades y perfil.
        let perfilLaboral = null;
        // Lo personal de «mi perfil.» en la app nativa: { cumple: 'AAAA-MM-DD', sinAnio? } (sin año, 2000).
        let perfilPersonal = null;
        // Cuadrante del curso del apartado profesorado (profesorado.js).
        let profesorado = null;
        // Horario y citas de trabajo (agenda-laboral.js).
        let agendaLaboral = null;
        // Listas de la compra (compra.js).
        let listaCompra = null;
        // Pomodoro, plan del día, temario y tarjetas de repaso (estudiar.js).
        let estudiar = null;
        // Día en que ya se enseñó "tienes esto para hoy.", sincronizado para que
        // salga una sola vez entre todos los dispositivos.
        let avisoDiarioVisto = null;
        // Lo último que se apuntó con el + / el rayo (apuntar.js), para
        // revisarlo, deshacerlo o cambiarlo de tipo desde cualquier sitio.
        let apuntesRecientes = [];
        // Versión del enlace del calendario suscribible (calendario-feed):
        // subirla invalida el enlace anterior.
        let calendarioFeedVersion = 0;
        // Cuándo vio la bienvenida (bienvenida.js); null = todavía no.
        let bienvenida = null;
        // Servicios públicos conectados (servicios.js): festivos, luz, equipos...
        let servicios = {};
        // Cambios de la IA que esperan validación en "bandeja." (filas de
        // conector_bandeja que no se aplican solas, ver OPS_AUTOMATICAS).
        let bandejaPendiente = [];
        // Resumen de lo que Bitácora calcula (ritmo, patrones, avisos) para
        // que el conector lo lea tal cual, sin rehacer los cálculos en el
        // servidor con otra lógica (ver actualizarAnalisisIA).
        let analisisIA = null;
        // Qué avisos automáticos quiere recibir (los lee la función
        // avisos-diarios); un tipo ausente cuenta como activado.
        let preferenciasAvisos = {};
        // Ciudad de la previsión del Home ({ nombre, lat, lon }); sin elegir,
        // no se enseña el tiempo.
        let ciudadTiempo = null;
        let plannedTrips = [];
        let apuntes = [];
        // Tareas semanales: recordatorios activos de la semana actual.
        // Al completarse se convierten en una entrada real del calendario.
        let weeklyTasks = [];
        // Listas personalizadas de Ocio: colecciones con nombre de libros/pelis/series/juegos.
        let cultureLists = [];
        // Hábitos: seguimiento de constancia sin puntos ni insignias, solo una racha discreta.
        let habits = [];
        // Coleccionables: catálogo de objetos por categoría con valor de mercado.
        let collectibleCategories = [
            { id: 'cat_cartas', name: 'Cartas' },
            { id: 'cat_videojuegos', name: 'Videojuegos' }
        ];
        let collectibles = [];
        // Planificador del día: sustituye a Apuntes. Cada día lógico (4:00 am - 4:00 am)
        // tiene su propia lista de eventos en "days", así se puede planificar hoy,
        // mañana y pasado mañana por adelantado sin que se borren entre sí.
        let dayPlanner = { days: {} };
        // Pestaña de día activa en el planificador: 0 = hoy, 1 = mañana, 2 = pasado mañana.
        let plannerDayOffset = 0;
        // Última clave de "hoy" vista, para detectar el cruce de las 4:00 am.
        let plannerLastTodayKey = '';
        // Tareas que se repiten (diaria/semanal/mensual). "completadas" guarda,
        // por fecha, si ya se marcó hecha ese día concreto — así una tarea
        // recurrente no queda "hecha para siempre" al marcarla una vez.
        let recurringTasks = [];
        let financeIncome = { current: 0, next: 0 };
        // Perfil económico: cifras reales que el usuario actualiza periódicamente.
        // history conserva una fotografía mensual para poder comparar evolución.
        let financeProfile = {
            cash: 0,
            cashTarget: 0,
            invested: 0,
            investedTarget: 0,
            emergency: 0,
            emergencyTarget: 0,
            vacation: 0,
            vacationTarget: 0,
            salaryForecast: {},
            history: [],
            oneOffIncome: [],
            // movements: registro unificado de ingresos y gastos puntuales
            // (sustituye a oneOffIncome, que se migra automáticamente al cargar).
            movements: [],
            // chartHistory: fotografías mensuales específicas para la gráfica de evolución
            // (efectivo, ingresado, emergencia). Se alimenta con el botón "Actualizar gráfica".
            chartHistory: [],
            // forecastProfile: datos manuales que alimentan la fórmula de provisión
            // a fin de año (sueldo, duración del contrato, aportaciones planeadas).
            forecastProfile: { salary: 0, contractMonths: 0, emergencyMonthlyPlan: 0, vacationMonthlyPlan: 0, investMonthlyPlan: 0 },
            // Cuentas propias que el usuario añade además de las 4 fijas
            // (Efectivo/Emergencia/Vacaciones/Inversión): [{id, name, balance}].
            customAccounts: [],
            // Sueldo real cobrado cada mes ({ 'YYYY-MM': importe }), aparte
            // de salaryForecast (la previsión) para poder comparar ambos.
            salaryReal: {},
            // Aportaciones a inversión a largo plazo: [{month:'YYYY-MM', amount}].
            investmentContributions: [],
            // Líneas configurables de la gráfica de evolución: [{id, name, accountKeys, color}].
            // Si está vacío se usan las dos líneas de siempre (safe/total).
            chartSeries: [],
            // Presupuestos y metas de ahorro (Fase 1) y actualización mensual guiada.
            budgets: {},
            savingsGoals: [],
            // Día del mes (1-28) en que el usuario quiere que se le recuerde
            // actualizar sus finanzas; null = sin recordatorio.
            recordatorioDia: null,
            // Mes (YYYY-MM) del último cierre mensual guiado ya completado.
            ultimoCierreMensual: null
        };
        let financeSubView = 'menu';
        // ============================================================
        //  FINANZAS PRO — registro de movimientos por cuenta (Efectivo /
        //  Bancos / Online), categorías al estilo Wallet, e importación
        //  desde CSV/Excel del banco. Capa opcional y totalmente aparte
        //  del resumen de Finanzas: activarla no toca ninguna cifra del
        //  dashboard de siempre.
        // ============================================================
        let financePro = {
            enabled: false,
            accounts: {
                efectivo: { name: 'Efectivo', balance0: 0 },
                bancos: { name: 'Bancos', balance0: 0 },
                online: { name: 'Online', balance0: 0 }
            },
            categories: [],
            // {id, date:'YYYY-MM-DD', account, type:'income'|'expense'|'transfer',
            //  amount (siempre positivo), category (id, solo income/expense),
            //  transferTo (cuenta destino, solo transfer), note, importBatch}
            transactions: [],
            // Presupuesto mensual opcional por categoría de gasto: { catId: importe }
            categoryBudgets: {},
            // Reglas de traspaso para la importación: {id, enabled, matchText,
            // otherAccount} — un movimiento importado cuyo concepto contenga
            // matchText se registra como traspaso con otherAccount en vez de
            // como ingreso/gasto normal (ver confirmFinanceProImport()).
            rules: [],
            // Gastos programados para un día futuro: {id, date, account,
            // amount, category, note}. Al llegar su día pasan a transactions
            // (ver financeProAplicarProgramados()).
            programados: []
        };
        let devModeActive = false;
        // La cuenta del creador: la contraseña de desarrollador se pone una vez y queda en la cuenta
        // (user_metadata.desarrollador), en todos sus dispositivos. Enciende el modo desarrollador y todos los temas.
        let cuentaDesarrollador = false;
        // Oculta las cifras del dashboard financiero. Se guarda en la nube
        // (no en localStorage) para que viaje entre dispositivos.
        let blurFinances = false;
        let yearCalYear = new Date().getFullYear();
        // Estudios: asignaturas (con exámenes/trabajos y nota), horario semanal
        // recurrente y notas rápidas.
        const STUDIES_DAYS = [
            { key: 'lun', label: 'Lunes' }, { key: 'mar', label: 'Martes' }, { key: 'mie', label: 'Miércoles' },
            { key: 'jue', label: 'Jueves' }, { key: 'vie', label: 'Viernes' }, { key: 'sab', label: 'Sábado' }, { key: 'dom', label: 'Domingo' }
        ];
        // El horario semanal solo muestra de lunes a viernes (fin de semana
        // sin clases para este uso). Se mantiene STUDIES_DAYS completo para
        // no perder datos de sab/dom que ya hubiera guardados, solo se deja
        // de pintar esas dos columnas.
        const STUDIES_SCHEDULE_DISPLAY_DAYS = STUDIES_DAYS.filter(d => d.key !== 'sab' && d.key !== 'dom');
        let studies = { subjects: [], schedule: { lun: [], mar: [], mie: [], jue: [], vie: [], sab: [], dom: [] }, quickNotes: [] };
        let links = [];
        let linkCategories = [];

        // ============================================================
        //  ENTRY TYPES
        // ============================================================
        const ENTRY_TYPES = {
            BOOK: 'book',
            MOVIE: 'movie',
            SERIES: 'series',
            GAME: 'game',
            TRAVEL: 'travel',
            WORK: 'work',
            PROJECT: 'project',
            EVENT: 'event',
            RESTAURANT: 'restaurant',
            PLACE: 'place',
            DOCUMENT: 'document',
            GOAL: 'goal',
            BIRTHDAY: 'birthday',
            SUBSCRIPTION: 'subscription',
            FIXED_EXPENSE: 'fixed_expense'
        };

        const TYPE_ICONS = {
            book: '◊',
            movie: '▸',
            series: '◈',
            game: '◉',
            travel: '◈',
            work: '◫',
            project: '⊞',
            event: '📅',
            restaurant: '◉',
            place: '⌂',
            document: '📄',
            goal: '◉',
            birthday: '🎂',
            subscription: '🔄',
            fixed_expense: '📌'
        };

        const TYPE_LABELS = {
            book: 'Libro',
            movie: 'Película',
            series: 'Serie',
            game: 'Videojuego',
            travel: 'Viaje',
            work: 'Empleo',
            project: 'Proyecto',
            event: 'Evento',
            place: 'Lugar',
            document: 'Documento',
            goal: 'Objetivo',
            birthday: 'Cumpleaños',
            subscription: 'Suscripción',
            fixed_expense: 'Gasto fijo'
        };

        const VIEW_LABELS = {
            calendar: 'Calendario',
            home: 'Panorama',
            culture: 'Ocio',
            travels: 'Viajes',
            work: 'Empleo',
            projects: 'Proyectos',
            events: 'Eventos',
            documents: 'Documentos',
            finances: 'Finanzas',
            tags: 'Etiquetas',
            notes: 'Notas',
            goals: 'Objetivos',
            planner: 'Planificador del día',
            habits: 'Rutinas',
            graph: 'Conexiones',
            collectibles: 'Coleccionables',
            friends: 'Social',
            studies: 'Estudios',
            universidad: 'Estudios',
            profesorado: 'Profesorado',
            compra: 'Despensa',
            estudiar: 'Estudios',
            links: 'Enlaces',
            actualizaciones: 'Envíos',
            transporte: 'Transporte',
            bandeja: 'Bandeja IA',
            suggestions: 'Sugerencias',
            settings: 'Ajustes'
        };

        // ============================================================
        //  NAVEGACIÓN: fuente única para sidebar, menú móvil y el
        //  buscador "¿dónde quieres ir?" (evita mantener el menú
        //  duplicado a mano en dos sitios distintos).
        // ============================================================
        const NAV_SECTIONS = [
            { label: 'General', items: [
                { view: 'calendar', icon: '◷', text: 'Calendario' },
                { view: 'home', icon: '⌂', text: 'Panorama' },
                { view: 'planner', icon: '▤', text: 'Planificador' },
                { view: 'compra', icon: '◍', text: 'Despensa' },
                { view: 'habits', icon: '○', text: 'Rutinas' },
                { view: 'notes', icon: '✎', text: 'Notas' },
            ] },
            { label: 'Desarrollo', items: [
                { view: 'events', icon: '◈', text: 'Eventos' },
                { view: 'finances', icon: '◫', text: 'Finanzas' },
                { view: 'work', icon: '◫', text: 'Empleo' },
                { view: 'studies', icon: '◎', text: 'Estudios' },
                { view: 'estudiar', icon: '◔', text: 'Estudios' },
                { view: 'universidad', icon: '◎', text: 'Estudios' },
                { view: 'profesorado', icon: '▦', text: 'Profesorado' },
                { view: 'documents', icon: '▤', text: 'Documentos' },
                { view: 'goals', icon: '◉', text: 'Objetivos' },
                { view: 'projects', icon: '⊞', text: 'Proyectos' },
                { view: 'links', icon: '⛓', text: 'Enlaces' },
            ] },
            { label: 'Otros', items: [
                { view: 'culture', icon: '◊', text: 'Ocio' },
                { view: 'friends', icon: '◕', text: 'Social' },
                { view: 'travels', icon: '⌂', text: 'Viajes' },
                { view: 'actualizaciones', icon: '▣', text: 'Envíos' },
                { view: 'transporte', icon: '▭', text: 'Transporte' },
                { view: 'collectibles', icon: '◆', text: 'Coleccionables' },
                { view: 'tags', icon: '#', text: 'Etiquetas' },
                { view: 'graph', icon: '◇', text: 'Conexiones' },
            ] },
            { label: 'Sistema', items: [
                { view: 'avisos', icon: '◌', text: 'Avisos' },
                { view: 'bandeja', icon: '▣', text: 'Bandeja IA' },
                { view: 'suggestions', icon: '✎', text: 'Sugerencias' },
                { view: 'settings', icon: '⚙', text: 'Ajustes' },
            ] },
        ];

        // ============================================================
        //  VERSIÓN MÓVIL (PWA añadida a "pantalla de inicio")
        //  Cuando Bitácora se abre en modo standalone (icono de inicio,
        //  no pestaña de Safari/Chrome) se sustituye TODA la interfaz de
        //  escritorio por #mobile-shell: inicio con el mes en bolitas,
        //  menú a pantalla completa (botón de arriba a la derecha) y una
        //  página propia por apartado. Estética suiza: cifras enormes,
        //  títulos grandes en dos tonos, círculos y filas con filete.
        //  La vista móvil sigue siempre a currentView, así que switchView,
        //  openEntryDetail y compañía funcionan igual que en escritorio.
        // ============================================================
        // Qué versión ejecuta este dispositivo (la de index.html, que sube con cada publicación).
        window.BITACORA_BUILD = document.querySelector('meta[name="bitacora-build"]')?.content || 'sin versión';
        // Dónde se ejecuta la app, decidido una vez: la envoltura de iOS (una WKWebView) se anuncia con
        // window.__BITACORA_NATIVE__, que inyecta antes de cargar la página, porque dentro de ella ni
        // navigator.standalone ni display-mode: standalone dicen la verdad y se veía la versión de escritorio.
        const appEntorno = (() => {
            const nativo = window.__BITACORA_NATIVE__ || null;
            let instalada = false;
            try { instalada = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches; } catch (_) { /* sin matchMedia */ }
            const modo = nativo ? 'ios-wrapper' : instalada ? 'pwa' : 'browser';
            // En el navegador de un teléfono (dedo y pantalla pequeña; las tabletas pasan de 600 por su lado corto) sale la misma
            // versión móvil que instalada, salvo que se haya pedido la clásica. app/index.html hace la misma cuenta antes de pintar.
            let telefono = false, clasica = false;
            try { telefono = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600; } catch (_) { /* sin matchMedia */ }
            try { clasica = localStorage.getItem('bitacora-version-clasica') === '1'; } catch (_) { /* sin almacenamiento */ }
            const movil = modo !== 'browser' || (telefono && !clasica);
            const capacidades = new Set(nativo?.capabilities || []);
            if ('share' in navigator) capacidades.add('nativeShare');
            if ('serviceWorker' in navigator) capacidades.add('offlineShell');
            if ('PushManager' in window) capacidades.add('push');
            document.documentElement.classList.toggle('app-pwa', modo === 'pwa');
            document.documentElement.classList.toggle('app-ios-wrapper', modo === 'ios-wrapper');
            document.documentElement.classList.toggle('app-mobile', movil);
            document.documentElement.classList.toggle('app-navegador', movil && modo === 'browser');
            return Object.freeze({ modo, movil, telefono, plataforma: nativo?.platform || null, versionNativa: nativo?.version || null, puede: c => capacidades.has(c) });
        })();
        // En el navegador se puede ampliar con los dedos. La app instalada sigue a tamaño fijo, como una app: su letra se
        // cambia en Ajustes. Se añade a lo que ya haya (viewport-fit).
        if (appEntorno.modo !== 'browser') {
            const vp = document.querySelector('meta[name="viewport"]');
            if (vp) vp.content += ', maximum-scale=1.0, user-scalable=no';
        }
        // Fase 4 (05-11): un toque suave en la app nativa (puente bitacoraNative, sin compilar aún en Xcode). En la PWA no hay:
        // el iPhone no deja vibrar desde una web, y no se depende de ello.
        function haptico(tipo = 'suave') {
            if (!appEntorno.puede('haptics')) return;
            try { window.webkit?.messageHandlers?.bitacoraNative?.postMessage({ haptic: tipo }); } catch (_) { /* sin puente */ }
        }

        // Estado pulsado al apoyar el dedo: en el iPhone, :active dentro de algo que hace scroll llega tarde (espera a saber
        // si vas a desplazarte), y los botones parecían no responder. Se marca en el pointerdown y se quita al levantar, al
        // cancelar o en cuanto el dedo se mueve (es un scroll, no un toque).
        (() => {
            const PULSABLE = 'button, a[href], [onclick], [role="button"], label, summary, .m-libro-fila';
            let pulsado = null, x0 = 0, y0 = 0;
            const soltar = () => { if (pulsado) { pulsado.classList.remove('pulsado'); pulsado = null; } };
            document.addEventListener('pointerdown', e => {
                soltar();
                if (!mobileStandaloneActive || e.pointerType === 'mouse') return;
                const el = e.target.closest?.(PULSABLE);
                if (!el || el.disabled || !el.closest('#mobile-shell, #modal-container')) return;
                pulsado = el; x0 = e.clientX; y0 = e.clientY;
                el.classList.add('pulsado');
            }, { capture: true, passive: true });
            document.addEventListener('pointermove', e => { if (pulsado && Math.abs(e.clientX - x0) + Math.abs(e.clientY - y0) > 10) soltar(); }, { capture: true, passive: true });
            document.addEventListener('pointerup', () => setTimeout(soltar, 60), { capture: true, passive: true });
            document.addEventListener('pointercancel', soltar, { capture: true, passive: true });
        })();

        // La versión móvil, instalada o en el navegador del teléfono; appInstalada, solo si se abre como app.
        function isMobileStandaloneMode() { return appEntorno.movil; }
        function appInstalada() { return appEntorno.modo !== 'browser'; }
        function elegirVersionMovil(clasica) {
            try { if (clasica) localStorage.setItem('bitacora-version-clasica', '1'); else localStorage.removeItem('bitacora-version-clasica'); } catch (_) { showToast('Este navegador no deja guardar la elección', true); return; }
            location.reload();
        }
        let mobileStandaloneActive = false;
        let mobileMenuAbierto = false;
        let mobileDiaSel = null;
        let mobileMes = null;
        // Inicio: la semana del día elegido, o el mes entero en bolitas.
        let mobileVerMes = false;
        try { mobileVerMes = localStorage.getItem('bitacora_m_ver_mes') === '1'; } catch (_) { /* sin almacenamiento */ }
        // La cuarta pestaña de la barra de abajo es el último apartado
        // visitado (que no sea inicio ni el planificador): ir y volver
        // entre dos sitios sin abrir el menú.
        let mobileReciente = 'finances';
        try { mobileReciente = localStorage.getItem('bitacora_m_reciente') || 'finances'; } catch (_) { /* sin almacenamiento */ }

        // En la versión móvil, los apartados que reutilizan el render de
        // escritorio existen dos veces (el de #content, oculto, y el de
        // #mobile-shell) con los mismos id, y getElementById devolvía el
        // oculto: Sugerencias no enviaba nada y en Amigos no se guardaba el
        // nombre ni se añadían códigos. Con la versión móvil activa, se
        // busca primero dentro de #mobile-shell.
        const getElementByIdOriginal = Document.prototype.getElementById;
        document.getElementById = function (id) {
            const el = getElementByIdOriginal.call(document, id);
            // Ya casi no hay ids repetidos (el escritorio no se pinta en el móvil): solo se busca dentro del móvil si
            // lo encontrado está fuera de él y fuera del modal (lo fijo de index.html que el móvil también pinta).
            if (!mobileStandaloneActive || id === 'mobile-shell' || !el) return el;
            const shell = getElementByIdOriginal.call(document, 'mobile-shell');
            if (!shell || shell.contains(el) || el.closest('#modal-container')) return el;
            return shell.querySelector(`[id="${CSS.escape(id)}"]`) || el;
        };

        function initMobileShell() {
            mobileStandaloneActive = isMobileStandaloneMode();
            document.body.classList.toggle('mobile-standalone', mobileStandaloneActive);
            // En el móvil la zona principal es el <main> del propio #mobile-shell: el #content de escritorio no cuenta.
            const contenido = document.getElementById('content');
            if (mobileStandaloneActive) contenido?.removeAttribute('role'); else contenido?.setAttribute('role', 'main');
        }

        // Sin el aviso de privacidad de Finanzas que pone switchView: en el
        // móvil se entra a consultar o apuntar algo rápido.
        // Como en una app nativa: entrar en un apartado empuja la página
        // desde la derecha, volver al inicio la devuelve y cambiar de
        // pestaña solo funde. Sin View Transitions: en iOS la foto de la
        // página entera parpadeaba, se superponía y se quedaba transparente.
        // Fase 2 del plan de sensación nativa (05-11): cada pantalla es una entrada del historial ({ bitacoraVista, n }),
        // así que el atrás del sistema, el gesto del borde de la envoltura iOS y el deslizamiento del borde de la PWA
        // vuelven a la pantalla anterior con su scroll. Las capas (modal, menú) siguen con su propia entrada encima.
        //
        // En iOS (PWA y envoltura) las pantallas NO van al historial: Safari y WKWebView tienen su propio gesto de volver
        // sobre esas entradas, que arrastraba la web entera como una tarjeta (barra de abajo incluida) con una foto gris
        // debajo (visto en el iPhone el 05-11). Allí manda la pila en memoria (mobilePila) y el gesto propio del borde.
        // La pila también decide qué es raíz: las pestañas de la barra (y el inicio) la vacían; lo demás se apila.
        const mobileScrolls = {};
        // El gesto de volver de Safari ya ha movido la página: animarla otra vez se vería doble.
        let mobileAtrasDelSistema = false;
        let mobilePila = [];
        // Tampoco las capas (menú, modales): una entrada sobrante dejaba el gesto de «adelante» del borde derecho, que
        // llevaba a otra pantalla. Solo instalada: en Safari normal la flecha atrás sigue cerrando el modal.
        const mobileSinHistorial = appEntorno.modo !== 'browser' && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
        function mobileAnotarVista(view) {
            if (mobileSinHistorial) { soltarCapa(); return; }
            if (capaAtrasPendiente) { vistaTrasAtras = view; return; }
            try {
                // Con una capa abierta (el menú, o un modal que aún se está cerrando), su entrada pasa a ser la de la
                // pantalla nueva: atrás vuelve a donde estabas y no queda una entrada repetida.
                if (capaEnHistorial && history.state?.bitacoraCapa) {
                    capaEnHistorial = false;
                    history.replaceState({ bitacoraVista: view, n: (mobileEstadoBajoCapa?.n || 0) + 1 }, '', location.href);
                    return;
                }
                const n = history.state?.bitacoraVista ? history.state.n || 0 : 0;
                if (!history.state?.bitacoraVista) history.replaceState({ bitacoraVista: currentView, n: 0 }, '', location.href);
                // Con la dirección explícita: con <base href="/">, '' sería la portada.
                history.pushState({ bitacoraVista: view, n: n + 1 }, '', location.href);
            } catch (_) { /* sin historial */ }
        }
        function mobileVolverA(estado) {
            if (!mobileStandaloneActive || mobileSinHistorial) return;
            // Una entrada sin pantalla (una capa que ya se cerró, al ir «adelante») no lleva a ningún sitio.
            if (!estado?.bitacoraVista && estado?.bitacoraCapa) return;
            const view = estado?.bitacoraVista || 'calendar';
            if (modalEnPantalla()) closeModal();
            if (view !== currentView || mobileMenuAbierto) mobileIr(view, 'historial');
        }
        function mobileIr(view, tipo, afterEnter) {
            const shellActual = document.getElementById('mobile-shell');
            const desdeHistorial = tipo === 'historial';
            // Tocar la pestaña en la que ya estás sube arriba del todo.
            if (view === currentView && !mobileMenuAbierto && shellActual) { if (!desdeHistorial) shellActual.scrollTo({ top: 0, behavior: vtReducido() ? 'auto' : 'smooth' }); return; }
            if (shellActual) mobileScrolls[currentView] = shellActual.scrollTop;
            if (!mobilePila.length) mobilePila = [NAV_VIEW_LABELS[currentView] ? currentView : 'calendar'];
            if (desdeHistorial) { mobilePila.pop(); if (mobilePila[mobilePila.length - 1] !== view) mobilePila = [view]; }
            else if (tipo === 'm-pestana' || view === 'calendar') mobilePila = [view];
            else if (mobilePila[mobilePila.length - 1] !== view) mobilePila.push(view);
            if (view !== 'calendar' && view !== 'planner' && NAV_VIEW_LABELS[view]) {
                mobileReciente = view;
                try { localStorage.setItem('bitacora_m_reciente', view); } catch (_) { /* sin almacenamiento */ }
            }
            const anotada = desdeHistorial || view === currentView;
            if (mobileMenuAbierto && anotada && !desdeHistorial) soltarCapa();
            if (!anotada) mobileAnotarVista(view);
            mobileMenuAbierto = false;
            if (view !== 'travels') window._openTripId = null;
            if (view !== 'notes') window.openNoteId = null;
            if (view === 'calendar') { mobileDiaSel = null; mobileMes = null; }
            const shell = document.getElementById('mobile-shell');
            vtCortar();
            aplicarSwitchView(view);
            // Volver y cambiar de pestaña dejan la página donde la dejaste; entrar desde el menú empieza arriba.
            if (shell) shell.scrollTop = desdeHistorial || tipo === 'm-pestana' ? mobileScrolls[view] || 0 : 0;
            const anim = desdeHistorial && mobileAtrasDelSistema ? '' : desdeHistorial ? 'm-pag-atras' : tipo === 'm-pestana' ? 'm-pag-funde' : view === 'calendar' ? 'm-pag-atras' : 'm-pag-adelante';
            if (anim) document.querySelector('#mobile-shell .m-pagina')?.classList.add(anim);
            mobileContarVisita(view);
            if (typeof afterEnter === 'function') afterEnter();
        }

        let mobileEstadoBajoCapa = null;
        let mobileMenuDormir = 0;
        // Mantener pulsado «menú.» abre tus apartados más usados (fase 4 / auditoría del 05-11): los cuenta mobileIr, en
        // este dispositivo. Un toque normal sigue abriendo el menú entero.
        function mobileContarVisita(view) {
            if (!NAV_VIEW_LABELS[view] || view === 'calendar') return;
            try {
                const v = JSON.parse(localStorage.getItem('bitacora_m_visitas') || '{}');
                v[view] = (v[view] || 0) + 1;
                localStorage.setItem('bitacora_m_visitas', JSON.stringify(v));
            } catch (_) { /* sin almacenamiento */ }
        }
        let mobileMenuLargo = false;
        function mobileMenuPulsar(e) {
            mobileMenuLargo = false;
            if (e.button) return;
            const x0 = e.clientX, y0 = e.clientY;
            const fuera = () => { clearTimeout(espera); removeEventListener('pointerup', fuera); removeEventListener('pointercancel', fuera); removeEventListener('pointermove', mover); };
            const mover = ev => { if (Math.abs(ev.clientX - x0) + Math.abs(ev.clientY - y0) > 10) fuera(); };
            // El clic de ese mismo toque llega al levantar el dedo, ya con la hoja encima: se ignora (como el + con apuntarAlToque).
            const espera = setTimeout(() => {
                fuera();
                mobileMenuLargo = true;
                clicDelToque = true;
                addEventListener('pointerup', () => setTimeout(() => { clicDelToque = false; }, 350), { once: true });
                haptico('suave');
                openMasUsados();
            }, 450);
            addEventListener('pointerup', fuera); addEventListener('pointercancel', fuera); addEventListener('pointermove', mover);
        }
        function openMasUsados() {
            let visitas = {};
            try { visitas = JSON.parse(localStorage.getItem('bitacora_m_visitas') || '{}'); } catch (_) { /* sin almacenamiento */ }
            const vistas = navSeccionesVisibles().flatMap(s => s.items.map(i => i.view)).filter(v => NAV_VIEW_LABELS[v] && v !== 'calendar' && apartadoVisible(v));
            const orden = [...new Set(vistas)].sort((a, b) => (visitas[b] || 0) - (visitas[a] || 0)).slice(0, 6);
            openSheet({ mode: 'compacta', clase: 'hoja-mas-usados', content: `<div class="modal-title">más usados.</div>
                <div class="m-mas-usados">${orden.map(v => `<button class="m-mas-usado ${v === currentView ? 'actual' : ''}" onclick="closeModal(); mobileIr('${v}')"><span>${escapeHtml(NAV_VIEW_LABELS[v].toLowerCase())}.</span><i class='ico ico-der' aria-hidden=true></i></button>`).join('')}</div>` });
        }
        function toggleMenuMovil() {
            // Cerrado, el menú no se rehace en cada repintado (renderMobileShell reutiliza el último): se pone al día
            // aquí, aún cerrado, para que la animación de abrir salga desde su sitio.
            if (!mobileMenuAbierto) {
                const zona = document.querySelector('#mobile-shell .m-zona[data-z="menu"]');
                const nuevo = renderMobileMenu(NAV_VIEW_LABELS[currentView] ? currentView : 'calendar');
                if (zona && nuevo !== mobileZonas.menu) { zona.innerHTML = nuevo; void zona.querySelector('#m-menu')?.offsetWidth; }
            }
            mobileMenuAbierto = !mobileMenuAbierto;
            // Lo cambia aquí a mano: el siguiente repintado tiene que reescribir el menú y la barra sí o sí.
            mobileZonas.menu = null;
            if (mobileMenuAbierto) anotarCapa(); else if (!modalEnPantalla()) soltarCapa();
            if (mobileMenuAbierto) { const cuerpo = document.querySelector('#m-menu .m-menu-cuerpo'); if (cuerpo) cuerpo.scrollTop = 0; }
            // Cerrado, el menú duerme (sin calcular su contenido): oculto con visibility seguía costando unos 11 ms de diseño en
            // cada repintado del móvil (fase 5, 06-11). Se despierta antes de abrir y vuelve a dormir al acabar de cerrarse.
            const menuEl = document.getElementById('m-menu');
            clearTimeout(mobileMenuDormir);
            if (menuEl && mobileMenuAbierto && menuEl.classList.contains('m-menu-dormido')) { menuEl.classList.remove('m-menu-dormido'); void menuEl.offsetWidth; }
            menuEl?.classList.toggle('abierto', mobileMenuAbierto);
            if (menuEl && !mobileMenuAbierto) mobileMenuDormir = setTimeout(() => { if (!mobileMenuAbierto) menuEl.classList.add('m-menu-dormido'); }, 340);
            document.body.classList.toggle('m-menu-abierto', mobileMenuAbierto);
            // Con el menú abierto la pestaña encendida es la del menú, no la del apartado de debajo.
            mobileMarcarPestana(NAV_VIEW_LABELS[currentView] ? currentView : 'calendar');
        }
        function mobileMarcarPestana(vista) {
            document.querySelectorAll('#mobile-shell .m-tabbar .m-tab').forEach(b => {
                const activa = b.classList.contains('m-tab-menu') ? mobileMenuAbierto : !mobileMenuAbierto && b.dataset.vista === vista;
                if (b.classList.contains('activa') !== activa) b.classList.toggle('activa', activa);
            });
        }

        // La pantalla de carga se va con un fundido cuando el móvil ya está pintado debajo (antes desaparecía de golpe).
        function cerrarPantallaArranque() {
            const boot = document.getElementById('boot-loading');
            document.body.classList.remove('pwa');
            setTimeout(calentarApuntar, 0);
            // Con la app ya a la vista y en calma: lo urgente es que se abra.
            setTimeout(() => (window.requestIdleCallback || setTimeout)(() => portadasCalentar()), 4000);
            if (!boot) return;
            try { performance.measure('bitacora-arranque-visible', 'bitacora-arranque'); } catch (_) {}
            if (matchMedia('(prefers-reduced-motion: reduce)').matches) { boot.style.display = 'none'; return; }
            boot.style.display = 'flex';
            // El logo se queda lo justo para no ser un destello (400 ms desde que se abrió) y nunca retiene una app ya
            // pintada: antes eran 3 s fijos y abrir parecía cargar una web (fase 1 del plan de sensación nativa, 05-11).
            // Un toque lo quita al momento.
            let fuera = false;
            const salir = () => {
                if (fuera) return;
                fuera = true;
                clearTimeout(espera);
                boot.onpointerdown = null;
                boot.classList.add('boot-saliendo');
                setTimeout(() => { boot.style.display = 'none'; boot.classList.remove('boot-saliendo'); }, 260);
            };
            const espera = setTimeout(salir, Math.max(0, 400 - performance.now()));
            boot.onpointerdown = salir;
        }

        // Un fallo al pintar una página (unos datos raros, por ejemplo) dejaba el móvil entero en negro: ahora esa página
        // enseña el error y deja recargar, y el resto de la app sigue funcionando.
        function mobilePaginaSegura(view, entra) {
            const grupo = vistaPorCargar(view);
            if (grupo) { cargarVistaYPintar(grupo); return mobileZonas.pagina || '<main class="m-pagina"></main>'; }
            try {
                return `<main class="m-pagina">${view === 'calendar' ? renderMobileInicio(entra) : renderMobileSeccion(view)}</main>`;
            } catch (e) {
                console.error(e);
                try { contarFallo(e, e?.stack); } catch (_) { /* sin contador */ }
                return `<main class="m-pagina"><div class="m-vacio" style="padding-top:40px">algo ha fallado al pintar esta página.<br><button class="m-enlace" onclick="location.reload()">recargar.</button><pre style="white-space:pre-wrap;font-size:11px;margin-top:14px">${escapeHtml(String(e?.message || e))}
${escapeHtml(String(e?.stack || '').split('\n').slice(0, 3).join('\n'))}</pre></div></main>`;
            }
        }

        let mobileLastEffectView = null;
        let mobileZonas = {};
        function renderMobileShell() {
            if (!mobileStandaloneActive) return;
            const shell = document.getElementById('mobile-shell');
            if (!shell) return;
            const view = NAV_VIEW_LABELS[currentView] ? currentView : 'calendar';
            const entra = mobileLastEffectView !== view;
            if (document.body.classList.contains('pwa')) requestAnimationFrame(cerrarPantallaArranque);
            // Repintar sustituye todo el móvil, menú incluido: sin esto, tocar
            // un ajuste (tema, letra, un interruptor) te devolvía arriba.
            const scrollMenu = shell.querySelector('.m-menu-cuerpo')?.scrollTop || 0;
            const scrollPagina = entra ? 0 : shell.scrollTop;
            // Antes se sustituía todo el móvil en cada repintado (barras y menú incluidos). Ahora cada zona vive en su
            // envoltorio (display: contents, no cambia el diseño) y solo se reescribe si su HTML ha cambiado.
            const partes = {
                top: renderMobileTopbar(view),
                pagina: mobilePaginaSegura(view, entra),
                tab: renderMobileTabbar(view),
                menu: mobileMenuAbierto || !mobileZonas.menu ? renderMobileMenu(view) : mobileZonas.menu,
            };
            const zonas = shell.querySelectorAll('.m-zona[data-z]');
            let paginaNueva = zonas.length !== 4;
            if (zonas.length !== 4) {
                shell.innerHTML = `<div class="m-app"><div class="m-zona" data-z="top">${partes.top}</div><div class="m-zona" data-z="pagina">${partes.pagina}</div></div><div class="m-zona" data-z="tab">${partes.tab}</div><div class="m-zona" data-z="menu">${partes.menu}</div>`;
                mobileZonas = { ...partes };
            } else zonas.forEach(z => {
                const k = z.dataset.z;
                if (mobileZonas[k] !== partes[k]) { z.innerHTML = partes[k]; mobileZonas[k] = partes[k]; if (k === 'pagina') paginaNueva = true; }
            });
            // La gráfica se dibuja sobre lo pintado: solo si la página ha cambiado. Antes se programaba en cada repintado,
            // aunque no cambiara nada, y volvía a medirla y animarla.
            if (paginaNueva && view === 'finances') financeDibujarGrafica();
            document.body.classList.toggle('m-menu-abierto', mobileMenuAbierto);
            mobileMarcarPestana(view);
            if (scrollMenu) { const cuerpo = shell.querySelector('.m-menu-cuerpo'); if (cuerpo) cuerpo.scrollTop = scrollMenu; }
            if (scrollPagina) shell.scrollTop = scrollPagina;
            mobilePlegarTitulo(shell);
            if (paginaNueva) mobileSeguirSello(shell);
            mobileCentrarCarrusel();
            financeVigilarCifras();
            if (!shell.dataset.plegado) {
                shell.dataset.plegado = '1';
                shell.addEventListener('scroll', () => mobilePlegarTitulo(shell), { passive: true });
                shell.addEventListener('pointerdown', mobileDeslizarFranja);
            }
            if (mobileLastEffectView !== view) {
                mobileLastEffectView = view;
                const effect = MOBILE_SECTION_EFFECTS[view];
                if (effect) setTimeout(effect, 0);
            }
        }

        // Al bajar, el título grande se recoge en la barra de arriba, como
        // los títulos grandes de iOS.
        function mobilePlegarTitulo(shell) {
            const plegada = shell.scrollTop > 56;
            if (document.body.classList.contains('m-plegada') !== plegada) document.body.classList.toggle('m-plegada', plegada);
        }

        const M_ICONOS = {
            inicio: '<svg viewBox="0 0 100 100" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" stroke="currentColor" stroke-width="7" stroke-linejoin="round" d="M50 8Q72 30 92 46Q86 47 82 47Q79 68 82 88Q50 83 18 88Q21 68 18 47Q14 47 8 46Q28 30 50 8ZM40 64a10 10 0 1 0 20 0a10 10 0 1 0 -20 0Z"/></svg>',
            plan: '<svg viewBox="0 0 100 100" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" stroke="currentColor" stroke-width="7" stroke-linejoin="round" d="M6 18Q22.5 13.0 50 10Q77.5 13.0 94 18Q77.5 23.0 50 26Q22.5 23.0 6 18ZM6 50Q17.1 45.0 36 42Q55.9 45.0 68 50Q55.9 55.0 36 58Q17.1 55.0 6 50ZM6 82Q19.4 77.0 42 74Q65.6 77.0 80 82Q65.6 87.0 42 90Q19.4 87.0 6 82Z"/></svg>',
            mas: '<svg viewBox="0 0 100 100" fill="currentColor" aria-hidden="true"><rect x="39.5" y="14.5" width="21" height="71" rx="10.5"/><rect x="14.5" y="39.5" width="71" height="21" rx="10.5"/></svg>',
            calendario: '<svg viewBox="0 0 100 100" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" stroke="currentColor" stroke-width="7" stroke-linejoin="round" d="M10 18Q21.0 19.1 26 18Q30.1 12.7 30 4Q34.6 12.7 36 18Q49.0 19.1 62 18Q63.5 12.7 68 4Q68.0 12.7 72 18Q78.0 18.2 90 16Q85.2 50.7 88 90Q49.9 83.3 12 88Q14.7 50.7 10 18ZM54 64a10 10 0 1 0 20 0a10 10 0 1 0 -20 0Z"/></svg>',
            menu: '<svg viewBox="0 0 100 100" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" stroke="currentColor" stroke-width="7" stroke-linejoin="round" d="M10 16Q50 21 90 16Q86 23 90 30Q50 25 10 30Q14 23 10 16ZM10 43Q50 48 90 43Q86 50 90 57Q50 52 10 57Q14 50 10 43ZM10 70Q50 75 90 70Q86 77 90 84Q50 79 10 84Q14 77 10 70Z"/></svg>',
        };

        const M_ABREVIATURAS = { documentos: 'docs', universidad: 'uni', profesorado: 'profe', coleccionables: 'colecc', conexiones: 'conex', sugerencias: 'ideas', actualizaciones: 'envíos', etiquetas: 'etiq', planificador: 'plan' };
        function mobileAbreviatura(nombre) {
            if (nombre.length <= 9) return nombre;
            return M_ABREVIATURAS[nombre] || nombre.slice(0, 5);
        }

        function renderMobileTabbar(view) {
            const reciente = NAV_VIEW_LABELS[mobileReciente] && apartadoVisible(mobileReciente) ? mobileReciente : 'finances';
            const nombre = (NAV_VIEW_LABELS[reciente] || '').toLowerCase();
            // Sin la pestaña encendida en el HTML: así la barra no se rehace al navegar (la marca mobileMarcarPestana).
            const pestana = (v, icono, texto, extra = '') => `<button class="m-tab" data-vista="${v}" onclick="mobileIr('${v}', 'm-pestana')" ${extra}>${icono}<span>${texto}</span></button>`;
            return `<nav class="m-tabbar" aria-label="Apartados">
                ${pestana('calendar', M_ICONOS.inicio, 'inicio.')}
                ${pestana('planner', M_ICONOS.plan, 'plan.')}
                <button class="m-tab-mas" onpointerdown="apuntarAlToque(event)" onclick="if(!event.detail)openApuntar()" aria-label="Apuntar algo">${M_ICONOS.mas}</button>
                ${pestana(reciente, (NAV_ICONOS[reciente] || NAV_ICONOS_96[reciente]) ? navIcono(reciente) : `<i class="m-tab-letra">${escapeHtml(nombre.charAt(0))}</i>`, escapeHtml(mobileAbreviatura(nombre)) + '.', `aria-label="${escapeHtml(nombre)}"`)}
                <button class="m-tab m-tab-menu" onpointerdown="mobileMenuPulsar(event)" oncontextmenu="return false" onclick="if (mobileMenuLargo) mobileMenuLargo = false; else toggleMenuMovil()" aria-label="Menú. Mantén pulsado para tus apartados más usados.">${M_ICONOS.menu}<span>menú.</span>${bandejaPendiente.length ? '<i class="m-menu-aviso" aria-hidden="true"></i>' : ''}</button>
            </nav>`;
        }

        // En la portada, la marca; en un apartado, solo su nombre (aparece al bajar). El «‹ inicio.» que había aquí
        // repetía la pestaña de inicio de la barra de abajo y quitaba altura.
        function renderMobileTopbar(view) {
            const avisos = bandejaPendiente.length;
            return `
            <div class="m-topbar">
                ${view === 'calendar'
                    ? `<span class="m-marca-fila"><button class="mi-avatar" onclick="openMiPerfil()" aria-label="Mi perfil">${avatarHtml(miPerfil.foto, miNombreVisible(), 'avatar-cabecera')}</button><span class="m-marca">bitácora.</span></span><span class="m-topbar-tiempo">${renderTiempoWidget()}</span>`
                    : `<span class="m-topbar-titulo" aria-hidden="true">${escapeHtml((NAV_VIEW_LABELS[view] || '').toLowerCase())}.</span>`}
                <span class="estado-sync m-sin-red" data-estado="${estadoSync}" role="status">${ESTADO_SYNC_TEXTO[estadoSync] || ''}</span>
                <button class="m-menu-btn" onclick="toggleMenuMovil()" aria-label="Abrir el menú">
                    <span></span><span></span>
                    ${avisos ? '<i class="m-menu-aviso" aria-hidden="true"></i>' : ''}
                </button>
            </div>`;
        }

        function mobileCuentaMenu(view) {
            if (view === 'avisos') { const { vistos } = avisosEstado(); return computeNotifItems().filter(it => !vistos.has(it.clave)).length; }
            if (view === 'bandeja') return bandejaPendiente.length;
            if (view === 'actualizaciones') return pedidos.filter(p => p.estado !== 'entregado').length;
            if (view === 'planner') {
                return plannerVisibles(0).filter(i => !i.done).length + recurringTasksDueToday().filter(t => !t.completadas?.[currentPlannerDayKey()]).length;
            }
            if (view === 'habits') {
                const hoy = rutinaHoy();
                return habits.filter(h => h.activo !== false && !enPausa(h, hoy) && !h.completadas?.[hoy]).length;
            }
            return 0;
        }

        // Menú del móvil: una hoja con los apartados agrupados en tarjetas
        // (como los ajustes de iOS) y, al final, tema, letra y guía.
        function renderMobileMenu(view) {
            const muestras = { asfalto: ['#302f2c', '#efede3'], papel: ['#FAF8F5', '#302f2c'], acuarela: ['#E7E2D9', '#8A2233'], pizarra: ['#C0C8CA', '#1A2D42'], oliva: ['#F7F5EE', '#667447'], fundador: ['#1a1916', '#d4b06a'] };
            const tema = temaActual();
            const flecha = '<svg class="m-mfila-flecha" viewBox="0 0 100 100" fill="currentColor" aria-hidden="true"><path d="M30 10l12-10 50 50-50 50-12-10 40-40z"/></svg>';
            const fila = v => {
                const nombre = (v === 'calendar' ? 'inicio' : NAV_VIEW_LABELS[v]).toLowerCase();
                const cuenta = mobileCuentaMenu(v);
                const icoKey = v === 'calendar' ? 'inicio' : v;
                const icoHtml = (NAV_ICONOS[icoKey] || NAV_ICONOS_96[icoKey]) ? navIcono(icoKey) : escapeHtml(nombre.charAt(0));
                return `<button class="m-mfila ${v === view ? 'activa' : ''}" onclick="mobileIr('${v}')">
                                <i class="m-mfila-ico">${icoHtml}</i><span class="m-mfila-txt">${escapeHtml(nombre)}</span>${cuenta ? `<b class="m-mfila-cuenta">${cuenta}</b>` : ''}${flecha}
                            </button>`;
            };
            return `
            <div class="m-menu ${mobileMenuAbierto ? 'abierto' : 'm-menu-dormido'}" id="m-menu">
                <div class="m-menu-top">
                    <span class="m-menu-titulo">menú.</span>
                    <button class="m-menu-x" onclick="toggleMenuMovil()" aria-label="Cerrar el menú"><svg viewBox="0 0 100 100" fill="currentColor"><path d="M22 12l28 28 28-28 10 10-28 28 28 28-10 10-28-28-28 28-10-10 28-28-28-28z"/></svg></button>
                </div>
                <div class="m-menu-cuerpo">
                    <button class="m-menu-buscar" onclick="toggleMenuMovil();openBuscar()"><i class="ico ico-buscar" aria-hidden="true"></i>buscar en todo.</button>
                    ${configApartados().menuCorto ? renderMobileMenuCorto(fila) : navSeccionesVisibles().map(sec => `
                        <div class="m-menu-grupo">${escapeHtml(sec.label.toLowerCase())}.</div>
                        <section class="m-mtarjeta">${sec.items.map(it => fila(it.view)).join('')}</section>`).join('')}
                    <div class="m-menu-grupo">a tu gusto.</div>
                    <section class="m-mtarjeta m-mtarjeta-ajustes">
                        <div class="m-mopcion"><span>tema.</span>
                            <div class="m-segmento">${temasDisponibles().map(t => `<button class="${t === tema ? 'activo' : ''}" onclick="setTheme('${t}');render()" aria-label="Tema ${THEME_LABELS[t]}"><i style="background:linear-gradient(90deg, ${muestras[t][0]} 50%, ${muestras[t][1]} 50%)"></i>${t === tema ? `<b>${escapeHtml(THEME_LABELS[t].toLowerCase())}.</b>` : ''}</button>`).join('')}</div>
                        </div>
                        <div class="m-mopcion"><span>letra.</span>
                            <div class="m-segmento m-segmento-letra">${TAMANOS_LETRA.map(([id, , z]) => `<button class="${id === tamanoLetraActual() ? 'activo' : ''}" onclick="setTamanoLetra('${id}')" aria-label="Letra ${id}" style="font-size:${Math.round(13 * z)}px">Aa</button>`).join('')}</div>
                        </div>
                        <button class="m-mfila" onclick="toggleMenuMovil();openGuia()"><i class="m-mfila-ico">?</i><span class="m-mfila-txt">guía de bitácora</span>${flecha}</button>
                        ${appInstalada() ? '' : `<button class="m-mfila" onclick="elegirVersionMovil(true)"><i class="m-mfila-ico">w</i><span class="m-mfila-txt">usar la versión clásica</span>${flecha}</button>`}
                    </section>
                </div>
            </div>`;
        }

        // El menú corto de las cuentas nuevas (28-12): lo de arriba de la barra lateral (apartadosConfig.barra, lo mismo en el
        // ordenador y en el móvil) y, plegado, todo lo demás con su «+». A las cuentas de antes les sigue saliendo entero.
        let mobileMenuMas = false;
        const MENU_CORTO_SISTEMA = ['avisos', 'settings'];
        function menuCortoPorPerfil(perfil) {
            return ['calendar', 'planner', 'notes', 'finances', ...(perfil !== 'trabajador' ? ['studies'] : []), ...(perfil !== 'estudiante' ? ['work'] : [])];
        }
        function renderMobileMenuCorto(fila) {
            const arriba = barraPrincipales(), resto = barraApartados().filter(v => !arriba.includes(v));
            const mover = (v, subir) => `<div class="m-mfila-par">${fila(v)}<button class="m-mfila-mover" onclick="mobileMenuMover('${v}', ${subir})" aria-label="${subir ? 'Añadir al menú' : 'Quitar del menú'} ${escapeHtml(NAV_VIEW_LABELS[v].toLowerCase())}"><i class="ico ${subir ? 'ico-mas' : 'ico-menos'}" aria-hidden="true"></i></button></div>`;
            const sistema = BARRA_SISTEMA.filter(v => MENU_CORTO_SISTEMA.includes(v) || (v === 'bandeja' && bandejaPendiente.length));
            return `
                <section class="m-mtarjeta">${arriba.map(v => mobileMenuMas && v !== 'calendar' ? mover(v, false) : fila(v)).join('')}${sistema.map(fila).join('')}</section>
                <section class="m-mtarjeta m-menu-mas">
                    <button class="m-mfila" onclick="mobileMenuAlternarMas()" aria-expanded="${mobileMenuMas}"><i class="m-mfila-ico"><i class="ico ico-mas" aria-hidden="true"></i></i><span class="m-mfila-txt">más apartados</span><span class="m-mfila-resto">${resto.length}</span></button>
                    ${mobileMenuMas ? `${resto.map(v => mover(v, true)).join('')}${BARRA_SISTEMA.filter(v => !sistema.includes(v)).map(fila).join('')}
                    <button class="m-mfila" onclick="ponerMenuCorto(false)"><i class="m-mfila-ico"><i class="ico ico-lista" aria-hidden="true"></i></i><span class="m-mfila-txt">ver siempre el menú entero</span></button>` : ''}
                </section>`;
        }
        function mobileMenuRepintar(foco) {
            mobileZonas.menu = null;
            renderMobileShell();
            if (foco) document.querySelector(foco)?.focus({ preventScroll: true });
        }
        function mobileMenuAlternarMas() { mobileMenuMas = !mobileMenuMas; mobileMenuRepintar('.m-menu-mas .m-mfila'); }
        function mobileMenuMover(view, subir) {
            barraMover(view, subir);
            mobileMenuRepintar('.m-menu-mas .m-mfila');
            showToast(subir ? 'Añadido al menú' : 'Está en «más apartados»');
        }
        async function ponerMenuCorto(corto) {
            mobileMenuMas = false;
            apartadosConfig = { ...configApartados(), menuCorto: corto };
            if (mobileMenuAbierto) mobileMenuRepintar(); else render();
            try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        // Título en dos tonos, a lo cartel: el nombre del apartado en grande
        // y debajo, en gris, el dato que más importa ahora mismo. El tamaño
        // se ajusta al largo del título para que "coleccionables." quepa.
        function renderMobileCabecera(titulo, sub, boton = '') {
            const t = titulo.toLowerCase() + '.';
            return `<header class="m-cab">
                <h1 class="m-titulo" style="--largo:${Math.max(t.length, 7)}">${escapeHtml(t)}</h1>${boton}
                ${sub ? `<div class="m-sub">${sub}</div>` : ''}
            </header>`;
        }

        const MOBILE_MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
        const MOBILE_DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
        const MOBILE_DIAS_LARGOS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
        const isoLocal = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

        // ---- Inicio: el mes en bolitas ----
        function mobileDiaPlanner(date) {
            resetDayPlannerIfNeeded();
            return Array.isArray(dayPlanner.days[date]) ? dayPlanner.days[date].filter(it => !tareaApartada(it, date)) : [];
        }

        // Lo que "ocupa" un día: eventos, cumpleaños, viajes, exámenes y
        // tareas del planificador. El trabajo diario y los cargos fijos se
        // quedan fuera del color: pintarían casi todos los días.
        function mobileOcupacionDia(date, indice) {
            const entradas = getDayAllEntries(date, indice).filter(e => e.type !== 'work' && !e._recurringPayment);
            return entradas.length + capasDelDia(date).length + mobileDiaPlanner(date).length;
        }

        // Al cambiar de día solo se mueve lo que cambia: el número y el
        // horario entran desde el lado hacia el que vas, y la tira de la
        // semana solo si cambia de semana.
        function mobileElegirDia(date) {
            const antes = mobileDiaSel || isoLocal(new Date());
            mobileDiaSel = date;
            const d = new Date(date + 'T12:00:00');
            mobileMes = { y: d.getFullYear(), m: d.getMonth() };
            const pagina = document.querySelector('#mobile-shell .m-pagina');
            if (!pagina || currentView !== 'calendar') { render(); return; }
            pagina.innerHTML = renderMobileInicio();
            mobileZonas.pagina = null;
            mobileCentrarCarrusel();
            if (date === antes) return;
            pagina.style.setProperty('--m-dx', date > antes ? '18px' : '-18px');
            const lunes = iso => { const x = new Date(iso + 'T12:00:00'); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return isoLocal(x); };
            const piezas = ['.m-ahora', '.m-dia'];
            if (lunes(date) !== lunes(antes) && !mobileCarruselGesto) piezas.push('.m-semana-carrusel');
            piezas.forEach(sel => pagina.querySelector(sel)?.classList.add('m-cambia-dia'));
            mobileCentrarCarrusel();
        }

        function mobileAlternarMes() {
            mobileVerMes = !mobileVerMes;
            try { localStorage.setItem('bitacora_m_ver_mes', mobileVerMes ? '1' : '0'); } catch (_) { /* sin almacenamiento */ }
            if (mobileVerMes && mobileDiaSel) { const d = new Date(mobileDiaSel + 'T12:00:00'); mobileMes = { y: d.getFullYear(), m: d.getMonth() }; }
            const pagina = document.querySelector('#mobile-shell .m-pagina');
            if (pagina) { pagina.innerHTML = renderMobileInicio(mobileVerMes); mobileZonas.pagina = null; }
            mobileCentrarCarrusel();
        }

        // Carrusel de la semana: se coloca en la del centro sin animación y, al
        // terminar de encajar en la anterior o la siguiente, esa pasa a ser la
        // elegida (mismo día de la semana) y se recoloca en el centro.
        let mobileCarruselGesto = false;
        function mobileCentrarCarrusel() {
            const c = document.querySelector('#mobile-shell .m-semana-carrusel');
            if (!c || c.dataset.listo) return;
            c.dataset.listo = '1';
            c.scrollLeft = c.clientWidth;
            let espera = 0;
            c.addEventListener('scroll', () => {
                clearTimeout(espera);
                espera = setTimeout(() => {
                    const w = c.clientWidth;
                    if (!w || !c.isConnected) return;
                    const paso = Math.round(c.scrollLeft / w) - 1;
                    if (!paso || Math.abs(c.scrollLeft - (paso + 1) * w) > 2) return;
                    mobileCarruselGesto = true;
                    try { mobileCambiarSemana(paso); } finally { mobileCarruselGesto = false; }
                }, 90);
            }, { passive: true });
        }

        function mobileCarruselPaso(paso) {
            const c = document.querySelector('#mobile-shell .m-semana-carrusel');
            if (!c || !c.clientWidth) { mobileCambiarSemana(paso); return; }
            c.scrollBy({ left: paso * c.clientWidth, behavior: vtReducido() ? 'auto' : 'smooth' });
        }

        function mobileCambiarSemana(delta) {
            const d = new Date((mobileDiaSel || isoLocal(new Date())) + 'T12:00:00');
            d.setDate(d.getDate() + delta * 7);
            mobileElegirDia(isoLocal(d));
        }

        function mobileCambiarMes(delta) {
            const base = mobileMes || { y: new Date().getFullYear(), m: new Date().getMonth() };
            const d = new Date(base.y, base.m + delta, 1);
            mobileMes = { y: d.getFullYear(), m: d.getMonth() };
            const pagina = document.querySelector('#mobile-shell .m-pagina');
            if (pagina) pagina.innerHTML = renderMobileInicio();
        }

        // Deslizar el mes en bolitas lo lleva entero al mes de al lado (la
        // semana va en un carrusel, mobileCentrarCarrusel). La tira sigue al dedo; si no se llega
        // lejos ni se suelta con fuerza, vuelve a su sitio. Solo cuenta un
        // gesto horizontal: el vertical sigue moviendo la página, y un toque
        // sigue eligiendo el día.
        function mobileDeslizarFranja(e) {
            const tira = e.target.closest?.('.m-mes-puntos');
            if (!tira || (e.pointerType === 'mouse' && e.button !== 0)) return;
            const x0 = e.clientX, y0 = e.clientY, t0 = performance.now();
            const ancho = tira.offsetWidth || 300;
            let dx = 0, horizontal = null, frame = 0;
            const mover = ev => {
                dx = ev.clientX - x0;
                if (horizontal === null && Math.abs(dx) + Math.abs(ev.clientY - y0) > 8) {
                    horizontal = Math.abs(dx) > Math.abs(ev.clientY - y0);
                    if (horizontal) try { tira.setPointerCapture(ev.pointerId); } catch (_) { /* el puntero ya se soltó */ }
                }
                if (!horizontal || frame) return;
                // En pantallas de 120 Hz llegan más movimientos que fotogramas: se pinta el último, una vez por fotograma.
                frame = requestAnimationFrame(() => {
                    frame = 0;
                    tira.style.transition = 'none';
                    tira.style.transform = `translateX(${dx}px)`;
                    tira.style.opacity = String(1 - Math.min(Math.abs(dx) / ancho, 1) * .5);
                });
            };
            const soltar = ev => {
                cancelAnimationFrame(frame);
                frame = 0;
                tira.removeEventListener('pointermove', mover);
                tira.removeEventListener('pointerup', soltar);
                tira.removeEventListener('pointercancel', soltar);
                if (!horizontal) return;
                // El clic que sigue a un arrastre no debe elegir un día.
                const tragar = c => { c.stopPropagation(); c.preventDefault(); };
                tira.addEventListener('click', tragar, { capture: true, once: true });
                setTimeout(() => tira.removeEventListener('click', tragar, { capture: true }), 350);
                const rapido = Math.abs(dx) / Math.max(1, performance.now() - t0) > .45;
                if (ev.type === 'pointerup' && (Math.abs(dx) > ancho * .22 || (rapido && Math.abs(dx) > 24))) {
                    const paso = dx < 0 ? 1 : -1;
                    tira.style.transition = 'transform .14s ease-in, opacity .14s ease-in';
                    tira.style.transform = `translateX(${-paso * ancho * .5}px)`;
                    tira.style.opacity = '0';
                    setTimeout(() => {
                        mobileCambiarMes(paso);
                        const pagina = document.querySelector('#mobile-shell .m-pagina');
                        pagina?.style.setProperty('--m-dx', paso > 0 ? '24px' : '-24px');
                        pagina?.querySelector('.m-mes-puntos')?.classList.add('m-cambia-dia');
                    }, 130);
                } else {
                    tira.style.transition = 'transform .24s var(--ease-out), opacity .24s ease';
                    tira.style.transform = '';
                    tira.style.opacity = '';
                }
            };
            tira.addEventListener('pointermove', mover);
            tira.addEventListener('pointerup', soltar);
            tira.addEventListener('pointercancel', soltar);
        }

        function renderMobileInicio(entra) {
            const hoy = isoLocal(new Date());
            const sel = mobileDiaSel || hoy;
            const d = new Date(sel + 'T12:00:00');
            const { y, m } = mobileMes || { y: d.getFullYear(), m: d.getMonth() };
            const primero = new Date(y, m, 1);
            const huecos = (primero.getDay() + 6) % 7;
            const diasMes = new Date(y, m + 1, 0).getDate();
            const indice = indiceEntradas();
            const celdas = [];
            for (let i = 0; i < huecos; i++) celdas.push('<span class="m-punto m-punto-fuera"></span>');
            for (let dia = 1; dia <= diasMes; dia++) {
                const iso = `${y}-${String(m + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
                const ocupado = mobileOcupacionDia(iso, indice) > 0;
                const clases = ['m-punto', iso < hoy ? 'pasado' : 'futuro', ocupado ? 'ocupado' : '', iso === hoy ? 'hoy' : '', iso === sel ? 'sel' : '', festivoDe(iso) ? (festivosDiscretos() ? 'festivo-punto' : 'festivo') : ''].filter(Boolean).join(' ');
                celdas.push(`<button class="${clases}" style="--o:${huecos + dia}" onclick="mobileElegirDia('${iso}')" aria-label="${dia} de ${MOBILE_MESES[m]}${ocupado ? ', con cosas' : ''}"><span>${dia}</span></button>`);
            }
            const resto = (7 - (celdas.length % 7)) % 7;
            for (let i = 0; i < resto; i++) celdas.push('<span class="m-punto m-punto-fuera"></span>');
            const letraHoy = (new Date().getDay() + 6) % 7;

            // Semana (lunes a domingo) del día elegido.
            const lunes = new Date(d); lunes.setDate(lunes.getDate() - ((lunes.getDay() + 6) % 7));
            const semana = Array.from({ length: 7 }, (_, i) => { const x = new Date(lunes); x.setDate(x.getDate() + i); return x; });
            // Tres semanas seguidas (la anterior, la elegida y la siguiente) en un
            // carrusel que encaja por semanas: al arrastrar se ve llegar la de al lado.
            const tiraDe = k => Array.from({ length: 7 }, (_, i) => { const x = new Date(lunes); x.setDate(x.getDate() + k * 7 + i); return x; }).map((x, i) => {
                const iso = isoLocal(x);
                const ocupado = mobileOcupacionDia(iso, indice) > 0;
                return `<button class="m-dia-pill ${iso === sel ? 'sel' : ''} ${iso === hoy ? 'hoy' : ''} ${iso < hoy ? 'pasado' : ''} ${festivoDe(iso) ? (festivosDiscretos() ? 'festivo-punto' : 'festivo') : ''}" onclick="mobileElegirDia('${iso}')" aria-label="${MOBILE_DIAS_LARGOS[x.getDay()]} ${x.getDate()}${ocupado ? ', con cosas' : ''}" ${k ? 'tabindex="-1"' : ''}>
                    <small>${['L', 'M', 'X', 'J', 'V', 'S', 'D'][i]}</small><b>${x.getDate()}</b><i class="${ocupado ? 'on' : ''}"></i></button>`;
            }).join('');
            const etiqueta = mobileVerMes ? `${MOBILE_MESES[m]}${y !== new Date().getFullYear() ? ' ' + y : ''}.` : `${MOBILE_MESES[lunes.getMonth()]}${semana[6].getMonth() !== lunes.getMonth() ? ' – ' + MOBILE_MESES[semana[6].getMonth()] : ''}.`;

            // El panel del día se calcula antes que «ahora.»: deja apuntado lo que tiene hora (mobileDiaConHora).
            const panel = renderMobileDiaPanel(sel, hoy);
            return `<div class="m-home-editorial">
            <section class="m-mes">
                <div class="m-mes-cab">
                    <span class="m-etiqueta">${etiqueta}</span>
                    ${sel !== hoy ? `<button class="m-hoy-link" onclick="mobileElegirDia('${hoy}')">volver a hoy.</button>` : ''}
                    <div class="m-mes-flechas">
                        <button onclick="${mobileVerMes ? 'mobileCambiarMes(-1)' : 'mobileCarruselPaso(-1)'}" aria-label="${mobileVerMes ? 'Mes anterior' : 'Semana anterior'}"><i class='ico ico-izq' aria-hidden=true></i></button>
                        <button class="m-mes-modo" onclick="mobileAlternarMes()">${mobileVerMes ? 'semana.' : 'mes.'}</button>
                        <button onclick="${mobileVerMes ? 'mobileCambiarMes(1)' : 'mobileCarruselPaso(1)'}" aria-label="${mobileVerMes ? 'Mes siguiente' : 'Semana siguiente'}"><i class='ico ico-der' aria-hidden=true></i></button>
                    </div>
                </div>
                ${mobileVerMes ? `
                <div class="m-mes-letras">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((l, i) => `<span class="${i === letraHoy && y === new Date().getFullYear() && m === new Date().getMonth() ? 'hoy' : ''}">${l}</span>`).join('')}</div>
                <div class="m-mes-puntos ${entra ? 'm-entra' : ''}">${celdas.join('')}</div>` : `<div class="m-semana-carrusel">${[-1, 0, 1].map(k => `<div class="m-semana-tira">${tiraDe(k)}</div>`).join('')}</div>`}
            </section>
            ${renderMobileAhora(sel, hoy, sel === hoy ? renderMobileBus() : '')}
            ${panel}
            ${renderLineaFestivos('m-serv-linea', true)}
            ${renderMobileTeselas()}
            </div>`;
        }

        // «tu bus.» (05-11): el próximo bus de tu primera parada guardada en transporte. Va aquí y no en el archivo de
        // transporte (que se carga al abrirlo) para no bajarlo en cada arranque; pide la función transporte como mucho
        // cada 30 s y se vuelve a pedir sola mientras la línea está a la vista.
        let mobileBus = null, mobileBusPidiendo = false, mobileBusReloj = null;
        const M_BUS_ICONO = '<svg viewBox="0 0 100 100" fill="currentColor" fill-rule="evenodd" aria-hidden="true"><path d="M24 10h52c8 0 14 6 14 14v50c0 4-2 7-5 9v7a5 5 0 0 1-10 0v-6H25v6a5 5 0 0 1-10 0v-7c-3-2-5-5-5-9V24c0-8 6-14 14-14zm-2 16v22h56V26zm4 36a6 6 0 1 0 0 12a6 6 0 1 0 0-12zm48 0a6 6 0 1 0 0 12a6 6 0 1 0 0-12z"/></svg>';
        function mobileBusPoste() {
            // posteInicio (la app de iPhone también lo elige); si ya no es favorita, la primera de bus.
            const favs = servicios?.transporte?.favoritos || [], elegido = servicios?.transporte?.posteInicio;
            const fav = favs.includes(elegido) && String(elegido).startsWith('bus:') ? elegido : favs.find(c => String(c).startsWith('bus:'));
            return fav && apartadoVisible('transporte') ? fav.slice(4) : null;
        }
        function renderMobileBus() {
            const poste = mobileBusPoste();
            if (!poste) return '';
            if (!mobileBus || mobileBus.poste !== poste || Date.now() - mobileBus.hora > 30000) setTimeout(mobileBusActualizar, 0);
            return `<button class="m-bus" onclick="mobileIr('transporte')" aria-label="Tu bus">${M_BUS_ICONO}<span class="m-bus-txt" id="m-bus-txt">${mobileBus?.poste === poste ? mobileBus.html : 'mirando el próximo…'}</span></button>`;
        }
        async function mobileBusActualizar() {
            const poste = mobileBusPoste();
            if (!poste || mobileBusPidiendo || document.hidden) return;
            if (mobileBus?.poste === poste && Date.now() - mobileBus.hora < 25000) return;
            mobileBusPidiendo = true;
            let html = 'sin datos ahora.';
            try {
                const { data: { session } } = await sb.auth.getSession();
                if (session && navigator.onLine !== false) {
                    const r = await fetch(`${SUPABASE_URL}/functions/v1/transporte`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ poste }) });
                    const d = r.ok ? await r.json() : null;
                    // Si en esa parada elegiste tus líneas (transporte.), solo cuentan esas.
                    const mias = servicios?.transporte?.lineas?.['bus:' + poste] || [];
                    // El próximo de cada línea, del que llega antes al que más tarda (cuatro como mucho).
                    const porLinea = new Map();
                    (d?.tiempos || []).filter(x => x.minutos !== null && (!mias.length || mias.includes(x.linea))).sort((a, b) => a.minutos - b.minutos)
                        .forEach(x => { if (!porLinea.has(x.linea)) porLinea.set(x.linea, x.minutos); });
                    const lista = [...porLinea].slice(0, 4).map(([l, m]) => `<span class="m-bus-linea">bus <b>${escapeHtml(l)}</b>, ${m === 0 ? '<b>ya</b>' : `en <b>${m} min</b>`}</span>`);
                    if (d) html = lista.length ? lista.join('; ') + '.' : mias.length ? `bus ${escapeHtml(mias.join(', '))}, sin buses previstos ahora.` : 'sin buses previstos ahora.';
                }
            } catch (e) { /* se queda en «sin datos ahora.» */ }
            mobileBusPidiendo = false;
            mobileBus = { poste, html, hora: Date.now() };
            const el = document.getElementById('m-bus-txt');
            if (!el) return;
            el.innerHTML = html;
            clearTimeout(mobileBusReloj);
            mobileBusReloj = setTimeout(() => { if (document.getElementById('m-bus-txt')) mobileBusActualizar(); }, 30000);
        }

        // «ahora.»: hoy, la hora y lo siguiente con hora; otro día por venir, «lo próximo.»; un día pasado, nada.
        let mobileDiaConHora = [];
        // Desde el 06-11 (captura de Alejandro) es un bloque: la hora, lo siguiente con hora y, si hay parada guardada, el bus.
        function renderMobileAhora(sel, hoy, bus = '') {
            if (sel < hoy) return '';
            const pendientes = mobileDiaConHora.filter(f => !f.hecha);
            if (sel !== hoy) {
                const p = pendientes[0];
                return `<section class="m-ahora m-ahora-bloque"><div class="m-ahora-tit">lo próximo.</div>${p ? `<div class="m-ahora-hora">${escapeHtml(p.hora)}</div><div class="m-ahora-sig">${escapeHtml(p.nombre)}</div>` : '<div class="m-ahora-sig m-ahora-nada">nada con hora.</div>'}</section>`;
            }
            const ya = new Date(), horaAhora = `${String(ya.getHours()).padStart(2, '0')}:${String(ya.getMinutes()).padStart(2, '0')}`;
            const p = pendientes.find(f => f.hora > horaAhora);
            return `<section class="m-ahora m-ahora-bloque"><div class="m-ahora-tit">ahora.</div><div class="m-ahora-hora">${horaAhora}</div>${p ? `<div class="m-ahora-sig"><span>siguiente,</span> <b>${escapeHtml(p.hora)}</b> ${escapeHtml(p.nombre)}</div>` : '<div class="m-ahora-sig m-ahora-nada">nada más con hora.</div>'}${bus ? `<div class="m-ahora-regla"></div>${bus}` : ''}</section>`;
        }

        function renderMobileDiaPanel(sel, hoy) {
            const filas = [];
            const offset = Math.round((new Date(sel + 'T12:00:00') - new Date(currentPlannerDayKey() + 'T12:00:00')) / 86400000);
            const tareasDia = mobileDiaPlanner(sel);
            // Lo mismo apuntado como evento y como tarea del Planificador
            // (a mano o desde el conector) se queda solo como tarea, que es
            // la fila que se puede marcar.
            const claveFila = (titulo, hora) => `${String(titulo || '').trim().toLowerCase()}|${hora || ''}`;
            const enPlanificador = new Set(tareasDia.map(it => claveFila(it.title, it.time)));
            [...getDayAllEntries(sel), ...capasDelDia(sel)].forEach(e => {
                const hora = e.time || e.startTime || '';
                if (e.type !== 'birthday' && enPlanificador.has(claveFila(e.title, hora))) return;
                if (e.type === 'work') {
                    const horario = (e.startTime || e.endTime) ? `de ${e.startTime || '--'} a ${e.endTime || '--'}` : '';
                    const meta = [horario, e.position].filter(Boolean).map(escapeHtml).join(', ');
                    filas.push({ hora, nombre: `trabajando en ${e.company || 'tu empresa'}`, html: `<div class="m-fila" data-open-entry="${e.id}"><span class="m-fila-hora">${escapeHtml(e.startTime || '—')}</span><div class="m-fila-cuerpo"><div class="m-fila-titulo">trabajando en ${escapeHtml(e.company || 'tu empresa')}</div>${meta ? `<div class="m-fila-meta">${meta}</div>` : ''}</div></div>` });
                    return;
                }
                if (e._recurringPayment) {
                    filas.push({ hora: '', html: `<div class="m-fila m-fila-suave"><span class="m-fila-hora">—</span><div class="m-fila-cuerpo"><div class="m-fila-titulo">pago: ${escapeHtml(e.title)}</div><div class="m-fila-meta">${financeMoney(e.amount)}</div></div></div>` });
                    return;
                }
                const titulo = e.type === 'birthday' ? `cumpleaños de ${escapeHtml(e.title)}` : escapeHtml(e.title || '');
                const cat = categories.find(c => c.id === e.categoryId);
                const meta = (esPartidoAuto(e) ? [e._datos?.competicion || EVENT_TYPE_LABELS[e.eventType], e.place] : [e._sus?.nombre, e.time && e.endTime ? `hasta las ${e.endTime}` : '', e.place, cat?.name]).filter(Boolean).map(escapeHtml).join(', ');
                filas.push({ hora, nombre: e.type === 'birthday' ? `cumpleaños de ${e.title}` : e.title || '', html: `<div class="m-fila" data-open-entry="${e.id}"><span class="m-fila-hora">${escapeHtml(hora) || '—'}</span><div class="m-fila-cuerpo"><div class="m-fila-titulo">${titulo}</div>${meta ? `<div class="m-fila-meta">${meta}</div>` : ''}</div>${(e.entradas || []).length ? `<button class="m-mini m-fila-qr" onclick="event.stopPropagation();abrirEntradas('${e.id}',0)" aria-label="Ver la entrada">${ENTRADA_ICONO}<span>qr.</span></button>` : esPartidoAuto(e) ? ETIQUETA_AUTO : '<span class="m-fila-bola" aria-hidden="true"></span>'}</div>` });
            });
            // Hoy, lo hecho se queda a la vista 30 minutos (por si se marcó sin querer) y luego se va; con
            // «ver las hechas.» vuelven todas.
            const esHoy = sel === hoy;
            let ocultas = 0;
            const sigue = (hecha, cuando) => !esHoy || !hecha || mobileVerHechas || mobileHechaReciente(cuando) || !(ocultas += 1);
            tareasDia.forEach(it => {
                if (!sigue(it.done, it.hechaEn)) return;
                filas.push({ hora: it.time || '', nombre: it.title, hecha: !!it.done, html: renderMobileFilaTarea(it, offset) });
            });
            if (sel === hoy) {
                const diaRec = currentPlannerDayKey();
                recurringTasksDueToday().forEach(t => {
                    const hecha = !!t.completadas?.[diaRec];
                    if (!sigue(hecha, t.hechaEn?.dia === diaRec ? t.hechaEn.cuando : 0)) return;
                    filas.push({ hora: '', hecha, html: `<div class="m-fila ${hecha ? 'hecha' : ''}"><span class="m-fila-hora"><i class='ico ico-repetir' aria-hidden=true></i></span><div class="m-fila-cuerpo"><div class="m-fila-titulo">${escapeHtml(t.texto)}</div></div><button class="m-check ${hecha ? 'on' : ''}" onclick="mobileMarcarRecurrente('${t.id}', this)" aria-label="Marcar hecha"></button></div>` });
                });
            }
            filas.sort((a, b) => (a.hora || '').localeCompare(b.hora || ''));
            const d = new Date(sel + 'T12:00:00');
            const titulo = sel === hoy ? 'hoy.' : `${MOBILE_DIAS_LARGOS[d.getDay()]} ${d.getDate()}.`;
            // Horario: lo que no tiene hora arriba; lo demás en una línea de
            // tiempo con la hora a la izquierda y, si es hoy, una marca de
            // "ahora" entre lo pasado y lo que viene.
            const sinHora = filas.filter(f => !f.hora), conHora = filas.filter(f => f.hora);
            mobileDiaConHora = conHora;
            const ahora = new Date(), horaAhora = `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`;
            // Lista continua (06-11): sin la marca de «ahora» (la hora ya va arriba, en «ahora.»); lo que está en curso, la
            // última cosa sin hacer cuya hora ya ha llegado, va en el color del tema, como lo arrastrado de ayer.
            const enCurso = sel === hoy ? conHora.filter(f => !f.hecha && f.hora <= horaAhora).pop() : null;
            const linea = conHora.map(f => {
                const pasada = sel < hoy || (sel === hoy && f.hora < horaAhora);
                return `<div class="m-tl-item ${pasada ? 'pasada' : ''} ${f === enCurso ? 'en-curso' : ''}"><div class="m-tl-hora">${escapeHtml(f.hora)}</div><div class="m-tl-eje"><i></i></div><div class="m-tl-carta">${f.html}</div></div>`;
            }).join('');
            const nPend = filas.filter(f => f.hecha === false).length, nHechas = filas.filter(f => f.hecha).length + ocultas;
            const cuenta = [nPend ? `${nPend} ${nPend === 1 ? 'pendiente' : 'pendientes'}` : '', nHechas ? `${nHechas} ${nHechas === 1 ? 'hecha' : 'hechas'}` : ''].filter(Boolean).join(', ');
            return `
            <section class="m-dia">
                <div class="m-dia-cab">
                    <div><div class="m-dia-titulo">${titulo}</div><div class="m-dia-sub">${festivoDe(sel) ? `festivo, ${escapeHtml(festivoDe(sel).nombre.toLowerCase())}. ` : ''}${cuenta || 'libre.'}</div><i class="m-dia-raya" aria-hidden="true"></i></div>
                </div>
                ${conHora.length ? `<div class="m-tl">${linea}</div>` : ''}
                ${sinHora.length ? `<div class="m-pendiente-dia"><div class="m-bloque-tit">pendiente para ${sel === hoy ? 'hoy' : 'este día'}.</div><div class="m-lista m-tl-sinhora">${sinHora.map(f => f.html).join('')}</div></div>` : ''}
                ${!filas.length ? `<div class="m-vacio">${ocultas ? 'todo hecho.' : 'nada este día.'}</div>` : ''}
                ${esHoy ? renderMobileVencen() : ''}
                ${esHoy ? renderMobilePendientesInicio(sigue) : ''}
                ${ocultas || (esHoy && mobileVerHechas) ? `<button class="m-enlace m-ver-hechas" onclick="mobileVerHechas=!mobileVerHechas;renderMobileShell()">${mobileVerHechas ? 'ocultar las hechas.' : `ver ${ocultas === 1 ? 'la hecha' : `las ${ocultas} hechas`}.`}</button>` : ''}
                ${renderEntradaTuDia(sel)}
            </section>`;
        }

        // Inicio del móvil: las tareas sin día también, para no tener que ir al Planificador a verlas o marcarlas.
        let mobileVerHechas = false;
        let mobilePendientesTodas = false;
        let mobileHechasTemporizador = null, mobileHechasVence = 0;
        const MOBILE_HECHA_A_LA_VISTA = 30 * 60000;
        function mobileHechaReciente(cuando) {
            if (!cuando) return false;
            const vence = cuando + MOBILE_HECHA_A_LA_VISTA;
            if (vence <= Date.now()) return false;
            // Repinta el inicio cuando la primera hecha cumpla sus 30 minutos (si hay un modal, al cerrarlo).
            if (!mobileHechasVence || vence < mobileHechasVence || mobileHechasVence <= Date.now()) {
                mobileHechasVence = vence;
                clearTimeout(mobileHechasTemporizador);
                mobileHechasTemporizador = setTimeout(() => { mobileHechasVence = 0; if (currentView === 'calendar') repintarTrasModal(); }, vence - Date.now() + 1000);
            }
            return true;
        }
        function renderMobilePendientesInicio(sigue) {
            // Las sin día hechas se enseñan solo el día (del planificador, de 4:00 a 4:00) en que se marcaron:
            // si no, «ver las hechas.» arrastraba para siempre todo lo que se había hecho alguna vez.
            const hechaHoy = it => typeof it.hechaEn === 'number' && isoLocal(new Date(it.hechaEn - 4 * 3600e3)) === currentPlannerDayKey();
            const lista = (dayPlanner.backlog || []).filter(it => !tareaApartada(it) && (!it.done || hechaHoy(it)) && sigue(it.done, it.hechaEn));
            if (!lista.length) return '';
            // Reducido (06-11): el contador, «ver todas» y solo la primera; abierto, todas con «→ hoy» y «+ añadir.».
            const todas = mobilePendientesTodas, sinHacer = lista.filter(it => !it.done).length;
            return `<div class="m-pendientes-inicio ${todas ? 'abierto' : ''}">
                <div class="m-pend-cab"><span class="m-pend-tit">pendientes sin día.</span>${sinHacer ? `<span class="m-pend-num">${sinHacer}</span>` : ''}<button class="m-pend-ver" onclick="mobilePendientesTodas = !mobilePendientesTodas; renderMobileShell()">${todas ? 'ver menos' : 'ver todas'}<i class='ico ico-der' aria-hidden=true></i></button></div>
                ${todas ? `<button class="m-mini m-pend-anadir" onclick="openAddBacklogTask()">+ añadir.</button>` : ''}
                <div class="m-lista">${(todas ? lista : lista.slice(0, 1)).map(it => `
                    <div class="m-fila ${it.done ? 'hecha' : ''}">
                        <div class="m-fila-cuerpo"><div class="m-fila-titulo">${typeof prioEtiqueta === 'function' ? prioEtiqueta(it.prioridad) : ''}${escapeHtml(it.title)}${duracionChip(it)}${typeof plazoChip === 'function' ? plazoChip(it) : ''}</div>${it.notes ? `<div class="m-fila-meta">${escapeHtml(notaLegible(it.notes))}</div>` : ''}</div>
                        ${it.done || !todas ? '' : `<button class="m-mini" onclick="scheduleBacklogTaskToday('${it.id}').then(renderMobileShell)"><i class="ico ico-der" aria-hidden="true"></i> hoy</button>`}
                        <button class="m-check ${it.done ? 'on' : ''}" onclick="mobileMarcarPendiente('${it.id}', this)" aria-label="Marcar hecha"></button>
                    </div>`).join('')}</div>
            </div>`;
        }
        // 3.5: lo planificado otro día que vence pronto (plannerVencenPronto), sin repetir lo que ya se ve hoy.
        function renderMobileVencen() {
            const lista = typeof plannerVencenPronto === 'function' ? plannerVencenPronto(0) : [];
            if (!lista.length) return '';
            return `<div class="m-pendiente-dia m-vencen"><div class="m-bloque-tit">vence pronto.</div><div class="m-lista">${lista.map(({ it, offset }) => `
                <div class="m-fila ${it.prioridad ? `prioridad-${it.prioridad}` : ''}">
                    <div class="m-fila-cuerpo" onclick="mobileTareaAcciones('${jsAttr(it.id)}', ${offset})"><div class="m-fila-titulo">${typeof prioEtiqueta === 'function' ? prioEtiqueta(it.prioridad) : ''}${escapeHtml(it.title)}${plazoChip(it)}</div><div class="m-fila-meta">${escapeHtml(plazoPlanificada(offset))}</div></div>
                    <button class="m-check" onclick="mobileMarcarTarea('${jsAttr(it.id)}', ${offset}, this)" aria-label="Marcar hecha"></button>
                </div>`).join('')}</div></div>`;
        }
        function mobileMarcarPendiente(id, boton) {
            mobileMarcarAlMomento(boton);
            toggleBacklogTaskDone(id);
            mobileMarcarRapido = false;
            if (currentView !== 'planner') repintarTrasPintar();
        }

        function renderMobileFilaTarea(it, offset) {
            const subs = Array.isArray(it.subtasks) ? it.subtasks : [];
            const meta = [it.arrastrado && !it.done ? 'de ayer' : '', subs.length ? `${subs.filter(s => s.done).length}/${subs.length} subtareas` : '', notaLegible(it.notes)].filter(Boolean).map(escapeHtml).join(', ');
            return `<div class="m-fila ${it.done ? 'hecha' : ''} ${it.arrastrado && !it.done ? 'arrastrada' : ''} ${it.prioridad ? `prioridad-${it.prioridad}` : ''}">
                <span class="m-fila-hora">${escapeHtml(it.time || '—')}</span>
                <div class="m-fila-cuerpo" onclick="mobileTareaAcciones('${it.id}', ${offset})"><div class="m-fila-titulo">${typeof prioEtiqueta === 'function' ? prioEtiqueta(it.prioridad) : ''}${escapeHtml(it.title)}${duracionChip(it)}${typeof plazoChip === 'function' ? plazoChip(it) : ''}</div>${meta ? `<div class="m-fila-meta">${meta}</div>` : ''}${it.done ? '' : luzAviso(it.title, servMasDias(currentPlannerDayKey(), offset), it.time)}</div>
                <button class="m-check ${it.done ? 'on' : ''}" onclick="mobileMarcarTarea('${it.id}', ${offset}, this)" aria-label="Marcar hecha"></button>
            </div>`;
        }

        // Las funciones de escritorio solo repintan si se está en el
        // Planificador; desde el inicio hay que repintar a mano.
        // Marcar ya repinta en planificador, calendario y panorama: repintar otra vez aquí era rehacerlo todo dos veces.
        // Marcar rehacía el inicio entero antes de que se viera el círculo (40-80 ms con la CPU lenta): ahora la fila
        // cambia en el acto y el resto (contadores, «ahora.», lo hecho que se va a los 30 minutos) se pone al día justo
        // después de pintarse, con un solo repintado aunque se marquen varias seguidas.
        function mobileMarcarAlMomento(boton) {
            if (!boton) return;
            const on = boton.classList.toggle('on');
            boton.closest('.m-fila')?.classList.toggle('hecha', on);
            if (on) {
                boton.classList.remove('m-check-sella');
                void boton.offsetWidth;
                boton.classList.add('m-check-sella');
                mobileSello = { onclick: boton.getAttribute('onclick'), t: performance.now() };
                haptico('suave');
            }
            mobileMarcarRapido = true;
        }
        // El repintado que llega justo después cambia el círculo por uno nuevo: ese sigue el sello donde iba.
        let mobileSello = null;
        function mobileSeguirSello(shell) {
            const s = mobileSello;
            if (!s) return;
            const pasado = performance.now() - s.t;
            if (pasado > 450) { mobileSello = null; return; }
            const b = [...shell.querySelectorAll('.m-check.on')].find(x => x.getAttribute('onclick') === s.onclick);
            if (b && !b.classList.contains('m-check-sella')) { b.style.setProperty('--sello-retraso', `-${Math.round(pasado)}ms`); b.classList.add('m-check-sella'); }
        }
        // Con un sello en marcha, el repintado (50-100 ms con la CPU lenta) espera a que acabe: si no, caía en mitad de la
        // animación y un segundo toque seguido tenía que esperarlo. Marcar varias seguidas deja un solo repintado al final.
        let repintarTrasPintarPendiente = false;
        let repintarTrasPintarTimer = 0;
        function repintarTrasPintar() {
            const falta = mobileSello ? Math.max(0, 460 - (performance.now() - mobileSello.t)) : 0;
            if (repintarTrasPintarPendiente && !falta) return;
            repintarTrasPintarPendiente = true;
            clearTimeout(repintarTrasPintarTimer);
            requestAnimationFrame(() => { clearTimeout(repintarTrasPintarTimer); repintarTrasPintarTimer = setTimeout(() => { repintarTrasPintarPendiente = false; repintarTrasModal(); }, falta); });
        }
        function mobileMarcarTarea(id, offset, boton) {
            mobileMarcarAlMomento(boton);
            togglePlannerItemDone(id, offset);
            mobileMarcarRapido = false;
            if (!['planner', 'calendar', 'home'].includes(currentView)) renderMobileShell();
        }
        function mobileMarcarRecurrente(id, boton) {
            mobileMarcarAlMomento(boton);
            toggleRecurringTaskDoneToday(id);
            mobileMarcarRapido = false;
            if (!['planner', 'calendar', 'home'].includes(currentView)) renderMobileShell();
        }

        function mobileTareaAcciones(id, offset) {
            const it = plannerItemsForOffset(offset).find(x => x.id === id);
            if (!it) return;
            const subs = Array.isArray(it.subtasks) ? it.subtasks : [];
            showModal(`
                <div class="modal-title">${escapeHtml(it.title)}</div>
                ${it.notes ? `<div class="finance-modal-note" style="margin-bottom:12px">${escapeHtml(notaLegible(it.notes))}</div>` : ''}
                ${subs.length ? `<div class="m-modal-subtareas">${subs.map(st => `
                    <label class="planner-subtask-row"><input type="checkbox" ${st.done ? 'checked' : ''} onchange="togglePlannerSubtaskDone('${it.id}','${st.id}',${offset});renderMobileShell()"><span class="${st.done ? 'done' : ''}">${escapeHtml(st.text)}</span></label>`).join('')}</div>` : ''}
                <button class="btn-modal-primary" onclick="openAddPlannerItem('${it.id}', ${offset})">editar.</button>
                <button class="btn-secondary" style="margin-top:8px" onclick="closeModal();addPlannerSubtask('${it.id}',${offset}).then(renderMobileShell)">+ subtarea.</button>
                <button class="btn-secondary btn-danger-pill" style="width:100%;margin-top:10px" onclick="closeModal();deletePlannerItem('${it.id}',${offset}).then(renderMobileShell)">borrar tarea.</button>
            `);
            modoCapa('detalle');
        }

        function renderMobileTeselas() {
            const hoy = todayISO();
            const tareas = plannerVisibles(0), rec = recurringTasksDueToday();
            const total = tareas.length + rec.length;
            const hechas = tareas.filter(i => i.done).length + rec.filter(t => t.completadas?.[currentPlannerDayKey()]).length;
            const activos = habits.filter(h => h.activo !== false && !enPausa(h, rutinaHoy()));
            const habHechos = activos.filter(h => h.completadas?.[rutinaHoy()]).length;
            const { expense } = financeProMonthTotals(financeMonthKey());
            const examen = nextUpcomingExam();
            const diasExamen = examen ? Math.round((new Date(examen.date + 'T12:00:00') - new Date(hoy + 'T12:00:00')) / 86400000) : null;
            const viaje = entries.filter(e => e.type === 'travel' && e.startDate && e.startDate >= hoy).sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
            const diasViaje = viaje ? Math.round((new Date(viaje.startDate + 'T12:00:00') - new Date(hoy + 'T12:00:00')) / 86400000) : null;
            // Un renglón por cosa, con puntos guía hasta la cifra, como en un
            // cuaderno: se lee de un vistazo y no compite con el día.
            const renglon = (view, etiqueta, valor, clase = '') => `
                <button class="m-libro-fila ${clase}" onclick="mobileIr('${view}')">
                    <span>${etiqueta}</span><i aria-hidden="true"></i><b>${valor}</b>
                </button>`;
            const lineas = [
                renglon('planner', 'tareas de hoy', total ? `${hechas} de ${total}` : 'ninguna'),
                renglon('habits', 'rutinas', activos.length ? `${habHechos} de ${activos.length}` : 'ninguna hoy'),
                renglon('finances', `gastado en ${MOBILE_MESES[new Date().getMonth()]}`, `${Math.round(expense).toLocaleString('es-ES')}\u00a0€`),
                !apartadoVisible('studies') || !examen ? '' : renglon('studies', escapeHtml(examen.title || 'el examen').toLowerCase(), diasExamen === 0 ? 'hoy' : diasExamen === 1 ? 'mañana' : `en ${diasExamen} días`),
            ].filter(Boolean);
            // Cuatro como mucho, para que el inicio respire: las tres de siempre
            // y la más urgente de las demás.
            const extra = [];
            if (bandejaPendiente.length) extra.push(renglon('bandeja', 'cambios de claude por validar', bandejaPendiente.length, 'acento'));
            if (viaje && diasViaje <= 14) extra.push(renglon('travels', `viaje a ${escapeHtml((viaje.destination || viaje.title || '').split(',')[0])}`, diasViaje === 0 ? 'hoy' : diasViaje === 1 ? 'mañana' : `en ${diasViaje} días`));
            const enCamino = pedidos.filter(p => p.estado !== 'entregado');
            if (enCamino.length) extra.push(renglon('actualizaciones', `${enCamino.length === 1 ? 'pedido' : 'pedidos'} en camino`, enCamino.length));
            const todas = [...lineas.slice(0, 3), ...extra, ...lineas.slice(3)].slice(0, 4);
            return `<section class="m-libro">${todas.join('')}</section>`;
        }

        // ---- Apartados ----
        const MOBILE_QUICK_ADD = {
            notes: { label: '+ nota de hoy.', action: 'openWriteNote()' },
            work: { label: '+ nuevo empleo.', action: "openNewEntry('work')" },
            goals: { label: '+ nuevo objetivo.', action: "openNewEntry('goal')" },
            projects: { label: '+ nuevo proyecto.', action: "openNewEntry('project')" },
            culture: { label: '+ añadir.', action: "openNewEntry(({books:'book',series:'series',movies:'movie',games:'game'})[cultureTab] || 'book')" },
            profesorado: { label: '+ clase.', action: 'openClaseProfe()' },
        };

        // Apartados que reutilizan el render de escritorio, dentro de un
        // contenedor que lo adapta (ver .m-generico en styles.css).
        // Funciones flecha: los render viven en archivos que se cargan después.
        const MOBILE_GENERIC_RENDERERS = {
            home: () => renderHome(), work: () => renderWork(), goals: () => renderGoals(), projects: () => renderProjects(), links: () => renderLinks(),
            culture: () => renderCulture(), collectibles: () => renderCollectibles(), documents: () => renderDocuments(),
            friends: () => renderFriendsView(), tags: () => renderTagsView(), graph: () => renderGraph(),
            bandeja: () => renderBandeja(), suggestions: () => renderSuggestions(), settings: () => renderSettings(), avisos: () => renderAvisosApartado(),
            actualizaciones: () => renderActualizaciones(), universidad: () => renderUniversidad(), profesorado: () => renderProfesorado(), compra: () => renderCompra(),
            estudiar: () => renderEstudiar(), transporte: () => renderTransporte(),
        };

        // Efectos que en escritorio se disparan tras pintar ciertas vistas
        // (cargar datos remotos, enganchar botones...): la vista móvil las
        // pinta por su cuenta, así que hay que repetirlos aquí.
        const MOBILE_SECTION_EFFECTS = {
            documents: () => loadDocuments(),
            friends: () => loadFriendsViewData(),
            suggestions: () => loadMySuggestions(),
            bandeja: () => aplicarBandejaConector(),
            transporte: () => { if (typeof transporteTrasPintar === 'function') transporteTrasPintar(); },
            settings: () => {
                if (typeof pwaSyncInstallButton === 'function') pwaSyncInstallButton();
                loadSettingsSubscriptionInfo();
                loadSettingsPushInfo();
                cargarConectoresAjustes();
            },
        };

        const MOBILE_SECCIONES = {
            planner: renderMobilePlanner, finances: renderMobileFinances, studies: renderMobileStudies,
            habits: renderMobileHabits, events: renderMobileEvents, notes: renderMobileNotes, travels: renderMobileTravels,
        };

        function renderMobileSeccion(view) {
            if (MOBILE_SECCIONES[view]) return MOBILE_SECCIONES[view]();
            const quick = MOBILE_QUICK_ADD[view];
            const titulo = NAV_VIEW_LABELS[view] || view;
            return `${renderMobileCabecera(titulo, view === 'bandeja' && bandejaPendiente.length ? `${bandejaPendiente.length} por validar.` : '')}
                ${quick ? `<button class="m-boton m-boton-acento m-boton-ancho" onclick="${quick.action}">${quick.label}</button>` : ''}
                <div class="m-generico">${MOBILE_GENERIC_RENDERERS[view] ? MOBILE_GENERIC_RENDERERS[view]() : ''}</div>`;
        }

        function renderMobilePlanner() {
            resetDayPlannerIfNeeded();
            const off = plannerDayOffset;
            const tareasDia = plannerVisibles(off);
            const items = [...tareasDia, ...plannerEventosDia(off, tareasDia)].sort((a, b) => (a.time ? 1 : 0) - (b.time ? 1 : 0) || String(a.time).padStart(5, '0').localeCompare(String(b.time).padStart(5, '0')) || (PLANNER_PRIORIDAD_ORDEN[a.prioridad] ?? 3) - (PLANNER_PRIORIDAD_ORDEN[b.prioridad] ?? 3));
            const hoy = currentPlannerDayKey();
            const rec = off === 0 ? recurringTasksDueToday() : [];
            const total = items.filter(i => !i.esEvento).length + rec.length;
            const hechas = items.filter(i => i.done).length + rec.filter(t => t.completadas?.[hoy]).length;
            const backlog = backlogVisibles();
            return `${renderMobileCabecera('planificador', total ? `${hechas} de ${total} hechas.` : 'nada planeado.')}
                <div class="m-pestanas">${['hoy', 'mañana', 'pasado'].map((l, i) => `<button class="${off === i ? 'activa' : ''}" onclick="setPlannerDayOffset(${i})">${l}.</button>`).join('')}</div>
                ${renderMinimosAviso()}
                <div class="m-lista">
                    ${rec.map(t => {
                        const hecha = !!t.completadas?.[hoy];
                        return `<div class="m-fila ${hecha ? 'hecha' : ''}"><span class="m-fila-hora"><i class='ico ico-repetir' aria-hidden=true></i></span><div class="m-fila-cuerpo" onclick="pasarRecurrenteARutina('${t.id}')"><div class="m-fila-titulo">${escapeHtml(t.texto)}</div><div class="m-fila-meta">recurrente, tocar para pasar a rutina.</div></div><button class="m-check ${hecha ? 'on' : ''}" onclick="toggleRecurringTaskDoneToday('${t.id}')" aria-label="Marcar hecha"></button></div>`;
                    }).join('')}
                    ${items.map(it => it.esEvento
                        ? `<div class="m-fila m-fila-evento" onclick="openEntryDetail('${jsAttr(it.id)}')"><span class="m-fila-hora">${escapeHtml(it.time || '—')}</span><div class="m-fila-cuerpo"><div class="m-fila-titulo">${typeof prioEtiqueta === 'function' ? prioEtiqueta(it.prioridad) : ''}${escapeHtml(it.title)}</div><div class="m-fila-meta">${escapeHtml(it.sub)}</div></div><i class="m-fila-evento-punto" style="background:${escapeHtml(colorTema(it.color))}" aria-hidden="true"></i></div>`
                        : renderMobileFilaTarea(it, off)).join('')}
                </div>
                ${!total ? '<div class="m-vacio">nada todavía.</div>' : ''}
                ${off === 0 ? renderMobileVencen() : ''}
                <div class="m-acciones m-acciones-tras-lista">
                    <button class="m-boton m-boton-acento" onclick="openAddPlannerItem()">+ tarea.</button>
                    <button class="m-boton" onclick="openManageRecurringTasks()">recurrentes.</button>
                    <button class="m-boton m-boton-menu" onclick="plannerMenu(this)" aria-label="más opciones del día" aria-haspopup="menu"><i class="ico ico-puntos" aria-hidden="true"></i></button>
                </div>
                <div class="m-bloque-cab"><div class="m-etiqueta">pendientes sin día.</div><button class="m-mini" onclick="openAddBacklogTask()">+ añadir.</button></div>
                ${backlog.length ? `<div class="m-lista">${backlog.map(it => `
                    <div class="m-fila ${it.done ? 'hecha' : ''}">
                        <div class="m-fila-cuerpo"><div class="m-fila-titulo">${typeof prioEtiqueta === 'function' ? prioEtiqueta(it.prioridad) : ''}${escapeHtml(it.title)}${duracionChip(it)}${typeof plazoChip === 'function' ? plazoChip(it) : ''}</div>${it.notes ? `<div class="m-fila-meta">${escapeHtml(notaLegible(it.notes))}</div>` : ''}</div>
                        <button class="m-mini" onclick="scheduleBacklogTaskToday('${it.id}')"><i class="ico ico-der" aria-hidden="true"></i> hoy</button>
                        <button class="m-check ${it.done ? 'on' : ''}" onclick="toggleBacklogTaskDone('${it.id}')" aria-label="Marcar hecha"></button>
                    </div>`).join('')}</div>` : `<div class="m-vacio m-vacio-peque">${dayPlanner.backlog.some(it => tareaApartada(it)) ? 'apartados por la semana de mínimos.' : dayPlanner.backlog.length ? 'todo hecho.' : 'sin pendientes.'}</div>`}
                ${backlogBotonHechas('m-mini m-backlog-hechas')}
                ${typeof renderSiguientesPasos === 'function' ? renderSiguientesPasos() : ''}
                ${off <= 1 && typeof renderLuzBoton === 'function' ? renderLuzBoton(servMasDias(currentPlannerDayKey(), off)) : ''}`;
        }

        function renderMobileHabits() {
            const r = rutinasResumenHoy();
            return `${renderMobileCabecera('rutinas', r.total ? `${r.hechas} de ${r.total} hoy.` : 'sin presión.')}
                <button class="m-boton m-boton-acento m-boton-ancho" onclick="openAddHabit()">+ rutina.</button>
                <div class="rutinas rutinas-en-movil">${renderRutinasCuerpo(true)}</div>`;
        }

        // Las piezas del mes en el móvil: cada pestaña pide solo las suyas. Antes se calculaban todas (y una lista por
        // categorías que ya no se enseñaba) en las tres pestañas: con 5.000 movimientos, unos 80 ms por pintado.
        function mobileFinRitmo() {
            const ahora = new Date();
            const mes = financeMonthKey();
            const pasado = new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1);
            const mesPasado = `${pasado.getFullYear()}-${String(pasado.getMonth() + 1).padStart(2, '0')}`;
            const dia = ahora.getDate();
            const diasMes = new Date(ahora.getFullYear(), ahora.getMonth() + 1, 0).getDate();
            let ahoraGasto = 0, antes = 0;
            financePro.transactions.forEach(x => {
                if (x.type !== 'expense' || financeProNeutro(x) || x.viaje) return;
                const clave = x.date.slice(0, 7);
                if (clave === mes) ahoraGasto += Number(x.amount) || 0;
                else if (clave === mesPasado && Number(x.date.slice(8)) <= dia) antes += Number(x.amount) || 0;
            });
            if (!ahoraGasto && !antes) return '';
            const previsto = dia >= 5 ? ahoraGasto / dia * diasMes : null;
            const dif = ahoraGasto - antes;
            return `
                <div class="m-bloque-cab"><div class="m-etiqueta">ritmo.</div></div>
                <div class="m-finanzas-ritmo m-superficie">
                    <div><b>${financeMoney(ahoraGasto)}</b> gastados hasta hoy${antes ? `, <span class="${dif > 0 ? 'negativa' : 'positiva'}">${financeMoney(Math.abs(dif))} ${dif > 0 ? 'más' : 'menos'}</span> que a día ${dia} de ${MOBILE_MESES[pasado.getMonth()]}` : ''}.</div>
                    ${previsto ? `<small>A este ritmo, unos ${financeMoney(Math.round(previsto))} a final de mes.</small>` : ''}
                </div>`;
        }

        function mobileFinCargos(max, conTotal) {
            // 3.2: los de este mes que el banco aún no ha cobrado salen como «por cobrar».
            const cargos = suscripcionesPrevistas(14);
            if (!cargos.length) return '';
            return `
                <div class="m-bloque-cab"><div class="m-etiqueta">próximos cargos.</div>${conTotal ? `<span class="m-fila-meta">${financeMoney(cargos.reduce((t, x) => t + x.importe, 0))} en 14 días.</span>` : ''}</div>
                <div class="m-lista">${cargos.slice(0, max).map(x => `<div class="m-fila"><span class="m-fila-hora">${x.faltan < 0 ? 'por cobrar' : x.faltan === 0 ? 'hoy' : x.faltan === 1 ? 'mañana' : `${x.fecha.getDate()} ${MOBILE_MESES[x.fecha.getMonth()].slice(0, 3)}`}</span><div class="m-fila-cuerpo"><div class="m-fila-titulo">${escapeHtml(x.e.title || '')}</div></div><span class="m-fila-cifra">${financeMoney(x.importe)}</span></div>`).join('')}</div>`;
        }

        function mobileFinPorAjustar() {
            const n = financeProPendingReviewCount();
            return renderFinanceProIncidencias() + (n ? `<button class="m-finanzas-aviso" onclick="openFinanceProReviewModal()"><b>${n} ${n === 1 ? 'movimiento' : 'movimientos'} por ajustar.</b><span>ponles categoría y revisa la cuenta.</span></button>` : '');
        }

        // Las mismas tres pestañas que en el ordenador, y solo se pinta la que se ve: cada botón vive donde se usa
        // (apuntar en el resumen, importar en movimientos, suscripciones en planificación) y la página ya no es interminable.
        let mobileFinMovN = 30;
        function mobileFinPestana(tab) {
            if (tab === financeTab) return;
            financeTab = tab;
            mobileFinMovN = 30;
            render();
            document.getElementById('mobile-shell')?.scrollTo({ top: 0 });
        }
        function mobileFinMasMovimientos() {
            mobileFinMovN += 30;
            render();
        }

        function mobileFinMenu(boton) {
            abrirMenuAcciones(boton, [
                ['cuentas y saldos iniciales.', openFinanceProAccountsSettings],
                ['ajustar el saldo de una cuenta.', openFinanceProBalanceAdjustModal],
                ['categorías.', openFinanceProCategoriesModal],
                ['reglas de importación.', openFinanceProRulesModal],
                ['resumen fiscal.', () => openResumenFiscal()],
                ['posibles duplicados.', openFinanceProDuplicatesModal],
                ['recibos.', () => openRecibos()],
                ['inversión desde.', openInversionDesde],
                ['deshacer importación.', openDeshacerImportacion],
            ]);
        }

        function mobileFinFilaMov(t) {
            const cat = financeProNeutro(t) ? { name: financeProEtiquetaNeutro(t).replace(/\.$/, '') } : financeProCategoryById(t.category);
            const d = new Date((t.date || todayISO()) + 'T12:00:00');
            const signo = t.type === 'income' ? '+' : t.type === 'expense' ? '−' : '<i class="ico ico-cambio" aria-hidden="true"></i>';
            return `<div class="m-fila m-fila-toque ${t.type === 'income' ? 'positiva' : t.type === 'expense' ? 'negativa' : ''}" role="button" tabindex="0" onclick="openFinanceProTransactionModal('${jsAttr(t.id)}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();this.click()}">
                        <span class="m-fila-hora">${d.getDate()} ${MOBILE_MESES[d.getMonth()].slice(0, 3)}</span>
                        <div class="m-fila-cuerpo"><div class="m-fila-titulo">${escapeHtml(t.note || t.bankNote || cat?.name || 'movimiento')}${t.pendiente ? ' <small>pendiente.</small>' : ''}</div><div class="m-fila-meta">${escapeHtml([cat?.name, financePro.accounts[t.account]?.name].filter(Boolean).join(', ').toLowerCase())}</div></div>
                        <span class="m-fila-cifra">${signo}${financeMoney(t.amount)}</span>
                    </div>`;
        }

        function renderMobileFinances() {
            const ahora = new Date();
            const tab = ['resumen', 'cuentas', 'movimientos', 'planificacion'].includes(financeTab) ? financeTab : 'cuentas';
            const pestanas = `<div class="m-pestanas m-pestanas-fin" role="tablist">${[['cuentas', 'cuentas.'], ['planificacion', 'planificación.'], ['movimientos', 'movimientos.'], ['resumen', 'resumen.']].map(([k, t]) => `<button role="tab" aria-selected="${tab === k}" class="${tab === k ? 'activa' : ''}" onclick="mobileFinPestana('${k}')">${t}</button>`).join('')}</div>`;
            const cab = `${renderMobileCabecera('finanzas', `${MOBILE_MESES[ahora.getMonth()]}.`, `<button class="m-ojo" onclick="toggleBlurFinances()" aria-pressed="${blurFinances}" aria-label="${blurFinances ? 'Mostrar las cifras' : 'Ocultar las cifras'}">${blurFinances ? FINANCE_EYE_OFF_ICON : FINANCE_EYE_ICON}</button>`)}${pestanas}`;

            if (tab === 'movimientos') {
                const todos = financeProOrdenados();
                const lista = todos.slice(0, mobileFinMovN);
                const meses = [];
                lista.forEach(t => { const m = (t.date || '').slice(0, 7); if (!meses.length || meses[meses.length - 1].m !== m) meses.push({ m, l: [] }); meses[meses.length - 1].l.push(t); });
                return `${cab}
                <div class="m-acciones">
                    <button class="m-boton" onclick="pegarExtractoBancario()">importar extracto.</button>
                    <button class="m-boton m-boton-acento" onclick="openFinanceProTransactionModal()">+ movimiento.</button>
                </div>
                ${todos.length ? `<button class="m-fin-buscar" onclick="openFinanceProAllTxModal()"><i class="ico ico-buscar" aria-hidden="true"></i>buscar un movimiento.</button>` : ''}
                ${mobileFinPorAjustar()}
                ${lista.length ? meses.map(g => `<div class="m-bloque-cab"><div class="m-etiqueta">${g.m ? `${MOBILE_MESES[Number(g.m.slice(5)) - 1]}${g.m.slice(0, 4) !== String(ahora.getFullYear()) ? ` ${g.m.slice(0, 4)}` : ''}.` : 'sin fecha.'}</div></div><div class="m-lista">${g.l.map(mobileFinFilaMov).join('')}</div>`).join('')
                    : '<div class="m-vacio m-vacio-peque">todavía no hay movimientos. Añade uno o importa un extracto para empezar a ver tus cuentas.</div>'}
                <div class="m-fin-pie">
                    ${todos.length > lista.length ? `<button class="m-enlace" onclick="mobileFinMasMovimientos()">ver ${Math.min(30, todos.length - lista.length)} más.</button>` : ''}
                    <button class="m-enlace" onclick="mobileFinMenu(this)">más opciones.</button>
                </div>`;
            }

            if (tab === 'resumen') return `${cab}<div class="m-fin-resumen">${renderFinanzasResumen()}</div>`;

            if (tab === 'planificacion') {
                return `${cab}
                ${renderPresupuestoMovil() || '<div class="m-vacio m-vacio-peque">este mes no tienes presupuestos. Se reparten desde el ordenador, en Finanzas, planificación.</div>'}
                <button class="m-enlace asist-permitir-enlace" onclick="openPuedoPermitirme()">¿me lo puedo permitir?</button>`;
            }

            const { income, expense } = financeProMonthTotals(financeMonthKey());
            const ratio = income > 0 ? expense / income : (expense > 0 ? 1 : 0);
            const ultimos = financeProOrdenados().slice(0, 5);
            return `${cab}
                ${renderFinanzasGrafica(true)}
                <div class="m-acciones m-acciones-uno">
                    <button class="m-boton m-boton-acento" onclick="openFinanceProTransactionModal()">+ movimiento.</button>
                </div>
                ${mobileFinPorAjustar()}${renderAvisoPresupuestos()}${renderSuscripcionesDetectadas()}
                <div class="m-bloque-cab"><div class="m-etiqueta">este mes.</div></div>
                <div class="m-dos">
                    <div><div class="m-etiqueta">entra.</div><div class="m-cifra-media">${financeMoney(income)}</div></div>
                    <div><div class="m-etiqueta">sale.</div><div class="m-cifra-media">${financeMoney(expense)}</div></div>
                </div>
                ${income || expense ? `<div class="m-gastado"><i class="m-gastado-barra"><i style="width:${Math.min(100, Math.round(ratio * 100))}%"></i></i><span>${income > 0 ? `${Math.round(ratio * 100)} % de lo que ha entrado, ya gastado.` : 'Este mes todavía no ha entrado nada.'}</span></div>` : ''}
                ${mobileFinRitmo()}
                ${renderPatrimonioMovil()}
                ${mobileFinCargos(3, false)}
                <div class="m-bloque-cab"><div class="m-etiqueta">últimos movimientos.</div></div>
                ${ultimos.length ? `<div class="m-lista">${ultimos.map(mobileFinFilaMov).join('')}</div>
                <button class="m-enlace" onclick="mobileFinPestana('movimientos')">ver todos.</button>` : '<div class="m-vacio m-vacio-peque">todavía no hay movimientos. Añade uno o importa un extracto.</div>'}`;
        }

        // El horario de la semana, un día cada vez: los días arriba y, debajo,
        // las clases del elegido en filas, con las seguidas de la misma
        // asignatura juntas («2 sesiones») y el color de su asignatura.
        let mobileHorarioDia = null;
        function renderMobileHorario() {
            const claveHoy = ['dom', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab'][new Date().getDay()];
            const dias = STUDIES_DAYS.filter(d => !['sab', 'dom'].includes(d.key) || (studies.schedule[d.key] || []).length);
            if (!dias.some(d => (studies.schedule[d.key] || []).length)) return '<div class="m-vacio m-vacio-peque">sin horario todavía.</div><button class="m-enlace" onclick="openClase()">añadir clase.</button>';
            const elegido = dias.some(d => d.key === mobileHorarioDia) ? mobileHorarioDia : dias.some(d => d.key === claveHoy) ? claveHoy : dias[0].key;
            const norm = t => stripAccents(String(t || '').toLowerCase()).replace(/[^a-z0-9ñ ]/g, '').trim();
            const colorDe = nombre => {
                const n = norm(nombre);
                const s = studies.subjects.find(x => norm(x.name) === n) || studies.subjects.find(x => n && (norm(x.name).startsWith(n.split(' ')[0]) || n.startsWith(norm(x.name).split(' ')[0])));
                return s?.color || '';
            };
            const bloques = (studies.schedule[elegido] || []).map((b, i) => ({ ...b, i })).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
            return `<div class="m-horario-dias">${dias.map(d => {
                    const n = (studies.schedule[d.key] || []).length;
                    return `<button class="${d.key === elegido ? 'activo' : ''} ${d.key === claveHoy ? 'hoy' : ''}" onclick="mobileHorarioDia='${d.key}';document.getElementById('m-horario').innerHTML=renderMobileHorario()"><span>${escapeHtml(d.label.slice(0, 3).toLowerCase())}.</span><small>${n || ''}</small></button>`;
                }).join('')}</div>
                ${bloques.length ? `<div class="m-horario-lista">${bloques.map(g => {
                    const color = colorDe(g.subject);
                    return `<button class="m-horario-fila" onclick="openClase('${elegido}',${g.i})"><span class="m-horario-hora">${escapeHtml(g.time || '')}</span><i class="m-horario-punto" ${color ? `style="background:${escapeHtml(colorTema(color))}"` : ''}></i><span class="m-horario-asig">${escapeHtml(g.subject || '')}</span>${g.endTime ? `<small>hasta las ${escapeHtml(g.endTime)}</small>` : ''}</button>`;
                }).join('')}</div>` : '<div class="m-vacio m-vacio-peque">sin clases este día.</div>'}
                <button class="m-enlace" onclick="openClase('${elegido}')">añadir clase.</button>`;
        }

        function renderMobileStudies() {
            const hoy = todayISO();
            const ex = nextUpcomingExam();
            const dias = ex ? Math.round((new Date(ex.date + 'T12:00:00') - new Date(hoy + 'T12:00:00')) / 86400000) : null;
            const claveHoy = ['dom', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab'][new Date().getDay()];
            const clasesHoy = (studies.schedule[claveHoy] || []).slice().sort((a, b) => (a.time || '').localeCompare(b.time || ''));
            const entregas = [];
            studies.subjects.forEach(s => (s.assignments || []).forEach(a => { if (!a.done && a.date && a.date >= hoy) entregas.push({ ...a, asignatura: s.name }); }));
            entregas.sort((a, b) => a.date.localeCompare(b.date));
            const fechaCorta = iso => { const d = new Date(iso + 'T12:00:00'); return `${d.getDate()} ${MOBILE_MESES[d.getMonth()].slice(0, 3)}`; };
            const subEstudios = clasesHoy.length ? `${clasesHoy.length === 1 ? 'una clase' : `${clasesHoy.length} clases`} hoy.` : entregas.length ? `${entregas.length === 1 ? 'una entrega' : `${entregas.length} entregas`} por delante.` : ex ? `examen ${eventCountdownLabel(ex.date).toLowerCase()}.` : 'sin exámenes a la vista.';
            return `${renderMobileCabecera('estudios', subEstudios)}
                ${pestanasEstudios('studies')}
                <button class="m-boton m-boton-ancho" style="margin-bottom:14px" onclick="openCalendarioEntregas()">calendario de entregas.</button>
                ${ex ? `
                <div class="m-destacado">
                    <div class="m-destacado-cifra">${dias === 0 ? 'hoy' : dias}</div>
                    <div class="m-destacado-texto">
                        <div class="m-etiqueta">${dias === 0 ? 'examen.' : dias === 1 ? 'día para el examen.' : 'días para el examen.'}</div>
                        <div class="m-destacado-titulo">${escapeHtml(ex.title || 'examen')}</div>
                        <div class="m-fila-meta">${escapeHtml(ex.subjectName)}, ${fechaCorta(ex.date)}</div>
                    </div>
                </div>` : ''}
                <div class="m-bloque-cab"><div class="m-etiqueta">clases de hoy.</div></div>
                ${clasesHoy.length ? `<div class="m-lista">${clasesHoy.map(b => `<div class="m-fila"><span class="m-fila-hora">${escapeHtml(b.time || '')}</span><div class="m-fila-cuerpo"><div class="m-fila-titulo">${escapeHtml(b.subject || '')}</div></div></div>`).join('')}</div>` : '<div class="m-vacio m-vacio-peque">sin clases hoy.</div>'}
                ${entregas.length ? `<div class="m-bloque-cab"><div class="m-etiqueta">entregas.</div></div>
                <div class="m-lista">${entregas.slice(0, 6).map(a => `<div class="m-fila"><span class="m-fila-hora">${fechaCorta(a.date)}</span><div class="m-fila-cuerpo"><div class="m-fila-titulo">${escapeHtml(a.title || 'trabajo')}</div><div class="m-fila-meta">${escapeHtml(a.asignatura)}</div></div></div>`).join('')}</div>` : ''}
                <div class="m-bloque-cab"><div class="m-etiqueta">horario.</div></div>
                <div id="m-horario">${renderMobileHorario()}</div>
                <div class="m-bloque-cab"><div class="m-etiqueta">asignaturas.</div><button class="m-mini" onclick="openAddSubject()">+ añadir.</button></div>
                <div class="m-generico m-generico-sin-zoom studies-subjects-list">
                    ${asignaturasEnCurso().length ? asignaturasEnCurso().map((s, i, l) => renderSubjectRow(s, i, l.length)).join('') : '<div class="m-vacio m-vacio-peque">ninguna asignatura todavía.</div>'}
                </div>`;
        }

        function renderMobileEvents() {
            const hoy = todayISO();
            const eventos = entries.filter(e => e.type === 'event' && !isCalendarLogEntry(e) && e.date).map(eventoEnLista);
            const prox = eventos.filter(e => e.date >= hoy).sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''));
            const pasados = eventos.filter(e => e.date < hoy).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
            const fila = e => {
                const d = new Date(e.date + 'T12:00:00');
                const icono = EVENT_TYPE_ICONS[e.eventType] || EVENT_TYPE_ICONS.otro || '';
                return `<div class="m-evento" data-open-entry="${e.id}">
                    <div class="m-evento-fecha"><span>${d.getDate()}</span><small>${MOBILE_DIAS[d.getDay()]}.</small></div>
                    <div class="m-fila-cuerpo"><div class="m-fila-titulo">${escapeHtml(e.title || '')}${esPartidoAuto(e) ? ETIQUETA_AUTO : ''}</div><div class="m-fila-meta">${escapeHtml([e.time, e.place, repiteTexto(e)].filter(Boolean).join(', '))}</div></div>
                    ${(e.entradas || []).length ? `<button class="m-mini m-fila-qr" onclick="event.stopPropagation();abrirEntradas('${e.id}',0)" aria-label="Ver la entrada">${ENTRADA_ICONO}<span>qr.</span></button>` : `<span class="m-evento-icono">${icono}</span>`}
                </div>`;
            };
            let mesActual = '';
            const lista = prox.map(e => {
                const d = new Date(e.date + 'T12:00:00');
                const clave = `${MOBILE_MESES[d.getMonth()]}${d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : ''}.`;
                const cab = clave !== mesActual ? `<div class="m-bloque-cab"><div class="m-etiqueta">${clave}</div></div>` : '';
                mesActual = clave;
                return cab + fila(e);
            }).join('');
            return `${renderMobileCabecera('eventos', prox.length ? `el próximo, ${eventCountdownLabel(prox[0].date).toLowerCase()}.` : 'nada a la vista.')}
                <button class="m-boton m-boton-acento m-boton-ancho" onclick="openNewEntry('event')">+ evento.</button>
                ${renderPartidosEventos(true)}
                ${lista || '<div class="m-vacio">ningún evento por venir.</div>'}
                ${pasados.length ? `<div class="m-bloque-cab"><div class="m-etiqueta">pasados.</div></div><div class="m-pasados">${pasados.map(fila).join('')}</div>` : ''}`;
        }

        function renderMobileNotes() {
            const abierta = window.openNoteId && notes.find(n => n.id === window.openNoteId);
            if (abierta) return `<div class="m-generico m-nota-abierta">${renderNoteDetail(abierta)}</div>`;
            const sueltas = notasSueltas(), diarias = notes.filter(n => !n.suelta).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
            const lista = [...sueltas, ...diarias];
            return `${renderMobileCabecera('notas', lista.length ? `${lista.length} escrita${lista.length === 1 ? '' : 's'}.` : 'ninguna todavía.')}
                <button class="m-boton m-boton-acento m-boton-ancho" onclick="openWriteNote()">+ nota de hoy.</button>
                <button class="m-boton m-boton-ancho" onclick="openNotaSuelta()">+ nota suelta.</button>
                ${lista.length ? '' : '<div class="m-vacio-grande"><b>un sitio para ti.</b>Cómo fue el día, una idea suelta, algo que no quieres olvidar. Una nota por día y las sueltas que quieras, sin formato y sin prisa.</div>'}
                ${lista.map((n, i) => {
                    const extracto = cartaCerrada(n) ? cartaTexto(n) : extractoNota(n.content);
                    const cab = !sueltas.length ? '' : i === 0 ? '<div class="m-bloque-cab"><div class="m-etiqueta">sueltas.</div></div>' : i === sueltas.length ? '<div class="m-bloque-cab"><div class="m-etiqueta">diarias.</div></div>' : '';
                    return `${cab}<div class="m-nota" onclick="openReadNote('${n.id}')">
                        <div class="m-fila-meta">${notaCuando(n)}</div>
                        <div class="m-nota-titulo">${n.title ? escapeHtml(n.title) : cartaCerrada(n) ? 'carta con llave.' : 'sin título.'}</div>
                        ${extracto ? `<div class="m-nota-texto">${escapeHtml(extracto)}</div>` : ''}
                    </div>`;
                }).join('')}`;
        }

        function renderMobileTravels() {
            if (window._openTripId && getTrip(window._openTripId)) {
                return `<div class="m-generico">${renderTravels()}</div>`;
            }
            const hoy = todayISO();
            const viajes = entries.filter(e => e.type === 'travel');
            const futuros = viajes.filter(t => !t.startDate || (t.endDate || t.startDate) >= hoy).sort((a, b) => (a.startDate || '9').localeCompare(b.startDate || '9'));
            const pasados = viajes.filter(t => t.startDate && (t.endDate || t.startDate) < hoy).sort((a, b) => b.startDate.localeCompare(a.startDate));
            const sig = futuros.find(t => t.startDate);
            const tarjeta = (t, grande) => {
                const st = tripStatus(t);
                const reservas = (t.transportes || []).length + (t.alojamientos || []).length;
                return `<div class="m-viaje ${grande ? 'm-viaje-grande' : ''}" onclick="openTripManager('${t.id}')">
                    <div class="m-etiqueta">${escapeHtml(st.label.toLowerCase())}.</div>
                    <div class="m-viaje-titulo">${escapeHtml(t.title || t.destination || 'viaje')}</div>
                    <div class="m-viaje-pie">
                        <div class="m-fila-meta">${t.startDate ? escapeHtml(formatTravelRange(t.startDate, t.endDate)) : 'sin fecha'}${reservas ? `, ${reservas} reserva${reservas === 1 ? '' : 's'}` : ''}</div>
                        ${grande && t.startDate > hoy ? `<div class="m-viaje-cuenta">${Math.round((new Date(t.startDate + 'T12:00:00') - new Date(hoy + 'T12:00:00')) / 86400000)}<small>días</small></div>` : ''}
                    </div>
                </div>`;
            };
            return `${renderMobileCabecera('viajes', sig ? `${escapeHtml((sig.destination || sig.title || '').split(',')[0].toLowerCase())}, ${eventCountdownLabel(sig.startDate).toLowerCase()}.` : `${viajes.length} viaje${viajes.length === 1 ? '' : 's'}.`)}
                <button class="m-boton m-boton-acento m-boton-ancho" onclick="openNewEntry('travel')">+ nuevo viaje.</button>
                ${futuros.map((t, i) => tarjeta(t, i === 0)).join('')}
                ${pasados.length ? `<div class="m-bloque-cab"><div class="m-etiqueta">hechos.</div></div>${pasados.map(t => tarjeta(t, false)).join('')}` : ''}
                ${!viajes.length ? '<div class="m-vacio">ningún viaje todavía.</div>' : ''}`;
        }

        const NAV_VIEW_LABELS = Object.fromEntries(NAV_SECTIONS.flatMap(s => s.items).map(i => [i.view, i.text]));

        // ============================================================
        //  PERFIL Y APARTADOS OPCIONALES (Ajustes → apartados.)
        //  Un apartado que no corresponde al perfil (Estudios para quien
        //  solo trabaja, Empleo para quien solo estudia) o un opcional sin
        //  activar desaparece del todo: menús, buscador, captura rápida,
        //  ayuda e inicio móvil. Sin elección guardada, el perfil es
        //  "ambos" y un opcional cuenta como activado solo si ya tiene datos.
        // ============================================================
        const PERFILES = [
            { id: 'estudiante', titulo: 'estudiante.', texto: 'Estudios a la vista; sin Empleo.' },
            { id: 'trabajador', titulo: 'trabajador.', texto: 'Empleo a la vista; sin Estudios ni exámenes.' },
            { id: 'ambos', titulo: 'ambas.', texto: 'Estudios y Empleo.' },
        ];
        // `porDefecto` decide si un opcional está activo mientras el usuario no
        // haya elegido: así las cuentas que ya lo usaban no lo pierden y las
        // nuevas empiezan con lo básico.
        // Estudios y Empleo también se encienden y apagan aquí; mientras no se
        // haya elegido, manda el perfil de la bienvenida.
        const APARTADOS_OPCIONALES = [
            { view: 'studies', titulo: 'estudios.', texto: 'Asignaturas, horario, exámenes y entregas.', porDefecto: () => apartadosConfig?.perfil !== 'trabajador' },
            { view: 'work', titulo: 'empleo.', texto: 'Tu trabajo actual, el historial, la agenda laboral y tu cv.', porDefecto: () => apartadosConfig?.perfil !== 'estudiante' },
            { view: 'estudiar', titulo: 'repaso.', texto: 'Pestaña de Estudios. Pomodoro, el día dividido en temas, el temario por asignaturas y tarjetas de repaso espaciado al estilo Anki.', porDefecto: () => (estudiar?.tarjetas || []).length > 0 },
            { view: 'universidad', titulo: 'carrera.', texto: 'Pestaña de Estudios. Tu carrera por cuatrimestres: créditos, media, fechas de exámenes y qué necesitas para aprobar.', porDefecto: () => false },
            { view: 'profesorado', titulo: 'profesorado.', texto: 'Si das clase: el cuadrante del curso con todas tus clases, y lo que no das en su día pasa a pendientes.', porDefecto: () => (profesorado?.clases || []).length > 0 },
            { view: 'compra', titulo: 'despensa.', texto: 'La lista de la compra por secciones del súper, tus compras con los tickets y lo que te cuesta cada cosa, y tus recetas.', porDefecto: () => (listaCompra?.listas || []).some(l => (l.items || []).length) },
            { view: 'actualizaciones', titulo: 'envíos.', texto: 'Tus pedidos por internet y por dónde van.', porDefecto: () => pedidos.length > 0 },
            { view: 'transporte', titulo: 'transporte.', texto: 'Tus paradas de bus de Zaragoza con los minutos que faltan para cada bus, en directo, y si llegas andando.', porDefecto: () => !!(servicios?.transporte?.favoritos || []).length },
            { view: 'projects', titulo: 'proyectos.', texto: 'Proyectos con fases, lista o tablero.', porDefecto: () => entries.some(e => e.type === 'project') },
            { view: 'links', titulo: 'enlaces.', texto: 'Webs y recursos guardados por carpetas.', porDefecto: () => links.length > 0 },
            { view: 'tags', titulo: 'etiquetas.', texto: 'Todo lo que lleva la misma etiqueta, junto.', porDefecto: () => entries.some(e => (e.tags || []).length) },
            { view: 'graph', titulo: 'conexiones.', texto: 'Cómo se relacionan tus viajes, personas, lugares y etiquetas.', porDefecto: () => entries.length >= 30 },
            { view: 'collectibles', titulo: 'coleccionables.', texto: 'Tu colección (cartas, videojuegos...) con su valor de mercado.', porDefecto: () => collectibles.length > 0 },
        ];

        function configApartados() {
            const c = apartadosConfig || {};
            const perfil = PERFILES.some(p => p.id === c.perfil) ? c.perfil : 'ambos';
            const opcionales = { ...(c.opcionales || {}) };
            APARTADOS_OPCIONALES.forEach(o => { if (opcionales[o.view] === undefined) opcionales[o.view] = o.porDefecto(); });
            return { perfil, opcionales, panorama: Array.isArray(c.panorama) ? c.panorama : null, barra: Array.isArray(c.barra) ? c.barra : null, menuCorto: c.menuCorto === true };
        }

        // Desde el rediseño del 11-12 todo apartado está disponible para todos: los que no se usan a diario esperan
        // en «más apartados.» de la barra lateral en vez de apagarse en Ajustes. `opcionales` se conserva por las
        // cuentas antiguas y la bienvenida, pero ya no esconde nada.
        function apartadoVisible() { return true; }

        // Estudios, Repaso (antes Estudiar) y Carrera (antes Universidad) son
        // pestañas de un mismo apartado: en los menús sale una sola entrada, que
        // lleva a la primera pestaña activa.
        const ESTUDIOS_GRUPO = ['studies', 'estudiar', 'universidad'];
        const ESTUDIOS_PESTANAS = [['studies', 'asignaturas.'], ['estudiar', 'repaso.'], ['universidad', 'carrera.']];
        function estudiosVistaInicial() { return ESTUDIOS_GRUPO.find(v => apartadoVisible(v)) || null; }
        function pestanasEstudios(activa) {
            const visibles = ESTUDIOS_PESTANAS.filter(([v]) => apartadoVisible(v));
            if (visibles.length < 2) return '';
            return `<div class="compra-listas estudios-pestanas" role="tablist">${visibles.map(([v, t]) => `<button class="profe-chip ${v === activa ? 'activa' : ''}" role="tab" aria-selected="${v === activa}" onclick="switchView('${v}')">${t}</button>`).join('')}</div>`;
        }

        function enMenu(view) {
            return view === 'estudiar' || view === 'universidad' ? false : view === 'studies' ? !!estudiosVistaInicial() : apartadoVisible(view);
        }

        function navSeccionesVisibles() {
            return NAV_SECTIONS.map(s => ({ ...s, items: s.items.filter(i => enMenu(i.view)) })).filter(s => s.items.length);
        }

        async function guardarConfigApartados(cambio) {
            apartadosConfig = { ...configApartados(), ...cambio };
            if (!apartadoVisible(currentView)) currentView = 'calendar';
            renderAllNavs();
            render();
            try { await saveData(); } catch (e) { console.error(e); showToast('No se pudo guardar en la nube', true); }
        }

        function elegirPerfil(id) { guardarConfigApartados({ perfil: id }); }

        function alternarOpcional(view) {
            const { opcionales } = configApartados();
            guardarConfigApartados({ opcionales: { ...opcionales, [view]: !opcionales[view] } });
        }

        // Apartados "de segundo nivel" dentro de cada sección — para poder
        // escribir p.ej. "asignaturas" en el buscador y llegar directo a
        // Estudios > Asignaturas, aunque el nombre no coincida con ninguna
        // sección de primer nivel. `anchor` hace scroll hasta ese bloque,
        // `setter`+`value` cambia una pestaña/modo interno (llama a
        // window[setter](value) tras cambiar de vista), `action` llama a una
        // función tras cambiar de vista (p.ej. abrir un modal).
        const NAV_SUBSECTIONS = [
            { view: 'friends', text: 'Gastos compartidos', setter: 'setSocialTab', value: 'gastos' },
            { view: 'friends', text: 'Amigos', setter: 'setSocialTab', value: 'amigos' },
            { view: 'friends', text: 'Eventos compartidos', setter: 'setSocialTab', value: 'eventos' },
            { view: 'studies', text: 'Asignaturas', anchor: 'studies-subjects-section' },
            { view: 'studies', text: 'Horario semanal', anchor: 'studies-schedule-section' },
            { view: 'studies', text: 'Notas rápidas', action: 'openQuickNotesList' },
            { view: 'culture', text: 'Libros', setter: 'setCultureTab', value: 'books' },
            { view: 'culture', text: 'Series', setter: 'setCultureTab', value: 'series' },
            { view: 'culture', text: 'Películas', setter: 'setCultureTab', value: 'movies' },
            { view: 'culture', text: 'Videojuegos', setter: 'setCultureTab', value: 'games' },
            { view: 'finances', text: 'Sueldo y aportaciones', anchor: 'finance-forecast-section' },
            { view: 'finances', text: 'Inversión', anchor: 'finance-investment-section' },
            { view: 'finances', text: 'Patrimonio operativo', anchor: 'finance-networth-section' },
            { view: 'finances', text: 'Cuentas', anchor: 'finance-accounts-section' },
            { view: 'travels', text: 'Viajes', setter: 'setTravelPlacesTab', value: 'travels' },
            { view: 'travels', text: 'Lugares', setter: 'setTravelPlacesTab', value: 'places' },
            { view: 'calendar', text: 'Vista Día', setter: 'setCalView', value: 'day' },
            { view: 'calendar', text: 'Vista Semana', setter: 'setCalView', value: 'week' },
            { view: 'calendar', text: 'Vista Mes', setter: 'setCalView', value: 'month' },
            { view: 'settings', text: 'Datos de la cuenta (exportar/importar)', anchor: 'settings-account-section' },
            { view: 'settings', text: 'Apariencia', anchor: 'settings-appearance-section' },
            { view: 'settings', text: 'Guía de Bitácora', action: 'openGuia' },
            { view: 'settings', text: 'Papelera', action: 'openPapelera' },
            { view: 'settings', text: 'Traer tareas de Todoist o TickTick', action: 'openVengoDe' },
            { view: 'settings', text: 'Modo desarrollador', anchor: 'settings-advanced-section' },
            { view: 'settings', text: 'Cerrar sesión en todos los dispositivos', anchor: 'settings-danger-section' },
            { view: 'friends', text: 'Tu perfil y foto', anchor: 'friends-name-section' },
            { view: 'friends', text: 'Mis amigos', anchor: 'friends-list-section' },
            { view: 'friends', text: 'Tu código de amigo', anchor: 'friends-code-section' },
            { view: 'home', text: 'Mis tareas', anchor: 'summary-mytasks-section' },
            { view: 'home', text: 'Revisión semanal', anchor: 'summary-review-section' },
            { view: 'home', text: 'Esta semana', anchor: 'summary-week-section' },
            { view: 'home', text: 'Actividad reciente', anchor: 'summary-activity-section' },
            { view: 'home', text: 'Estadísticas históricas', anchor: 'summary-stats-section' },
            { view: 'home', text: 'Copia de seguridad', anchor: 'summary-backup-section' },
        ];

        const CREATE_PALETTE_ITEMS = [
            { type: 'book', text: 'Libro' },
            { type: 'movie', text: 'Película' },
            { type: 'series', text: 'Serie' },
            { type: 'game', text: 'Videojuego' },
            { type: 'travel', text: 'Viaje' },
            { type: 'work', text: 'Empleo' },
            { type: 'project', text: 'Proyecto' },
            { type: 'event', text: 'Evento' },
            { type: 'place', text: 'Lugar' },
            { type: 'goal', text: 'Objetivo' },
            { type: 'birthday', text: 'Cumpleaños' },
        ];

        // Comandos del buscador "¿dónde quieres ir?": se activan escribiendo
        // "/" y se irán ampliando con el tiempo.
        const PALETTE_COMMANDS = [
            { cmd: 'admin', text: '/admin' },
            { cmd: 'año', text: '/año' },
            { cmd: 'tema', text: '/tema' },
            { cmd: 'backup', text: '/backup' },
            { cmd: 'exportar', text: '/exportar' },
        ];

        // ============================================================
        //  FILTRO POR MES ("películas septiembre" en el buscador)
        // ============================================================
        const MONTH_QUERY_NAMES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
        const ENTRY_TYPE_QUERY_WORDS = {
            book: ['libro', 'libros'],
            movie: ['pelicula', 'peliculas'],
            series: ['serie', 'series'],
            event: ['evento', 'eventos']
        };
        const ENTRY_TYPE_LABEL_PLURAL = { book: 'Libros', movie: 'Películas', series: 'Series', event: 'Eventos' };
        const EVENT_TYPE_LABELS = { social: 'Social', teatro: 'Teatro', cine: 'Cine', concierto: 'Concierto', deportes: 'Deportes', futbol: 'Fútbol', baloncesto: 'Baloncesto', f1: 'F1', motogp: 'Moto GP', estudios: 'Estudios', trabajo: 'Trabajo', salud: 'Salud', hogar: 'Hogar', viajes: 'Viajes', otro: 'Otro' };
        // Deportes es una categoría con subcategorías. El evento guarda la
        // subcategoría en eventType (futbol, f1...) igual que antes, así los
        // eventos ya existentes no necesitan migrarse; 'deportes' a secas
        // es un evento deportivo sin especificar.
        const EVENT_DEPORTES = ['futbol', 'baloncesto', 'f1', 'motogp'];
        const EVENT_CATEGORIAS = ['social', 'teatro', 'cine', 'concierto', 'deportes', 'estudios', 'trabajo', 'salud', 'hogar', 'viajes', 'otro'];

        function eventCategoria(tipo) {
            return EVENT_DEPORTES.includes(tipo) ? 'deportes' : (EVENT_TYPE_LABELS[tipo] ? tipo : 'otro');
        }

        function eventCoincideFiltro(e, filtro) {
            return filtro === 'all' || e.eventType === filtro || (filtro === 'deportes' && eventCategoria(e.eventType) === 'deportes');
        }
        // Iconos sólidos (misma familia TARJETA BITACORA) para el chip a la
        // izquierda de cada tarjeta de evento — uno por tipo, más un
        // genérico de reserva. "Deporte" se divide en cuatro disciplinas
        // propias en vez de un único icono genérico.
        const EVENT_TYPE_ICONS = {
            social: '<svg viewBox="0 0 1311 1200" fill-rule="evenodd" fill="currentColor"><path d="M 990.61,245.78 c 0.14,0.73 -0.15,1.15 -0.87,1.26 c -1.88,-0.35 -1.6,-1.51 -1.45,0.8 c 2.09,4.32 4.36,8.55 6.83,12.68 c 1.08,0.59 1.4,-0.48 2.21,0.7 c -0.44,2 -0.47,4.01 -0.08,6.01 c 1.81,0.95 2.82,0.43 3.02,-1.58 c 0.2,-0.35 0.48,-0.58 0.86,-0.71 c 7.23,22.64 3.2,37.06 -5.88,57.6 c -3.45,17.85 24.14,17.13 35.06,21.85 c 87.08,24.74 147.14,100.98 154.83,190.59 c -1.33,0.34 -1.08,1.75 -1.6,2.7 c -1.21,-0.96 -0.23,-5.6 -0.63,-7.14 c -0.29,-1.56 -0.58,-1.58 -0.88,-0.07 c -0.38,4.62 -0.74,9.23 -1.1,13.85 c 0.48,6.71 0.86,13.43 1.15,20.16 c -0.94,6.01 -1.97,12.01 -3.09,17.99 c 0.06,1.29 0.13,2.57 0.23,3.86 c 0.51,0.67 1.02,0.66 1.54,-0.02 c 0.83,-3.99 1.41,-8 1.73,-12.03 c 0.07,1.18 0.56,2.09 1.48,2.75 c -3.85,31.82 -17.56,79.25 -42.52,100.85 c -4.9,3.59 -10.12,4.16 -15.66,1.72 c 0.55,-0.48 1.04,-1.02 1.45,-1.63 c -6.13,-8.95 -4.42,-17.59 -2.3,-27.42 c -0.02,-0.92 0.47,-2.52 -0.43,-3.16 c -0.91,1.07 -0.84,1.82 -2.27,0.69 c 13.31,-45.49 8.52,-109.27 -31.56,-140.4 c -4.67,-3.18 -9.9,-2.54 -11.11,3.6 c -10.94,103.59 -61.12,186.52 -142.64,249.97 c -62.25,48.52 -131.92,87.8 -197.46,131.7 c -31.19,21.4 -61.99,43.33 -92.39,65.82 c -17.82,12.78 -36.23,25.38 -56.02,34.93 c -19.48,10.19 -32.98,-7.66 -18.55,-23.67 c 19.2,-22.64 41.63,-43.37 63.13,-63.82 c 35.77,-32.95 71.78,-65.63 108.04,-98.03 c 13.51,-12.42 25.14,-26.82 38.78,-39.22 c 28.81,-26.35 59.5,-50.5 88.93,-76.13 c 6.37,-4.64 9.63,-15.1 -1.38,-15.35 c -16.43,0.88 -34.73,7.59 -50.34,12.8 c -54.64,20.11 -103.53,48.19 -153.6,77.38 c -11.72,6.57 -30.27,13.66 -35.67,-4.35 c -2.34,-13.82 10.62,-29.49 17.92,-40.31 c 60.82,-78.53 153.5,-108.56 239.62,-149.64 c 25.5,-12.65 59.64,-33.65 62.78,-64.86 c 0.59,-33.78 -37.03,-45.22 -64.72,-44.99 c -38.5,-0.46 -76.46,11.19 -113.52,20.39 c -69.22,19.07 -138.63,36.63 -208.99,51.01 c -43.4,9.32 -87.98,16.38 -130.98,27.11 c -39.11,9.47 -89.41,38.62 -110.86,73.25 c -10.62,17.85 0.42,25.74 17.85,25.61 c 31.9,0.68 67.33,-0.58 98.46,6.74 c 33.76,8.57 56.26,37.26 45.75,72.71 c -21.27,66.33 -91.28,124.24 -146.04,163.98 c -9.51,5.95 -23.39,17.6 -34.97,17.23 c -14.33,-1.01 -17.22,-16.07 -8.32,-25.66 c 26.28,-28.45 50.43,-58.61 72.44,-90.49 c 9.92,-14.17 32.45,-46.8 11.19,-59.92 c -26.26,-11.68 -70.48,4.81 -95.07,16.88 c -84.91,41 -128.52,131.83 -171.04,211.04 c -5.99,9.8 -13.17,23.92 -25.4,26.61 c -13.76,2.48 -18.06,-10.6 -19.26,-21.54 c -4.21,-37.95 2.58,-75.15 12.18,-111.76 c 30.62,-109.26 73.63,-226.85 149.6,-313.18 c 32.62,-37.05 72.75,-69.56 120.31,-84.82 c 9.4,-3.5 0.69,-12.74 -0.75,-18.72 c -20.3,-60.92 56.28,-107.33 103.08,-66.22 c 37.81,34.71 11.36,86.57 -33.97,95.62 c -5.42,2.25 -19.81,-1.54 -21.92,5.07 c -1.28,7.98 8.14,8.41 13.73,8.61 c 74.07,-0.46 152.32,-6.59 224.85,-22.3 c 100.59,-23.22 197.39,-64.61 292.32,-104.5 c 5.56,-3.13 19.28,-6.13 21.05,-12.93 c 0.46,-3.9 -1.28,-6.01 -5.21,-6.33 c -57.11,5.79 -93.06,-56.75 -57.61,-102.54 c 28.32,-34.6 78.06,-33.31 105.71,1.32 Z M 1186.82,556.02 c 0.04,-7.83 0.11,-15.67 0.21,-23.5 c -0.08,-0.81 0.08,-1.55 0.48,-2.22 c 0.48,1.28 0.72,2.63 0.73,4.05 c 2.12,3.31 0.9,6.52 0.86,10.14 c 0.1,6 0.16,12.01 0.18,18.03 c -0.58,2.06 -1.15,4.12 -1.72,6.18 c -0.45,-0.64 -0.65,-1.36 -0.6,-2.16 c -0.03,-3.51 -0.07,-7.01 -0.14,-10.52 Z"/></svg>',
            teatro: '<svg viewBox="0 0 100 100" fill="currentColor"><path d="M10 92V55a40 40 0 0 1 80 0v37z"/></svg>',
            cine: '<svg viewBox="0 0 100 100" fill="currentColor" fill-rule="evenodd"><path d="M8 26a18 18 0 0 1 18-18h48a18 18 0 0 1 18 18v48a18 18 0 0 1-18 18H26A18 18 0 0 1 8 74zM40 32l28 18-28 18z"/></svg>',
            concierto: '<svg viewBox="0 0 100 100" fill="currentColor"><circle cx="28" cy="76" r="16"/><rect x="40" y="15" width="9" height="61"/><path d="M40 15l38-11v20l-38 11z"/></svg>',
            futbol: '<svg viewBox="-55 -55 477 472"><g transform="translate(0,362) scale(0.1,-0.1)" fill="currentColor" stroke="none"><path d="M2217 3322 c310 -77 554 -218 772 -448 200 -211 344 -494 397 -779 27\n-149 30 -386 5 -537 -105 -638 -567 -1138 -1201 -1298 -172 -43 -435 -54 -615\n-25 -739 119 -1289 723 -1320 1450 l-4 110 14 -80 c39 -220 37 -214 133 -307\n48 -45 147 -132 219 -192 125 -103 133 -112 133 -145 0 -60 29 -217 50 -273\n33 -88 73 -138 152 -191 145 -96 366 -188 525 -218 57 -10 65 -10 108 11 56\n27 131 84 206 157 l55 54 119 4 c134 5 229 16 398 47 64 11 120 18 123 15 4\n-3 2 -37 -4 -74 -5 -37 -8 -70 -6 -72 8 -9 173 99 258 170 145 120 255 251\n349 414 49 85 113 232 105 240 -3 3 -85 -40 -183 -95 -98 -55 -179 -100 -180\n-100 -1 0 -41 92 -90 204 l-88 205 61 148 c119 292 204 488 213 498 8 7 197\n-48 318 -93 17 -6 11 31 -25 156 -64 219 -183 429 -345 606 -54 59 -196 186\n-209 186 -3 0 -3 -26 1 -57 9 -73 11 -241 3 -280 -6 -29 -7 -29 -52 -22 -105\n17 -424 2 -532 -26 -23 -6 -33 3 -95 86 -38 51 -127 152 -198 226 -114 117\n-128 135 -116 149 21 26 155 113 254 166 104 56 102 56 292 10z m-1294 -403\nc107 -72 104 -61 36 -142 -98 -117 -171 -247 -229 -411 l-29 -79 -144 -57\nc-80 -31 -161 -67 -182 -78 -20 -12 -38 -22 -41 -22 -20 0 28 209 70 303 42\n96 119 216 204 318 91 110 217 223 238 215 8 -3 42 -24 77 -47z m943 -967 c43\n-70 124 -201 181 -290 57 -90 103 -168 103 -174 0 -6 -26 -40 -58 -77 -63 -71\n-315 -378 -347 -423 -11 -15 -25 -28 -32 -28 -6 0 -80 32 -165 71 -84 39 -218\n100 -298 136 -80 35 -149 68 -153 72 -20 19 -2 423 27 625 l11 79 115 24 c63\n13 207 45 320 71 113 27 208 47 212 45 4 -2 42 -61 84 -131z"/></g></svg>',
            baloncesto: '<svg viewBox="0 0 100 100" fill="currentColor" fill-rule="evenodd"><path d="M50 4a46 46 0 1 0 0 92 46 46 0 0 0 0-92zM46 6h8v88h-8zM13 30c9 6 16 15 16 20s-7 14-16 20l-5-7c7-5 12-11 12-13s-5-8-12-13z M87 30c-9 6-16 15-16 20s7 14 16 20l5-7c-7-5-12-11-12-13s5-8 12-13z"/></svg>',
            f1: '<svg viewBox="0 0 100 100" fill="currentColor"><text x="50" y="66" text-anchor="middle" font-size="54" font-weight="800" font-family="Poppins, sans-serif">F1</text></svg>',
            motogp: '<svg viewBox="0 0 100 100" fill="currentColor"><circle cx="22" cy="74" r="13"/><circle cx="78" cy="74" r="13"/><circle cx="60" cy="28" r="8"/><path d="M18 74l16-20h14l10-14c3-4 9-5 12-1l-7 9 9 11h10l6 15H70l-8-13H42z"/></svg>',
            deportes: '<svg viewBox="0 0 100 100" fill="currentColor" fill-rule="evenodd"><path d="M28 8h44v12h18v10c0 15-11 26-25 28-3 7-8 11-11 12v12h14v10H32V82h14V70c-3-1-8-5-11-12-14-2-25-13-25-28V20h18zM20 30c0 8 6 15 13 17-3-5-5-11-5-17zm60 0h-8c0 6-2 12-5 17 7-2 13-9 13-17z"/></svg>',
            estudios: '<svg viewBox="0 0 341 337" fill="currentColor"><circle cx="166.5" cy="77" r="39"/><path d="M49 117C91 117 131 132 166 162C201 132 241 117 283 117L283 259C240 259 201 275 188 287C179 295 172 301 166 305C160 301 153 295 144 287C131 275 92 259 49 259Z"/></svg>',
            hogar: '<svg viewBox="0 0 100 100" fill="currentColor"><path d="M17 84.8V48.5L50 15.5l33 33v36.3H66.5V65.7L41.4 40.6v44.2z"/></svg>',
            // Trabajo (sobre) y salud (pastilla): trazados de los dibujos del usuario.
            trabajo: '<svg viewBox="0 0 100 100" fill="currentColor" fill-rule="evenodd"><path d="M9.3 22.9Q9.0 23.2 7.7 25.7Q6.4 28.3 5.4 31.8Q4.4 35.3 4.2 37.3Q4.0 39.4 4.1 51.1Q4.1 62.8 4.7 65.7Q5.2 68.5 6.4 71.6Q7.7 74.7 9.8 77.6Q11.9 80.6 14.5 82.9Q17.0 85.2 20.7 87.1Q24.4 89.0 26.1 89.5Q27.8 90.1 31.2 90.5Q34.5 90.9 50.0 90.9Q65.5 90.9 68.8 90.5Q72.2 90.1 74.2 89.4Q76.2 88.8 78.8 87.5Q81.3 86.3 83.3 84.9Q85.2 83.4 86.7 82.0Q88.2 80.5 89.6 78.7Q91.0 76.8 91.8 75.5Q92.6 74.2 93.6 71.7Q94.6 69.2 95.2 66.0Q95.9 62.7 95.9 51.1Q96.0 39.4 95.8 37.4Q95.6 35.4 95.2 33.3Q94.7 31.2 93.7 28.7Q92.7 26.3 91.7 24.6Q90.8 22.9 90.1 22.9Q89.5 22.8 78.8 33.5Q68.2 44.3 66.3 45.8Q64.5 47.3 61.0 49.1Q57.4 50.8 54.6 51.3Q51.8 51.8 50.0 51.8Q48.2 51.8 45.7 51.4Q43.3 51.0 41.8 50.5Q40.2 49.9 37.8 48.6Q35.4 47.2 33.6 45.7Q31.8 44.3 21.2 33.6Q10.6 22.9 10.2 22.8Q9.7 22.7 9.3 22.9ZM18.2 14.2Q17.5 14.9 17.7 15.4Q17.9 15.8 28.5 26.4Q39.2 37.0 41.2 38.5Q43.2 39.9 45.4 40.6Q47.6 41.4 50.2 41.4Q52.9 41.3 54.5 40.8Q56.1 40.2 57.3 39.5Q58.6 38.8 61.1 36.6Q63.7 34.3 73.1 24.8Q82.5 15.2 82.4 15.0Q82.4 14.7 81.7 14.1Q81.1 13.6 78.4 12.3Q75.6 11.0 73.8 10.5Q72.0 9.9 68.5 9.5Q65.0 9.1 50.0 9.1Q35.0 9.1 33.2 9.3Q31.4 9.4 27.9 10.2Q24.4 11.0 21.6 12.3Q18.9 13.6 18.2 14.2Z"/></svg>',
            salud: '<svg viewBox="0 0 100 100" fill="currentColor" fill-rule="evenodd"><path transform="translate(50 50) scale(.82) translate(-50 -50)" d="M88.0 12.7Q84.2 8.6 81.8 7.3Q79.3 5.9 75.7 4.9Q72.2 4.0 68.6 4.1Q65.0 4.2 61.4 5.4Q57.8 6.5 54.5 8.7Q51.3 11.0 31.7 30.4Q12.2 49.8 10.3 52.1Q8.4 54.4 7.2 56.9Q5.9 59.3 4.9 63.0Q4.0 66.7 4.0 68.9Q4.0 71.1 4.9 75.2Q5.9 79.3 7.0 81.4Q8.0 83.6 9.9 85.9Q11.8 88.2 14.3 90.1Q16.9 92.0 19.2 93.2Q21.5 94.3 24.4 95.1Q27.2 95.8 30.9 95.8Q34.6 95.8 38.3 94.6Q42.0 93.5 45.9 90.7Q49.8 88.0 69.1 68.7Q88.4 49.4 89.9 47.6Q91.4 45.8 92.6 43.5Q93.9 41.1 94.8 38.0Q95.8 34.8 95.9 31.7Q96.0 28.7 95.1 24.9Q94.1 21.1 92.9 18.9Q91.8 16.7 88.0 12.7ZM81.7 18.2Q84.8 21.3 86.1 25.0Q87.3 28.7 87.2 31.1Q87.1 33.5 86.4 35.9Q85.7 38.2 83.7 40.9Q81.7 43.7 74.7 50.5Q67.7 57.4 66.6 57.6Q65.4 57.8 56.4 48.8Q47.5 39.9 46.6 39.6Q45.8 39.2 45.0 39.6Q44.3 39.9 29.5 54.7Q14.8 69.6 13.9 69.3Q13.1 69.0 13.6 65.6Q14.1 62.2 15.9 59.6Q17.7 57.0 36.9 37.9Q56.1 18.8 58.4 17.0Q60.8 15.2 63.8 14.0Q66.9 12.9 69.8 13.0Q72.8 13.1 75.6 14.1Q78.5 15.2 81.7 18.2Z"/></svg>',
            viajes: '<svg viewBox="0 0 100 100" fill="currentColor"><path d="M10 54L36 12l15 22 14-22 25 42z"/><path d="M12 80c6-12 12-14 19-14 11 0 12 16 19 16s9-16 19-16c7 0 13 3 19 14" fill="none" stroke="currentColor" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/></svg>',
            otro: '<svg viewBox="0 0 100 100" fill="currentColor"><circle cx="50" cy="50" r="23"/></svg>'
        };
        // Icono de la tarjeta "Próximo evento · hoy" — signo de exclamación
        // grueso y ligeramente inclinado, misma familia TARJETA BITACORA.
        const EVENT_HERO_ICON_ALERT = '<svg viewBox="0 0 100 100" fill="currentColor"><path d="M46 4 L70 10 L58 62 L40 58 Z"/><path d="M30 74 L52 79 L46 96 L26 91 Z"/></svg>';
        let eventsTypeFilter = 'all';
        let eventsSearchQuery = '';
        let eventsShowPast = false;
        let entryMonthFilter = null;

        function stripAccents(s) {
            return s.normalize('NFD').split('').filter(function(ch){var c=ch.charCodeAt(0);return !(c>=768&&c<=879);}).join('');
        }

        // Reconoce "<tipo> <mes>" (en cualquier orden) escrito en el
        // buscador, p.ej. "peliculas septiembre" o "septiembre eventos".
        function parseMonthQuery(q) {
            const words = stripAccents(q.trim().toLowerCase()).split(/\s+/);
            if (words.length < 2) return null;
            let type = null;
            for (const [t, list] of Object.entries(ENTRY_TYPE_QUERY_WORDS)) {
                if (list.some(w => words.includes(w))) { type = t; break; }
            }
            if (!type) return null;
            const monthIdx = MONTH_QUERY_NAMES.findIndex(m => words.includes(m));
            if (monthIdx === -1) return null;
            return { type, month: monthIdx + 1, monthLabel: MONTH_QUERY_NAMES[monthIdx] };
        }

        // Reconoce "<día> <mes>" en el buscador (p.ej. "14 septiembre") para
        // saltar directamente a esa fecha en el calendario, vista por día.
        function parseDayMonthQuery(q) {
            const words = stripAccents(q.trim().toLowerCase()).split(/\s+/);
            if (words.length < 2) return null;
            let day = null;
            for (const w of words) {
                if (/^\d{1,2}$/.test(w)) { const n = parseInt(w, 10); if (n >= 1 && n <= 31) { day = n; break; } }
            }
            if (day === null) return null;
            const monthIdx = MONTH_QUERY_NAMES.findIndex(m => words.includes(m));
            if (monthIdx === -1) return null;
            const year = new Date().getFullYear();
            const date = `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            return { day, month: monthIdx + 1, monthLabel: MONTH_QUERY_NAMES[monthIdx], date };
        }

        // Reconoce "hoy", "ayer" y "mañana" sueltos en el buscador.
        function parseRelativeDayQuery(q) {
            const word = stripAccents(q.trim().toLowerCase());
            const offsets = { hoy: 0, ayer: -1, manana: 1 };
            if (!(word in offsets)) return null;
            const d = new Date();
            d.setDate(d.getDate() + offsets[word]);
            const label = { hoy: 'Hoy', ayer: 'Ayer', manana: 'Mañana' }[word];
            return { label, date: isoLocal(d) };
        }

        function goToCalendarDate(dateStr) {
            switchView('calendar');
            calViewMode = 'day';
            selectCalDate(dateStr);
        }

        function applyEntryMonthFilter(type, month, monthLabel) {
            entryMonthFilter = { type, month, monthLabel };
            if (type === 'event') { switchView('events'); return; }
            switchView('culture');
            setCultureTab(type === 'book' ? 'books' : type === 'series' ? 'series' : 'movies');
        }

        function clearEntryMonthFilter() { entryMonthFilter = null; render(); }

        // Filtra por mes (cualquier año) si el filtro activo es de ese tipo,
        // y en tal caso añade el aviso con el enlace para quitarlo.
        function applyMonthFilterTo(type, items) {
            if (!entryMonthFilter || entryMonthFilter.type !== type) return { items, banner: '' };
            const filtered = items.filter(e => e.date && Number(e.date.slice(5, 7)) === entryMonthFilter.month);
            const banner = `<div class="month-filter-banner">Mostrando ${ENTRY_TYPE_LABEL_PLURAL[type].toLowerCase()} de <strong>${escapeHtml(entryMonthFilter.monthLabel)}</strong> (todos los años), <a href="javascript:void(0)" onclick="clearEntryMonthFilter()">Quitar filtro</a></div>`;
            return { items: filtered, banner };
        }

        // Apartados ocultos a mano (clic derecho → Ocultar): preferencia de
        // pantalla, no datos — se guarda en este dispositivo, no en la nube.
        let bitacoraHiddenSections = [];
        try { bitacoraHiddenSections = JSON.parse(localStorage.getItem('bitacora_hidden_sections') || '[]'); } catch (e) { bitacoraHiddenSections = []; }
        function saveHiddenSections() {
            try { localStorage.setItem('bitacora_hidden_sections', JSON.stringify(bitacoraHiddenSections)); } catch (e) {}
        }
        function isSectionHidden(view) { return bitacoraHiddenSections.includes(view); }
        function hideSection(view) {
            if (!bitacoraHiddenSections.includes(view)) bitacoraHiddenSections.push(view);
            saveHiddenSections();
            closeNavContextMenu();
            renderAllNavs();
        }
        function showSection(view) {
            bitacoraHiddenSections = bitacoraHiddenSections.filter(v => v !== view);
            saveHiddenSections();
            closeNavContextMenu();
            renderAllNavs();
        }

        function closeNavContextMenu() {
            document.getElementById('nav-context-menu')?.remove();
        }

        function openNavContextMenu(event, view) {
            event.preventDefault();
            event.stopPropagation();
            closeNavContextMenu();
            const label = NAV_VIEW_LABELS[view] || view;
            const menu = document.createElement('div');
            menu.id = 'nav-context-menu';
            menu.className = 'nav-context-menu';
            const enBarra = !!event.target.closest?.('#sidebar');
            if (enBarra && (view === 'calendar' || !barraApartados().includes(view))) return;
            menu.innerHTML = enBarra
                ? `<button onclick="closeNavContextMenu(); barraMover('${view}', ${!barraPrincipales().includes(view)})">${barraPrincipales().includes(view) ? 'llevar a más apartados.' : 'subir a la barra.'}</button>`
                : `<button onclick="hideSection('${view}')">Ocultar «${escapeHtml(label)}»</button>`;
            document.body.appendChild(menu);
            const x = Math.min(event.clientX, window.innerWidth - menu.offsetWidth - 8);
            const y = Math.min(event.clientY, window.innerHeight - menu.offsetHeight - 8);
            menu.style.left = Math.max(8, x) + 'px';
            menu.style.top = Math.max(8, y) + 'px';
            menu.style.transformOrigin = `${event.clientX - Math.max(8, x)}px ${event.clientY - Math.max(8, y)}px`;
            setTimeout(() => document.addEventListener('click', closeNavContextMenu, { once: true }), 0);
        }

        function toggleHiddenDrawer(el) {
            el.parentElement.classList.toggle('open');
        }

        function renderNavButtons(sections, mobile) {
            return sections.map(sec => `<span class="nav-label">${escapeHtml(sec.label)}</span>` +
                sec.items.filter(i => !isSectionHidden(i.view) && enMenu(i.view)).map(i => mobile
                    ? `<button onclick="switchView('${i.view}')" oncontextmenu="openNavContextMenu(event,'${i.view}')" data-view="${i.view}">${escapeHtml(i.text)}${i.view === 'bandeja' && bandejaPendiente.length ? ` <span class="nav-bandeja-badge">(${bandejaPendiente.length})</span>` : ''}</button>`
                    : `<button onclick="switchView('${i.view}')" oncontextmenu="openNavContextMenu(event,'${i.view}')" data-view="${i.view}"><span class="nav-text">${escapeHtml(i.text)}</span>${i.view === 'bandeja' && bandejaPendiente.length ? `<span class="nav-bandeja-badge">(${bandejaPendiente.length})</span>` : ''}</button>`
                ).join('')
            ).join('');
        }

        // Los apartados ocultos no desaparecen del todo: quedan aquí, en un
        // desplegable al final de la barra, para poder recuperarlos.
        function renderHiddenSectionsDrawer(mobile) {
            const items = bitacoraHiddenSections
                .map(view => ({ view, label: NAV_VIEW_LABELS[view] }))
                .filter(x => x.label && enMenu(x.view));
            if (!items.length) return '';
            return `
                <div class="nav-hidden-drawer">
                    <button class="nav-hidden-toggle" onclick="toggleHiddenDrawer(this)">
                        <span class="nav-text">Apartados ocultos (${items.length})</span>
                        <span class="nav-hidden-arrow"><i class='ico ico-der' aria-hidden=true></i></span>
                    </button>
                    <div class="nav-hidden-list">
                        ${items.map((x, i) => `
                            <div class="nav-hidden-item" style="--i:${i}">
                                <button onclick="switchView('${x.view}')">${escapeHtml(x.label)}</button>
                                <button class="nav-hidden-restore" title="Mostrar de nuevo" onclick="event.stopPropagation();showSection('${x.view}')">↺</button>
                            </div>
                        `).join('')}
                    </div>
                </div>`;
        }

        // ============================================================
        //  BARRA LATERAL DEL ESCRITORIO (rediseño del 11-12)
        //  Arriba, los apartados que sirven a todo el mundo; el resto espera en «más apartados.», un desplegable
        //  donde cada uno lleva un «+» que lo sube. La lista de arriba se guarda en apartadosConfig.barra
        //  (sincronizado); null = la de serie según el perfil. En el móvil la usa solo el menú corto.
        // ============================================================
        const BARRA_SISTEMA = ['avisos', 'bandeja', 'suggestions', 'settings'];
        let barraMasAbierto = false;

        function barraPrincipalesPorDefecto() {
            const perfil = configApartados().perfil;
            return ['calendar', 'home', 'planner', 'habits', 'notes', 'events', 'finances',
                ...(perfil !== 'trabajador' ? ['studies'] : []), ...(perfil !== 'estudiante' ? ['work'] : [])];
        }
        function barraApartados() {
            return [...new Set(NAV_SECTIONS.flatMap(s => s.items).map(i => i.view))].filter(v => !BARRA_SISTEMA.includes(v) && enMenu(v));
        }
        // Siempre en el orden de serie (el de NAV_SECTIONS): lo que se baja y se vuelve a subir regresa a su sitio,
        // no al final (11-12, a petición de Alejandro). apartadosConfig.barra solo dice cuáles van arriba.
        function barraPrincipales() {
            const arriba = new Set(['calendar', ...(configApartados().barra || barraPrincipalesPorDefecto())]);
            return barraApartados().filter(v => arriba.has(v));
        }
        function barraGrupos(vistas) {
            const dentro = new Set(vistas);
            return NAV_SECTIONS.filter(s => s.label !== 'Sistema')
                .map(s => ({ nombre: s.label.toLowerCase(), vistas: [...new Set(s.items.map(i => i.view))].filter(v => dentro.has(v)) }))
                .filter(g => g.vistas.length);
        }

        // Al subir o bajar uno, la fila sale de donde estaba y vuela a su sitio nuevo (FLIP), así se ve adónde ha ido.
        function barraMover(view, subir) {
            const antes = document.querySelector(`#sidebar .nav-fila[data-fila="${view}"]`)?.getBoundingClientRect();
            const actuales = barraPrincipales();
            const barra = subir ? [...actuales, view] : actuales.filter(v => v !== view);
            apartadosConfig = { ...configApartados(), barra };
            renderAllNavs();
            const fila = document.querySelector(`#sidebar .nav-fila[data-fila="${view}"]`);
            if (antes && fila && !vtReducido()) {
                const ahora = fila.getBoundingClientRect();
                fila.animate([
                    { transform: `translateY(${antes.top - ahora.top}px)`, opacity: .4 },
                    { transform: 'none', opacity: 1 },
                ], { duration: 420, easing: 'cubic-bezier(.2, .9, .25, 1)' });
                fila.classList.add('recien-movida');
                setTimeout(() => fila.classList.remove('recien-movida'), 900);
            }
            saveData().catch(e => { console.error(e); showToast('No se pudo guardar en la nube', true); });
        }

        function barraAlternarMas() {
            barraMasAbierto = !barraMasAbierto;
            const caja = document.querySelector('#sidebar .nav-mas');
            if (!caja) return;
            caja.classList.toggle('abierto', barraMasAbierto);
            caja.querySelector('.nav-mas-toggle')?.setAttribute('aria-expanded', barraMasAbierto);
            caja.querySelector('.nav-mas-lista')?.toggleAttribute('inert', !barraMasAbierto);
            requestAnimationFrame(barraColocarIndicador);
        }

        const NAV_ICONOS = {
            calendar: '<path fill-rule="evenodd" stroke="currentColor" stroke-width="7" stroke-linejoin="round" d="M10 18Q21.0 19.1 26 18Q30.1 12.7 30 4Q34.6 12.7 36 18Q49.0 19.1 62 18Q63.5 12.7 68 4Q68.0 12.7 72 18Q78.0 18.2 90 16Q85.2 50.7 88 90Q49.9 83.3 12 88Q14.7 50.7 10 18ZM54 64a10 10 0 1 0 20 0a10 10 0 1 0 -20 0Z"/>',
            home: '<path fill-rule="evenodd" stroke="currentColor" stroke-width="7" stroke-linejoin="round" d="M8 8Q26.0 11.7 44 10Q40.3 26.8 42 44Q26.0 40.3 10 42Q11.7 25.2 8 8ZM56 10Q74.0 11.7 92 8Q88.3 25.2 90 42Q74.0 40.3 58 44Q59.7 26.8 56 10ZM10 58Q26.0 59.7 42 56Q40.3 74.0 44 92Q26.0 88.3 8 90Q11.7 74.0 10 58ZM58 56Q74.0 59.7 90 58Q88.3 74.8 92 92Q74.0 88.3 56 90Q59.7 73.2 58 56Z"/>',
            planner: '<path fill-rule="evenodd" stroke="currentColor" stroke-width="7" stroke-linejoin="round" d="M6 18Q22.5 13.0 50 10Q77.5 13.0 94 18Q77.5 23.0 50 26Q22.5 23.0 6 18ZM6 50Q17.1 45.0 36 42Q55.9 45.0 68 50Q55.9 55.0 36 58Q17.1 55.0 6 50ZM6 82Q19.4 77.0 42 74Q65.6 77.0 80 82Q65.6 87.0 42 90Q19.4 87.0 6 82Z"/>',
            habits: '<path fill-rule="evenodd" stroke="currentColor" stroke-width="7" stroke-linejoin="round" d="M58.0 4.7Q60.4 27.0 65.0 44.5Q72.7 60.9 85.2 79.6Q64.6 70.5 47.2 65.8Q29.2 64.2 6.8 65.7Q24.9 52.4 37.7 39.7Q48.1 24.9 58.0 4.7ZM41 52a9 9 0 1 0 18 0a9 9 0 1 0 -18 0Z"/>',
            notes: '<path fill-rule="evenodd" stroke="currentColor" stroke-width="7" stroke-linejoin="round" d="M10 92Q14.7 73.0 26 50Q60.6 24.8 92 6Q76.3 36.0 54 70Q30.4 84.2 10 92ZM8 94Q18.9 89.5 30 86Q21.6 79.4 14 72Q11.5 83.1 8 94Z"/>',
            events: '<path stroke="currentColor" stroke-width="5" stroke-linejoin="round" d="M43 5.5C45.0 4.5 48.5 25.5 53.5 25.9C58.5 26.3 92.3 6.0 93.1 9.1C93.9 12.2 64.3 49.0 61.9 56.5C59.5 64.0 71.1 83.0 69.1 84.4C67.1 85.8 47.9 69.6 41.5 70.6C35.1 71.6 7.0 95.9 5.5 94.6C4.0 93.2 25.7 62.0 26.5 57.1C27.3 52.2 13.2 47.5 13.9 45.4C14.6 43.3 30.2 40.4 33.1 36.4C36.0 32.4 41.0 6.5 43 5.5Z"/>',
            finances: '<path fill-rule="evenodd" stroke="currentColor" stroke-width="7" stroke-linejoin="round" d="M6 92Q15.0 90.6 18 92Q24.2 74.9 26 58Q31.6 74.9 34 92Q38.9 90.6 42 92Q48.1 63.0 54 32Q58.2 63.0 64 92Q66.5 90.6 72 92Q75.7 51.0 84 6Q85.8 51.0 94 92Q50.0 90.6 6 92Z"/>',
            work: '<path fill-rule="evenodd" stroke="currentColor" stroke-width="7" stroke-linejoin="round" d="M6 32Q22.4 32.8 34 32Q37.1 23.6 38 12Q50.0 14.4 62 12Q62.9 23.6 66 32Q77.6 32.8 94 32Q89.6 59.4 92 90Q50.0 86.1 8 90Q10.4 59.4 6 32ZM42 20Q50.0 20.0 58 20Q58.0 26.0 58 32Q50.0 32.0 42 32Q42.0 26.0 42 20Z"/>',
            studies: '<path fill-rule="evenodd" stroke="currentColor" stroke-width="7" stroke-linejoin="round" d="M6 20Q25.5 28.4 45 30Q42.8 60.4 45 92Q25.5 82.6 6 80Q8.2 50.6 6 20ZM55 30Q74.5 27.5 94 18Q91.8 49.7 94 80Q74.5 82.5 55 92Q57.2 60.3 55 30Z"/>',
            profesorado: '<path fill-rule="evenodd" d="M14 8h72a6 6 0 0 1 6 6v72a6 6 0 0 1-6 6H14a6 6 0 0 1-6-6V14a6 6 0 0 1 6-6zm6 12v18h24V20zm36 0v18h24V20zM20 50v30h24V50zm36 0v30h24V50z"/>',
            documents: '<path fill-rule="evenodd" stroke="currentColor" stroke-width="7" stroke-linejoin="round" d="M14 6Q40.2 9.2 64 6Q74.2 20.2 88 30Q84.3 60.7 86 94Q51.2 89.2 16 92Q18.1 48.7 14 6ZM62 8Q62.0 20.0 62 32Q74.0 32.0 86 32Q74.0 20.0 62 8Z"/>',
            goals: '<path fill-rule="evenodd" d="M50 6a44 44 0 1 1 0 88 44 44 0 0 1 0-88zm0 16a28 28 0 1 0 0 56 28 28 0 0 0 0-56z"/><circle cx="50" cy="50" r="14"/>',
            compra: '<path fill-rule="evenodd" stroke="currentColor" stroke-width="7" stroke-linejoin="round" d="M8 38Q22 39 30 38Q36 24 40 12Q46 14 48 16Q44 26 42 38Q50 39 58 38Q56 26 52 16Q54 14 60 12Q64 24 70 38Q78 39 92 38Q84 64 80 88Q50 83 20 88Q16 64 8 38ZM34 56Q50 58 66 56Q64 62 66 68Q50 66 34 68Q36 62 34 56Z"/>',
            culture: '<path fill-rule="evenodd" d="M50 6a44 44 0 1 1 0 88 44 44 0 0 1 0-88zM40 30v40l32-20z"/>',
            friends: '<path fill-rule="evenodd" stroke="currentColor" stroke-width="7" stroke-linejoin="round" d="M36.0 -4.0Q40.4 16.3 45.9 30.1Q59.7 35.6 80.0 40.0Q59.7 44.4 45.9 49.9Q40.4 63.7 36.0 84.0Q31.6 63.7 26.1 49.9Q12.3 44.4 -8.0 40.0Q12.3 35.6 26.1 30.1Q31.6 16.3 36.0 -4.0ZM91.2 48.8Q83.7 60.7 80.0 70.0Q83.7 79.3 91.2 91.2Q79.3 83.7 70.0 80.0Q60.7 83.7 48.8 91.2Q56.3 79.3 60.0 70.0Q56.3 60.7 48.8 48.8Q60.7 56.3 70.0 60.0Q79.3 56.3 91.2 48.8Z"/>',
            travels: '<path fill-rule="evenodd" stroke="currentColor" stroke-width="7" stroke-linejoin="round" d="M8 22Q18.0 20.6 28 13Q27.0 46.0 28 78Q18.0 79.9 8 88Q9.0 54.5 8 22ZM39 13Q50.0 20.6 61 22Q59.9 54.5 61 88Q50.0 79.9 39 78Q40.1 46.0 39 13ZM72 22Q82.0 20.6 92 13Q91.0 46.0 92 78Q82.0 79.9 72 88Q73.0 54.5 72 22ZM41 49a9 9 0 1 0 18 0a9 9 0 1 0 -18 0Z"/>',
            actualizaciones: '<path fill-rule="evenodd" stroke="currentColor" stroke-width="7" stroke-linejoin="round" d="M50 8Q70 18 90 26Q86 50 90 74Q70 82 50 92Q30 82 10 74Q14 50 10 26Q30 18 50 8ZM22 30Q50 24 78 30Q64 42 50 52Q36 42 22 30Z"/>',
            transporte: '<path fill-rule="evenodd" stroke="currentColor" stroke-width="7" stroke-linejoin="round" d="M18 10Q50 14 82 10Q86 44 84 76Q50 72 16 76Q14 44 18 10ZM28 24Q50 27 72 24Q70 36 72 48Q50 45 28 48Q30 36 28 24ZM21 86a7 7 0 1 0 14 0a7 7 0 1 0 -14 0ZM65 86a7 7 0 1 0 14 0a7 7 0 1 0 -14 0Z"/>',
            collectibles: '<path d="M30 8h40l24 26-44 58L6 34z"/>',
            tags: '<path fill-rule="evenodd" stroke="currentColor" stroke-width="7" stroke-linejoin="round" d="M10 14Q30 17 48 12Q68 34 90 52Q72 72 52 90Q34 68 12 48Q17 30 10 14ZM22 30a8 8 0 1 0 16 0a8 8 0 1 0 -16 0Z"/>',
            graph: '<path stroke="currentColor" stroke-width="7" stroke-linejoin="round" d="M19.64 24.17Q49.84 28.43 79.64 34.17Q75.34 27.6 80.36 29.83Q50.16 25.57 20.36 19.83Q24.66 26.4 19.64 24.17ZM17.97 22.84Q30.67 51.31 41.97 80.84Q42.29 76.02 46.03 79.16Q33.33 50.69 22.03 21.16Q21.71 25.98 17.97 22.84ZM78.24 30.68Q61.07 55.12 42.24 78.68Q47.55 77.14 45.76 81.32Q62.93 56.88 81.76 33.32Q76.45 34.86 78.24 30.68Z"/><path stroke="currentColor" stroke-width="7" stroke-linejoin="round" d="M9 22a11 11 0 1 0 22 0a11 11 0 1 0 -22 0ZM69 32a11 11 0 1 0 22 0a11 11 0 1 0 -22 0ZM33 80a11 11 0 1 0 22 0a11 11 0 1 0 -22 0Z"/>',
            projects: '<rect x="8" y="8" width="24" height="84" rx="8"/><rect x="38" y="8" width="24" height="56" rx="8"/><rect x="68" y="8" width="24" height="70" rx="8"/>',
            links: '<path fill-rule="evenodd" stroke="currentColor" stroke-width="7" stroke-linejoin="round" d="M1.1 64.4Q17.16 53.72 30.1 38.3Q42.6 56.11 59.5 71Q43.44 81.68 30.5 97.1Q18 79.29 1.1 64.4ZM18.8 67.7a11.5 11.5 0 1 0 23 0a11.5 11.5 0 1 0 -23 0ZM40.5 29Q56.56 18.32 69.5 2.9Q82 20.71 98.9 35.6Q82.84 46.28 69.9 61.7Q57.4 43.89 40.5 29ZM58.2 32.3a11.5 11.5 0 1 0 23 0a11.5 11.5 0 1 0 -23 0Z"/><path stroke="currentColor" stroke-width="7" stroke-linejoin="round" d="M36.5 57.4Q48.03 48.2 58.8 37.4Q60.86 41.32 63.5 42.6Q51.97 51.8 41.2 62.6Q39.14 58.68 36.5 57.4Z"/>',
            avisos: '<path fill-rule="evenodd" stroke="currentColor" stroke-width="7" stroke-linejoin="round" d="M50 4Q60.1 18.8 72 28Q73.0 49.2 78 70Q83.1 73.1 94 80Q50.0 77.7 6 80Q16.9 73.1 22 70Q27.0 49.2 28 28Q39.9 18.8 50 4ZM40 88Q50.0 88.2 60 88Q54.6 91.4 50 95Q45.4 91.4 40 88Z"/>',
            bandeja: '<path fill-rule="evenodd" stroke="currentColor" stroke-width="7" stroke-linejoin="round" d="M10 48Q22 50 34 48Q40 58 50 60Q60 58 66 48Q78 50 90 48Q86 68 88 88Q50 83 12 88Q14 68 10 48ZM50 8Q54 21 67 25Q54 29 50 42Q46 29 33 25Q46 21 50 8Z"/>',
            suggestions: '<path fill-rule="evenodd" stroke="currentColor" stroke-width="7" stroke-linejoin="round" d="M10 14Q50 20 90 14Q84 44 90 72Q64 68 42 72Q28 80 14 90Q20 78 22 70Q16 70 10 72Q16 44 10 14ZM50 29Q53 40 64 43Q53 46 50 57Q47 46 36 43Q47 40 50 29Z"/>',
            settings: '<path fill-rule="evenodd" stroke="currentColor" stroke-width="7" stroke-linejoin="round" d="M50.0 4.0Q56.4 19.2 65.0 24.0Q73.5 29.0 89.8 27.0Q79.9 40.2 80.0 50.0Q79.9 59.8 89.8 73.0Q73.5 71.0 65.0 76.0Q56.4 80.8 50.0 96.0Q43.6 80.8 35.0 76.0Q26.5 71.0 10.2 73.0Q20.1 59.8 20.0 50.0Q20.1 40.2 10.2 27.0Q26.5 29.0 35.0 24.0Q43.6 19.2 50.0 4.0ZM36 50a14 14 0 1 0 28 0a14 14 0 1 0 -28 0Z"/>',
            vault: '<path fill-rule="evenodd" stroke="currentColor" stroke-width="7" stroke-linejoin="round" d="M16 44Q50 48 84 44Q80 68 84 90Q50 86 16 90Q20 68 16 44ZM42 67a8 8 0 1 0 16 0a8 8 0 1 0 -16 0ZM28 44Q28 14 50 12Q72 14 72 44Q64 44 62 44Q62 24 50 22Q38 24 38 44Q36 44 28 44Z"/>',
            inicio: '<path fill-rule="evenodd" stroke="currentColor" stroke-width="7" stroke-linejoin="round" d="M50 8Q72 30 92 46Q86 47 82 47Q79 68 82 88Q50 83 18 88Q21 68 18 47Q14 47 8 46Q28 30 50 8ZM40 64a10 10 0 1 0 20 0a10 10 0 1 0 -20 0Z"/>',
            menu: '<path fill-rule="evenodd" stroke="currentColor" stroke-width="7" stroke-linejoin="round" d="M10 16Q50 21 90 16Q86 23 90 30Q50 25 10 30Q14 23 10 16ZM10 43Q50 48 90 43Q86 50 90 57Q50 52 10 57Q14 50 10 43ZM10 70Q50 75 90 70Q86 77 90 84Q50 79 10 84Q14 77 10 70Z"/>',
            listas: '<path fill-rule="evenodd" stroke="currentColor" stroke-width="7" stroke-linejoin="round" d="M9 20a7 7 0 1 0 14 0a7 7 0 1 0 -14 0ZM34 14Q63 18 92 14Q89 20 92 26Q63 22 34 26Q37 20 34 14ZM9 50a7 7 0 1 0 14 0a7 7 0 1 0 -14 0ZM34 44Q58 48 82 44Q79 50 82 56Q58 52 34 56Q37 50 34 44ZM9 80a7 7 0 1 0 14 0a7 7 0 1 0 -14 0ZM34 74Q61 78 88 74Q85 80 88 86Q61 82 34 86Q37 80 34 74Z"/>',
        };
        // Iconos de Alejandro (11-12, hoja-iconos.html): trazos y máscaras en su viewBox de 96. Cada máscara lleva
        // un id único por pintado (ID se sustituye): con ids repetidos, una copia oculta dejaba sin máscara a las demás.
        const NAV_ICONOS_96 = {







            collectibles: '<g fill="currentColor" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><polygon points="33,26 63,26 78,41 48,74 18,41" stroke-width="18"/></g>',
            culture: '<path transform="scale(.96)" fill="currentColor" stroke="currentColor" stroke-width="5" stroke-linejoin="round" d="M20 13C40 14 70 10 92 5C94 7 82 18 75 25C66 34 55 43 55 50C55 57 66 66 74 75C80 82 82 87 80 89C60 90 30 92 8 96C6 94 20 84 26 76C34 66 45 57 45 50C45 43 34 34 26 25C20 19 16 14 20 13Z"/>',
            goals: '<defs><mask id="m-objetivos-0-ID" maskUnits="userSpaceOnUse" x="0" y="0" width="96" height="96"><rect width="96" height="96" fill="#fff"/><g fill="#000" stroke="#000" stroke-linecap="round" stroke-linejoin="round"><line x1="44" y1="52" x2="88" y2="8" stroke-width="24" fill="none"/></g></mask></defs><g fill="currentColor" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" mask="url(#m-objetivos-0-ID)"><circle cx="44" cy="52" r="28" stroke-width="14" fill="none"/></g><g fill="currentColor" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="44" cy="52" r="10" stroke="none"/><line x1="44" y1="52" x2="80" y2="16" stroke-width="11" fill="none"/></g>',
            projects: '<defs><mask id="m-proyectos-0-ID" maskUnits="userSpaceOnUse" x="0" y="0" width="96" height="96"><rect width="96" height="96" fill="#fff"/><g fill="#000" stroke="#000" stroke-linecap="round" stroke-linejoin="round"><g transform="rotate(45 48 50)"><circle cx="48" cy="38" r="7" stroke="none"/></g></g></mask></defs><g fill="currentColor" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" mask="url(#m-proyectos-0-ID)"><g transform="rotate(45 48 50)"><line x1="48" y1="26" x2="48" y2="58" stroke-width="30" fill="none"/><line x1="23" y1="58" x2="23" y2="70" stroke-width="12" fill="none"/><line x1="73" y1="58" x2="73" y2="70" stroke-width="12" fill="none"/><circle cx="48" cy="86" r="6" stroke="none"/></g></g>',

            profesorado: '<defs><mask id="m-profesorado-0-ID" maskUnits="userSpaceOnUse" x="0" y="0" width="96" height="96"><rect width="96" height="96" fill="#fff"/><g fill="#000" stroke="#000" stroke-linecap="round" stroke-linejoin="round"><circle cx="53" cy="27" r="3.8" stroke="none"/><circle cx="64" cy="27" r="3.8" stroke="none"/><circle cx="75" cy="27" r="3.8" stroke="none"/></g></mask></defs><g fill="currentColor" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" mask="url(#m-profesorado-0-ID)"><line x1="53" y1="27" x2="75" y2="27" stroke-width="30" fill="none"/><circle cx="41" cy="48" r="5" stroke="none"/><circle cx="25" cy="56" r="11" stroke="none"/><path d="M10 92 A16 16 0 0 1 42 92 Z" stroke-width="6"/></g>',
        };
        let navIconoN = 0;
        function navIcono(view) {
            if (NAV_ICONOS_96[view]) return `<svg class="nav-ico" viewBox="0 0 96 96" aria-hidden="true">${NAV_ICONOS_96[view].replace(/-ID/g, '-' + (++navIconoN))}</svg>`;
            const d = NAV_ICONOS[view];
            return d ? `<svg class="nav-ico" viewBox="0 0 100 100" fill="currentColor" aria-hidden="true">${d}</svg>` : '<span class="nav-ico" aria-hidden="true"></span>';
        }

        function barraFila(view, mover) {
            const nombre = (NAV_VIEW_LABELS[view] || view).toLowerCase();
            const aviso = view === 'bandeja' && bandejaPendiente.length ? `<span class="nav-bandeja-badge">${bandejaPendiente.length}</span>` : '';
            const boton = mover ? `<button class="nav-mover" onclick="barraMover('${view}', ${mover === 'subir'})" title="${mover === 'subir' ? 'subir a la barra.' : 'llevar a más apartados.'}" aria-label="${mover === 'subir' ? 'subir' : 'bajar'} ${escapeHtml(nombre)}"><i class="ico ${mover === 'subir' ? 'ico-mas' : 'ico-menos'}" aria-hidden="true"></i></button>` : '';
            return `<div class="nav-fila" data-fila="${view}"><button class="nav-item" onclick="switchView('${view}')" oncontextmenu="openNavContextMenu(event,'${view}')" data-view="${view}">${navIcono(view)}<span class="nav-text">${escapeHtml(nombre)}</span>${aviso}</button>${boton}</div>`;
        }

        function renderBarraLateral() {
            const top = document.getElementById('sidebar-nav-top');
            const bottom = document.getElementById('sidebar-nav-bottom');
            if (!top || !bottom) return;
            const principales = barraPrincipales();
            const resto = barraApartados().filter(v => !principales.includes(v));
            top.innerHTML = `<span class="nav-indicador" aria-hidden="true"></span>` + barraGrupos(principales)
                .map(g => `<div class="nav-grupo">${g.nombre}.</div>` + g.vistas.map(v => barraFila(v, v === 'calendar' ? null : 'bajar')).join('')).join('');
            bottom.innerHTML = (resto.length ? `
                <div class="nav-mas ${barraMasAbierto ? 'abierto' : ''}">
                    <button class="nav-mas-toggle" onclick="barraAlternarMas()" aria-expanded="${barraMasAbierto}">
                        <span class="nav-text">más apartados.</span><span class="nav-mas-cuenta">${resto.length}</span><i class="ico ico-der" aria-hidden="true"></i>
                    </button>
                    <div class="nav-mas-lista" ${barraMasAbierto ? '' : 'inert'}><div class="nav-mas-dentro">${resto.map((v, i) => barraFila(v, 'subir').replace('class="nav-fila"', `class="nav-fila" style="--i:${i}"`)).join('')}</div></div>
                </div>` : '') +
                `<div class="nav-sistema">${BARRA_SISTEMA.filter(v => enMenu(v)).map(v => barraFila(v, null)).join('')}</div>`;
            barraMarcarActivo();
        }

        function barraMarcarActivo() {
            // currentView vive en interfaz.js, que aún no se ha cargado la primera vez que se pinta la barra.
            const vista = typeof currentView === 'undefined' ? 'calendar' : currentView;
            const activa = ESTUDIOS_GRUPO.includes(vista) ? 'studies' : vista;
            document.querySelectorAll('#sidebar [data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === activa));
            barraColocarIndicador();
        }

        // Una sola píldora que se desliza hasta el apartado activo, en vez de encenderse y apagarse cada botón.
        function barraColocarIndicador() {
            const ind = document.querySelector('#sidebar .nav-indicador');
            if (!ind) return;
            const activo = document.querySelector('#sidebar-nav-top .nav-item.active');
            if (!activo) { ind.style.opacity = '0'; return; }
            ind.style.transform = `translateY(${activo.parentElement.offsetTop}px)`;
            ind.style.height = activo.offsetHeight + 'px';
            ind.style.opacity = '1';
        }

        let barraOculta = false;
        try { barraOculta = localStorage.getItem('bitacora-barra-oculta') === '1'; } catch (_) { /* sin almacenamiento */ }
        function aplicarBarraOculta() { document.body.classList.toggle('barra-oculta', barraOculta); }
        function alternarBarraLateral() {
            barraOculta = !barraOculta;
            try { localStorage.setItem('bitacora-barra-oculta', barraOculta ? '1' : '0'); } catch (_) { /* sin almacenamiento */ }
            document.body.classList.add('barra-moviendose');
            aplicarBarraOculta();
            setTimeout(() => document.body.classList.remove('barra-moviendose'), 420);
            (barraOculta ? document.getElementById('barra-mostrar') : document.getElementById('barra-ocultar'))?.focus({ preventScroll: true });
        }

        function renderAllNavs() {
            const top = NAV_SECTIONS.slice(0, 3);
            const bottom = NAV_SECTIONS.slice(3);
            [['mobile-nav-top', top], ['mobile-nav-bottom', bottom]].forEach(([id, sections]) => {
                const el = document.getElementById(id);
                if (el) el.innerHTML = renderNavButtons(sections, true);
            });
            const cajon = document.getElementById('mobile-hidden-drawer');
            if (cajon) cajon.innerHTML = renderHiddenSectionsDrawer(true);
            renderBarraLateral();
        }
        renderAllNavs();
        aplicarBarraOculta();

        const NON_CALENDAR_TYPES = ['document', 'restaurant', 'place', 'goal', 'subscription', 'fixed_expense'];

        // Las marcas de "tarea completada" (tareas semanales, del
        // planificador o recurrentes) se guardan como entradas de tipo
        // 'event' para llevar historial, pero no son eventos reales — no
        // deben aparecer en el calendario. calendarLog cubre las nuevas;
        // el prefijo de id cubre las que ya existían antes de este cambio.
        function isCalendarLogEntry(e) {
            return !!(e && (e.calendarLog === true || /^(weekly_task_done_|planner_done_|recurring_done_)/.test(e.id || '')));
        }

        const VIEW_TO_ENTRY_TYPE = {
            calendar: null,
            home: null,
            culture: null,
            travels: null,
            work: 'work',
            projects: 'project',
            events: 'event',
            documents: null,
            finances: null,
            tags: null,
            notes: null,
            goals: 'goal',
            settings: null
        };

        const TYPE_GENDER = {
            book: 'o', movie: 'a', series: 'a', game: 'o', travel: 'o',
            work: 'o', project: 'o', event: 'o', place: 'o', document: 'o', goal: 'o', birthday: 'o',
            subscription: 'a', fixed_expense: 'o'
        };

        // ============================================================
        //  UTILITY FUNCTIONS
        // ============================================================
        // En hora local: con toISOString (UTC), entre medianoche y las 2:00 la app
        // creía que aún era ayer.
        function todayISO() { return isoLocal(new Date()); }

        // toLocaleDateString con opciones crea un formateador en cada llamada (con 500 notas, casi todo lo que tardaba
        // la lista): se guarda uno por juego de opciones. Mismo texto. Admite un Date o una fecha AAAA-MM-DD.
        const FMT_FECHAS = new Map();
        function fechaEs(fecha, opciones) {
            const d = fecha instanceof Date ? fecha : new Date(fecha + 'T12:00:00');
            if (isNaN(d)) return 'Invalid Date';
            const clave = JSON.stringify(opciones);
            let f = FMT_FECHAS.get(clave);
            if (!f) FMT_FECHAS.set(clave, f = new Intl.DateTimeFormat('es-ES', opciones));
            return f.format(d);
        }

        // Fechas de Notas a la manera del resto de la app: "sáb 3 oct 2026"
        // en las tarjetas y "sábado 3 de octubre de 2026." dentro, en vez
        // del "#03/10/2026" de antes.
        function formatNoteFecha(dateISO, larga) {
            if (larga) return fechaEs(dateISO, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).replace(',', '').toLowerCase() + '.';
            return fechaEs(dateISO, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).replace(/[.,]/g, '').toLowerCase();
        }

        function extractoNota(content) {
            return String(content || '').replace(/\[\[([^\]]+)\]\]/g, '$1').replace(/\s+/g, ' ').trim().slice(0, 140);
        }

        function formatNoteTitle(dateISO) {
            if (!dateISO) return 'nota suelta';
            const [y, m, d] = dateISO.split('-');
            return '#' + d + '/' + m + '/' + y;
        }

        // También las comillas: muchos textos van dentro de atributos
        // (title="...", value="...") y con una comilla se salían del
        // atributo. Lo que viene de otras personas (eventos compartidos,
        // nombres, listas por enlace) podía colar código así.
        function escapeHtml(str) {
            return String(str ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
        }
        // Para un texto dentro de una cadena JS en un atributo
        // (onclick="f('...')"): el navegador deshace &#39; antes de ejecutar,
        // así que la comilla se escapa también para JS.
        function jsAttr(str) {
            return escapeHtml(String(str ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/[\r\n]+/g, ' '));
        }

        // ============================================================
        //  WIKILINKS
        // ============================================================
        // Dónde vive cada tipo de entrada, para poder navegar hasta ella
        // (vista + pestaña interna) antes de abrirla desde un enlace.
        const ENTRY_TYPE_DESTINATION = {
            book: { view: 'culture', tab: 'books' }, movie: { view: 'culture', tab: 'movies' },
            series: { view: 'culture', tab: 'series' }, game: { view: 'culture', tab: 'games' },
            travel: { view: 'travels', tab: 'travels' }, place: { view: 'travels', tab: 'places' },
            work: { view: 'work' }, project: { view: 'projects' }, event: { view: 'events' },
            document: { view: 'documents' }, goal: { view: 'goals' }, birthday: { view: 'calendar' },
            subscription: { view: 'finances' }, fixed_expense: { view: 'finances' }
        };

        function navigateToEntry(id) {
            const entry = entradaPorId(id);
            if (!entry) return;
            const dest = ENTRY_TYPE_DESTINATION[entry.type] || { view: 'calendar' };
            switchView(dest.view);
            if (dest.view === 'culture' && dest.tab) setCultureTab(dest.tab);
            else if (dest.view === 'travels' && dest.tab) setTravelPlacesTab(dest.tab);
            openEntryDetail(id);
        }

        // Punto único desde el que cualquier wikilink o mención "/palabra"
        // abre su destino, sea cual sea el módulo donde vive.
        function followMention(kind, id) {
            if (kind === 'entry') navigateToEntry(id);
            else if (kind === 'note') { switchView('notes'); openReadNote(id); }
            else if (kind === 'subject') { switchView('studies'); openSubjectDetail(id); }
            else if (kind === 'movement') { switchView('finances'); }
            else if (kind === 'collectible') { switchView('collectibles'); openEditCollectible(id); }
            else if (kind === 'document') { switchView('documents'); }
            else if (kind === 'link') { switchView('links'); }
            else if (kind === 'friend') { switchView('friends'); }
        }

        // Índice de todo lo que se puede enlazar/mencionar en la app,
        // reconstruido en cada búsqueda (las listas son pequeñas, así que
        // no hace falta cachear) para que wikilinks y menciones alcancen
        // cualquier módulo, no solo entries y notas.
        // Se reconstruía por completo (recorriendo entries/notes/studies/
        // financeProfile/collectibles) cada vez que un wikilink o mención
        // había que resolverse — y un solo render puede resolver decenas
        // (todas las notas/campos con [[...]] o /palabra visibles a la vez).
        // Se cachea y solo se recalcula cuando render() marca los datos
        // como cambiados (invalidateLinkableIndex), así que sigue siempre
        // al día sin repetir el escaneo dentro del mismo render.
        let _linkableIndexCache = null;
        function invalidateLinkableIndex() { _linkableIndexCache = null; }
        function buildLinkableIndex() {
            if (_linkableIndexCache) return _linkableIndexCache;
            const idx = [];
            entries.forEach(e => { if (e.title) idx.push({ title: e.title, kind: 'entry', id: e.id }); });
            (notes || []).forEach(n => idx.push({ title: notaNombre(n), kind: 'note', id: n.id }));
            (studies?.subjects || []).forEach(s => idx.push({ title: s.name, kind: 'subject', id: s.id }));
            (financeProfile?.movements || []).forEach(m => { if (m.label) idx.push({ title: m.label, kind: 'movement', id: m.id }); });
            (collectibles || []).forEach(c => idx.push({ title: c.name, kind: 'collectible', id: c.id }));
            _linkableIndexCache = idx;
            return idx;
        }

        function resolveWikilink(label) {
            const clean = label.trim().toLowerCase();
            if (!clean) return null;
            return buildLinkableIndex().find(x => x.title.toLowerCase() === clean) || null;
        }

        // Coincidencia parcial para /palabra: la primera entrada cuyo
        // título contiene el texto escrito (case-insensitive).
        function resolveMention(word) {
            const clean = word.trim().toLowerCase();
            if (!clean || clean.length < 2) return null;
            return buildLinkableIndex().find(x => x.title.toLowerCase().includes(clean)) || null;
        }

        function linkifyWikilinks(text) {
            if (!text) return '';
            let out = text.replace(/\[\[(.+?)\]\]/g, (match, label) => {
                const target = resolveWikilink(label);
                if (!target) {
                    return '<span class="wikilink wikilink-broken" title="No se encontró nada con este título">[[' + escapeHtml(label) + ']]</span>';
                }
                return '<a href="javascript:void(0)" class="wikilink" onclick="followMention(\'' + jsAttr(target.kind) + '\',\'' + jsAttr(target.id) + '\')">' + escapeHtml(label) + '</a>';
            });
            out = out.replace(/(^|[\s(])\/([a-zA-Z0-9áéíóúñÁÉÍÓÚÑ_-]{2,})/g, (match, pre, word) => {
                const target = resolveMention(word);
                if (!target) return match;
                return pre + '<a href="javascript:void(0)" class="wikilink wikilink-mention" onclick="followMention(\'' + jsAttr(target.kind) + '\',\'' + jsAttr(target.id) + '\')" title="' + escapeHtml(target.title) + '">/' + escapeHtml(word) + '</a>';
            });
            return out;
        }

        function parseWikiLinks(text) {
            if (!text) return [];
            const ids = new Set();
            [...text.matchAll(/\[\[(.+?)\]\]/g)].forEach(m => {
                const target = resolveWikilink(m[1].trim());
                if (target?.kind === 'entry') ids.add(target.id);
            });
            [...text.matchAll(/(?:^|[\s(])\/([a-zA-Z0-9áéíóúñÁÉÍÓÚÑ_-]{2,})/g)].forEach(m => {
                const target = resolveMention(m[1]);
                if (target?.kind === 'entry') ids.add(target.id);
            });
            return [...ids];
        }

        // Formato ligero tipo Markdown para reseñas y notas: **negrita** y
        // *cursiva*, sin más sintaxis — deliberadamente mínimo, no es un
        // editor de texto enriquecido, solo permite dar énfasis puntual.
        function applyLiteMarkdown(escaped) {
            return escaped
                .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
                .replace(/(^|[^*])\*([^*\n]+?)\*(?!\*)/g, '$1<em>$2</em>');
        }

        function linkifyText(text) {
            if (!text) return '';
            const escaped = applyLiteMarkdown(escapeHtml(text));
            return linkifyWikilinks(escaped).replace(/\n/g, '<br>');
        }

        function getBacklinks(entryId) {
            return entries.filter(e => e.id !== entryId && parseWikiLinks(e.notes || '').includes(entryId));
        }

        // La vista de conexiones (antes grafo) vive en conexiones.js.


        // La cadena Objetivo → Proyecto se apoya en el mismo mecanismo de
        // enlaces [[...]]: un proyecto que sirve a un objetivo escribe
        // [[Título del objetivo]] en sus notas, y aquí se filtran los
        // backlinks de tipo 'project' para mostrarlos de forma destacada
        // en el propio objetivo, en vez de mezclados con el resto.
        function renderGoalLinkedProjects(goalId, goalTitle) {
            const linked = getBacklinks(goalId).filter(e => e.type === 'project');
            if (!linked.length) {
                return `<div class="entry-detail-field" style="grid-column:1/-1">
                    <div class="entry-detail-label">Proyectos vinculados</div>
                    <div class="entry-detail-value" style="font-size:12px;color:var(--text-secondary)">Ninguno todavía. Escribe <strong>[[${escapeHtml(goalTitle)}]]</strong> en las notas de un proyecto para vincularlo a este objetivo.</div>
                </div>`;
            }
            return `<div class="entry-detail-field" style="grid-column:1/-1">
                <div class="entry-detail-label">Proyectos vinculados (${linked.length})</div>
                ${linked.map(p => {
                    const prog = projectTaskProgress(p);
                    return `<div class="review-item" data-open-entry="${p.id}">
                        <span class="review-item-text">${escapeHtml(p.title)}</span>
                        ${prog.total ? `<div class="progress-bar-bg" style="margin:4px 0 0"><div class="progress-bar-fill" style="width:${prog.pct}%;background:var(--c-2563eb)"></div></div>` : ''}
                    </div>`;
                }).join('')}
            </div>`;
        }

        function openEntryFromLink(entryId) {
            const target = entries.find(e => e.id === entryId);
            if (!target) return;
            closeModal();
            openEditEntry(entryId);
        }

        // ============================================================
        //  AUTOCOMPLETADO DE ENLACES [[...]] EN LAS NOTAS
        //  El sistema de wikilinks ya existía (parseWikiLinks/getBacklinks)
        //  pero había que saber de memoria el título exacto de la otra
        //  entrada. Esto añade un desplegable en vivo mientras se escribe
        //  dentro de [[ ]], igual en cualquier textarea de notas de
        //  cualquier tipo de entrada (todas comparten id="modal-notes").
        // ============================================================
        function wikilinkAutocompleteContext(textarea) {
            const pos = textarea.selectionStart;
            const before = textarea.value.slice(0, pos);
            const openIdx = before.lastIndexOf('[[');
            if (openIdx === -1) return null;
            const between = before.slice(openIdx + 2);
            if (between.includes(']]') || between.includes('\n')) return null;
            return { openIdx, query: between };
        }

        function hideWikilinkAutocomplete() {
            const box = document.getElementById('wikilink-autocomplete-box');
            if (box) box.style.display = 'none';
        }

        function insertWikilinkAutocomplete(textareaId, openIdx, title) {
            const textarea = document.getElementById(textareaId);
            if (!textarea) return;
            const pos = textarea.selectionStart;
            const before = textarea.value.slice(0, openIdx);
            const after = textarea.value.slice(pos);
            const inserted = before + '[[' + title + ']]';
            textarea.value = inserted + after;
            textarea.focus();
            textarea.setSelectionRange(inserted.length, inserted.length);
            hideWikilinkAutocomplete();
        }

        function handleWikilinkAutocompleteInput(textarea) {
            const ctx = textarea.id ? wikilinkAutocompleteContext(textarea) : null;
            if (!ctx) { hideWikilinkAutocomplete(); return; }
            const q = ctx.query.trim().toLowerCase();
            const matches = buildLinkableIndex()
                .filter(x => !q || x.title.toLowerCase().includes(q))
                .slice(0, 6);
            if (!matches.length) { hideWikilinkAutocomplete(); return; }

            let box = document.getElementById('wikilink-autocomplete-box');
            if (!box) {
                box = document.createElement('div');
                box.id = 'wikilink-autocomplete-box';
                box.className = 'wikilink-autocomplete';
                document.body.appendChild(box);
            }
            box.innerHTML = matches.map(m =>
                `<div class="wikilink-autocomplete-item">${escapeHtml(m.title)}</div>`
            ).join('');
            [...box.children].forEach((item, i) => {
                item.onmousedown = (e) => { e.preventDefault(); insertWikilinkAutocomplete(textarea.id, ctx.openIdx, matches[i].title); };
            });
            const rect = textarea.getBoundingClientRect();
            box.style.left = rect.left + 'px';
            box.style.top = (rect.bottom + window.scrollY + 4) + 'px';
            box.style.width = Math.min(rect.width, 320) + 'px';
            box.style.display = 'block';
        }

        // Delegado en document (no en el textarea, que se recrea cada vez
        // que se abre un modal): funciona para cualquier campo de notas de
        // cualquier tipo de entrada sin tener que engancharlo uno a uno.
        document.addEventListener('input', (e) => {
            if (e.target?.id === 'modal-notes') handleWikilinkAutocompleteInput(e.target);
        });
        document.addEventListener('keydown', (e) => {
            if (e.target?.id === 'modal-notes' && e.key === 'Escape') hideWikilinkAutocomplete();
        });
        document.addEventListener('click', (e) => {
            if (e.target?.id !== 'modal-notes' && !e.target?.closest?.('.wikilink-autocomplete')) hideWikilinkAutocomplete();
        });

        // Delegación de eventos para las tarjetas/filas de entrada (libros,
        // películas, viajes, trabajos, proyectos, eventos, objetivos...):
        // un único listener en document en vez de un onclick="openEntryDetail(...)"
        // por cada tarjeta repartido por decenas de render*() distintos.
        // Cada tarjeta solo lleva data-open-entry="<id>"; closest() ya
        // resuelve bien el caso de una fila anidada dentro de otra.
        document.addEventListener('click', (e) => {
            const el = e.target.closest('[data-open-entry]');
            if (el) openEntryDetail(el.dataset.openEntry);
        });

        // ============================================================
        //  BUSCADOR "¿DÓNDE QUIERES IR?" / CAPTURA RÁPIDA
        //  Un mismo componente sirve para dos cosas: navegar a cualquier
        //  apartado (ENTER en cualquier sitio) o elegir el tipo de una
        //  entrada nueva (botón de captura rápida) — mismo teclado,
        //  mismo filtrado en vivo, distinta lista y distinta acción final.
        // ============================================================
        let cpMode = 'nav';
        let cpSelectedIndex = 0;

        function paletteItemsFor(mode) {
            return mode === 'create'
                ? CREATE_PALETTE_ITEMS.filter(i => apartadoVisible({ work: 'work', project: 'projects' }[i.type] || 'calendar')).map(i => ({ ...i, kind: 'create' }))
                : (() => {
                    // El mismo orden que la barra lateral: primero lo de arriba, luego «más apartados.» y al final el sistema.
                    const orden = [...barraPrincipales(), ...barraApartados(), ...BARRA_SISTEMA];
                    const pos = v => { const i = orden.indexOf(v); return i < 0 ? orden.length : i; };
                    return navSeccionesVisibles().flatMap(s => s.items).map(i => ({ ...i, kind: 'nav' })).sort((a, b) => pos(a.view) - pos(b.view));
                })();
        }

        // Cuando se escribe algo que no coincide con ningún apartado (solo
        // en modo navegación), se buscan entradas y notas por título,
        // contenido o etiquetas — igual que hacía el buscador antiguo — para
        // poder saltar directamente a una entrada concreta.
        function searchEntriesForPalette(consulta) {
            const results = [];
            // Sin tildes ni mayúsculas: en el móvil casi nadie escribe «película» con tilde al buscar.
            const plano = s => stripAccents(String(s || '').toLowerCase()), q = plano(consulta);
            entries.forEach(e => {
                if (!e.title) return;
                const haystack = [e.title, e.notes, e.description, ...(e.tags || [])].filter(Boolean).join(' ');
                if (plano(haystack).includes(q)) results.push({ kind: 'entry', id: e.id, text: e.title });
            });
            notes.forEach(n => {
                const label = notaNombre(n);
                // De una carta con llave no se busca (ni se enseña) lo de dentro.
                if (plano(`${n.title || ''} ${cartaCerrada(n) ? '' : n.content || ''}`).includes(q) || plano(label).includes(q)) {
                    results.push({ kind: 'note', id: n.id, text: label });
                }
            });
            (studies.subjects || []).forEach(s => {
                if (s.name && plano(s.name).includes(q)) results.push({ kind: 'subject', id: s.id, text: s.name });
            });
            // Solo busca entre los documentos ya cargados (la lista se trae
            // de Supabase Storage al entrar en Documentos, no al arrancar
            // la app) — si aún no has abierto ese apartado esta sesión, no
            // habrá nada que buscar todavía.
            (documents || []).forEach(d => {
                if (d.name && plano(d.name).includes(q)) results.push({ kind: 'document', id: d.name, text: d.name });
            });
            // Lugares/itinerario/listas viven anidados dentro de cada viaje
            // (entries de tipo 'travel'), sin título propio a ese nivel —
            // por eso necesitan su propio recorrido en vez de colar en el
            // bucle de entries de arriba.
            entries.filter(e => e.type === 'travel').forEach(trip => {
                (trip.places || []).forEach(p => {
                    if (p.nombre && plano(p.nombre).includes(q)) {
                        results.push({ kind: 'trip-place', tripId: trip.id, text: `${p.nombre} - ${trip.title || 'Viaje'}` });
                    }
                });
                (trip.itinerario || []).forEach(it => {
                    if (it.titulo && plano(it.titulo).includes(q)) {
                        results.push({ kind: 'trip-itinerary', tripId: trip.id, text: `${it.titulo} - ${trip.title || 'Viaje'}` });
                    }
                });
                (trip.listas || []).forEach(lista => {
                    (lista.items || []).forEach(item => {
                        if (item.texto && plano(item.texto).includes(q)) {
                            results.push({ kind: 'trip-list', tripId: trip.id, text: `${item.texto} - ${trip.title || 'Viaje'}` });
                        }
                    });
                });
            });
            (links || []).forEach(l => {
                if (plano(l.title).includes(q) || plano(l.url).includes(q)) {
                    results.push({ kind: 'link', id: l.id, text: l.title || l.url });
                }
            });
            (collectibles || []).forEach(c => {
                if (c.name && plano(c.name).includes(q)) results.push({ kind: 'collectible', id: c.id, text: c.name });
            });
            (typeof amigos !== 'undefined' ? amigos : []).forEach(a => {
                const nombre = a.nombre_visible || a.friend_nombre;
                if (nombre && plano(nombre).includes(q)) results.push({ kind: 'friend', text: `${nombre} - Amigo` });
            });
            (typeof recomendaciones !== 'undefined' ? recomendaciones : []).forEach(r => {
                const titulo = (r.entrada && r.entrada.title) || '';
                if (titulo && plano(titulo).includes(q)) {
                    results.push({ kind: 'recommendation', tipo: r.tipo, text: `${titulo} - Recomendado` });
                }
            });
            (typeof viajesCompartidos !== 'undefined' ? viajesCompartidos : []).forEach(v => {
                const titulo = (v.viaje && v.viaje.title) || '';
                if (titulo && plano(titulo).includes(q)) {
                    results.push({ kind: 'shared-trip', text: `${titulo} - Viaje compartido` });
                }
            });
            return results.slice(0, 30);
        }

        function openCommandPalette(mode) {
            if (document.getElementById('command-palette-overlay')) return;
            vtCortar();
            cpMode = mode;
            cpSelectedIndex = 0;
            const overlay = document.createElement('div');
            overlay.id = 'command-palette-overlay';
            overlay.className = 'command-palette-overlay';
            overlay.onclick = (e) => { if (e.target === overlay) closeCommandPalette(); };
            overlay.innerHTML = `
                <div class="command-palette-box">
                    <div class="command-palette-prompt">${mode === 'create' ? '¿dónde quieres <span class="cp-accent">crear</span> la entrada?' : '¿dónde quieres <span class="cp-accent">ir</span>?'}</div>
                    <label class="cp-campo"><i class="ico ico-buscar" aria-hidden="true"></i><input id="command-palette-input" class="command-palette-input" autocomplete="off" placeholder="escribe para buscar..." aria-label="Buscar"></label>
                    <div class="command-palette-list-wrap">
                        <div id="command-palette-list" class="command-palette-list"></div>
                        <div class="command-palette-fade hidden"></div>
                    </div>
                </div>`;
            document.body.appendChild(overlay);
            document.body.classList.add('cp-blur');
            renderCommandPaletteList('');
            const input = document.getElementById('command-palette-input');
            const list = document.getElementById('command-palette-list');
            input.addEventListener('input', () => { cpSelectedIndex = 0; renderCommandPaletteList(input.value); });
            input.addEventListener('keydown', handleCommandPaletteKeydown);
            list.addEventListener('scroll', updateCommandPaletteFade);
            setTimeout(() => input.focus(), 30);
        }

        function updateCommandPaletteFade() {
            const list = document.getElementById('command-palette-list');
            const fade = document.querySelector('#command-palette-overlay .command-palette-fade');
            if (!list || !fade) return;
            const atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 4;
            fade.classList.toggle('hidden', atBottom || list.scrollHeight <= list.clientHeight);
        }

        function renderCommandPaletteList(query) {
            const q = query.trim().toLowerCase();
            let filtered;
            // Los comandos "/" son deliberadamente invisibles: no se listan
            // ni se insinúan, solo funcionan si se escribe el comando exacto
            // y se pulsa ENTER (ver handleCommandPaletteKeydown).
            if (cpMode === 'nav' && q.startsWith('/')) {
                filtered = [];
            } else if (cpMode === 'create') {
                const all = paletteItemsFor('create');
                filtered = q ? all.filter(i => i.text.toLowerCase().includes(q)) : all;
            } else {
                const all = paletteItemsFor('nav');
                const navMatches = q ? all.filter(i => i.text.toLowerCase().includes(q)) : all;
                // Subapartados (p.ej. "Asignaturas" dentro de Estudios): se
                // muestran como "Asignaturas - Estudios" y solo entran en
                // juego cuando se escribe algo, para no duplicar la lista
                // inicial de secciones.
                const subMatches = q ? NAV_SUBSECTIONS.filter(s => apartadoVisible(s.view) && s.text.toLowerCase().includes(q)).map(s => ({
                    ...s, kind: 'nav-sub', text: `${s.text} - ${s.viewLabel || NAV_VIEW_LABELS[s.view] || s.view}`
                })) : [];
                const hiddenMatches = [];
                // "peliculas septiembre" (o cualquier combinación tipo+mes)
                // lleva directamente a esa sección filtrada por mes.
                const monthQuery = q ? parseMonthQuery(q) : null;
                // "14 septiembre" lleva directamente a esa fecha en el
                // calendario, vista por día.
                const dayQuery = (q && !monthQuery) ? parseDayMonthQuery(q) : null;
                const relativeDayQuery = (q && !monthQuery && !dayQuery) ? parseRelativeDayQuery(q) : null;
                filtered = monthQuery
                    ? [{ kind: 'month-filter', text: `${ENTRY_TYPE_LABEL_PLURAL[monthQuery.type]} de ${monthQuery.monthLabel}`, type: monthQuery.type, month: monthQuery.month, monthLabel: monthQuery.monthLabel }]
                    : dayQuery
                    ? [{ kind: 'day-nav', text: `${dayQuery.day} de ${dayQuery.monthLabel} - Calendario`, date: dayQuery.date }]
                    : relativeDayQuery
                    ? [{ kind: 'day-nav', text: `${relativeDayQuery.label} - Calendario`, date: relativeDayQuery.date }]
                    : hiddenMatches.length ? hiddenMatches
                    : (navMatches.length || subMatches.length) ? [...navMatches, ...subMatches]
                    : q ? searchEntriesForPalette(q) : navMatches;
                // Una pregunta («¿cuándo fue la última vez que…?», «¿cuánto
                // gasté en…?») se responde arriba con los datos (asistente.js).
                const respuesta = q && typeof responderPregunta === 'function' ? responderPregunta(query) : null;
                if (respuesta) filtered = [{ kind: 'respuesta', text: respuesta.texto, respuesta }, ...filtered.filter(i => i.kind !== 'nav' && i.kind !== 'nav-sub')];
            }
            if (cpSelectedIndex >= filtered.length) cpSelectedIndex = 0;
            const list = document.getElementById('command-palette-list');
            if (!list) return;
            list.innerHTML = filtered.length ? filtered.map((item, i) => `
                <div class="command-palette-item ${item.kind === 'respuesta' ? 'command-palette-respuesta' : ''} ${i === cpSelectedIndex ? 'active' : ''}" onmousedown="event.preventDefault();selectCommandPaletteItem(${i})">
                    ${(item.kind === 'nav' || item.kind === 'nav-sub') && item.view ? navIcono(item.view) : ''}<span>${escapeHtml(item.kind === 'nav' ? item.text.toLowerCase() : item.text)}</span>
                </div>`).join('') : '<div class="command-palette-empty">sin resultados.</div>';
            list._filtered = filtered;
            list.querySelector('.command-palette-item.active')?.scrollIntoView({ block: 'nearest' });
            updateCommandPaletteFade();
        }

        function handleCommandPaletteKeydown(e) {
            const list = document.getElementById('command-palette-list');
            const filtered = list?._filtered || [];
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                cpSelectedIndex = filtered.length ? Math.min(filtered.length - 1, cpSelectedIndex + 1) : 0;
                renderCommandPaletteList(document.getElementById('command-palette-input').value);
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                cpSelectedIndex = Math.max(0, cpSelectedIndex - 1);
                renderCommandPaletteList(document.getElementById('command-palette-input').value);
            } else if (e.key === 'Enter') {
                // Sin esto, el mismo ENTER sube hasta el atajo global y, como
                // el buscador ya se ha cerrado, abre otro encima.
                e.preventDefault();
                e.stopPropagation();
                const raw = document.getElementById('command-palette-input').value.trim().toLowerCase();
                if (cpMode === 'nav' && raw.startsWith('/')) {
                    const cmd = PALETTE_COMMANDS.find(c => c.cmd === raw.slice(1));
                    if (cmd) { closeCommandPalette(); runPaletteCommand(cmd.cmd); }
                    return;
                }
                if (filtered[cpSelectedIndex]) selectCommandPaletteItem(cpSelectedIndex);
            } else if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                closeCommandPalette();
            }
        }

        // Tras crear la entrada, deja el cursor ya puesto en el primer
        // campo de texto para poder seguir sin usar el ratón.
        function focusFirstModalField() {
            requestAnimationFrame(() => {
                const field = document.querySelector('#modal-container input[type="text"], #modal-container input:not([type]), #modal-container textarea');
                field?.focus();
            });
        }

        function selectCommandPaletteItem(index) {
            const list = document.getElementById('command-palette-list');
            const item = list?._filtered?.[index];
            const prefillDate = window._dayPrefillDate;
            closeCommandPalette(true);
            if (item) abrirDePaleta(item, prefillDate);
        }

        function abrirDePaleta(item, prefillDate) {
            if (item.kind === 'create') {
                openNewEntry(item.type);
                if (prefillDate) {
                    // Los campos de fecha ya traen "hoy" como valor por
                    // defecto (no vacío), así que hay que sobrescribirlos
                    // siempre aquí, no solo cuando estén vacíos — si no, la
                    // fecha del día concreto en el que se pulsó "Añadir"
                    // nunca llegaba a aplicarse.
                    document.querySelectorAll('#modal-container input[type="date"]').forEach(inp => { inp.value = prefillDate; });
                }
                focusFirstModalField();
            } else if (item.kind === 'link') {
                switchView('links');
                openEditLink(item.id);
            } else if (['entry', 'note', 'subject', 'document', 'collectible', 'friend'].includes(item.kind)) {
                followMention(item.kind, item.id);
            } else if (item.kind === 'trip-place' || item.kind === 'trip-itinerary' || item.kind === 'trip-list') {
                switchView('travels');
                openTripManager(item.tripId);
                setTripManagerTab(item.kind === 'trip-place' ? 'lugares' : item.kind === 'trip-itinerary' ? 'itinerario' : 'listas');
            } else if (item.kind === 'recommendation') {
                cultureTab = CULTURE_TYPE_TO_TAB[item.tipo] || 'books';
                cultureSharedMode = true;
                switchView('culture');
            } else if (item.kind === 'shared-trip') {
                switchView('travels');
            } else if (item.kind === 'month-filter') {
                applyEntryMonthFilter(item.type, item.month, item.monthLabel);
            } else if (item.kind === 'day-nav') {
                goToCalendarDate(item.date);
            } else if (item.kind === 'respuesta') {
                const r = item.respuesta;
                if (r.accion) r.accion();
                else if (r.fecha) goToCalendarDate(r.fecha);
                else if (r.vista) (mobileStandaloneActive ? mobileIr : switchView)(r.vista);
            } else if (item.kind === 'nav-sub') {
                goToNavSubsection(item);
            } else {
                // Ir a "Home" desde el buscador siempre deja la vista en
                // Mes, aunque el calendario se hubiera quedado en Día/Semana.
                if (item.view === 'calendar') calViewMode = 'month';
                switchView(item.view);
            }
        }

        // Navega a la vista de un subapartado y, según el tipo, cambia de
        // pestaña interna, llama a una acción (abrir un modal) o hace scroll
        // hasta el bloque en cuestión con un resalte breve.
        function goToNavSubsection(item) {
            // Empaquetado en un callback porque, si item.view es 'finances',
            // switchView primero pregunta por el modo privacidad y no cambia
            // de vista hasta que se responde — sin esto, el scroll/acción
            // se ejecutaría contra la vista anterior.
            switchView(item.view, () => {
                if (item.setter && typeof window[item.setter] === 'function') window[item.setter](item.value);
                if (item.action && typeof window[item.action] === 'function') {
                    setTimeout(() => window[item.action](), 150);
                    return;
                }
                if (item.anchor) {
                    requestAnimationFrame(() => requestAnimationFrame(() => {
                        const el = document.getElementById(item.anchor);
                        if (!el) return;
                        el.scrollIntoView({ behavior: vtReducido() ? 'auto' : 'smooth', block: 'start' });
                        el.classList.add('nav-subsection-flash');
                        setTimeout(() => el.classList.remove('nav-subsection-flash'), 1400);
                    }));
                }
            });
        }

        function runPaletteCommand(cmd) {
            if (cmd === 'admin') toggleDeveloperMode();
            else if (cmd === 'año') abrirCalendarioAnual();
            else if (cmd === 'tema') toggleTheme();
            else if (cmd === 'backup') runManualBackupNow();
            else if (cmd === 'exportar') exportData();
        }

        function openLogoutConfirm() {
            if (document.getElementById('logout-confirm-overlay')) return;
            const overlay = document.createElement('div');
            overlay.id = 'logout-confirm-overlay';
            overlay.className = 'command-palette-overlay';
            overlay.onclick = (e) => { if (e.target === overlay) closeLogoutConfirm(); };
            overlay.innerHTML = `
                <div class="command-palette-box logout-confirm-box">
                    <div class="command-palette-prompt" style="margin-bottom:20px">¿Quieres cerrar tu <span class="cp-accent">sesión</span>?</div>
                    <div class="logout-confirm-actions">
                        <button class="btn-secondary" onclick="closeLogoutConfirm()">no.</button>
                        <button class="btn-modal-primary" onclick="confirmLogout()">sí.</button>
                    </div>
                </div>`;
            document.body.appendChild(overlay);
            document.body.classList.add('cp-blur');
        }

        function closeLogoutConfirm() {
            const overlay = document.getElementById('logout-confirm-overlay');
            document.body.classList.remove('cp-blur');
            if (!overlay) return;
            overlay.style.animation = 'modalOverlayOut 0.18s ease both';
            setTimeout(() => overlay.remove(), 170);
        }

        async function confirmLogout() {
            closeLogoutConfirm();
            await handleLogout();
        }

        // `inmediato` al elegir algo: lo que se abre después trae su propia
        // animación, y el buscador desvaneciéndose encima se superponía.
        function closeCommandPalette(inmediato) {
            const overlay = document.getElementById('command-palette-overlay');
            document.body.classList.remove('cp-blur');
            window._dayPrefillDate = null;
            if (!overlay) return;
            if (inmediato) { overlay.remove(); return; }
            overlay.style.animation = 'modalOverlayOut 0.18s ease both';
            setTimeout(() => overlay.remove(), 170);
        }

        // ESC: cierra lo que haya abierto (buscador, modal, confirmación de
        // sesión); si no hay nada abierto, en las mismas condiciones que
        // ENTER/ESPACIO, pregunta si se quiere cerrar sesión.
        document.addEventListener('keydown', function(e) {
            if (e.key !== 'Escape') return;
            if (document.getElementById('logout-confirm-overlay')) { closeLogoutConfirm(); return; }
            if (document.getElementById('command-palette-overlay')) { closeCommandPalette(); return; }
            const modalContainer = document.getElementById('modal-container');
            if (modalContainer && modalContainer.innerHTML.trim() !== '') { closeModal(); return; }
            // Si el ESC ya lo usó algo (cerrar la barra de apuntar, un desplegable, un menú) o nació en un campo de texto,
            // no se pregunta por la sesión: la barra se vaciaba, perdía el foco y acto seguido salía «¿cerrar sesión?».
            if (e.defaultPrevented || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName) || e.target?.isContentEditable) return;
            if (!canUseGlobalShortcut()) return;
            openLogoutConfirm();
        });

        // Con el teclado encima de un botón o un enlace, Intro y Espacio son para él y no para los atajos. Tras un clic de
        // ratón el botón también se queda con el foco, pero ahí el espacio sigue abriendo la barra de apuntar. No vale
        // :focus-visible: el navegador lo enciende con la propia pulsación.
        let conRaton = false, enfocadoConRaton = null;
        document.addEventListener('pointerdown', () => { conRaton = true; }, true);
        document.addEventListener('keydown', () => { conRaton = false; }, true);
        // Las filas que se pulsan con role=button responden también a Enter y a espacio.
        document.addEventListener('keydown', e => {
            const el = e.target;
            if ((e.key !== 'Enter' && e.key !== ' ') || el?.getAttribute?.('role') !== 'button' || el.tagName === 'BUTTON' || el.hasAttribute('onkeydown') || el.dataset.calDate || !el.onclick) return;
            e.preventDefault(); e.stopPropagation();
            el.click();
        }, true);
        document.addEventListener('focusin', e => { enfocadoConRaton = conRaton ? e.target : null; }, true);
        function focoEnControl() {
            const el = document.activeElement;
            return !!el && el !== enfocadoConRaton && el.matches('button, a[href], summary, [role=button], [role=checkbox], [role=switch], [role=tab], [role=option], [role=menuitem], [tabindex]:not([tabindex="-1"])');
        }

        // Condición compartida por los atajos globales: nada de esto debe
        // dispararse si hay un campo con foco, un modal o el buscador ya
        // abiertos, o si todavía estamos en la pantalla de login.
        function canUseGlobalShortcut() {
            const tag = document.activeElement?.tagName;
            if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || document.activeElement?.isContentEditable) return false;
            if (document.getElementById('command-palette-overlay')) return false;
            if (document.getElementById('logout-confirm-overlay')) return false;
            if (currentView === 'estudiar' && typeof estRepaso !== 'undefined' && estRepaso?.cola?.length) return false;
            if (document.querySelector('.centered-message-overlay')) return false;
            if (document.getElementById('modal-container')?.innerHTML.trim()) return false;
            if (document.getElementById('login-screen')?.style.display !== 'none') return false;
            if (!document.getElementById('app')?.classList.contains('ready')) return false;
            return true;
        }

        // Con la confirmación de cierre de sesión abierta, ENTER equivale a
        // pulsar "Sí" — no debe abrir el buscador de navegación.
        document.addEventListener('keydown', function(e) {
            if (e.key !== 'Enter') return;
            const aviso = document.getElementById('logout-confirm-overlay');
            if (!aviso || (aviso.contains(document.activeElement) && focoEnControl())) return;
            e.preventDefault();
            confirmLogout();
        });

        // Igual que con la confirmación de cierre de sesión: con un mensaje
        // centrado abierto (p. ej. "Modo desarrollador activado"), ENTER/ESC
        // lo cierran en vez de colarse hasta el buscador de navegación.
        document.addEventListener('keydown', function(e) {
            if (e.key !== 'Enter' && e.key !== 'Escape') return;
            const overlay = document.querySelector('.centered-message-overlay');
            if (!overlay) return;
            e.preventDefault();
            closeCenteredMessage(overlay);
        });

        // ENTER abre "¿dónde quieres ir?"; ESPACIO abre Apuntar (el mismo que el + del móvil y «+ apuntar.»).
        // Antes abría la captura rápida antigua («¿dónde quieres crear la entrada?»).
        document.addEventListener('keydown', function(e) {
            if (e.defaultPrevented || e.repeat || focoEnControl()) return;
            if (e.key === 'Enter') {
                if (!canUseGlobalShortcut()) return;
                e.preventDefault();
                openCommandPalette('nav');
            } else if (e.key === ' ') {
                if (!canUseGlobalShortcut()) return;
                e.preventDefault();
                // En el ordenador, la barra de abajo (barra.js); sin ella, la hoja de Apuntar de siempre.
                if (!(typeof barraVisible === 'function' && barraVisible() && barraEnfocar())) openApuntar();
            }
        });

        // CTRL + flecha arriba/abajo: salta al apartado inmediatamente
        // anterior/siguiente del menú, sin tener que usar el ratón.
        document.addEventListener('keydown', function(e) {
            if (!e.ctrlKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
            if (!canUseGlobalShortcut()) return;
            // Sigue el orden de la barra lateral tal como la ha dejado la persona (12-12); sin barra, el del menú.
            const barra = [...new Set([...document.querySelectorAll('#sidebar .nav-item[data-view]')].map(b => b.dataset.view))];
            const flat = barra.length ? barra : navSeccionesVisibles().flatMap(s => s.items).map(i => i.view);
            const idx = flat.indexOf(ESTUDIOS_GRUPO.includes(currentView) ? 'studies' : currentView);
            if (idx === -1) return;
            e.preventDefault();
            const nextIdx = e.key === 'ArrowDown' ? Math.min(flat.length - 1, idx + 1) : Math.max(0, idx - 1);
            switchView(flat[nextIdx]);
        });

        // ENTER dentro de un campo de un modal da por completada la
        // entrada (equivale a pulsar el botón principal del modal).
        document.addEventListener('keydown', function(e) {
            if (e.key !== 'Enter' || e.shiftKey) return;
            const el = document.activeElement;
            if (!el || el.tagName !== 'INPUT') return;
            const sheet = el.closest('.modal-sheet');
            if (!sheet) return;
            const btn = sheet.querySelector('.btn-modal-primary');
            if (!btn) return;
            e.preventDefault();
            btn.click();
        });

        // ============================================================
        //  DEFAULT COLORS & CATEGORIES
        // ============================================================
        const DEFAULT_COLORS = [
            '#e74c3c', '#3498db', '#2ecc71', '#f39c12', '#9b59b6',
            '#1abc9c', '#e67e22', '#e84393', '#00b894', '#6c5ce7',
            '#fd79a8', '#0984e3', '#fdcb6e', '#00cec9', '#a29bfe'
        ];

        function getDefaultCategories() {
            return [
                { id: 'cat_general', name: 'General', color: '#6b7280' },
                { id: 'cat_viaje', name: 'Viaje', color: '#e84393' },
                { id: 'cat_proyecto', name: 'Proyecto', color: '#00b894' },
                { id: 'cat_trabajo', name: 'Trabajo', color: '#e67e22' },
                { id: 'cat_libro', name: 'Libro', color: '#3498db' },
                { id: 'cat_pelicula', name: 'Película', color: '#f39c12' },
                { id: 'cat_serie', name: 'Serie', color: '#9b59b6' },
                { id: 'cat_videojuego', name: 'Videojuego', color: '#e74c3c' },
                { id: 'cat_evento', name: 'Evento', color: '#000000' },
                { id: 'cat_restaurante', name: 'Restaurante', color: '#f59e0b' },
                { id: 'cat_lugar', name: 'Lugar', color: '#14b8a6' },
                { id: 'cat_suscripcion', name: 'Suscripción', color: '#0984e3' },
                { id: 'cat_gasto_fijo', name: 'Gasto fijo', color: '#e17055' },
            ];
        }

        // ============================================================
        //  CÓDIGO DE AMIGO (conexión entre cuentas)
        // ============================================================
        let userFriendCode = null;
        // Nombre visible para amigos (independiente del nombre de cuenta / azul
        // bitácora), y recomendaciones de libros/pelis/series/videojuegos que te
        // han hecho tus amigos y aún no has revisado.
        let nombrePublico = null;
        let recomendaciones = [];
        let cultureSharedMode = false;
        // Solicitudes de amistad pendientes que te han enviado (para
        // aceptar/rechazar) y las que tú has enviado y siguen sin resolver.
        let solicitudesRecibidas = [];
        let solicitudesEnviadas = [];

        async function cargarCodigoAmigo() {
            try {
                const { data: { user } } = await sb.auth.getUser();
                if (!user) { userFriendCode = null; return; }
                const { data, error } = await sb.from('codigos_amigo').select('codigo').eq('user_id', user.id).maybeSingle();
                if (error) { console.error('Error cargando el código de amigo:', error); return; }
                userFriendCode = data?.codigo || null;
            } catch (e) {
                console.error('Error cargando el código de amigo:', e);
            }
        }

        function generarCodigoAmigoAleatorio() {
            // Sin 0/O/1/I para evitar confusiones al leerlo o escribirlo a mano.
            const alfabeto = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
            let codigo = '';
            for (let i = 0; i < 8; i++) codigo += alfabeto[Math.floor(Math.random() * alfabeto.length)];
            return codigo;
        }

        async function generarCodigoAmigo() {
            const { data: { user } } = await sb.auth.getUser();
            if (!user) { showToast('Inicia sesión para generar tu código', true); return; }
            const btn = document.getElementById('friend-code-generate-btn');
            if (btn) { btn.disabled = true; btn.textContent = 'Generando...'; }
            try {
                let ultimoError = null;
                for (let intento = 0; intento < 3; intento++) {
                    const codigo = generarCodigoAmigoAleatorio();
                    const { error } = await sb.from('codigos_amigo').insert({ user_id: user.id, codigo });
                    if (!error) { userFriendCode = codigo; ultimoError = null; break; }
                    ultimoError = error;
                    if (error.code !== '23505') break; // solo reintenta si fue una colisión de código único
                }
                if (ultimoError) throw ultimoError;
                if (currentView === 'friends') pintarSocial();
                showToast('Código de amigo generado');
            } catch (e) {
                console.error('Error generando el código de amigo:', e);
                showToast('No se pudo generar el código' + (e?.message ? ': ' + e.message : ''), true);
                if (btn) { btn.disabled = false; btn.textContent = '🔗 Generar código de amigo'; }
            }
        }

        function copiarCodigoAmigo() {
            if (!userFriendCode) return;
            const hecho = () => showToast('Código copiado');
            if (navigator.clipboard?.writeText) {
                navigator.clipboard.writeText(userFriendCode).then(hecho).catch(() => copiarTextoConFallback(userFriendCode, hecho));
            } else {
                copiarTextoConFallback(userFriendCode, hecho);
            }
        }

        function copiarTextoConFallback(texto, onDone) {
            const input = document.createElement('textarea');
            input.value = texto;
            input.style.position = 'fixed';
            input.style.opacity = '0';
            document.body.appendChild(input);
            input.select();
            try { document.execCommand('copy'); onDone(); } catch (e) { console.error(e); }
            input.remove();
        }

        // ------------------------------------------------------------
        //  AMIGOS: añadir por código y listar
        // ------------------------------------------------------------
        let amigos = [];

        async function cargarAmigos() {
            try {
                const { data: { user } } = await sb.auth.getUser();
                if (!user) { amigos = []; return; }
                const { data, error } = await sb.from('amistades')
                    .select('friend_id, friend_nombre, creado_en')
                    .eq('user_id', user.id)
                    .order('creado_en', { ascending: false });
                if (error) { console.error('Error cargando amigos:', error); return; }
                amigos = data || [];

                // El nombre visible (independiente del nombre de cuenta) manda
                // sobre el snapshot guardado en su momento en "amistades", si
                // ese amigo ya se ha puesto uno.
                if (amigos.length) {
                    const ids = amigos.map(a => a.friend_id);
                    const { data: publicos } = await sb.from('perfiles_publicos')
                        .select('user_id, nombre_publico')
                        .in('user_id', ids);
                    const porId = Object.fromEntries((publicos || []).map(p => [p.user_id, p.nombre_publico]));
                    amigos.forEach(a => { a.nombre_visible = porId[a.friend_id] || a.friend_nombre || 'Amigo sin nombre'; });
                    const { data: fotos } = await sb.from('perfiles_fotos').select('user_id, foto, descripcion').in('user_id', ids);
                    const fotoPorId = Object.fromEntries((fotos || []).map(f => [f.user_id, f]));
                    amigos.forEach(a => { a.foto = fotoPorId[a.friend_id]?.foto || null; a.descripcion = fotoPorId[a.friend_id]?.descripcion || ''; });
                }
            } catch (e) {
                console.error('Error cargando amigos:', e);
            }
        }

        function friendAddInputKeydown(e) {
            if (e.key === 'Enter') { e.preventDefault(); anadirAmigoPorCodigo(); }
        }

        async function anadirAmigoPorCodigo() {
            const input = document.getElementById('friend-add-input');
            const codigo = input?.value?.trim().toUpperCase();
            if (!codigo) { showToast('Escribe el código de tu amigo', true); return; }
            const btn = document.getElementById('friend-add-btn');
            if (btn) { btn.disabled = true; btn.textContent = 'enviando...'; }
            try {
                const { data, error } = await sb.rpc('enviar_solicitud_amistad_por_codigo', { p_codigo: codigo });
                if (error) throw error;
                if (input) input.value = '';
                if (data === 'aceptada_directa') {
                    await cargarAmigos();
                    showToast('¡Ya sois amigos! (esa persona ya te había enviado una solicitud)');
                } else {
                    showToast('Solicitud enviada, a la espera de que la acepte');
                }
                if (currentView === 'friends') pintarSocial();
            } catch (e) {
                console.error('Error enviando la solicitud de amistad:', e);
                const msg = e?.message || '';
                let texto;
                if (msg.includes('Código no encontrado')) texto = 'No existe ningún amigo con ese código';
                else if (msg.includes('a ti mismo')) texto = 'Ese es tu propio código';
                else if (msg.includes('Ya sois amigos')) texto = 'Ya sois amigos';
                else if (msg.includes('pendiente de que la acepte')) texto = 'Ya le enviaste una solicitud; está pendiente de que la acepte';
                else texto = 'No se pudo enviar la solicitud' + (msg ? ': ' + msg : '');
                showToast(texto, true);
            } finally {
                if (btn) { btn.disabled = false; btn.textContent = 'añadir.'; }
            }
        }

        async function eliminarAmigo(friendId, nombre) {
            if (!confirm(`¿Eliminar a ${nombre || 'este amigo'}? Dejaréis de estar conectados en Bitácora.`)) return;
            try {
                const { error } = await sb.rpc('eliminar_amigo', { p_friend_id: friendId });
                if (error) throw error;
                amigos = amigos.filter(a => a.friend_id !== friendId);
                if (currentView === 'friends') pintarSocial();
                showToast('Amigo eliminado');
            } catch (e) {
                console.error('Error eliminando amigo:', e);
                showToast('No se pudo eliminar', true);
            }
        }

        // ------------------------------------------------------------
        //  NOMBRE VISIBLE (independiente del nombre de cuenta)
        // ------------------------------------------------------------
        async function cargarNombrePublico() {
            try {
                const { data: { user } } = await sb.auth.getUser();
                if (!user) { nombrePublico = null; return; }
                const { data, error } = await sb.from('perfiles_publicos')
                    .select('nombre_publico').eq('user_id', user.id).maybeSingle();
                if (error) { console.error('Error cargando el nombre visible:', error); return; }
                nombrePublico = data?.nombre_publico || null;
            } catch (e) {
                console.error('Error cargando el nombre visible:', e);
            }
        }

        // ------------------------------------------------------------
        //  VISTA "AMIGOS"
        // ------------------------------------------------------------
        async function loadFriendsViewData() {
            // Social espera a todo para pintar una vez, pero no más de 5 s: antes, una sola consulta lenta dejaba «Cargando...» en todo.
            const todo = Promise.all([cargarCodigoAmigo(), cargarAmigos(), cargarNombrePublico(), cargarSolicitudesAmistad(), cargarGruposGastos(), cargarEventosCompartidos()]);
            const pintar = () => { if (currentView === 'friends') pintarSocial(); };
            const limite = ms => new Promise(ok => setTimeout(ok, ms, 'tarde'));
            if (await Promise.race([todo, limite(5000)]) === 'tarde') {
                pintar();
                if (await Promise.race([todo, limite(10000)]) === 'tarde' && !socialCargado) { socialFallido = true; pintar(); await todo; socialFallido = false; }
            }
            pintar();
        }

        async function cargarSolicitudesAmistad() {
            try {
                const { data: { user } } = await sb.auth.getUser();
                if (!user) { solicitudesRecibidas = []; solicitudesEnviadas = []; return; }
                const { data, error } = await sb.from('solicitudes_amistad')
                    .select('id, remitente_id, destinatario_id, estado, creado_en')
                    .eq('estado', 'pendiente')
                    .or(`remitente_id.eq.${user.id},destinatario_id.eq.${user.id}`)
                    .order('creado_en', { ascending: false });
                if (error) { console.error('Error cargando solicitudes de amistad:', error); return; }
                const todas = data || [];
                const recibidas = todas.filter(s => s.destinatario_id === user.id);
                const enviadas = todas.filter(s => s.remitente_id === user.id);

                const ids = [...new Set([...recibidas.map(s => s.remitente_id), ...enviadas.map(s => s.destinatario_id)])];
                let porId = {};
                if (ids.length) {
                    const { data: publicos } = await sb.from('perfiles_publicos').select('user_id, nombre_publico').in('user_id', ids);
                    porId = Object.fromEntries((publicos || []).map(p => [p.user_id, p.nombre_publico]));
                }
                recibidas.forEach(s => { s.nombre = porId[s.remitente_id] || 'Alguien'; });
                enviadas.forEach(s => { s.nombre = porId[s.destinatario_id] || 'Alguien'; });
                solicitudesRecibidas = recibidas;
                solicitudesEnviadas = enviadas;
            } catch (e) {
                console.error('Error cargando solicitudes de amistad:', e);
            }
        }

        async function responderSolicitudAmistad(id, aceptar) {
            try {
                const { error } = await sb.rpc('responder_solicitud_amistad', { p_solicitud_id: id, p_aceptar: aceptar });
                if (error) throw error;
                await Promise.all([cargarSolicitudesAmistad(), cargarAmigos()]);
                if (currentView === 'friends') pintarSocial();
                if (typeof updateNotifBadge === 'function') updateNotifBadge();
                showToast(aceptar ? 'Amigo añadido' : 'Solicitud rechazada');
            } catch (e) {
                console.error('Error respondiendo a la solicitud de amistad:', e);
                showToast('No se pudo procesar la solicitud' + (e?.message ? ': ' + e.message : ''), true);
            }
        }

