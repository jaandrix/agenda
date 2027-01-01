# Bitácora para Android: plan

App nativa en Kotlin + Jetpack Compose, lo más parecida posible a la nativa de iPhone (`ios/BitacoraApp/BitacoraNative`,
SwiftUI). **La referencia es la app de iPhone, no la web**: cada pantalla se porta leyendo su `.swift`.

## Lo que ya hay

### Fase 1 (0.3.0, 30-12-2026)

- **Proyecto:** `compileSdk` y `targetSdk` 36, minSdk 26, AGP 8.13.2, Gradle 8.14.3, Kotlin 2.2.21, Compose BOM 2025.12.01.
  Sin `gradlew`: Android Studio usa `gradle/wrapper/gradle-wrapper.properties` y el CI, `gradle/actions/setup-gradle`.
- **CI (`.github/workflows/android.yml`), tres trabajos:** `compilar` (pruebas unitarias y APK, artefacto
  `Bitacora-android-debug-apk`) y `recorrido` (la app entera en un emulador con API 30 y 36 contra una nube de mentira y datos
  inventados, `RecorridoTest`; deja las capturas en `capturas-android-<API>`). Sin firma de Play todavía.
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

### Fase 2 (0.4.0, 30-12-2026)

- **Arreglo de la 0.3.0:** en Android 11 y anteriores, los números enteros se leían con una función que allí no existe. El CI pasa
  ahora la comprobación `NewApi` (trabajo `compatible`) y el recorrido también en un emulador con API 30.
- **Rutinas y notas (C y D)**, antes que Finanzas porque eran cortas y se usan a diario.
- **Finanzas (B):** `nucleo/MotorFinanzas` ejecuta los archivos de Finanzas de la web en un WebView oculto, sin red, para que las
  cifras sean las mismas; lo que se escribe pasa por operaciones y el dinero nunca por `Double`. Cuentas, movimientos con
  editor y traspasos, planificación y resumen; ocultar cifras.
- **Eventos (E):** apartado, ficha, editor (categoría, repetición, avisos), series (solo ese día o todas) y entradas con QR.
- **Avisos (F):** `datos/Avisos.kt` decide cuáles tocan y `nucleo/ProgramadorAvisos.kt` los pone. Hay una sola alarma, la del
  siguiente; la lista está en `avisos.json` y se rehace al cambiar el documento, al encender el móvil y al cambiar la hora. «Recordarme» en las tareas suena siempre; los
  de eventos se encienden en cada móvil, porque quien ya recibe los de la web los tendría dos veces.
  Los avisos que manda el servidor (resumen de la mañana, documentos, envíos...) no llegan a esta app: harían falta FCM y una
  cuenta de Firebase, que decide Alejandro.
- **Ajustes (F):** perfil, apartados opcionales, apariencia, avisos automáticos, cumpleaños y bloqueo con huella, cara o PIN
  (`nucleo/Huella.kt`). Con el bloqueo puesto, la app no se ve en recientes y los widgets no enseñan nada.
- **Widgets (H, `widgets/Widgets.kt`):** «hoy.», «la semana.» y «apuntar rápido.» (gasto, ingreso o lo que sea). Con `RemoteViews`
  y no con Glance: son tres dibujos sencillos y se ahorra una biblioteca. Leen la copia local, sin red: enseñan lo último que
  la app sincronizó.

- **Estudios (`pantallas/estudios/`):** horario por días con huecos para la siguiente clase, lo próximo, asignaturas con su media, y
  crear, editar, calificar, marcar y borrar exámenes y trabajos (con su evento y su tarea del plan). Crear asignaturas, repaso y
  carrera siguen en la web, como en el iPhone.

### Fase 3 (0.5.0, 30-12-2026)

- **Despensa (`pantallas/despensa/`):** listas por secciones con lo aprendido, recetas con su coste, comidas de la semana y terminar la
  compra. Los pasos de una receta se guardan como texto, igual que en la web; también se leen los que el iPhone guardó como lista.
- **Objetivos (`pantallas/objetivos/`):** los mide `js/objetivos.js` dentro del motor de Finanzas, con el puente del iPhone. Crear,
  editar, hitos y avance. El mandala y el paso kaizen siguen en la web.
