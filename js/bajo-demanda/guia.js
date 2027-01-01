// ============================================================
//  GUÍA DE BITÁCORA — modal completo (Ajustes, botón "?" y
//  buscador). Una sección por apartado: para qué sirve, cómo se usa
//  paso a paso, qué hace cada botón, trucos y lo que cambia en el
//  móvil. El contenido vive en GUIA; al cambiar un apartado, se
//  actualiza aquí su sección y se rehace la guía pública (/guia/)
//  con «node scripts/paginas.mjs».
// ============================================================
const GUIA_GRUPOS = [
    { id: 'empezar', titulo: 'empezar.' },
    { id: 'general', titulo: 'general.' },
    { id: 'desarrollo', titulo: 'desarrollo.' },
    { id: 'otros', titulo: 'otros.' },
    { id: 'sistema', titulo: 'sistema.' },
];

// Un botón tal y como se ve en la app.
const guiaBoton = t => `<span class="guia-boton">${t}</span>`;

const GUIA = [
    {
        id: 'bienvenida', grupo: 'empezar', titulo: 'bienvenida.',
        lema: 'Tu vida entera en un solo sitio, sin ruido.',
        intro: 'Bitácora reúne lo que normalmente está repartido en decenas de apps: calendario, tareas del día, rutinas, notas, finanzas, estudios, trabajo, viajes, ocio, coleccionables y más. Todo se guarda solo en la nube y se sincroniza entre tus dispositivos. También funciona sin conexión: lo que apuntes se sube al volver la red.',
        pasos: [
            'El menú de la izquierda agrupa los apartados en <b>general.</b> (tu día a día), <b>desarrollo.</b> (lo que construyes: dinero, estudios, trabajo, objetivos), <b>otros.</b> (ocio, viajes, colecciones, amigos) y <b>sistema.</b> (bandeja, sugerencias, ajustes).',
            'Pulsa cualquier apartado para entrar. El primero, <b>calendario</b>, es tu calendario.',
            'No hay botón de guardar: cada cambio se guarda al momento.',
            'Al crear la cuenta, <b>cuéntame tu semana.</b>: escribe lo que tienes estos días como lo dirías y se coloca en su sitio. Ves lo que se va a apuntar antes de aceptarlo, y puedes saltártelo.',
            'Si usas Bitácora en varios dispositivos a la vez, se combinan los cambios de todos sin pisarse.',
            'Si en la bienvenida elegiste ver una <b>semana de ejemplo</b> (una cena con Marta, un viaje a Lisboa, unos gastos y un examen inventados), abajo verás una franja con <b>empezar con lo mío.</b>: borra solo el ejemplo y deja lo que hayas apuntado tú.',
        ],
        trucos: [
            'Cuatro temas en Ajustes: <b>asfalto</b> (oscuro), <b>papel</b> (claro), <b>teja</b> (piedra cálida con naranja) y <b>pizarra</b> (gris azulado con tinta azul marino).',
            'Si no sabes dónde está algo, pulsa <b>Enter</b> y escríbelo: el buscador te lleva directo.',
        ],
    },
    {
        id: 'moverse', grupo: 'empezar', titulo: 'moverse rápido.',
        lema: 'Llega a cualquier sitio sin tocar el ratón.',
        intro: 'Además del menú, Bitácora tiene un buscador universal y atajos de teclado pensados para ir de un apartado a otro en segundos.',
        botones: [
            [guiaBoton('Enter'), 'Abre «¿dónde quieres ir?»: escribe el nombre de un apartado, una pestaña (por ejemplo «películas» o «horario semanal») o una entrada, y salta a ella.'],
            [guiaBoton('buscar en todo.'), 'En el móvil, arriba del menú: busca en tus eventos, tareas, notas, movimientos, enlaces y apartados, y responde a preguntas sobre tus datos.'],
            [guiaBoton('más apartados.'), 'En las cuentas nuevas el menú empieza corto. Ahí está el resto: con el + lo subes a tu menú, y «ver siempre el menú entero.» lo enseña todo.'],
            [guiaBoton('usar la versión clásica.'), 'En el navegador del teléfono ves la misma versión que en la app instalada. Al final del menú puedes volver a la clásica; se recuerda en ese teléfono.'],
            [guiaBoton('Espacio'), 'Abre Apuntar: escribe como hablas («cena con Marta el viernes a las 9») y Bitácora lo coloca donde toca.'],
            [guiaBoton('Esc'), 'Cierra lo que esté abierto. Si no hay nada abierto, pregunta si quieres cerrar sesión.'],
            [guiaBoton('Ctrl + ↑ / ↓'), 'Pasa al apartado anterior o siguiente del menú.'],
            [guiaBoton('?'), 'Arriba a la derecha: ayuda corta con los atajos y lo que es cada apartado, y acceso a esta guía.'],
            [guiaBoton('/año, /tema, /backup, /exportar'), 'Comandos del buscador: escribe «/» para verlos. Abren tu esfuerzo del año, cambian el tema, hacen una copia o exportan tus datos.'],
            [guiaBoton('preguntas'), 'El buscador también responde con tus datos: «¿cuándo fue la última vez que fui al dentista?», «¿cuánto gasté en gasolina en septiembre?», «¿cuándo es el cumple de Ana?», «¿cuántas veces fui al cine este año?», «¿puedo permitirme 300 €?». La respuesta sale arriba; tocándola vas al día o al apartado.'],
        ],
        trucos: ['Haz clic derecho sobre un apartado de la barra lateral para subirlo o llevarlo a «más apartados.».', 'El botón de arriba a la izquierda oculta la barra; para traerla, el mismo botón queda flotando en la esquina.'],
    },
    {
        id: 'crear', grupo: 'empezar', titulo: 'crear cosas.',
        lema: 'Un solo gesto para apuntar cualquier cosa.',
        intro: 'Casi todo en Bitácora es una «entrada»: un evento, un libro, un viaje, un objetivo, un cumpleaños, un documento... Se crean todas igual.',
        pasos: [
            'Lo más rápido, en el ordenador: la <b>barra de abajo</b> (o la tecla <b>Espacio</b>, que te lleva a ella). Escribe como hablas y, mientras escribes, el panel de encima enseña lo que se va a apuntar: un evento, una tarea, un gasto... Si algo no es lo que querías, cambia su tipo ahí mismo; intro lo apunta y «deshacer.» lo quita. En el móvil, el <b>+</b> de la barra de abajo.',
            'La misma barra busca: empieza por <b>busca:</b> («busca: médico esta semana», «busca: gastos de gasolina en octubre») y salen tus eventos, tareas, cumpleaños, exámenes, movimientos y notas que cuadran, también por palabras parecidas (médico encuentra el dentista o el fisio). Con flechas eliges y con intro lo abres. Y si preguntas («¿cuánto gasté en comida este mes?»), responde con tus datos.',
            'Para elegir tú el tipo, pulsa <b>+ añadir.</b> (arriba). Elige el tipo: escribe sus primeras letras («ev» para evento, «li» para libro...) y pulsa Enter.',
            'En Android, con Bitácora instalada, también puedes <b>compartir</b> un texto o un enlace desde otra app: se abre apuntar. con ello escrito y tú decides si se apunta.',
            'Rellena el formulario. Los campos cambian según el tipo: un evento pide fecha, hora, lugar y aviso; un libro, autor y valoración.',
            'Pulsa <b>Guardar</b>. Aparecerá en su apartado y, si tiene fecha, en el calendario.',
        ],
        botones: [
            [guiaBoton('rayo'), 'Captura rápida. En Empleo late suavemente para recordarte que también sirve allí.'],
            [guiaBoton('+ Añadir'), 'Lo mismo que el rayo, desde la cabecera.'],
            [guiaBoton('campana'), 'Tus avisos dentro de la app: lo de hoy, lo que espera algo de ti y lo que te mandan tus amigos. El número son los que no has visto.'],
        ],
        trucos: ['Pulsar un día del calendario y luego «+ añadir.» crea la entrada con esa fecha ya puesta.', 'Dentro de cualquier nota o descripción, escribe [[ y el nombre de otra entrada para enlazarlas.'],
    },
    {
        id: 'movil', grupo: 'empezar', titulo: 'versión móvil.',
        lema: 'Bitácora como app en tu iPhone o Android.',
        intro: 'Si añades Bitácora a la pantalla de inicio, se abre como una app con su propia versión móvil: una portada con tu semana y tu día como horario, una barra abajo para moverte y una página por apartado, pensada para consultar y apuntar con el pulgar.',
        pasos: [
            'iPhone: abre appbitacora.es en Safari → botón Compartir → <b>Añadir a pantalla de inicio</b>. En Android o en el ordenador: Ajustes → <b>instalar bitácora.</b>',
            'Ábrela desde el icono. Arriba verás la fecha en grande y el tiempo de tu ciudad.',
            'Debajo, tu <b>semana</b>: toca un día para verlo; las flechas pasan de semana y <b>mes.</b> despliega el mes entero en bolitas (en color, los días con algo). <b>volver a hoy.</b> te devuelve.',
            'El día sale como un <b>horario</b>: lo que no tiene hora arriba y lo demás en una línea de tiempo, con una marca de «ahora» entre lo hecho y lo que viene. Marca las tareas sin salir de la portada; el <b>+</b> añade algo a ese día.',
            'Más abajo, las teselas: tareas y rutinas de hoy, gasto del mes, próximo examen, bandeja ia, pedidos y próximo viaje. Tócalas para ir a cada apartado.',
            'El <b>+</b> naranja abre <b>apuntar.</b>: escribe como hablas («gimnasio mañana a las 19», «dentista el jueves a las 5 y el viernes cena con Marta en La Pepita», «examen de estadística el 20», «entregar el trabajo de psicología el 25», «cumple de Ana el 3 de mayo», «gimnasio todos los lunes a las 19», «clase de inglés los martes y jueves a las 18», «viaje a Lisboa del 3 al 7 de noviembre», «gasté 30 en gasolina en efectivo», «se ha acabado el aceite», «nota: …»). La primera palabra manda: si empiezas por el tipo («tarea …», «evento …», «gasto …», «ingreso …», «compra …», «cumple …», «examen …», «entrega …», «clase …», «viaje …», «recurrente …», «serie …», «peli …», «libro …», «juego …»), ese es, aunque lo escribas con alguna falta o con dos puntos detrás; «tareas: a, b, c» hace varias del mismo tipo. Los cumpleaños se entienden de muchas formas («Marta cumple el 3», «el 8 cumple mi madre», «Marta cumple 30 años el 15 de mayo»). Separa varias cosas con punto, punto y coma o en otra línea; una coma con solo la fecha («dentista, mañana a las 5») va con lo de antes. Si cambias a mano el tipo de algo corto, se acuerda la próxima vez. «cómo escribir.» enseña estas pistas. Lo que tiene hora y no empieza por un verbo («peluquería mañana a las 10»), o es con alguien («café con Marta a las 6»), va como evento. Puedes escribir varias cosas en una frase: cada una sale por separado con lo que va a crear antes de guardarla, y con un toque le cambias el tipo, y si no entiende nada te avisa. Abajo, <b>lo último que apuntaste</b>: <b>deshacer.</b> lo borra y <b>cambiar.</b> te lo deja escrito para elegir otro tipo. Debajo, accesos grandes a cada formulario.',
            'La <b>barra de abajo</b>: inicio, planificador, el <b>+</b> para apuntar cualquier cosa, el último apartado que visitaste (para ir y volver) y el menú con todo. Tocar la pestaña en la que ya estás sube arriba del todo.',
        ],
        botones: [
            [guiaBoton('‹ inicio.'), 'Arriba a la izquierda en cualquier apartado: vuelve a la portada.'],
            [guiaBoton('temas, letra.'), 'Al final del menú, los círculos cambian el tema y «letra.» el tamaño del texto en el móvil.'],
        ],
        trucos: ['Planificador, Finanzas, Estudios, Rutinas, Eventos, Notas y Viajes tienen página propia en el móvil; el resto usa la de escritorio adaptada, con los mismos botones en píldora.', 'En el inicio, arrastra la semana con el dedo: las semanas pasan como un carrusel y encajan al soltar. Finanzas en el móvil enseña también el ritmo del mes frente al anterior, el presupuesto del mes con cada categoría y los próximos cargos.', 'En Ocio, libros y películas salen en lista; en Profesorado, el cuadrante se desliza de lado y las tarjetas de las clases también.', 'Sin conexión también se abre: enseña la copia guardada en el dispositivo (agenda, tareas, finanzas, las entradas con QR...). Lo que apuntes sin red se guarda en el móvil y se sube solo al volver la conexión, sin pisar lo que hayas cambiado en otro dispositivo. El tiempo, la luz, los partidos, Social y los avisos necesitan red.'],
    },
    {
        id: 'claude', grupo: 'empezar', titulo: 'claude y chatgpt.',
        lema: 'Habla con tu Bitácora.',
        intro: 'Puedes conectar Bitácora a Claude o a ChatGPT para preguntarle por tu agenda, tus gastos o cualquier apartado, y pedirle que apunte cosas por ti: un evento a partir de una entrada, un gasto a partir de un ticket, un viaje a partir de los correos de reserva...',
        pasos: [
            'Ajustes → claude y chatgpt. → <b>+ enlace para Claude</b> (o ChatGPT). Copia el enlace: es tu llave personal, solo se enseña una vez.',
            'En claude.ai: Ajustes → Conectores → Añadir conector personalizado, nómbralo «Bitácora» y pega el enlace.',
            'En un chat, activa Bitácora en el menú de herramientas y pregunta, por ejemplo: «¿qué tengo esta semana?».',
        ],
        botones: [
            [guiaBoton('se aplica solo'), 'Casi todo: eventos, tareas, exámenes y trabajos, el horario, notas, rutinas y el registro del día, tareas recurrentes, viajes, suscripciones, objetivos, deseos, enlaces, cumpleaños, documentos, Ocio, tarjetas y tests, la compra, proyectos, agenda laboral y profesorado. Todo se puede deshacer desde la bandeja.'],
            [guiaBoton('ideas para pedirle'), '«Hazme tarjetas de estos apuntes» (con un PDF o una foto), «pasa los ingredientes de esta receta a la compra», «apunta este ticket en Bitácora» (con la foto), «añade estas tareas al proyecto de la web», «¿qué hora es y qué me queda hoy?». Sabe la fecha y la hora de Madrid.'],
            [guiaBoton('pasa por la bandeja ia'), 'Esperan a que los valides en <b>bandeja ia.</b> el dinero (gastos e ingresos que apunta, correcciones y extractos), las inversiones y todo lo que quite algo, también de dentro de un viaje, un proyecto, un objetivo o una lista. Lo demás se aplica solo.'],
            [guiaBoton('revocar'), 'En Ajustes puedes revocar un enlace si lo pierdes o ya no lo usas.'],
            [guiaBoton('renovar un año'), 'Cada enlace dura un año. En el último mes te avisamos en Panorama y en la bandeja; al renovarlo sigue siendo el mismo y no hay que volver a pegarlo en Claude ni en ChatGPT.'],
            [guiaBoton('+ enlace de solo lectura'), 'Para que una IA pueda consultar tu Bitácora (también tus finanzas) sin poder apuntar, cambiar ni borrar nada.'],
        ],
        trucos: ['Todo lo que hace Claude queda en el historial de la bandeja ia, con opción de deshacer.', 'Si añadimos funciones nuevas al conector, abre un chat nuevo para que Claude las vea.', 'Para ahorrar uso, desactiva el conector en los chats que no son de Bitácora.'],
    },
    {
        id: 'avisos', grupo: 'empezar', titulo: 'notificaciones.',
        lema: 'Que Bitácora te avise, sin que tengas que abrirla.',
        intro: 'Bitácora puede mandarte notificaciones al móvil o al ordenador, aunque esté cerrada.',
        pasos: [
            'Ajustes → notificaciones. → activa el interruptor y acepta el permiso. En iPhone tiene que estar instalada como app (ver «versión móvil»).',
            'Cada mañana a las 9:00 te llega lo que toca ese día: exámenes, documentos que caducan, cumpleaños, cargos que no han llegado al banco... (como mucho tres, y nunca dos veces lo mismo).',
            'Una hora antes de cada evento con hora te llega su aviso, o cuando tú elijas en el evento.',
        ],
        botones: [
            [guiaBoton('avisos automáticos. → elegir.'), 'Enciende o apaga cada tipo de aviso: eventos, estudios, documentos, cumpleaños, cargos vigilados, reembolsos, ritmo de gasto y bandeja.'],
            [guiaBoton('silenciar.'), 'En la ficha de un evento: quita el aviso solo de ese evento. También en su formulario, en «Avisos», donde puedes elegir varios.'],
            [guiaBoton('campana'), 'Dentro de la app, la campana reúne lo de hoy y mañana (eventos, exámenes y cumpleaños), lo pendiente (la bandeja, cobros que llegan, documentos que caducan) y lo que te comparten. El número son los que no has visto; con la x se quita uno. En el móvil están en el apartado avisos.'],
            [guiaBoton('ver.'), 'Con Bitácora abierta, cuando llega la hora de avisar de un evento sale una tarjeta arriba. Se va sola al empezar.'],
        ],
    },
    {
        id: 'servicios', grupo: 'empezar', titulo: 'lo que sabe sola.',
        lema: 'Cosas que Bitácora averigua sin que apuntes nada.',
        intro: 'Con decirle dónde vives (y, si quieres, tus equipos), Bitácora rellena sola festivos, puentes, el precio de la luz, partidos, estrenos y el tiempo de tus viajes. Todo sale de fuentes públicas y se guarda en tu dispositivo.',
        pasos: [
            'Ajustes → lo que bitácora sabe sola. → <b>festivos y puentes.</b> → busca tu ciudad. Salen los festivos nacionales y los de tu comunidad; los locales los añades tú una vez.',
            'En la misma tarjeta: <b>tus equipos.</b> (busca y añade), <b>estrenos de tus series.</b> y <b>la luz más barata.</b>',
            'Pulsa <b>tu día.</b> en Panorama (o el aviso del día en el calendario) para ver la ficha de hoy.',
        ],
        botones: [
            [guiaBoton('festivos y puentes'), 'Los festivos salen marcados en el calendario y en el inicio del móvil. Si un festivo cae en martes o jueves, Bitácora te dice qué día cogerte y cuántos días libres te salen.'],
            [guiaBoton('la luz más barata'), 'En el planificador, el precio de cada hora (PVPC, península) y la franja más barata. Las tareas con lavadora, horno, lavavajillas, secadora o cargar el coche te dicen si es buena hora. Desde las 21:00 enseña ya el día siguiente.'],
            [guiaBoton('tus equipos'), 'Sus partidos de liga, copa y Europa entran solos en el calendario con hora y estadio. Al abrir uno: <b>apuntar en mi calendario.</b> lo convierte en evento tuyo (con su aviso) y <b>no me interesa este.</b> lo oculta.'],
            [guiaBoton('estrenos de tus series'), 'Las temporadas nuevas de las series que tienes en Ocio, y cada episodio de las que estás viendo.'],
            [guiaBoton('destino'), 'En cada viaje, la pestaña <b>Destino</b>: el tiempo de esos días (o el del año pasado, si aún queda lejos), la hora allí, la moneda con conversor, los festivos del país, los enchufes y el teléfono de urgencias.'],
            [guiaBoton('tu día'), 'La ficha de un día: tiempo, luz, lo que tienes, festivo y lo que hiciste ese día hace un año.'],
        ],
        trucos: ['Puedes cambiar de ciudad cuando quieras: los festivos se recalculan al momento.', 'Si un partido o un estreno no te interesa, ocúltalo y no vuelve a salir.'],
    },
    {
        id: 'atajos', grupo: 'empezar', titulo: 'siri y tu correo.',
        lema: 'Apunta sin abrir la app.',
        intro: 'Dos puertas para meter cosas en Bitácora desde fuera: dictándoselas a Siri o reenviando un correo.',
        pasos: [
            'Ajustes → siri y tu correo. → <b>conectar.</b> en Siri: copia el enlace y sigue los cuatro pasos para crear el atajo «Apunta en Bitácora» en la app Atajos.',
            'Luego di «Oye Siri, apunta en Bitácora» y dicta, por ejemplo, «dentista el martes a las 10» o «25 euros de gasolina».',
            'En <b>tu correo.</b> → <b>crear dirección.</b>: guárdala como contacto y reenvíale la confirmación de un vuelo, un hotel, unas entradas o un pedido.',
        ],
        botones: [
            [guiaBoton('siri'), 'Lo dictado pasa por el mismo intérprete que el + de apuntar: tarea, evento, gasto, compra, cumpleaños... Siri te lee lo que ha apuntado y puedes deshacerlo en «lo que has apuntado.».'],
            [guiaBoton('tu correo'), 'Vuelos, trenes y autobuses entran como evento a la hora de salida; hoteles, con la entrada y la salida; entradas y restaurantes, con su sitio; los pedidos, en Envíos. Cualquier otro correo queda como tarea pendiente.'],
            [guiaBoton('cámbialo'), 'Si pierdes el enlace o la dirección, o alguien que no debe la conoce, crea una nueva: la anterior deja de funcionar.'],
        ],
        trucos: ['Estos enlaces solo sirven para apuntar: no dejan leer nada de tu Bitácora.', 'Lo que entra así queda en el historial de la bandeja ia, con deshacer.'],
    },
    {
        id: 'home', grupo: 'general', titulo: 'calendario.',
        lema: 'Tu calendario de toda la vida.',
        intro: 'La primera pantalla: el saludo con cuántas cosas te quedan, el calendario de siempre con todo lo que tiene fecha (eventos, viajes, cumpleaños, exámenes y suscripciones) y, abajo, el mar: tu día de hoy, con una ola por cada cosa con hora.',
        botones: [
            [guiaBoton('Día, Semana, Mes'), 'Cambia la vista. En el mes, cada punto bajo un día es una cosa ese día. Si miras otra fecha, a la derecha sale «hoy.» para volver.'],
            [guiaBoton('ver títulos en el mes.'), 'En el «···», en pantallas anchas: cambia los puntos por los títulos.'],
            [guiaBoton('calendarios suscritos.'), 'En el «···» (en el móvil, desde «importar calendario.» en Eventos): pega la dirección de un .ics y se ve en tu calendario con su nombre y su color, y se actualiza solo. Es solo para leer: no avisa ni se mezcla con tus eventos. Puedes ocultarlo, quitarlo o copiar un evento a los tuyos.'],
            [guiaBoton('ver tareas.'), 'En el «···» junto a día, semana y mes. Enseña las tareas del planificador que ya tienen día, con un círculo para marcarlas; púlsalas para abrirlas. Apagado de serie. En la app del móvil ya salen siempre en el inicio.'],
            [guiaBoton('el mar.'), 'Cada cosa de hoy con hora es una ola a su hora, y el sol va por la hora que es (de noche, la luna). Pulsa el punto de una tarea para marcarla, que se queda hueco; pulsa el nombre para abrirla. Si no caben todos los nombres, el resto sale al pasar el ratón. En el móvil va detrás de la barra de abajo y enseña las horas.'],
            [guiaBoton('los colores.'), 'El punto dice de qué parte de tu vida es cada cosa: azul, tu día; verde, tu casa; ámbar, lo que construyes (estudios, trabajo, proyectos); coral, tu gente y tu tiempo.'],
            [guiaBoton('‹ ›'), 'Mes, semana o día anterior y siguiente.'],
            [guiaBoton('●'), 'El círculo abre tu <b>esfuerzo.</b>: el año en bolitas, más intensas cuanto más te esforzaste, con la media de cada mes. Debajo, «¿cómo fue hoy?» para puntuarlo del 1 (flojo) al 5 (a tope); toca cualquier día pasado para puntuar ese.'],
            [guiaBoton('tiempo'), 'La temperatura de tu ciudad. Sin ciudad elegida pone «tu ciudad.» (en el móvil, una nube): púlsalo para elegirla. Tócala para ver la previsión de los próximos días y cambiar de ciudad.'],
            [guiaBoton('tu foto'), 'Junto al título (y junto a «bitácora.» en el móvil). Ábrela para cambiar tu foto, tu nombre visible y una frase sobre ti, que ven tus amigos. Toda foto pasa sola a blanco y negro con grano.'],
        ],
        trucos: ['Tu horario y tus citas de trabajo salen aquí si en Empleo tienes encendido «en el calendario principal.».'],
        pasos: ['Pulsa un día para ver lo que hay y añadir algo con esa fecha.', 'Pulsa una entrada para abrir su ficha (ver, editar o borrar).'],
    },
    {
        id: 'resumen', grupo: 'general', titulo: 'panorama.',
        lema: 'Todo lo importante, de un vistazo.',
        intro: 'Un resumen transversal con «a tener en cuenta.» y «hoy.» siempre arriba. Debajo eliges y ordenas las tarjetas secundarias: tareas, entregas, próximamente, esta semana, rutinas, dinero y revisión semanal.',
        botones: [
            [guiaBoton('editar.'), 'Elige qué tarjetas secundarias ves y en qué orden. Tu mes, próximo viaje y despensa están disponibles sin activarse de inicio. «restaurar para mi perfil.» recupera la selección recomendada.'],
            [guiaBoton('a tener en cuenta.'), 'Avisos del día: cargos que no han llegado, semanas cargadas, cosas por revisar.'],
            [guiaBoton('hoy. tareas. esta semana. próximamente.'), 'Lo de hoy, tus tareas, la semana y lo que viene.'],
            [guiaBoton('tu mes.'), 'Una tarjeta vertical con tu mes (planes, viajes, lo que terminaste de leer o ver, tareas hechas, días con rutinas, exámenes aprobados) para guardarla o subirla a stories. Antes, toca lo que no quieras enseñar y desaparece; el dinero va apagado salvo que lo enciendas.'],
            [guiaBoton('el año entero, en un pdf.'), 'Al final de «tu mes.», y como tarjeta de Panorama de diciembre a febrero (el resto del año la añades con «editar.»): el anuario, un PDF en tamaño cuartilla con tus planes mes a mes, viajes, lo que leíste y viste, rutinas, estudios y tus días del 1 al 5. Antes eliges qué entra, grupo a grupo y cosa a cosa; el dinero y las notas empiezan apagados. Con tres viajes, libros, películas, series o juegos o más, lleva una carta náutica: cada uno es una isla con la forma que sale de su título. Se hace en tu dispositivo.'],
            [guiaBoton('revisión semanal.'), 'Repaso guiado de la semana.'],
            [guiaBoton('listas. + nueva lista.'), 'Debajo de las tarjetas, cajas de tareas con subtareas (hasta cuatro niveles) para organizarte en el ordenador. Escribe abajo y pulsa Enter para añadir; dentro de una tarea, Enter crea la siguiente, Tab la mete dentro de la de arriba y Mayús+Tab la saca. El «+» que sale al pasar el ratón por una tarea le añade una subtarea. «→ hoy» la lleva al planificador de hoy; marcarla allí la marca también en la lista, y al revés. El círculo la marca; si tiene subtareas sin hacer, te pregunta si las marcas también, y el «2/5» dice cuántas van. La flecha pliega una rama; el asa de la izquierda la arrastra (arriba o abajo de otra tarea, o en su centro para meterla dentro, también a otra caja). En «···», el color del título (un subrayado suave), ocultar las hechas, plegar todo, mover la caja o eliminarla. Lo que borras se puede deshacer unos segundos. Tu IA también puede leerlas y cambiarlas por el conector. En el móvil, toca una tarea: debajo salen meter, sacar, subir, bajar, + subtarea, → hoy y borrar.'],
            [guiaBoton('estadísticas. patrones.'), 'Tus cifras, tu estancia en Bitácora y patrones de gasto y rutinas.'],
            [guiaBoton('bandeja ia.'), 'Solo aparece cuando hay algo pendiente de revisar. Las copias están en Ajustes.'],
        ],
    },
    {
        id: 'planificador', grupo: 'general', titulo: 'planificador.',
        lema: 'Tres días, de un vistazo.',
        intro: 'Hoy, mañana y pasado mañana a la vez (en el móvil, en pestañas), con las horas que te quedan libres. Cada día empieza a las 4:00 de la mañana; lo que no marcas como hecho pasa al día siguiente con «de otro día», para que no se pierda.',
        botones: [
            [guiaBoton('+'), 'Junto al nombre de cada día: añade una tarea a ese día.'],
            [guiaBoton('dos horas libres'), 'Los huecos entre lo que tiene hora. Pulsa uno para añadir algo justo ahí. Una cosa sin duración cuenta como una hora.'],
            [guiaBoton('sin hora.'), 'En el formulario de la tarea: la tarea va al final del día, sin hora fija.'],
            [guiaBoton('alta. media. baja.'), 'La prioridad de la tarea: le da color (rojo, ámbar o azul) y ordena las que no tienen hora.'],
            [guiaBoton('fecha límite'), 'En el formulario de la tarea (también en las sin día): el plazo de entrega, con hora si quieres, aparte del día en que la haces. Junto al título sale «entrega vie 5» o «vence hoy», en naranja si vence hoy o ya venció. Hoy, «vence pronto.» enseña lo planificado otro día que vence en los próximos tres días. Al apuntar, «entregar el informe antes del viernes» la deja sin día y con el viernes de fecha límite.'],
            [guiaBoton('pendientes sin día. → + añadir.'), 'Abajo, cosas sin día ni hora. Arrástralas con el ratón a un hueco (cogen su hora) o a cualquier parte de un día (sin hora), o púlsalas y elige el día. Las que marcas hechas se esconden; <b>mostrar completadas.</b> las enseña otra vez.'],
            [guiaBoton('recurrentes.'), 'Arriba, para crear y cambiar lo que se repite. Lo que toca hoy sale al final de hoy, con dos flechas delante.'],
            [guiaBoton('en este día, 3 recuerdos.'), 'Al final, si hay algo: abre lo que pasó un día como hoy de otros años (eventos, viajes, notas) y te lleva a cada cosa.'],
            [guiaBoton('cuánto dura'), 'En el formulario de la tarea, si quieres: 15 minutos, una hora... Sale junto al título y sirve para «lo que cabe.».'],
            [guiaBoton('··· → lo que cabe.'), 'Los huecos libres del día entre lo que tiene hora y si las tareas sin hora caben en ellos. Solo informa: no coloca ni mueve nada.'],
            [guiaBoton('··· → modo una cosa.'), 'Una tarea a pantalla completa y nada más. Se sale con «salir.», con Escape o con atrás.'],
            [guiaBoton('··· → cierre tranquilo.'), 'Repasa lo que quedó sin hacer y decide cosa por cosa: dejarla, a mañana o sin día. Nada se mueve hasta «aplicar.», y se puede deshacer. Solo si lo abres.'],
            [guiaBoton('··· → semana de mínimos.'), 'Para una semana difícil: eliges qué se queda y el resto se aparta hasta el día que digas. Las rutinas apartadas no rompen su racha y todo vuelve solo.'],
            [guiaBoton('··· → hoy en papel.'), 'Hoy, mañana o la semana en una hoja A4 con cuadritos para marcar a boli. Se imprime o se guarda como PDF desde el navegador.'],
            [guiaBoton('+ subtarea'), 'Aparece al pasar el ratón por una tarea: abre un campo en la propia tarea para dividirla en pasos (Enter añade y deja el campo para la siguiente, Escape lo cierra). Junto al título, «2/5» dice cuántas van.'],
        ],
        trucos: ['Pulsa una tarea para editarla; el círculo solo la marca.', 'El menú «···» de arriba junta lo que se usa de vez en cuando; nada de eso se abre solo.', 'Los trabajos de Estudios aparecen solos aquí el día de su entrega.', 'Al completar una tarea queda constancia en el calendario.'],
    },
    {
        id: 'compra', grupo: 'general', titulo: 'despensa.',
        lema: 'La lista de la compra, en el orden del súper, y lo que te cuesta.',
        intro: 'Listas de la compra que se ordenan solas por secciones (frutas y verduras, carne y pescado, lácteos, pasta y conservas, limpieza...), como se recorre la tienda. Es un apartado opcional de la rama #home: actívalo en Ajustes → apartados.',
        pasos: ['Escribe lo que falta según te acuerdes: «2 leche, pan, tomates 1,20 €». La cantidad y el precio se entienden solos.', 'En el súper, toca el círculo de cada cosa al echarla al carro: baja a «en el carro.».', 'Al acabar, <b>terminar la compra.</b> la limpia y la guarda en el historial. El gasto llega a Finanzas con el extracto del banco.'],
        botones: [
            [guiaBoton('lo de siempre.'), 'Arriba, junto a listas.: lo que más veces has comprado, de más a menos, para añadirlo a la lista con un toque. Aprende de cada compra terminada y de cada ticket; <b>quitar.</b> borra lo que ya no compras.'],
            [guiaBoton('listas.'), 'Una lista por sitio o por súper: casa, el piso, Mercadona... Se cambia de una a otra arriba.'],
            [guiaBoton('nombre de un producto'), 'Cambia el nombre, la cantidad o el precio por unidad, o quítalo. El precio se recuerda para la próxima vez.'],
            [guiaBoton('terminar la compra.'), 'Saca de la lista lo del carro y la guarda en el historial con su tienda. No apunta nada en Finanzas: el gasto real llega con el extracto del banco.'],
            [guiaBoton('el ticket'), 'Pásale la foto a Claude o ChatGPT con el conector: «apunta este ticket en Bitácora». Se une a la compra de ese día con el precio de cada cosa: lo que estaba en la lista, lo que añadiste en la tienda y lo que se quedó sin comprar. Lo comprado sale de la lista. No toca Finanzas: el cargo llega con el extracto. Si compras en varias tiendas, un ticket por tienda.'],
            [guiaBoton('historial.'), 'Arriba, de un vistazo: lo gastado este mes, <b>tu cesta habitual</b> (lo que más compras y lo que te cuesta en cada tienda, y cuál sale más barata en lo que tienen en común) y un aviso si algo ha subido un 10 % o más. Debajo, tus compras con su tienda y su total.'],
            [guiaBoton('tus productos.'), 'Todo lo que ha salido en tus tickets, cada producto con su tienda y lo último que pagaste; entre paréntesis, cuánto ha cambiado desde la primera vez. Se busca por nombre y se ordena por precio, por tienda o por lo que más ha cambiado.'],
            [guiaBoton('≈ precio'), 'En la lista, lo que te costó la última vez según tus tickets (de esa tienda si la lista se llama como ella), y el total estimado arriba.'],
            [guiaBoton('sección'), 'Al abrir un producto puedes cambiarlo de sección; Bitácora lo recuerda. Los tickets también le enseñan dónde va cada cosa.'],
            [guiaBoton('lo que ya tienes ese día'), 'En planificación., encima de los platos de cada día: un plan por la noche, una comida fuera, una clase o un turno que acaba tarde, un viaje o un examen al día siguiente. Sale de tu calendario, tu horario y tu agenda laboral. Solo informa: no propone qué comer.'],
            [guiaBoton('planificación.'), 'La semana de lunes a domingo: en cada día, sus platos (desayuno, comida, merienda o cena), de tus recetas o escritos a mano con sus ingredientes. Abajo, «lo que necesitas esta semana.» junta todos los ingredientes sin repetir (con qué días y cuánto) y marca lo que ya está en la lista; un botón pasa a la lista lo que falte, con el plato para el que es. Con las flechas cambias de semana y «repetir la semana pasada.» copia sus platos. Para cambiar un plato de día, arrástralo por los puntitos de su izquierda hasta otro día, o ábrelo y cambia el día.'],
            [guiaBoton('compartir.'), 'Crea un enlace con la lista de la compra, la planificación o las dos, para tu pareja o tus amigos. Lo ven sin cuenta ni app y, si usan Bitácora, «añadir a mi bitácora.» lo mete en su Despensa (eligen a qué lista va y no se repiten los platos que ya tengan). Si usan la app instalada en el móvil, pegan el enlace en Despensa, compartir. Es una foto del momento: lo que cambies después se envía con «actualizar con lo último.», en Social.'],
            [guiaBoton('cocinar.'), 'En una receta con pasos: primero los ingredientes para ir sacándolos, luego cada paso en letra grande y con la pantalla encendida. Si el paso dice «10 minutos», sale un botón para avisarte. Deja Bitácora a la vista: con el móvil bloqueado el aviso no suena.'],
            [guiaBoton('sacar del congelador la noche antes'), 'Al poner un plato en la planificación, escribe qué hay que sacar y te lo apunta en el planificador la noche anterior. Si mueves el plato de día, la tarea va detrás.'],
            [guiaBoton('recetas.'), 'Tus recetas con sus ingredientes (uno por línea, con su cantidad), raciones, pasos y notas. Al escribirlos te sugiere lo que ya compras. Cada una dice lo que te cuesta según tus tickets y por ración, y <b>a la lista.</b> pasa lo que falte a la lista de la compra, marcado con la receta. También puedes decirle a Claude «guarda esta receta en Bitácora» con una foto o un enlace.'],
        ],
    },
    {
        id: 'habitos', grupo: 'general', titulo: 'rutinas.',
        lema: 'Lo que haces para estar bien, a tu ritmo.',
        intro: 'Antes se llamaba Hábitos. Sirve igual si las rutinas son el centro de tu día como si solo quieres probar con una. Sin puntos ni medallas: una semana de bolitas y tu racha, mejor racha y porcentaje del mes en texto normal.',
        pasos: ['Si es la primera vez, toca una de las <b>ideas para empezar.</b> o escribe la tuya con <b>+ rutina.</b> Empieza por una sola.', 'Marca el círculo grande cuando la hagas. Si tiene pasos, puedes ir marcando cada paso y el círculo se va llenando.', 'Tócale el nombre para ajustarla: momento del día, cada cuánto y sus pasos.'],
        botones: [
            [guiaBoton('+ rutina.'), 'Qué, cuándo más o menos (mañana, tarde, noche o cuando sea), cada cuánto (todos los días, algunos días o x veces por semana) y, si quieres, sus pasos.'],
            [guiaBoton('círculo'), 'Hecha hoy. En las rutinas con pasos se va rellenando según marcas los pasos.'],
            [guiaBoton('con un número.'), 'En «cómo se marca», para rutinas con un objetivo al día («8 vasos de agua», «20 minutos de lectura»): cada toque en el círculo suma uno y se va llenando; mantenlo pulsado (o toca «3 de 8.») para corregir o poner el valor. Cuenta como hecha al llegar, y la racha y las bolitas lo respetan.'],
            [guiaBoton('bolitas de la semana'), 'Los últimos 7 días. Toca cualquiera para marcar o desmarcar ese día, por si se te olvidó apuntarlo. Las de borde punteado son días en los que no toca.'],
            [guiaBoton('ideas para empezar.'), 'Rutinas sencillas que se añaden con un toque. Salen mientras tengas pocas.'],
            [guiaBoton('hoy no toca. en pausa.'), 'Las rutinas de otros días de la semana y las que has pausado (conservan su historial).'],
        ],
        trucos: ['El día de las rutinas acaba a las 4:00, como el del planificador: si marcas una a la 1 de la madrugada, cuenta para el día anterior.', 'Los días en que no toca una rutina no rompen la racha; en las de x veces por semana, la racha se cuenta en semanas cumplidas.', 'Las rutinas que vienen de un objetivo (desde su mandala o su paso kaizen) indican para qué objetivo son.'],
    },
    {
        id: 'notas', grupo: 'general', titulo: 'notas.',
        lema: 'Una página por día, como un diario.',
        intro: 'Texto libre, una nota por día, con título opcional. Y notas sueltas, sin fecha, para lo que no es de un día.',
        botones: [
            [guiaBoton('escribir la de hoy.'), 'Abre la nota de hoy (o la crea).'],
            [guiaBoton('+ nota suelta.'), 'Una nota sin día: medidas, ideas, listas. Se puede editar siempre.'],
            [guiaBoton('cerrar con llave.'), 'En una nota suelta: la cierra hasta una fecha, o hasta que apruebes un examen, acabe un viaje o completes un objetivo. Puedes abrirla antes si lo confirmas. No es un cifrado ni lleva contraseña: solo se aparta de la vista, y el texto sigue en tus datos y en tu copia de seguridad. En el iPhone, crea la nota como suelta y pulsa su candado.'],
            [guiaBoton('tira de bolitas'), 'Los días del mes en los que escribiste.'],
            [guiaBoton('buscar en tus notas...'), 'Aparece a partir de siete notas; busca en títulos y contenido.'],
        ],
        trucos: ['Escribe [[ y el nombre de una entrada para enlazarla; aparecerá también en Conexiones.'],
    },
    {
        id: 'eventos', grupo: 'desarrollo', titulo: 'eventos.',
        lema: 'Planes con fecha, hora y lugar.',
        intro: 'Conciertos, citas, partidos, quedadas, médicos, vuelos... cada evento con su tipo e icono.',
        botones: [
            [guiaBoton('tus equipos.'), 'Los próximos partidos de los equipos que sigues (Ajustes, «lo que bitácora sabe sola.»). Tócalo para apuntarlo como evento tuyo o para ocultarlo; con «elegir.» añades o quitas equipos.'],
            [guiaBoton('filtro.'), 'Muestra solo un tipo: social, teatro, cine, concierto, estudios, trabajo, salud, hogar, viajes, otro o deportes (con fútbol, baloncesto, F1 y MotoGP).'],
            [guiaBoton('buscar...'), 'Por título o lugar.'],
            [guiaBoton('importar calendario.'), 'Trae otro calendario: sube el archivo .ics que exportan Google, Apple u Outlook, o pega su enlace (en Google Calendar, «Dirección secreta en formato iCal»; también los calendarios de equipos, ligas o la universidad). Antes de importar te enseña cuántos eventos hay y eliges si solo de hoy en adelante o todo; las repeticiones se desdoblan para los próximos 12 meses y no se duplica nada si lo vuelves a importar. Para cualquier otro formato (una captura, un PDF), copia las instrucciones para una IA y pega lo que te devuelva. También está en Ajustes → tus datos.'],
            [guiaBoton('ver los pasados.'), 'Los que ya pasaron.'],
            [guiaBoton('Avisos'), 'En el formulario: elige uno o varios, desde a la hora hasta una semana antes. Sin tocar nada, una hora antes; sin ninguno, no avisa.'],
            [guiaBoton('Hasta'), 'La hora a la que termina, si la sabes. Si es de madrugada, cuenta como el día siguiente.'],
            [guiaBoton('Se repite'), 'Cada día, cada semana (con los días que elijas), cada mes o cada año, hasta una fecha o sin fin. Al editar o eliminar te pregunta si es solo ese día o toda la serie. Los del 29, 30 y 31 caen en el último día de los meses que no lo tienen.'],
            [guiaBoton('Entradas'), 'En el formulario: guarda las entradas con QR (una por persona) para enseñarlas en la puerta. En el móvil, el evento lleva un botón «qr.» en el inicio y en Eventos que abre la entrada sin pasar por su ficha.'],
        ],
        trucos: ['Si al guardar un evento se pisa con otro, te lo dice el mensaje de «guardado». Se guarda igual.', 'Arriba ves el próximo evento; si hay varios hoy, a dos columnas (planes y exámenes).', 'Un evento de cine que ya pasó se convierte en película vista en Ocio para que la valores.'],
    },
    {
        id: 'finanzas', grupo: 'desarrollo', titulo: 'finanzas.',
        lema: 'Tu dinero, claro y sin sustos.',
        intro: 'Tres cuentas (Efectivo, Bancos y Online), todos tus movimientos con categoría, y herramientas para saber cómo vas y planificar. Al entrar te pregunta si quieres ocultar las cifras; el ojo las tapa y las enseña cuando quieras, también en el móvil, y vale para las ventanas de Finanzas y para el dinero de Panorama.',
        botones: [
            [guiaBoton('+ Movimiento, Registro rápido'), 'Apunta un ingreso, gasto o traspaso. El rápido solo pide importe y concepto; la categoría se ajusta luego.'],
            [guiaBoton('¿me lo puedo permitir?'), 'Escribe un precio y te dice si cabe este mes: lo que tienes, menos lo que sueles gastar hasta fin de mes, los cobros que faltan (también los que ya tendrían que haber llegado), lo programado y lo que te falta por pagar de los planes con precio de este mes. «de qué sale lo que falta por pagar.» lo enseña uno a uno.'],
            [guiaBoton('en horas de tu trabajo.'), 'Dentro de «¿me lo puedo permitir?», en «ver los precios en horas de tu trabajo.»: escribe tu sueldo neto al mes y las horas que trabajas a la semana, y verás cuántas horas de trabajo cuesta cada precio, ahí y en tus deseos. Está apagado hasta que lo actives, y se quita en el mismo sitio.'],
            [guiaBoton('ya comprometido.'), 'En la previsión de fin de mes, en resumen: lo que va a salir de tus cuentas de aquí a final de mes aunque no hagas nada más. Púlsalo para ver cada cobro, cada gasto programado y cada plan con precio que lo forman.'],
            [guiaBoton('ensayar el mes.'), 'Debajo de esa previsión: añade gastos o ingresos que podrían pasar y mira cómo acabaría el mes. No se guarda nada; al cerrar, desaparece.'],
            [guiaBoton('tus cuentas en el móvil.'), 'En «cuentas.», una casilla por cuenta con el color de su grupo. Pulsa una para ver su saldo y sus últimos movimientos, apuntar en ella o ajustar el saldo.'],
            [guiaBoton('en el móvil.'), 'Las mismas cuatro pestañas que en el ordenador, con lo mismo dentro. En movimientos, «más opciones.» reúne lo que en el ordenador está en «acciones.» y en el menú de movimientos. Repartir el presupuesto se hace desde el ordenador.'],
            [guiaBoton('presupuesto del mes.'), 'En la pestaña planificación (en el móvil solo se ven las barras de cada presupuesto; se reparte desde el ordenador): lo que entra (sueldo y aportaciones), lo repartido en presupuestos, los compromisos (suscripciones y gastos fijos) y lo que queda sin asignar. Cada categoría enseña lo planificado, lo devuelto (que amplía lo disponible), lo gastado y cuánto queda o cuánto te has pasado. «editar planificación.» trabaja sobre un borrador: nada cambia hasta «guardar planificación.» y «cancelar.» lo descarta. «cerrar mes.» lo pasa al historial y «reabrir mes.» lo devuelve.'],
            [guiaBoton('recibos.'), 'En «acciones.» (en el móvil, «más opciones.») o al abrir un movimiento. Elige una factura en PDF o la foto de un ticket: se lee en tu dispositivo, busca el cargo con ese importe, fecha y nombre, y tú dices «es este.» o «no es.». Lo rechazado no vuelve a salir. El archivo queda en Documentos. En las fotos no se lee el texto: escribes el importe y te enseña los cargos iguales.'],
            [guiaBoton('avisos de Finanzas'), 'Cuando una categoría pasa del 80 % de su presupuesto sale una línea suave (sin notificación). El presupuesto es el de las casillas del presupuesto de ese mes vinculadas a la categoría (es el único límite: ya no se pone en Categorías). Si un cargo se repite en el banco tres meses o más y no lo tienes como suscripción, Bitácora te pregunta si lo es: «añadir.» la da de alta y «no es.» no vuelve a proponerla.'],
            [guiaBoton('Importar'), 'Sube o pega el extracto del banco: el Excel (.xlsx) o el CSV tal cual lo descarga tu banco (Ibercaja, Santander, Revolut...), aunque traiga arriba los datos de la cuenta. Si tienes varias cuentas, las transferencias entre ellas (la salida en una y la entrada en otra, mismo importe; las recargas de Revolut con la tarjeta de Ibercaja, aunque Ibercaja las asiente unos días después) quedan solas como traspaso y no cuentan como ingreso ni gasto. Lo que apuntaste a mano se funde con su cargo del banco si está en la misma cuenta, o en otra si el concepto se parece; si no está claro, «salud.» te propone unirlos. La fecha es siempre la del pago, no la del día en que el banco lo completó. Los cargos pendientes entran como pendientes, los anulados o rechazados no cuentan, y una fila con un estado que Bitácora no conoce sale desmarcada para que la mires. Si el archivo no deja claro si 04/05 es 4 de mayo o 5 de abril, o si 1,234 son mil euros o uno, te lo pregunta antes de importar. Bitácora reconoce los movimientos, evita duplicados y aplica tus reglas de traspaso. Puedes importar mes a mes aunque los extractos se solapen: cada fila busca su pareja, lo que ya está no entra otra vez (aunque le hayas cambiado la nota, la categoría o lo hayas pasado a transferencia) y dos cargos iguales el mismo día cuentan como dos.'],
            [guiaBoton('Categorías, Reglas'), 'Tus categorías de gasto e ingreso, y las reglas de traspaso: un movimiento importado cuyo concepto contenga cierto texto (por ejemplo, lo que mandas a tu cuenta de inversión) se registra como traspaso entre cuentas en vez de como gasto.'],
            [guiaBoton('⭳ Exportar'), 'Un resumen en texto pensado para pegarlo en una IA y pedirle consejo.'],
            [guiaBoton('patrimonio.'), 'Tu saldo día a día. Arriba, cuánto ha cambiado en el periodo; a la derecha, la escala. Pasa el dedo o el ratón por la gráfica para ver el saldo de cualquier día.'],
            [guiaBoton('1 mes. 3 meses. 6 meses. 1 año. todo.'), 'El periodo de la gráfica.'],
            [guiaBoton('patrimonio. líquido. todo.'), 'Los nombres de encima de la gráfica eligen qué cuenta: patrimonio son tus cuentas, la inversión y la emergencia; líquido, solo lo que tienes en tus cuentas; todo, también las vacaciones, las cuentas a mano y la inversión que va aparte. La cifra es la misma que en «todo tu dinero.».'],
            [guiaBoton('ingresos y gastos.'), 'La cuarta pestaña de la gráfica («entra y sale.» en el móvil): en azul lo que entró cada mes y en rojo lo que salió. Arriba, lo que te queda de media; pasa el dedo o el ratón para ver un mes concreto. Cuenta solo meses terminados, sin traspasos, ahorros ni inversiones.'],
            [guiaBoton('desde cuándo inviertes.'), 'En «acciones.», «cuentas y saldos.»: el día que abriste la inversión. Antes no aparece en la gráfica, y desde ese día crece poco a poco hasta el primer mes que Bitácora tiene registrado.'],
            [guiaBoton('presupuestos.'), 'Cuánto presupuestaste y cuánto gastaste en cada categoría, mes a mes. Se guarda solo al entrar en Finanzas y va también en el Markdown de exportar.'],
            [guiaBoton('camino al objetivo.'), 'En «resumen.»: qué parte de tu objetivo de patrimonio llevas y cuándo llegarías al ritmo de los últimos meses. «cambiar objetivo.» fija la cifra y «mes a mes.» enseña cuánto ha cambiado tu patrimonio cada mes y por qué.'],
            [guiaBoton('ritmo.'), 'En «planificación.»: cómo va tu gasto del mes comparado con lo normal en ti a estas alturas. «ver a fondo.» abre la gráfica y las categorías.'],
            [guiaBoton('deseos.'), 'En «planificación.»: lo que te gustaría comprarte, con su precio. Debajo pone «te llega.» si cabe en el sueldo sin asignar de los meses ya cerrados, y «aún no.» si todavía no. «¿me lo puedo permitir?» lo mira con tu dinero de hoy.'],
            [guiaBoton('todo tu dinero.'), 'En la pestaña «cuentas.»: el total de lo que tienes y cómo se reparte entre lo líquido (tus cuentas), lo apartado (fondo de emergencia, vacaciones, reservas) y lo invertido, cada cuenta de inversión con su horizonte, su riesgo y su valor. Lo que está «fuera del patrimonio» suma en el total pero no en tu patrimonio ni en su objetivo.'],
            [guiaBoton('posiciones.'), 'En la ficha de una cuenta de inversión: «compra o venta.» busca el activo (bitcoin, una acción, un ETF o un fondo, también por ISIN) y apunta cantidad, precio por unidad, comisión y fecha. Su valor va al día solo (CoinGecko y Yahoo Finance, cada minuto con Finanzas abierta), con el coste medio, la ganancia y lo que se ha movido hoy. Toca una posición para ver sus operaciones y escribir su plan: por qué la tienes, precio objetivo, cuándo venderías y la aportación periódica, que usa la proyección. Arriba eliges el horizonte (corto, medio o largo plazo), el riesgo y si la cuenta cuenta en tu patrimonio. Desde Claude, la herramienta posicion apunta una compra a partir de la captura del bróker y patrimonio le da la foto completa para aconsejarte.'],
            [guiaBoton('ficha de inversión.'), 'Pulsa una cuenta en «todo tu dinero.»: lo que vale, lo que has puesto y cómo ha ido (pasa el dedo o el ratón por la gráfica para leer cada fecha). En «mes a mes.», pulsa un mes para corregirlo. Si dentro hay sobre todo criptomonedas o acciones, verás tu posición, el precio al que recuperas lo puesto y «si el precio se mueve.», sin proyección, porque nadie sabe a dónde irá. En un fondo a largo plazo sí sale una estimación con su margen, a partir de la rentabilidad que pongas en «ajustes de la cuenta.», donde también están el nombre, el plazo, el riesgo y «eliminar la cuenta.». En una cuenta remunerada, los intereses. La aportación de cada mes sale sola de tus movimientos: la suma de lo que mandas a «a tu inversión» ese mes. Si no lleva precio de mercado, en «el mes.» pones el valor de la cuenta y pulsas «guardar.». Si una aportación guardada a mano no cuadra, la ficha avisa y te deja corregirla. En «mes a mes.», toca un mes para cambiarlo; lo que guardaste tú no lo toca lo que llegue del correo.'],
            [guiaBoton('qué hay dentro.'), 'En una cuenta de fondos: cuánto está invertido de verdad y cuánto espera en efectivo, y lo que ha dado solo lo invertido. Sale del correo mensual del banco o del recorrido de la cuenta. En el menú «···», «apuntar el efectivo de hoy» lo corrige con lo que veas en tu banco.'],
            [guiaBoton('ver el recorrido.'), 'Cada ingreso, compra, traspaso entre fondos, comisión e interés, con su fecha y de dónde sale el dato. Debajo de la ficha dice si todo cuadra o qué falta, y cuánto costó cambiar de una cartera a otra. Lo reconstruye Claude o ChatGPT con tus correos y extractos: primero ensaya las cuentas y luego te lo propone en la bandeja.'],
            [guiaBoton('metas.'), 'Las huchas de ahorro que ya tuvieras salen en «planificación.». Para una meta nueva, usa Objetivos: puede contar sola lo que llevas en una cuenta, en la inversión o ahorrado.'],
            [guiaBoton('recurrentes.'), 'Suscripciones y gastos fijos. No se apuntan solas como gasto el día de cargo: cuentan cuando llega su cargo del banco (pendiente o cobrado) o cuando los apuntas a mano. Hasta entonces son un cargo previsto: salen en «próximos cargos.» y en la previsión de fin de mes, pero no suman como gasto. Con «avisarme si no aparece en el banco» te avisa si un cargo no llega. Cada una busca sola su logo una vez y lo guarda; si no sale o sale otro, escribe su web en «Web, para el logo» (por ejemplo, hbomax.com).'],
            [guiaBoton('suscripciones y fijos.'), 'En «resumen.», «gestionar.» (o «ver compromisos.» en el presupuesto): todas tus suscripciones, con «dar de baja.» y «dar de alta.», y tus gastos fijos. No se apuntan solos como gasto el día de cargo: cuentan cuando llega su cargo del banco (pendiente o cobrado) o cuando los apuntas a mano. Hasta entonces son un cargo previsto: salen en la previsión de fin de mes, pero no suman como gasto. Con «avisarme si no aparece en el banco» te avisa si un cargo no llega; si el banco sigue cobrando una que diste de baja, o cobra más de lo apuntado, también. Las dadas de baja se quedan en la lista hasta que las borres. Cada una busca sola su logo una vez; si sale otro, escribe su web en «Web, para el logo».'],
            [guiaBoton('se cobra. avisarme antes del cobro.'), 'Al añadir o editar una suscripción o un gasto fijo eliges cada cuánto se cobra: cada mes, cada trimestre, cada año o cada varios meses. Si no es mensual, pones la fecha del próximo cobro: cuenta entero en su mes, y no aparece en los demás, y te enseña a cuánto sale al mes. Con «avisarme antes del cobro» eliges con cuántos días. En el iPhone, los que no son mensuales aún salen a cero en algunas pantallas.'],
            [guiaBoton('ver todos los movimientos.'), 'Busca por concepto, categoría, cuenta o importe («mercadona 12,50») y filtra por cuenta, categoría, mes y año: arriba dice cuántos son y cuánto suman. Pulsa uno para corregirlo; al cerrarlo vuelves a la lista por donde ibas.'],
            [guiaBoton('gastos programados. buscar duplicados.'), 'En «movimientos.»: gastos futuros y limpieza de duplicados. Corregir a mano los últimos meses de la gráfica está en «acciones.», «cuentas y saldos.».'],
            [guiaBoton('gasto de viaje.'), 'Al editar un gasto. Sigue contando como gasto, pero no entra en los presupuestos ni en el ritmo del mes, para que un viaje no te descuadre las categorías. Puedes asociarlo a un viaje de Viajes, que mostrará cuánto gastaste en él.'],
            [guiaBoton('gastos de un viaje.'), 'Marca de una vez todo lo de un viaje: eliges el viaje (o las fechas) y salen los gastos de esos días ya marcados, salvo suscripciones y gastos fijos. Desmarca lo que no fuera del viaje. Si el viaje no está en Viajes, escribe su nombre y se crea con esas fechas, con sus gastos dentro.'],
            [guiaBoton('viene de mis ahorros. va a mis ahorros.'), 'Para el dinero que sacas de una hucha o un bolsillo, o que apartas en él: mueve el saldo de la cuenta, pero no cuenta como ingreso ni como gasto. Los bolsillos de Revolut («From EUR Vacaciones», «To EUR Vacaciones») se marcan solos al importar. No llevan categoría: en la lista salen como «de tus ahorros.» o «a tus ahorros.».'],
            [guiaBoton('salud.'), 'En acciones. (y en el iPhone, en cuentas.): Bitácora propone qué movimientos son ahorro (bolsillos, huchas, Flexible Cash Funds), traspasos entre tus cuentas, inversión o la devolución de una compra, para que no inflen ingresos ni gastos; nada cambia hasta que dices «sí.». Una devolución unida a su compra resta del gasto de esa categoría. «por revisar.» reúne los Bizums y los ingresos sin categoría. Avisa de casillas repetidas en el presupuesto y de suscripciones que faltan, dice cuántos meses cubre tu fondo de emergencia con tus gastos esenciales y lleva una reserva de estabilización para los meses en que entra menos. En el iPhone, además: revisión de la semana, reparto del día de cobro, cierre de mes, la última vez que usaste cada suscripción, la ficha de tu fondo y esperar 48 horas o una semana antes de una compra grande.'],
            [guiaBoton('cuentas. planificación. movimientos. resumen.'), 'Cada cosa está en un solo sitio. cuentas: cuánto tienes y dónde. planificación: el presupuesto del mes, tu ritmo y tus deseos. movimientos: lo que entra y sale, importar y buscar. resumen: cómo va el mes, el objetivo, la rentabilidad de tus inversiones y las suscripciones y gastos fijos. Siempre abre en cuentas.'],
            [guiaBoton('resumen.'), 'El mes de un vistazo: lo que entra y sale este mes (con el sueldo que falta por entrar) y el anterior, tu tasa de ahorro de los últimos seis meses, cómo acabarás el mes, cuándo llegarás a tu objetivo de patrimonio, cuánto rinde cada inversión y tus suscripciones y gastos fijos con su día de cobro. Se recalcula cada vez que lo abres.'],
            [guiaBoton('a tu inversión.'), 'Lo que llevas a la categoría Inversiones (tu fondo indexado) es ahorro, no gasto: mueve el saldo, pero no cuenta en entra/sale ni en en qué se va. En el presupuesto, la casilla del fondo sigue contando lo que aportas.'],
            [guiaBoton('ajuste de saldo.'), 'Lo que crea «modificar saldo» o cuadrar con el extracto. Corrige la cuenta, pero no cuenta como ingreso ni como gasto ni entra en presupuestos.'],
            [guiaBoton('✎ Renombrar / saldo inicial'), 'Cambia el nombre de una cuenta o su saldo de partida. Con «+» en líquido puedes añadir cuentas operativas nuevas, ocultarlas o borrarlas si no tienen movimientos.'],
            [guiaBoton('fondo de emergencia remunerado.'), 'Al crear o editar una cuenta de inversión puedes marcarla como fondo de emergencia: sigue tus intereses mensuales (bruto, retención y neto) como ganancia sin contarlos como ingreso del mes, y suma en tu colchón y en «apartado.» sin duplicarse.'],
            [guiaBoton('resumen fiscal.'), 'En acciones.: reúne los intereses del año (con aviso si falta retención) y las ventas calculadas por método FIFO, con una estimación orientativa según los tramos del ahorro en España de 2026 y exportación a texto o CSV.'],
        ],
        trucos: ['Si el extracto trae el saldo tras cada movimiento (el de Revolut lo trae), al importar Bitácora lo compara con el suyo. Si no cuadra, te enseña qué movimientos sobran o faltan en esas fechas para quitarlos con un botón, o ajusta el saldo al del extracto: el del banco manda.', 'Claude puede importar un extracto o registrar un gasto por ti; queda en la bandeja hasta que lo valides.', 'Si el banco cobra una suscripción en otra cuenta o con otro nombre (Claude cobrado como «Anthropic» en Revolut), Bitácora la reconoce por el importe exacto y la fecha, la pasa a la cuenta real y la recuerda para los meses siguientes.', 'Al importar, los pendientes se actualizan solos cuando se completan, y los cargos anulados por el banco se retiran.', 'Si el extracto no trae la columna de saldo, Bitácora te avisa de que no ha podido comprobar que cuadre.'],
    },
    {
        id: 'trabajo', grupo: 'desarrollo', titulo: 'empleo.',
        lema: 'Tu vida laboral, ordenada.',
        intro: 'Tus empleos con empresa, puesto, fechas, sueldo, modalidad y motivo de salida, y los documentos de cada uno.',
        botones: [
            [guiaBoton('importar vida laboral.'), 'Sube el PDF de tu Informe de Vida Laboral de la Seguridad Social y Bitácora crea los empleos solos.'],
            [guiaBoton('comprobar el cv.'), 'En una oferta con CV hecho por Claude: cada frase adaptada junto a la de tu perfil de la que sale. Con «usar la mía.» vuelve la tuya. Lo que la IA no puede respaldar con tu perfil no llega a guardarse.'],
            [guiaBoton('crear mi cv.'), 'Un asistente por pasos: tus datos de contacto, qué hacías y qué aprendiste en cada empleo, tu formación, idiomas y habilidades, y un perfil que Bitácora te propone escrito. Al final descarga un CV en PDF, limpio y de una página.'],
            [guiaBoton('Descargar resumen (PDF)'), 'Un resumen de tu vida laboral: días trabajados, cotizados y cada empleo.'],
            [guiaBoton('agenda laboral.'), 'Con un empleo actual aparece tu calendario de trabajo, aparte y más sobrio: solo tu horario y tus citas del trabajo. Pulsa un día para ver lo que tiene.'],
            [guiaBoton('horario.'), 'Qué días trabajas y a qué horas. Si trabajas fines de semana o un horario distinto cada día, aquí se ve y así sale en el calendario.'],
            [guiaBoton('deshacer importación.'), 'Vuelve Finanzas a como estaba justo antes de una importación (se guarda una foto en el dispositivo cada vez) o a una copia semanal de la nube. Al importar, verás cada fila con su casilla: las que ya están salen desmarcadas, y las que solo se parecen por el importe siguen marcadas con un aviso para que las mires. Arriba, «quitar solo lo que entró.» quita los movimientos nuevos de una importación y nada más, aunque la hicieras desde otro dispositivo. Si pasas dinero de una cuenta a otra, apúntalo como transferencia el mismo día: cuando cada banco lo enseñe se reconocerá solo, y mientras el banco lo retiene, al cuadrar cuenta como retenido. «borrar un historial antiguo.» (en importar) quita lo que metiste a mano o desde otra app cuando ya tienes el de los bancos: pasa sus categorías a los movimientos del banco y el saldo de hoy no cambia. Si al importar un extracto de meses atrás no cuadra, «fijar el saldo de partida.» cambia con cuánto empezaba la cuenta en vez de añadir un ajuste. Si una cuenta arrastra un historial que no es el del banco, «rehacer la cuenta con este extracto.» la deja como dice el banco en esas fechas: quita lo que tenía, mete el extracto, conserva tus categorías y fija el saldo con el del banco. Con dos bancos, primero el que paga (Ibercaja) y luego el que recibe (Revolut), cada uno con el extracto del año entero.'],
            [guiaBoton('importar.'), 'Para traer un horario que ya tienes (escrito, en foto, en PDF o un cuadrante de turnos): copia el texto para la IA, pégalo en Claude o ChatGPT con tu horario y pega aquí lo que te devuelva. La jornada fija va a «horario.» y los turnos con fecha, como citas de turno. Importarlo dos veces no duplica nada.'],
            [guiaBoton('+ cita.'), 'Una reunión, un turno distinto al de siempre, un plazo de entrega u otra cosa del trabajo, con hora y lugar.'],
                [guiaBoton('en el calendario principal.'), 'Encendido, tu horario y tus citas de trabajo salen también en Calendario y en el inicio del móvil, junto a todo lo demás. Apagado, solo se ven en Empleo.'],
            [guiaBoton('rayo'), 'En Empleo, la captura rápida late para recordarte que puedes añadir un empleo.'],
        ],
        trucos: ['El trabajo actual aparece destacado arriba, y los días que trabajas salen en el calendario. Sin horario, cuenta de lunes a viernes con las horas del empleo.', 'Lo que respondes en el CV se guarda: la próxima vez solo tienes que cambiar lo nuevo.', 'Si tienes activa Universidad, tu grado ya aparece en la formación del CV.'],
    },
    {
        id: 'estudios', grupo: 'desarrollo', titulo: 'estudios.',
        lema: 'Asignaturas, exámenes, trabajos y horario.',
        intro: 'Cada asignatura con sus exámenes y trabajos (fecha, peso y nota), tu horario semanal y notas rápidas.',
        botones: [
            [guiaBoton('entregas.'), 'Al final de Estudios, tras las asignaturas: los trabajos y exámenes de todas tus asignaturas en curso, ordenados por fecha y hora de entrega. Filtra pendientes o todas, y trabajos o exámenes; tocar una abre su asignatura.'],
            [guiaBoton('calendario de entregas.'), 'Un mes con todos los trabajos y exámenes de las asignaturas en curso, con el color de cada una. Las flechas cambian de mes; tocar una entrega abre su asignatura. En el móvil, los días con entregas llevan un punto y debajo va la lista del mes.'],
            [guiaBoton('ficha de una asignatura'), 'Al tocar una asignatura: sus exámenes, trabajos y nota media arriba; próximas entregas y trabajos a la izquierda; exámenes y progreso (media ponderada, cuánto de la nota está ya evaluado y trabajos entregados) a la derecha. Fecha, hora, nota y peso se cambian en el sitio. En cada trabajo, el estado («pendiente.», «entregado.», «vencido.», «calificado.») se toca para marcarlo entregado.'],
            [guiaBoton('+ asignatura'), 'Crea una asignatura (con créditos, para la nota media ponderada).'],
            [guiaBoton('+ (en la asignatura)'), 'Añade un examen o un trabajo.'],
            [guiaBoton('+ nota rápida, notas rápidas'), 'Apuntes sueltos, a mano.'],
            [guiaBoton('horario semanal.'), 'Tus clases en una línea de tiempo: un renglón por día y la hora de verdad de izquierda a derecha, con una raya en la hora de ahora. Con hora de fin, cada clase es una barra de lo que dura; sin ella, un punto en su hora. «añadir clase.» pide el día, cuándo empieza, cuándo termina (si quieres) y la asignatura. Toca una clase para cambiarla o eliminarla. Con «editar horario.», tocar el hueco de un día pone una clase a esa hora. En el móvil, el horario va día a día y cada clase se toca para editarla.'],
        ],
        trucos: ['Los exámenes salen en el calendario y los trabajos en el planificador el día de entrega, sin hora y con la hora de entrega como fecha límite.', 'Pide a Claude «añade el examen de X el día Y» y lo pondrá en su asignatura.'],
    },
    {
        id: 'profesorado', grupo: 'desarrollo', titulo: 'profesorado.',
        lema: 'El cuadrante de tu curso, como tu hoja de cálculo pero viva.',
        intro: 'Para quien da clase: tus clases arriba, los días hacia abajo y en cada casilla lo que quieres hacer ese día con ese grupo. Lo que no te da tiempo a dar te lo recuerda, las tareas se arrastran de un día a otro y, si un día al final no hay clase, todo se corre solo. Es un apartado opcional: actívalo en Ajustes → apartados (o al empezar en Bitácora).',
        pasos: ['Crea tus clases con <b>+ clase.</b>: grupo, materia, color y qué días la tienes. O sube tu cuadrante de siempre con <b>importar cuadrante.</b>', 'En <b>calendario escolar.</b>, carga el de Zaragoza 2026-2027 (o añade tus días sin clase): se saltan solos.', 'Escribe en las casillas lo que toca cada día y marca el círculo cuando lo des.'],
        botones: [
            [guiaBoton('casillas'), 'Escribe y pulsa Intro para añadir la tarea; puedes poner varias el mismo día. Con la casilla vacía, Intro baja a la de abajo. Las casillas rayadas son días sin esa clase, pero también se puede escribir en ellas.'],
            [guiaBoton('asa (⋮⋮)'), 'Arrastra la tarea a otro día o a otra clase. Funciona con el ratón y con el dedo.'],
            [guiaBoton('círculo'), 'Hecha o por hacer. Las tareas sin círculo son avisos o notas (una excursión, un festivo): se crean así eligiendo «sin casilla.» al tocar su texto.'],
            [guiaBoton('pulsar un día'), 'Si al final no hay clase (huelga, jornada del centro), márcalo y las tareas de ese día y las siguientes se corren una clase, saltando fines de semana y festivos, hasta el primer hueco. Si un día sin clase al final la tiene, puedes adelantar las tareas para aprovecharlo.'],
            [guiaBoton('sin dar.'), 'Lo que tenía círculo y se quedó sin marcar antes de hoy. Desde ahí: asignar al día que elijas, correr el temario (va a la próxima clase y empuja lo de detrás), marcarla hecha o descartarla (se queda tachada en su día).'],
            [guiaBoton('mis clases.'), 'Debajo del cuadrante, una tarjeta por grupo: el curso en grande y en su color, un anillo con el porcentaje del temario hecho, una bolita por cada tarea de esta semana (rellena si está hecha, roja si se quedó sin dar), cómo vas (al día, por detrás o ajustado) y la próxima tarea. Al pulsarla se abre su ficha.'],
            [guiaBoton('ficha, resumen.'), 'Cuánto temario llevas, lo que se quedó sin dar, lo de esta semana y la siguiente, lo que ya has dado y cuántas clases te quedan hasta fin de curso. Desde aquí: copiar a otro grupo, guardar como plantilla y exportar.'],
            [guiaBoton('ficha, cuaderno.'), 'El cuaderno de notas: tus alumnos en filas (pega la lista entera con «+ alumnos.»; mejor con iniciales, y hay un botón que las saca solo) y una columna por cada cosa que califiques, con su peso y su evaluación. La media se calcula sola y lo que queda por debajo de 5 se tiñe. Pulsa un alumno para ver su seguimiento y escribir observaciones.'],
            [guiaBoton('borrar los datos de tus alumnos.'), 'Debajo del cuaderno y, cuando pasa el fin de curso, también arriba en profesorado: quita alumnos, notas, observaciones y entregas de las clases que elijas. El temario y el cuadrante se quedan.'],
            [guiaBoton('ficha, deberes.'), 'Qué mandaste y para cuándo. Marca quién lo ha entregado y, si quieres, pásalo al cuaderno para ponerle nota. Cada entrega sale en su día en el cuadrante.'],
            [guiaBoton('ficha, horario.'), 'A qué horas y en qué aula das esa clase. La hora y el aula salen en cada casilla del cuadrante, y los días de la clase se toman de aquí.'],
            [guiaBoton('ficha, notas.'), 'Las notas rápidas de cada día de esa clase. También se escriben con el lápiz de cada casilla del cuadrante.'],
            [guiaBoton('horario semanal.'), 'Tu semana entera por franjas, con cada clase en su color y su aula.'],
            [guiaBoton('copiar a otro grupo. plantillas'), 'Copia el temario de un grupo a otro (o a uno nuevo) desde la fecha que elijas, o guárdalo como plantilla para cargarlo en «repartir temario.» el curso que viene.'],
            [guiaBoton('exportar.'), 'PDF o Excel del mes: el cuadrante de todas las clases, o una clase con sus tareas, notas del día, deberes y cuaderno de notas.'],
            [guiaBoton('calendario escolar.'), 'Inicio y fin de curso y los días sin clase. Trae cargado el calendario oficial de Zaragoza 2026-2027 (festivos, Navidad, Semana Santa y no lectivos de la provincia).'],
            [guiaBoton('repartir temario.'), 'Pega los temas o tareas, uno por línea, y se colocan seguidos en los días de esa clase desde la fecha que elijas.'],
            [guiaBoton('importar cuadrante.'), 'Copia la instrucción y dásela a cualquier IA que pueda crear archivos (Claude, ChatGPT...) junto con tu cuadrante actual. Te devolverá un archivo cuadrante-bitacora.json que subes aquí. Se suma a lo que ya tienes, salvo que marques <b>sustituir mi cuadrante.</b>; abajo del todo, <b>borrar todo el cuadrante.</b> lo deja vacío.'],
            [guiaBoton('pantalla grande.'), 'Abre el cuadrante solo, a toda la ventana, para ver más días y clases de un vistazo. Dentro, <b>pantalla completa.</b> quita también las pestañas y la barra del navegador. <b>cerrar.</b> o Esc vuelven.'],
            [guiaBoton('ver títulos completos.'), 'El cuadrante enseña cada tarea en una línea, con sus primeras palabras, para ver muchos días de un vistazo (pasa el ratón o tócala para leerla entera). Este botón las enseña completas; <b>resumir tareas.</b> vuelve a una línea.'],
            [guiaBoton('ocultar lo pendiente.'), 'Esconde el aviso de lo que no pudiste dar, esas tareas en el cuadrante y la cuenta de hechas. <b>ver lo pendiente.</b> lo devuelve.'],
            [guiaBoton('1 semana, 2 semanas, 4 semanas, todo el curso'), 'Cuánto ves a la vez. «hoy.» te lleva a la semana actual.'],
        ],
        trucos: ['Al entrar, el cuadrante se abre con hoy en el centro, marcado en color.', 'Si tienes tareas sin dar, te lo avisa también la campana de notificaciones.', 'Las fiestas locales de Zaragoza (San Valero y Cincomarzada) vienen marcadas: si tu centro tiene otras, cámbialas pulsando el día.'],
    },
    {
        id: 'estudiar', grupo: 'desarrollo', titulo: 'repaso.',
        lema: 'El rato de sentarse a estudiar.',
        intro: 'Es la pestaña <b>repaso.</b> de Estudios (antes se llamaba Estudiar): en <b>asignaturas.</b> están el horario y los exámenes; aquí, el pomodoro, el plan del día, el temario y tus tarjetas de repaso. Es opcional, de la rama #school: actívalo en Ajustes → apartados.',
        pasos: ['En <b>temario.</b>, apunta los temas de cada asignatura (puedes pegar el índice entero, uno por línea).', 'En <b>hoy.</b>, añade lo que vas a estudiar y cuántos pomodoros te llevará: se coloca solo desde la hora que digas, con sus descansos.', 'Pulsa ▶ en un tema para estudiarlo y márcalo al acabar.', 'En <b>tarjetas.</b>, crea un mazo y repasa cada día lo que toque.'],
        botones: [
            [guiaBoton('test.'), 'Tests tipo test con tu temario. <b>copiar prompt para la IA.</b> te da las instrucciones para que Claude o ChatGPT te lo hagan; pega lo que te devuelvan en <b>nuevo test.</b> (o pídeselo por el conector). <b>practicar.</b> lo juega a solas y te enseña al momento si acertaste. <b>jugar con amigos.</b> crea una partida: eliges los segundos por pregunta, cuánto tiempo está abierta y a qué amigos invitas (3 partidas al día). Cada uno la juega una vez; 100 puntos por acierto y hasta 50 más por rapidez. Se responde con 1, 2, 3… del teclado.'],
            [guiaBoton('empezar. pausa. parar.'), 'El pomodoro: 25 minutos de estudio y 5 de descanso (cada 4, uno largo de 15). El descanso empieza solo; el siguiente pomodoro espera a que le des. Sigue contando aunque cambies de apartado, en la pastilla de abajo a la derecha.'],
            [guiaBoton('empiezo a las'), 'La hora desde la que se reparte el plan de hoy. Sin ella, empieza ahora.'],
            [guiaBoton('modo focus.'), 'En el pomodoro, el reloj solo a toda la ventana; en un repaso, la tarjeta sola y más grande. Dentro, <b>pantalla completa.</b> quita también las pestañas y la barra del navegador. Esc vuelve.'],
            [guiaBoton('− + ↑ ▶ ×'), 'Menos o más pomodoros para ese tema, subirlo en el orden, estudiarlo ahora o quitarlo.'],
            [guiaBoton('pasar al planificador.'), 'Lleva cada bloque al Planificador del día con su hora.'],
            [guiaBoton('repartir hasta el examen.'), 'En el temario: coloca los temas que te faltan en los días que elijas, hacia atrás desde el examen. Te enseña el reparto antes de crear nada y se puede deshacer.'],
            [guiaBoton('→ hoy'), 'En el temario: pasa ese tema al plan de hoy. Al marcarlo como hecho en el plan, también queda estudiado en el temario.'],
            [guiaBoton('básica. ida y vuelta. escribir. huecos.'), 'Los tipos de tarjeta: ver la respuesta, preguntarla en los dos sentidos, escribirla antes de verla o tapar partes de una frase con {{c1::...}} (selecciona el texto y pulsa <b>hacer hueco.</b>).'],
            [guiaBoton('otra vez. difícil. bien. fácil.'), 'Cómo te ha ido con la tarjeta. Debajo de cada botón ves cuándo volverá: lo que fallas vuelve en minutos y lo que sabes se espacia días, semanas o meses. Atajos: espacio para ver la respuesta y 1 a 4 para responder.'],
            [guiaBoton('importar. exportar.'), 'Pega tarjetas «pregunta;respuesta», una por línea (también lo que exportan Anki y Quizlet), o llévate el mazo a Anki. <b>copiar instrucciones para una IA.</b> te da un texto para pedir a Claude o ChatGPT que haga las tarjetas de tus apuntes.'],
            [guiaBoton('ajustes.'), 'Los minutos del pomodoro y cuántas tarjetas nuevas ver al día (20 por defecto, para que los repasos no se acumulen).'],
        ],
        trucos: ['Repasar un poco cada día rinde mucho más que darse un atracón antes del examen: las tarjetas están pensadas para eso.', 'El límite de tarjetas nuevas al día (20 al empezar) se cambia con «cambiar.» bajo los mazos, hasta 500; los repasos no tienen límite. Si un día quieres más sin cambiarlo, «10 más hoy.» añade diez solo para ese día.', 'Las tarjetas se programan con FSRS, el mismo algoritmo que usa Anki hoy en día.'],
    },
    {
        id: 'universidad', grupo: 'desarrollo', titulo: 'carrera.',
        lema: 'Tu carrera entera, por cuatrimestres.',
        intro: 'Es la pestaña <b>carrera.</b> de Estudios (antes Universidad), para quien estudia en la universidad: los créditos que llevas, la media del expediente, en qué semana del cuatrimestre estás, cuánto falta para los exámenes y qué necesitas sacar en cada asignatura para aprobar. Es un apartado opcional: actívalo en Ajustes → apartados. Con él activo, Estudios enseña solo las asignaturas del cuatrimestre actual.',
        pasos: ['Pulsa <b>configurar mi carrera.</b>: nombre del grado, créditos totales (240 normalmente), curso y cuatrimestre actual.', 'Ajusta en <b>fechas.</b> el inicio y fin de las clases, los exámenes y la extraordinaria de tu universidad.', 'En el <b>lápiz</b> de cada asignatura pon sus créditos y, cuando salga, la nota oficial del acta.'],
        botones: [
            [guiaBoton('+ asignatura.'), 'Añade una asignatura a ese cuatrimestre (también aparece en Estudios).'],
            [guiaBoton('lápiz'), 'Créditos, nota oficial, cuatrimestre y si está convalidada.'],
            [guiaBoton('+ cuatrimestre.'), 'Añade el siguiente cuatrimestre (o uno ya pasado, para completar tu expediente).'],
            [guiaBoton('hacer actual. pasar a él.'), 'Cambia al cuatrimestre nuevo. Cada cuatrimestre guarda su propio horario semanal.'],
        ],
        trucos: ['«necesitas un 5,7 en el 60% que queda» sale de los pesos y notas de los exámenes y trabajos de la asignatura.', 'La media del expediente se pondera por créditos y solo cuenta las asignaturas aprobadas, como la oficial.', 'Si tu carrera va por cursos completos y no por cuatrimestres, elige «curso completo» al configurarla. Si solo algunas asignaturas son anuales, márcalas como «anual» en su lápiz: saldrán en los dos cuatrimestres del curso.', 'Sin Universidad activa, Estudios funciona igual que siempre (bachillerato, FP, oposiciones...): todas tus asignaturas juntas, sin cuatrimestres.'],
    },
    {
        id: 'documentos', grupo: 'desarrollo', titulo: 'documentos.',
        lema: 'Lo importante, a mano cuando lo necesitas.',
        intro: 'Todos tus papeles en carpetas: <b>fichas</b> (DNI, garantías, seguros, contratos... con su fecha de caducidad) y <b>archivos</b> (PDF, presentaciones, imágenes o documentos, tuyos o hechos por Claude).',
        botones: [
            [guiaBoton('+ ficha.'), 'Un documento con su tipo, fecha de caducidad y enlace. En ámbar si caduca en menos de un mes; en granate si ya caducó.'],
            [guiaBoton('+ carpeta.'), 'Contratos, facturas, seguros... Marca lo que va dentro, o usa «mover a una carpeta.» en el menú de cada archivo. Si subes algo con una carpeta abierta, se guarda en ella. Una carpeta existe mientras tenga algo dentro, y quitarla no borra nada.'],
            [guiaBoton('tu ia.'), 'Con Claude o ChatGPT conectado, deja que lea tus archivos (viene apagado) y copia la frase para empezar: propone las carpetas, y con tu sí los ordena y guarda en cada ficha un resumen y los datos importantes. Cada dato lleva la frase del documento, y si esa frase no está en el archivo, no se guarda. «preguntar a tu ia.», en el menú de un archivo, copia la pregunta lista para pegar.'],
            [guiaBoton('subir archivo.'), 'Uno o varios a la vez: PDF, HTML, imágenes, Word, Excel, PowerPoint, CSV o texto. También puedes arrastrarlos sobre la página. Los PDF y los HTML se abren aquí; el resto se descarga. Claude puede subirlos por ti desde el conector.'],
            [guiaBoton('presentar.'), 'En un HTML, o en el menú de un PDF. «aquí.» lo pone a pantalla completa. «en otro ordenador.» sirve para clase o una reunión: allí abre appbitacora.es/p, lee el código con el móvil y el móvil hace de mando, con tus notas, el tiempo y la siguiente diapositiva. En ese ordenador no se entra en tu cuenta, no llegan las notas y no queda nada al terminar. Si tienes la app de iPhone, al leer el código puedes abrirla y elegir allí qué presentar.'],
            [guiaBoton('letra pequeña'), 'Pásale un contrato o un seguro a Claude y pídele que lo guarde: en la ficha salen los preavisos, renovaciones, permanencias y penalizaciones, cada uno con la frase exacta del documento. Nada va a tu calendario hasta que lo compruebas y pulsas «al calendario.».'],
            [guiaBoton('visor y editor pdf.'), 'Pulsa cualquier PDF para abrirlo dentro de Bitácora y leerlo de corrido, deslizando, con miniaturas, zoom y búsqueda. En el móvil, pellizca o toca dos veces para ampliar; se abre por donde lo dejaste. Selecciona una frase y sale «hacer tarjeta de repaso.», que guarda la página para volver a ella. Desde «editar.» puedes reordenar, girar, borrar, extraer o unir páginas, añadir texto y firmar. Desde «anotar.» puedes resaltar o escribir a mano alzada en una capa aparte sin alterar el original hasta exportar con anotaciones.'],
            [guiaBoton('copias.'), 'Tus copias de seguridad automáticas.'],
        ],
        trucos: ['Para una presentación, pídesela a Claude: «hazme una presentación sobre esto y súbela a Bitácora». La hace entera; si quieres cambiar algo, díselo a él y sube otra.', 'Si se va internet a mitad, el ordenador ya tiene la presentación entera: sigue con su teclado (flechas, B para poner la pantalla en negro). Si el móvil se desconecta, mueve el ratón y pulsa «conectar otro móvil.».', 'Bitácora te avisa 30, 7 y 1 día antes de que caduque una ficha (si tienes las notificaciones activadas).'],
    },
    {
        id: 'objetivos', grupo: 'desarrollo', titulo: 'objetivos.',
        lema: 'Lo que quieres conseguir, y cómo.',
        intro: 'Ponte una meta y mira cuánto llevas. Muchas las cuenta Bitácora sola con lo que ya apuntas: libros, series y películas, patrimonio, inversiones, ahorro, rutinas, tareas, exámenes o viajes.',
        pasos: ['Pulsa <b>añadir.</b> y elige cómo se mide: <b>automático.</b>, <b>con un número.</b>, <b>con hitos.</b> o <b>sí o no.</b>', 'Si es automático, di qué cuenta, la meta y desde cuándo. Antes de guardar ves lo que llevas ahora mismo.', 'Al llegar a la meta se marca solo como conseguido y te avisa. Si no estás de acuerdo, vuelve a abrirlo.'],
        botones: [
            [guiaBoton('en curso. / conseguidos. / todos.'), 'Lo que tienes entre manos, por plazos, con lo que acaba antes arriba; y lo conseguido, por años.'],
            [guiaBoton('○'), 'Márcalo tú como conseguido, o vuelve a abrirlo. También se puede deshacer.'],
            [guiaBoton('poner en lo primero.'), 'En los tres puntos de cada objetivo: lo sube arriba del todo.'],
            [guiaBoton('tablero.'), 'En columnas por estado, para arrastrarlos.'],
            [guiaBoton('Método'), 'Cuatro prácticas japonesas para trabajar cada objetivo (debajo).'],
            [guiaBoton('mandala.'), 'Método Harada (el de Shohei Ohtani): el objetivo en el centro, ocho pilares y ocho acciones por pilar. <b>→ rutina.</b> convierte una acción en hábito.'],
            [guiaBoton('paso kaizen.'), 'El gesto más pequeño que te acerca, cada día. Se lleva como rutina con su racha.'],
            [guiaBoton('para qué.'), 'Por qué lo quieres, para ti y para los demás: lo que te sostiene cuando cuesta.'],
            [guiaBoton('hansei.'), 'Cada semana: qué salió bien, qué no y qué parte fue tuya, y qué cambias.'],
        ],
        trucos: ['Pulsa un objetivo automático para ver qué ha contado. Un libro o una serie sin fecha de fin no entra en «este año».', 'Lo conseguido se queda así aunque la cifra baje después.'],
    },
    {
        id: 'proyectos', grupo: 'desarrollo', titulo: 'proyectos.',
        lema: 'Cosas grandes, paso a paso.',
        intro: 'Cada proyecto se abre en su propio gestor: el siguiente paso siempre a la vista, dónde está en la colina, sus tareas por fases y un diario de lo que vas decidiendo. Se pueden vincular a un objetivo. Es un apartado opcional: actívalo o quítalo en Ajustes → apartados.',
        pasos: ['Crea el proyecto con el botón +, con su fecha límite.', 'Ábrelo y, en <b>tareas.</b>, pártelo en pasos que se puedan hacer en una sentada (pega varios, uno por línea). Si es largo, crea <b>fases.</b> y agrúpalas.', 'Marca con ★ el siguiente paso, o deja que Bitácora elija el primero en marcha o pendiente.', 'Cuando vayas a trabajar en él, <b>→ hoy</b> lo lleva al planificador. Al marcarlo hecho allí, se marca también en el proyecto.'],
        botones: [
            [guiaBoton('siguiente paso.'), 'Lo único que tienes que hacer ahora en ese proyecto. <b>hecho.</b> lo completa y trae el siguiente. También salen todos juntos en el planificador, en «siguientes pasos.».'],
            [guiaBoton('la colina.'), 'Dónde está el proyecto: cuesta arriba (pensando, probando) aún no sabes cómo hacerlo; pasada la cima (decidido), cuesta abajo, ya solo es hacer. Muévela según lo sientas: dice más que un porcentaje.'],
            [guiaBoton('○ ◐ ●'), 'El círculo de cada tarea: pendiente, en marcha y hecha. Tócalo para avanzarla; toca el nombre para ponerle fecha, fase o notas.'],
            [guiaBoton('diario.'), 'La bitácora del proyecto: apunta decisiones y avances con su fecha.'],
            [guiaBoton('lista. / tablero.'), 'Dentro de las tareas de un proyecto: alterna entre lista por fases y tablero de columnas («pendiente.», «en curso.» y «hecho.», o agrupado por fase). Arrastra tarjetas entre columnas en escritorio y móvil; al completarlas se sincronizan con el planificador.'],
            [guiaBoton('Lista, Tablero'), 'Todos tus proyectos en lista (con su siguiente paso) o en tablero por estado, arrastrándolos de columna.'],
        ],
        trucos: ['Una tarea pequeña y concreta se empieza; «hacer la web» no. Si llevas días sin tocar una, pártela.', 'Claude puede añadir tareas a un proyecto; aparecen en el gestor.'],
    },
    {
        id: 'enlaces', grupo: 'desarrollo', titulo: 'enlaces.',
        lema: 'Tus webs, sin veinte pestañas abiertas.',
        intro: 'Enlaces guardados por categoría, como accesos directos. Es un apartado opcional: actívalo o quítalo en Ajustes → apartados.',
        botones: [
            [guiaBoton('buscar enlace.'), 'Busca por título, web, descripción o categoría; lo demás se esconde al momento.'],
            [guiaBoton('rejilla. lista.'), 'Tarjetas o una fila por enlace. Se recuerda en este dispositivo.'],
            [guiaBoton('nuevo enlace. + categoría.'), 'Guarda un enlace (con descripción si quieres) o crea una categoría para agruparlos.'],
            [guiaBoton('estrella'), 'Lo pasa a favoritos, arriba del todo (hasta 5).'],
            [guiaBoton('···'), 'En un enlace: editar, duplicar, copiar la dirección o eliminar. En una categoría: renombrar, cambiar el color o eliminarla eligiendo adónde van sus enlaces.'],
        ],
        trucos: ['Claude puede guardar un enlace por ti.'],
    },
    {
        id: 'ocio', grupo: 'otros', titulo: 'ocio.',
        lema: 'Lo que lees, ves y juegas.',
        intro: 'Libros, películas, series y videojuegos, con estado, fechas, valoración y notas, y listas propias.',
        botones: [
            [guiaBoton('libros. series. películas. videojuegos. listas.'), 'Cada tipo en su pestaña.'],
            [guiaBoton('importar goodreads. importar letterboxd. importar imdb.'), 'Trae tu historial de esas webs.'],
            [guiaBoton('recomendaciones.'), 'Lo que te han recomendado tus amigos de Bitácora.'],
            [guiaBoton('buscar portadas.'), 'Busca en internet la portada de todo lo que no la tiene en la pestaña. Si no está seguro de cuál es, la tarjeta te ofrece <b>elegir portada.</b> con las coincidencias.'],
            [guiaBoton('portada. (en la ficha)'), 'Cambia la portada, pega el enlace de otra imagen o quítala.'],
        ],
        trucos: ['Al añadir un libro, una serie, una película o un juego, Bitácora busca su portada sola.', 'En el ordenador, pasa el ratón por una tarjeta y pulsa una estrella para valorarla sin abrirla; la mitad izquierda de cada estrella es medio punto. Pulsar la misma nota la quita. En el móvil, desde la ficha.', 'Desde la ficha de una película o un libro puedes recomendarlo a un amigo.', 'Claude puede marcar algo como terminado y valorarlo, y se aplica solo.'],
    },
    {
        id: 'viajes', grupo: 'otros', titulo: 'viajes.',
        lema: 'Cada viaje, con todo dentro.',
        intro: 'Tus viajes y los lugares que quieres visitar. Arriba, tu próximo viaje (o el que estás haciendo) con los días que faltan y cómo vas con los preparativos. Debajo, próximos, completados y lugares. Cada viaje se abre en su gestor.',
        botones: [
            [guiaBoton('buscar.'), 'Busca entre tus viajes por destino, lugares, notas o acompañantes.'],
            [guiaBoton('··· (en cada viaje)'), 'Abrir, editar los datos, duplicar la planificación (lugares, itinerario y listas, sin fechas, reservas ni documentos) o eliminar.'],
            [guiaBoton('Resumen'), 'Acompañantes, notas, gasto total y cifras del viaje.'],
            [guiaBoton('antes de irte.'), 'En el resumen de un viaje que aún no ha acabado (y en su menú «···»): lo que ya tienes apuntado para esas fechas, junto. Preparativos sin marcar, documentos que caducan, exámenes y entregas, eventos, clases, trabajo, tareas, rutinas, cobros, platos y envíos. Cada línea abre lo suyo. Nada se mueve solo: tú decides si pasas una tarea a la víspera o a la vuelta, paras una rutina esos días o quitas un plato, y se puede deshacer. Si paras una rutina durante el viaje y luego cambias las fechas, la pausa se mueve con él.'],
            [guiaBoton('Reservas'), 'Transportes (vuelos, trenes...: compañía, número, horarios, localizador, asiento) y alojamientos (dirección, entrada, salida, reserva).'],
            [guiaBoton('Lugares, Itinerario, Mapa'), 'Sitios que ver, el plan día a día y su mapa.'],
            [guiaBoton('Documentos, Listas'), 'Billetes y reservas en PDF, y listas de preparativos (maleta...).'],
            [guiaBoton('Gastos'), 'Lo que gastaste en el viaje, sacado de Finanzas: los movimientos marcados como «gasto de viaje.» con este viaje o dentro de sus fechas. Total, media por día, reparto por categorías y la lista día a día. «revisar qué gastos son del viaje.» abre la herramienta para marcarlos.'],
            [guiaBoton('Compartir'), 'Envía el viaje a un amigo de Bitácora.'],
        ],
        trucos: ['Pide a Claude que lea los correos de reserva y complete el viaje: transportes, alojamientos e itinerario (pasa por la bandeja ia).'],
    },
    {
        id: 'transporte', grupo: 'otros', titulo: 'transporte.',
        lema: 'El bus de Zaragoza, en directo.',
        intro: 'Tus paradas de bus con los minutos que faltan para cada uno. Se enciende en Ajustes → apartados. Las paradas salen de los datos abiertos del Ayuntamiento y los tiempos, de Avanza (los mismos que en los postes).',
        botones: [
            [guiaBoton('número, calle o línea'), 'Busca la parada: el número del poste (está en la propia parada), el nombre de la calle o una línea («35»). Tócala para ver sus tiempos.'],
            [guiaBoton('cerca de ti.'), 'Las ocho paradas más cercanas a donde estás, con los minutos andando. Tu ubicación no se guarda en ningún sitio.'],
            [guiaBoton('estrella'), 'Guarda la parada en «tus paradas.»: salen arriba, con sus tiempos cargados al entrar. Toca su cabecera para plegarla.'],
            [guiaBoton('número de línea'), 'En una parada guardada, toca el número de la línea que coges (por ejemplo, el 30) y la tarjeta enseñará solo esa; las demás quedan tras «+ n más.». «tu bus.», en el inicio del móvil, también usa solo tus líneas. Vuelve a tocarlo para quitarla.'],
            [guiaBoton('recargar.'), 'Vuelve a pedir los tiempos. También se recargan solos cada 30 segundos mientras miras el apartado.'],
            [guiaBoton('llegas. justo. no llegas.'), 'Si Bitácora sabe dónde estás, compara lo que tardas andando con lo que le falta al bus.'],
        ],
        trucos: ['El tiempo andando es una estimación por la distancia, a paso normal.', 'El tranvía no publica sus tiempos ahora mismo; en cuanto vuelva, sus paradas saldrán en la búsqueda.'],
    },
    {
        id: 'actualizaciones', grupo: 'otros', titulo: 'envíos.',
        lema: 'Tus pedidos por internet, bajo control.',
        intro: 'Lo que compras en AliExpress, Vinted, Amazon, Zara... con su estado en cinco pasos: pedido, enviado, en camino, en reparto y entregado. Con número de seguimiento, Bitácora consulta el transportista cada 2 horas y lo avanza sola (y te avisa). Es un apartado opcional: actívalo en Ajustes → apartados.',
        botones: [
            [guiaBoton('+ pedido.'), 'Qué es, tienda, número de seguimiento, enlace, precio, fecha y llegada estimada.'],
            [guiaBoton('→ siguiente paso'), 'Avanza el estado a mano; queda en su historial.'],
            [guiaBoton('actualizar.'), 'Consulta el transportista ahora mismo en vez de esperar a la siguiente revisión.'],
            [guiaBoton('movimientos.'), 'Cada escaneo del paquete, del más reciente al más antiguo.'],
            [guiaBoton('seguir envío.'), 'Abre la página de seguimiento del transportista (o 17TRACK si no se conoce).'],
            [guiaBoton('copiar. ver pedido. editar.'), 'Copiar el número, abrir el pedido en la tienda y cambiar sus datos o añadir una novedad.'],
            [guiaBoton('ver entregados.'), 'Los que ya llegaron.'],
        ],
        trucos: ['Para Vinted (InPost), pega el enlace de seguimiento del correo de envío en "enlace del pedido".', 'Amazon solo se puede seguir si te da el número del transportista (Correos, SEUR, GLS...); los envíos de Amazon Logistics no.', 'Si pasa la fecha estimada sin llegar, el pedido se marca en granate.'],
    },
    {
        id: 'coleccionables', grupo: 'otros', titulo: 'coleccionables.',
        lema: 'Tu colección y lo que vale.',
        intro: 'Un inventario por categorías con el valor de cada objeto. Para cartas, Bitácora busca su precio de mercado. Es un apartado opcional: actívalo en Ajustes → apartados.',
        botones: [
            [guiaBoton('+ coleccionable. + categoría.'), 'Añade un objeto o una categoría.'],
            [guiaBoton('todas. cartas. ...'), 'Filtra por categoría.'],
            [guiaBoton('buscar, ordenar'), 'Por nombre, set o número, y orden por valor u otros criterios.'],
        ],
    },
    {
        id: 'amigos', grupo: 'otros', titulo: 'social.',
        lema: 'Bitácora con tu gente.',
        intro: 'Todo lo que haces con tus amigos en un sitio: gastos compartidos (como Tricount), eventos que les compartes, quedadas y listas por enlace para quien no usa Bitácora y tu lista de amigos. Las recomendaciones de Ocio y los viajes compartidos también llegan de aquí.',
        pasos: ['En <b>amigos.</b>, genera tu código y compártelo, o escribe el de un amigo: le llegará una solicitud.', 'En <b>gastos.</b>, crea un grupo (un viaje, una cena, el piso) y elige quién está.', 'Cada vez que alguien pague algo, apúntalo con <b>+ gasto.</b>: lo ven y lo editan todos los del grupo.'],
        botones: [
            [guiaBoton('tu gente.'), 'Una ficha por persona con lo que ya hay en Bitácora: su cumpleaños, los planes y viajes juntos, las cuentas de los grupos de gastos y las notas que hablan de ella. Puedes añadir de qué os conocéis, lo que le gusta, lo que es mejor evitar e ideas de regalo. Las personas salen de tus cumpleaños, los acompañantes de tus viajes y tus grupos. Si dos nombres se parecen, pregunta antes de unirlos; si un plan no está claro de quién es, sale en «¿es de esta persona?». Solo lo ves tú y no se envía a nadie. En el iPhone, está arriba del todo en social.'],
            [guiaBoton('+ grupo.'), 'Nombre y quién está: tus amigos de Bitácora y, si hace falta, gente sin cuenta (solo con su nombre).'],
            [guiaBoton('+ gasto.'), 'Título, importe, fecha, quién pagó, categoría y para quién: a partes iguales, por partes (uno paga doble...) o por importes exactos.'],
            [guiaBoton('transferencia. ingreso.'), 'Una transferencia es dinero que alguien da a otro para devolverlo; un ingreso es dinero que entra al grupo (una devolución, una fianza) y se reparte.'],
            [guiaBoton('mis gastos. total del grupo. mi saldo.'), 'Lo que te toca a ti, lo que se ha gastado en total y si te deben (verde) o debes (rojo).'],
            [guiaBoton('saldos. cómo saldar.'), 'Cuánto debe o le deben a cada uno, y la forma de dejarlo a cero con los mínimos pagos. «pagado.» apunta ese pago.'],
            [guiaBoton('compartir un evento.'), 'Manda uno de tus próximos eventos a tus amigos; les llega para añadirlo a su calendario. También desde el botón «compartir.» de cada evento.'],
            [guiaBoton('con un enlace.'), 'Para quien no usa Bitácora: lo abre desde WhatsApp sin cuenta ni app. <b>quedada.</b> propone fechas y cada uno marca si puede; tú eliges y entra en tu calendario. <b>invitación.</b> manda un evento tuyo y te dicen si van (y con cuántos). <b>lista.</b> todos tachan y añaden; lo pendiente lo traes a tu despensa. Desde un viaje, <b>enseñar el plan.</b> Te llega un aviso cada vez que alguien responde.'],
            [guiaBoton('salir del grupo. borrar grupo para todos.'), 'Si sales y ya apareces en algún gasto, sigues con tu nombre para que las cuentas cuadren. Solo quien creó el grupo puede borrarlo.'],
            [guiaBoton('tu perfil. código de amigo'), 'Tu nombre visible, tu foto y una frase sobre ti, que ven tus amigos en su lista; y tu código permanente para conectar. La foto pasa sola a blanco y negro con grano, como todas las de bitácora. También se abre pulsando tu foto en Calendario.'],
        ],
        trucos: ['Los céntimos se reparten para que la suma cuadre siempre exacta.', 'Ideal para pisos compartidos: un grupo que no se cierra nunca y se salda cada mes.'],
    },
    {
        id: 'etiquetas', grupo: 'otros', titulo: 'etiquetas.',
        lema: 'Todo lo que comparte una etiqueta, junto.',
        intro: 'Cualquier entrada puede llevar etiquetas. Aquí ves cada una con cuántas entradas tiene y de qué tipos. Es un apartado opcional: actívalo o quítalo en Ajustes → apartados.',
        botones: [
            [guiaBoton('tarjeta'), 'Abre la etiqueta: sus entradas agrupadas por tipo.'],
            [guiaBoton('ver conexiones. renombrar. eliminar.'), 'Su constelación en Conexiones, cambiarle el nombre en todas partes o quitarla de todo.'],
            [guiaBoton('×'), 'Quita la etiqueta de una sola entrada.'],
        ],
        trucos: ['Usa padre/hijo (por ejemplo «viaje/japón») para agruparlas: la tarjeta de «viaje» enseña sus subetiquetas.'],
    },
    {
        id: 'conexiones', grupo: 'otros', titulo: 'conexiones.',
        lema: 'Cómo se relaciona todo, sin hacer nada.',
        intro: 'Bitácora encuentra sola lo que tiene que ver entre sí: lo que pasó durante cada viaje, los partidos de cada equipo, lo que comparte una persona, una etiqueta, una asignatura o un lugar, y los [[enlaces]] de tus notas. Es un apartado opcional: actívalo o quítalo en Ajustes → apartados.',
        pasos: ['Elige un centro en la columna izquierda (un viaje, un equipo, una persona...).', 'Verás su constelación y, debajo, la lista. Toca cualquier punto para abrir esa entrada.'],
    },
    {
        id: 'cumples', grupo: 'sistema', titulo: 'avisos.',
        lema: 'Los cumpleaños y lo que Bitácora te avisa, en un sitio.',
        intro: 'Arriba, lo que tienes ahora: lo de hoy, lo pendiente y lo de tus amigos. Después, todos los cumpleaños ordenados por cuál llega antes, con cuántos días faltan y cuántos cumple si sabes el año. Debajo, los avisos automáticos para encender o apagar uno a uno. Es lo mismo en la web y en la app del iPhone.',
        pasos: ['Pulsa «+ cumpleaños.» para apuntar uno. Si no sabes el año, marca «no sé el año.» (en el iPhone, apaga «sé el año.»): no se cuenta la edad.', 'Toca un cumpleaños para cambiar el nombre, la fecha o las notas (ideas de regalo), o para borrarlo.', 'En «automáticos.», apaga lo que no quieras recibir. Las notificaciones de cada dispositivo se encienden en Ajustes.'],
    },
    {
        id: 'bandeja', grupo: 'sistema', titulo: 'bandeja ia.',
        lema: 'Lo que Claude propone, esperando tu visto bueno.',
        intro: 'Los cambios que piden Claude o ChatGPT que tocan tu dinero o tus inversiones, o que quitan algo, no se aplican hasta que los validas. El resto (crear, editar, mover o completar) se aplica solo y se puede deshacer aquí. El número en granate del menú es lo que tienes pendiente.',
        botones: [
            [guiaBoton('validar cambio. descartar.'), 'Aplica o rechaza un cambio.'],
            [guiaBoton('validar los N. validar todo.'), 'Por grupo o todos de golpe.'],
            [guiaBoton('ver contenido.'), 'El detalle de lo que se va a aplicar (por ejemplo, las filas de un extracto).'],
            [guiaBoton('historial, deshacer.'), 'Todo lo que ha hecho Claude, con opción de deshacerlo.'],
        ],
    },
    {
        id: 'sugerencias', grupo: 'sistema', titulo: 'sugerencias.',
        lema: 'Tu opinión cuenta.',
        intro: 'Cuenta qué echas en falta o qué cambiarías; llega directamente a quien hace Bitácora. Debajo ves tus sugerencias anteriores.',
    },
    {
        id: 'ajustes', grupo: 'sistema', titulo: 'ajustes.',
        lema: 'Cómo es y cómo se comporta tu Bitácora.',
        intro: 'Agrupados en apariencia, apartados, cuenta, conexiones, herramientas, ayuda y riesgo. Arriba, un buscador y un índice para saltar a cada grupo.',
        botones: [
            [guiaBoton('vengo de otra app.'), 'De dónde puedes traer tus cosas (Google Calendar, Todoist, TickTick, el banco, Goodreads, Letterboxd, IMDb, Anki, notas) y un botón que te lleva al importador de cada una.'],
            [guiaBoton('traer de todoist. traer de ticktick.'), 'En «vengo de otra app.»: sube el CSV que exportan, mira lo que va a entrar y quita lo que no quieras. Entran las tareas sin hacer con su fecha, prioridad y subtareas. Si vuelves a subir el mismo archivo no se duplican.'],
            [guiaBoton('papelera.'), 'En tus datos: lo que borras se queda 30 días y se recupera con un botón. Vaciarla sí es definitivo.'],
            [guiaBoton('invita a un amigo.'), 'Tu código y tu enlace para que alguien pruebe la beta. Cuando entra, los dos desbloqueáis el tema «oliva.».'],
            [guiaBoton('busca un ajuste.'), 'Escribe lo que buscas (tema, avisos, exportar, borrar cuenta...) y solo quedan los ajustes que tienen que ver.'],
            [guiaBoton('semana de ejemplo.'), 'En ayuda: pone una semana inventada para ver cómo se conecta todo, o la quita si ya la tienes. Solo se borra lo del ejemplo.'],
            [guiaBoton('tu cuenta.'), 'La web de Bitácora es gratis y con todas las funciones; las apps de iPhone y Android se compran una vez en su tienda. Los beta testers (quien ya tenía cuenta al abrir la beta) la tendrán así, sin coste, mientras la app exista. En el ordenador lo dice la insignia «beta tester» de arriba.'],
            [guiaBoton('restablecer la barra.'), 'Todos los apartados están siempre disponibles. En el ordenador, la barra lateral enseña arriba los de cada día y guarda el resto en «más apartados.»: el + sube uno y el − (al pasar el ratón) lo devuelve. Este botón vuelve a la barra de serie de tu perfil.'],
            [guiaBoton('tu calendario en otras apps.'), 'Un enlace personal para suscribirte a Bitácora desde Google Calendar, el Calendario del iPhone u Outlook: eventos, cumpleaños, viajes y fechas límite de proyectos, que se actualizan solos. «cambiar enlace» anula el anterior si lo compartiste sin querer.'],
            [guiaBoton('importar calendario.'), 'Al revés: trae a Bitácora otro calendario (archivo .ics o enlace).'],
            [guiaBoton('tamaño de letra en el móvil.'), 'Pequeña, normal, grande o muy grande. Solo en este dispositivo.'],
            [guiaBoton('tus datos: exportar, importar, copias semanales.'), 'Todo en un archivo JSON para guardarlo aparte o recuperarlo, y copias semanales de la nube para volver a una semana anterior.'],
            [guiaBoton('claude y chatgpt.'), 'Desplegable en conexiones: conectar la IA, claves y tareas rápidas con Claude (como revisar el correo de inversión).'],
            [guiaBoton('tema y letra.'), 'Selector visual de tema, tipografía y tamaño de letra en el móvil; se guardan en cada dispositivo.'],
            [guiaBoton('solucionador de errores.'), 'Desplegable en herramientas: exporta cualquier apartado concreto (sin contraseñas ni Vault) para revisarlo con una IA y aplica aquí su archivo de corrección. Enseña qué va a cambiar antes de hacerlo y la última corrección se puede deshacer. «películas en español.» pone el título de España a las películas que Letterboxd trajo en inglés.'],
            [guiaBoton('modo desarrollador.'), 'Enseña funciones ocultas.'],
            [guiaBoton('cerrar sesión en los demás dispositivos.'), 'En cuenta, tus sesiones: saca a los otros móviles y navegadores y aquí sigues dentro.'],
            [guiaBoton('verificación en dos pasos.'), 'Opcional, en cuenta: al entrar pide, además de la contraseña, un código de 6 cifras de una app de tu móvil. Al activarla se te da una clave: guárdala fuera del móvil, porque es lo que te deja entrar si lo pierdes. En la app de iPhone hace falta la versión 3.10.1 o posterior.'],
            [guiaBoton('este no es mi ordenador.'), 'Casilla de la pantalla de entrar: la sesión y lo que recuerda la app duran lo que la ventana y no queda nada en ese ordenador. Hace falta conexión: sin ella no se guarda.'],
            [guiaBoton('cerrar sesión en todas partes.'), 'Cierra tu sesión en todos los dispositivos.'],
        ],
    },
    {
        id: 'seguridad', grupo: 'sistema', titulo: 'tus datos, seguros.',
        lema: 'Nada se pierde.',
        intro: 'Bitácora guarda cada cambio en la nube al momento, combina los de todos tus dispositivos y hace copias de seguridad solas.',
        pasos: [
            'Al borrar algo sale <b>deshacer.</b> y, si se te pasa, está 30 días en Ajustes → tus datos → <b>papelera.</b> Los archivos subidos y lo que compartes con otras personas no pasan por ella: ahí se pregunta antes.',
            'Cada día se hace una copia automática, y cada semana una instantánea completa (se guardan las 12 últimas).',
            'Puedes ver y restaurar copias en Documentos → <b>copias.</b> o en Ajustes → tus datos.',
            'Exporta todo cuando quieras desde Ajustes → tus datos.',
        ],
    },
];

