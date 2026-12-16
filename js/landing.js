// ============================================================
//  LANDING v4 (lp10) — helpers y portadas por perfil
// ============================================================
function landingArriba() {
    const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
    scrollTo({ top: 0, behavior: reducido ? 'auto' : 'smooth' });
}

const PORTADAS = {
    estudiantes: {
        titulo: 'tus estudios, <span class="l4-tinta-suave">sin perder el hilo.</span>',
        sub: 'Asignaturas, horario, exámenes y entregas en un solo cuaderno, conectados con tu calendario y tu día.',
        tab: 'estudios'
    },
    profes: {
        titulo: 'tus clases, <span class="l4-tinta-suave">siempre al día.</span>',
        sub: 'El cuadrante de cada grupo, festivos que corren las sesiones solas, cuaderno de notas y deberes junto a tu vida.',
        tab: 'estudios'
    },
    finanzas: {
        titulo: 'tu dinero, <span class="l4-tinta-suave">a la vista.</span>',
        sub: 'Importas el extracto de tu banco sin dar contraseñas: Bitácora ordena tus gastos, cuadra tu saldo y vigila presupuestos.',
        tab: 'finanzas'
    },
    trabajo: {
        titulo: 'tu trabajo y tu vida, <span class="l4-tinta-suave">cada uno en su sitio.</span>',
        sub: 'Tu horario, turnos y citas en una agenda laboral aparte, tu historial ordenado y tu CV en PDF en una página.',
        tab: 'estudios'
    },
};

