# Cambios realizados por Antigravity (14-12-2026)

Documento de traspaso técnico y de producto para **Claude Code** y Alejandro. Cada bloque detalla: **problema**, **razonamiento / decisiones de diseño**, **cambios exactos en código** y **resultados verificados**.

- **Rama y commits en `main`:** `5e5927b` → `ab33f29` (8 commits de producto + documentación)
- **Versión de caché actual (`app/index.html`):** `?v=20261214-finanzasv7`
- **Edge Function desplegada:** `supabase/functions/bitacora-mcp/index.ts` (desplegada en producción)
- **Pruebas verificadas:** `pruebas/finanzas.mjs` **77/77**, `pruebas/finanzas-ios.mjs` **78/78**, `node pruebas/comprobar.mjs` **correcto** (58 archivos JS), `esbuild` sin errores y auditoría visual Playwright en temas `papel` y `asfalto`.

---

## 1. Fondo de emergencia remunerado, intereses y conciliación de traspasos (`5e5927b`)

### Problema real
Alejandro movió su fondo de emergencia desde un pocket de Revolut (302,10 €) + 800 € nuevos de Ibercaja hacia una cuenta de efectivo remunerado al 2,5 % en Trade Republic («Trade Republic (Emergencia)», 1.102,16 €). Bitácora tenía cinco bloqueos:
1. El fondo de emergencia solo existía como cifra manual fija (`financeProfile.emergency`), sin seguimiento de intereses ni rentabilidad.
2. Si se creaba como cuenta de inversión para seguir sus intereses, contaba como *invertido* y no como *apartado* ni en *meses de colchón*.
3. El conector MCP (`bitacora-mcp`) no admitía movimientos hacia/desde cuentas de inversión ni abonos de intereses sin distorsionar ingresos/gastos.
4. Al importar extractos de Ibercaja y Revolut, un traspaso manual previo no se conciliaba con las dos mitades bancarias.
5. La bandeja web de IA podía quedar desincronizada respecto a `conector_bandeja` en Supabase si fallaba el `.delete()`.

### Razonamiento y decisiones de diseño
- **Mantener intacto `financeProfile.emergency = 0`:** para no romper a los demás usuarios que usan el apartado manual clásico, no se eliminó `financeProfile.emergency`. En su lugar se añadió una bandera opcional `esEmergencia: true` en las cuentas de `financeProfile.investmentAccounts[]` y una función agregadora `fondoEmergenciaTotal()` que suma ambos.
- **Evitar doble conteo por construcción:** `syncInvestedTotal()` excluye explícitamente las cuentas con `esEmergencia: true` de `financeProfile.invested` y `investedFuera`. Así el patrimonio total, la barra líquido/apartado/invertido y los meses de colchón salen exactos sin tocar fórmulas aguas abajo.
- **Intereses separados de ingresos y aportaciones:** los intereses de una cuenta remunerada no son nómina ni aportación nueva del usuario, sino rendimiento del capital. Guardarlos en `acc.intereses[]` (bruto, retención, neto) y sumar `neto` solo a `contributions[mes].value` (con `deInteres: true`) hace que suba la ganancia/rentabilidad sin contaminar `financePro.transactions` y prepara el terreno para el resumen fiscal.
- **Bandeja consistente con servidor:** no marcar como resuelta localmente ninguna fila hasta confirmar que `.delete()` en Supabase no devolvió error; si falla, revertir estado local y avisar.

### Cambios exactos
- **Modelo de datos (compatible hacia atrás):**
  - `financeProfile.investmentAccounts[]`: `esEmergencia?: true`, `intereses?: [{ id, fecha, bruto, retencion, neto, nota? }]`, y `deInteres?: true` en filas de `contributions[]`.
  - `financePro.transactions[]` (`type: 'transfer'`): `conciliadoOrigen?: true`, `conciliadoDestino?: true`, `claveImport`, `claveImport2`.