let guiaSeccion = 'bienvenida';
let guiaFiltro = '';

function openGuia(id) {
    if (id) guiaSeccion = id;
    guiaFiltro = '';
    showModal(`<div class="guia" id="guia">${renderGuiaInterior()}</div>`);
    document.querySelector('#modal-container .modal-sheet')?.classList.add('guia-sheet');
    centrarIndiceGuia();
}

function textoPlanoGuia(s) {
    return stripAccents([s.titulo, s.lema, s.intro, ...(s.pasos || []), ...(s.trucos || []), ...(s.botones || []).flat()].join(' ').replace(/<[^>]+>/g, ' ').toLowerCase());
}

function renderGuiaInterior() {
    const q = stripAccents(guiaFiltro.toLowerCase().trim());
    const visibles = GUIA.filter(s => !q || textoPlanoGuia(s).includes(q));
    const actual = GUIA.find(s => s.id === guiaSeccion) || GUIA[0];
    return `
        <div class="guia-cab">
            <div><div class="guia-titulo">guía de bitácora.</div><div class="guia-sub">Cada apartado y cada botón, explicado.</div></div>
            <input class="modal-input guia-buscar" placeholder="buscar en la guía..." value="${escapeHtml(guiaFiltro)}" oninput="guiaFiltro=this.value;const c=this.selectionStart;document.getElementById('guia').innerHTML=renderGuiaInterior();const i=document.querySelector('.guia-buscar');i.focus();i.setSelectionRange(c,c)">
            ${typeof descargarGuiaIA === 'function' ? `<button class="guia-ia" onclick="descargarGuiaIA()" title="Un archivo con toda la guía para pasárselo a ChatGPT, Claude o Gemini"><i class='ico ico-bajar' aria-hidden=true></i> para tu ia.</button>` : ''}
            <button class="guia-cerrar" onclick="closeModal()" aria-label="Cerrar la guía">×</button>
        </div>
        <div class="guia-cuerpo">
            <nav class="guia-indice">
                ${GUIA_GRUPOS.map(g => {
                    const items = visibles.filter(s => s.grupo === g.id);
                    if (!items.length) return '';
                    return `<div class="guia-indice-grupo">${g.titulo}</div>${items.map(s => `<button data-seccion="${s.id}" class="${s.id === actual.id ? 'activo' : ''}" onclick="guiaIr('${s.id}')">${s.titulo}</button>`).join('')}`;
                }).join('') || '<div class="guia-sin">Nada coincide.</div>'}
            </nav>
            <article class="guia-contenido" id="guia-contenido">${renderGuiaSeccion(actual)}</article>
        </div>`;
}

