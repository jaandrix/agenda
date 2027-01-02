# Bitácora — contexto para trabajar en este repo

Este archivo lo lee Claude Code automáticamente al abrir una sesión nueva en esta
carpeta. Resume cómo trabajamos, qué es Bitácora y cómo está construida, para no
tener que re-explicarlo cada vez. Se actualiza a mano cuando cambia algo importante
— no es exhaustivo línea a línea, es la foto general.

## Qué es Bitácora

Una app personal para reunir la vida entera del usuario (Alejandro)
en un solo sitio — calendario, planificador, finanzas, estudios, eventos, hábitos,
notas, viajes, coleccionables, amigos, ocio (libros/series/películas/videojuegos),
trabajo, proyectos, enlaces — en vez de repartirla entre decenas de apps sueltas.
Filosofía explícita del proyecto: nada de scroll infinito, nada de ruido, un espacio
tranquilo y propio. Es un proyecto personal en producción real, no una maqueta.

## Dónde está todo

- **Repo principal:** `C:\Users\jandr\Documents\GitHub\agenda` (GitHub: `jaandrix/agenda`,
  rama única `main`, sin flujo de PRs — se commitea y se pushea directo a `main`).
- **Sitio en producción:** appbitacora.es (GitHub Pages, hosting estático — ver `CNAME`).
  Backend: Supabase (auth + una tabla `bitacora` con los datos de cada usuario en una
  columna `jsonb`). Hay Edge Functions desplegadas (`supabase/functions/`: envío de notificaciones push,
  `bitacora-mcp`, el conector para Claude/ChatGPT — ver `supabase/sql/conector_ia.sql` —, y
  `calendario-feed`, el calendario suscribible .ics para Google/iPhone/Outlook con enlace firmado por HMAC
  (secreto `CALENDARIO_SECRET`, `calendarioFeedVersion` sincronizado para anularlo), `calendario-ics`, que
  descarga un .ics de otra web para importarlo, `portadas` (Ocio; secreto `TMDB_KEY`), `deportes` (partidos de
  tus equipos: ESPN y TheSportsDB), `entrada` (Siri y el correo), `biblioteca` (solo lectura de Ocio y Coleccionables para BiblioTec, la biblioteca 3D del repo `jaandrix/BiblioTec`; token «bibliotec» en conector_tokens, que bitacora-mcp rechaza) y `compartir` (enlaces sin registro), ver
  «Servicios públicos» en el mapa, y
  `avisos-diarios`, avisos push automáticos vía pg_cron cada 5 minutos: resumen del
  día a las 9:00 y cada evento con hora una hora antes, salvo `sinAviso` en el
  evento o `preferenciasAvisos.eventos === false` — ver `supabase/sql/avisos_diarios.sql`) y
  SQL de referencia en `supabase/sql/` (amistades, listas de ocio compartidas, viajes
  compartidos, sugerencias, snapshots...).
- **Carpeta espejo para pruebas locales:** `C:\Users\jandr\Downloads\bitacora-mirror\`
  — ver más abajo, "Cómo se prueba un cambio".
- **App nativa iOS:** `ios/BitacoraApp/` (proyecto Xcode/project.yml aparte, con
  widgets) — envoltorio nativo de la misma web app. No se ha tocado en las sesiones
  recientes; existe, pero no es el foco habitual de trabajo.
- **Apuntes:** `apuntes-window.js` + `estudios-apuntes.html` + carpeta `apuntes/` —
  un mini-editor de notas independiente, enlazado desde Estudios.
- **Memoria persistente entre conversaciones (fuera del repo):**
  `C:\Users\jandr\.claude\projects\...\memory\` — preferencias del usuario ya
  aprendidas (p. ej. "hacer `git push` a `main` sin pedir confirmación tras cualquier
  cambio"). Claude Code la carga solo, no hace falta pegarla aquí.

## Cómo está construida (arquitectura)

- **Nada de build/bundler/framework.** JavaScript vanilla, scripts clásicos (no
  módulos ES), repartidos por apartado en la carpeta `js/` (hasta el 2026-10-06 era un
  único `app.js` de ~21.000 líneas; se dividió en trozos contiguos sin cambiar el
  código). `index.html` los carga en este orden, que importa:
  `iconos` → `nucleo` (config, auth, constantes, navegación, versión móvil, buscador) → `datos`
  (carga, guardado y fusión con la nube, tema, tipografía) → `interfaz` →
  `planificador` (y hábitos) → `coleccionables` → `entradas` (modal de crear/editar,
  guardar, borrar, exportar) → `calendario` (dispatcher `render()`, Home, tiempo) → `mar` →
  `resumen` (panorama, patrones, avisos) → `ocio` → `viajes` →
  `trabajo-estudios` → `agenda-laboral` → `enlaces-proyectos` → `eventos` → `ajustes` (y notificaciones
  push) → `notas-objetivos` → `objetivos` → `finanzas` → `finanzas-pro` → `documentos` → `vault` →
  `conector` → `inicio` (init) → `nativo` → `actualizaciones` → `compra` → `estudiar` → `test` → `conexiones` → `metodo` → `universidad` → `profesorado` → `profesorado-aula` → `cv` → `social` → `perfil` → `bienvenida` → `ejemplo` → `invitar` → `asistente` → `tumes` → `servicios` → `compartir` → `guia` → `guia-ia` → `landing`.
  - Todas las funciones y variables de primer nivel son globales y compartidas entre
    archivos, así que **los nombres no pueden repetirse** entre archivos (un `let`/`const`
    duplicado rompe la carga entera; una función duplicada pisa en silencio a la otra).
  - **Nada que se ejecute al cargar un archivo puede usar funciones de un archivo
    posterior** (el hoisting no cruza archivos): en objetos que mapean vistas a funciones
    se usan flechas (`home: () => renderHome()`), y el arranque espera a
    `DOMContentLoaded`. Al añadir un archivo nuevo: en `js/` y su `<script>` en `index.html`.
  - **Bajo demanda (29-10, ampliado el 30-10):** `js/bajo-demanda/` (guía, guía para tu IA, Tu mes, CV, Profesorado, Repaso y Test, Coleccionables, Classroom, Envíos, Conexiones y Método) no va en `index.html`: grupos en `BAJO_DEMANDA` (nucleo.js). Tres formas de entrar, según quien lo use: una vista (`VISTA_GRUPO`: `render()` y `mobilePaginaSegura` lo bajan antes de pintar), una función que abre algo (sustituto como `openGuia`, que baja el archivo y la llama) o el conector (`GRUPO_DE_OP` / `GRUPO_DE_DESHACER`). Lo demás que lo llame desde fuera mira `typeof`. Un pomodoro en marcha carga Repaso al arrancar. **Al mover otro archivo:** mirar quién usa sus globales, añadirlo a las listas de nucleo.js y de `service-worker.js` (que los guarda al instalar para que funcionen sin conexión) y `pruebas/comprobar.mjs` lo exige. Finanzas sigue en el arranque: la usan muchos sitios y necesita pruebas propias.
  - `styles.css` — **~6.500 líneas**. `index.html` — el shell HTML (contenedores vacíos:
    `#content`, `#modal-container`, `#mobile-shell`...). `v23.js`, `pwa-install.js`,
    `service-worker.js` — utilidades/PWA.
- **Un único dispatcher de render:** la función `render()` mira `currentView` y llama
  a la función `renderXxx()` correspondiente, volcando HTML a `#content`. Cada
  apartado (`finances`, `studies`, `planner`, `events`...) tiene su propio
  `renderXxx()`. Al final de `render()` se llama siempre a `renderMobileShell()`
  (para que la versión móvil PWA quede sincronizada sin tocar cada punto de llamada).
- **Estado = variables globales `let`** cargadas desde Supabase al iniciar sesión
  (`entries`, `categories`, `financeProfile`, `financePro`, `studies`, `dayPlanner`,
  `habits`, `notes`, etc.) y persistidas con `saveData()` → `doSaveData()`, que hace
  un **read-merge-write** (lee lo último de Supabase, mezcla con las variables locales
  actuales, escribe) para no pisar cambios hechos desde otra pestaña/dispositivo.
  `saveData()` encola las llamadas (`saveChain`) para que no se solapen.
- **Modales:** patrón único `showModal(html)` / `closeModal()` sobre un solo
  `#modal-container` — no hay pila de modales, abrir uno sustituye el anterior.
  Si ya hay uno en pantalla (o cerrándose), `showModal` cambia solo su contenido sin volver a animar el fondo; los
  modales que traen su propio overlay (ficha de evento, formulario, documentos) se pintan con `ponerModal(html)`,
  nunca con `innerHTML` directo, por lo mismo. Para refrescar un modal abierto, cambiar su contenido por dentro.
  Nada de transiciones de vista para abrir modales (`showModalDesde` es ya un `showModal`): parpadeaban en escritorio.
  Con un modal abierto no se llama a `render()`: `repintarTrasModal()` lo deja para cuando se cierre (se veía a
  través del fondo como un destello, sobre todo en el móvil). Lo usan también los repintados que llegan solos
  (sincronizar con la nube, volver a la app, la bandeja) y `pintarSocial` (mira `modalEnPantalla()`).
  Ciclo del modal (28-10, auditoría de rendimiento móvil): `closeModal` quita el DOM al acabar la animación
  (`animationend` con respaldo; con movimiento reducido, al momento); al abrir, `abrirCapa()` deja inerte `#app` y
  `#mobile-shell` y anota la capa en el historial (atrás cierra modal o menú: `anotarCapa` / `soltarCapa`); lo que puede
  esperar a que la hoja suba va en `trasAbrirModal(fn)`. **El foco al abrir se pide solo con `enfocarSiTeclado(() => el)`**
  (en táctil no enfoca: el teclado que salía solo daba tirones). Duraciones de la hoja móvil en `--modal-abrir` /
  `--modal-cerrar`. `window.tiemposModal` guarda lo que tarda cada apertura.
  **Velos de la hoja (01-01-2027):** el difuminado bajo el título y sobre el botón pegado solo sale con `.hoja-pasa-arriba` / `.hoja-pasa-abajo` (`hojaVelos`): fijo, lavaba lo primero y lo último de la hoja.
  **Capas del móvil (29-10, plan de la PWA):** tras `showModal`/`ponerModal`, `modoCapa('compacta' | 'detalle' | 'editor')`
  (vault.js). Editor = formulario a pantalla completa con «cancelar.» arriba (`cancelarEditor`, pregunta si hay cambios),
  la acción principal pegada abajo y sin cerrar tocando fuera: crear/editar evento, movimiento, tarea y rutina. Detalle =
  hoja de consulta con filas (ficha de evento, acciones de una tarea). Compacta = registro rápido. Solo cambia en la PWA.
  Un formulario nuevo con más de tres campos va como editor. Medir con `py pruebas/medir_movil.py` (`--frio` para la primera vez) y `py pruebas/medir_escritorio.py` (usan el index.html actual, `pruebas/banco.py`; antes hay que copiar los archivos al espejo).
  **Rendimiento de las capas (30-10, medido con trazas):** en táctil y PWA se usa `aria-hidden` y no `inert` (`capaSinInert`): inert recalculaba los estilos de toda la app (peor fotograma de 150 a 50 ms al abrir, 117 a 17 al cerrar, CPU 4x). `--teclado` va en `#modal-container`, nunca en la raíz, y la hoja sube con `translate`. El repintado pendiente se hace con la hoja ya abajo y antes de aclarar el velo. Arrastrar desde los 72 px de arriba cierra (no en editores). El + del móvil abre al apoyar (`apuntarAlToque`) y se ignora el clic de ese toque. `calentarApuntar` ensaya la hoja una vez, invisible, durante la pantalla de carga (la primera apertura era la peor). Medidor en el dispositivo: Ajustes, avanzado, «medidas de los modales.» (modo desarrollador). Crear el HTML cuesta unos 5 ms: prefabricar no compensa.
