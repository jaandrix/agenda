# Bitácora para Android: plan

App nativa en Kotlin + Jetpack Compose, lo más parecida posible a la nativa de iPhone (`ios/BitacoraApp/BitacoraNative`,
SwiftUI). **La referencia es la app de iPhone, no la web**: cada pantalla se porta leyendo su `.swift`.

## Lo que ya hay

### Fase 1 (0.3.0, 30-12-2026)

- **Proyecto:** `compileSdk` y `targetSdk` 36, minSdk 26, AGP 8.13.2, Gradle 8.14.3, Kotlin 2.2.21, Compose BOM 2025.12.01.
  Sin `gradlew`: Android Studio usa `gradle/wrapper/gradle-wrapper.properties` y el CI, `gradle/actions/setup-gradle`.
- **CI (`.github/workflows/android.yml`), dos trabajos:** `compilar` (pruebas unitarias y APK, artefacto
  `Bitacora-android-debug-apk`) y `recorrido` (la app entera en un emulador con API 36 contra una nube de mentira y datos
  inventados, `RecorridoTest`; deja las capturas en `capturas-android`). Sin firma de Play todavía.
- **Acceso:** correo y contraseña, código de dos pasos si la cuenta lo tiene (la sesión no se guarda hasta que el código
  vale), errores en claro, y salir cierra solo este móvil y borra su copia. Un 403 suelto del servidor ya no echa de la
  cuenta; una renovación rechazada sí, y conserva lo que quedara por subir.
- **Sincronización (`nucleo/Sync.kt`):** lo que se toca se ve al momento y se guarda en el disco antes de darlo por hecho; se
  sube solo, al volver la red también, con reintentos cada vez más espaciados. Si otro dispositivo escribió entre medias, se
  repite sobre lo nuevo. Una operación que el servidor rechaza por sus datos se aparta (`apartadas.jsonl`) y no atasca al resto;
  lo mismo con una cola ilegible.
- **Inicio y calendario:** semana que se pasa, tareas arrastradas y de los días que toca, viajes de varios días, eventos que se
  repiten (con sus días sueltos quitados), cumpleaños del 29 de febrero, días de trabajo, citas laborales y pagos.
- **Plan (`pantallas/plan/`):** hoy, mañana, pasado y cualquier día; ver, crear, marcar, mover, editar y borrar tareas, con
  prioridad, fecha límite y subtareas; pendientes sin día; recurrentes (marcar, crear y editar); «vence pronto.». Marcar una
  tarea de un proyecto o de una lista de Panorama la marca también allí. El día cambia a las 4:00, como en la web.
- **Apuntar (`pantallas/apuntar/`):** el mismo intérprete de la web y del iPhone (`js/apuntar.js`), que Gradle copia al compilar y
  corre en un WebView sin red ni pantalla. Varias cosas en una frase, cambiar el tipo, borrador, «lo último.» con deshacer y
  cambiar, y recibir texto compartido desde otras apps.
- **Menú (`pantallas/menu/`):** buscador, más usados (también manteniendo pulsado «menú.»), los apartados visibles según el
  perfil, apariencia, estado de la sincronización y salir. Lo que aún no es nativo se abre en la web, con su marca.
- **Diseño (`diseno/`):** `Lienzo`, `Medida`, `Letra`, `Piezas`, `Hojas` (hojas, chips, campos, fecha y hora) y los iconos de la web
  (`TrazosIconos.kt`, generado de `NAV_ICONOS`). **Ninguna pantalla usa colores, radios o tamaños sueltos.**
- **Se empezó por plan, apuntar y el menú (bloques A y G, y parte de F)** y no por Finanzas, aunque el orden alfabético de los
  bloques la pusiera antes: son lo que más se usa, y el resto de apartados cuelga del menú. Los bloques eran independientes.

### Lo que no hace todavía