- **`js/finanzas.js`:** añadidas `fondoEmergenciaCuentas()` y `fondoEmergenciaTotal()`; actualizados `syncInvestedTotal()`, `patrimonioOperativo()`, `getAllAccounts()`, `openAddInvestmentAccountModal()` y `saveNewInvestmentAccount()` (desplegable `Inversión` / `Fondo de emergencia (remunerado)`).
- **`js/inversion.js`:** `invCrearCuenta(..., esEmergencia)` (asigna `horizonte: 'corto'`, `riesgo: 'bajo'`), `invEtiquetas()`, `invAjustesHtml()`, `invCambiarAjuste()`, `invSincronizarMovimientos()` (respeta `c.deInteres` al recalcular deltas), flujo completo de intereses (`invValorBaseMes`, `invAnadirInteres`, `invQuitarInteres`, `invInteresesHtml`, `openInvInteres`, `invInteresRecalcular`, `guardarInvInteres`, `borrarInvInteres`), y separación de `emergenciaCuentas` dentro de `apartado.` en `finPatrimonioGrupos()`, `renderFinanzasPatrimonio()` y `renderPatrimonioMovil()`.
- **`js/finanzas-resumen.js` y `js/finanzas-salud.js`:** `finResPanelPrevision()`, `saludColchones()` y `saludReparto()` usan `fondoEmergenciaTotal()`.
- **`js/finanzas-pro.js`:** `renderFinanzasGrafica()`, `exportFinanceMarkdown()` y `financeExtrasDiarios()` usan `fondoEmergenciaTotal()`; `financeProFusionarManuales()` concilia ambas mitades de traspasos manuales (±4 días, importe exacto) sin duplicar al reimportar.
- **`js/conector.js`:** soporte en `aplicarOpConector()`, `deshacerConector()` y `describirOpConector()` para `clase: 'inversion'`, `fondo` con `cuentaEmergenciaId`/`cuentaEmergencia` y `posicion` (`accion: 'cuenta'` con `esEmergencia`, `accion: 'interes'`). Arreglo de `cargarBandeja()`, `validarBandeja()` y `descartarBandeja()` comprobando `{ error }` de Supabase.
- **`supabase/functions/bitacora-mcp/index.ts`:** nuevos tipos `inversion` / `sacar_inversion` en `registrar_movimiento` y `editar_movimiento`, `cuenta_emergencia` en `fondo_emergencia`, `es_emergencia` y `accion: 'interes'` en `posicion`, simulación coherente en `aplicarOp()` y reporte de `apartado`, `meses_de_colchon` e `intereses_anio` en `patrimonio()`.
- **Paridad iOS (`ios/BitacoraApp/BitacoraNative/Features/Finanzas/`):** replicados `fondoEmergenciaCuentas()`, `fondoEmergenciaTotal()`, `patrimonioOperativo()`, `colchon`, `tieneExtras`, `extrasDiarios` y `patrimonio()` en `CalculoFinanzas.swift` y `finanzas-puente.js`.

### Resultados verificados
- «Trade Republic (Emergencia)» figura en **apartado.** con `1.102,16 €`, suma en colchón y patrimonio operativo, y no duplica en **invertido.**.
- Los movimientos de 800 €, 100 € y 302,10 € suman `0,00 €` a ingresos y `0,00 €` a gastos.
- Añadidas 3 pruebas unitarias nuevas en `pruebas/finanzas.mjs` (fondo remunerado, intereses sin contar como aportación/ingreso y conciliación de traspaso manual con dos extractos).

---

## 2. Corrección del pico fantasma de 4.400 € en la gráfica diaria (`19ef3e0`)

### Problema real
Tras mover 800 € de Ibercaja y 302,10 € del pocket hacia Trade Republic el 14 de diciembre, la gráfica diaria de patrimonio mostraba un pico artificial de `4.470,18 €` el 2 de diciembre (dinero que nunca existió simultáneamente).

### Razonamiento y decisiones de diseño
- **Causa raíz:** la serie diaria reconstruye el saldo líquido hacia atrás a partir del saldo actual (correcto), pero sumaba el valor actual de las cuentas de inversión/emergencia (que ya incluía los 1.102,16 € entrados el 14 dic) también a los días previos del mes (del 1 al 13 dic), donde esos 1.102,16 € todavía estaban contados en Ibercaja/Revolut → **doble conteo durante la primera mitad del mes**.
- **Solución:** en `financeExtrasPorDia()` (web) y `extrasPorDia()` (Swift), para cada día `d` del mes en curso se descuentan del valor de inversión/emergencia los flujos netos de inversión/ahorro ocurridos en fechas posteriores a `d` dentro de ese mes.

### Cambios exactos
- **`js/finanzas-pro.js`:** actualizada `financeExtrasPorDia()` para restar flujos neutros de inversión/ahorro posteriores a cada día `d`.
- **`ios/BitacoraApp/BitacoraNative/Features/Finanzas/CalculoFinanzas.swift`:** replicado el mismo ajuste en `extrasPorDia()`.