- **Coherencia visual (29-12, `css/capas.css`, la última hoja que se carga):** barras de deslizar (en las hojas, la propia `barraHoja` de vault.js, encima y sin quitar sitio), modales (`ordenarHoja` en vault.js pone la X a toda hoja con título; títulos sin «+»), un solo carril de pestañas (gris con la elegida encima: `.culture-tabs`, `.est-pestanas`, `.compra-pestanas`, `.vista-seg`...) y huecos vacíos como tarjeta, sin línea de puntos. Un apartado nuevo usa esas clases, no estilos propios. Con `blurFinances`, `financeVigilarCifras` (al final de cada pintado) tapa cualquier «€» o «%» de Finanzas, sus ventanas y el móvil (ojo `.m-ojo`), y los «€» de Panorama y del inicio del móvil: no hace falta añadir clases. La ficha de una cuenta de inversión es `.inv-ficha[data-inv-cuenta]`: el repaso de precios solo la repinta a ella y nunca con un campo a medias.
- **Arranque rápido (28-10):** `startApp(session.user)` pasa el usuario a `loadData` (`usuarioArranque`); sin pagos, la
  suscripción se lee de fondo. Con copia en IndexedDB sin pendientes se pinta con ella y `sincronizarDesdeNube` la funde
  después. El móvil se pinta por zonas (`.m-zona`, `display: contents`; `mobileZonas` guarda el HTML de cada una) y solo
  se reescribe la que cambia: quien cambie a mano el menú o la barra debe vaciar su entrada en `mobileZonas`. Chart.js
  ya no se carga (no se usaba) y Leaflet se baja al abrir un mapa (`initTripMap`).
- **Diseño móvil (28-10, UXV de ChatGPT):** la barra de abajo tiene una sola regla por selector (no añadir capas «v10»: cambiar la regla). Estado de la nube con `ponerEstadoSync` (datos.js; `.estado-sync` en la barra de arriba del móvil y junto al reloj en escritorio). «apuntar.» guarda borrador en localStorage (`bitacora-apuntar-borrador-<uid>`, 3 días). Letra del móvil en `--m-fs-titulo` / `--m-fs-sub` / `--m-fs-fecha`. Con teclado, `--teclado` levanta la hoja. Sin «‹ inicio.» arriba en los apartados del móvil. Texto que informa en `--text-secondary`; `--text-muted` solo para lo desactivado o decorativo.
- **Sin conexión (datos.js, «SIN CONEXIÓN»):** copia por usuario en IndexedDB (`bitacora-copia`: `base` = datosBase y
  `local` = lo de la app, `pendiente`). `loadData` arranca con ella si no hay red (`modoSinConexion`) o si quedó algo
  pendiente; `saveData` sin red guarda la copia con `pendiente` en vez de fallar, y al volver la red (`online`,
  `volverAConectar`, o el siguiente arranque) se fusiona a tres bandas como cualquier dispositivo. `esErrorDeRed()` decide
  qué es «sin red»; el resto de errores sigue fallando como antes. Sin red se entra con la sesión guardada
  (`usuarioGuardado()`) y la suscripción leída la última vez (`bitacora-sub-<uid>`). El service worker guarda también
  las librerías de los CDN y las tipografías (`CDN_GUARDADOS`; en index.html llevan `crossorigin` para no ser opacas).
  Solo la raíz (`/`, `/index.html`) es la página de la app: las demás páginas del sitio (`/c/`, `legal.html`...) van a la red sin copia (08-12: abrir una guardaba esa página como la app; `CACHE_NAME` v6 borra esa copia). La página (navegación) se sirve de la copia al momento y se pone al día de fondo (`actualizarPagina` en service-worker.js: si cambia de versión, baja antes sus archivos y avisa con `version-nueva`, que la app aplica al volver tras 30 s fuera, `versionNuevaLista` en inicio.js). `pruebas/medir_arranque.py` mide también con el service worker activo y la página lenta (`banco._Servidor.retrasos`). El service worker sirve desde su copia lo que no cambia (archivos propios con `?v=`, librerías con versión exacta, tipografías) y borra las versiones viejas; el resto va «red primero». jsPDF y pdf.js se cargan solo al exportar o leer un PDF (`cargarJsPDF`, `PDFJS_URL` en eventos.js). La app cuenta de forma anónima qué apartados se abren (`contarApartado` en calendario.js, GoatCounter; se ve en el pulso, «Uso de la app»), y los fallos que ve la gente: errores sin capturar y avisos de error de `showToast` (`contarFallo` al principio de nucleo.js, sin números, enlaces, correos ni textos entre comillas). Las llamadas del arranque y del guardado van por `authConRed` / `consultaConRed` (nucleo.js): sin red no se hacen
  y, si no responden (6 s sesión, 12 s datos), se sigue sin red; la librería de Supabase si no esperaba ~30 s renovando.
- **Cambio de apartado (`conTransicion` / `vtAnimar`, interfaz.js):** desde el 28-12 **sin View Transitions API**: con esta hoja de
  estilos cada cambio triplicaba el trabajo (unos 600 ms de procesador frente a 200, CPU 2x). Ahora se cambia al momento y solo entra lo
  nuevo, con `opacity` y `transform` por Web Animations (`VT_ENTRADAS`); en meses, semanas y días se mueve solo `.vt-interior` o `.cal-cuerpo`.
  `vtCortar()` lo acaba al abrir una capa. **No poner clases de estado en `body` con reglas que acaben en `> *`**: rehacían los estilos de toda
  la página en cada cambio (`en-portada`, que ahora va en `#main-header`).
  Lo mismo con `:has(...) > *`: una regla así rehacía los estilos enteros con cualquier cambio, incluido el reloj de cada segundo (143 ms frente a
  9,5). El estado va en una clase del contenedor (`.con-grafica`); `comprobar.mjs` lo vigila. Renderizar no anima. Al volver a la app, `alVolverEscalonado`
  (inicio.js) reparte la nube, la bandeja y lo demás, y se cancela si se vuelve a ocultar. Finanzas cachea los saldos por pintado
  (`financeSaldosCache`, se vacía en `render()` e `invalidarCachesDerivadas()`).
- **Avisos dentro de la app (`js/avisos.js`, 28-12):** la campana y «para ti.» del apartado `avisos` pintan `computeNotifItems()` (grupos hoy,
  pendiente y amigos). Cada aviso lleva una `clave` estable; vistos y quitados van en localStorage `bitacora-avisos-<uid>`. `avisosRevisarMomento`
  (cada 30 s) saca la tarjeta `#aviso-vivo` cuando toca avisar de un evento (`avisosDeEvento`). Un aviso nuevo se añade con `poner(...)`.
  Los avisos breves (`showToast`, `showToastConDeshacer`, botón `.toast-boton`) van arriba en el móvil y abajo en el escritorio, siempre por encima de las
  hojas (z-index 1250); duran según su texto. Lo que se aplica desde la bandeja sale en una tarjeta (`avisoVivo(..., { dura, error, icono, cosas })`) con lo que ha cambiado; en el ordenador ambos son pequeños, con el fondo de las tarjetas y un icono por cosa (29-12, a petición de Alejandro). Azul de Bitácora (`.bien`, `#C9D8F7`, claro: el de antes le parecía oscuro; todos con reborde negro de 3 px, 30-12) si ha salido lo que se buscaba, neutro si solo informa (`AVISO_NEUTRO`) y rojo solo si falla.
- **Nota de Ocio (28-12):** de medio en medio punto, como en el iPhone: `rating` lleva la parte entera y `ratingMedia` la nota con su medio. Leerla
  siempre con `notaOcio(e)` y escribirla con `camposNota(n)`; las estrellas, con `estrellasHtml` / `estrellasCampo` (ocio.js).