- Avisos en el móvil («recordarme») y bloqueo con huella.
- Pausar y borrar una recurrente, y convertir una tarea en recurrente.
- Crear y editar eventos desde el calendario (se crean con «apuntar.»).
- Deshacer un apunte hecho desde la web: se deshace en la web.
- Colocar los apartados o elegir cuáles se ven: se hace en la web y aquí se respeta.

## Reglas para cada bloque

1. Leer antes la pantalla de iOS y su lectura/operación en `DataContract/`; portar el comportamiento, no inventarlo.
2. Toda escritura es una `Operacion` nueva en `datos/Operaciones<Bloque>.kt` (idempotente, con sus `claves`, aplicada en
   `AplicarOperaciones.aplicar`) y una prueba en `app/src/test`. Nunca escribir `apuntes` ni `_meta`.
3. Cada bloque toca sus propios archivos (`pantallas/<bloque>/…`, y si necesita operaciones, un archivo
   `datos/Operaciones<Bloque>.kt` con una función que `AplicarOperaciones.aplicar` llame). Los cambios en archivos
   comunes (`Operaciones.kt`, `MainActivity.kt`, `diseno/`) se limitan a añadir una línea donde haga falta.
4. CI de Android en verde antes de dar el bloque por hecho; probar el APK en un Android real si hay.

## Siguientes apartados, por orden

1. Finanzas (B). 2. Rutinas (C). 3. Notas (D). 4. Eventos con editor (E). 5. Ajustes y avisos (F). 6. Widgets (H).
7. El resto de apartados del iPhone (estudios, documentos, objetivos, despensa, social), y 8. publicación (I), cuando
Alejandro lo pida. Los bloques son independientes y se pueden repartir.

### B. Finanzas
Referencia: `Features/Finanzas/*` (FinanzasView, LecturaFinanzas, EditorMovimientoView, PresupuestoView, HojasFinanzas,
ModelosFinanzas), `Core/Money/Dinero.swift`. Saldos (`saldoLiquido`, `patrimonioOperativo`, `activosTotales`),
movimientos, alta y edición (`crearMovimiento`, `editarMovimiento`, `borrarMovimiento`, `crearTraspaso`). El dinero
nunca pasa por `Double`: `BigDecimal` en texto, como `Dinero.swift`.

### C. Rutinas
Referencia: `Features/Rutinas/RutinasView.swift`, `RutinasRecurrentesOp.swift`. Lista por momento del día, semana de
bolitas, racha, `marcarRutina` (y `objetivoDia`/`cuentas` de la 3.5).

### D. Notas
Referencia: `Features/Notas/NotasView.swift`. Lista, búsqueda, crear (`crearNota`, `anadirANota`) y editar.

### E. Eventos con editor y selector de categoría
Referencia: `Features/Eventos/EventosView.swift`, `FichaEventoView.swift`, `PiezasEventos.swift` (TonoEventos, pasteles por
categoría y cercanía), `Features/Calendario/EditorEventoView.swift`. Apartado de eventos, ficha, editor
(`guardarEvento`, `parcharEvento`, `borrarEntrada`) con el selector de categoría (`CategoriaEvento.lista` y las
subcategorías de deportes, con sus símbolos ya en `res/drawable`).

### F. Ajustes y avisos
Referencia: `Features/Ajustes/AjustesView.swift`, `AjustesPaginas.swift`. Apartados visibles (`ponerApartado`, `ponerPerfil`),
bloqueo con huella y avisos locales de eventos y tareas («recordarme»), con el permiso de Android 13. El menú, la apariencia y
salir ya están.

### H. Widgets
Referencia: `ios/BitacoraApp/BitacoraWidgets`. Con Jetpack Glance: «hoy.» (pendientes y lo siguiente) y la semana,
leyendo la copia local (`AlmacenLocal`), sin red propia.

### I. Publicación (cuando Alejandro lo pida)
Firma de release (keystore en secretos de GitHub), `bundleRelease`, ficha de Play, icono definitivo (hoy es una «b.»
vectorial provisional en `res/drawable/ic_launcher_foreground.xml`).