### Resultados verificados
- El pico falso de `4.470,18 €` desapareció y la curva diaria refleja la evolución real sin saltos al mover dinero entre cuentas.
- Añadida prueba unitaria en `pruebas/finanzas.mjs` verificando que una aportación a mitad de mes no infla los días anteriores.

---

## 3. Finanzas v2: cuentas ilimitadas, reglas, selector de gráfica y resumen fiscal (`305bf1a`)

### Problema real
1. Las cuentas operativas estaban limitadas a las 3 fijas (`efectivo`, `bancos`, `online`).
2. Las reglas de importación solo clasificaban categorías o traspasos simples, no aportaciones directas a una cuenta de inversión ni ahorro neutro.
3. En la gráfica solo había un conmutador binario (`solo las cuentas.` / `con inversión y emergencia.`), sin poder elegir qué cuentas concretas graficar.
4. No existía un resumen fiscal anual (intereses con retención + ventas FIFO + tramos IRPF del ahorro en España).

### Razonamiento y decisiones de diseño
- **Cuentas operativas ilimitadas sin migrar datos existentes:** se conserva `financePro.accounts` como diccionario por clave y se sustituyen los recorridos fijos de `FINANCE_PRO_ACCOUNT_KEYS` por helpers dinámicos (`financeProCuentas()` y `financeProCuentasVisibles()`), permitiendo crear, ocultar o eliminar cuentas adicionales sin romper las 3 base.
- **Selector de gráfica sin saturar el pie:** botón discreto `elegir cuentas.` que abre un panel inline debajo de la gráfica con atajos (`líquido.`, `patrimonio.`, `todo.`) y selección individual por cuenta, persistido en `localStorage` (`bitacora-fin-graf-sel`) y con cálculo diario exacto por cuenta (`financeExtraCuentaInvPorDia`).
- **Resumen fiscal orientativo por FIFO:** en España las ganancias patrimoniales de acciones/ETFs/cripto tributan por método FIFO y se integran con los intereses en la base del ahorro (tramos 19 % / 21 % / 23 % / 27 % / 28 %). Se implementó el cálculo FIFO puro sobre `operaciones[]` + intereses del año, marcando explícitamente aviso cuando una cuenta extranjera (como Trade Republic) tiene `retención = 0 €`.

### Cambios exactos
- **`js/finanzas-pro.js`, `js/entradas.js`, `js/inversion.js`:** `financeProCuentasVisibles()`, `financeProCuentaIcono()`, `openNuevaCuentaProModal()`, `saveNuevaCuentaPro()`, `toggleOcultarCuentaPro()`, `eliminarCuentaPro()`, botones `+` en `líquido.` y `apartado.`.
- **`js/finanzas-pro.js`:** `openFinanceProRulesModal()` y `confirmFinanceProImport()` ampliados a 4 acciones (`traspaso`, `inversion` con `investmentAccountId`, `ahorro` neutro, `categoria`).
- **`js/finanzas-pro.js`, `css/apartados/finanzas.css`:** selector deliberado de cuentas (`financeGrafPreset`, `financeGrafToggleCuenta`, `financeExtraCuentaInvPorDia`).
- **`js/inversion.js`, `js/finanzas-pro.js`, `js/nucleo.js`:** `invResumenFiscalDatos(anio)`, `invIrpfAhorro(base)`, `openResumenFiscal()` (accesible desde `acciones.` → `resumen fiscal.`) con exportación a Markdown y CSV.
- **`supabase/functions/bitacora-mcp/index.ts`:** `cuentasUsuario()` y `resolverCuenta()` dinámicas para cualquier cuenta creada por el usuario, y aviso de posible duplicado en `registrar_movimiento` (±2 días, misma cuenta e importe).

### Resultados verificados
- 2 pruebas unitarias nuevas en `pruebas/finanzas.mjs` (cuentas ilimitadas + selector de gráfica; resumen fiscal FIFO + intereses + tramos IRPF).

---

## 4. Finanzas v3 + Fase 4: contexto explicativo, «tus activos.» y cuentas conjuntas (`c121584`)

### Problema real
1. El modal `variación mes a mes.` calculaba variaciones sobre el saldo líquido bancario (dando caídas de `-84 %` al mover dinero a inversión) y no explicaba el porqué de cada mes.
2. En `resumen.` había un hueco vacío al lado de `tasa de ahorro.`, y faltaba un resumen de rentabilidades mensual `(acumulada del año)` + histórico *all time*.
3. `patrimonio operativo.` y el modal `objetivo.` mostraban cifras sin explicar si el objetivo era realista frente al ritmo de ahorro.
4. No existía un mecanismo para compartir una cuenta conjunta entre amigos de Bitácora.