- **Documentos (`pantallas/documentos/`, `nucleo/Documentos.kt`):** fichas con caducidad, y archivos: ver, subir, renombrar y borrar.
  Un archivo se baja a la caché, se abre con el visor del móvil por `FileProvider` y se borra al abrir otro y al salir de la cuenta.
  Al renombrarlo o borrarlo le siguen su ficha y el recibo de su movimiento (`OperacionDocumento.Archivo`).
- **Social (`pantallas/social/`, `nucleo/Social.kt`):** grupos de gastos, cómo saldar, eventos recibidos, amigos y código. No va por la
  cola: escribe directamente en sus tablas y necesita internet. Lo que se crea lleva el id puesto desde el móvil, así que repetir
  un guardado cuya respuesta se perdió no lo apunta dos veces. Si algo no carga, no se enseña a medias.
- **Reparto del mes (`pantallas/finanzas/RepartoHoja.kt`):** sueldo, casillas y compromisos de cualquier mes abierto, con las cifras del
  motor mientras se escribe. Reabrir un mes cerrado sigue en el ordenador.
- **Con la app cerrada (`nucleo/SyncFondo.kt`):** un trabajo de `JobScheduler`, cada tres horas y con red, sube lo pendiente, baja lo
  nuevo y rehace avisos y widgets. Solo un motor lleva la copia y la cola: si la app está viva se usa el suyo.

### Fase 4 (0.7.0, 31-12-2026)

- **Proyectos (`pantallas/proyectos/`):** lista por estado y gestor con tareas por fases, colina, fases y diario; «hoy.» pasa una tarea
  al plan y marcarla allí la completa en el proyecto.
- **Viajes (`pantallas/viajes/`, `datos/Viajes.kt`):** próximos, hechos y sitios; reservas, itinerario, listas y gastos del viaje.
  El destino (`nucleo/Destino.kt`) trae el tiempo (Open-Meteo) y el cambio (Frankfurter), con una copia de seis horas; hora y
  enchufe salen de `GeoDestino`. Los mapas se abren en la aplicación de mapas del móvil.
- **Ocio (`pantallas/ocio/`, `datos/Ocio.kt`, `nucleo/Portadas.kt`):** biblioteca por tipo con filtros y orden, notas de medio en medio
  punto, listas, portadas que se buscan solas, recomendaciones de amigos e importadores de Goodreads, Letterboxd e IMDb. Editar
  manda solo los campos cambiados. El código de barras se lee de una foto de la cámara del móvil, sin permiso.
- **Importar extractos (`pantallas/finanzas/ImportarExtracto.kt`, `nucleo/LectorExtracto.kt`):** CSV, texto y Excel; qué entra, qué ya
  estaba y si cuadra lo decide el importador de la web. Antes de guardar se queda una foto de Finanzas en el móvil
  (`importacion.json`, una sola, se borra al salir de la cuenta) y con ella se deshace.

### Fase 5 (0.8.0, 31-12-2026)

- **Enlaces, envíos, coleccionables y etiquetas (`pantallas/guardados/`, `datos/Guardados.kt`, `datos/Etiquetas.kt`):** enlaces por
  carpetas con favoritos, con la inicial de cada web en el color de su carpeta (el iPhone baja su icono; aquí no se pide nada a
  otras webs); pedidos con su seguimiento (función `seguimiento-pedidos`); piezas por colección; y todo lo que comparte una
  etiqueta, con renombrar y quitar.
- **Empleo (`pantallas/empleo/`, `datos/Empleo.kt`):** puesto actual, horario de la semana, citas (salen en el calendario) y
  trayectoria con días trabajados. El CV y la importación de la vida laboral siguen en la web.
- **Panorama (`pantallas/panorama/`, `datos/Panorama.kt`, `datos/ListasPanorama.kt`):** lo que queda hoy, cifras, puntualidad por
  meses y las listas con subtareas en cuatro niveles. Borrar una tarea o una lista se puede deshacer durante siete segundos. Al
  deshacer «quitar las hechas» vuelven solo las que faltan, sin pisar lo cambiado entretanto.
- **Teclado:** lo que se escribe en una página (el diario de un proyecto, una lista) queda siempre por encima del teclado.
- **CI:** el recorrido va en dos mitades a la vez por cada Android y deja una captura `fallo-…` de lo que falle.

