// Prepara la copia semanal cifrada en Google Drive. Los pasos, en LEEME.md.
//   node scripts/copia/preparar.mjs <carpeta>              crea la clave y el script de Google con su token
//   node scripts/copia/preparar.mjs <carpeta> <url>        conecta el servidor con ese script
import { execFileSync } from 'node:child_process';
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url)), raiz = resolve(aqui, '../..');
const [destino, url] = process.argv.slice(2);
if (!destino) { console.log('Falta la carpeta donde guardar la clave.'); process.exit(1); }
const carpeta = resolve(destino);
// El repositorio es público: la clave no puede acabar dentro.
if (!relative(raiz, carpeta).startsWith('..') && !/^[a-z]:/i.test(relative(raiz, carpeta))) { console.log('Elige una carpeta fuera del repositorio.'); process.exit(1); }
const privada = join(carpeta, 'clave-privada-bitacora.pem'), ajustes = join(carpeta, 'ajustes.json');

if (!url) {
    if (existsSync(privada)) { console.log('Ahí ya hay una clave y no la cambio: sin ella no se abren las copias que tengas.'); process.exit(1); }
    mkdirSync(carpeta, { recursive: true });
    const k = generateKeyPairSync('rsa', { modulusLength: 4096 }), token = randomBytes(32).toString('hex');
    writeFileSync(privada, k.privateKey.export({ type: 'pkcs8', format: 'pem' }));
    writeFileSync(ajustes, JSON.stringify({ publica: k.publicKey.export({ type: 'spki', format: 'der' }).toString('base64'), token }));
    writeFileSync(join(carpeta, 'script-para-google.txt'), readFileSync(join(aqui, 'drive.gs'), 'utf8').replace('PON_AQUI_EL_TOKEN', token));
    console.log(`Hecho, en ${carpeta}. Ahora pega script-para-google.txt en script.google.com.`);
} else {
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) { console.log('Esa dirección no es la de la aplicación web (acaba en /exec).'); process.exit(1); }
    const { publica, token } = JSON.parse(readFileSync(ajustes, 'utf8')), tmp = join(carpeta, 'secretos.tmp');
    try {
        writeFileSync(tmp, `COPIA_CLAVE_PUBLICA=${publica}\nCOPIA_URL=${url}\nCOPIA_TOKEN=${token}\n`);
        execFileSync('supabase', ['secrets', 'set', '--project-ref', 'avdqtnukgbejorieuunj', '--env-file', tmp], { stdio: ['ignore', 'ignore', 'inherit'] });
    } finally { rmSync(tmp, { force: true }); }
    console.log('Conectado. La primera copia sale el próximo lunes de madrugada; para hacerla ya, mira LEEME.md.');
}