### Razonamiento y decisiones de diseño
- **Variación mes a mes sobre patrimonio operativo:** medir sobre líquido + emergencia + inversión evita que un traspaso a inversión parezca una pérdida del 80 %. Hacer cada mes clicable (`financeToggleYearlyPctDetalle`) muestra cierre, desglose y motivo (flujo ingresos/gastos + variación de inversión/emergencia) sin sobrecargar la tabla principal.
- **Unificar rentabilidades dentro de «tus activos.»:** en lugar de crear una tarjeta separada duplicando activos, se colocó `tus activos.` junto a `tasa de ahorro.` con rentabilidad mensual `(anual)` por activo y un botón `histórico.` (`openRentabilidadesHistorico`) con la serie *all time*.
- **Cuentas conjuntas siguiendo el patrón de `gastos_compartidos.sql`:** tablas vivas en Supabase con RLS apoyada en `amistades` y función `SECURITY DEFINER` (`es_miembro_cuenta_conjunta`) para evitar recursión en RLS. Cada miembro elige cómo cuenta el saldo en su patrimonio (`total` 100 %, `mitad` 50 %, `porcentaje` o `oculto`). El cliente (`js/conjuntas.js`) degrada silenciosamente si aún no se ha ejecutado el SQL, sin errores en consola.

### Cambios exactos
- **`js/finanzas-pro.js`:** `financeProYearlyPctChanges()` sobre patrimonio operativo, explicación bajo el selector de año y desglose clicable por mes (`financeToggleYearlyPctDetalle`); desglose en `renderFinanceNetworthCard()`; barra de progreso y diagnóstico de ritmo en `openFinanceTargetEditor()`.
- **`js/finanzas-resumen.js`:** `finResRentabilidades()`, `finResFmtPct()`, `finResPanelActivos()` y `openRentabilidadesHistorico()`.
- **`supabase/sql/cuentas_conjuntas.sql`:** tablas `cuentas_conjuntas`, `cuentas_conjuntas_miembros`, `cuentas_conjuntas_movimientos`, índices, políticas RLS y función `salir_cuenta_conjunta`.
- **`js/conjuntas.js`, `js/finanzas.js`, `js/inversion.js`, `app/index.html`:** carga segura (`typeof currentUser !== 'undefined' && typeof sb !== 'undefined'`), suma de parte correspondiente en `saldoLiquido()`, creación/gestión desde `acciones.` → `cuentas conjuntas.`.

### Resultados verificados
- Variación mensual coherente con el patrimonio real y explicada mes a mes.
- `tus activos.` rellena el hueco de `resumen.` y abre el histórico *all time* sin errores.
- `js/conjuntas.js` pasa las pruebas headless de Node y Playwright sin errores aunque aún no esté ejecutado el SQL.

---

## 5. Corrección de «fijos que quedan.» y eliminación de redundancias (`66e7b1f`)

### Problema real
1. En `resumen.` → `fin de mes.`, Bitácora indicaba `fijos que quedan: 151,97 €` cuando solo faltaban `21,97 €` (Google One `5,49 €` + DAZN `9,99 €` + Spotify `6,49 €`), porque seguía contando los `130,00 €` de `Cartera Rock` (gasto fijo día 3) que ya se habían abonado el 3 de diciembre desde Revolut como `A tu inversión` (`To Alejandro Pascual`).
2. Había botones y tarjetas duplicadas: `presupuestos.` y `estadísticas.` bajo la gráfica (duplicaban las pestañas `planificación.` y `resumen.`), y `largo plazo.` en `planificación.` (duplicaba `cuentas.` → inversiones).
3. Faltaba jerarquía visual en `acciones.` (sin color y separado del ojo), en botones de `movimientos.` (parecían texto suelto), en cifras de `este mes.` / `mes anterior.` (sin verde/granate) y en iconos de flechas de movimientos neutros (sin fondo circular).