// ------------------------------------------------------------
//  ACTUALIZACIONES (landing): lo nuevo de Bitácora, apartado a
//  apartado, con su rama y para quién es. Al añadir un apartado o algo
//  grande, se apunta aquí arriba del todo.
// ------------------------------------------------------------
const NOVEDADES = [
    { fecha: '2026-12-16', rama: 'work', nombre: 'tablero de tareas en proyectos', para: 'quien lleva proyectos por pasos o fases.', texto: 'En la pestaña de tareas de un proyecto ya puedes alternar entre lista y tablero de columnas (pendiente, en curso y hecho, o agrupado por fase). Arrastra tarjetas entre columnas en ordenador y móvil; al completarlas se sincronizan también con el planificador.' },
    { fecha: '2026-12-16', rama: 'todos', nombre: 'tarea recurrente a rutina con un toque', para: 'quien usa el planificador y rutinas.', texto: 'Cualquier tarea recurrente tiene ahora «pasar a rutina.»: abre el editor ya relleno con su frecuencia y momento del día, quita la recurrente si quieres y te deja deshacerlo. Además, cada rutina muestra su mejor racha y el porcentaje cumplido este mes.' },
    { fecha: '2026-12-16', rama: 'work', nombre: 'agente de carrera más claro y cv en una página', para: 'quien busca empleo con Bitácora y Claude.', texto: 'Las ofertas muestran arriba un resumen por estado, filtros rápidos, el encaje en la fila y cambio de estado sin abrir la ficha. Al marcar una oferta como enviada puedes añadir un recordatorio al planificador en 7 días, y el CV enfocado para cada oferta se ajusta automáticamente a una sola página.' },
    { fecha: '2026-12-16', rama: 'todos', nombre: 'visor, editor y anotaciones de pdf en documentos', para: 'quien guarda apuntes, contratos o justificantes.', texto: 'Pulsa cualquier PDF en Documentos para abrirlo dentro de Bitácora con miniaturas, zoom y búsqueda de texto. Desde «editar.» puedes reordenar, girar, borrar, extraer o unir páginas, añadir texto y firmar; desde «anotar.» puedes resaltar y dibujar a mano alzada en una capa aparte sin alterar el original.' },
    { fecha: '2026-12-16', rama: 'todos', nombre: 'selector de tema pulido e iconos completos', para: 'quien personaliza su bitácora.', texto: 'El selector de tema muestra mini-páginas reales de cada tema con marca de elegido y explica cómo desbloquear los temas especiales. Todos los apartados de la barra, el menú y el móvil estrenan los iconos sólidos estilo reloj de arena.' },
    { fecha: '2026-12-15', rama: 'todos', nombre: 'ajustes reordenados y selector visual de tema', para: 'quien personaliza su bitácora.', texto: 'Apariencia sube arriba del todo con miniaturas visuales de cada tema. En Ajustes: «claude y chatgpt.» y «solucionador de errores.» pasan a desplegables limpios, «copias semanales.» te deja volver a una semana anterior y ya puedes exportar o corregir cualquier apartado concreto.' },
    { fecha: '2026-12-14', rama: 'todos', nombre: 'finanzas más claras y fondo remunerado', para: 'quien lleva sus ahorros e inversiones.', texto: 'Tu fondo de emergencia ya puede vivir en una cuenta remunerada con seguimiento de intereses y retenciones sin contar como ingreso del mes. Además: cuentas operativas nuevas, selector de cuentas en la gráfica, desglose clicable en variación mes a mes, rentabilidades en «tus activos.» con histórico y resumen fiscal orientativo.' },
    { fecha: '2026-12-14', rama: 'todos', nombre: 'tu ia toca tus presupuestos', para: 'quien planifica el mes con Claude o ChatGPT.', texto: 'Por el conector, tu IA ya puede ver y cambiar la planificación del mes en Finanzas: poner o quitar presupuestos por categoría, cambiar el sueldo o copiar el mes anterior. Se aplica sola y se deshace desde la bandeja; un mes cerrado no lo toca.' },
    { fecha: '2026-12-12', rama: 'todos', nombre: 'apuntar entiende mejor', para: 'quien apunta escribiendo.', texto: 'La primera palabra manda: «tarea…», «evento…», «gasto…», «cumple…», «examen…», «viaje…» o «serie…» deciden el tipo, aunque lleven una falta. Entiende mejor comas, puntos y punto y coma, abreviaturas («mañ», «el vie», «3 dic») y los cumpleaños dichos de cualquier forma, con la edad si la dices. La primera vez explica cómo escribir, y recuerda el tipo que eliges a mano.' },
    { fecha: '2026-12-11', rama: 'todos', nombre: 'un escritorio más limpio', para: 'quien usa Bitácora en el ordenador.', texto: 'Papel pasa a blancos y grises limpios y es el tema de serie. La barra lateral se funde con el contenido: arriba los apartados de cada día y, en «más apartados.», el resto, cada uno con un + para subirlo. Se puede ocultar con el botón de arriba a la izquierda, la portada te saluda y el movimiento es nuevo.' },
    { fecha: '2026-12-10', rama: 'todos', nombre: 'avisos y cumpleaños', para: 'quien quiere acordarse de todo.', texto: 'Nuevo apartado «avisos.» en la web y en el iPhone: todos los cumpleaños por orden de cercanía, con su ficha completa (también sin saber el año), y los avisos automáticos para encender o apagar uno a uno. Tu IA ya puede cambiar y borrar casi cualquier cosa de tu bitácora, y apuntar envíos, coleccionables y comidas.' },
    { fecha: '2026-12-08', rama: 'todos', nombre: 'inversiones en directo', para: 'quien invierte en acciones, fondos o cripto.', texto: 'En Finanzas, cada cuenta de inversión puede llevar sus posiciones (bitcoin, acciones, ETF, fondos) con el precio de mercado al momento, su horizonte, su riesgo y un plan. La pestaña cuentas reúne todo tu dinero, y Claude lo ve entero por el conector.' },
    { fecha: '2026-11-28', rama: 'todos', nombre: 'fecha límite en las tareas', para: 'quien tiene entregas y plazos.', texto: 'Una tarea puede hacerse un día y entregarse otro: en el formulario, «fecha límite» (con hora si quieres). Junto al título sale «entrega vie 5» o «vence hoy», y hoy «vence pronto.» recoge lo que vence en tres días aunque esté planificado más adelante. Los trabajos de Estudios van el día de entrega sin hora, con la entrega como plazo. También en la app del iPhone y por el conector.' },
    { fecha: '2026-11-28', rama: 'todos', nombre: 'rutinas con número y recurrentes más listas', para: 'quien lleva rutinas o tareas que se repiten.', texto: 'Una rutina puede tener un objetivo al día («8 vasos de agua», «20 minutos de lectura»): cada toque suma uno y cuenta como hecha al llegar. Las recurrentes cada N días pueden repetirse desde que las completas, y cualquiera puede quedarse pendiente, una sola, si no la hiciste. También en el iPhone.' },
    { fecha: '2026-11-25', rama: 'todos', nombre: 'gastos que cuadran con el banco', para: 'quien usa Finanzas o la Despensa.', texto: 'La Despensa ya no apunta gastos en Finanzas: «terminar la compra.» y el ticket guardan la compra en su historial, y el gasto real llega con el extracto del banco. Las suscripciones y los gastos fijos tampoco se apuntan solos el día de cargo: cuentan cuando llega su cargo del banco, pendiente o cobrado, o cuando los apuntas a mano. Hasta entonces salen en «próximos cargos.» y en la previsión de fin de mes, sin sumar como gasto.' },
    { fecha: '2026-11-23', rama: 'todos', nombre: 'solucionador de errores', para: 'quien necesita arreglar un error en sus datos.', texto: 'En Ajustes → herramientas, «exportar ocio.» descarga lo que tienes en Ocio, y «aplicar una corrección.» abre un archivo de corrección y enseña cada cambio, antes y después, antes de tocar nada. Solo cambia lo que sigue como estaba (lo que hayas cambiado a mano después se respeta) y la última corrección se puede deshacer. «películas en español.» busca el título con el que se estrenó en España cada película que trajo Letterboxd en inglés (y al importar de Letterboxd lo propone solo).' },
    { fecha: '2026-11-22', rama: 'todos', nombre: 'tareas conectadas', para: 'quien reparte sus tareas entre listas, proyectos y el planificador.', texto: 'Una tarea de las listas de Panorama se lleva a hoy con «→ hoy», y marcarla en el planificador la marca también en su lista (y al revés), como ya pasaba con Proyectos. Las subtareas del planificador llevan el mismo círculo y el contador «2/5», y se escriben en la propia tarea, sin ventanas. En el móvil, las listas tienen debajo de la tarea que tocas lo que en el ordenador hacen Tab y el arrastre. Y vuelve «en este día.»: un botón discreto al final del planificador de hoy con lo que pasó un día como hoy de otros años.' },
    { fecha: '2026-11-20', rama: 'todos', nombre: 'listas en panorama', para: 'quien se organiza desde el ordenador.', texto: 'Debajo de las tarjetas de Panorama, cajas de tareas con subtareas de hasta cuatro niveles. Se escribe como un esquema: Enter añade, Tab y Mayús+Tab cambian de nivel, la flecha pliega una rama y el asa arrastra una tarea a otro sitio o a otra caja. Al marcar una tarea con subtareas te pregunta si las marcas también, y lo que borras se puede deshacer. Cada título puede llevar un subrayado de color suave, y tu IA puede leerlas y cambiarlas por el conector.' },
    { fecha: '2026-11-19', rama: 'todos', nombre: 'importar extractos sin descuadres', para: 'quien importa los extractos del banco.', texto: 'Los cargos pendientes, anulados o rechazados ya no entran como hechos, aunque el banco llame «Status» a la columna. Dos compras distintas del mismo importe ya no se dan por la misma, y un apunte a mano no se va a otra cuenta solo por coincidir los céntimos: si no está claro, salud te propone unirlos. Las recargas de Revolut desde Ibercaja son traspasos aunque el banco las asiente días después. Si el archivo no deja claro el formato de fechas o importes, te lo pregunta. Y cada importación se puede quitar sola, sin tocar nada más.' },
    { fecha: '2026-11-18', rama: 'todos', nombre: 'salud de tus finanzas', para: 'quien usa Finanzas con varias cuentas o ingresos irregulares.', texto: 'Finanzas propone qué movimientos son ahorro, traspasos entre tus cuentas, inversión o devoluciones (que dejan de inflar ingresos y gastos), reúne lo que hay que revisar, avisa de casillas repetidas en el presupuesto, te dice cuántos meses cubre tu fondo y lleva una reserva para los meses flojos. En el iPhone, además, la revisión de la semana, el reparto del día de cobro, el cierre de mes, la última vez que usaste cada suscripción, la ficha de tu fondo y la espera antes de una compra grande.' },
    { fecha: '2026-11-05', rama: 'todos', nombre: 'la barra de apuntar', para: 'quien usa bitácora en el ordenador.', texto: 'Abajo, una barra para escribir lo que quieras apuntar como lo dirías, con un panel encima que enseña en directo lo que se va a crear. También busca («busca: médico esta semana», con palabras parecidas) y responde preguntas sobre tus datos. Espacio te lleva a ella.' },
    { fecha: '2026-11-05', rama: 'home', nombre: 'transporte', para: 'quien coge el bus en Zaragoza.', texto: 'Busca tu parada por su número, la calle o la línea (o las que tienes cerca), guárdala y mira cuántos minutos le quedan a cada bus, en directo. Con tu ubicación, te dice también si llegas andando.' },
    { fecha: '2026-11-04', rama: 'todos', nombre: 'ficha de tus inversiones', para: 'quien invierte cada mes.', texto: 'Cada cuenta de inversión tiene su ficha: el mes que toca (trae lo del mes anterior y lo guardas tú), el histórico con la rentabilidad de cada mes, la media y la acumulada, y cuánto tendrías en 5, 10, 15, 20 y 25 años si mantienes el ritmo, y con 50 € más al mes. Con el conector, Claude puede apuntar el resumen mensual que te manda tu banco de inversión.' },
    { fecha: '2026-11-04', rama: 'todos', nombre: 'resumen de finanzas', para: 'quien usa Finanzas.', texto: 'Finanzas abre con «resumen.»: este mes y el anterior, tu tasa de ahorro, cuándo llegarás a tu objetivo de patrimonio al ritmo que llevas, tus activos con cuánto se mueven, tus suscripciones y cómo acabarás el mes. La gráfica y las cuentas de siempre pasan a «cuentas.».' },
    { fecha: '2026-11-02', rama: 'school', nombre: 'horario en línea de tiempo', para: 'quien estudia.', texto: 'El horario semanal de Estudios es ahora una línea de tiempo por días, con la hora real. Las clases pueden llevar hora de fin y se ven como barras de lo que duran, y ya se pueden editar tocándolas.' },
    { fecha: '2026-11-02', rama: 'home', nombre: 'comparte tu despensa', para: 'quien planifica las comidas con alguien.', texto: 'En Despensa, «compartir.»: un enlace con tu lista de la compra, tus platos de la semana o las dos cosas. Quien lo abre lo mete en su Bitácora con un toque. Y los platos ya se arrastran de un día a otro.' },
    { fecha: '2026-10-30', rama: 'todos', nombre: 'gestor de suscripciones', para: 'quien usa Finanzas.', texto: 'En Finanzas, planificación: da de baja o de alta tus suscripciones sin perder su historial, y te avisa si el banco sigue cobrando una que cancelaste.' },
    { fecha: '2026-10-26', rama: 'todos', nombre: 'panorama más claro y calendario más útil', para: 'todo el mundo.', texto: 'Panorama reúne tu día en «hoy.» y deja las demás tarjetas a tu gusto. Calendario estrena una franja compacta con lo siguiente, las tareas pendientes y accesos para ver el día o apuntar.' },
    { fecha: '2026-10-26', rama: 'todos', nombre: 'tu panorama, a tu manera', para: 'todo el mundo.', texto: 'En Panorama, «editar.»: elige qué tarjetas ves y en qué orden. Hay nuevas para el dinero del mes, las rutinas de hoy, tu próximo viaje y la despensa.' },
    { fecha: '2026-10-25', rama: 'home', nombre: 'planifica lo que comes', para: 'quien hace la compra de la semana.', texto: 'En Despensa, «planificación.»: los platos de cada día (de tus recetas o a mano) y, abajo, todo lo que necesitas comprar esa semana, sin repetir, para pasarlo a la lista con un toque.' },
    { fecha: '2026-10-24', rama: 'todos', nombre: 'una guía para tu ia', para: 'quien quiere sacarle todo el partido.', texto: 'En Ajustes y en la guía: descarga un archivo con todo Bitácora y pásaselo a ChatGPT, Claude o Gemini. Te enseña a hacer cualquier cosa paso a paso y te ayuda si algo no te funciona.' },
    { fecha: '2026-10-24', rama: 'todos', nombre: 'una gráfica de dinero nueva', para: 'quien lleva sus finanzas.', texto: 'Tu patrimonio día a día, con cuánto ha cambiado en el periodo y dónde empezaste. Pasa el dedo para ver cualquier día. Y el historial de tus presupuestos, mes a mes.' },
    { fecha: '2026-10-24', rama: 'todos', nombre: 'enlaces, viajes, panorama y asignaturas, renovados', para: 'todos.', texto: 'Enlaces con buscador y favoritos; Viajes con tu próximo viaje arriba y pestañas; Panorama con tarjetas que enseñan lo que hay dentro; y la ficha de cada asignatura con próximas entregas y tu progreso.' },
    { fecha: '2026-10-23', rama: 'todos', nombre: 'invita a un amigo', para: 'quien quiere compartir bitácora.', texto: 'En Ajustes → cuenta tienes tu código y tu enlace: tu amigo tiene 30 días de prueba en vez de 14 y, cuando entra, los dos desbloqueáis el tema «oliva.».' },
    { fecha: '2026-10-23', rama: 'todos', nombre: 'todas tus tareas en el inicio del móvil', para: 'quien se organiza desde el móvil.', texto: 'El inicio enseña también las tareas sin día, con su «→ hoy». Lo que marcas como hecho se queda a la vista media hora, por si fue sin querer, y luego se va; «ver las hechas.» lo trae de vuelta.' },
    { fecha: '2026-10-23', rama: 'todos', nombre: 'tu mes, en una tarjeta', para: 'quien quiere enseñar su mes.', texto: 'En Panorama → «tu mes.», una imagen vertical con tus planes, viajes, lecturas, tareas y rutinas del mes, lista para stories. Quitas lo que no quieras enseñar antes de guardarla.' },
    { fecha: '2026-10-23', rama: 'todos', nombre: 'ajustes, con buscador', para: 'todos.', texto: 'Ajustes tiene un buscador y un índice arriba, y los grupos están más ordenados. Desde Ayuda puedes poner (o quitar) la semana de ejemplo.' },
    { fecha: '2026-10-23', rama: 'todos', nombre: 'una semana de ejemplo para empezar', para: 'quien acaba de llegar.', texto: 'Al crear la cuenta puedes verla con una semana inventada (una cena, un viaje, unos gastos, un examen) para ver desde el primer minuto cómo se conecta todo. «empezar con lo mío.» borra solo el ejemplo.' },
    { fecha: '2026-10-23', rama: 'todos', nombre: 'menos bandeja', para: 'quien usa bitácora con Claude o ChatGPT.', texto: 'Las tareas, los exámenes y trabajos, las notas, los viajes, las suscripciones y casi todo lo que le pidas a la IA se aplica solo, con deshacer en la bandeja. Solo esperan tu visto bueno el dinero y los borrados.' },
    { fecha: '2026-10-23', rama: 'todos', nombre: 'en qué se va, más claro', para: 'quien lleva sus cuentas desde el móvil.', texto: 'El reparto del gasto del mes va en una tira y una lista sobrias, con porcentajes, y puedes dejar fuera los gastos de viaje para ver tu mes normal.' },
    { fecha: '2026-10-22', rama: 'school', nombre: 'test con amigos', para: 'estudiantes y opositores.', texto: 'En Estudios → repaso → test, crea un test tipo test con tu temario (pídeselo a una IA o por el conector), practícalo a solas o compártelo con tus amigos: cada uno lo juega una vez, contra el reloj y con el teclado, y gana quien más puntos saca.' },
    { fecha: '2026-10-22', rama: 'school', nombre: 'estudios, en una sola página', para: 'quien estudia.', texto: 'Asignaturas, repaso (antes Estudiar) y carrera (antes Universidad) pasan a ser pestañas del mismo apartado.' },
    { fecha: '2026-10-22', rama: 'todos', nombre: 'el conector llega a más sitios', para: 'quien usa bitácora con Claude o ChatGPT.', texto: 'Ahora también puede organizar tus proyectos (crear, mover, quitar, fases), los hitos y el progreso de tus objetivos, tu horario y citas del trabajo y, si das clase, el cuadrante de profesorado. Todo se puede deshacer desde la bandeja.' },
    { fecha: '2026-10-19', rama: 'todos', nombre: 'bitácora sin conexión', para: 'quien la usa en el metro, en el avión o en la puerta de un concierto.', texto: 'Se abre aunque no haya red, con la copia guardada en el dispositivo. Lo que apuntes sin conexión se sube solo cuando vuelva.' },
    { fecha: '2026-10-18', rama: 'todos', nombre: 'quedadas, invitaciones y listas con un enlace', para: 'quien organiza planes con gente que no usa bitácora.', texto: 'Propón fechas y que cada uno marque cuándo puede, invita a un evento y mira quién viene, comparte una lista que todos tachan o enseña el plan de un viaje. Lo abren desde WhatsApp sin cuenta ni app.' },
    { fecha: '2026-10-18', rama: 'todos', nombre: 'siri y tu correo apuntan por ti', para: 'quien apunta sobre la marcha.', texto: '«Oye Siri, apunta en Bitácora» y dicta lo que sea. Y una dirección propia: reenvía la reserva de un vuelo, un hotel, unas entradas o un pedido y se apunta sola.' },
    { fecha: '2026-10-18', rama: 'todos', nombre: 'lo que bitácora sabe sola', para: 'todo el mundo.', texto: 'Festivos de tu ciudad y qué día cogerte para hacer puente, la hora más barata de la luz, los partidos de tus equipos, los estrenos de tus series, la ficha del destino de cada viaje y tu día de un vistazo.' },
    { fecha: '2026-10-18', rama: 'todos', nombre: 'bitácora te echa una mano', para: 'todo el mundo.', texto: 'El domingo, tu semana en un aviso. El buscador responde preguntas («¿cuánto gasté en gasolina en septiembre?»), Finanzas te dice si te puedes permitir algo, avisa suave al acercarte a un presupuesto y detecta suscripciones en el banco, y una semana antes de cada cumpleaños tienes la tarea de pensar el regalo.' },
    { fecha: '2026-10-18', rama: 'todos', nombre: 'traspasos solos entre tus cuentas', para: 'quien reparte el sueldo entre varias cuentas.', texto: 'Al importar, la transferencia que sale de una cuenta y entra en otra tuya queda como traspaso, sin contar como ingreso ni gasto. Y lo apuntado a mano ya no se duplica con el cargo del banco.' },
    { fecha: '2026-10-18', rama: 'todos', nombre: 'finanzas más completas en el móvil', para: 'quien lleva sus cuentas desde el móvil.', texto: 'El ritmo del mes frente al anterior, en qué se va el dinero y los próximos cargos. La semana del inicio pasa como un carrusel, las pestañas cambian con animación y los iconos de categorías son nuevos.' },
    { fecha: '2026-10-18', rama: 'todos', nombre: 'semanas con el dedo y apuntar ocio', para: 'quien usa bitácora en el móvil.', texto: 'En el inicio del móvil, desliza la semana para ir a la siguiente o a la anterior (en la vista de mes, cambia de mes). Apuntar entiende «serie …», «peli …», «libro …» y «evento …», el horario de Estudios se ve por días y la app se pone al día sola al volver a ella.' },
    { fecha: '2026-10-18', rama: 'todos', nombre: 'importar el excel del banco', para: 'quien lleva sus cuentas en finanzas.', texto: 'El extracto de Ibercaja, Santander y otros bancos se importa tal cual lo descargas en Excel, también desde el móvil, aunque traiga arriba los datos de la cuenta.' },
    { fecha: '2026-10-17', rama: 'todos', nombre: 'apuntar, más listo', para: 'quien apunta al vuelo.', texto: 'Varias cosas en una frase, y cada una a su sitio: exámenes y entregas en su asignatura, cumpleaños, lo que se repite, clases, viajes, gastos con su categoría y lo que falta en casa.' },
    { fecha: '2026-10-17', rama: 'home', nombre: 'recetas', para: 'quien cocina y hace la compra.', texto: 'Tus recetas con sus ingredientes y lo que te cuestan según tus tickets; con un toque, lo que falte pasa a la lista de la compra.' },
    { fecha: '2026-10-17', rama: 'todos', nombre: 'tema pizarra', para: 'quien quiere un tono frío y sereno.', texto: 'Un cuarto tema: gris azulado de pizarra con tinta azul marino. Se elige en Ajustes o en el menú del móvil.' },
    { fecha: '2026-10-17', rama: 'home', nombre: 'despensa', para: 'quien quiere saber lo que gasta en el súper.', texto: 'Pásale el ticket a Claude o ChatGPT y Bitácora guarda cada precio y su tienda, separa lo que estaba en la lista de lo que añadiste allí y aprende dónde te sale más barato.' },
    { fecha: '2026-10-16', rama: 'todos', nombre: 'tu calendario en otras apps', para: 'quien usa Google o el Calendario del iPhone.', texto: 'Suscríbete a Bitácora desde tu calendario de siempre: eventos, cumpleaños y viajes, al día solos.' },
    { fecha: '2026-10-16', rama: 'work', nombre: 'proyectos', para: 'quien tiene algo entre manos.', texto: 'Cada proyecto con su siguiente paso a la vista, la colina para saber dónde está, tareas por fases que van al planificador y un diario.' },
    { fecha: '2026-10-16', rama: 'todos', nombre: 'nueva versión móvil', para: 'todos.', texto: 'Barra de pestañas, tu semana y tu día como un horario, y el tamaño de letra a tu gusto.' },
    { fecha: '2026-10-16', rama: 'todos', nombre: 'calendarios', para: 'todos.', texto: 'Trae tu calendario de Google, Apple u Outlook, o el de tu equipo o tu universidad, con un archivo o un enlace.' },
    { fecha: '2026-10-15', rama: 'school', nombre: 'estudiar', para: 'estudiantes y opositores.', texto: 'Pomodoro, el día dividido en temas, el temario por asignaturas y tarjetas de repaso espaciado al estilo Anki.' },
    { fecha: '2026-10-15', rama: 'home', nombre: 'compra', para: 'quien hace la compra.', texto: 'Listas que se ordenan solas por secciones del súper, con lo de siempre a un toque y el gasto directo a Finanzas.' },
    { fecha: '2026-10-15', rama: 'todos', nombre: 'rutinas', para: 'todos.', texto: 'Los hábitos pasan a ser rutinas: por momentos del día, con pasos y a tu ritmo.' },
    { fecha: '2026-10-15', rama: 'todos', nombre: 'portadas en ocio', para: 'quien lee, ve series o juega.', texto: 'Libros, películas, series y juegos con su portada, encontrada sola.' },
    { fecha: '2026-10-09', rama: 'school', nombre: 'profesorado', para: 'docentes.', texto: 'El cuadrante del curso con todas tus clases, cuaderno de notas, deberes y lo que no das en su día, a pendientes.' },
    { fecha: '2026-10-09', rama: 'work', nombre: 'agenda laboral', para: 'quien trabaja con horario o citas.', texto: 'Tu horario y tus citas de trabajo, aparte y, si quieres, dentro de tu calendario.' },
    { fecha: '2026-10-07', rama: 'school', nombre: 'universidad', para: 'universitarios.', texto: 'Tu carrera por cuatrimestres: créditos, media, fechas de exámenes y la nota que necesitas para aprobar.' },
    { fecha: '2026-10-07', rama: 'work', nombre: 'crear mi cv', para: 'quien busca trabajo.', texto: 'Un asistente por pasos que convierte tu historial de Empleo en un CV en PDF, limpio y de una página.' },
    { fecha: '2026-10-07', rama: 'todos', nombre: 'social', para: 'quien comparte planes.', texto: 'Gastos compartidos al estilo Tricount, eventos con amigos y vuestras recomendaciones.' },
    { fecha: '2026-10-07', rama: 'home', nombre: 'envíos', para: 'quien compra por internet.', texto: 'Tus pedidos y por dónde van, actualizados solos.' },
    { fecha: '2026-10-06', rama: 'mind', nombre: 'conexiones', para: 'quien quiere un segundo cerebro.', texto: 'Cómo se relacionan tus viajes, personas, lugares, etiquetas y notas.' },
    { fecha: '2026-10-06', rama: 'todos', nombre: 'método', para: 'quien persigue un objetivo.', texto: 'Objetivos con el método Harada, un paso kaizen y revisión semanal.' },
    { fecha: '2026-10-06', rama: 'todos', nombre: 'documentos', para: 'todos.', texto: 'Garantías, contratos, seguros y el DNI con su caducidad: Bitácora te avisa a tiempo.' },
    { fecha: '2026-10-06', rama: 'todos', nombre: 'bitácora en el móvil', para: 'todos.', texto: 'Una app propia en la pantalla de inicio, rápida y pensada para el dedo.' },
    { fecha: '2026-10-05', rama: 'todos', nombre: 'avisos', para: 'todos.', texto: 'El resumen de la mañana y un aviso antes de cada evento, en el móvil.' },
    { fecha: '2026-10-03', rama: 'todos', nombre: 'claude y chatgpt', para: 'quien usa IA.', texto: 'Conecta tu Bitácora y pídele cosas hablando: apuntar, consultar, planificar.' },
    { fecha: '2026-10-01', rama: 'todos', nombre: 'entradas con qr', para: 'quien va a conciertos, cine o partidos.', texto: 'Guarda la entrada de un evento y enséñala sin conexión.' },
    { fecha: '2026-09-30', rama: 'todos', nombre: 'patrones', para: 'todos.', texto: 'Panorama encuentra relaciones entre tus apartados: cómo duermes, gastas o rindes según el día.' },
    { fecha: '2026-09-21', rama: 'todos', nombre: 'finanzas', para: 'todos.', texto: 'Importa el extracto del banco, cuadra con tu saldo real y sabe a qué ritmo gastas.' },
    { fecha: '2026-09-17', rama: 'todos', nombre: 'viajes', para: 'quien viaja.', texto: 'Cada viaje con reservas, lugares, itinerario, mapa, documentos y lo que gastaste.' },
    { fecha: '2026-07-28', rama: 'todos', nombre: 'bitácora', para: 'todos.', texto: 'El comienzo: calendario, planificador, eventos, ocio y notas, en un solo sitio.' },
];