function renderGuiaSeccion(actual) {
    const i = GUIA.indexOf(actual);
    const ant = GUIA[i - 1], sig = GUIA[i + 1];
    return `
        <div class="guia-seccion-grupo">${GUIA_GRUPOS.find(g => g.id === actual.grupo)?.titulo || ''}</div>
        <h2 class="guia-seccion-titulo">${actual.titulo}</h2>
        <div class="guia-lema">${actual.lema}</div>
        <p class="guia-intro">${actual.intro}</p>
        ${actual.pasos?.length ? `<div class="guia-bloque-titulo">cómo se usa.</div><ol class="guia-pasos">${actual.pasos.map(p => `<li>${p}</li>`).join('')}</ol>` : ''}
        ${actual.botones?.length ? `<div class="guia-bloque-titulo">cada botón.</div><div class="guia-botones">${actual.botones.map(([nombre, que]) => `<div class="guia-boton-fila"><div class="guia-boton-nombre">${nombre}</div><div class="guia-boton-que">${que}</div></div>`).join('')}</div>` : ''}
        ${actual.trucos?.length ? `<div class="guia-bloque-titulo">trucos.</div><ul class="guia-trucos">${actual.trucos.map(t => `<li>${t}</li>`).join('')}</ul>` : ''}
        <div class="guia-nav">
            ${ant ? `<button onclick="guiaIr('${ant.id}')"><i class="ico ico-izq" aria-hidden="true"></i> ${ant.titulo}</button>` : '<span></span>'}
            ${sig ? `<button class="sig" onclick="guiaIr('${sig.id}')">${sig.titulo} →</button>` : ''}
        </div>`;
}

