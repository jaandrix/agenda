// v6 (08-12): la v5 podía tener guardada como página de la app otra página del sitio (la presentación de /p/smed-18gy/);
// al cambiar el nombre, activate borra esa copia. v7 (11-12): la app pasa a /app/ y la raíz es la portada.
const CACHE_NAME = 'bitacora-shell-v7';
// La página de la app. La portada (raíz) se guarda solo para abrir sin red la app instalada, que entra por ella.
const PAGINA_APP = './app/';
// Las portadas de Ocio no cambian nunca: copia aparte, que no se borra al publicar versiones (ocio.js, portadasCalentar).
const PORTADAS_CACHE = 'bitacora-portadas-v1';
const PORTADAS_COPIA = 'https://avdqtnukgbejorieuunj.supabase.co/storage/v1/object/public/portadas/';
const PORTADAS_DE = /^(covers\.openlibrary\.org|image\.tmdb\.org|static\.tvmaze\.com|(cdn\.cloudflare|shared\.\w+)\.steamstatic\.com|upload\.wikimedia\.org|books\.google\.\w+)$/;
// El logo va aparte: lo pide la pantalla de carga desde styles.css y sin él, sin red, salía vacía.
const SHELL_URLS = ['./', PAGINA_APP, './manifest.json', './icon-192.png', './icon-512.png', './img/marca/logo-claro.png'];

// Lo que se carga al abrirlo también se guarda al instalar, para que funcione sin conexión aunque no se haya abierto nunca.
const BAJO_DEMANDA = ['documentos-orden', 'guia', 'guia-ia', 'tumes', 'cv', 'profesorado', 'profesorado-aula', 'estudiar', 'test', 'coleccionables', 'classroom', 'actualizaciones', 'conexiones', 'metodo', 'transporte', 'pdf-estudio', 'calendarios', 'coste-plan', 'ensayo-mes', 'dia', 'papel', 'carta', 'dos-pasos', 'viaje-antes', 'gente', 'anuario', 'papelera-vista', 'importar-tareas', 'presentar-nucleo', 'presentar', 'cocina', 'recibos'];
async function guardarEnCola(cache, urls, aLaVez = 5) {
    let i = 0;
    await Promise.all(Array.from({ length: aLaVez }, async () => { while (i < urls.length) await cache.add(urls[i++]).catch(() => {}); }));
}