### Razonamiento y decisiones de diseño
- **Emparejamiento conservador en `suscripcionCargoDelCiclo`:** inicialmente se probó emparejar cualquier `expense` por importe ±0,02 € y ±4 días, pero el test `3.2` de `pruebas/finanzas.mjs` (`GYM CENTRO` 30 € sin céntimos ni nombre parecido) exige con buen criterio no adivinar gastos normales. Al restringir el fallback a movimientos marcados como **inversión o ahorro** (`t.ahorro || financeProEsInversion(t)`), se resuelve exactamente el caso de aportaciones periódicas a fondos (cuyo concepto bancario casi nunca coincide con el nombre del fondo) sin romper la regla de no adivinar gastos corrientes.
- **Mismo criterio en iOS:** se replicó la misma condición (`JS.verdad(t["ahorro"]) || esInversion(t)`) en `CalculoFinanzas.swift` (`cargoDelCiclo`).
- **Acento único de Bitácora:** `acciones.` usa `--azul-stoic` / `--azul-texto` (el único color de acento del escritorio) al lado del ojo de privacidad; las cifras negativas de `resumen.` usan el mismo granate pastel que `movimientos.` (`#c2455c` en `papel`, `#df7a8e` en `asfalto`) y las positivas `--verde-stoic`.

### Cambios exactos
- **`js/suscripciones.js` y `CalculoFinanzas.swift`:** fallback de `fixed_expense` por importe (±0,02 €) y ±4 días de `renewalDay` cuando existe un movimiento `expense` de inversión o ahorro (`t.ahorro || financeProEsInversion(t)`) ese mes sin `recurringEntryId`.
- **`js/finanzas-pro.js`:** retirados `presupuestos.` y `estadísticas.` del pie de la gráfica y la tarjeta `largo plazo.` de `renderFinancePlanRow()`; añadidas clases de icono `fin-ico-inversion`, `fin-ico-ahorro` y `fin-ico-traspaso` en `renderFinanceProTxRow()`.
- **`js/finanzas-resumen.js`:** aplicadas clases `finance-positive` / `finance-negative` a `.fin-res-cifra` en `finResPanelMes()`.
- **`css/apartados/finanzas.css`:** colores de `.fin-res-cifra`, círculos pastel en `.fin-ico-inversion` (azul), `.fin-ico-ahorro` (verde) y `.fin-ico-traspaso` (gris neutro), alineación y relleno azul suave en `.finance-toolbar-row .vista-btn` (`36px` exactos junto al ojo), y estilo de botón con borde sutil (`border-radius: 10px`) en la cabecera de `movimientos.`.
- **`pruebas/finanzas.mjs`:** nueva prueba unitaria verificando que `suscripcionesPorCobrarMes()` devuelve `21,97 €` con `Cartera Rock` (130 €) ya abonado el 3 de diciembre como `cat_inversion_gasto`.

### Resultados verificados
- `fijos que quedan.` pasa de `151,97 €` a `21,97 €` manteniendo intacto el test `3.2`.
- `acciones.` y el ojo quedan alineados al píxel (`height: 36px`, `gap: 8px`).

---

## 6. Revisión estética en Playwright y pulido integral UX (`fbdc612`, `f0a73ca`, `ab33f29`)

### Problemas detectados en las capturas reales (`papel` y `asfalto`)
1. En `tus activos.`, la tercera columna fija de `72px` en `styles.css` hacía que `-0,63 % (+0,79 %)` se solapase con `1512,48 €`; al ensancharla, los nombres largos (`fondo indexado indie.`, `trade republic (emergencia).`) se truncaban; y las cuentas líquidas mostraban un `%` mensual engañoso (`-87,5 %` tras traspasar 800 € a Trade Republic) que además desalineaba sus saldos respecto a las inversiones y el `total.`.
2. El selector `elegir cuentas.` usaba checkboxes nativos negros que desentonaban con Bitácora y partían etiquetas largas.
3. En `variación mes a mes.`, las filas de meses no tenían respuesta visual al pasar el ratón, por lo que no parecía evidente que fuesen clicables.
4. En `movimientos.`, `nuevo movimiento.` perdió temporalmente el relleno sólido primario por prioridad CSS frente a `.finance-oneoff-btn`, los traspasos no llevaban minúscula con punto (`de Ibercaja a Revolut`), las aportaciones a inversión no mostraban el nombre de la cuenta destino y `ver todos los movimientos.` era texto plano.
5. En escritorio, la barra superior tenía dos filas medio vacías (arriba `acciones.` + ojo; abajo las 4 pestañas).
6. En `todo tu dinero.`, el grupo `conjuntas.` aparecía vacío (`0,00 € / Sin cuentas conjuntas.`) añadiendo ruido visual; y en `planificación.`, `fondo de emergencia.` y `vacaciones.` seguían duplicando `apartado.`.