### Lo que no hace todavía

- Panorama: la gráfica del saldo (está en Finanzas) y las tarjetas elegibles, que siguen en la web como en el iPhone.

- Finanzas: salud (cierre del mes, colchones, bizums), las categorías, la lista de deseos y las copias de la nube. Están en la web.
- Eventos: los partidos de tus equipos y la tarea de «valorar» que la web crea al pasar un estreno.
- Viajes: los documentos del viaje, los festivos del destino y el mapa dentro de la app.
- Convertir una tarea en recurrente.
- Deshacer un apunte hecho desde la web: se deshace en la web.
- Documentos: carpetas (se ven y filtran, no se cambian), presentar, páginas html, el lector con anotaciones y las copias.
- Social: «tu gente.», mandar un evento propio y compartir con un enlace.
- Avisar al momento de lo que se cambie en otro dispositivo con la app cerrada: se pone al día cada tres horas (haría falta FCM).

### Fase 6 (0.10.0, 31-12-2026)

- **Profesorado.** La semana y el día de cada clase, dar una sesión, lo que quedó sin dar, la nota de cada clase y quién ha entregado cada deber; en la ficha, el avance del temario, los alumnos, el horario y las notas. Tres operaciones que solo tocan `profesorado`. El cuadrante, correr el temario, importar y exportar siguen en la web.
- **Conexiones.** Lo que se relaciona con cada viaje, equipo, persona, etiqueta, asignatura, lugar o nota con enlaces, con su dibujo. Solo lee.
- **Propuestas.** Lo que dejan Claude, ChatGPT o el correo: tareas, eventos, notas, rutinas, enlaces, viajes, cumpleaños, documentos, envíos y entradas con QR se aplican solos; los gastos, los ingresos y los borrados esperan a que se validen aquí. Con historial y deshacer. Una propuesta se borra del servidor solo cuando la nube ya la tiene en `registroConector`. Lo demás (ocio, despensa, estudios, traspasos, ahorros, inversiones, extractos, lo dictado a Siri) y deshacer lo que aplicó la web se queda en la web.
- **Inversiones (`pantallas/finanzas/Inversiones.kt`).** Cada cuenta con lo que vale, lo puesto y lo ganado; sus posiciones, compras y ventas con coste medio, el plan de cada una, el mes, la proyección (solo un fondo), los datos del fondo y el histórico; cuentas nuevas y el objetivo de patrimonio. Las cuentas las hace el motor de la web. Los precios se piden a `cotizaciones` cada minuto con Finanzas a la vista y los últimos se quedan en el móvil.
- Las pruebas del emulador esperan a que la pantalla no se mueva antes de tocar: con el teclado subiendo, el toque caía fuera.

## Reglas para cada bloque

1. Leer antes la pantalla de iOS y su lectura/operación en `DataContract/`; portar el comportamiento, no inventarlo.
2. Toda escritura es una `Operacion` nueva en `datos/Operaciones<Bloque>.kt` (idempotente, con sus `claves`, aplicada en
   `AplicarOperaciones.aplicar`) y una prueba en `app/src/test`. Nunca escribir `apuntes` ni `_meta`.
3. Cada bloque toca sus propios archivos (`pantallas/<bloque>/…`, y si necesita operaciones, un archivo
   `datos/Operaciones<Bloque>.kt` con una función que `AplicarOperaciones.aplicar` llame). Los cambios en archivos
   comunes (`Operaciones.kt`, `MainActivity.kt`, `diseno/`) se limitan a añadir una línea donde haga falta.
4. CI de Android en verde antes de dar el bloque por hecho; probar el APK en un Android real si hay.

## Siguientes apartados, por orden

No queda ningún apartado sin versión nativa; lo que falta de cada uno está en «Lo que no hace todavía». Lo siguiente es una
prueba con un Android real y una cuenta de verdad. Después, publicación, cuando Alejandro lo pida.

### Publicación (cuando Alejandro lo pida)
Firma de release (keystore en secretos de GitHub), `bundleRelease`, ficha de Play, icono definitivo (hoy es una «b.»
vectorial provisional en `res/drawable/ic_launcher_foreground.xml`).
La ficha tendrá que declarar para qué se usan las alarmas exactas (`USE_EXACT_ALARM`): avisar de eventos de un calendario.