- **Entorno y arranque (05-11, fase 1 del plan de sensación nativa):** `appEntorno` (nucleo.js) decide una vez `browser` / `pwa` / `ios-wrapper` (clases `app-pwa`, `app-ios-wrapper`, `app-mobile` en `<html>`, `appEntorno.puede('haptics')`...); la envoltura iOS inyecta `window.__BITACORA_NATIVE__` al empezar el documento (`marcaNativa` en ContentView.swift) y `isMobileStandaloneMode()` la reconoce: no añadir comprobaciones nuevas de `display-mode`. Con sesión de Supabase guardada (`sesionGuardadaLocal`) y copia local lista (`copiaLocalLista`), el arranque entra ya y comprueba la sesión a la vez; solo un «no» claro del servidor saca al acceso. El logo se queda 400 ms como mucho. Medir con `py pruebas/medir_arranque.py` (y `--cpu 1`).
- **Historial del móvil (05-11, fase 2):** cada pantalla del móvil es una entrada del historial (`{ bitacoraVista, n }`, `mobileAnotarVista` / `mobileVolverA` en nucleo.js; el único `popstate` está en vault.js y atiende antes las capas). **En iOS instalado (PWA y envoltura) no se anota nada en el historial, ni pantallas ni capas** (`mobileSinHistorial`): el gesto nativo de Safari/WKWebView arrastraba la web entera con la barra y una foto gris (visto en el iPhone el 05-11; la envoltura lleva `allowsBackForwardNavigationGestures = false`). Allí manda `mobilePila` (las pestañas de la barra y el inicio son raíz; lo demás se apila). **Sin desplazamiento lateral (06-11, a petición de Alejandro tras probarlo en el iPhone):** se quitó el gesto propio del borde (volver y cambiar de pestaña deslizando) y las páginas y las pestañas internas del móvil solo funden; en iOS se vuelve con los botones de la app (barra, menú). Atrás del sistema (Android) vuelve con el scroll de esa pantalla (`mobileScrolls`; cambiar de pestaña también lo conserva, entrar desde el menú empieza arriba). Navegar con una capa abierta reutiliza su entrada. `switchView` en el móvil pasa siempre por `mobileIr(view, tipo, afterEnter)`, también con `afterEnter` (subapartados): un camino aparte perdía el scroll y no entraba en la pila (auditoría del 05-11). Mantener pulsado «menú.» abre «más usados.» (`openMasUsados`, visitas contadas en localStorage `bitacora_m_visitas`). La barra de abajo no lleva la pestaña encendida en su HTML (`mobileMarcarPestana`), así no se rehace al navegar. Medir con `py pruebas/medir_navegacion.py`.
- **Hojas (05-11, fase 3):** `openSheet({ content, mode, propia, clase, dismissible, onClosed })` / `closeSheet()` (vault.js) es la entrada común para abrir una capa: por debajo, `showModal` (o `ponerModal` con `propia: true`) y `modoCapa`; `mode: 'apuntar'` pone `.hoja-apuntar`; `onClosed` se llama cuando la hoja se ha quitado del todo (después del repintado pendiente). Las hojas nuevas van por aquí; ya lo usan Apuntar, la ficha de evento, el editor de movimientos, el registro rápido y el gestor de suscripciones. Cierre de la hoja móvil: `--modal-cerrar` .14s y velo .06s (el cierre rozaba los 250 ms). Atrás en un editor con cambios pregunta antes de descartar. Un segundo toque en `.btn-modal-primary` antes de 600 ms se ignora (sin dobles altas). `closeModal(); render();` ya está coordinado: `render()` no pinta mientras la hoja se cierra y lo hace con la hoja abajo.
- **Toque y háptico (05-11, fase 4):** en el móvil, lo pulsable (`button`, `[onclick]`, enlaces...) recibe `.pulsado` en el pointerdown y lo pierde al levantar o en cuanto el dedo se mueve 10 px (nucleo.js): el `:active` de iOS dentro de lo que hace scroll llegaba tarde. Estilo en styles.css junto a `.m-check.on` (círculos y pestañas encogen, lo demás baja de opacidad). Al marcar, el círculo se sella (`m-check-sella`; el repintado posterior lo continúa con `mobileSeguirSello`). `haptico('suave' | 'exito' | 'aviso')` manda un toque a la app nativa por el puente `bitacoraNative` si `appEntorno.puede('haptics')`; en la PWA no hace nada (el iPhone no deja vibrar desde una web). Lo usan marcar tarea/rutina y apuntar. **Fase 5 (06-11):** el menú del móvil cerrado lleva `.m-menu-dormido` (`display:none`; oculto con visibility costaba ~11 ms de diseño en cada repintado; `content-visibility` no ahorraba nada); `toggleMenuMovil` lo despierta antes de abrir y lo duerme a los 340 ms de cerrar. El repintado tras marcar (`repintarTrasPintar`) espera a que acabe el sello y se junta si se marcan varias seguidas. Para buscar qué commit empeoró algo: `BITACORA_INDEX` en banco.py mide con el index.html de otro commit. Los tiempos del banco varían mucho entre tandas: comparar siempre en la misma tanda y alternando.
- **App de iPhone (06-11, fase 6):** `ios/BitacoraApp/BitacoraApp/Nativo.swift` y `js/nativo.js` (solo actúa en la envoltura, `nativoActivo`). Puente con respuesta `bitacoraNativa` (`nativoPedir(accion)`: info, compartir, abrir, biometria, ajustes, avisos, pendientes); el de siempre, `bitacoraNative`, sigue para widgets y háptico. En la app: `navigator.share` va a la hoja nativa (también con archivos), los enlaces tocados de otras webs y `window.open` se abren en Safari dentro de la app, `confirm()`/`alert()` funcionan (sin `WKUIDelegate` confirm daba siempre false), las descargas acaban en la hoja de compartir, Face ID opcional para abrir la app (nativo) o para Finanzas (`nativoRevisarFinanzas`, envuelve `render`), avisos locales una hora antes de cada evento e insignia con las tareas de hoy (se mandan al ir a segundo plano). Recibir de otras apps sin extensiones (SideStore no las instala): `bitacora://apuntar?texto=` y «Abrir en» de un .txt, que llegan a Apuntar como borrador. Ajustes en Ajustes → conexiones → «app del iphone.» (`renderAjustesNativo`, guardados en el iPhone). Compilar y probar: `ios/BitacoraApp/FASE6.md`.
- **App nativa SwiftUI (06-11, guía de ChatGPT, fases 0 y 1):** target `BitacoraNative` en `ios/BitacoraApp/` (`com.bitacora.nativa.dev`, «Bitácora β», esquema `bitacoradev://`), aparte de la envoltura. Desde la 0.7.0 (08-11) cubre plan, calendario, finanzas (lectura y alta), rutinas y notas, y hay un .ipa definitivo (`com.bitacora.app`) que sustituye a la envoltura; escribe por operaciones idempotentes sobre la nube. Acceso con Supabase por URLSession, sesión en el llavero, copia local por usuario, `SyncEngine` que solo trae y `DocumentoBitacora` que conserva los bytes de cada clave de primer nivel (nunca reescribir la fila entera). Contrato en `ios/BitacoraApp/CONTRATO-DATOS.md`; decisiones y siguiente fase en `NATIVA.md`. **Al añadir una clave a `DATOS_SINCRONIZADOS`, añadirla a `ContratoDatos.swift`** (`node --test pruebas/contrato-ios.mjs` lo vigila). Workflow `ios-nativa.yml` (tests, análisis, .ipa `BitacoraNativa-unsigned-ipa`).
- **Inicio del móvil (06-11, captura de Alejandro):** «ahora.» es un bloque con tinte suave del acento (`.m-ahora-bloque`: hora, «siguiente, HH:MM título» y el bus de `renderMobileBus` debajo de un filete, ya sin «tu bus.»); el día elegido de la semana en el acento; «hoy.» con «N pendientes, N hechas» (solo cuenta lo que se marca) y una rayita (`.m-dia-raya`), sin el «+»; la agenda en lista continua sin la marca de «ahora» (lo en curso o arrastrado en el acento, `.en-curso`); «pendientes sin día.» reducido con contador, «ver todas» (`mobilePendientesTodas`) y solo la primera. La pestaña encendida de la barra lleva el tinte del acento y un punto.
- **PWA / versión móvil:** cuando la app se abre en modo standalone (añadida a
  pantalla de inicio en iOS/Android), se oculta la interfaz de escritorio y se
  muestra un `#mobile-shell` aparte que sigue siempre a `currentView`: inicio con el
  mes en bolitas (días con cosas en `--m-acento`, se pulsan para ver ese día) y
  teselas con cifras, menú a pantalla completa con filas numeradas (botón de arriba a
  la derecha, `toggleMenuMovil`) y una página por apartado con título enorme en dos
  tonos (`renderMobileCabecera`). Planificador, Finanzas, Estudios, Hábitos, Eventos,
  Notas y Viajes tienen vista propia (`MOBILE_SECCIONES`); el resto reutiliza su
  `renderXxx()` de escritorio dentro de `.m-generico`. Navegar con `mobileIr(view, tipo)` (si ya estás en esa
  vista, sube arriba; la página entra de lado con `.m-pag-adelante`/`.m-pag-atras` o funde desde la barra con `m-pestana`, sin View Transitions, que en iOS
  parpadeaban; **sin `viewport-fit=cover`**: con él iOS dejaba un hueco vacío bajo la barra
  de abajo y la landing quedaba bajo la hora sin poder pulsarse; al bajar,
  `body.m-plegada` recoge el título en la barra de arriba). En `.m-generico`, una sola acción naranja (`btn-modal-primary`) y
  el resto de botones con tinte translúcido. Barra de pestañas abajo (`renderMobileTabbar`: inicio, plan, + captura, el último
  apartado visitado `mobileReciente` y menú; el botón de menú de arriba está oculto). El inicio enseña la
  semana del día elegido (o el mes en bolitas, `mobileVerMes`); desde el 29-10 es «editorial» (`.m-home-editorial`: temperatura arriba a la derecha en la barra, semana plana, `renderMobileAhora` con «ahora.»/«lo próximo.» a partir de `mobileDiaConHora`, línea de tiempo sin tarjetas y «pendiente para hoy.»; el de antes está en la etiqueta git `antes-home-editorial`) y el día como horario (`.m-tl`, con marca de
  "ahora"; la semana va en un carrusel nativo de tres semanas con encaje por semana, `mobileCentrarCarrusel` / `mobileCarruselPaso`; el mes en bolitas se desliza con `mobileDeslizarFranja`). Hoy, el inicio enseña también las tareas sin día (`renderMobilePendientesInicio`) y lo hecho se queda 30 minutos (`hechaEn`, que guardan las tareas, las sin día y las recurrentes al marcarse; `mobileHechaReciente` repinta al cumplirse) y luego se va, salvo con «ver las hechas.» (`mobileVerHechas`). Al volver de segundo plano
  más de 30 s se repinta sola (`refrescarAlVolver`, inicio.js) y si cambió el día vuelve a hoy. Estudios en el móvil enseña el horario
  un día cada vez (`renderMobileHorario`). Paleta propia del móvil (`body.mobile-standalone` / `body.pwa` + tema) con `--m-superficie`
  para las tarjetas. Tamaño de letra del móvil con `zoom` (`TAMANOS_LETRA` en datos.js): dentro de lo que lleva zoom (`.m-app`, las hojas de los
  modales) las medidas de pantalla (vh, dvh, vw) se dividen por `var(--m-zoom, 1)`, o la hoja sale por arriba. Al tocar una pestaña de
  `PESTANAS_ANIMADAS` (interfaz.js) lo de debajo entra de lado (`animarCambioPestana`). Iconos de categorías de Finanzas: el set del
  usuario en rejilla de 48 (`FINANCE_PRO_CATEGORY_ICON_SET`), no rehacerlos.
- **Temas:** "pizarra" (gris azulado con tinta azul marino, clase `body.papel.pizarra`, sus colores al final de
  `styles.css` en "TEMA PIZARRA"; barra lateral y barra de abajo en `#1A2D42`). Y los de siempre: "asfalto" (oscuro, por defecto, sin clase; en el ordenador, el carbón de css/escritorio.css, y en el móvil, su casi negro), "papel" (claro, clase
  `body.papel`) y "teja" (piedra cálida, negro y granate `#8A2233` desde el 30-10, antes naranja, con texto blanco encima; por
  compatibilidad conserva la clave `acuarela` y las clases `body.papel.acuarela`:
  hereda todo lo de papel y añade su paleta). Variables CSS en `:root`, `body.papel` y
  `body.papel.acuarela`; los colores por elemento de teja están al final de
  `styles.css` ("TEMA TEJA"). Se elige en Ajustes (`setTheme`). Hay un tema "fundador" (dorado) solo para la cuenta del creador, y "oliva" (marfil, oliva y ciruela; `body.papel.oliva`, al final de styles.css) para quien invita a un amigo o entra invitado (`temasDisponibles()`, `temaAmigosDesbloqueado()`). La cuenta del creador los tiene todos: la contraseña de desarrollador se pone una vez y queda en la cuenta (`user_metadata.desarrollador`, `cuentaDesarrollador`, `marcarCuentaDesarrollador` en vault.js), con el modo desarrollador encendido al entrar en cualquier dispositivo. **Al añadir un tema** hay que tocar `THEMES` /
  `THEME_CLASSES` (datos.js), las muestras de `renderSelectorTema` y de `renderMobileMenu` (nucleo.js)
  y el script en línea de `index.html`: si falta una muestra, la PWA se queda en negro.

## Convenciones establecidas (seguirlas sin que haga falta repetirlas)

- **Etiquetas en minúscula y con punto final:** "hoy.", "grabar datos.",
  "planificador.", "trabajos./exámenes." — es el estilo de toda la app, no una excepción.
- **Iconos "TARJETA BITACORA":** SVG sólidos, geométricos, `fill="currentColor"`
  (para heredar el color del tema), normalmente `viewBox="0 0 100 100"` salvo que se
  use un trazado vectorizado real proporcionado por el usuario (entonces se respeta
  su propio viewBox).
- **Sin comentarios** salvo que expliquen un motivo no obvio (una decisión de diseño,
  una limitación, un bug ya corregido y por qué se hizo así). Nunca comentarios que
  describan qué hace el código.
- **Diffs mínimos**, sin refactors no pedidos, sin abstracciones prematuras.
- **Sin punto medio («·») como separador** (2026-10-18): en la interfaz, comas, o un espacio tras una etiqueta que
  ya acaba en punto («hoy. tareas.»). Lo que llega por el conector se limpia (`sinPuntoMedio` en el servidor,
  `sinPuntoMedioConector` en la app) y la IA tiene la instrucción de no usarlo.
- **Sin gestos de plantilla** (barrido del 2026-10-17, para que no "parezca hecha con IA"): nada de rayas de color a
  un lado (`border-left`/`inset` de 2px+ en tarjetas o filas: el color va en un punto o en el asa; la prioridad de
  una tarea, en el aro del círculo de marcar), ni pastillas: botones, chips y pestañas llevan esquina de 10 px
  (grupos de pestañas 12 px por fuera y 8 px dentro); redondo solo lo que significa algo (marcar, contadores, barras),
  ni etiquetas en mayúsculas espaciadas (las etiquetas van en minúscula), ni etiquetas pequeñas encima de un título,
  ni números de sección, ni velos con `backdrop-filter: blur`, ni tarjetas que se elevan al pasar el ratón, ni
  resplandores radiales de acento, ni anillos de progreso como adorno (en su lugar, sellos), ni rayas largas («—»)
  como inciso en los textos. Los iconos pequeños son `<i class='ico ico-x'>` (x, izq, der, lapiz, bajar, repetir,
  apagar, cambio: máscaras SVG en styles.css), nunca glifos (✕ ‹ › ✎ ⭳ ↻ ⏻ ⇄) ni emojis. La selección, el cursor, el
  foco y las barras de scroll llevan la tinta del tema. En el inicio del móvil, el día va en renglones con puntos
  guía (`.m-libro`), no en teselas.
- **Escapar siempre (seguridad, 2026-10-20):** `escapeHtml` escapa también las comillas (para textos dentro de atributos);
  dentro de una cadena JS en un atributo (`onclick="f('...')"`) se usa `jsAttr()`, nunca `escapeHtml(...).replace(/'/g, ...)`.
  Lo que llega de otras personas (amigos, enlaces compartidos) es lo más delicado. Contraseñas del Vault con PBKDF2
  (`hashPassword` / `comprobarClave`); las de cuenta pasan por `revisarContrasena` (8 caracteres y Have I Been Pwned).
  Auditoría de la base de datos en `supabase/sql/auditoria_seguridad_2026-10.sql`.
- **`box-sizing: border-box` es global** (reset al principio de `styles.css`): el borde y el relleno cuentan dentro del ancho. Los pseudoelementos no lo heredan: en ellos se declara.

## Sesiones con clave de API o en paralelo

Si esta sesión trabaja con una clave de API (no la cuenta Pro de Alejandro), o es una de varias sesiones a la vez sobre
encargos sueltos, **antes de nada lee `trabajo-api/LEEME.md`** y sigue su ciclo: ficha `API-NNN` confirmada en el chat,
worktree propio, solo los archivos permitidos, CI en verde si hay Swift y entrega en el chat sin informes `.md`. En esas
sesiones no se hace push a `main` ni se sube la versión `?v=`: lo hace el coordinador al integrar (esto prevalece sobre el
paso 7 de «Cómo se prueba un cambio»).

