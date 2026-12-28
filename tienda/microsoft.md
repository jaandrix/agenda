# Ficha de Microsoft Store

La app que se publica es la web envuelta por PWABuilder: el paquete solo apunta a appbitacora.es, así que los cambios de
la web llegan solos. Hace falta un paquete nuevo únicamente si cambian el nombre, los iconos o `manifest.json`.

## Lo que tiene que cumplir el manifest

`manifest.json` lleva lo obligatorio (nombre, `start_url`, icono de 512, el adaptable aparte) y lo recomendado
(descripción, categorías y capturas de ordenador y de móvil). `pruebas/publicado.mjs` comprueba que cada imagen mide lo
que dice. El `id` no se cambia nunca. Al tocar el manifest se sube su `?v=` en `index.html` y en `app/index.html`.

## Pasos

1. Crear la cuenta de desarrollador en Partner Center (partner.microsoft.com). Es cosa del dueño: pide datos personales.
2. «New product», «MSIX or PWA app» y reservar el nombre **Bitácora**. Si está cogido, «Bitácora, agenda personal».
3. En «Product identity», copiar *Package/Identity/Name*, *Package/Identity/Publisher* y *PublisherDisplayName*.
4. En pwabuilder.com, poner `https://appbitacora.es/app/`, «Package for stores», «Windows», pegar esos tres datos y «Generate».
5. Probar el paquete en el ordenador con el `install.ps1` que trae el zip: abrir, entrar, cerrar y volver a abrir.
6. En la entrega, subir el `.msixbundle` y el `.classic.appxbundle`, y rellenar la ficha con lo de abajo.
7. Precio: gratis. Privacidad: `https://appbitacora.es/legal.html#privacidad`. Soporte: `https://appbitacora.es/soporte.html`.
8. En las notas para quien revisa, la cuenta de revisión (`tienda/cuenta-revision.mjs`), igual que en las otras tiendas.
9. Enviar. La revisión suele tardar uno o dos días laborables.

## Imágenes

`py tienda/microsoft-imagenes.py CARPETA` deja el icono de 300 x 300 y tres capturas PNG. La tienda pide al menos una y
recomienda cuatro. Pie de cada una (200):

- El día, las entregas y lo que viene, de un vistazo.
- Cuentas, movimientos y presupuesto del mes, sin dar las claves del banco.
- Lo mismo en el móvil, al momento.

## Descripción breve (270)

Calendario, tareas, finanzas, estudios y rutinas en un solo sitio tranquilo. Escribes como hablas y cada cosa va a su sitio. Sin anuncios.

## Descripción (10.000)

La «Descripción larga» de `textos.md`, sin el apartado «UN SOLO PAGO» y sin direcciones web, que aquí no se admiten.

## Características (20, de 200 cada una)

- Apuntar como hablas: citas, tareas, gastos y compra en una frase
- Plan del día: lo que no haces pasa solo a mañana
- Calendario por día, semana y mes
- Finanzas con el extracto de tu banco, sin dar tus claves
- Presupuesto del mes, suscripciones y próximos cargos
- Exámenes, entregas y horario de clase
- Rutinas con sus pasos
- Despensa con recetas y lista de la compra
- Viajes, documentos y cumpleaños con aviso
- Gastos y listas compartidos con amigos
- Funciona sin conexión y se pone al día al volver
- Ocultas los apartados que no usas

## Palabras de búsqueda (7)

agenda, calendario, tareas, gastos, estudios, rutinas, planificador

## Novedades (1.500)

La primera vez se deja vacío.