// Solo cambia el contenido y la marca del índice: repintar la guía
// entera devolvía el índice a su principio en cada clic.
function guiaIr(id) {
    const actual = GUIA.find(s => s.id === id);
    const contenido = document.getElementById('guia-contenido');
    if (!actual || !contenido) return;
    guiaSeccion = id;
    contenido.innerHTML = renderGuiaSeccion(actual);
    contenido.scrollTop = 0;
    document.querySelectorAll('.guia-indice button').forEach(btn => btn.classList.toggle('activo', btn.dataset.seccion === id));
    centrarIndiceGuia();
}

// Con el índice en fila (móvil), deja la sección activa a la vista
// desplazando solo el índice, nunca el modal ni la página.
function centrarIndiceGuia() {
    const btn = document.querySelector('.guia-indice button.activo');
    const indice = btn?.parentElement;
    if (!btn || !indice) return;
    if (indice.scrollWidth > indice.clientWidth) {
        indice.scrollTo({ left: btn.offsetLeft - (indice.clientWidth - btn.offsetWidth) / 2, behavior: vtReducido() ? 'auto' : 'smooth' });
    } else if (btn.offsetTop < indice.scrollTop || btn.offsetTop + btn.offsetHeight > indice.scrollTop + indice.clientHeight) {
        indice.scrollTo({ top: btn.offsetTop - indice.clientHeight / 2, behavior: vtReducido() ? 'auto' : 'smooth' });
    }
}
