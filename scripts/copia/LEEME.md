# Copia semanal cifrada en tu Drive

Los lunes de madrugada, el servidor cifra los datos de **tu** cuenta y los guarda en tu Google Drive, en la carpeta
«Bitácora, copias» (las 12 últimas). Si falla, te llega un aviso; si pasan nueve días sin copia, te escribe tu propio Drive.
Van todos los datos de la app, pero no los archivos subidos (PDF y fotos).

**La clave privada es lo único que abre las copias.** Se crea en tu ordenador y no está en ningún otro sitio. Guárdala en dos
lugares que no sean ese Drive (por ejemplo, un USB y tu gestor de contraseñas). Si la pierdes, las copias no sirven.

## Ponerla en marcha (unos cinco minutos)

1. En la carpeta del repositorio: `node scripts/copia/preparar.mjs "$HOME\Documents\Bitacora-Clave"`
2. Abre script.google.com, «Nuevo proyecto», borra lo que sale y pega entero `script-para-google.txt`, que está en esa carpeta.
3. Arriba, elige la función `preparar` y pulsa «Ejecutar». Google pide permiso para tu Drive, los activadores y enviarte correo.
   Avisa de que la app no está verificada porque es tuya: «Configuración avanzada» y sigue.
4. «Implementar», «Nueva implementación», tipo «Aplicación web». Ejecutar como: tú. Quién tiene acceso: cualquier usuario.
   (Hace falta para que llegue el servidor; sin el token el script no guarda nada.) Copia la dirección que acaba en `/exec`.
5. `node scripts/copia/preparar.mjs "$HOME\Documents\Bitacora-Clave" "LA_DIRECCIÓN"`
6. Borra `script-para-google.txt` y `ajustes.json`: ya no hacen falta. Guarda la clave en dos sitios.

## Hacer una copia ahora

En el SQL Editor de Supabase, ejecuta lo que lleva dentro el trabajo: `select command from cron.job where jobname = 'copia-externa'`.

## Abrir una copia

`node scripts/copia/abrir.mjs "la-copia.cifrada.json" "clave-privada-bitacora.pem"` y, en Bitácora, Ajustes, tus datos, «importar.».
Importar cambia lo que hay en la cuenta por lo de la copia. El archivo abierto no lleva cifrado: bórralo al acabar.