self.addEventListener('install', (event) => {
    // Además del cascarón, los archivos que carga index.html con su ?v= (la lista sale del propio index publicado),
    // para que instalar la app y abrirla enseguida sin red no la deje sin estilos ni JavaScript.
    // Cada archivo por separado: con addAll, uno que fallara dejaba sin instalar el service worker nuevo y la PWA se
    // quedaba con el viejo.
    event.waitUntil(caches.open(CACHE_NAME).then(async (cache) => {
        await guardarEnCola(cache, SHELL_URLS);
        try {
            const html = await (await fetch(PAGINA_APP, { cache: 'no-store' })).text();
            const propios = [...html.matchAll(/(?:src|href)="([^"]+\?v=[^"]+)"/g)].map(m => m[1]).filter(u => !/^https?:/.test(u));
            const version = (html.match(/js\/nucleo\.js\?v=([^"]+)/) || [])[1];
            await guardarEnCola(cache, [...propios, ...BAJO_DEMANDA.map(a => `js/bajo-demanda/${a}.js?v=${version}`)]);
        } catch (e) { /* sin red al instalar: se guardan al pedirse */ }
    }));
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        // Al cambiar CACHE_NAME (v1 -> v2), esto borra también toda la
        // caché vieja que se hubiera quedado pillada sirviendo versiones
        // antiguas de la app.
        caches.keys().then((keys) => Promise.all(
            keys.filter((k) => k !== CACHE_NAME && k !== PORTADAS_CACHE).map((k) => caches.delete(k))
        ))
    );
    self.clients.claim();
});

// Solo se cachean peticiones GET al propio origen (el "cascarón" de la
// app). Todo lo que va a Supabase u otros dominios pasa siempre por la
// red directamente: los datos nunca deben servirse desde caché.
//
// Estrategia "red primero": se intenta siempre cargar la versión más
// reciente de la red, y solo se recurre a la copia guardada si no hay
// conexión. Antes era al revés (caché primero, red de fondo para la
// próxima vez), lo que hacía que una publicación nueva pudiera tardar
// varias recargas en verse — con esta app siempre necesitando conexión
// para los datos de todos modos, no tiene sentido priorizar la caché.
// Las librerías de los CDN y las tipografías también se guardan: sin
// ellas (Supabase sobre todo) la app no arranca sin conexión y se quedaba
// en negro. Se piden con crossorigin desde index.html para que la copia
// sea una respuesta normal y no una opaca (que en iPhone ocupa muchísimo).
const CDN_GUARDADOS = ['cdn.jsdelivr.net', 'cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

// Lo que no cambia nunca va primero a la copia guardada: los archivos de la app con versión (?v=, que se sube en
// cada publicación), las librerías con versión exacta y las tipografías. Antes todo iba «red primero» y sin caché,
// así que cada vez que se abría la app se volvían a bajar los 46 archivos de JavaScript y los estilos.
const fijo = (url, propio) => (propio && url.searchParams.has('v')) || url.hostname === 'fonts.gstatic.com' ||
    (!propio && /@\d+\.\d+\.\d+|\/\d+\.\d+\.\d+\//.test(url.pathname));

async function guardarCopia(request, response, url, propio) {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(request, response);
    // De un archivo propio con versión solo se queda la última: las copias viejas se borran.
    if (propio && url.searchParams.has('v')) {
        for (const vieja of await cache.keys(request, { ignoreSearch: true })) {
            const u = new URL(vieja.url);
            if (u.pathname === url.pathname && u.origin === url.origin && u.searchParams.get('v') !== url.searchParams.get('v')) await cache.delete(vieja);
        }
    }
}

// La página nueva que llega de fondo: si es de otra versión, antes de guardarla se bajan sus archivos (si no, sin red la
// página nueva pediría archivos que no están) y después se avisa a la app, que la aplica al volver a ella.
const VERSION_DE = html => (html.match(/js\/nucleo\.js\?v=([^"]+)/) || [])[1] || null;
async function actualizarPagina(response) {
    const html = await response.clone().text();
    if (!VERSION_DE(html)) return;
    const cache = await caches.open(CACHE_NAME);
    const vieja = await cache.match(PAGINA_APP);
    const vNueva = VERSION_DE(html), vVieja = vieja ? VERSION_DE(await vieja.text()) : null;
    const cambia = vNueva && vNueva !== vVieja;
    if (cambia) {
        const propios = [...html.matchAll(/(?:src|href)="([^"]+\?v=[^"]+)"/g)].map(m => m[1]).filter(u => !/^https?:/.test(u));
        // Con los que se cargan al abrirlos: sin ellos, tras cada versión esos apartados no abrían sin conexión. De seis en
        // seis, para no quitarle la red a la app abierta.
        const cola = [...propios, ...BAJO_DEMANDA.map(a => `js/bajo-demanda/${a}.js?v=${vNueva}`)].map(u => new URL(u, self.registration.scope));
        const bajar = async () => { for (let dir; (dir = cola.shift());) await fetch(dir.href, { cache: 'no-store' }).then(r => r.ok ? guardarCopia(new Request(dir.href), r, dir, true) : null).catch(() => {}); };
        await Promise.all(Array.from({ length: 6 }, bajar));
    }
    await cache.put(PAGINA_APP, response);
    if (cambia && vVieja) (await self.clients.matchAll({ type: 'window' })).forEach(c => c.postMessage({ tipo: 'version-nueva', version: vNueva }));
}

// Se piden con CORS para que la copia sea normal: una opaca ocupa varios megas de cuota cada una. Google Books no lo admite:
// su copia la pone la app y, si falta, va a la red como siempre.
async function portada(event, url) {
    const cache = await caches.open(PORTADAS_CACHE), guardada = await cache.match(url.href);
    if (guardada) return guardada;
    // Los libros, de la copia de Bitácora: Open Library tarda de 1 a 3 s por imagen. El nombre se calcula igual en la función `portadas`.
    const libro = url.hostname === 'covers.openlibrary.org' ? url.pathname.replace(/^\/b\/id\/(\d+)-M\.jpg$/, 'ol-$1') : /^books\.google\./.test(url.hostname) ? 'gb-' + url.searchParams.get('id') : '';
    let r = /^(ol|gb)-[\w-]+$/.test(libro) ? await fetch(PORTADAS_COPIA + libro, { credentials: 'omit' }).catch(() => null) : null;
    if (!r?.ok) {
        if (/^books\.google\./.test(url.hostname)) return fetch(event.request);
        try { r = await fetch(url.href, { mode: 'cors', credentials: 'omit' }); } catch (e) { return fetch(event.request); }
    }
    if (r.ok) event.waitUntil(cache.put(url.href, r.clone()).then(async () => {
        const claves = await cache.keys();
        if (claves.length > 1500) await Promise.all(claves.slice(0, 200).map(k => cache.delete(k)));
    }).catch(() => {}));
    return r;
}

self.addEventListener('fetch', (event) => {
    const url = new URL(event.request.url);
    // «Compartir» de Android (share_target del manifest). Llega por POST y se pasa a la app detrás de la almohadilla, que
    // el navegador no manda a ningún servidor: lo compartido no sale del teléfono.
    if (event.request.method === 'POST' && url.origin === self.location.origin && url.pathname === '/app/recibir') {
        event.respondWith(event.request.formData().then(d => {
            const p = new URLSearchParams();
            ['title', 'text', 'url'].forEach(k => { const v = d.get(k); if (typeof v === 'string' && v.trim()) p.set(k, v.trim().slice(0, 4000)); });
            return Response.redirect(`${self.location.origin}/app/#recibir&${p}`, 303);
        }).catch(() => Response.redirect(`${self.location.origin}/app/`, 303)));
        return;
    }
    if (event.request.method !== 'GET') return;
    const propio = url.origin === self.location.origin;
    if (event.request.destination === 'image' && PORTADAS_DE.test(url.hostname)) { event.respondWith(portada(event, url)); return; }
    if (!propio && !CDN_GUARDADOS.includes(url.hostname)) return;
    // La edición editorial (/editorial/) es otra página: si pasara por aquí, su HTML se guardaría como la portada de la app.
    if (propio && /^\/editorial(\/|$)/.test(url.pathname)) return;

    if (fijo(url, propio)) {
        event.respondWith(caches.match(event.request).then(guardada => guardada || fetch(event.request).then((response) => {
            if (response.ok) event.waitUntil(guardarCopia(event.request, response.clone(), url, propio));
            return response;
        })));
        return;
    }

    // La página (30-10, la PWA del iPhone se quedaba en negro y luego en blanco mientras Safari iba bien): va con su
    // dirección limpia, nunca copiando la petición de navegación (WebKit puede rechazarla). Desde el 05-11 (auditoría de
    // las fases 1-3), con copia guardada se sirve esa al momento y la red la pone al día de fondo (actualizarPagina);
    // antes se esperaban hasta 4 s a la red con la copia ya en el dispositivo.
    const navegacion = event.request.mode === 'navigate';
    // Solo /app/ es la app. La portada va a la red y, sin ella, a su copia (la app instalada entra por ahí y la portada la
    // manda a /app/). Cualquier otra página del sitio (/c/, legal.html...) va directa a
    // la red: antes se guardaba como la página de la app y al volver a Bitácora salía esa página.
    const esApp = url.pathname === '/app/' || url.pathname === '/app/index.html';
    if (navegacion && propio && (url.pathname === '/' || url.pathname === '/index.html')) {
        event.respondWith(fetch(url.href, { cache: 'no-store', credentials: 'same-origin' }).then(r => {
            if (r.ok) { const copia = r.clone(); event.waitUntil(caches.open(CACHE_NAME).then(c => c.put('./', copia))); }
            return r;
        }).catch(() => caches.match('./').then(g => g || Response.error())));
        return;
    }
    if (navegacion && propio && !esApp) return;
    const red =fetch(propio ? url.href : event.request, propio ? { cache: 'no-store', credentials: 'same-origin' } : undefined).then((response) => {
        if (response.ok && !navegacion) guardarCopia(event.request, response.clone(), url, propio).catch(() => {});
        return response;
    });
    if (navegacion) event.waitUntil(red.then(r => (r.ok ? actualizarPagina(r.clone()) : null)).catch(() => {}));
    const copia = () => caches.match(event.request).then(g => g || (navegacion ? caches.match(PAGINA_APP, { ignoreSearch: true }) : null));
    event.respondWith((async () => {
        if (navegacion) {
            const guardada = await copia();
            if (guardada) return guardada;
        }
        try { return await red; } catch (e) {
            const guardada = await copia();
            return guardada || Response.error();
        }
    })());
});

// ============================================================
//  NOTIFICACIONES PUSH
//  Funciona igual en PWA (iOS 16.4+/Android/desktop) que en la app nativa,
//  porque ambas cargan esta misma web — no hace falta nada específico de
//  iOS aquí. El payload lo manda la función de Supabase send-push.
// ============================================================
self.addEventListener('push', (event) => {
    let payload = { title: 'Bitácora', body: '' };
    try { if (event.data) payload = { ...payload, ...event.data.json() }; } catch (e) { /* payload no era JSON, se usa el texto tal cual */ }

    event.waitUntil(
        self.registration.showNotification(payload.title || 'Bitácora', {
            body: payload.body || '',
            icon: './icon-192.png',
            badge: './icon-192.png',
            tag: payload.tag || 'bitacora-generic',
            data: { url: payload.url || './' }
        })
    );
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const targetUrl = (event.notification.data && event.notification.data.url) || './app/';
    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsList) => {
            for (const client of clientsList) {
                if ('focus' in client) return client.focus();
            }
            if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
        })
    );
});