### Razonamiento y decisiones de diseño
- **Alineación vertical única en «tus activos.»:** pasar todas las filas a 2 columnas (nombre completo a la izquierda; saldo arriba + rentabilidad debajo en inversiones, solo saldo en líquidas) elimina truncamientos, quita el `%` engañoso de cuentas corrientes y alinea el 100 % de los importes con el `total.`. Se sustituye `— (—)` por `sin datos` (respetando la regla de no usar `—`) y se ocultan los triángulos SVG `▼`.
- **Chips seleccionables en «elegir cuentas.»:** botones con `border-radius: 10px` y estado activo en azul suave `--azul-stoic` / `--azul-texto` + botón `listo.` sólido, integrados al 100 % con la estética de Bitácora.
- **Cabecera de una fila en escritorio (`.fin-cab-superior`):** pestañas a la izquierda y `acciones.` + ojo a la derecha en la misma línea (`@media (min-width: 769px)`), ganando ~48 px de espacio útil sin alterar el apilado en móvil.
- **Edición directa desde `apartado.`:** hacer clicables las filas manuales de `apartado.` (`button.fin-cuenta-edit` → `openMonthlyFinanceUpdate()`) permite retirar las tarjetas duplicadas `fondo de emergencia.` y `vacaciones.` de `planificación.`.

### Cambios exactos
- **`js/finanzas-pro.js`:**
  - `renderFinanceProDashboard()`: envuelto en `.fin-cab-superior` (pestañas + toolbar).
  - `renderFinanzasGrafica()`: chips `.fin-graf-sel-chip` y botón `.fin-graf-sel-listo`.
  - `renderFinanceYearlyPctBody()`: clase `.fin-var-mes-btn` (con `.abierto` y `aria-expanded`).
  - `renderFinanceNetworthCard()`: añadida barra de progreso `.fin-obj-barra` hacia el objetivo.
  - `financeProEtiquetaNeutro()` y `renderFinanceProTxRow()`: traspasos en minúscula con punto (`de ibercaja a revolut.`) y nombre real de cuenta destino en aportaciones a inversión cuando consta `invAccountId`.
  - `renderFinancePlanRow()`: retiradas tarjetas `fondo de emergencia.` y `vacaciones.`.
- **`js/finanzas-resumen.js`:** `finResPanelActivos()` con `.fin-res-activo-rent` (2 columnas con `.fin-res-activo-der` y `sin datos`) y `.fin-res-activo-liq` (2 columnas limpias sin `%`).
- **`js/inversion.js`:** ocultar bloque `conjuntas.` en `todo tu dinero.` cuando `conjLista.length === 0`; filas manuales de `apartado.` convertidas en `button.fin-cuenta-edit` clicables.
- **`css/apartados/finanzas.css`:** estilos completos en `papel` y `asfalto` para `.fin-cab-superior`, `.fin-graf-sel-chip`, `.fin-graf-sel-listo`, `.fin-res-activo-rent`, `.fin-res-activo-liq`, contraste `.fin-res-var.sube/.baja`, `.fin-var-mes-btn:hover/.abierto`, `.finance-chart-config-btn` sólido, `.finance-pro-tx-expand-btn`, `.fin-obj-barra` y `button.fin-cuenta-edit`.

### Resultados verificados
- Capturas inspeccionadas en Playwright (`papel` y `asfalto`) en `cuentas.`, `movimientos.`, `resumen.` y modal `variación mes a mes.`: cero solapamientos, nombres enteros, contraste correcto en oscuro y claro, cabecera compacta en una sola fila y `0` errores JS.

---

## Pendientes para Alejandro / Claude Code

1. **Supabase SQL (cuentas conjuntas):** ejecutar entero [`supabase/sql/cuentas_conjuntas.sql`](supabase/sql/cuentas_conjuntas.sql) en una pestaña nueva vacía del SQL Editor de Supabase (sin texto seleccionado) y pulsar **Run**. Hasta entonces la web degrada de forma silenciosa y sin errores.
2. **Guía de la app (`js/bajo-demanda/guia.js`):** no se ha tocado; `node pruebas/comprobar.mjs` recuerda revisar si conviene actualizar la entrada «finanzas» de `GUIA` con las nuevas funciones (fondo de emergencia remunerado, cuentas ilimitadas, cuentas conjuntas, selector de gráfica y resumen fiscal).
