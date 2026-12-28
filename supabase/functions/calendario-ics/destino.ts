// A qué direcciones puede ir calendario-ics: solo a internet, nunca a una red interna. Aparte de index.ts para probarlo
// sin red (pruebas/calendario-ics.mjs).

function ipv4Publica(ip: string) {
    const p = ip.split('.').map(Number);
    if (p.length !== 4 || p.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return false;
    const [a, b, c] = p;
    return !(a === 0 || a === 10 || a === 127 || a >= 224 ||
        (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
        (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 0 && (c === 0 || c === 2)) ||
        (a === 192 && b === 88 && c === 99) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) ||
        (a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113));
}

// Los ocho grupos de una IPv6, o null si no lo es.
function grupos(ip: string): number[] | null {
    let v = ip.toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
    const v4 = /^(.*:)(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(v);
    if (v4) {
        const n = v4.slice(2).map(Number);
        if (n.some(x => x > 255)) return null;
        v = `${v4[1]}${((n[0] << 8) | n[1]).toString(16)}:${((n[2] << 8) | n[3]).toString(16)}`;
    }
    const lados = v.split('::');
    if (lados.length > 2) return null;
    const leer = (s: string) => s ? s.split(':') : [];
    const ini = leer(lados[0]), fin = leer(lados[1] ?? '');
    const faltan = 8 - ini.length - fin.length;
    if (lados.length === 2 ? faltan < 1 : faltan !== 0) return null;
    const todos = [...ini, ...Array(lados.length === 2 ? faltan : 0).fill('0'), ...fin];
    return todos.every(g => /^[\da-f]{1,4}$/.test(g)) ? todos.map(g => parseInt(g, 16)) : null;
}

function ipv6Publica(ip: string) {
    const g = grupos(ip);
    if (!g) return false;
    const dentro = ipv4Publica(`${g[6] >> 8}.${g[6] & 255}.${g[7] >> 8}.${g[7] & 255}`);
    // Las que llevan una IPv4 dentro valen lo que valga esa.
    if (g.slice(0, 5).every(x => x === 0) && g[5] === 0xffff) return dentro;
    if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every(x => x === 0)) return dentro;
    // Lo demás, solo del rango que se usa en internet y sin sus bloques reservados.
    if (g[0] < 0x2000 || g[0] > 0x3fff) return false;
    return !((g[0] === 0x2001 && (g[1] < 0x200 || g[1] === 0xdb8)) || g[0] === 0x2002 || (g[0] === 0x3fff && g[1] < 0x1000));
}

export const ipPublica = (ip: string) => ip.includes(':') ? ipv6Publica(ip) : ipv4Publica(ip);

export type Resolver = (host: string, tipo: 'A' | 'AAAA') => Promise<string[]>;

export async function destinoPublico(url: URL, resolver?: Resolver): Promise<boolean> {
    const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase();
    if (!host || host === 'localhost' || /\.(localhost|internal|local)$/.test(host)) return false;
    if (host.includes(':') || /^\d+(?:\.\d+){3}$/.test(host)) return ipPublica(host);
    // Si el entorno no deja resolver DNS, queda la comprobación del nombre en vez de bloquear todos los calendarios.
    if (!resolver) return true;
    const [a, aaaa] = await Promise.all([resolver(host, 'A').catch(() => []), resolver(host, 'AAAA').catch(() => [])]);
    const ips = [...a, ...aaaa];
    return ips.length > 0 && ips.every(ipPublica);
}
