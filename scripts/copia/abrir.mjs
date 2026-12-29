// Abre una copia cifrada: node scripts/copia/abrir.mjs <copia.cifrada.json> <clave-privada-bitacora.pem> [salida.json]
// El resultado se importa en Bitácora, Ajustes, tus datos, «importar.».
import { constants, createDecipheriv, privateDecrypt } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';

export function abrirCopia(texto, pem) {
    const c = JSON.parse(texto);
    if (c.bitacora !== 'copia-cifrada' || c.v !== 1) throw new Error('Este archivo no es una copia cifrada de Bitácora.');
    const b = x => Buffer.from(x, 'base64'), datos = b(c.datos);
    const clave = privateDecrypt({ key: pem, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, b(c.clave));
    const d = createDecipheriv('aes-256-gcm', clave, b(c.iv));
    d.setAAD(Buffer.from(c.fecha));
    d.setAuthTag(datos.subarray(-16));
    return JSON.parse(gunzipSync(Buffer.concat([d.update(datos.subarray(0, -16)), d.final()])).toString('utf8'));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const [copia, pem, salida] = process.argv.slice(2);
    if (!copia || !pem) { console.log('Uso: node scripts/copia/abrir.mjs <copia> <clave privada> [salida.json]'); process.exit(1); }
    const donde = salida || copia.replace(/\.cifrada\.json$/, '') + '.abierta.json', datos = abrirCopia(readFileSync(copia, 'utf8'), readFileSync(pem, 'utf8'));
    writeFileSync(donde, JSON.stringify(datos), { flag: 'wx' });
    console.log(`Abierta: ${donde} (${(datos.entries || []).length} entradas). No lleva cifrado: bórrala al acabar.`);
}