## Skills de diseño instaladas (en `~/.claude/skills`, no en el repo)

- **Emil Kowalski** (`emil-design-eng`, `animate`, `review-animations`,
  `improve-animations`, `find-animation-opportunities`, `animation-vocabulary`):
  criterio para animaciones (ease-out fuertes, UI < 300 ms, solo transform/opacity,
  nada en acciones de teclado, reduced-motion).
- **Impeccable** (`impeccable`): auditar y pulir tipografía, contraste, espaciado y
  estructura. Solo están su SKILL.md y sus guías: el lanzador `scripts/impeccable`
  (que descarga y ejecuta un binario) y sus hooks NO se instalaron a propósito; usar su
  modo de reserva ("Launcher unavailable": leer el contexto del proyecto directamente).
- **La identidad de Bitácora manda** sobre las opiniones de cualquier skill: Poppins,
  minúsculas con punto, los tres temas, iconos sólidos geométricos, el brutalismo de la
  bandeja. Se usan para detectar fallos y pulir, no para rediseñar a su gusto, y los
  cambios que propongan se enseñan al usuario antes de aplicarlos.

## Subagente explorador (Haiku)

`.claude/agents/explorador.md`: subagente con Haiku y solo lectura (Read, Grep,
Glob), que se lanza con el Agent tool (`subagent_type: "explorador"`). **Solo para
exploraciones grandes o abiertas**: entender un apartado que no se conoce, seguir un
dato a través de varias funciones o revisar cientos de líneas de `js/` o `styles.css`.
Ahí ahorra cupo del plan Pro porque a la conversación principal solo llega su resumen.

No usarlo para localizar algo concreto (un nombre de función, una clase, una
variable): cada lanzamiento cuesta unos 10.000 tokens fijos (medido el 2026-10-06),
mucho más que un `Grep` directo. Además se inventa detalles periféricos de vez en
cuando, así que antes de editar hay que comprobar en el sitio exacto lo que dice. Las
ediciones, las pruebas y las decisiones las hace siempre el agente principal.

Lo que más cupo ahorra no es el explorador sino las conversaciones cortas: una sesión
nueva por tema (CLAUDE.md y la memoria ya llevan el contexto) y capturas de pantalla
a menor resolución.

## Cómo se prueba un cambio (no hay suite de tests, salvo la del dinero)

**Pruebas de Finanzas (`pruebas/finanzas.mjs`, 01-11):** `node --test pruebas/finanzas.mjs`; las lanza también `comprobar.mjs`. Ejecutan el importador real en Node, sin navegador, contra `pruebas/extractos/`. Esa carpeta se publica en GitHub Pages: solo extractos pasados por `pruebas/anonimizar_extractos.mjs`, nunca los reales. Las marcadas `todo` son errores conocidos: al arreglar uno se quita la marca. Una de ellas abre cada pantalla de Finanzas (escritorio y móvil) y falla si alguna da error: la sintaxis no ve un nombre borrado que solo se usa al abrir algo (pasó con el registro rápido el 02-11). Las comisiones de Revolut (columna Fee) entran como gasto aparte con `comision: true` y concepto del banco «Comisión»; el cuadre las descuenta del saldo de su fila.
**Pruebas de sincronizar (`pruebas/sincronizar.mjs`, 02-11):** la fusión a tres bandas entre dispositivos con la app real (tareas marcadas en un dispositivo mientras el otro arrastra a hoy). `PREPARAR_FUSION` (datos.js) arrastra el planificador en base, local y nube antes de comparar.

1. Editar los archivos de `js/` y `styles.css` en el repo real.
2. Copiar los archivos tocados a `C:\Users\jandr\Downloads\bitacora-mirror\`.
3. Servir esa carpeta en local: `py -m http.server <puerto>` (usar un puerto libre
   cada vez, matar el proceso al terminar).
4. Abrir en el Browser pane integrado (`preview_start`/`navigate`), y para lo que
   necesite datos de sesión/Supabase, montar una página de prueba mínima en el
   scratchpad que defina un `window.supabase` de mentira (`createClient` devolviendo
   stubs) antes de cargar los archivos de `js/`, rellene las variables globales necesarias a mano
   (`entries`, `studies`, `financePro`, etc.) y llame directamente a la función
   `renderXxx()` o a la lógica a probar.
5. Verificar visualmente (screenshot) y/o por JS (`javascript_tool`) antes de dar el
   cambio por bueno.
6. **Si cambian `styles.css` o algún `.js`, subir la versión `?v=` de index.html** (todas a la vez:
   GitHub Pages deja que el navegador guarde CSS/JS 10 minutos, y sin cambiar la versión se mezcla
   el HTML nuevo con el CSS viejo).
7. Commitear y hacer **`git push origin main` sin pedir confirmación** (instrucción
   permanente del usuario) — mensajes de commit en español, descriptivos, con la
   línea `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Si un mensaje de
   commit lleva comillas dobles anidadas y falla por parseo en PowerShell, escribirlo
   a un archivo en el scratchpad y usar `git commit -F <archivo>`.
8. Para PDFs: `pdftoppm` no está instalado en este entorno (no se puede usar
   `Read` con `pages` para renderizar páginas como imagen) — usar `pdftotext -layout`
   o `pypdf`/`reportlab` (instalables con `py -m pip install`) en su lugar.

## Mapa rápido de apartados grandes ya construidos

- **Rediseño del 01-01-2027 (estudio aprobado por Alejandro; `js/mar.js`, `css/mar.css`, que se carga la última):** manda sobre lo que diga más abajo del calendario, el planificador, el menú y el inicio del móvil.
  - **Color por ámbito:** `AMBITOS` y `ambitoDe(x)`; clases `.a-dia` (azul), `.a-casa` (verde), `.a-obra` (ámbar), `.a-gente` (coral), `.a-app`, con `--amb` (puntos) y `--amb-tinta` (iconos y letras). Un apartado nuevo se apunta en `AMBITOS`.
  - **El mar:** `marCosas(iso)` da lo que tiene hora; en el ordenador `marPintar()` (al final de `render()`) pone `#mar` (dibujo, fijo) y `#mar-cosas` (botones); alto con nombres si cabe bajo el calendario y `.mar-bajo` (en una línea, `--mar-hueco`) si no. Los nombres que no caben salen al pasar el ratón en lugar del que pisan (`marTurno`), nunca en una burbuja. Entero solo en el inicio: en los demás apartados no se quita, se hunde (`.mar-calma`, 1,1 s) hasta una línea al pie. El contenido pasa siempre por detrás del agua (`#mar` va por encima de `#content`; los nombres y la barra de apuntar, por encima de `#mar`). `pruebas/navegador.mjs` quita las transiciones: para medir movimiento hay que anularlo en una copia. En el móvil es la zona `data-z="mar"`, decorativa. Ya no existe la franja «hoy.» ni «ahora.».
  - **Iconos:** `js/iconos.js` **se genera** con `node scripts/iconos.mjs` (recetas de dibujo en `ICO`); se usan con `icono('nombre')`. El iPhone usa los mismos: **después, `node scripts/iconos-ios.mjs`** (lo vigila `contrato-ios.mjs`). No dibujar SVG sueltos. `apuntar.js` corre también sin la app y por eso mira si `icono` existe. El motor del iPhone carga `iconos.js` antes que `nucleo.js`.
  - **Planificador del ordenador:** tres columnas (`renderPlannerDia`), huecos libres (`plannerLibre`), pendientes arrastrables (`pendienteArrastrar`, `asignarPendiente(id, offset, hora)`).
  - **Móvil:** menú en cuadrícula (`.m-caja`, `mobileMenuGrupos`), cuentas en mosaico (`renderPatrimonioMovil`, elegido por Alejandro: no volver a la lista) y hoja de cuenta (`openCuentaMovil`).
  - **iPhone 3.18 (02-01-2027, lo que pidió Alejandro al ver la 3.17; no volver atrás):** barra flotante en cápsula con el + azul a su derecha (ni barra a lo ancho ni + negro); el agua está en todas las pestañas y sube en Inicio (`MarDeFondo`); inicio, plan, calendario y menú se pasan con el dedo (`PasoPestanas`); menú con ajustes arriba, «más usados.» en color y el resto en una sola tinta; las acciones de cada página van arriba a la derecha (`CabeceraPagina`), sin fila propia; Finanzas con las pestañas en cápsula y sin el mes.


- **iPhone 3.14 (30-12), velocidad y volver:** pestañas montadas de antemano, sin formateadores ni análisis de datos en el hilo principal, páginas en `LazyVStack` y `CabeceraPagina` en todo apartado. Antes de dar por bueno un cambio de fluidez, `gh workflow run ios-capturas.yml -f recorrido=true` (tiempos y captura de cada apartado). El origen de los datos externos se cita en `legal.html#fuentes`: **un servicio nuevo se apunta ahí**.
- **iPhone 3.11 (30-12):** la app nativa lleva dentro `js/bajo-demanda/gente.js` y `presentar-nucleo.js`: **al tocar gente.js o las funciones que usa (listadas en `gente-puente.js`), `node --test pruebas/gente-ios.mjs`**; el canal del mando lo pone `mando.js` y habla con la misma `/p/`. Detalle en `ios/BitacoraApp/NATIVA.md`.
- **Calendario (vista `calendar`, antes «Home»):** una franja compacta «hoy.» empuja a la acción sin desplazar el mes; vistas día/semana/mes; en la vista mensual, los eventos se marcan
  como puntos de color (no líneas) bajo el número de cada día. Los puntos usan `colorPunto(color, clave)` (datos.js): en los temas de color, lo negro, gris o sin color toma la paleta `--punto-1..6`; en asfalto y papel, su gris. El modal de un día es una página de agenda (`showDayEntries`, `renderDayEntryRows`, `.hoja-dia`): hora delante, sin rayas ni cajas, solo datos útiles, la X al pasar el ratón y «+ añadir.» como texto. La insignia de beta es un círculo «BT» junto al nombre en la barra lateral (`.sidebar-brand .beta-insignia`).
- **Panorama (vista `home`, antes "Centro resumen"):** «a tener en cuenta.» y una tarjeta ancha «hoy.» son estables; debajo, tarjetas secundarias elegibles por perfil y estadísticas con «tu estancia en bitácora.».
- **Planificador:** timeline diaria (pestañas Hoy/Mañana/Pasado mañana, cada día
  empieza a las 4:00 am, lo no marcado se arrastra al día siguiente destacado en
  granate), tareas recurrentes y backlog sin día («pendientes sin día.», «→ hoy» lo pasa a la timeline).
  Escritorio desde el 06-11 (`renderPlanner`, estilos colgados de `.pl-ed` al final de styles.css): agenda
  editorial a dos columnas sin tarjetas: cabecera con fecha, «x de y hechas.» y una raya por tarea
  (`plannerProgreso`); pestañas, «+ tarea.» y «recurrentes.» en una barra; filas con hora mono, punto sobre la
  línea, círculo con check y nota, la hora en curso y lo arrastrado en granate; la fila abre la tarea
  (`plannerFilaClic`) y el círculo solo marca. A la derecha, «pendientes sin día.», «recurrentes de hoy.» y
  «siguientes pasos.»; se apila por debajo de 1.050 px. El móvil tiene su propia vista (nucleo.js).
