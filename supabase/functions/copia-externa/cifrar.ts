// Cifra la copia para que solo la abra quien tiene la clave privada (scripts/copia/abrir.mjs). Cada copia lleva su propia
// clave AES-256, cifrada con la RSA pública: ni este servidor ni Google pueden leer lo que ya se ha guardado.
const b64 = (b: ArrayBuffer | Uint8Array) => { const u = new Uint8Array(b as ArrayBuffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };

export async function cifrarCopia(datos: unknown, clavePublica: string, fecha: string) {
    const rsa = await crypto.subtle.importKey('spki', Uint8Array.from(atob(clavePublica), c => c.charCodeAt(0)), { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt']);
    const aes = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const gz = await new Response(new Blob([JSON.stringify(datos)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
    const cifrado = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(fecha) }, aes, gz);
    const clave = await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, rsa, await crypto.subtle.exportKey('raw', aes));
    return JSON.stringify({ bitacora: 'copia-cifrada', v: 1, fecha, clave: b64(clave), iv: b64(iv), datos: b64(cifrado) });
}
export async function huellaCopia(texto: string) {
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto)))].map(b => b.toString(16).padStart(2, '0')).join('');
}
