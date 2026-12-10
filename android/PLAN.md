# Bitácora para Android: plan

App nativa en Kotlin + Jetpack Compose, lo más parecida posible a la nativa de iPhone (`ios/BitacoraApp/BitacoraNative`,
SwiftUI, 3.7.1). **La referencia es la app de iPhone, no la web**: cada pantalla se porta leyendo su `.swift`.

## Lo que ya hay (fase 0, 10-12-2026)

- **Proyecto:** `android/` (Gradle 8.11.1 con version catalog en `gradle/libs.versions.toml`, AGP 8.7.3, Kotlin 2.1,
  Compose BOM 2024.12), `es.appbitacora.app`, minSdk 26. Sin `gradlew`: Android Studio usa
  `gradle/wrapper/gradle-wrapper.properties` directamente; el CI usa `gradle/actions/setup-gradle`.
- **CI:** `.github/workflows/android.yml` (pruebas unitarias, `assembleDebug` y el APK como artefacto
  `Bitacora-android-debug-apk`). Sin firma de Play todavía.
- **Diseño (`diseno/`):** `Lienzo.kt` (paletas clara y oscura de `Lienzo.swift`, con los mismos nombres: `Lienzo.tinta`,
  `Lienzo.naranja`… y `TipoPunto` con sus pasteles), `Medida.kt` (`Medida`, `Letra` en Poppins, `TemaBitacora`),
  `Iconos.kt` (los iconos de la barra dibujados como en `Iconos.swift`), `Piezas.kt` (`Modifier.pulsable`,
  `Modifier.tarjeta`/`tarjetaTipo`/`tarjetaOscura`, `CabeceraMarca`, `CabeceraPagina`, `TituloSeccion`, `EtiquetaSeccion`,
  `IconoCuadrado`, `Chip`, `BotonCapsula`, `BotonRedondo`, `CasillaMarcar`, `EstadoVacio`) y `BarraBitacora.kt` (barra
  flotante + botón de apuntar). **Regla de `DISENO-V2.md`:** ninguna pantalla usa colores, radios o tamaños sueltos; si
  falta algo, se añade a `Lienzo`/`Medida`/`Letra`.
- **Datos (`datos/`, `nucleo/`):** acceso por GoTrue con correo y contraseña, sesión cifrada con el Android Keystore
  (`AlmacenSesionCifrado`), lectura con `leer_bitacora` (fila + huellas), copia local por usuario (`files/bitacora/<uid>/`
  `base.json` y `pendientes.json`) y `MotorSync`: lo visible es la base con la cola aplicada; al subir se vuelven a
  aplicar las operaciones sobre lo último de la nube y se manda solo lo que cambia con `guardar_bitacora` (o
  `merge_bitacora_si`). **Nunca se reescribe la fila entera.** Operación de ejemplo: `Operacion.MarcarTarea`.
- **Pantallas:** acceso, Inicio (saludo, semana con puntitos, «lo siguiente.», el día y «pendientes sin día.») y
  Calendario (mes en rejilla y el día elegido) en lectura; las filas de evento llevan el símbolo de su categoría
  (`CategoriaEvento`, vector drawables `res/drawable/evento_*.xml` sacados de `IconosEventos.xcassets`).
- **Pruebas:** `app/src/test` (operación de marcar, fechas, lecturas y un ciclo de sincronización con una nube falsa).

## Reglas para cada bloque

1. Leer antes la pantalla de iOS y su lectura/operación en `DataContract/`; portar el comportamiento, no inventarlo.
2. Toda escritura es una `Operacion` nueva en `datos/Operaciones.kt` (idempotente, con sus `claves`, aplicada en
   `AplicarOperaciones.aplicar`) y una prueba en `app/src/test`. Nunca escribir `apuntes` ni `_meta`.
3. Cada bloque toca sus propios archivos (`pantallas/<bloque>/…`, y si necesita operaciones, un archivo
   `datos/Operaciones<Bloque>.kt` con una función que `AplicarOperaciones.aplicar` llame). Los cambios en archivos
   comunes (`Operaciones.kt`, `MainActivity.kt`, `diseno/`) se limitan a añadir una línea donde haga falta.
4. CI de Android en verde antes de dar el bloque por hecho; probar el APK en un Android real si hay.

## Bloques independientes (para sesiones en paralelo)

### A. Planificador (pestaña «plan.»)
Referencia: `Features/Hoy/PlanView.swift`, `LecturaPlanificador.swift`, `EditorTareaView.swift`, `EditorRecurrenteView.swift`,
`Features/Rutinas/RutinasRecurrentesOp.swift`. Pestañas hoy/mañana/pasado, recurrentes, pendientes sin día, «vence
pronto.», crear/editar/mover/borrar tareas (`crearTarea`, `editarTarea`/`parcharTarea`, `moverTarea`, `borrarTarea`,
`marcarRecurrente`). Completar `MarcarTarea` con la tarea del proyecto (`cambiarTareaProyecto`) y la de las listas de
Panorama (`ListasOp.desdePlan`), y portar `PREPARAR_FUSION` (arrastrar lo no hecho) si hace falta.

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
subcategorías de deportes, con sus símbolos ya en `res/drawable`). Añadir al Calendario los días de trabajo, las citas
laborales y los pagos recurrentes (`LecturaCalendario.anadirRecurrentes`).

### F. Ajustes y menú
Referencia: `Features/Ajustes/AjustesView.swift`, `AjustesPaginas.swift`, `Features/Mas/MenuView.swift`. Apariencia
(sistema/claro/oscuro → `TemaBitacora(apariencia)`), cuenta y salir, apartados visibles (`ponerApartado`, `ponerPerfil`),
el menú con todos los apartados en filas y **«más usados.» en lista vertical** al mantener «menú.» en la barra
(`BarraBitacora(mantener = …)`, como iOS 3.7.1).

### G. Apuntar
Referencia: `Features/Apuntar/ApuntarView.swift`, `CrearApunte.swift` (y la lógica de `js/apuntar.js`). La hoja que abre el
botón «+» de la barra: trocear, interpretar y crear (`anadirEnLista`, `crearTarea`, `registrarApunte`).

### H. Widgets
Referencia: `ios/BitacoraApp/BitacoraWidgets`. Con Jetpack Glance: «hoy.» (pendientes y lo siguiente) y la semana,
leyendo la copia local (`AlmacenLocal`), sin red propia.

### I. Publicación (cuando Alejandro lo pida)
Firma de release (keystore en secretos de GitHub), `bundleRelease`, ficha de Play, icono definitivo (hoy es una «b.»
vectorial provisional en `res/drawable/ic_launcher_foreground.xml`).
