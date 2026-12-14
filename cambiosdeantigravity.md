# Cambios realizados por Antigravity (14-12-2026)

Registro de los cambios aplicados en Bitácora para que Claude Code tenga todo el contexto al retomar el proyecto.

## Objetivo

Permitir que el fondo de emergencia pueda vivir en una cuenta remunerada (creada como cuenta de inversión, por ejemplo «Trade Republic (Emergencia)») y que **a todos los efectos cuente como fondo de emergencia** (apartado, meses de colchón, reparto líquido/apartado/invertido y patrimonio operativo sin duplicar), manteniendo intacto el apartado manual `financeProfile.emergency` a `0 €` para el uso común del resto de usuarios. Además:

1. Soportar movimientos hacia/desde cuentas de inversión en el conector MCP sin que cuenten como gasto ni ingreso.
2. Registrar intereses mensuales (bruto, retención, neto) como ganancia de la cuenta sin contarlos como aportación ni como ingreso del mes.
3. Conciliar traspasos manuales al importar extractos bancarios (Ibercaja / Revolut) sin duplicarlos.
4. Corregir la desincronización entre la bandeja web y la tabla `conector_bandeja` en Supabase.

---

## Cambios en el modelo de datos (compatibles hacia atrás)

- En cada cuenta de `financeProfile.investmentAccounts[]`:
  - `esEmergencia?: true` — marca la cuenta como fondo de emergencia remunerado. Al activarlo se quita `enPatrimonio: false` (si lo tuviera) y se rellenan por defecto `horizonte: 'corto'` y `riesgo: 'bajo'` si estaban vacíos.
  - `intereses?: [{ id, fecha, bruto, retencion, neto, nota? }]` — historial de abonos de intereses de la cuenta (listo para futuros resúmenes fiscales).
  - En `contributions[]`: `deInteres?: true` cuando la fila del mes se creó o valoró automáticamente por un abono de interés (así `invSincronizarMovimientos()` conserva la ganancia si entran aportaciones nuevas en ese mismo mes).
- En movimientos manuales `type: 'transfer'` de `financePro.transactions[]`:
  - `conciliadoOrigen?: true` y `conciliadoDestino?: true` para conciliar las dos mitades de un traspaso manual al importar extractos de ambos bancos sin duplicarlo.

---

## Archivos modificados

### 1. `js/finanzas.js`
- Añadidas `fondoEmergenciaCuentas()` (suma de `investmentAccountValue(a)` para cuentas con `a.esEmergencia && a.enPatrimonio !== false`) y `fondoEmergenciaTotal()` (`financeProfile.emergency + fondoEmergenciaCuentas()`).
- `syncInvestedTotal()`: excluye las cuentas `a.esEmergencia` de `financeProfile.invested` y `financeProfile.investedFuera` para evitar doble conteo.
- `patrimonioOperativo()` y `getAllAccounts()`: usan `fondoEmergenciaTotal()` para `emergency`. Así `financeSnapshot()` (`safe`, `emergency`, `invested`, `total`, `activos`) queda coherente sin tocar `financeProfile.emergency`.
- `openAddInvestmentAccountModal()` / `saveNewInvestmentAccount()`: añadido desplegable «Tipo» (`Inversión` / `Fondo de emergencia (remunerado)`).

### 2. `js/inversion.js`
- `invCrearCuenta(nombre, notas, esEmergencia)`: acepta `esEmergencia` y pone `horizonte: 'corto'` y `riesgo: 'bajo'` por defecto.
- `invEtiquetas(acc)`: incluye «fondo de emergencia» cuando `acc.esEmergencia` es `true`.
- `invAjustesHtml(acc)` y `invCambiarAjuste()`: añadido desplegable `inversión` / `emergencia` en la ficha de la cuenta; al cambiarlo recalcula `syncInvestedTotal()` y actualiza la foto del mes.
- `invSincronizarMovimientos()`: si una fila de mes tiene `c.deInteres` y cambia su `amount` por movimientos nuevos, ajusta `c.value` por el delta para no perder el interés abonado.
- Intereses de cuentas remuneradas:
  - `invValorBaseMes()`, `invAnadirInteres(acc, datos)`, `invQuitarInteres(acc, intId)`.
  - `invInteresesHtml(acc)`, `openInvInteres(accId)`, `invInteresRecalcular()`, `guardarInvInteres()`, `borrarInvInteres()`.
  - Cada interés suma `neto` al valor del mes (sube la ganancia y la rentabilidad) sin modificar `amount` (aportación) ni tocar `financePro.transactions` (no es ingreso del mes). Muestra resumen anual de bruto, retención y neto.