- **Herramientas del día (28-12, menú «···» del planificador, `plannerMenu`; `js/bajo-demanda/dia.js` y `papel.js`, grupo `dia`):** «lo que cabe.» (`duracion` en minutos), «modo una cosa.», «cierre tranquilo.», «semana de mínimos.» (`apartada` en tareas, `pausas` en rutinas y recurrentes, `dayPlanner.minimos`; lo que pinte tareas usa `plannerVisibles`, y las rutinas, `enPausa`) y «hoy en papel.» (el CSS de impresión solo existe con la hoja abierta). Informan o hacen lo que se les pide: nada se abre solo. Las rutinas usan `rutinaHoy()` (día hasta las 4:00), nunca `todayISO()`. Notas sueltas (`suelta`, `date: ''`) y carta con llave (`js/bajo-demanda/carta.js`: cerrada, el texto vive en `carta.texto` y `content` va vacío; mirar `cartaCerrada` antes de enseñar o editar una nota). Repartir el temario: `temarioReparto` en estudiar.js.
- **Papelera (28-12, `js/papelera.js`, `js/bajo-demanda/papelera-vista.js`):** borrar no pregunta: se hace, sale «deshacer.» y queda 30 días en `papelera` (sincronizada). Se guarda envolviendo las funciones de borrar de `PAPELERA_BORRADOS`: **una función de borrar nueva se apunta ahí** y no lleva `confirm()`. Siguen preguntando los archivos subidos, lo compartido con otras personas y lo definitivo.
- **Móvil en el navegador, menú corto y buscador (28-12):** un teléfono sin instalar usa el mismo `#mobile-shell` (`appEntorno.movil`; `elegirVersionMovil`, localStorage `bitacora-version-clasica`). `apartadosConfig.menuCorto` solo en cuentas nuevas. «buscar en todo.» es `openBuscar` (barra.js).
- **Traer tareas y compartir desde Android (29-12):** `js/bajo-demanda/importar-tareas.js` (CSV de Todoist y TickTick; lo ya traído, en `dayPlanner.importadas`). `share_target` → el service worker lo pasa por `#recibir&…` a un borrador de apuntar. (`apuntarRecibido`).
- **Finanzas:** dos sistemas conviven — "Finanzas PRO" (cuentas Efectivo/Bancos/Online
  + transacciones + categorías + reglas de importación + registro rápido) y un
  sistema "simple" más antiguo (patrimonio operativo/emergencia/inversión). "Largo
  plazo": planificación mensual de sueldo + aportaciones repartidos en casillas,
  historial mes a mes, wishlist con semáforo según el sueldo sin asignar acumulado,
  múltiples cuentas de inversión. Export a Markdown pensado para pegar en una IA.
  Sin pagos dentro de la web: la versión de ordenador es gratis y no se menciona precio en la portada; las apps de
  las tiendas se compran allí (ver `legal.html`). No hay Stripe, ni suscripciones, ni socios fundadores, ni códigos de
  regalo: no volver a ponerlos ni mencionarlos. Bienvenida de 6 pasos para cuentas nuevas: `js/bienvenida.js` (marca
  `bienvenida`, sincronizado). Textos legales en `legal.html`; eliminar cuenta: Edge Function `eliminar-cuenta`.
- **Estudios:** asignaturas con exámenes/trabajos (bloques con estética editorial en
  blanco y negro, agrupados en pendientes/pasados), horario semanal, notas rápidas.
  Los trabajos con fecha se sincronizan automáticamente como tarea del Planificador
  ("trabajo pendiente. ...") el día de entrega — con cuidado especial en que el
  estado "hecho" sobreviva a que esa tarea se archive al pasar su día (la fuente de
  verdad permanente vive en el propio trabajo de Estudios, no en la tarea efímera del
  Planificador).
- **Universidad (`js/universidad.js`, vista `universidad`, opcional):** la carrera por cuatrimestres
  dentro de `studies.carrera` (grado, créditos, `cuatrimestres` con fechas de clases/exámenes/
  extraordinaria y su `horario`, `actual`); cada asignatura lleva `cuatrimestre`, `creditos`,
  `notaActa`, `convalidada`, `anual` (un periodo 0 es un curso completo). Con ella activa, Estudios lista solo `asignaturasEnCurso()`, y al
  cambiar de cuatrimestre (`hacerCuatriActual`) se guarda/recupera `studies.schedule`.
- **Profesorado (`js/profesorado.js`, vista `profesorado`, opcional):** cuadrante tipo hoja de cálculo
  (columna por clase con su `color`, fila por día) en `profesorado` (sincronizado: `clases`, `sesiones`
  —varias por casilla, `hecha` true/false/null = sin casilla, `descartada`—, `festivos`, `nombresFestivos`,
  `curso`). Las tareas se arrastran con puntero (`profeArrastrar`, vale en iPhone) y se corren "como
  vagones" (`profeEmpujarClase` / `profeAdelantarClase`) al correr una pendiente o al marcar/quitar un día
  no lectivo. Calendario escolar de Zaragoza 2026-27 en `PROFE_CALENDARIOS`. Importa el JSON que genera una
  IA con `PROFE_PROMPT_IA`; ejemplo en `ejemplos/cuadrante-ejemplo.json`. `js/profesorado-aula.js`: ficha de
  clase con pestañas (resumen con avance del temario, cuaderno de notas con `alumnos`/`evaluaciones`/
  `calificaciones` y media ponderada, `deberes`, `horario` por franjas, notas del día en `notasDia`),
  horario semanal, copiar a otro grupo, `plantillas` y exportación PDF (jsPDF + autotable) y Excel
  (ExcelJS), ambas cargadas con `cargarScript` solo al exportar.
- **Agenda laboral (`js/agenda-laboral.js`, dentro de Empleo con un empleo actual):** `agendaLaboral`
  (sincronizado: `enPrincipal`, `horario` por día de la semana, `citas` con id `lab_...`). Estilo propio
  más sobrio (`.lab-*`). Si `enPrincipal`, las citas entran al calendario por `getRecurringCalendarEntries`
  y el horario manda sobre los días de trabajo en `getDayAllEntries`; `openEntryDetail`/`deleteEntry`
  desvían los `lab_`.
- **Perfil (`js/perfil.js`):** foto y frase en la tabla `perfiles_fotos` (solo la ven uno mismo y sus
  amigos, ver `supabase/sql/perfiles_fotos.sql`). Toda foto se procesa en el cliente a 256 px, blanco y
  negro con grano (`procesarFotoPerfil`). Sale en Home (`#mi-avatar`, inicio móvil) y en la lista de amigos.
- **Rutinas (antes Hábitos; vista y datos siguen siendo `habits`, en `planificador.js`):** momento del día,
  `frecuencia` (diaria / días / x por semana), `pasos` con `pasosHechos`, semana de bolitas que marca días
  pasados, `habitStreak` respeta los días que no tocan; al marcar se repinta solo la rutina (`repintarRutina`).
