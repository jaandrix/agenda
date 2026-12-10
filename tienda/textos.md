# Ficha de la tienda

Textos para App Store Connect y Google Play Console. Los límites van entre paréntesis; `py tienda/contar.py` los comprueba.

## Nombre (30)

Bitácora

Si Apple dijera que está cogido (hay «Bitacora.io», «Bitacora - Personal Voice Diary»): «Bitácora: tu vida en orden».

## Subtítulo de Apple (30)

Agenda, finanzas y estudios

## Palabras clave de Apple (100)

calendario,planificador,tareas,gastos,presupuesto,hábitos,rutinas,notas,universidad,exámenes,viajes

## Descripción corta de Google (80)

Calendario, tareas, finanzas, estudios y rutinas en un solo sitio tranquilo.

## Texto promocional de Apple (170)

Tu vida entera en una app: el día, el dinero, los estudios y lo que quieres hacer. Sin anuncios, sin suscripción y con la web gratis en el ordenador.

## Descripción larga (4000)

Bitácora reúne tu vida en un solo sitio en vez de repartirla entre diez apps. Un espacio tranquilo y tuyo: nada de anuncios, nada de scroll infinito, nada de ruido.

TU DÍA
• Inicio con lo siguiente que tienes, el tiempo y tu autobús.
• Plan del día con tareas, recurrentes y pendientes sin día. Lo que no haces pasa solo al día siguiente.
• Calendario por día, semana y mes, con un color para cada tipo de cosa.
• Apuntar a la primera: escribe «cena con Marta el viernes a las 21:00» o «café 2,40 €» y Bitácora entiende si es un evento, una tarea o un gasto.

TU DINERO
• Cuentas, movimientos y categorías. Importa el extracto de tu banco.
• Presupuesto del mes, suscripciones y próximos cargos.
• La gráfica de tu patrimonio día a día y tus inversiones.

TUS ESTUDIOS Y TU TRABAJO
• Asignaturas con exámenes y entregas que aparecen en tu plan.
• Horario semanal, repaso con tarjetas y pomodoro.
• Tu carrera por cuatrimestres y tu agenda del trabajo.

Y MÁS
• Rutinas con sus pasos, notas, viajes, despensa con recetas, ocio, proyectos, envíos, documentos y cumpleaños con aviso.
• Gastos compartidos con amigos y listas que se comparten con un enlace.
• Avisos antes de cada evento y un resumen del día.
• Conecta Claude o ChatGPT para pedirle cosas hablando.

TUS DATOS SON TUYOS
• Se sincronizan al momento entre el móvil y el ordenador, y funciona sin conexión.
• Sin anuncios y sin vender datos. Descárgalos o borra tu cuenta cuando quieras.

UN SOLO PAGO
La app se paga una vez. Sin suscripción y sin compras dentro. En el ordenador, appbitacora.es es gratis y con todo.

## Novedades de esta versión

Primera versión en la tienda.

## Datos de la ficha

- Categoría: Productividad (secundaria en Apple: Estilo de vida).
- Edad: 4+ en Apple, PEGI 3 en Google. Sin contenido de usuarios desconocidos (lo social es solo entre amigos con código).
- URL de soporte: https://appbitacora.es/soporte.html
- URL de privacidad: https://appbitacora.es/legal.html#privacidad
- Borrar la cuenta (Google): https://appbitacora.es/borrar-cuenta.html
- Copyright: 2027 Bitácora
- Anuncios: no. Compras dentro de la app: no.

## Etiquetas de privacidad de Apple (y seguridad de los datos de Google)

Datos vinculados a ti, solo para que la app funcione, nunca para rastrear:
- Información de contacto: correo electrónico.
- Contenido del usuario: lo que apuntas, fotos (foto de perfil y adjuntos).
- Identificadores: nombre visible para tus amigos.
Cifrado en tránsito: sí. Se puede pedir el borrado: sí (en la app y en la web).
No se recogen: ubicación, contactos, historial de navegación, identificadores de publicidad, diagnósticos de terceros.

## Notas para la revisión

Cuenta de prueba: el correo de la cuenta de revisión y su contraseña van en el formulario de App Store Connect
(«App Review Information → Sign-in required») y en Play Console («Acceso a la app»), nunca en este repositorio.
Antes de enviar, recargar los datos para que la semana caiga alrededor del día de la revisión:
`SB_SERVICE=<clave service_role> node tienda/cuenta-revision.mjs datos <correo>`.

Texto para el revisor (en inglés, es lo que leen):

> Bitácora is a personal organizer: calendar, daily plan, finances, studies and habits in one place, synced with the
> free web version at appbitacora.es. The demo account already has a week of sample data (events, tasks, expenses,
> two subjects with an exam). There are no in-app purchases or subscriptions: the app is a one-time paid download.
> Features in Settings → connections (Claude/ChatGPT connector, calendar feed) are optional and use the user's own
> accounts on those services.