- `finPatrimonioGrupos()`, `renderFinanzasPatrimonio()`, `renderPatrimonioMovil()`:
  - Separan `emergenciaCuentas` (`acc.esEmergencia`) de `inversiones`.
  - Las cuentas de emergencia suman en `sumaAhorro` (**apartado** en la barra de reparto) y se muestran clicables dentro del bloque **apartado.** (no en *invertido.*).

### 3. `js/finanzas-resumen.js` y `js/finanzas-salud.js`
- `finResPanelPrevision()` (`js/finanzas-resumen.js`): `colchon` usa `fondoEmergenciaTotal()`.
- `saludColchones()` y `saludReparto()` (`js/finanzas-salud.js`): usan `fondoEmergenciaTotal()`.

### 4. `js/finanzas-pro.js`
- `renderFinanzasGrafica()`, `exportFinanceMarkdown()` y `financeExtrasDiarios()`: usan `fondoEmergenciaTotal()`.
- Editor de movimientos: el selector de cuenta de inversión/emergencia aparece ya cuando hay 1 o más cuentas (`length >= 1`), con etiqueta «a qué cuenta».
- `financeProFusionarManuales(cuenta, fechas)`: ahora concilia también los **traspasos manuales (`type: 'transfer'`)** con las filas importadas de ambos bancos (salida en cuenta origen y entrada en cuenta destino, ±4 días, importe exacto), guardando sus claves en `claveImport` / `claveImport2` para que reimportar no las duplique. Además, al fusionar un `ahorro` manual, no le asigna categoría del banco y mantiene `needsReview: false`.

### 5. `js/conector.js`
- `aplicarOpConector()`:
  - `movimiento` con `clase: 'inversion'`: crea el movimiento neutro (`cat_inversion_gasto` / `cat_inversion_ing`) vinculado a `investmentAccountId` y ejecuta `invSincronizarMovimientos()` + `syncInvestedTotal()`.
  - `fondo`: admite `cuentaEmergenciaId` / `cuentaEmergencia` para marcar/desmarcar una cuenta de inversión como fondo de emergencia (con deshacer completo).
  - `editar_movimiento`: re-sincroniza `invSincronizarMovimientos()` y `syncInvestedTotal()`.
  - `posicion`: `accion: 'cuenta'` admite `esEmergencia`; nueva `accion: 'interes'` que llama a `invAnadirInteres()`.
- `deshacerConector()`: al deshacer `quitar` (movimiento), `reemplazar` o `fondo`, re-sincroniza inversiones y restaura el estado `esEmergencia` previo.
- `describirOpConector()`: textos claros para `aportación a inversión`, `retirada de inversión` y `fondo` con cuenta de emergencia.
- **Corrección de desincronización bandeja ↔ servidor (`cargarBandeja`, `validarBandeja`, `descartarBandeja`):**
  - Antes se añadía el `id` a `bandejaResueltas` antes de borrar en Supabase y no se comprobaba el `{ error }` devuelto por `.delete()`. Si fallaba el guardado o el borrado, la web ocultaba el cambio para siempre mientras seguía en `conector_bandeja` del servidor.
  - Ahora se comprueba `{ error: errDel }` en `.delete()`, `descartarBandeja` borra primero en el servidor y, ante cualquier error, se revierte `bandejaResueltas` y se devuelve la fila a `bandejaPendiente` con aviso al usuario.