- **Compras (`js/compra.js`, vista `compra`, opcional de #home; en la interfaz "Despensa", antes "Compra" y "Compras"):** `listaCompra` (sincronizado)
  con listas, secciones del súper por palabras clave (`COMPRA_SECCIONES`, con `aperitivo` antes que fruta) más lo aprendido
  (`aprendido`, clave `compraClave`), "lo de siempre" (`frecuentes`), `historial` de compras (al terminar o con el ticket) y
  "terminar la compra." que apunta el gasto en Finanzas. El ticket llega por la herramienta `ticket_compra` del conector (op
  `ticket`, `compraAplicarTicket` / `compraDeshacerTicket`): cada línea con precio, sección y `de_lista`; lo que no estaba en la
  lista es un extra. Precios (último por tienda, más barato, lo que sube) y "cómo te ciñes" salen del historial.
  Pestaña recetas (`listaCompra.recetas`, `openReceta` / `openEditarReceta` / `recetaALaLista`): ingredientes con
  coste según los tickets (cada ingrediente cuenta una vez) y paso a la lista marcado con `recetas`; herramienta
  `receta` del conector (op `receta`, `compraAplicarReceta` / `compraDeshacerReceta`). Pestaña «planificación.» (25-10, `compraPestana = 'plan'`, `renderCompraPlan`): `listaCompra.plan['AAAA-MM-DD'] = [{ id, momento, nombre, recetaId?, ingredientes }]` (con receta usa sus ingredientes al día; si se toca la lista, deja de seguirla), «lo que necesitas esta semana.» (`compraPlanNecesario`) y `compraPlanALaLista` / `compraPlanRepetir`. Los platos se arrastran de día por su asa (`platoArrastrar`, como Profesorado) o cambiando el día al editarlos (`compraMoverPlato`). «compartir.» (02-11, `openCompartirDespensa`): enlace tipo `despensa` de la función compartir con la lista, el plan desde el lunes o las dos (`despensaDatos`, ref = lista/plan/ambas); quien lo abre en `c/#ID` pulsa «añadir a mi bitácora.» → `/?despensa=ID` (se guarda en localStorage `bitacora-despensa-pendiente` por si hay que entrar antes, `despensaDesdeUrl`) o pega el enlace en ese modal; `despensaLimpiar` filtra lo recibido y `despensaImportar` no repite cosas ni platos. Mercadona tiene API pública sin CORS (tienda.mercadona.es/api,
  necesitaría una Edge Function); DIA bloquea con antibots: no se usa.
- **Horario semanal (02-11, `renderHorarioLinea` en enlaces-proyectos.js):** línea temporal monocroma, un renglón por día (sábado y domingo solo si tienen clases con hora) y la hora real en horizontal (`horarioRango`: una hora antes de la primera y una después de la última). Cada clase es `{ time, subject, endTime? }`: con `endTime`, barra de su duración; sin ella, punto (no se inventa duración). Las que se montan bajan de línea (`horarioColocar`); cada minuto solo se mueven la raya de ahora y la marca de la clase en curso (`horarioMoverAhora`). `openClase` / `guardarClase` añaden y editan (también desde el móvil); «editar horario.» (`horarioEditando`) permite tocar un hueco para poner una clase a esa hora. Las sesiones seguidas no se juntan (decisión de Alejandro).
- **Estudios con pestañas (22-10):** `studies` (asignaturas.), `estudiar` (repaso., antes Estudiar) y `universidad` (carrera., antes Universidad) siguen siendo vistas y opcionales distintos, pero en los menús salen como una sola entrada «Estudios» (`ESTUDIOS_GRUPO`, `enMenu`, `estudiosVistaInicial`, `pestanasEstudios(activa)` en nucleo.js) con pestañas arriba de cada vista; `render()` manda a la primera pestaña activa si `studies` está apagado.
- **Test competitivo (`js/test.js`, pestaña test. de repaso):** tests tipo test en `estudiar.tests` (sincronizado) que se practican a solas o se juegan con amigos de forma asíncrona. Las partidas viven en Supabase (`partidas_test`, `resultados_test`, soluciones en `partidas_test_soluciones` que nadie lee) y todo pasa por funciones: `crear_partida_test` (3 al día, solo invita a amigos), `empezar_partida_test` (una vez por persona), `terminar_partida_test` (puntúa en el servidor: 100 por acierto y hasta 50 por rapidez), `clasificacion_partida_test`, `soluciones_partida_test`; ver `supabase/sql/tests_competitivos.sql`. Prompt para la IA en `TEST_PROMPT_IA`; herramienta `test` del conector (op `test`). Se responde con 1-6 del teclado.
- **Repaso (antes Estudiar; `js/estudiar.js`, vista `estudiar`, opcional de #school):**
  `estudiar` (sincronizado): pomodoro (el que está en marcha va en localStorage `bitacora-pomodoro`, con
  pastilla flotante `#pomo-pastilla` fuera de la vista), plan del día repartido en pomodoros (`estRepartir`,
  "pasar al planificador."), temario por asignatura y tarjetas tipo Anki (básica, ida y vuelta, escribir,
  huecos `{{c1::}}`) programadas con FSRS-4.5 (`fsrsOpciones`, estado por cara en `repasos['id:cara']`).
  Importa "frente;reverso" o TSV y exporta TSV para Anki. Durante un repaso, `canUseGlobalShortcut` se
  desactiva para que espacio y 1-4 no abran la captura rápida.
- **Proyectos → gestor (`js/proyecto.js`):** cada proyecto se abre en su gestor (`abrirProyecto`, `proyectoAbierto`):
  resumen (siguiente paso, la colina 0-1 de Basecamp, cifras, fases), tareas por fases (`tareas` con estado
  pendiente/curso/hecha, fecha, fase; `tasks` se mantiene sincronizado para la ficha, el conector y las
  estadísticas), fases y diario. "→ hoy" crea una tarea del planificador con `proyectoTareaId` y
  `togglePlannerItemDone` la completa en el proyecto. El planificador enseña "siguientes pasos.".
- **Apuntar (`js/apuntar.js`):** el + del móvil, el rayo del escritorio y el "+" de cada día abren `openApuntar(fecha)`.
  `apuntarTrocear` parte una frase en varias cosas (líneas, «;», puntos, y comas o «y» seguidas de una fecha o un verbo
  de `APUNTAR_ARRANQUE`, o cuando los dos trozos tienen su propia fecha/hora/repetición/importe, salvo listas de días);
  `interpretarApunte` saca fecha (también rangos «del 3 al 7»), hora (y hora de fin), importe, cuenta, categoría,
  repetición, lugar y de qué se trata; `apuntarTipo` elige entre tarea, evento, gasto, compra, nota, cumple, examen,
  trabajo, recurrente, clase y viaje. Los tipos nuevos se crean con `aplicarOpConector` (se registran en el historial
  del conector con origen «apuntar» y se deshacen con `deshacerConector(ref, true)`). Vista previa por cosa con su
  selector de tipo; `apuntesRecientes` (sincronizado, 40) con deshacer/cambiar. Cumpleaños sin año: `birthDate` 2000 y
  `sinAnio`. La primera palabra puede forzar el tipo (`r.forzado`: evento, tarea y los de Ocio libro/serie/peli/juego,
  `APUNTAR_OCIO`, que se crean con la op `ocio`); con hora y sin verbo delante, o «con alguien» (`r.conGente`), es evento;
  una «y» solo parte si después empieza otra cosa o los dos trozos tienen fecha (`apuntarConFecha`). Los importes dichos con palabras delante de euros/€/pavos se pasan a cifras (`apuntarCifrasEscritas`), y de 8 a 11 sin «de la mañana» es de noche si el plan lo es (cena, copas, concierto…). El botón flotante del escritorio es "+ apuntar." (#fab).
- **Fechas:** `todayISO()` e `isoLocal(d)` son en hora local. Nunca `toISOString().slice(0, 10)` para "hoy" (en UTC,
  de 0:00 a 2:00 daba el día anterior).
- **Ramas de apartados:** `RAMAS_APARTADOS` en ajustes.js agrupa los opcionales (#school, #home, #work, #mind).
- **Importar extractos:** la fecha es la de inicio si el extracto la trae (`colInicio`; al completarse un pendiente se queda la más temprana). Al final de cada importación, `financeProFusionarManuales` funde los apuntes a mano sueltos con su gemelo del banco (también de otra cuenta si el importe lleva céntimos) y `financeProEmparejarTraspasos` convierte en traspaso la salida y la entrada entre cuentas propias (importe exacto, ≤2 días, los dos conceptos con pinta de transferencia, nunca Bizum; el otro lado queda en `claveImport`). Después, primero la coincidencia exacta, luego pendientes (≤3 días, importe exacto antes que
  aproximado, sin reutilizar), recuento de claves (dos cargos iguales cuentan dos) y, si el CSV trae saldo
  (`Balance`), `financeProCuadreExtracto` compara y enseña qué sobra o falta. Marcas `viaje` (fuera de
  presupuestos y ritmo; pestaña Gastos del viaje) y `ahorro` (bolsillos de Revolut, ni ingreso ni gasto).
- **Landing:** el cerebro de la portada (`montarCerebro` en landing.js, `CEREBRO_ZONAS`) y el modal
  "actualizaciones." (`NOVEDADES` / `openNovedades` en landing.js). **Al añadir un apartado o algo grande, apuntarlo
  arriba del todo en `NOVEDADES`** (fecha, rama, nombre, para quién y una línea).
- **Semana de ejemplo (`js/ejemplo.js`, 23-10):** opcional en el último paso de la bienvenida (`bienvenidaBorrador.ejemplo`). `cargarEjemplo(perfil)` mete eventos, un viaje, tareas, gastos (uno de viaje), una nota, una rutina y, si estudia, una asignatura con examen; todo con `ejemplo: true` e id con «ejemplo_» (`esEjemplo`). Mientras `hayEjemplo()`, franja fija `#ejemplo-franja` (la pone `render()`) con «empezar con lo mío.» → `quitarEjemplo()` borra solo eso.
- **Tu mes (`js/tumes.js`, Panorama → «tu mes.»):** tarjeta 1080 × 1920 dibujada en canvas con los colores del tema (`dibujarTuMes`); grupos y cosas sueltas se quitan antes de exportar (`tuMesEstado.quitados`; el dinero empieza apagado); guarda o comparte el PNG (`navigator.share` con archivo).
- **Invitar a un amigo (`js/invitar.js`, `supabase/sql/invitaciones.sql`):** código por cuenta (`mi_codigo_invitacion`, Ajustes → cuenta) y enlace `/?amigo=CODIGO` (se guarda en localStorage y va en el alta como `user_metadata.codigo_amigo`); al entrar, `usar_codigo_invitacion` da 30 días de prueba (`DIAS_PRUEBA_AMIGO`, también en `tiene_acceso`). `invitacion` (invitado, amigos) y `temaAmigosDesbloqueado()` para el tema «oliva.» (colores pendientes de Alejandro).
- **Fin de la prueba, pregunta y aviso para volver (23-10, bienvenida.js y avisos-diarios):** `openFinPrueba` / `loQueLlevas` (3 días antes y el último, también con `/?finprueba`); a los 7-60 días, una vez, «¿qué echas en falta?» → tabla `sugerencias` con «[7 días]»; `comprobarAvisosDeArranque` saca como mucho una de las dos al arrancar. avisos-diarios a las 19:00: `finprueba` (cuentas en prueba sin fila de suscripción) y `volver` (4 días sin abrir según `actividad`, `supabase/sql/actividad.sql`, que la app marca con `marcar_actividad` una vez al día; uno por semana).
- **Correo de los domingos (función `correo-semanal`, `supabase/sql/correo_semanal.sql`):** opcional (Ajustes → conexiones, tabla `correo_semanal`, `poner_correo_semanal`); domingo 18:00 de Madrid, por Resend (`RESEND_KEY`, remitente semana@appbitacora.es), baja firmada con `CORREO_SECRET`.
- **Rediseño de Enlaces, Viajes, Panorama y ficha de asignatura (24-10, guía de ChatGPT adaptada a la casa):** piezas comunes en styles.css (`.vista-cab` con título, buscador y acciones; `.vista-seg`, `.vista-btn`, `.vista-icono-btn`, `.vista-contador`, `.vista-vacio`) y `abrirMenuAcciones(boton, [[texto, fn]...])` en interfaz.js (menú «···»; lo que empieza por «eliminar» va aparte y en rojo). Iconos nuevos `ico-puntos`, `ico-abrir`, `ico-estrella`, `ico-buscar`, `ico-rejilla`, `ico-lista`, `ico-mas`. Enlaces: `favorito`, `descripcion`, buscador y filtro sin repintar (`filtrarEnlaces`), vista en localStorage `bitacora-enlaces-vista`. Viajes: `renderViajeDestacado` / `renderViajeTarjeta`, pestañas `proximos`/`completados`/`places`, `duplicarViaje`. Panorama: `renderPanoramaTarjetas`. Asignatura: `renderSubjectDetailModal` a dos columnas, `estadoItemAsignatura`, `alternarEntregado`, `refrescarFichaAsignatura`.
- **Gráfica de patrimonio (24-10, `renderFinanzasGrafica` en finanzas-pro.js, también en el móvil):** saldo día a día (`financeSerieDiaria`, memo en `financeSaldosCache.diaria`) con relleno y raya de donde empezaste; Alejandro quitó los rótulos de movimientos, las barras por mes y «qué día gastas más.» (no los vuelvas a poner). Los avisos (revisar, presupuestos, suscripciones) van debajo. `financePro.historialPresupuestos[mes].categorias[id] = {nombre, limite, gastado}` se rehace al pintar Finanzas (`actualizarHistorialPresupuestos`), se ve en «presupuestos.» y va en el Markdown. El SVG se dibuja después de pintar al ancho real (`financeDibujarGrafica`, y al redimensionar): con viewBox fijo el texto se encogía. Pasar el dedo cambia la cifra (`financeGrafScrub`). Rango por defecto 6 meses; Desde el 30-12 el título es el selector, `financeGrafVer` (patrimonio / liquido / todo, localStorage `bitacora-fin-ver`): `financeGrafSerie` acaba siempre en `patrimonioOperativo()`, `saldoLiquido()` o `activosTotales()`, y `repintarGraficaFinanzas` cambia lo de dentro sin rehacer la tarjeta y vuelve a trazar la línea. Una sola línea, sin elegir cuenta a cuenta (decisión de Alejandro). Desde el 01-01-2027, sombra suave bajo la línea en un lienzo bajo el SVG (`financeTinta`; el grano no le gustó a Alejandro), escala a la derecha y una cuarta pestaña «ingresos y gastos.» (`FINANCE_GRAF_FLUJO`, `financeFlujoSerie`: solo meses terminados; fuera de `FINANCE_GRAF_VER`, que es la lista que lee el iPhone).
- **Presupuesto del mes (`js/presupuesto.js`, 29-10):** la planificación del sueldo y los presupuestos en una vista, en Finanzas → planificación; el móvil solo enseña las barras de cada presupuesto del mes en curso (`renderPresupuestoMovil`, 02-11). Finanzas del móvil va en las tres pestañas del escritorio (`financeTab`, `mobileFinPestana`, solo se pinta la activa): resumen con «+ movimiento.», movimientos con importar y «más opciones.» (`mobileFinMenu`), planificación con barras, cargos y suscripciones (propuesta de Codex del 02-11, adaptada). Cada pestaña calcula solo lo suyo (`mobileFinRitmo`, `mobileFinCargos`, `mobileFinPorAjustar`). En el escritorio, las herramientas van en «acciones.» (`finAccionesMenu`) y en el menú de movimientos (`finMovimientosMenu`), las cuentas en filas (`renderFinanceProCuentasFilas`), el orden y los saldos por movimiento se guardan en `financeSaldosCache` (`financeProOrdenados`) y la entrada se anima una vez al llegar (`financeYaAnimado`). Ocultar cifras pinta un bloque liso, sin desenfoque. Los editores a pantalla completa ponen la franja de la hora del color de la hoja (`pintarFranjaModo`, vault.js) (largo plazo solo enlaza con `presupuestoAbrir`). Mismos datos (`financeProfile.budgetPlans[mes]`, historial en `budgetHistory`). `financeBudgetUnifiedModel(mes, plan, registro)` es puro: ingresos, presupuestos (casillas normales), compromisos (`auto`), sin asignar y por categoría planificado, devuelto, disponible, gastado (una vez aunque haya varias casillas) y estado. Editar usa `presupuestoBorrador` (copia; `saveFinanceBudgetDraft` escribe una vez y, si falla, deja los datos como estaban y el borrador). El único límite de gasto es el de estas casillas (`asistLimitesDelMes`).
- **Inversiones con posiciones (08-12, `js/inversion.js`, al final):** cada `financeProfile.investmentAccounts[]` puede llevar `horizonte` (corto/medio/largo), `riesgo` (bajo/medio/alto), `enPatrimonio: false` (suma en `activosTotales` por `financeProfile.investedFuera`, no en `invested` ni en `patrimonioOperativo`), `posiciones` (`{ tipo, fuente: 'coingecko'|'yahoo', idPrecio, simbolo, nombre, operaciones: [{fecha, tipo, cantidad, precio, comision}], plan }`) y `diario` (valor por día). Coste medio con la comisión dentro (`invPosicionDatos`); el valor de la cuenta es el de mercado más el efectivo sin invertir (`invValorConPosiciones`, que usa `investmentAccountValue`), y `invAplicarPrecios` pone el valor del mes (`deCotizacion`). Precios: función `cotizaciones` (`supabase/functions/_shared/cotizaciones.ts`, CoinGecko y Yahoo sin clave, con sesión), cada minuto con Finanzas a la vista (`invActualizarPrecios`), guardados en localStorage `bitacora-precios`. Cuentas nuevas por `invCrearCuenta` (fija a la única cuenta anterior sus traspasos, o al haber dos los perdería, y pone `traspasoTexto` con el nombre). Pestaña «cuentas.»: `renderFinanzasPatrimonio` / `renderPatrimonioMovil`. Conector: `patrimonio` (lectura, con precios del momento) y `posicion` (op `posicion`, automática, deshacer restaura la cuenta).
- **Recorrido de una cuenta de inversión (01-01-2027, `js/libro-inversion.js`):** `acc.libro = { eventos, fotos, cambios, nota }`, cálculo puro (`invLibroCalcular`: efectivo, coste por orden de compra que los traspasos entre fondos conservan, descuadres; `invLibroReparto`: fondos y efectivo, también solo con los correos). Las fotos con total mandan sobre el valor de su mes (`deLibro`). Herramienta `libro_inversion` del conector (leer, ensayar sin guardar, proponer), con una copia exacta del cálculo: **al tocarlo, `node scripts/libro-servidor.mjs`** y desplegar `bitacora-mcp`. Pruebas: `node --test pruebas/libro-inversion.mjs`. Las cuentas con `posiciones` no lo usan.
- **Ficha de inversión por carácter (29-12):** `invCaracter(acc)` decide: `volatil` (cripto o acciones ≥30 %, o riesgo alto sin posiciones: posición, cómo ha ido y `invEscenariosHtml`, **nunca proyección**), `remunerada` (emergencia o TAE: intereses) o `fondo` (proyección con margen y `rentabilidad` propia, `invTasa`). El puente del iPhone usa lo mismo. La lista de cuentas es `todoTuDineroHtml` (`.tud-*`).
- **Finanzas, cada cosa en un sitio (30-12, revisión con Alejandro):** cuentas = cuánto tienes y dónde (gráfica y «todo tu dinero.»); planificación = presupuesto, ritmo y deseos (`renderFinPlanExtras`); movimientos; resumen = meses, ahorro, fin de mes, camino al objetivo (con «mes a mes.» y «cambiar objetivo.») y rentabilidad. **Ya no existen la tarjeta de patrimonio operativo, el modal de largo plazo, el de metas ni el historial de presupuestos: no volver a ponerlos.** Los menús salen de `finAcciones()` / `finAccionesMovimientos()`, los mismos en móvil y ordenador. El iPhone sigue el mismo reparto (`FinanzasView.swift`), sin deseos.
- **Todos los movimientos (30-12):** `openFinanceProAllTxModal` pinta por tandas de 60 (`finMovFilas`, `finMovSeguir` al bajar): **no volver a pintar la lista entera de golpe** (1.500 filas eran un segundo). Al cerrar un movimiento abierto desde ahí se vuelve a la lista por donde se iba: `openSheet({ volver })`, que `closeModal` llama en vez de cerrar (vale para cualquier hoja que se abra desde otra). En «cuentas.», la gráfica crece hasta cuadrar con «todo tu dinero.» y los avisos van debajo de ella (`.fin-bajo-grafica`); el color de cada bloque subraya solo su nombre y su total (`.tud-marca`).
- **Suscripciones (`js/suscripciones.js`, 30-10):** `suscripcionSubida(e)` avisa si el último cargo conciliado viene más caro que lo apuntado.  gestor en Finanzas → planificación y en Finanzas del móvil (`openGestorSuscripciones`): «dar de baja.», «dar de alta.» y, las de baja, «borrar.». `altaDesde` (solo lo nuevo) y `bajas: [{desde, hasta?}]`; `suscripcionVigente(e, fecha)` decide cargos y calendario, y todo cambio de estado pasa por `suscripcionCambiarEstado` (también el formulario y el conector). `renderAvisosCobroTrasBaja`: aviso si el banco sigue cobrando una dada de baja («ya lo sé.» guarda `cobrosVistos`). Solo mensuales.
- **Ahorros y ajustes (24-10):** `financeProNeutro(t)` (ahorro, ajuste de saldo o la categoría «Inversiones», `financeProEsInversion`) es lo que no es ingreso ni gasto; dentro de su propia categoría (presupuestos, casillas de largo plazo) se usa `financeProFueraDeCategoria` (solo ahorro y ajuste); úsalo en cualquier suma de ingresos o gastos (también en el conector y el correo). Los ajustes llevan `ajuste: true` (o id `ptx_adj_`); `financeProUnificarAjustes()` pasa las antiguas categorías «Ajuste de saldo» a la marca y las borra. Importar lee también N26, ING, Sabadell, BBVA, PayPal, cargo/abono en dos columnas, CSV en Windows-1252 y con BOM, «1.200», «12,50-» y años de dos cifras. Finanzas va en pestañas (`financeTab`, `cambiarPestanaFinanzas`: repinta solo `#finance-tab-cuerpo` y conserva el sitio de la barra). El saldo a mano del sistema antiguo (`financeProfile.cash`) ya no se usa: el histórico mensual de patrimonio usa las cuentas PRO (`saldoLiquido`) y la foto del mes en curso se rehace.
- **Reglas de Finanzas (05-11, auditoría de ChatGPT):** pintar Finanzas no cambia datos ni guarda: lo que se materializa (cargos recurrentes, programados, aportaciones, punto del mes, historial de presupuestos, validar movimientos) va en `prepararFinanzas()` (idempotente; al arrancar y antes de pintar la vista, `prepararFinanzasYGuardar`). Toda escritura de Finanzas pasa por `commitFinanceChange(mutar, { ok, boton })`: foto, guardado y vuelta atrás si falla; se cierra o repinta solo tras el éxito. Tres cifras con nombre: `saldoLiquido` (todas las cuentas de `financePro.accounts`, `financeProCuentas()`), `patrimonioOperativo` (+ inversión y emergencia) y `activosTotales` (+ vacaciones y cuentas a mano); no sumar a mano en otro sitio. Un traspaso a inversión va a una sola cuenta (`invCuentaDeMovimiento`, `investmentAccountId`). Lo que no tiene fecha o importe válido queda en `financePro.incidencias`. Propuesta pendiente de unificar `financePro`/`financeProfile` y partir finanzas-pro.js: fuera del repo, en las notas de la sesión del 05-11.
- **Panorama, tarjetas elegibles (26-10):** `apartadosConfig.panorama` (lista de ids en orden; null = las del perfil, `panoramaPorPerfil`), editor `openEditarPanorama`, nombres en `PANO_NOMBRES`; tarjetas extra dinero/rutinas/viaje/despensa, que no salen si su apartado está apagado (`panoramaDisponible`). La revisión, si va la última, rellena la fila.
- **Panorama (24-10):** tu día primero, luego hoy y, tercera, «entregas.» (trabajos sin entregar y exámenes por venir de las asignaturas en curso, Classroom incluido, por fecha y hora; vencidos en naranja); revisión semanal ocupa dos columnas si está.
- **Classroom (`js/classroom.js`, 24-10, oculto desde el 30-10: `classroomDisponible()` da false y se quitó de las guías; lo importado se conserva):** solo en el navegador, con Google Identity Services (permiso de una hora, solo lectura, `CLASSROOM_SCOPES`; `CLASSROOM_CLIENT_ID` es el ID de cliente OAuth, público). `studies.classroom.cursos` une clase → asignatura (o 'ignorar'); cada tarea guarda `classroomId` y `enlace`; al volver a traer se actualizan título y fecha, y la nota y el entregado solo se rellenan. Las de días pasados llevan `fueraDelPlanificador`. Mientras Google no verifique la app, `CLASSROOM_PARA_TODOS = false` (solo la cuenta del creador ve el botón; al abrirlo a todos, apuntarlo en `NOVEDADES`).
- **Portadas por perfil (23-10):** `estudiantes/`, `profes/`, `finanzas/` y `trabajo/` redirigen a `/?perfil=...` (conservan el `?ref=` del vídeo o ponen `perfil-<nombre>`); `PORTADAS` / `aplicarPortadaPerfil` en landing.js cambian el titular y suben su bloque.
- **CV (`js/cv.js`, Empleo → "crear mi cv."):** asistente por pasos (contacto, cada empleo con
  `cvFunciones`/`cvAprendido`/`cvHabilidades`, formación, idiomas, habilidades, perfil propuesto)
  que guarda `perfilLaboral` (sincronizado) y genera un PDF de una columna con jsPDF.
- **Eventos:** iconos propios por tipo (fútbol, social, etc., algunos vectorizados a
  partir de imágenes reales del usuario), tarjeta "próximo evento hoy." a dos
  columnas cuando hay varios (eventos normales / trabajos-exámenes).
- **Versión móvil PWA:** ver arquitectura arriba.
- **Landing (`#landing-screen` en index.html, movimiento en `js/landing.js`):** portada, cinta, seis
  bloques (calendario, finanzas, estudios, empleo, amigos, móvil) con recortes de componentes reales en tema claro (`img/landing/*-claro.webp`, hechos con datos inventados y
  Chrome headless aislando un elemento) sobre tarjetas `.lp-captura`,
  promesa, cómo la usa su creador, precios, preguntas y pie con los textos legales. Los bloques con
  `.revela` aparecen al hacer scroll (IntersectionObserver sobre `#landing-screen`, que es el
  contenedor con scroll). Vault y su etiqueta "Privado" solo se ven con `body.dev-mode`.
- **Conector Claude/ChatGPT y Bandeja:** `supabase/functions/bitacora-mcp` (servidor MCP)
  escribe en `conector_bandeja`; desde el 23-10 en la bandeja solo esperan validación el dinero (movimientos, correcciones, extractos) y los borrados, y la app aplica sola el resto (tareas, Estudios, horario, notas, hábitos, día, recurrentes, enlaces, deseos, entradas de viajes/suscripciones/objetivos/cumpleaños/documentos), eventos, entradas con QR, Ocio, tarjetas de Estudiar, tests,
  compra, proyecto (crear, tareas, mover, estado, fecha, quitar, fases, diario), objetivo (hitos, progreso, quitar), laboral
  (horario y citas de la agenda laboral) y profe (sesiones, días no lectivos, deberes) (`OPS_AUTOMATICAS`, con deshacer); la herramienta `agenda` devuelve también `ahora` (hora de Madrid) y deja el resto en el apartado "bandeja." para validarlo a mano
  (`aplicarOpConector` / `validarBandeja`). Historial con deshacer en `registroConector`.
- **Social (`js/social.js`, vista `friends`, antes "Amigos"):** pestañas gastos (grupos al estilo
  Tricount en `grupos_gastos` / `grupos_gastos_miembros` / `gastos_compartidos`, datos vivos y
  comunes con RLS por miembro — ver `supabase/sql/gastos_compartidos.sql`), eventos (`eventos_compartidos`,
  foto del evento que el amigo añade o descarta) y amigos (`renderAmigosLista`: solicitudes,
  código de amigo). Se repinta con `pintarSocial()`. Listas de ocio, viajes compartidos y
  recomendaciones siguen en sus apartados.
- **Envíos (`js/actualizaciones.js`, vista `actualizaciones`, antes "Actualizaciones"):** pedidos
  por internet (estado en cinco pasos, historial, movimientos); lista global `pedidos`. La Edge
  Function `seguimiento-pedidos` (pg_cron cada 2 h + botón "actualizar.") los avanza sola:
  InPost por su web y el resto por la API de 17TRACK si existe el secreto `TRACK17_KEY`.
- **Conexiones (`js/conexiones.js`, vista `graph`, antes "grafo"):** relaciones sacadas
  de los datos (lo que pasa durante cada viaje, partidos por equipo, personas, etiquetas,
  asignaturas, lugares, [[enlaces]]) con una constelación por centro.
- **Objetivos (30-12, `js/objetivos.js`):** se miden de cuatro formas: automático (`auto: { fuente, desde, hasta?, ref?, reabierto? }`, fuentes en `OBJETIVO_FUENTES`), con número, con hitos o sí/no. `objetivoMedida(g)` calcula al pintar; `objetivosRevisar()` (en cada `saveData`, al arrancar y al abrir el apartado) pone la copia (`currentValue`, `status`, `completadoEn`) que leen el iPhone y el conector, y da por conseguido lo que llega. Uno reabierto a mano no se vuelve a completar con la misma meta. **Una fuente nueva se añade también a `OBJETIVO_AUTO` en bitacora-mcp.** `fijado` = «lo primero.»; `limite` = fecha. Pruebas: `node --test pruebas/objetivos.mjs`. En el iPhone (3.13) los mide este mismo archivo dentro del motor de Finanzas (`objetivos-puente.js`, con funciones copiadas de planificador, servicios, documentos y notas-objetivos): **al tocarlos, `node --test pruebas/objetivos-ios.mjs`**.
- **Objetivos → método (`js/metodo.js`):** mandala del método Harada (8 pilares × 8
  acciones, cada acción puede pasar a Hábitos), paso kaizen (hábito ligado al
  objetivo), "para qué" y hansei semanal (lista global `hansei`).
- **Asistente (`js/asistente.js`):** `openResumenSemana` (Panorama → «esta semana.», y el aviso del domingo a las 20:00 de
  avisos-diarios, tipo `semana`, que abre la app en `/?semana`), `renderAvisoPresupuestos` (línea suave al pasar del 80 %; el límite es el de las
  casillas de Largo plazo del mes vinculadas a la categoría, `asistLimitesDelMes`, y si no `financePro.categoryBudgets`), `asistSuscripcionesDetectadas` (misma regla que la herramienta del conector; «no es» va a
  `financePro.suscripcionesIgnoradas`), `openPuedoPermitirme`/`asistPermitir`, `responderPregunta` (respuestas arriba en el
  buscador, `kind: 'respuesta'`) y `revisarCumplesRegalo` (tarea en `dayPlanner.backlog` una semana antes; `e.regaloAviso`
  guarda el año; aviso `regalos` en Ajustes).
- **Guía para tu IA (`js/guia-ia.js`, 24-10):** «guía para tu ia.» en Ajustes y «para tu ia.» en la cabecera de la guía descargan un Markdown (`construirGuiaIA`) con instrucciones para la IA, conceptos, primeros pasos, cuenta y precios, cada apartado (sale solo de `GUIA`), recetas paso a paso (`GUIA_IA_RECETAS`), solución de problemas (`GUIA_IA_PROBLEMAS`), atajos y glosario. En el móvil se comparte con la hoja del sistema. **Al cambiar precios, la cuenta o algo que dé problemas, actualizar también esas listas.**
- **Lo que ya tienes, reunido (28-12):** «antes de irte.» en la ficha de un viaje (`js/bajo-demanda/viaje-antes.js`: lo apuntado en esas fechas; las pausas de un viaje llevan `viaje` en `pausas`), `compraCondiciones(fecha)` en la planificación de la Despensa, «tu gente.» en Social (`js/bajo-demanda/gente.js`, datos en `perfilPersonal.personas`; reconoce por el nombre escrito y lo dudoso se pregunta) y el anuario en «tu mes.» (`js/bajo-demanda/anuario.js`, PDF con las Poppins .ttf de `css/fuentes/`). Solo enseñan lo que hay: no proponen ni mueven nada solos.
- **Acceso y enlaces de la IA (28-12):** código de dos pasos opcional (`js/bajo-demanda/dos-pasos.js`, Ajustes → cuenta; lo exigen la web, la app de iPhone desde la 3.10.1 y, desde el 30-12, también la base de datos con `supabase/sql/dos_pasos_obligatorio.sql`, solo a las cuentas que lo tienen), «este no es mi ordenador.» (no deja nada al cerrar) y enlaces del conector que caducan al año (`conector_tokens.caduca`, `renovar_conector`), también de solo lectura. En la bandeja esperan validación el dinero, las inversiones (`inversion`, `posicion`) y todo lo que quita algo, aunque vaya dentro de otra operación.
- **Copia semanal fuera de Supabase (29-12):** función `copia-externa` (lunes, `supabase/sql/copia_externa.sql`): solo la cuenta de `COPIA_USUARIO`, cifrada con una clave pública y guardada en el Drive de Alejandro por `scripts/copia/drive.gs`. La clave privada solo la tiene él; pasos y cómo abrir una copia en `scripts/copia/LEEME.md`. Sin los secretos `COPIA_*` no hace nada.
- **Archivos y presentar (29-12):** `subir_archivo` del conector guarda en Storage (`documents/<uid>/`, HTML en `viewer/`) sin pasar por la bandeja; por partes o con enlace firmado espera en `<uid>/subidas/`. Las presentaciones las hace Claude enteras (un HTML con `section.diapositiva`, `aside.notas` y `data-paso`): **Bitácora no las edita** (decisión de Alejandro). `/p/` es la pantalla sin cuenta, su QR lleva a `/p/m/` (en un iPhone ofrece abrir la app con `bitacora://presentar?codigo=`; en lo demás sigue a la web) y `js/bajo-demanda/presentar.js` el mando; `presentar-nucleo.js` lo comparten los dos (canal de Supabase Realtime cifrado con el código del QR y luego con ECDH, `presPreparar` quita las notas, `presMarco` pinta en un iframe sin allow-same-origin). Al tocarlo, `node --test pruebas/presentar.mjs`; el `?v=` de `p/index.html` sube con los demás. La letra pequeña vive en `plazos` de la ficha (documentos.js), siempre con `cita`.
- **Documentos en carpetas y tu IA (30-12):** la carpeta es el campo `carpeta` de las fichas (`entries` tipo `document`) y la ficha de un archivo lleva su nombre en `archivo` (`docsFichaDe`, `docsPonerCarpeta` en documentos.js; `js/bajo-demanda/documentos-orden.js`, grupo `docsorden`); una carpeta existe mientras tenga algo. `docsFichaAparte` decide si una ficha sale en «fichas.» o solo en su archivo. Conector: `leer_documentos` (lista y leer; leer exige `servicios.iaDocumentos`, que enciende el usuario), `ordenar_documentos` y `documento` con `carpeta`, `resumen` y `datos` (`{dato, valor, cita, pagina, comprobada}`): el servidor busca cada `cita` en el archivo y descarta la que no está. Con las librerías reales: `LIBRERIAS=<node_modules> node --test pruebas/conector-archivos.mjs`.
- **Portadas de Ocio (30-12):** `portadasCalentar` (ocio.js) las trae de fondo 4 s después de arrancar y al abrir Ocio; el service worker las guarda para siempre en `bitacora-portadas-v1` (lista de webs en `PORTADAS_DE`: **una fuente nueva de portadas se apunta ahí**) y las de libros (Open Library tarda de 1 a 3 s, Google Books no admite CORS) salen de la copia de Bitácora: bucket público `portadas`, que llena la función `portadas` (`tipo: 'guardar'`, `portadasCopiar`); el nombre (`ol-<id>`, `gb-<id>`) se calcula igual en la función y en service-worker.js. Medido: 16 portadas nuevas en 0,15 a 0,4 s. Con `SW=1`, `pruebas/navegador.mjs` sirve también el service worker.
- **Documentos sin parpadeo (30-12):** `docsListaHtml()` va dentro del primer pintado, con la última lista guardada en localStorage (`bitacora-docs-<uid>`), y `renderDocList` solo toca la página si algo ha cambiado. `node --test pruebas/avisos.mjs` prueba esto y la campanita (`avisosRepintar(claves)` anima lo que sale).
- **Movimiento al repintar (30-12):** `render()` llama a `suaveAntes` / `suaveDespues` (interfaz.js): en la misma vista, las filas con `data-id` u `onclick` que han cambiado de sitio van de uno a otro y las nuevas aparecen. No hay que hacer nada para que funcione; al cambiar de vista, de mes o de pestaña no actúa.
- **Cocina, recibos, CV fiel y carta náutica (29-12):** `cocina.js` (`cocinaPasos`, `cocinaTiempos` sacan pasos y minutos del texto; relojes en memoria) y «sacar del congelador» (`plato.descongelar`; `compraDescongelar()`, que llama `guardarCompra`, crea la tarea `desc_<plato>` una vez por fecha). `recibos.js`: `reciboLeer` / `reciboCandidatos` sin IA, `recibo` (nombre del archivo en Documentos) y `reciboNo` en el movimiento; al renombrar o borrar un documento, `documentoCambiado`. `cvFiel` (bitacora-mcp) solo guarda frases con su `original` del perfil y sin cifras nuevas; se revisan en `openCvComprobar`. Carta: `anuIsla` (la forma sale del título) en anuario.js.
- **Lector de PDF (29-12, continuo desde el 30-12):** todas las páginas en una columna (`.pdf-pagina`, `e.medidas` / `e.cajas`), solo se pintan las que se ven y las de al lado (`pdfPintarUna`, `pdfSoltarLejanas`, tope `PDF_MAX_PIXELES`), gestos en `pdfGestos`, texto seleccionable en `.pdf-texto-capa`, búsqueda por letras (`pdfIndiceTexto`), cabecera de dos renglones fijos (título, anotar, editar, descargar y cerrar; debajo `.pdf-studio-herr`: páginas, buscar y tamaño) y tarjeta de repaso con `fuente: {doc, pagina}`. `node --test pruebas/pdf.mjs`.
- **Páginas públicas (28-12):** `/guia/` y `/novedades/` se generan de `GUIA` y `NOVEDADES`: **al tocar cualquiera de los dos, `node scripts/paginas.mjs`** (si no, falla `pruebas/paginas.mjs`). `/glosario/` y `/herramientas/` (nota necesaria, calendario escolar en .ics con `scripts/calendarios-ics.mjs`, y extracto, que lee el archivo con el importador de la app bajo una CSP sin conexiones: no añadirle contador ni nada de fuera) van a mano. Estilos comunes en `herramientas/paginas.css`; letras en `fuentes/`, sin preload (medido: retrasaba el primer pintado del móvil).
- **Guía (`js/guia.js`):** modal completo con una sección por apartado (para qué sirve,
  pasos, cada botón, trucos), abierto desde Ajustes, el botón "?", el buscador y el
  menú móvil. **Al cambiar un apartado, actualizar su sección en `GUIA`.**
- **Perfil y apartados opcionales (Ajustes → apartados.):** `apartadosConfig` (sincronizado)
  con `perfil` (`estudiante` sin Empleo, `trabajador` sin Estudios ni avisos de exámenes,
  `ambos`) y `opcionales` (`APARTADOS_OPCIONALES`: envíos, proyectos, enlaces, etiquetas, conexiones y
  coleccionables; sin elección guardada, `porDefecto()` los activa solo si ya tienen datos). Todo lo que liste apartados pasa por `apartadoVisible(view)` /
  `navSeccionesVisibles()` (menús, buscador, captura rápida, ayuda, Ctrl+flechas,
  teselas del inicio móvil); `render()` saca de un apartado oculto. "Trabajo" se llama
  **Empleo** en la interfaz (la vista sigue siendo `work`).
- **Servicios públicos (`js/servicios.js`, datos en `servicios`, sincronizado):** festivos y puentes (Nager.Date por
  país y comunidad, `servicios.festivos` con ciudad y `locales`; `festivoDe`, `proximosPuentes`), la luz (REE PVPC,
  `renderLuzDia` en el planificador y `luzAviso` en tareas con aparatos), la pestaña Destino de cada viaje
  (Open-Meteo, Frankfurter, `PAISES_VIAJE`), «tu día» (`openTuDia`), tus equipos (función `deportes`) y estrenos de
  series (TVmaze) como entradas virtuales `srv_` en `getRecurringCalendarEntries` (se apuntan con `servicioApuntar` o
  se ocultan en `servicios.ocultos`). Cachés en localStorage `bitacora-festivos-*`, `bitacora-luz-*`,
  `bitacora-partidos-*`, `bitacora-serie-*`.
- **Siri y correo (función `entrada`):** tokens en `conector_tokens` con nombre `siri` / `correo` (copias en
  `servicios.siriToken` / `correoToken`), que `bitacora-mcp` rechaza. Siri encola la op `apuntar` (pasa por
  `apuntarTrocear`/`interpretarApunte`/`apuntarCrear`); el correo (`<token>@in.appbitacora.es`, ForwardEmail con
  webhook a `entrada/correo`) lee el schema.org de las reservas: ops `evento` / `pedido`, y si no, `correo` (tarea
  pendiente). Las tres están en `OPS_AUTOMATICAS`. Necesita en IONOS los MX del subdominio `in` hacia ForwardEmail.
- **Compartir sin registro (`js/compartir.js` + `c/index.html` + función `compartir`):** quedada (votar fechas,
  `quedadaElegir` crea el evento con `compartidoId`), invitación (voy/quizá/no), lista (tachan y añaden) y viaje
  (solo lectura, sin números de reserva). Se guarda en Storage (bucket `compartidos`: `<id>/meta.json` del dueño y
  un archivo por respuesta en `<id>/ev/`); la página pública `appbitacora.es/c/#ID` no necesita cuenta. Lo tuyo en
  `servicios.compartidos`, en Social, «con un enlace.»; aviso push al dueño en cada respuesta (`/?compartido=ID`).
- **Resto de apartados** con su propio `renderXxx()`: Hábitos, Notas, Documentos,
  Viajes, Coleccionables, Ocio, Trabajo, Proyectos, Enlaces, Etiquetas, Ajustes.

Este mapa no es exhaustivo — antes de dar por hecho que algo no existe, conviene
`Grep` en `js/` por el nombre del apartado o la palabra clave.
