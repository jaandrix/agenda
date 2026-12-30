        // ============================================================
        //  LOAD / SAVE (SUPABASE)
        // ============================================================
        // ============================================================
        //  SIN CONEXIÓN
        //  Copia de los datos en el dispositivo (IndexedDB), por usuario:
        //  `base` es cómo estaban en la nube la última vez que se leyeron
        //  o escribieron (lo mismo que datosBase) y `local`, cómo están en
        //  la app. Sin red, la app arranca con ella; lo que se cambie se
        //  guarda aquí con `pendiente` y, al volver la conexión, saveData
        //  lo fusiona a tres bandas con lo que haya en la nube, igual que
        //  con cualquier otro dispositivo.
        // ============================================================
        let modoSinConexion = false;
        let copiaPendiente = false;
        let copiaUid = null;
        let copiaTemporizador = 0;
        let avisoGuardadoSinConexion = false;
        // Hay un cambio en memoria que el guardado en marcha aún no ha confirmado en la nube. Va en la copia: si la app se
        // cierra a medias, al reabrir se sube (antes se veía en ese dispositivo y no llegaba a los demás).
        let cambiosHechos = 0, cambiosSubidos = 0;
        const quedanCambios = () => cambiosHechos !== cambiosSubidos;
        // Cada escritura de la copia lleva un sello propio: así una pestaña sabe si otra escribió después que ella.
        const copiaPestana = Math.random().toString(36).slice(2);
        let copiaEscrituras = 0;
        let copiaSelloVisto = null;
        // Lo último leído de la nube: la huella de cada bloque y los bloques que no están en datosBase (ver leerNubeConHuellas).
        let nubeVista = null;

        // Cambia el modo y su aviso fijo («sin conexión.» en la barra de
        // arriba del móvil y junto al reloj en el ordenador).
        // Dónde están los datos, en una palabra: solo se queda a la vista lo que no va bien («sin conexión.», «sin
        // guardar.»); «guardando.» sale si tarda y «al día.» un momento al terminar.
        const ESTADO_SYNC_TEXTO = { guardando: 'guardando.', offline: 'sin conexión, guardado aquí.', error: 'sin guardar.', aldia: 'al día.' };
        let estadoSync = '';
        let estadoSyncTemporizador = null;
        function ponerEstadoSync(estado) {
            estadoSync = estado;
            clearTimeout(estadoSyncTemporizador);
            const reloj = document.getElementById('header-clock');
            if (reloj && !document.querySelector('.estado-sync-escritorio')) reloj.insertAdjacentHTML('beforebegin', '<span class="estado-sync estado-sync-escritorio" role="status"></span>');
            document.querySelectorAll('.estado-sync').forEach(el => { el.dataset.estado = estado; el.textContent = ESTADO_SYNC_TEXTO[estado] || ''; });
            if (estado === 'aldia') estadoSyncTemporizador = setTimeout(() => { if (estadoSync === 'aldia') ponerEstadoSync(''); }, 2000);
        }

        function marcarConexion(sinRed) {
            sinRed = !!sinRed;
            document.body.classList.toggle('sin-red', sinRed);
            if (sinRed) ponerEstadoSync('offline');
            else if (estadoSync === 'offline') ponerEstadoSync('aldia');
            if (sinRed === modoSinConexion) return;
            modoSinConexion = sinRed;
            if (appInitialized) repintarTrasModal();
        }

        function esErrorDeRed(e) {
            if (navigator.onLine === false) return true;
            const t = String(e?.message || e?.name || e || '');
            return /failed to fetch|networkerror|network request failed|load failed|fetch failed|AuthRetryableFetchError|the internet connection appears to be offline/i.test(t);
        }

        // La sesión que Supabase guarda en el dispositivo: permite entrar ya con la copia local, también sin red, y
        // comprobar la sesión después. Sin sesión guardada no se entra, haya red o no.
        const sesionGuardadaLocal = () => sesionGuardada()?.user || null;
        function sesionGuardada() {
            try {
                for (const k of Object.keys(localStorage)) {
                    if (!/^sb-.+-auth-token$/.test(k)) continue;
                    const s = JSON.parse(localStorage.getItem(k) || 'null');
                    if (s?.user?.id) return s;
                    if (s?.currentSession?.user?.id) return s.currentSession;
                }
            } catch (_) { /* sin almacenamiento */ }
            return null;
        }

        // Al salir no queda nada de la cuenta en el dispositivo: ni la copia, ni la sesión, ni lo que recuerda el navegador,
        // salvo lo que es del aparato (tema, letra). La página se recarga después (resetToLoginScreen).
        const RECUERDOS_DEL_APARATO = /^(bitacora_theme|bitacora_font|bitacora_tamano_letra|bitacora-borde-a-borde|bitacora-franja-estable|bitacora-instalar-visto|bitacora-version-clasica|bitacora-uso-no-contar|bitacora-uso-dia|bitacora-apuntar-ayuda-vista|bitacora-amigo|bitacora-despensa-pendiente)$/;
        function dejarDeCopiar() {
            clearTimeout(copiaTemporizador);
            copiaUid = null;
            datosBase = null;
            nubeVista = null;
        }
        async function olvidarDispositivo(uid) {
            uid = uid || copiaUid;
            dejarDeCopiar();
            try {
                Object.keys(localStorage).forEach(k => { if (/^sb-.+-auth-token/.test(k) || (/^bitacora/i.test(k) && !RECUERDOS_DEL_APARATO.test(k))) localStorage.removeItem(k); });
                // Las demás pestañas de este navegador dejan también la cuenta (y no vuelven a escribir su copia).
                if (uid) { localStorage.setItem('bitacora-salida', uid + ' ' + Date.now()); localStorage.removeItem('bitacora-salida'); }
                sessionStorage.clear();
            } catch (_) { /* sin almacenamiento */ }
            if (uid) await borrarCopiaLocal(uid);
        }
        async function borrarCopiaLocal(uid) {
            if (equipoAjeno()) return;
            try {
                const db = await copiaDb();
                await new Promise((ok, mal) => {
                    const t = db.transaction('copias', 'readwrite');
                    [uid, uid + ':sello', 'importaciones-' + uid].forEach(k => t.objectStore('copias').delete(k));
                    t.oncomplete = ok;
                    t.onerror = () => mal(t.error);
                });
            } catch (e) { console.error('No se pudo borrar la copia local:', e); }
        }
        window.addEventListener('storage', e => {
            if (e.key !== 'bitacora-salida' || !e.newValue || !copiaUid || e.newValue.split(' ')[0] !== copiaUid) return;
            dejarDeCopiar();
            resetToLoginScreen();
        });
        // Antes de salir: true si hay algo que solo está en este dispositivo, tras intentar subirlo.
        async function quedaSinSubir() {
            if (!copiaUid) return false;
            const enCopia = async () => { const s = await leerSelloCopia(copiaUid); return !!s?.pendiente && s.sello !== copiaSelloVisto; };
            if (!copiaPendiente && !quedanCambios() && !await enCopia()) return false;
            await Promise.race([saveData().catch(() => {}), new Promise(ok => setTimeout(ok, 12000))]);
            return copiaPendiente || quedanCambios() || await enCopia();
        }

        // La copia leída para decidir el arranque se guarda para loadData: leerla dos veces era copiar los datos dos veces.
        let copiaArranque = null;
        async function copiaLocalLista(uid) {
            const copia = await leerCopiaLocal(uid);
            copiaArranque = copia;
            return !!(copia?.base && copia.local);
        }

        // En la PWA del iPhone, abrir IndexedDB a veces no responde nunca (ni éxito ni error): el arranque se quedaba
        // esperando para siempre, en negro (30-10). Ahora tiene 2,5 s y, si no, se sigue sin copia (los datos vienen de
        // la nube). Una sola conexión para toda la sesión: abrir una por guardado era lo que más fácil la bloqueaba.
        let copiaDbAbierta = null;
        function copiaDb() {
            if (equipoAjeno()) return Promise.reject(new Error('en un ordenador ajeno no hay copia'));
            if (copiaDbAbierta) return copiaDbAbierta;
            copiaDbAbierta = new Promise((ok, mal) => {
                const tope = setTimeout(() => mal(new Error('IndexedDB no responde')), 2500);
                let r;
                try { r = indexedDB.open('bitacora-copia', 1); } catch (e) { clearTimeout(tope); mal(e); return; }
                r.onupgradeneeded = () => r.result.createObjectStore('copias');
                r.onsuccess = () => {
                    clearTimeout(tope);
                    const db = r.result;
                    db.onversionchange = () => { db.close(); copiaDbAbierta = null; };
                    db.onclose = () => { copiaDbAbierta = null; };
                    ok(db);
                };
                r.onerror = () => { clearTimeout(tope); mal(r.error); };
                r.onblocked = () => { clearTimeout(tope); mal(new Error('IndexedDB bloqueada')); };
            });
            copiaDbAbierta.catch(() => { copiaDbAbierta = null; });
            return copiaDbAbierta;
        }

        async function leerCopiaLocal(uid) {
            if (equipoAjeno()) return null;
            try {
                const db = await copiaDb();
                return await new Promise((ok, mal) => {
                    const r = db.transaction('copias').objectStore('copias').get(uid);
                    r.onsuccess = () => { if (r.result?.sello) copiaSelloVisto = r.result.sello; ok(r.result || null); };
                    r.onerror = () => mal(r.error);
                });
            } catch (e) { console.error('No se pudo leer la copia local:', e); return null; }
        }

        async function leerSelloCopia(uid) {
            try {
                const db = await copiaDb();
                return await new Promise((ok, mal) => {
                    const r = db.transaction('copias').objectStore('copias').get(uid + ':sello');
                    r.onsuccess = () => ok(r.result || null);
                    r.onerror = () => mal(r.error);
                });
            } catch (_) { return null; }
        }

        // Otra pestaña dejó en la copia cambios sin subir: se funden con los de esta (la base común es la más antigua de las
        // dos) y pasan también a la memoria. Antes la última pestaña que se cerraba borraba lo apuntado en la otra.
        function fundirCopiaAjena(ajena) {
            if (!ajena?.base || !ajena.local || !datosBase) return;
            const masAntigua = (ajena.baseCuando || 0) <= datosBaseCuando ? ajena.base : datosBase;
            let cambiado = false;
            Object.entries(DATOS_SINCRONIZADOS).forEach(([k, [leer, escribir]]) => {
                const local = leer();
                const v = fundirBloque(k, masAntigua[k], local, ajena.local[k]);
                if (v !== undefined && !mismoValor(v, local)) { escribir(v); cambiado = true; }
            });
            if ((ajena.baseCuando || 0) > datosBaseCuando) { datosBase = ajena.base; datosBaseCuando = ajena.baseCuando; nubeVista = null; }
            if (ajena.pendiente === true) copiaPendiente = true;
            else cambiosHechos++;
            if (cambiado) setTimeout(() => { invalidarCachesDerivadas(); repintarTrasModal(); }, 0);
            if (navigator.onLine !== false && !modoSinConexion) setTimeout(() => saveData().catch(e => console.error(e)), 0);
        }

        async function guardarCopiaLocal() {
            if (!copiaUid || !datosBase || equipoAjeno()) return;
            const uid = copiaUid;
            try {
                const db = await copiaDb();
                await new Promise((ok, mal) => {
                    const t = db.transaction('copias', 'readwrite'), almacen = t.objectStore('copias');
                    const escribir = () => {
                        // Mientras se abría la base se pudo cerrar la sesión: entonces no se escribe nada.
                        if (copiaUid !== uid || !datosBase) return;
                        const local = {};
                        Object.entries(DATOS_SINCRONIZADOS).forEach(([k, [leer]]) => { local[k] = leer(); });
                        const sello = copiaPestana + ':' + (++copiaEscrituras);
                        const pendiente = copiaPendiente ? true : quedanCambios() ? 'sin-subir' : false;
                        // IndexedDB ya copia lo que guarda: pasarlo antes por JSON era copiarlo todo dos veces. Solo si algo
                        // no se puede copiar así (un valor raro dentro de los datos) se vuelve al JSON.
                        const copia = { uid, cuando: Date.now(), base: datosBase, baseCuando: datosBaseCuando, nube: nubeVista, local, apuntes, pendiente, sello };
                        try { almacen.put(copia, uid); }
                        catch (e) { almacen.put(JSON.parse(JSON.stringify(copia)), uid); }
                        almacen.put({ sello, pendiente }, uid + ':sello');
                        copiaSelloVisto = sello;
                    };
                    const s = almacen.get(uid + ':sello');
                    s.onsuccess = () => {
                        if (!s.result?.pendiente || s.result.sello === copiaSelloVisto) { escribir(); return; }
                        const c = almacen.get(uid);
                        c.onsuccess = () => { try { fundirCopiaAjena(c.result); } catch (e) { console.error(e); } escribir(); };
                    };
                    t.oncomplete = ok;
                    t.onerror = () => mal(t.error);
                });
            } catch (e) { console.error('No se pudo guardar la copia local:', e); }
        }

        // Escribir la copia entera en cada guardado sería caro: se agrupa.
        function programarCopiaLocal(espera = 1500) {
            clearTimeout(copiaTemporizador);
            copiaTemporizador = setTimeout(() => (window.requestIdleCallback || (f => setTimeout(f, 0)))(guardarCopiaLocal, { timeout: 3000 }), espera);
        }

        async function volverAConectar() {
            if (!copiaUid || navigator.onLine === false) return;
            if (!modoSinConexion && !copiaPendiente) return;
            await authConRed(() => sb.auth.getSession()).catch(() => {});
            if (copiaPendiente) saveData().catch(e => console.error(e));
            else { marcarConexion(false); sincronizarDesdeNube(); }
        }
        window.addEventListener('online', () => setTimeout(volverAConectar, 1200));
        // iOS puede cerrar la app en segundo plano sin avisar: la copia se
        // escribe ya al salir, sin esperar al temporizador.
        document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && copiaUid) { clearTimeout(copiaTemporizador); guardarCopiaLocal(); } });
        window.addEventListener('pagehide', () => { if (copiaUid) { clearTimeout(copiaTemporizador); guardarCopiaLocal(); } });

        async function loadData() {
            let sinFila = false;
            try {
                let user = usuarioArranque;
                usuarioArranque = null;
                if (!user) {
                    const { data: u, error: errorUsuario } = await authConRed(() => sb.auth.getUser());
                    user = u?.user || null;
                    if (!user && esErrorDeRed(errorUsuario)) user = sesionGuardadaLocal();
                }
                if (!user) {
                    entries = [];
                    categories = getDefaultCategories();
                    notes = [];
                    prompts = [];
                    userName = '';
                    filteredEntries = [];
                    investmentData = { initial: 0, rate: 7, monthly: 0 };
                    return true;
                }
                copiaUid = user.id;
                let saved;
                const copia = copiaArranque?.uid === user.id ? copiaArranque : await leerCopiaLocal(user.id);
                copiaArranque = null;
                // Con copia en el dispositivo se pinta ya con ella y la nube llega después (sincronizarDesdeNube la
                // funde a tres bandas, como cualquier otro dispositivo): la primera pantalla no espera a la red.
                const deCopia = !!(copia && copia.pendiente !== true && copia.base && copia.local);
                let leida = null, error = null;
                // leer_bitacora solo responde con sesión: una lectura sin ella da error. Con la consulta suelta venía vacía,
                // como si la cuenta fuera nueva, y el siguiente guardado podía poner a cero parte de Finanzas.
                if (!deCopia) try { leida = await leerNubeConHuellas(user.id, true); } catch (e) { error = e; }
                if (error && !(esErrorDeRed(error) && copia)) throw error;
                if (deCopia) {
                    ponerDatosBase(copia.base, copia.baseCuando);
                    nubeVista = copia.nube || null;
                    saved = { ...copia.local, apuntes: copia.apuntes };
                    copiaPendiente = false;
                    marcarConexion(false);
                    // La app se cerró con un guardado a medias: se sube al empezar, sin esperar al siguiente cambio.
                    if (copia.pendiente) setTimeout(() => saveData().catch(e => console.error(e)), 0);
                    else setTimeout(() => { ultimaSincronizacion = 0; sincronizarDesdeNube(); }, 0);
                } else if (copia?.pendiente || error) {
                    // Sin red, o con cambios hechos sin conexión que aún no
                    // llegaron a la nube: se arranca con la copia. Si hay red,
                    // el saveData de init los fusiona con la nube.
                    ponerDatosBase(copia.base, copia.baseCuando);
                    nubeVista = copia.nube || null;
                    saved = { ...copia.local, apuntes: copia.apuntes };
                    copiaPendiente = !!copia.pendiente;
                    marcarConexion(!!error);
                } else {
                    saved = leida.data;
                    sinFila = !leida.hayFila;
                    ponerDatosBase(baseDe(saved));
                    nubeVista = vistaDeNube(leida);
                    marcarConexion(false);
                    programarCopiaLocal(400);
                }
                entries = saved.entries || [];
                // Lo que apuntó la IA con el punto medio («valle · maria») pasa a comas, una vez.
                entries.forEach(e => ['title', 'notes', 'place', 'companions'].forEach(k => { if (typeof e[k] === 'string' && e[k].includes('·')) e[k] = e[k].replace(/\s*·\s*/g, ', '); }));
                normalizeWorkCotizationData();
                categories = saved.categories || getDefaultCategories();
                // El rosa de "Evento" (en cualquiera de sus dos tonos
                // anteriores) pasa a negro — a quien ya tuviera la categoría
                // creada se le actualiza sola, una única vez.
                const eventCat = categories.find(c => c.id === 'cat_evento');
                if (eventCat && (eventCat.color === '#ec4899' || eventCat.color === '#f9a8d4')) eventCat.color = '#000000';
                notes = saved.notes || [];
                prompts = saved.prompts || [];
                userName = saved.userName || '';
                investmentData = saved.investmentData || { initial: 0, rate: 7, monthly: 0 };
                migrateInvestmentData();
                inbox = saved.inbox || [];
                registroConector = Array.isArray(saved.registroConector) ? saved.registroConector : [];
                analisisIA = saved.analisisIA || null;
                preferenciasAvisos = (saved.preferenciasAvisos && typeof saved.preferenciasAvisos === 'object') ? saved.preferenciasAvisos : {};
                ciudadTiempo = saved.ciudadTiempo || null;
                pedidos = Array.isArray(saved.pedidos) ? saved.pedidos : [];
                hansei = Array.isArray(saved.hansei) ? saved.hansei : [];
                apartadosConfig = (saved.apartadosConfig && typeof saved.apartadosConfig === 'object') ? saved.apartadosConfig : null;
                perfilLaboral = (saved.perfilLaboral && typeof saved.perfilLaboral === 'object') ? saved.perfilLaboral : null;
                perfilPersonal = (saved.perfilPersonal && typeof saved.perfilPersonal === 'object') ? saved.perfilPersonal : null;
                profesorado = (saved.profesorado && typeof saved.profesorado === 'object') ? saved.profesorado : null;
                agendaLaboral = (saved.agendaLaboral && typeof saved.agendaLaboral === 'object') ? saved.agendaLaboral : null;
                centroCarrera = (saved.centroCarrera && typeof saved.centroCarrera === 'object') ? saved.centroCarrera : null;
                listaCompra = (saved.listaCompra && typeof saved.listaCompra === 'object') ? saved.listaCompra : null;
                estudiar = (saved.estudiar && typeof saved.estudiar === 'object') ? saved.estudiar : null;
                avisoDiarioVisto = typeof saved.avisoDiarioVisto === 'string' ? saved.avisoDiarioVisto : null;
                apuntesRecientes = Array.isArray(saved.apuntesRecientes) ? saved.apuntesRecientes : [];
                calendarioFeedVersion = Number(saved.calendarioFeedVersion) || 0;
                bienvenida = saved.bienvenida || null;
                servicios = (saved.servicios && typeof saved.servicios === 'object') ? saved.servicios : {};
                listasPanorama = Array.isArray(saved.listasPanorama) ? saved.listasPanorama : [];
                papelera = Array.isArray(saved.papelera) ? saved.papelera : [];
                financeIncome = saved.financeIncome || { current: 0, next: 0 };
                financeProfile = saved.financeProfile || {
                    cash: 0, cashTarget: 0, invested: 0, investedTarget: 0,
                    emergency: 0, emergencyTarget: 0, vacation: 0, vacationTarget: 0,
                    salaryForecast: {}, history: []
                };
                financeProfile.salaryForecast = financeProfile.salaryForecast || {};
                financeProfile.history = Array.isArray(financeProfile.history) ? financeProfile.history : [];
                financeProfile.oneOffIncome = Array.isArray(financeProfile.oneOffIncome) ? financeProfile.oneOffIncome : [];
                financeProfile.movements = Array.isArray(financeProfile.movements) ? financeProfile.movements : [];
                financeProfile.customAccounts = Array.isArray(financeProfile.customAccounts) ? financeProfile.customAccounts : [];
                financeProfile.salaryReal = (financeProfile.salaryReal && typeof financeProfile.salaryReal === 'object') ? financeProfile.salaryReal : {};
                financeProfile.investmentContributions = Array.isArray(financeProfile.investmentContributions) ? financeProfile.investmentContributions : [];
                financeProfile.chartSeries = Array.isArray(financeProfile.chartSeries) ? financeProfile.chartSeries : [];
                financeProfile.budgets = (financeProfile.budgets && typeof financeProfile.budgets === 'object') ? financeProfile.budgets : {};
                financeProfile.savingsGoals = Array.isArray(financeProfile.savingsGoals) ? financeProfile.savingsGoals : [];
                financeProfile.recordatorioDia = Number.isFinite(financeProfile.recordatorioDia) ? financeProfile.recordatorioDia : null;
                financeProfile.ultimoCierreMensual = financeProfile.ultimoCierreMensual || null;
                financePro = saved.financePro || { enabled: true };
                // Solo existe un sistema de finanzas; enabled se conserva por los datos ya guardados.
                financePro.enabled = true;
                financePro.accounts = (financePro.accounts && typeof financePro.accounts === 'object') ? financePro.accounts : {};
                ['efectivo', 'bancos', 'online'].forEach(k => {
                    financePro.accounts[k] = financePro.accounts[k] || { name: k[0].toUpperCase() + k.slice(1), balance0: 0 };
                });
                financePro.categories = Array.isArray(financePro.categories) && financePro.categories.length ? financePro.categories : financeProDefaultCategories();
                // Categorías nuevas (Inversiones/Coleccionables/Gasolina como
                // gasto) — se añaden a cuentas que ya tenían categorías
                // guardadas de antes, sin tocar las que el usuario ya tiene.
                financeProDefaultCategories().forEach(def => {
                    if (!financePro.categories.some(c => c.id === def.id)) financePro.categories.push(def);
                });
                // "Regalos" pasa a llamarse "Aportaciones" — renombra la
                // categoría ya existente en la cuenta (una sola vez), no
                // solo la etiqueta por defecto para cuentas nuevas.
                const cat_regalo = financePro.categories.find(c => c.id === 'cat_regalo');
                if (cat_regalo && cat_regalo.name === 'Regalos') cat_regalo.name = 'Aportaciones';
                financePro.transactions = Array.isArray(financePro.transactions) ? financePro.transactions : [];
                financePro.categoryBudgets = (financePro.categoryBudgets && typeof financePro.categoryBudgets === 'object') ? financePro.categoryBudgets : {};
                financePro.rules = Array.isArray(financePro.rules) ? financePro.rules : [];
                financePro.programados = Array.isArray(financePro.programados) ? financePro.programados : [];
                // Migración: los antiguos "ingresos puntuales" pasan a formar parte
                // del registro unificado de movimientos (una sola vez).
                if (financeProfile.oneOffIncome.length && !financeProfile._oneOffMigrated) {
                    financeProfile.movements = [
                        ...financeProfile.oneOffIncome.map(x => ({
                            id: x.id || ('income_' + Date.now() + Math.random().toString(36).slice(2, 6)),
                            type: 'income', label: x.label, amount: Number(x.amount) || 0,
                            date: x.date, addedToCash: !!x.addedToCash
                        })),
                        ...financeProfile.movements
                    ];
                    financeProfile._oneOffMigrated = true;
                }
                // Si aún no existe una cifra manual para inversiones, tomamos como
                // punto de partida el valor real de la cartera ya registrada.
                if (!(Number(financeProfile.invested) > 0) && typeof portfolioCurrentValue === 'function') {
                    financeProfile.invested = portfolioCurrentValue();
                }
                plannedTrips = saved.plannedTrips || [];
                // Migración única: el antiguo "Organizador de Viajes" (viajes
                // planeados aparte, con una sola checklist) se retira — cada uno
                // pasa a ser un viaje normal con su propio Gestor de viajes, y su
                // checklist se conserva como una lista llamada "Preparativos".
                if (plannedTrips.length) {
                    plannedTrips.forEach(pt => {
                        // Por si la migración se repitiera antes de que el borrado de
                        // plannedTrips llegara a guardarse (recarga rápida): no duplicar.
                        if (pt.id && entries.some(e => e.id === pt.id)) return;
                        entries.push({
                            id: pt.id || ('entry_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7)),
                            type: 'travel',
                            title: pt.title || 'Viaje',
                            destination: pt.destination || '',
                            startDate: pt.startDate || '',
                            endDate: pt.endDate || '',
                            companions: '',
                            notes: '',
                            expenses: [],
                            places: [],
                            itinerario: [],
                            listas: (pt.checklist && pt.checklist.length) ? [{
                                id: 'lista_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
                                nombre: 'Preparativos',
                                items: pt.checklist.map(c => ({ id: 'item_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), texto: c.text, hecho: !!c.done }))
                            }] : [],
                            createdAt: pt.createdAt || new Date().toISOString()
                        });
                    });
                    plannedTrips = [];
                    filteredEntries = [...entries];
                    // Se guarda de inmediato para que el borrado de plannedTrips
                    // quede en la nube y la migración no se repita en la próxima
                    // carga (si no, cada recarga duplicaría los viajes migrados).
                    if (typeof saveData === 'function') saveData().catch(e => console.error('Error guardando tras migrar viajes planeados:', e));
                }
                apuntes = saved.apuntes || [];
                weeklyTasks = Array.isArray(saved.weeklyTasks) ? saved.weeklyTasks : [];
                cultureLists = Array.isArray(saved.cultureLists) ? saved.cultureLists : [];
                habits = Array.isArray(saved.habits) ? saved.habits : [];
                habits.forEach(h => { h.completadas = h.completadas && typeof h.completadas === 'object' ? h.completadas : {}; });
                collectibleCategories = Array.isArray(saved.collectibleCategories) && saved.collectibleCategories.length
                    ? saved.collectibleCategories
                    : [{ id: 'cat_cartas', name: 'Cartas' }, { id: 'cat_videojuegos', name: 'Videojuegos' }];
                collectibles = Array.isArray(saved.collectibles) ? saved.collectibles : [];
                dayPlanner = migratePlannerData(saved.dayPlanner);
                recurringTasks = Array.isArray(saved.recurringTasks) ? saved.recurringTasks : [];
                recurringTasks.forEach(t => { t.completadas = t.completadas && typeof t.completadas === 'object' ? t.completadas : {}; });
                dailyEffort = (saved.dailyEffort && typeof saved.dailyEffort === 'object') ? saved.dailyEffort : {};
                financeProfile.chartHistory = Array.isArray(financeProfile.chartHistory) ? financeProfile.chartHistory : [];
                financeProfile.forecastProfile = financeProfile.forecastProfile || { salary: 0, contractMonths: 0, emergencyMonthlyPlan: 0, vacationMonthlyPlan: 0, investMonthlyPlan: 0 };
                blurFinances = !!saved.blurFinances;
                studies = (saved.studies && typeof saved.studies === 'object') ? saved.studies : { subjects: [], schedule: { lun: [], mar: [], mie: [], jue: [], vie: [], sab: [], dom: [] }, notes: '' };
                studies.subjects = Array.isArray(studies.subjects) ? studies.subjects : [];
                studies.schedule = studies.schedule && typeof studies.schedule === 'object' ? studies.schedule : {};
                STUDIES_DAYS.forEach(d => { studies.schedule[d.key] = Array.isArray(studies.schedule[d.key]) ? studies.schedule[d.key] : []; });
                studies.quickNotes = Array.isArray(studies.quickNotes) ? studies.quickNotes : [];
                if (typeof studies.notes === 'string' && studies.notes.trim() && !studies.quickNotes.length) {
                    studies.quickNotes.push({ id: 'qn_migrated_' + Date.now(), text: studies.notes.trim(), createdAt: new Date().toISOString() });
                }
                delete studies.notes;
                links = Array.isArray(saved.links) ? saved.links : [];
                linkCategories = Array.isArray(saved.linkCategories) ? saved.linkCategories : [];
                resetDayPlannerIfNeeded();
                // Los trabajos con fecha que ya existían antes de que el
                // Planificador supiera reflejarlos también aparecen ahí
                // (idempotente: no duplica los que ya se hubieran creado).
                studies.subjects.forEach(s => (s.assignments || []).forEach(item => { if (item.date) syncAssignmentPlannerItem(s, item); }));
            } catch (e) {
                console.error('Error cargando datos de Supabase:', e);
                return false;
            }
            if (!categories || categories.length === 0) categories = getDefaultCategories();
            categories.forEach(c => { if (!c.id) c.id = 'cat_' + Date.now() + '_' + Math.random().toString(36).substr(2,
                    6); });
            // Cuenta sin nada guardado: la base son los valores de fábrica. Si la nube contestó vacía por error, el siguiente
            // guardado los ve como lo que son (algo que aquí nadie ha tocado) y manda lo que haya de verdad en la cuenta.
            if (sinFila) ponerDatosBase(baseDe(Object.fromEntries(Object.entries(DATOS_SINCRONIZADOS).map(([k, [leer]]) => [k, leer()]))));
            filteredEntries = [...entries];
            invalidarCachesDerivadas();
            updatePageTitle();
            return true;
        }

        // Apuntes se edita en una página independiente. Para evitar que una
        // Bitácora abierta con datos antiguos sobrescriba los apuntes recién
        // guardados, solo usamos la copia local de "apuntes" cuando procede
        // de una importación explícita. En el resto de guardados conservamos
        // siempre la versión más reciente que haya en Supabase.
        let apuntesDirty = false;
        let apuntesRevision = 0;
        // ============================================================
        //  FUSIÓN CON LA NUBE
        //  Cada dispositivo guarda en datosBase cómo estaban sus datos en
        //  la nube la última vez que los leyó o escribió. Al guardar (o al
        //  volver a la app) se fusiona a tres bandas, apartado por apartado:
        //  lo que solo cambió aquí gana, lo que solo cambió en la nube se
        //  respeta, y en las listas con id (eventos, movimientos, tareas...)
        //  se combinan los elementos uno a uno. Antes cada apartado se
        //  escribía entero con lo que hubiera en memoria, y un dispositivo
        //  que llevaba rato abierto borraba lo que otro (o Claude) acababa
        //  de añadir: así se perdieron dos eventos el 2026-10-06.
        // ============================================================
        const DATOS_SINCRONIZADOS = {
            entries: [() => entries, v => { entries = v; filteredEntries = [...v]; }],
            categories: [() => categories, v => { categories = v; }],
            userName: [() => userName, v => { userName = v; }],
            investmentData: [() => investmentData, v => { investmentData = v; }],
            notes: [() => notes, v => { notes = v; }],
            prompts: [() => prompts, v => { prompts = v; }],
            inbox: [() => inbox, v => { inbox = v; }],
            registroConector: [() => registroConector, v => { registroConector = v; }],
            analisisIA: [() => analisisIA, v => { analisisIA = v; }],
            preferenciasAvisos: [() => preferenciasAvisos, v => { preferenciasAvisos = v; }],
            ciudadTiempo: [() => ciudadTiempo, v => { ciudadTiempo = v; }],
            financeIncome: [() => financeIncome, v => { financeIncome = v; }],
            financeProfile: [() => financeProfile, v => { financeProfile = v; }],
            financePro: [() => financePro, v => { financePro = v; }],
            plannedTrips: [() => plannedTrips, v => { plannedTrips = v; }],
            weeklyTasks: [() => weeklyTasks, v => { weeklyTasks = v; }],
            cultureLists: [() => cultureLists, v => { cultureLists = v; }],
            habits: [() => habits, v => { habits = v; }],
            collectibleCategories: [() => collectibleCategories, v => { collectibleCategories = v; }],
            collectibles: [() => collectibles, v => { collectibles = v; }],
            dayPlanner: [() => dayPlanner, v => { dayPlanner = v; }],
            recurringTasks: [() => recurringTasks, v => { recurringTasks = v; }],
            dailyEffort: [() => dailyEffort, v => { dailyEffort = v; }],
            studies: [() => studies, v => { studies = v; }],
            links: [() => links, v => { links = v; }],
            linkCategories: [() => linkCategories, v => { linkCategories = v; }],
            blurFinances: [() => blurFinances, v => { blurFinances = v; }],
            pedidos: [() => pedidos, v => { pedidos = v; }],
            hansei: [() => hansei, v => { hansei = v; }],
            apartadosConfig: [() => apartadosConfig, v => { apartadosConfig = v; }],
            perfilLaboral: [() => perfilLaboral, v => { perfilLaboral = v; }],
            perfilPersonal: [() => perfilPersonal, v => { perfilPersonal = (v && typeof v === 'object') ? v : null; }],
            profesorado: [() => profesorado, v => { profesorado = v; }],
            agendaLaboral: [() => agendaLaboral, v => { agendaLaboral = v; }],
            centroCarrera: [() => centroCarrera, v => { centroCarrera = v; }],
            listaCompra: [() => listaCompra, v => { listaCompra = v; }],
            estudiar: [() => estudiar, v => { estudiar = v; }],
            avisoDiarioVisto: [() => avisoDiarioVisto, v => { avisoDiarioVisto = v; }],
            apuntesRecientes: [() => apuntesRecientes, v => { apuntesRecientes = Array.isArray(v) ? v : []; }],
            calendarioFeedVersion: [() => calendarioFeedVersion, v => { calendarioFeedVersion = Number(v) || 0; }],
            bienvenida: [() => bienvenida, v => { bienvenida = v; }],
            servicios: [() => servicios, v => { servicios = (v && typeof v === 'object') ? v : {}; }],
            listasPanorama: [() => listasPanorama, v => { listasPanorama = Array.isArray(v) ? v : []; }],
            papelera: [() => papelera, v => { papelera = Array.isArray(v) ? v : []; }]
        };
        let datosBase = null;
        let datosBaseCuando = 0;
        function ponerDatosBase(base, cuando) { datosBase = base; datosBaseCuando = cuando || Date.now(); }
        const baseDe = nube => Object.fromEntries(Object.keys(DATOS_SINCRONIZADOS).map(k => [k, clonarDatos(nube[k])]));
        const clonarDatos = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
        // Comparación sin depender del orden de las claves: la nube (jsonb)
        // devuelve los objetos con las claves en otro orden que la memoria.
        // Recorre los dos valores a la vez y para en la primera diferencia: ordenar y pasar todo a texto era lo más lento de
        // guardar en el móvil. Los valores se miran como los guarda JSON (sin `undefined`, NaN como null, fechas en texto).
        function mismoValor(a, b) {
            if (a === b) return true;
            if (a && typeof a.toJSON === 'function') a = a.toJSON();
            if (b && typeof b.toJSON === 'function') b = b.toJSON();
            if (typeof a === 'number' && !Number.isFinite(a)) a = null;
            if (typeof b === 'number' && !Number.isFinite(b)) b = null;
            if (a === b) return true;
            if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
            if (Array.isArray(a) || Array.isArray(b)) {
                if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
                for (let i = 0; i < a.length; i++) if (!mismoValor(a[i] === undefined ? null : a[i], b[i] === undefined ? null : b[i])) return false;
                return true;
            }
            let n = 0;
            for (const k in a) if (a[k] !== undefined) { if (b[k] === undefined || !mismoValor(a[k], b[k])) return false; n++; }
            for (const k in b) if (b[k] !== undefined) n--;
            return n === 0;
        }
        const esObjetoPlano = v => !!v && typeof v === 'object' && !Array.isArray(v);
        const idsUnicos = a => a.every(x => esObjetoPlano(x) && x.id != null) && new Set(a.map(x => String(x.id))).size === a.length;

        function fusionarTresBandas(base, local, nube) {
            if (mismoValor(local, base)) return nube;
            if (mismoValor(nube, base) || mismoValor(local, nube)) return local;
            if (esObjetoPlano(local) && esObjetoPlano(nube)) {
                const b = esObjetoPlano(base) ? base : {};
                const r = {};
                new Set([...Object.keys(local), ...Object.keys(nube)]).forEach(k => {
                    const v = fusionarTresBandas(b[k], local[k], nube[k]);
                    if (v !== undefined) r[k] = v;
                });
                return r;
            }
            if (Array.isArray(local) && Array.isArray(nube) && (local.length || nube.length) && idsUnicos(local) && idsUnicos(nube)) {
                const mapa = a => new Map((Array.isArray(a) ? a : []).filter(esObjetoPlano).map(x => [String(x.id), x]));
                const B = mapa(base), L = mapa(local), N = mapa(nube);
                const decidir = id => {
                    const b = B.get(id), l = L.get(id), n = N.get(id);
                    if (l && n) return fusionarTresBandas(b, l, n);
                    // Solo está en un lado: o es nuevo, o el otro lado lo
                    // borró; un borrado gana salvo que este lado lo cambiara.
                    const unico = l || n;
                    return b && mismoValor(unico, b) ? undefined : unico;
                };
                const r = [], vistos = new Set();
                [...local, ...nube].forEach(x => {
                    const id = String(x.id);
                    if (vistos.has(id)) return;
                    vistos.add(id);
                    const v = decidir(id);
                    if (v !== undefined) r.push(v);
                });
                return r;
            }
            if (Array.isArray(local) && Array.isArray(nube) && Array.isArray(base)) return fusionarListaSinId(base, local, nube);
            return local;
        }

        // Listas sin id (clases del horario, compras de una posición, hitos): antes ganaba entera la de este dispositivo y se
        // perdía lo añadido en el otro. Con las tres del mismo largo se comparan puesto a puesto (listas de tamaño fijo);
        // si no, se quita lo que la nube quitó y se añade lo que añadió.
        function fusionarListaSinId(base, local, nube) {
            if (base.length > 2000 || local.length > 2000 || nube.length > 2000) return local;
            if (local.length === base.length && nube.length === base.length) {
                const choca = i => !mismoValor(local[i], base[i]) && !mismoValor(nube[i], base[i]) && !mismoValor(local[i], nube[i]);
                const desplazada = lista => lista.some((x, i) => !mismoValor(x, base[i]) && base.some((y, j) => j !== i && mismoValor(x, y)));
                if (!base.some((_, i) => choca(i)) || (!desplazada(local) && !desplazada(nube))) return base.map((b, i) => fusionarTresBandas(b, local[i], nube[i]));
            }
            const sobra = (lista, de) => { const quedan = [...de]; return lista.filter(x => { const i = quedan.findIndex(y => mismoValor(x, y)); if (i < 0) return true; quedan.splice(i, 1); return false; }); };
            const quitados = sobra(base, nube);
            const r = local.filter(x => { const i = quitados.findIndex(y => mismoValor(x, y)); if (i < 0) return true; quitados.splice(i, 1); return false; });
            sobra(sobra(nube, base), sobra(local, base)).forEach(x => r.push(x));
            return r;
        }

        // Una tarea pasada a otro día en un dispositivo y editada en el otro salía en los dos días: se queda en el día nuevo
        // y con los dos cambios.
        function unirTareasMovidas(base, local, nube, v) {
            if (![base, local, nube, v].every(x => esObjetoPlano(x?.days))) return v;
            const sitios = p => {
                const m = new Map();
                const anotar = (lugar, l) => (Array.isArray(l) ? l : []).forEach(t => { if (t?.id != null) { if (!m.has(t.id)) m.set(t.id, []); m.get(t.id).push([lugar, t]); } });
                Object.entries(p.days).forEach(([d, l]) => anotar(d, l));
                anotar('backlog', p.backlog);
                return m;
            };
            const B = sitios(base), L = sitios(local), N = sitios(nube);
            for (const [id, donde] of sitios(v)) {
                const b = B.get(id), l = L.get(id), n = N.get(id);
                if (donde.length !== 2 || b?.length !== 1 || l?.length !== 1 || n?.length !== 1 || l[0][0] === n[0][0]) continue;
                const [nuevo] = [l[0], n[0]].filter(x => x[0] !== b[0][0]);
                if (!nuevo || (l[0][0] !== b[0][0] && n[0][0] !== b[0][0])) continue;
                const lista = lugar => lugar === 'backlog' ? v.backlog : v.days[lugar];
                const fundida = fusionarTresBandas(b[0][1], l[0][1], n[0][1]);
                lista(b[0][0]).splice(lista(b[0][0]).findIndex(t => t.id === id), 1);
                lista(nuevo[0])[lista(nuevo[0]).findIndex(t => t.id === id)] = fundida;
            }
            return v;
        }

        // A las 4:00 cada dispositivo arrastra a hoy las tareas sin hacer de días pasados. Si solo lo había hecho uno de los
        // tres lados, la misma tarea estaba en otro día en cada uno y la marca hecha en el ordenador se perdía: el móvil,
        // con su copia de ayer, la volvía a dejar sin marcar. Se arrastran los tres antes de comparar.
        const PREPARAR_FUSION = {
            dayPlanner: v => esObjetoPlano(v) && typeof arrastrarPlanner === 'function' ? arrastrarPlanner(clonarDatos(v)) : v
        };

        function fundirBloque(k, base, local, nube) {
            const preparar = PREPARAR_FUSION[k] || (x => x);
            const b = preparar(base), l = preparar(local), n = preparar(nube);
            let v = fusionarTresBandas(b, l, n);
            if (k !== 'dayPlanner' || v === undefined) return v;
            if (v !== l && v !== n) v = unirTareasMovidas(b, l, n, v);
            return typeof limpiarCopiasDeTrabajos === 'function' ? limpiarCopiasDeTrabajos(v) : v;
        }

        // Fusiona la nube con la memoria y deja la memoria con el resultado.
        function aplicarFusionConNube(nube) {
            const fusion = {};
            let cambiado = false;
            Object.entries(DATOS_SINCRONIZADOS).forEach(([k, [leer, escribir]]) => {
                const local = leer();
                let v = datosBase ? fundirBloque(k, datosBase[k], local, nube[k]) : local;
                if (v === undefined) v = local;
                fusion[k] = v;
                if (v !== local && !mismoValor(v, local)) { escribir(v); cambiado = true; if (k === 'apartadosConfig') renderAllNavs(); }
            });
            return { fusion, cambiado };
        }

        // Al volver a la app: trae lo último de la nube sin escribir nada,
        // para que un dispositivo abierto desde hace rato no enseñe datos
        // viejos. Va en la misma cola que los guardados.
        let ultimaSincronizacion = 0;
        function sincronizarDesdeNube() {
            if (!datosBase || Date.now() - ultimaSincronizacion < 15000) return;
            ultimaSincronizacion = Date.now();
            saveChain = saveChain.then(async () => {
                const { data: { user } } = await authConRed(() => sb.auth.getUser());
                if (!user || !datosBase) return;
                const leida = await leerNubeConHuellas(user.id);
                if (!leida.hayFila || !datosBase) return;
                const base = baseTrasLeer(leida.data);
                const { cambiado } = aplicarFusionConNube(leida.data);
                ponerDatosBase(base);
                nubeVista = vistaDeNube(leida);
                marcarConexion(false);
                programarCopiaLocal();
                if (cambiado) { invalidarCachesDerivadas(); repintarTrasModal(); }
            }).catch(e => console.error('No se pudo sincronizar con la nube:', e));
        }

        let saveChain = Promise.resolve();

        let sesionCerrada = false;
        function avisarSesionCerrada() {
            sesionCerrada = true;
            const t = document.getElementById('toast');
            if (!t) return;
            t.innerHTML = `Tu sesión se ha cerrado. Lo que cambies se guarda en este dispositivo y se subirá al volver a entrar. <button type="button" class="toast-boton" onclick="volverAEntrar()">volver a entrar.</button>`;
            t.setAttribute('role', 'alert');
            t.setAttribute('aria-live', 'assertive');
            t.className = 'error show';
            clearTimeout(t._timer);
            t._timer = setTimeout(() => t.classList.remove('show'), 9000);
        }
        async function volverAEntrar() {
            await guardarCopiaLocal();
            // La copia se queda, con lo pendiente, para cuando vuelva a entrar esta misma cuenta.
            dejarDeCopiar();
            resetToLoginScreen();
        }

        // Si ya hay un guardado esperando turno (sin empezar), el cambio nuevo viaja en ese: doSaveData lee los datos
        // al empezar, así que lleva los dos. Antes, diez toques seguidos eran diez guardados completos en cola.
        let saveEnCola = null;
        function saveData() {
            ajustarPausasDeViajes();
            invalidarCachesDerivadas();
            try { objetivosRevisar(); } catch (e) { console.error(e); }
            if (saveEnCola) return saveEnCola;
            const empezar = () => { saveEnCola = null; return doSaveData(); };
            cambiosHechos++;
            // Sin red, el cambio se queda en la copia del dispositivo y se
            // da por guardado: se subirá al volver la conexión.
            const attempt = saveChain.then(empezar, empezar).catch(async e => {
                // En un ordenador ajeno no hay copia que lo guarde: se dice que no se ha guardado y se reintenta al volver la red.
                if (equipoAjeno()) { if (esErrorDeRed(e)) copiaPendiente = true; throw e; }
                // Sesión cerrada desde otro dispositivo (cerrar sesión era global hasta el 17-12): lo cambiado se queda en
                // la copia como pendiente y se sube al volver a entrar, como sin red. Antes cada cambio fallaba sin más.
                if (copiaUid && datosBase && e?.sinSesion) {
                    copiaPendiente = true;
                    await guardarCopiaLocal();
                    avisarSesionCerrada();
                    return;
                }
                if (!copiaUid || !datosBase || !esErrorDeRed(e)) throw e;
                marcarConexion(true);
                copiaPendiente = true;
                await guardarCopiaLocal();
                if (!avisoGuardadoSinConexion) {
                    avisoGuardadoSinConexion = true;
                    showToast('Sin conexión: guardado en este dispositivo. Se subirá solo al volver la red.');
                }
            });
            saveChain = attempt.catch(() => {});
            saveEnCola = attempt;
            const avisoGuardando = setTimeout(() => ponerEstadoSync('guardando'), 700);
            attempt.then(() => {
                clearTimeout(avisoGuardando);
                ponerEstadoSync(sesionCerrada ? 'error' : modoSinConexion ? 'offline' : ['guardando', 'error'].includes(estadoSync) ? 'aldia' : estadoSync === 'aldia' ? 'aldia' : '');
            }, () => { clearTimeout(avisoGuardando); ponerEstadoSync(modoSinConexion ? 'offline' : 'error'); });
            // doSaveData mezcla con lo último de Supabase (otra pestaña u
            // otro dispositivo), así que al terminar los datos pueden haber
            // cambiado otra vez.
            attempt.finally(invalidarCachesDerivadas).catch(() => {});
            return attempt;
        }

        // Cálculos caros que dependen de todos los datos (patrones de Home,
        // actividad por día) se guardan entre pintados; cualquier cambio de
        // datos pasa por saveData() o por loadData(), que los invalidan.
        function invalidarCachesDerivadas() {
            patronesCache = null;
            actividadPorDiaCache = null;
            financeSaldosCache = null;
        }

        // Clave de semana ISO (año-Wsemana), usada para no disparar el
        // snapshot más de una vez por semana.
        function isoWeekKey(d = new Date()) {
            const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
            const dayNum = date.getUTCDay() || 7;
            date.setUTCDate(date.getUTCDate() + 4 - dayNum);
            const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
            const weekNo = Math.ceil((((date - yearStart) / 86400000) + 1) / 7);
            return `${date.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
        }

        const funcionNoExiste = e => !!e && (e.code === 'PGRST202' || e.code === '42883' || /could not find the function|does not exist/i.test(e.message || ''));

        // Con lo leído antes en memoria (datosBase y nubeVista), el servidor manda solo los bloques cuya huella ha cambiado
        // (leer_bitacora_cambios, supabase/sql/leer_bitacora_cambios.sql): antes cada guardado bajaba todo el documento.
        let lecturaPorCambios = true;
        async function leerNubeConHuellas(uid, entera) {
            if (!entera && lecturaPorCambios && datosBase && nubeVista?.huellas) {
                const r = await consultaConRed(() => sb.rpc('leer_bitacora_cambios', { p_huellas: nubeVista.huellas }));
                if (!r.error && r.data?.huellas) {
                    const huellas = r.data.huellas, data = {};
                    let completa = true;
                    Object.keys(huellas).forEach(k => {
                        if (k in (r.data.data || {})) data[k] = r.data.data[k];
                        else if (k in DATOS_SINCRONIZADOS && datosBase[k] !== undefined) data[k] = datosBase[k];
                        else if (k in nubeVista.otros) data[k] = nubeVista.otros[k];
                        else completa = false;
                    });
                    if (completa) return { data, huellas, hayFila: true };
                } else if (r.error && esErrorDeRed(r.error)) throw r.error;
                // Con cualquier otro fallo se lee entera, como siempre.
                else lecturaPorCambios = false;
            }
            const r = await consultaConRed(() => sb.rpc('leer_bitacora'));
            if (!r.error) return { data: (r.data && r.data.data) || {}, huellas: (r.data && r.data.huellas) || {}, hayFila: !!r.data };
            if (!funcionNoExiste(r.error)) throw r.error;
            const { data, error } = await consultaConRed(() => sb.from('bitacora').select('data').eq('user_id', uid).maybeSingle());
            if (error) throw error;
            return { data: (data && data.data) || {}, huellas: null, hayFila: !!data };
        }
        const vistaDeNube = ({ data, huellas }) => huellas ? { huellas, otros: Object.fromEntries(Object.entries(data).filter(([k]) => !(k in DATOS_SINCRONIZADOS))) } : null;
        // Copia de lo leído para usarlo de base. Lo que no ha cambiado ya es la base de antes y no se vuelve a copiar.
        const baseTrasLeer = nube => Object.fromEntries(Object.keys(DATOS_SINCRONIZADOS).map(k => [k, datosBase && nube[k] === datosBase[k] ? datosBase[k] : clonarDatos(nube[k])]));

        // true si escribió; false si otro dispositivo cambió alguno de esos bloques desde la lectura. Nunca escribe sin
        // comprobar: sin las funciones del servidor, falla y el cambio se queda en memoria hasta el siguiente guardado.
        async function escribirNubeProtegido(patch, leido, huellas) {
            if (huellas) {
                const h = {};
                Object.keys(patch).forEach(k => { h[k] = huellas[k] || ''; });
                const r = await consultaConRed(() => sb.rpc('guardar_bitacora', { p_patch: patch, p_huellas: h }));
                if (!r.error) return r.data === true;
                if (!funcionNoExiste(r.error)) throw r.error;
            }
            const servidorViejo = new Error('El servidor necesita actualizarse (supabase/sql/guardar_bitacora.sql). No se guarda para no pisar otros dispositivos.');
            if ('apuntes' in patch || '_meta' in patch) throw servidorViejo;
            const esperado = {};
            Object.keys(patch).forEach(k => { if (k in leido) esperado[k] = leido[k]; });
            const r2 = await consultaConRed(() => sb.rpc('merge_bitacora_si', { p_patch: patch, p_esperado: esperado }));
            if (!r2.error) return r2.data === true;
            if (funcionNoExiste(r2.error)) throw servidorViejo;
            throw r2.error;
        }

        let semanaCopiada = '';
        let copiandoSemana = null;
        async function doSaveData() {
            // Si se importan apuntes mientras este guardado espera a la red, no se puede dar por enviado lo nuevo.
            const revisionApuntes = apuntesRevision;
            const enviarApuntes = apuntesDirty;
            const cuenta = copiaUid;
            // La sesión se comprueba a la vez que se lee la nube: esperar a una para pedir la otra era un viaje de más.
            const lecturaInicial = leerNubeConHuellas(cuenta).then(leida => ({ leida }), fallo => ({ fallo }));
            const { data: { user }, error: errorUsuario } = await authConRed(() => sb.auth.getUser());
            if (!user) {
                if (errorUsuario && esErrorDeRed(errorUsuario)) throw errorUsuario;
                throw Object.assign(new Error('No hay sesión activa'), { sinSesion: true });
            }
            sesionCerrada = false;
            // Nunca se guarda en una cuenta lo que se cargó de otra.
            if (cuenta && user.id !== cuenta) throw Object.assign(new Error('La sesión es de otra cuenta'), { sinSesion: true });

            // Leer lo último (con la huella de cada bloque), fusionar y escribir solo si nadie cambió esos bloques entretanto
            // (guardar_bitacora, supabase/sql/guardar_bitacora.sql). Si otro dispositivo escribió en medio, se vuelve a
            // leer y fusionar sobre lo nuevo. Antes se escribía sin comprobar y lo del iPhone podía perderse.
            let latestData, latestApuntes, needsSnapshot, currentWeek, fusion, mergedData, enviadas = [], leida, cambiado = false, cambiosEnviados = 0;
            for (let intento = 0; ; intento++) {
                if (intento) leida = await leerNubeConHuellas(user.id);
                else { const r = await lecturaInicial; if (r.fallo) throw r.fallo; leida = r.leida; }
                if (cuenta && copiaUid !== cuenta) return;
                latestData = leida.data;
                const baseLeida = baseTrasLeer(latestData);
                latestApuntes = Array.isArray(latestData.apuntes) ? latestData.apuntes : [];
                currentWeek = isoWeekKey();
                const lastSnapshotWeek = latestData._meta?.lastSnapshotWeek || '';
                needsSnapshot = lastSnapshotWeek !== currentWeek && semanaCopiada !== currentWeek;

                const { fusion: fusionViva, cambiado: cambioAhora } = aplicarFusionConNube(latestData);
                cambiado = cambiado || cambioAhora;
                // La fusión devuelve los mismos objetos que la app sigue tocando: si mientras se escribía se marcaba otra
                // tarea, esa marca acababa en datosBase sin haberse enviado, y el guardado siguiente la deshacía (tareas y
                // compra que se desmarcaban solas). Lo enviado y la nueva base salen de una copia hecha aquí.
                fusion = clonarDatos(fusionViva);
                cambiosEnviados = cambiosHechos;
                // Lo leído ya está fundido en memoria: es la base desde ahora. Si la escritura falla o choca con otra, el
                // siguiente intento compara con esto; con la base de antes, un valor viejo pisaba el nuevo del otro dispositivo.
                ponerDatosBase(baseLeida);
                nubeVista = vistaDeNube(leida);
                mergedData = {
                    ...latestData,
                    ...fusion,
                    // Solo sustituir los apuntes remotos cuando el usuario ha
                    // importado deliberadamente un archivo que los contiene.
                    apuntes: enviarApuntes ? apuntes : latestApuntes,
                    _meta: { ...(latestData._meta || {}), lastSnapshotWeek: semanaCopiada === currentWeek ? currentWeek : lastSnapshotWeek }
                };

                // Solo lo que cambió desde la lectura de arriba, clave a clave de primer nivel.
                const patch = {};
                Object.keys(mergedData).forEach(key => {
                    if (!mismoValor(mergedData[key], latestData[key])) patch[key] = mergedData[key];
                });
                enviadas = Object.keys(patch);
                if (!enviadas.length || await escribirNubeProtegido(patch, latestData, leida.huellas)) break;
                if (intento >= 3) throw new Error('Otro dispositivo está guardando a la vez. Se reintentará.');
            }

            // Se cerró la sesión mientras se escribía: no se vuelve a dejar nada en memoria.
            if (cuenta && !copiaUid) return;
            ponerDatosBase(fusion);
            cambiosSubidos = cambiosEnviados;
            // La huella de lo que se acaba de escribir ya no vale: esos bloques se vuelven a pedir en la próxima lectura.
            if (nubeVista) enviadas.forEach(k => { delete nubeVista.huellas[k]; });
            if (cambiado) setTimeout(() => { invalidarCachesDerivadas(); repintarTrasModal(); }, 0);
            if (copiaPendiente) { copiaPendiente = false; avisoGuardadoSinConexion = false; showToast('Conectado de nuevo: lo que apuntaste sin red ya está en la nube.'); }
            marcarConexion(false);
            programarCopiaLocal();

            // Mantener la memoria local sincronizada con lo que realmente
            // quedó almacenado.
            if (apuntesRevision === revisionApuntes) {
                if (!enviarApuntes) apuntes = latestApuntes;
                apuntesDirty = false;
            }

            // Snapshot semanal de seguridad: como mucho una escritura extra por semana, y solo se conservan las últimas 12.
            // Sin esperarla: subir la copia entera retenía el siguiente guardado (una vez por semana, justo al tocar algo).
            // La semana se da por copiada solo si la copia entró (del 8-11 al 26-12 se marcaba igual y no se hacía ninguna).
            if (needsSnapshot && !copiandoSemana) copiandoSemana = (async () => {
                try {
                    const { data: hechas, error: errorMirar } = await sb.from('bitacora_snapshots').select('id').eq('user_id', user.id).eq('week_key', currentWeek).limit(1);
                    if (errorMirar) throw errorMirar;
                    if (!hechas?.length) {
                        const { error: errorCopia } = await sb.from('bitacora_snapshots').insert({ user_id: user.id, week_key: currentWeek, data: mergedData });
                        if (errorCopia) throw errorCopia;
                    }
                    semanaCopiada = currentWeek;
                    const { data: oldSnapshots } = await sb.from('bitacora_snapshots')
                        .select('id').eq('user_id', user.id).order('created_at', { ascending: false });
                    if (Array.isArray(oldSnapshots) && oldSnapshots.length > 12) {
                        const idsToDelete = oldSnapshots.slice(12).map(r => r.id);
                        await sb.from('bitacora_snapshots').delete().in('id', idsToDelete);
                    }
                } catch (snapErr) {
                    console.error('No se pudo guardar el snapshot semanal:', snapErr);
                } finally { copiandoSemana = null; }
            })();

            bitacoraNativeSyncSnapshot();
        }

        // ============================================================
        //  PUENTE CON LA APP NATIVA DE iOS (widgets)
        //  La app nativa envuelve esta misma web en un WKWebView y registra
        //  un manejador de mensajes llamado "bitacoraNative". Cada vez que
        //  se guarda algo, le mandamos un resumen (racha, tareas de hoy,
        //  saldo, próximos eventos) que la app nativa deja en un App Group
        //  para que los widgets lo lean sin conexión. En la PWA/web normal
        //  ese manejador no existe, así que esto no hace nada.
        // ============================================================
        function bitacoraActivityDates() {
            const dates = new Set();
            (entries || []).forEach(e => { if (e && e.date && !isCalendarLogEntry(e)) dates.add(String(e.date).slice(0, 10)); });
            (financePro && Array.isArray(financePro.transactions) ? financePro.transactions : []).forEach(t => { if (t && t.date) dates.add(String(t.date).slice(0, 10)); });
            return dates;
        }

        // Racha de días seguidos con algo añadido/editado en Bitácora. Si
        // hoy todavía no hay actividad no se da la racha por rota hasta que
        // acabe el día — se cuenta hacia atrás desde ayer mientras tanto.
        function bitacoraUpdateStreak() {
            const dates = bitacoraActivityDates();
            const today = new Date();
            const todayStr = isoLocal(today);
            const cursor = new Date(today);
            if (!dates.has(todayStr)) cursor.setDate(cursor.getDate() - 1);
            let streak = 0;
            while (dates.has(isoLocal(cursor))) {
                streak++;
                cursor.setDate(cursor.getDate() - 1);
            }
            return streak;
        }

        function bitacoraSnapshotPayload() {
            const today = todayISO();
            const tasksToday = (typeof plannerVisibles === 'function' ? plannerVisibles(0) : [])
                .slice(0, 7)
                .map(it => ({ done: !!it.done }));
            const todaysEvents = [...(entries || []), ...repetidosDelDia(today)]
                .filter(e => e.type === 'event' && e.date === today && !isCalendarLogEntry(e))
                .sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')))
                .slice(0, 3)
                .map(e => ({ time: e.time || '', title: e.title || '' }));
            let balancePct = null;
            if (financePro && financePro.enabled) {
                try { balancePct = financeProStatsData().pctVsPrevMonth; } catch (e) { balancePct = null; }
            }
            return {
                streakDays: bitacoraUpdateStreak(),
                tasksToday,
                balance: (financePro && financePro.enabled) ? saldoLiquido() : 0,
                balancePct,
                events: todaysEvents,
                updatedAtISO: new Date().toISOString()
            };
        }

        function bitacoraNativeSyncSnapshot() {
            try {
                if (!(window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.bitacoraNative)) return;
                window.webkit.messageHandlers.bitacoraNative.postMessage(JSON.stringify(bitacoraSnapshotPayload()));
            } catch (e) { console.error('bitacoraNativeSyncSnapshot', e); }
        }

        // Cuando un widget abre la app con bitacora://quick?type=expense|income
        // (ver ContentView.swift), la app nativa carga
        // https://appbitacora.es/?quick=expense — aquí se detecta y se abre
        // el registro rápido de Finanzas PRO ya preparado en ese tipo.
        function handleWidgetDeepLink() {
            const params = new URLSearchParams(window.location.search);
            const quick = params.get('quick');
            if (quick !== 'expense' && quick !== 'income') return;
            history.replaceState(null, '', window.location.pathname + window.location.hash);
            if (!financePro || !financePro.enabled) { showToast('Activa el modo PRO de Finanzas para usar el registro rápido', true); return; }
            switchView('finance');
            setTimeout(() => {
                if (typeof openFinanceProQuickCaptureModal === 'function') {
                    openFinanceProQuickCaptureModal();
                    if (typeof financeProQuickSet === 'function') financeProQuickSet('type', quick);
                }
            }, 150);
        }

        // Normaliza registros laborales antiguos para que el nuevo sistema
        // de estimación/corrección sea compatible con los datos existentes.
        function normalizeWorkCotizationData() {
            entries.forEach(entry => {
                if (entry.type !== 'work') return;
                if (entry.cotizationType !== 'practicas' && entry.cotizationType !== 'general') {
                    entry.cotizationType = 'general';
                }
                if (entry.cotizedDays !== null && entry.cotizedDays !== undefined && entry.cotizedDays !== '') {
                    const n = Number(entry.cotizedDays);
                    entry.cotizedDays = Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
                } else {
                    entry.cotizedDays = null;
                }
            });
        }

        // ============================================================
        //  USER NAME
        // ============================================================
        function updatePageTitle() {
            const titleEl = document.getElementById('page-title');
            const hasName = userName && userName.trim();
            const nameDisplay = hasName ? escapeHtml(userName.trim()) : 'tu nombre';
            const nameLink = `<a href="javascript:void(0)" class="username-link" onclick="editUserName()">${nameDisplay}</a><span class="title-period">.</span>`;
            // Rediseño del 11-12: el escritorio solo nombra el apartado; en la portada saluda el propio calendario.
            // En la cabecera y no en body: con «body.x ... > *» cada cambio de apartado rehacía los estilos de toda la página.
            document.getElementById('main-header')?.classList.toggle('en-portada', currentView === 'calendar');
            if (!mobileStandaloneActive) {
                const nombre = (NAV_VIEW_LABELS[currentView] || VIEW_LABELS[currentView] || '').toLowerCase();
                const nuevo = (currentView === 'calendar' && window.matchMedia('(min-width: 769px)').matches) || !nombre ? '' : `${escapeHtml(nombre)}<span class="title-period">.</span>`;
                if (titleEl.innerHTML !== nuevo) {
                    titleEl.innerHTML = nuevo;
                    titleEl.style.animation = 'none';
                    void titleEl.offsetWidth;
                    titleEl.style.animation = '';
                }
            } else if (currentView === 'calendar') {
                const greeting = greetingText().replace(/\.$/, '');
                titleEl.innerHTML = `Calendario - ${greeting} ${nameLink}`;
            } else {
                const baseTitle = VIEW_LABELS[currentView] || 'Calendario';
                titleEl.innerHTML = `${baseTitle} de ${nameLink}`;
            }
            updateAddButton();
        }

        async function editUserName() {
            const name = prompt('¿Cómo quieres que aparezca tu nombre?', userName || '');
            if (name !== null) {
                userName = name.trim();
                updatePageTitle();
                try {
                    await saveData();
                    showToast('Nombre guardado');
                } catch (err) {
                    console.error('Error guardando el nombre en Supabase:', err);
                    showToast('No se pudo guardar en la nube. Revisa tu conexión.', true);
                }
            }
        }

        // ============================================================
        //  ADD BUTTON
        // ============================================================
        function updateAddButton() {
            const btn = document.getElementById('add-section-btn');
            if (!btn) return;
            let type = VIEW_TO_ENTRY_TYPE[currentView];
            if (currentView === 'culture') {
                type = ({ books: 'book', series: 'series', movies: 'movie', games: 'game' })[cultureTab] || 'book';
            } else if (currentView === 'travels') {
                // La vista ya tiene su «nuevo viaje.»: arriba solo hace falta para apuntar un lugar.
                type = travelPlacesTab === 'places' ? 'place' : null;
            }
            if (type || currentView === 'habits') {
                btn.style.display = 'flex';
                btn.onclick = () => currentView === 'habits' ? openAddHabit() : openNewEntry(type);
            } else {
                btn.style.display = 'none';
            }
        }

        function openSectionAdd() {
            const type = VIEW_TO_ENTRY_TYPE[currentView];
            if (type) openNewEntry(type);
        }

        // El botón de apuntar no cambia de dibujo (está en index.html: el + y
        // «apuntar.»); en Empleo solo añade un anillo de pulso. Antes se
        // reescribía con el rayo antiguo y la pastilla quedaba descentrada.
        function updateFabIcon() {
            const fab = document.getElementById('fab');
            if (!fab) return;
            fab.classList.toggle('fab-pulse', currentView === 'work');
            fab.title = currentView === 'work' ? 'Apuntar algo, Empleo (tecla ESPACIO)' : 'Apuntar algo (tecla ESPACIO)';
        }

        // ============================================================
        //  THEME
        // ============================================================
        // Dos tonos únicos — "asfalto" (oscuro, por defecto, sin clase en
        // <body>) y "papel" (claro, body.papel). Sustituyen a los tres
        // temas anteriores (oscuro puro / claro puro / beige).
        const THEMES = ['asfalto', 'papel', 'acuarela', 'pizarra', 'oliva', 'fundador'];
        const THEME_LABELS = { asfalto: 'asfalto', papel: 'papel', acuarela: 'teja', pizarra: 'pizarra', oliva: 'oliva', fundador: 'fundador' };
        // Teja (antes acuarela, de ahí la clave y la clase) es un tema
        // claro: lleva también la clase papel para heredar todos los
        // ajustes de tema claro, y encima los suyos (body.acuarela).
        // Fundador: oscuro con dorado, solo para la cuenta del creador.
        const THEME_CLASSES = { asfalto: [], papel: ['papel'], acuarela: ['papel', 'acuarela'], pizarra: ['papel', 'pizarra'], oliva: ['papel', 'oliva'], fundador: ['fundador'] };
        // Los temas antiguos ('dark'/'light'/'beige') que ya hubiera
        // guardados en localStorage de sesiones previas migran al tono más
        // parecido la primera vez que se cargan, para no cambiarle el tema
        // a quien ya tenía uno elegido.
        const THEME_MIGRATION = { dark: 'asfalto', light: 'papel', beige: 'papel' };

        function loadTheme() {
            let theme = localStorage.getItem('bitacora_theme') || 'papel';
            if (THEME_MIGRATION[theme]) {
                theme = THEME_MIGRATION[theme];
                localStorage.setItem('bitacora_theme', theme);
            }
            aplicarClasesTema(THEMES.includes(theme) ? theme : 'papel');
        }

        function aplicarClasesTema(tema) {
            ['papel', 'acuarela', 'pizarra', 'oliva', 'fundador'].forEach(c => document.body.classList.remove(c));
            (THEME_CLASSES[tema] || []).forEach(c => document.body.classList.add(c));
            // La barra de estado del móvil toma el fondo del tema.
            const meta = document.querySelector('meta[name="theme-color"]');
            const fondo = getComputedStyle(document.body).getPropertyValue('--bg-app').trim();
            if (meta && fondo) meta.content = fondo;
            // Detrás de la hora del iPhone se ve el fondo de la página, e iOS
            // no lo repintaba al cambiar de tema hasta que algo se movía: se
            // le da el color del tema y se fuerza un repintado mínimo.
            if (fondo) document.documentElement.style.backgroundColor = fondo;
            requestAnimationFrame(() => {
                const shell = document.getElementById('mobile-shell');
                if (!shell || !document.body.classList.contains('mobile-standalone')) return;
                const y = shell.scrollTop;
                shell.scrollTop = y + 1;
                shell.scrollTop = y;
                window.scrollTo(0, 0);
            });
        }

        function temaActual() {
            const guardado = localStorage.getItem('bitacora_theme');
            return THEMES.includes(guardado) ? guardado : 'papel';
        }

        // Asfalto y papel son en blanco y negro: los colores que vienen de los datos (categorías, asignaturas, proyectos)
        // salen en el gris de su mismo brillo. Antes lo hacía un filter: grayscale sobre todo lo que llevaba color en
        // línea, que obligaba al móvil a componer capas aparte y encarecía el movimiento.
        // Papel deja de ser un tema en grises (12-12, Alejandro): sus colores son nativos, con la saturación bajada
        // (paletaPapel) para que no vuelvan los tonos eléctricos de antes. Asfalto sigue en grises.
        function temaEnGrises() {
            const b = document.body.classList;
            return !b.contains('papel') && !b.contains('fundador');
        }
        function temaPapelNativo() {
            const b = document.body.classList;
            return b.contains('papel') && !b.contains('acuarela') && !b.contains('pizarra') && !b.contains('oliva');
        }
        function paletaPapel(hex, saturacion = .5, luzMin = .34, luzMax = .58) {
            let [r, g, b] = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
            const max = Math.max(r, g, b), min = Math.min(r, g, b), l0 = (max + min) / 2, d = max - min;
            if (!d) return '#' + hex;
            const s0 = d / (1 - Math.abs(2 * l0 - 1));
            let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
            h = (h * 60 + 360) % 360;
            const sat = Math.min(1, s0) * saturacion, l = Math.min(luzMax, Math.max(luzMin, l0));
            const c = (1 - Math.abs(2 * l - 1)) * sat, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
            const [r1, g1, b1] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
            return '#' + [r1, g1, b1].map(v => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
        }
        function colorTema(c) {
            const m = typeof c === 'string' && c.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
            if (!m) return c;
            const h = m[1].length === 3 ? m[1].replace(/./g, x => x + x) : m[1];
            if (temaPapelNativo()) return paletaPapel(h);
            if (!temaEnGrises()) return c;
            const y = Math.round(.2126 * parseInt(h.slice(0, 2), 16) + .7152 * parseInt(h.slice(2, 4), 16) + .0722 * parseInt(h.slice(4, 6), 16));
            return '#' + y.toString(16).padStart(2, '0').repeat(3);
        }

        // Los puntos de lo que no tiene color propio (o lo tiene negro o gris, que es lo habitual) salían todos oscuros aunque
        // el tema fuera de color: en esos temas toman uno de su paleta, siempre el mismo para cada clase de cosa.
        const PUNTO_POR_TIPO = { event: 1, assignment: 3, exam: 6, subscription: 2, fixed_expense: 2, work: 4, birthday: 5, travel: 2 };
        function colorPunto(color, clave) {
            if (temaEnGrises()) return colorTema(color);
            const h = String(color || '').trim().match(/^#([0-9a-f]{6})$/i)?.[1];
            const canales = h ? [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)) : null;
            if (canales && Math.max(...canales) - Math.min(...canales) > 40) return color;
            let n = PUNTO_POR_TIPO[clave];
            if (!n) { n = 0; for (const c of String(clave || '')) n = (n * 31 + c.charCodeAt(0)) % 6; n += 1; }
            return `var(--punto-${n})`;
        }

        function setTheme(tema) {
            if (!temasDisponibles().includes(tema)) return;
            const enGrisesAntes = temaEnGrises() + '' + temaPapelNativo();
            aplicarClasesTema(tema);
            if (enGrisesAntes !== temaEnGrises() + '' + temaPapelNativo() && typeof appInitialized !== 'undefined' && appInitialized) repintarTrasModal();
            localStorage.setItem('bitacora_theme', tema);
            document.querySelectorAll('.tema-opcion, .tema-card').forEach(b => {
                const on = b.dataset.tema === tema;
                b.classList.toggle('active', on);
                b.setAttribute('aria-pressed', on ? 'true' : 'false');
            });
            showToast('Tema cambiado a ' + THEME_LABELS[tema]);
        }

        function temasDisponibles() {
            // La cuenta del creador tiene todos. Si no: «fundador.» no; «oliva.», quien ha invitado a un amigo o ha
            // entrado invitado (js/invitar.js).
            if (cuentaDesarrollador) return [...THEMES];
            return THEMES.filter(t => t !== 'fundador' && (t !== 'oliva' || (typeof temaAmigosDesbloqueado === 'function' && temaAmigosDesbloqueado())));
        }

        function toggleTheme() {
            const temas = temasDisponibles();
            setTheme(temas[(temas.indexOf(temaActual()) + 1) % temas.length]);
        }

        function renderSelectorTema() {
            const actual = temaActual();
            const disponibles = temasDisponibles();
            // Colores exactos de styles.css y css/escritorio.css (fondo, barra lateral, borde, tarjeta, tinta, acento).
            const paletas = {
                papel:    { bg: '#F3F3F3', sidebar: '#EAEAEA', border: '#E4E4E2', card: '#FFFFFF', ink: '#161616', accent: '#7A94C7' },
                asfalto:  { bg: '#1E1D1B', sidebar: '#171614', border: '#353430', card: '#2B2A27', ink: '#EFEDE3', accent: '#8CA3D1' },
                acuarela: { bg: '#E7E2D9', sidebar: '#EDE9E2', border: '#D5CFC3', card: '#F2EFE9', ink: '#161514', accent: '#8A2233' },
                pizarra:  { bg: '#C0C8CA', sidebar: '#B4BEC1', border: '#A3AFB3', card: '#DDE3E5', ink: '#1A2D42', accent: '#2E4156' },
                oliva:    { bg: '#F7F5EE', sidebar: '#ECE9DE', border: '#DDD8C8', card: '#FFFFFF', ink: '#2E3524', accent: '#667447' },
                fundador: { bg: '#1A1916', sidebar: '#141310', border: '#33302A', card: '#262420', ink: '#F1EAD8', accent: '#D4B06A' }
            };
            const comoConseguir = {
                oliva: 'invita a un amigo.',
                fundador: 'solo cuenta fundador.'
            };
            const checkSvg = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8.5L6.5 11.5L12.5 4.8"/></svg>';
            return `<div class="tema-selector">${THEMES.map(t => {
                const p = paletas[t] || paletas.papel;
                const libre = disponibles.includes(t);
                const activo = libre && t === actual;
                const nota = !libre && comoConseguir[t] ? `<span class="tema-card-bloqueo">${comoConseguir[t]}</span>` : '';
                return `<button type="button" class="tema-card ${activo ? 'active' : ''} ${libre ? '' : 'bloqueado'}" data-tema="${t}" aria-pressed="${activo}" ${libre ? `onclick="setTheme('${t}')"` : 'disabled aria-disabled="true"'}>
                    <span class="tema-mini" style="background:${p.bg}" aria-hidden="true">
                        <span class="tema-mini-barra" style="background:${p.sidebar};border-right-color:${p.border}">
                            <span class="tema-mini-nav" style="background:${p.accent}"></span>
                            <span class="tema-mini-nav" style="background:${p.ink}"></span>
                            <span class="tema-mini-nav" style="background:${p.ink}"></span>
                        </span>
                        <span class="tema-mini-pagina">
                            <span class="tema-mini-tarjeta" style="background:${p.card};border-color:${p.border}">
                                <span class="tema-mini-cab">
                                    <span class="tema-mini-titulo" style="background:${p.ink}"></span>
                                    <span class="tema-mini-punto" style="background:${p.accent}"></span>
                                </span>
                                <span class="tema-mini-linea" style="background:${p.ink}"></span>
                                <span class="tema-mini-linea corta" style="background:${p.ink}"></span>
                            </span>
                        </span>
                        <span class="tema-mini-elegido">${checkSvg}</span>
                    </span>
                    <span class="tema-card-nombre">${THEME_LABELS[t]}.</span>
                    ${nota}
                </button>`;
            }).join('')}</div>`;
        }

        // ============================================================
        //  TIPOGRAFÍA (Ajustes) — cambia var(--font-family) al vuelo, sin
        //  recargar. Guardado por dispositivo en localStorage, igual que
        //  el tema.
        // ============================================================
        const FONT_OPTIONS = [
            { id: 'poppins', label: 'Poppins', stack: "'Poppins', -apple-system, system-ui, sans-serif" },
            { id: 'inter', label: 'Inter', stack: "'Inter', -apple-system, system-ui, sans-serif", url: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap' },
            { id: 'space-grotesk', label: 'Space Grotesk', stack: "'Space Grotesk', -apple-system, system-ui, sans-serif", url: 'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&display=swap' },
            { id: 'dm-sans', label: 'DM Sans', stack: "'DM Sans', -apple-system, system-ui, sans-serif", url: 'https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&display=swap' },
            { id: 'lora', label: 'Lora', stack: "'Lora', Georgia, serif", url: 'https://fonts.googleapis.com/css2?family=Lora:wght@400;500;600;700&display=swap' },
            { id: 'jetbrains-mono', label: 'JetBrains Mono', stack: "'JetBrains Mono', 'Courier New', monospace" }
        ];

        function cargarFuenteElegida(opt) {
            if (!opt.url || document.querySelector(`link[href="${opt.url}"]`)) return;
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = opt.url;
            link.crossOrigin = 'anonymous';
            document.head.appendChild(link);
        }

        function loadFontPref() {
            const id = localStorage.getItem('bitacora_font') || 'poppins';
            const opt = FONT_OPTIONS.find(f => f.id === id) || FONT_OPTIONS[0];
            cargarFuenteElegida(opt);
            document.documentElement.style.setProperty('--font-family', opt.stack);
        }

        function setFontPref(id) {
            const opt = FONT_OPTIONS.find(f => f.id === id);
            if (!opt) return;
            cargarFuenteElegida(opt);
            document.documentElement.style.setProperty('--font-family', opt.stack);
            localStorage.setItem('bitacora_font', id);
            const container = document.getElementById('font-options-container');
            if (container) container.innerHTML = renderFontOptionsList();
            showToast('Letra cambiada a ' + opt.label);
        }

        function renderFontOptionsList() {
            const current = localStorage.getItem('bitacora_font') || 'poppins';
            // Cada opción se enseña en su letra: al abrir el selector se cargan todas.
            FONT_OPTIONS.forEach(cargarFuenteElegida);
            return `<div class="font-option-list">${FONT_OPTIONS.map(f => `
                <div class="font-option-row${f.id === current ? ' font-option-row-active' : ''}" onclick="setFontPref('${f.id}')">
                    <div class="font-option-preview" style="font-family:${f.stack}">${escapeHtml(f.label)}</div>
                    <div class="font-option-check">${f.id === current ? '<i class="ico ico-ok" aria-hidden="true"></i>' : ''}</div>
                </div>`).join('')}</div>`;
        }

        // Tamaño de letra de la versión móvil, por dispositivo. Se aplica con
        // zoom a la app y a los modales: como toda la app está en px, así
        // crecen a la vez textos, botones y huecos sin descuadrar nada.
        // La base («normal.») va un 6 % por encima del tamaño de escritorio: los
        // apartados que reutilizan la vista de escritorio traen textos de 11-13 px,
        // por debajo de los ~17 pt que recomienda Apple para el texto normal.
        const TAMANOS_LETRA = [['pequena', 'pequeña.', 0.96], ['normal', 'normal.', 1.06], ['grande', 'grande.', 1.16], ['muy-grande', 'muy grande.', 1.28]];

        function tamanoLetraActual() {
            let t = 'normal';
            try { t = localStorage.getItem('bitacora_tamano_letra') || 'normal'; } catch (_) { /* sin almacenamiento */ }
            return TAMANOS_LETRA.some(x => x[0] === t) ? t : 'normal';
        }

        function aplicarTamanoLetra() {
            const z = (TAMANOS_LETRA.find(x => x[0] === tamanoLetraActual()) || [])[2] || 1;
            document.documentElement.style.setProperty('--m-zoom', z);
        }
        aplicarTamanoLetra();

        function setTamanoLetra(id) {
            try { localStorage.setItem('bitacora_tamano_letra', id); } catch (_) { /* sin almacenamiento */ }
            aplicarTamanoLetra();
            render();
        }

        function renderSelectorTamanoLetra() {
            const actual = tamanoLetraActual();
            return `<div class="tamano-letra">${TAMANOS_LETRA.map(([id, texto, z]) => `<button class="profe-chip ${id === actual ? 'activa' : ''}" style="font-size:${Math.round(12 * z)}px" onclick="setTamanoLetra('${id}')">${texto}</button>`).join('')}</div>`;
        }

        // ============================================================
        //  TOAST
        // ============================================================
        // En el móvil los dos avisos salen arriba: si hay una tarjeta, el breve va debajo.
        function toastBajoTarjeta(t) {
            const tarjeta = window.innerWidth <= 600 && document.getElementById('aviso-vivo');
            t.style.marginTop = tarjeta ? tarjeta.offsetHeight + 8 + 'px' : '';
        }

        // Azul si ha salido lo que se buscaba; neutro si solo informa de algo que no se ha hecho; rojo, solo los fallos.
        const AVISO_NEUTRO = /^(ya (est[áa]|lo) |no |nada |sin |selecciona |escribe |este n[úu]mero )|no se (pudo|ha|han) /i;
        function showToast(msg, isError = false, ms = 2500) {
            if (isError) contarFallo(null, '', 'toast');
            const t = document.getElementById('toast');
            t.textContent = msg;
            t.setAttribute('role', isError ? 'alert' : 'status');
            t.setAttribute('aria-live', isError ? 'assertive' : 'polite');
            t.className = isError ? 'error' : AVISO_NEUTRO.test(String(msg)) ? 'neutro' : 'bien';
            toastBajoTarjeta(t);
            t.classList.add('show');
            clearTimeout(t._timer);
            // Lo justo para leerlo: un mensaje largo se iba a medias.
            t._timer = setTimeout(() => t.classList.remove('show'), window.innerWidth > 600 && !isError ? Math.max(ms, Math.min(7000, 1400 + String(msg).length * 45)) : Math.max(ms, isError ? 5000 : 3200, Math.min(9000, 1600 + String(msg).length * 60)));
        }

        // Mensaje destacado en el centro de la pantalla, para avisos que
        // merecen más presencia que un toast (p. ej. activar el modo
        // desarrollador). Mismo estilo que el resto de overlays de la app.
        function showCenteredMessage(text) {
            const overlay = document.createElement('div');
            overlay.className = 'centered-message-overlay';
            overlay.onclick = (e) => { if (e.target === overlay) closeCenteredMessage(overlay); };
            overlay.innerHTML = `
                <div class="centered-message-box">
                    <div class="centered-message-text">${escapeHtml(text)}</div>
                    <button class="btn-modal-primary" onclick="closeCenteredMessage(this.closest('.centered-message-overlay'))">entendido.</button>
                </div>`;
            document.body.appendChild(overlay);
            setTimeout(() => closeCenteredMessage(overlay), 2600);
        }

        function closeCenteredMessage(overlay) {
            if (!overlay || !document.body.contains(overlay)) return;
            overlay.style.animation = 'modalOverlayOut 0.18s ease both';
            setTimeout(() => overlay.remove(), 170);
        }

        function countWorkingDays(startDate, endDate) {
            // Los días cotizados incluyen sábados y domingos.
            // La ocultación de "Trabajando en..." en fin de semana es
            // únicamente una regla visual del detalle del calendario.
            // Cálculo por diferencia de fechas (no día a día): con un rango
            // muy grande o una fecha mal escrita, el bucle anterior podía
            // iterar miles de veces y notarse como un cuelgue momentáneo.
            if (!startDate || !endDate) return 0;
            const current = new Date(startDate + 'T12:00:00');
            const end = new Date(endDate + 'T12:00:00');
            if (isNaN(current.getTime()) || isNaN(end.getTime()) || end < current) return 0;
            return Math.round((end - current) / 86400000) + 1;
        }