### 6. `supabase/functions/bitacora-mcp/index.ts`
- `registrar_movimiento` y `editar_movimiento`: nuevos tipos `inversion` y `sacar_inversion` con parámetro `cuenta_inversion` (nombre o id).
- `fondo_emergencia`: nuevo parámetro opcional `cuenta_emergencia` para marcar una cuenta de inversión/remunerada como fondo de emergencia (o vacío para desmarcar).
- `posicion`: `accion: 'cuenta'` admite `es_emergencia: boolean`; nueva `accion: 'interes'` con `neto`, `bruto`, `retencion`, `fecha`, `nota`.
- `aplicarOp()`: simula las operaciones pendientes de `clase: 'inversion'`, `fondo` con `cuentaEmergencia` y `posicion` (`cuenta` e `interes`) para que las lecturas coincidan con la app.
- `patrimonio()`: incluye las cuentas `esEmergencia` dentro de `apartado`, `patrimonio` y `meses_de_colchon` sin duplicarlas en `inversiones`, e incluye `intereses_anio` (bruto, retención, neto).

### 7. Paridad iOS (`ios/BitacoraApp/BitacoraNative/Features/Finanzas/`)
- `CalculoFinanzas.swift` y `finanzas-puente.js`: añadidos `fondoEmergenciaCuentas()` y `fondoEmergenciaTotal()`, actualizados `patrimonioOperativo()`, `colchon`, `tieneExtras`, `extrasDiarios` y `patrimonio()` para mantener paridad exacta al céntimo con la web.
- `OperacionesConector.swift`: ya devuelve `false` en `sabeAplicar` para `movimiento` con `clase != nil` y para operaciones desconocidas, así que los movimientos de inversión quedan seguros para la web.

### 8. Versión y pruebas
- `app/index.html`: subida la versión `?v=` hasta `20261214-finanzasv7` y añadido `<script src="js/conjuntas.js?v=20261214-finanzasv7"></script>`.
- **Variación mes a mes (`js/finanzas-pro.js`):** ahora calcula la variación sobre el **patrimonio operativo** (líquido + emergencia + inversión, en vez de solo el saldo líquido bancario que daba caídas falsas al mover dinero a inversión/emergencia), muestra una explicación clara bajo el año y permite **pulsar en cualquier mes** (`financeToggleYearlyPctDetalle`) para desplegar su cierre, desglose (líquido, emergencia, inversión) y el motivo de ese resultado.
- **Tarjeta de patrimonio operativo y modal de objetivo (`js/finanzas-pro.js`, `js/finanzas.js`, `css/apartados/finanzas.css`):** la tarjeta ahora muestra siempre el desglose (`líquido, emergencia, inversión`) y el avance hacia el objetivo; el modal `objetivo.` (`openFinanceTargetEditor`) muestra barra de progreso, diagnóstico realista según tu ritmo real de los últimos meses (si está bien ajustado, exigente o muy largo plazo con sugerencia a 1 año) y el saldo actual junto a cada bloque.
- **Panel «tus activos.» y rentabilidades all-time (`js/finanzas-resumen.js`):** movido justo al lado de `tasa de ahorro.` (eliminando el hueco vacío en *resumen.*), muestra cada activo con rentabilidad en formato **mes (acumulada año)** (ej. `+0,17 % (+0,17 %)`) y añade el botón **`histórico.`** (`openRentabilidadesHistorico`) con tabla global *all time* y registro mensual completo.
- **Fase 4 — Cuentas conjuntas entre amigos (`supabase/sql/cuentas_conjuntas.sql`, `js/conjuntas.js`, `js/finanzas.js`, `js/inversion.js`):**
  - SQL listo para ejecutar en Supabase con tablas `cuentas_conjuntas`, `cuentas_conjuntas_miembros`, `cuentas_conjuntas_movimientos`, RLS apoyada en `amistades` y función `salir_cuenta_conjunta`.
  - Módulo cliente `js/conjuntas.js` (degradación limpia si aún no se ha ejecutado el SQL, sin errores en consola): une el saldo compartido en `saldoLiquido()` según el modo elegido por cada miembro (`100 %`, `50 %`, `%` u `oculto`), muestra el bloque **`conjuntas.`** en *cuentas.* con botón `+` y modal de movimientos y ajustes.