// Se pintan las primeras y el resto al pedirlas: pintar todo el histórico de una vez hacía lenta la apertura.
function novedadesFilas(desde, hasta) {
    const mes = f => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
    let ultimoMes = desde ? mes(NOVEDADES[desde - 1].fecha) : '';
    return NOVEDADES.slice(desde, hasta).map(n => {
        const m = mes(n.fecha);
        const cab = m !== ultimoMes ? `<div class="novedades-mes">${m}.</div>` : '';
        ultimoMes = m;
        return `${cab}<article class="novedad">
            <div class="novedad-cab"><span class="novedad-nuevo">nuevo en bitácora.</span><span class="novedad-rama">bitácora<b>#${n.rama}</b></span></div>
            <h3>${n.nombre.toUpperCase()}.</h3>
            <p>${n.texto}</p>
            <div class="novedad-para">para ${n.para}</div>
        </article>`;
    }).join('');
}
function openNovedades() {
    showModal(`<div class="modal-title">actualizaciones.<button class="modal-close" aria-label="cerrar" onclick="closeModal()"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg></button></div>
        <p class="finance-modal-note" style="margin-top:0">Todo lo que ha ido llegando a Bitácora, lo último primero.</p>
        <div class="novedades">${novedadesFilas(0, 12)}</div>
        ${NOVEDADES.length > 12 ? '<button class="l4-btn-sec novedades-mas" onclick="novedadesMas(this)">ver anteriores.</button>' : ''}`);
}
function novedadesMas(btn) {
    const caja = btn.previousElementSibling;
    const n = caja.querySelectorAll('.novedad').length;
    caja.insertAdjacentHTML('beforeend', novedadesFilas(n, n + 20));
    if (n + 20 >= NOVEDADES.length) btn.remove();
}