- **Cuentas operativas ilimitadas (`js/finanzas-pro.js`, `js/entradas.js`, `js/inversion.js`, `bitacora-mcp`):**
  - Añadidas `financeProCuentasVisibles()`, `financeProCuentaIcono()`, `openNuevaCuentaProModal()`, `saveNuevaCuentaPro()`, `toggleOcultarCuentaPro()` y `eliminarCuentaPro()`.
  - Sustituidas las referencias fijas a `FINANCE_PRO_ACCOUNT_KEYS` en formularios, filtros, registro rápido, saldos tras movimiento, suscripciones y reglas por `financeProCuentas()` / `financeProCuentasVisibles()`.
  - Añadido botón `+` en la cabecera de `líquido.` (nueva cuenta operativa) y en la cabecera de `apartado.` (nueva cuenta remunerada de emergencia preseleccionada en `openAddInvestmentAccountModal(true)`).
  - En `bitacora-mcp/index.ts`: `cuentasUsuario()` y `resolverCuenta()` admiten cualquier cuenta operativa creada por el usuario, y `registrar_movimiento` avisa si detecta un posible duplicado (±2 días, misma cuenta e importe).
- **Reglas de importación ampliadas (`js/finanzas-pro.js`):** `openFinanceProRulesModal()` y `confirmFinanceProImport()` soportan ahora 4 acciones (`traspaso`, `inversion` con `investmentAccountId`, `ahorro` neutro y `categoria` fija), manteniendo 100 % compatibilidad con las reglas anteriores.
- **Selector deliberado de cuentas en la gráfica (`js/finanzas-pro.js`, `css/apartados/finanzas.css`):** botón `elegir cuentas.` en el pie de la gráfica que despliega un panel plano con atajos (`líquido.`, `patrimonio.`, `todo.`) y casillas por cuenta (`líquido.`, `apartado.`, `invertido.`), persistido en `localStorage` (`bitacora-fin-graf-sel`) y con cálculo diario exacto por cuenta (`financeExtraCuentaInvPorDia`).
- **Resumen fiscal anual España (`js/inversion.js`, `js/finanzas-pro.js`, `js/nucleo.js`):** accesible desde `acciones.` → `resumen fiscal.` (`openResumenFiscal()`): intereses por cuenta con aviso si retención es 0 €, ventas del año calculadas por método **FIFO** (`invResumenFiscalDatos`), estimación orientativa por tramos IRPF del ahorro (`invIrpfAhorro`), y exportación a Markdown y CSV.
- `js/finanzas-pro.js` (`financeExtrasPorDia`) y `CalculoFinanzas.swift` (`extrasPorDia`): corregido el pico fantasma en la gráfica diaria de patrimonio (`patrimonio.`).
- `pruebas/finanzas.mjs`: añadidas 7 pruebas nuevas en total (77/77 en verde).
- Comprobaciones ejecutadas tras el último commit:
  - `node --test pruebas/finanzas.mjs` (77/77)
  - `node --test pruebas/finanzas-ios.mjs` (78/78)
  - `node pruebas/comprobar.mjs` (correcto: 58 archivos JS, sintaxis, globales, versiones y enlaces)
  - `esbuild` sobre `supabase/functions/bitacora-mcp/index.ts` (compila sin errores; desplegado en Supabase)
  - Verificación visual con Playwright en temas `papel` y `asfalto` sobre todas las pestañas de Finanzas y modal `variación mes a mes.`.

---

## Pulido UX, eliminación de redundancias y corrección de «fijos que quedan.» (14 dic 2026)

- **Detección de gastos fijos ya pagados sin enlace directo** (`js/suscripciones.js`, `ios/BitacoraApp/BitacoraNative/Features/Finanzas/CalculoFinanzas.swift`):
  - En `suscripcionCargoDelCiclo(e, mes)` (y su réplica `cargoDelCiclo` en Swift), cuando una entrada es `fixed_expense` y todavía no tiene un movimiento con `recurringEntryId`, se comprueba si existe ya en ese mes un movimiento `expense` marcado como inversión o ahorro (`t.ahorro || financeProEsInversion(t)`, y en Swift `JS.verdad(t["ahorro"]) || esInversion(t)`) sin `recurringEntryId` (p. ej. «Cartera Rock» de 130,00 €) con el mismo importe (±0,02 €) dentro de ±4 días de su `renewalDay`. Los gastos normales sin `recurringEntryId` no se adivinan (mantiene intacto el test 3.2).
  - Con esto, en el caso real de diciembre 2026, «fijos que quedan.» pasa de `151,97 €` a `21,97 €` (solo Google One 5,49 € + DAZN 9,99 € + Spotify 6,49 €).
- **Reducción de redundancias en Finanzas** (`js/finanzas-pro.js`):
  - Eliminados los botones `presupuestos.` y `estadísticas.` del pie de la gráfica en `cuentas.` (duplicaban las pestañas `planificación.` y `resumen.`).
  - Eliminada la tarjeta `largo plazo.` de `renderFinancePlanRow` en `planificación.` (duplicaba el bloque de inversiones de `cuentas.` y la propia pestaña).
- **Colores y pulido visual** (`js/finanzas-resumen.js`, `js/finanzas-pro.js`, `css/apartados/finanzas.css`):
  - Cifras principales de `este mes.` y `mes anterior.` en `resumen.` coloreadas en verde pastel (`var(--verde-stoic)`) si son positivas y en el mismo granate pastel de movimientos (`#c2455c` en `papel`, `#df7a8e` en `asfalto`) si son negativas.
  - Fondo circular pastel en el icono de flechas de movimientos neutros y traspasos (`fin-ico-inversion` azul suave, `fin-ico-ahorro` verde suave, `fin-ico-traspaso` gris neutro suave).
  - Botón `acciones.` movido a la izquierda del ojo de privacidad, ambos alineados a la derecha con la misma altura (`36px`), con relleno azul suave acorde a la gráfica (`--azul-stoic` / `--azul-texto`, `border-radius: 10px`).
  - Botones secundarios de `movimientos.` (`importar extracto.`, `programar gastos.`, `...`) estilados con fondo de tarjeta y borde sutil (`border-radius: 10px`) para distinguirse claramente como botones junto a `nuevo movimiento.`.
- **Cache-busting y pruebas**:
  - Subido `?v=20261214-finanzasv4` en `app/index.html`.
  - Añadida prueba unitaria en `pruebas/finanzas.mjs` para `suscripcionesPorCobrarMes()` con gasto fijo ya abonado como aportación a inversión.
- **Ajustes estéticos en Finanzas (`20261214-finanzasv5`)** (`js/finanzas-pro.js`, `css/apartados/finanzas.css`):
  - **«tus activos.»**: ampliada la columna de variación a `minmax(134px, auto)` con `gap: 14px` para que el saldo y la rentabilidad mensual `(acumulada)` no se solapen nunca; retirado el subrayado permanente de los nombres (ahora hover suave en toda la fila) y los triángulos SVG de variación.
  - **Selector «elegir cuentas.»**: sustituidos los checkboxes nativos por botones seleccionables (`fin-graf-sel-chip`, radio `10px`, estado activo en azul suave `--azul-stoic`/`--azul-texto` acorde a Bitácora) y botón `listo.` sólido con radio `10px`.
  - **«variación mes a mes.»**: filas de meses con clase `fin-var-mes-btn` que se iluminan suavemente al pasar el ratón y al desplegar el desglose para dejar claro que son clicables.
- **Revisión estética final (`20261214-finanzasv6`)** (`js/finanzas-resumen.js`, `js/inversion.js`, `css/apartados/finanzas.css`):
  - En `movimientos.`, restaurado el relleno sólido primario (`var(--text-primary)` / `var(--bg-card)`) en el botón `nuevo movimiento.` para distinguirlo de los botones secundarios.
  - En `tus activos.`, disposición en dos columnas (nombre completo a la izquierda + saldo arriba y rentabilidad mensual/anual debajo a la derecha) para no truncar nombres largos, mejor contraste en tema `asfalto` (`--verde-stoic` y `#df7a8e`) y etiqueta `sin datos` en lugar de `— (—)`.
  - En `todo tu dinero.`, el bloque `conjuntas.` solo se muestra si el usuario tiene alguna cuenta conjunta creada (crear la primera queda en `acciones.` → `cuentas conjuntas.`).