// ============================================================
//  PORTADA v4 (lp10): archivador editorial de 5 pilares,
//  apuntar en directo, menú vivo, Lenis y GSAP ScrollTrigger.
// ============================================================
(function () {
    if (!document.body.classList.contains('lp4')) return;
    const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const q = new URLSearchParams(location.search);

    if (q.has('portada')) {
        const entrar = document.getElementById('l3-top-entrar');
        if (entrar) entrar.textContent = 'volver a mi bitácora.';
    }

    // 1. Archivador de 5 pilares (sin apilamientos ni solapamientos)
    const solapas = [...document.querySelectorAll('#l4-solapas .l4-solapa')];
    const hojasBox = document.getElementById('l4-hojas');
    const paneles = [...document.querySelectorAll('#l4-hojas .l4-hoja')];
    let tabActivo = 'apunta';

    function abrirTab(id, animar) {
        if (!hojasBox || id === tabActivo) return;
        const nuevo = paneles.find(p => p.dataset.panel === id);
        if (!nuevo) return;
        tabActivo = id;
        hojasBox.dataset.activo = id;
        solapas.forEach(b => {
            const on = b.dataset.tab === id;
            b.classList.toggle('on', on);
            b.setAttribute('aria-selected', String(on));
        });
        paneles.forEach(p => {
            const on = p.dataset.panel === id;
            p.hidden = !on;
            p.classList.toggle('on', on);
        });
        if (animar && !reducido) {
            nuevo.animate(
                [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }],
                { duration: 280, easing: 'cubic-bezier(.22, 1, .36, 1)' }
            );
        }
    }

    solapas.forEach((b, idx) => {
        b.addEventListener('click', () => abrirTab(b.dataset.tab, true));
        b.addEventListener('keydown', e => {
            if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
            e.preventDefault();
            const next = (idx + (e.key === 'ArrowRight' ? 1 : -1) + solapas.length) % solapas.length;
            abrirTab(solapas[next].dataset.tab, true);
            solapas[next].focus();
        });
    });

    // Portada por perfil (?perfil=estudiantes|profes|finanzas|trabajo)
    const perfil = q.get('perfil');
    if (perfil && PORTADAS[perfil]) {
        const p = PORTADAS[perfil];
        const h1 = document.getElementById('l4-titulo');
        const sub = document.querySelector('.l4-hero-sub');
        if (h1) h1.innerHTML = p.titulo;
        if (sub) sub.textContent = p.sub;
        if (p.tab) abrirTab(p.tab, false);
    }

    // 2. Intérprete real de «apunta.» en directo (js/apuntar.js)
    const campo = document.getElementById('l3-frase');
    const lista = document.getElementById('l3-piezas');
    const DESTINO_TAB = {
        evento: 'hoy', tarea: 'hoy', recurrente: 'hoy', cumple: 'hoy',
        gasto: 'finanzas', ingreso: 'finanzas',
        examen: 'estudios', trabajo: 'estudios', clase: 'estudios',
        compra: 'apunta', nota: 'apunta', viaje: 'hoy'
    };
    const NOMBRE_DEST = {
        evento: 'hoy.', tarea: 'hoy.', recurrente: 'rutinas.', cumple: 'hoy.',
        gasto: 'finanzas.', ingreso: 'finanzas.',
        examen: 'estudios.', trabajo: 'estudios.', clase: 'estudios.',
        compra: 'despensa.', nota: 'notas.', viaje: 'viajes.'
    };
    const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

    let interprete = null;
    function cargarInterprete() {
        if (interprete) return interprete;
        const hoy = () => {
            const d = new Date();
            return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        };
        const falta = {
            apartadoVisible: () => true,
            currentPlannerDayKey: hoy,
            todayISO: hoy,
            isoLocal: d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'),
            stripAccents: s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, ''),
            categories: [], entries: [], studies: { subjects: [] },
            financePro: { categories: [], accounts: {} }
        };
        Object.keys(falta).forEach(k => { if (!(k in window)) window[k] = falta[k]; });
        const build = document.querySelector('meta[name="bitacora-build"]')?.content || 'lp10';
        interprete = new Promise((ok, mal) => {
            const s = document.createElement('script');
            s.src = 'js/apuntar.js?v=' + encodeURIComponent(build);
            s.onload = () => (typeof apuntarTrocear === 'function' ? ok() : mal());
            s.onerror = mal;
            document.head.appendChild(s);
        });
        return interprete;
    }

    function cuandoDe(r) {
        const partes = [];
        if (r.fecha && r.fechaDicha) {
            const d = new Date(r.fecha + 'T12:00:00');
            const dias = Math.round((d - new Date(new Date().toDateString())) / 864e5);
            partes.push(dias >= 0 && dias < 7 ? DIAS[d.getDay()] : d.getDate() + ' de ' + MESES[d.getMonth()]);
        }
        if (r.hora) partes.push(r.hora);
        if (r.importe) partes.push(r.importe.toFixed(2).replace('.', ',') + ' €');
        return partes.join(', ') || 'hoy';
    }

    function volarPunto(li, tabId) {
        if (reducido || !tabId) return;
        const destino = document.querySelector(`#l4-solapas .l4-solapa[data-tab="${tabId}"]`);
        const origen = li.querySelector('.l4-p-dot');
        if (!destino || !origen || !li.offsetParent) return;
        const a = origen.getBoundingClientRect(), b = destino.getBoundingClientRect();
        if (b.bottom < 0 || a.top > innerHeight) return;
        const p = document.createElement('span');
        p.className = 'l4-volando';
        p.style.left = a.left + 'px';
        p.style.top = a.top + 'px';
        document.body.appendChild(p);
        const dx = b.left + b.width / 2 - a.left - 4;
        const dy = b.top + b.height / 2 - a.top - 4;
        p.animate([
            { transform: 'translate(0,0) scale(1)' },
            { transform: `translate(${dx * .5}px, ${dy * .5 - 36}px) scale(1.35)`, offset: .55 },
            { transform: `translate(${dx}px, ${dy}px) scale(.65)`, opacity: .85 }
        ], { duration: 540, easing: 'cubic-bezier(.4, 0, .2, 1)' }).onfinish = () => {
            p.remove();
            destino.classList.remove('pulso');
            void destino.offsetWidth;
            destino.classList.add('pulso');
        };
    }

    let tanda = 0;
    function pintarPiezas(piezas, volar) {
        if (!lista) return;
        const mia = ++tanda;
        lista.innerHTML = '';
        piezas.forEach(([tipo, titulo, cuando], i) => {
            const li = document.createElement('li');
            li.className = 'l4-pieza';
            li.innerHTML = '<span class="l4-p-dot"></span><span class="l4-p-txt"><b></b>, <span class="l4-p-c"></span></span><span class="l4-p-dest">va a <em></em></span>';
            li.querySelector('b').textContent = titulo;
            li.querySelector('.l4-p-c').textContent = cuando;
            li.querySelector('em').textContent = NOMBRE_DEST[tipo] || 'hoy.';
            lista.appendChild(li);
            setTimeout(() => {
                if (mia !== tanda) return;
                li.classList.add('visto');
                if (volar) setTimeout(() => { if (mia === tanda) volarPunto(li, DESTINO_TAB[tipo]); }, 240);
            }, reducido ? 0 : 60 + i * 90);
        });
    }

    async function interpretar(frase) {
        try {
            await cargarInterprete();
            return apuntarTrocear(frase).slice(0, 4).map(t => {
                const r = interpretarApunte(t);
                let tipo = 'tarea';
                try { tipo = apuntarTipo(r); } catch (_) { }
                return [tipo, r.titulo || t, cuandoDe(r)];
            });
        } catch (_) {
            return [['tarea', frase.slice(0, 60), 'hoy']];
        }
    }

    window.l3Apuntar = async function (e) {
        if (e) e.preventDefault();
        if (!campo) return;
        const frase = campo.value.trim();
        if (!frase) { campo.focus(); return; }
        pintarPiezas(await interpretar(frase), true);
    };

    let debounceTimer = 0;
    campo?.addEventListener('input', () => {
        clearTimeout(debounceTimer);
        const frase = campo.value.trim();
        if (!frase) return;
        debounceTimer = setTimeout(async () => {
            pintarPiezas(await interpretar(frase), false);
        }, 260);
    });
    campo?.addEventListener('focus', () => { cargarInterprete().catch(() => { }); }, { once: true });

    document.querySelectorAll('.l4-ej').forEach(btn => {
        btn.addEventListener('click', async () => {
            if (!campo) return;
            campo.value = btn.dataset.frase || '';
            pintarPiezas(await interpretar(campo.value), true);
        });
    });

    // 3. El día: hoy / mañana
    window.l3Dia = function (d) {
        const plan = document.getElementById('l3-plan');
        if (!plan) return;
        plan.dataset.dia = d;
        const f = document.getElementById('l3-plan-fecha');
        const c = document.getElementById('l3-plan-cuenta');
        if (f) f.textContent = d === 'hoy' ? 'hoy, martes.' : 'mañana, miércoles.';
        if (c) c.textContent = d === 'hoy' ? '2 de 3 hechas.' : '0 de 3 hechas.';
        document.querySelectorAll('.l4-dia-tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.d === d)));
        if (!reducido) {
            plan.animate([{ opacity: .45, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.22, 1, .36, 1)' });
        }
    };

    // 4. Interruptores de apartados + menú lateral en vivo
    const mvLista = document.getElementById('l4-mv-lista');
    const mvCuenta = document.getElementById('l4-mv-cuenta');
    function actualizarMenuVivo() {
        if (!mvLista || !mvCuenta) return;
        const visibles = mvLista.querySelectorAll('li:not([hidden])').length;
        mvCuenta.textContent = visibles + ' apartados';
    }
    document.querySelectorAll('.l4-banda').forEach(b => {
        const sw = b.querySelector('.l4-int');
        const mod = b.dataset.mod;
        b.addEventListener('click', () => {
            const on = !b.classList.contains('on');
            b.classList.toggle('on', on);
            sw?.setAttribute('aria-checked', String(on));
            const li = mvLista?.querySelector(`li[data-mod="${mod}"]`);
            if (li) {
                li.hidden = !on;
                if (on && !reducido) li.animate([{ opacity: 0, transform: 'translateX(-8px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.22, 1, .36, 1)' });
            }
            actualizarMenuVivo();
        });
    });

    // 5. Capturas reales de escritorio
    const ventana = document.getElementById('l4-ventana');
    document.querySelector('.l4-pant-tabs')?.addEventListener('click', e => {
        const b = e.target.closest('button[data-pant]');
        if (!b || !ventana) return;
        b.parentElement.querySelectorAll('button').forEach(x => {
            const on = x === b;
            x.classList.toggle('on', on);
            x.setAttribute('aria-selected', String(on));
        });
        ventana.querySelectorAll('img').forEach(img => img.classList.toggle('on', img.dataset.pant === b.dataset.pant));
    });

    // 6. Tu IA (4 pasos clicables)
    const IA_FRASES = [
        'primero, se lo pides a tu ia.',
        'llega a tu bitácora sola.',
        'lo de tu dinero, lo validas tú.',
        'y queda en su sitio.'
    ];
    let iaPaso = 0;
    window.l3Ia = function (n) {
        if (n === iaPaso) return;
        iaPaso = n;
        const frag = document.getElementById('l3-ia-frag');
        const h = document.getElementById('l4-ia-t');
        if (frag) frag.dataset.paso = String(n);
        if (h) {
            h.textContent = IA_FRASES[n];
            if (!reducido) h.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.22, 1, .36, 1)' });
        }
        document.querySelectorAll('.l4-ia-pasos button').forEach((b, i) => {
            const on = i === n;
            b.classList.toggle('on', on);
            b.setAttribute('aria-selected', String(on));
        });
    };

    // 7. Cierre: guarda el correo para /app/?alta
    window.l3Alta = function (e) {
        e.preventDefault();
        const c = document.getElementById('l3-correo')?.value.trim();
        try { if (c) sessionStorage.setItem('bitacora-alta-correo', c); } catch (_) { }
        goToSignup();
    };

    // 8. Preguntas frecuentes: solo una abierta
    document.querySelectorAll('#l4-acordeon details').forEach(d => {
        d.addEventListener('toggle', () => {
            if (!d.open) return;
            document.querySelectorAll('#l4-acordeon details[open]').forEach(o => { if (o !== d) o.open = false; });
        });
    });

    // 9. Barra superior con borde al bajar
    const topbar = document.getElementById('l4-top');
    addEventListener('scroll', () => {
        topbar?.classList.toggle('con-borde', scrollY > 12);
    }, { passive: true });

    // 10. Scroll suave (Lenis) + Animaciones editoriales (GSAP ScrollTrigger)
    if (!reducido) {
        if (typeof window.Lenis === 'function') {
            const lenis = new window.Lenis({ duration: 1.05, easing: t => Math.min(1, 1.001 - Math.pow(2, -10 * t)), smoothWheel: true });
            if (window.gsap && window.ScrollTrigger) {
                lenis.on('scroll', window.ScrollTrigger.update);
                window.gsap.ticker.add(time => lenis.raf(time * 1000));
                window.gsap.ticker.lagSmoothing(0);
            } else {
                const raf = t => { lenis.raf(t); requestAnimationFrame(raf); };
                requestAnimationFrame(raf);
            }
        }
        if (window.gsap && window.ScrollTrigger) {
            window.gsap.registerPlugin(window.ScrollTrigger);
            window.gsap.from('.l4-hero-izq, .l4-hero-der', { y: 18, opacity: 0, duration: .65, stagger: .08, ease: 'power3.out', clearProps: 'transform,opacity' });
            document.querySelectorAll('.l4-revela').forEach(el => {
                window.gsap.from(el, {
                    y: 22, opacity: 0, duration: .65, ease: 'power3.out', clearProps: 'transform,opacity',
                    scrollTrigger: { trigger: el, start: 'top 88%', once: true }
                });
            });
            const wm = document.querySelectorAll('.l4-wordmark span');
            if (wm.length) {
                window.gsap.from(wm, {
                    yPercent: 105, opacity: 0, duration: .65, stagger: .035, ease: 'power3.out', clearProps: 'transform,opacity',
                    scrollTrigger: { trigger: '.l4-wordmark', start: 'top 92%', once: true }
                });
            }
        }
    }
})();