- **Pulido integral UX y visual (`20261214-finanzasv7`)** (`js/finanzas-pro.js`, `js/finanzas-resumen.js`, `js/inversion.js`, `css/apartados/finanzas.css`):
  - **«tus activos.»**: cuentas líquidas en 2 columnas limpias (sin porcentaje mensual engañoso por traspasos), dejando todos los importes y el `total.` alineados en una única columna derecha.
  - **Cabecera unificada en escritorio**: pestañas a la izquierda y `acciones.` + ojo de privacidad a la derecha en la misma fila (`.fin-cab-superior`), ganando altura útil sin perder el apilado limpio en móvil.
  - **Coherencia en «movimientos.»**: traspasos en minúscula con punto final (`de ibercaja a revolut.`), aportaciones a inversión con el nombre real de la cuenta destino cuando consta (`a trade republic (emergencia).`), y botón `ver todos los movimientos.` con estilo de botón secundario (`border-radius: 10px`).
  - **Barra de progreso al objetivo**: añadida en `patrimonio operativo.` (`.fin-obj-barra` en `--azul-stoic`) para dar peso visual al progreso real.
  - **Limpieza de `planificación.`**: retiradas las tarjetas duplicadas `fondo de emergencia.` y `vacaciones.` (sus saldos manuales se editan ahora pulsando directamente en su fila dentro de `apartado.` en `cuentas.`).

---

## Historial de commits en `main` y estado de despliegue

1. `5e5927b` — Fondo de emergencia remunerado (`esEmergencia`), intereses mensuales, conciliación de traspasos manuales, arreglo bandeja↔Supabase, paridad Swift y `bitacora-mcp`.
2. `19ef3e0` — Corrección del pico fantasma en la gráfica diaria de patrimonio (`financeExtrasPorDia` y `CalculoFinanzas.swift`).
3. `305bf1a` — Finanzas v2: cuentas operativas ilimitadas, reglas de importación ampliadas, selector deliberado de cuentas en gráfica, resumen fiscal anual (FIFO + intereses + IRPF España) y mejoras en `bitacora-mcp`.
4. `c121584` — Finanzas v3 + Fase 4: variación mes a mes sobre patrimonio operativo con desglose clicable, tarjeta de patrimonio operativo y modal de objetivo mejorados, `tus activos.` con rentabilidades mes/(año) e `histórico.`, y cuentas conjuntas (`supabase/sql/cuentas_conjuntas.sql` + `js/conjuntas.js`).
5. `66e7b1f` — Pulido UX: corrección de `fijos que quedan.` (Cartera Rock 130 €), retirada de botones redundantes (`presupuestos.`, `estadísticas.`, `largo plazo.`), colores en `resumen.`, círculos pastel en `movimientos.`, `acciones.` azul junto al ojo y botones secundarios claros.
6. `fbdc612` — Ajustes estéticos: columnas sin solapamientos en `tus activos.`, chips azules en `elegir cuentas.` y hover interactivo en `variación mes a mes.`.
7. `f0a73ca` — Revisión estética final: botón sólido `nuevo movimiento.`, 2 columnas en `tus activos.` con contraste mejorado en `asfalto` y ocultar `conjuntas.` vacío en `todo tu dinero.`.
8. `ab33f29` — Pulido integral: cabecera unificada en una sola fila en escritorio, cuentas líquidas alineadas sin `%` engañoso en `tus activos.`, barra de progreso en `patrimonio operativo.`, etiquetas coherentes en `movimientos.` y retirada de tarjetas duplicadas en `planificación.`.

### Pendiente (para Alejandro / Claude Code)
- **Supabase SQL:** ejecutar entero `supabase/sql/cuentas_conjuntas.sql` en Supabase SQL Editor para activar las tablas y políticas RLS de cuentas conjuntas (hasta entonces la web degrada de forma silenciosa y sin errores).
- **Supabase Edge Function:** `bitacora-mcp` ya está desplegada en producción con todos estos cambios.
- **Guía de la app (`js/bajo-demanda/guia.js`):** no se ha modificado; `comprobar.mjs` avisa de revisar si conviene actualizar el apartado «finanzas» de `GUIA` con las nuevas funciones (cuentas ilimitadas, cuentas conjuntas, selector de gráfica, resumen fiscal, cuenta remunerada de emergencia).
