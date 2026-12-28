// Los .ics de /herramientas/calendario-escolar/, sacados de PROFE_CALENDARIOS (js/bajo-demanda/profesorado.js): ahí se
// cambian las fechas y aquí se regeneran con «node scripts/calendarios-ics.mjs». Lo vigila pruebas/calendario-escolar.mjs.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const raiz = new URL('..', import.meta.url);
export const CARPETA = 'herramientas/calendario-escolar/';
export const ETAPAS = { eso: ['infantil-primaria-eso', 'infantil, primaria y ESO'], bach: ['bachillerato', 'bachillerato'], fp: ['fp', 'FP presencial'] };

export function calendarios() {
    const js = readFileSync(new URL('js/bajo-demanda/profesorado.js', raiz), 'utf8');
    return new Function(js.match(/const PROFE_CALENDARIOS = \{[\s\S]*?\r?\n\};/)[0] + 'return PROFE_CALENDARIOS;')();
}

const compacta = iso => iso.replaceAll('-', '');
export const suma = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const escapa = t => t.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');
// RFC 5545: ninguna línea pasa de 75 octetos; lo que sobra sigue en la siguiente, que empieza por un espacio.
function dobla(linea) {
    const trozos = [];
    let t = '', n = 0;
    for (const c of linea) {
        const b = Buffer.byteLength(c);
        if (n + b > 74) { trozos.push(t); t = ''; n = 0; }
        t += c; n += b;
    }
    return [...trozos, t].join('\r\n ');
}

export function hacerIcs(clave, cal, etapa) {
    const [archivo, texto] = ETAPAS[etapa];
    // Todo el día y sin ocupar: DTEND es el día siguiente al último.
    const evento = (id, desde, hasta, titulo, nota) => ['BEGIN:VEVENT', `UID:${clave}-${id}@appbitacora.es`, 'DTSTAMP:20261228T000000Z',
        `DTSTART;VALUE=DATE:${compacta(desde)}`, `DTEND;VALUE=DATE:${compacta(suma(hasta, 1))}`, `SUMMARY:${escapa(titulo)}`,
        ...(nota ? [`DESCRIPTION:${escapa(nota)}`] : []), 'TRANSP:TRANSPARENT', 'END:VEVENT'];
    const lineas = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Bitacora//Calendario escolar//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
        `X-WR-CALNAME:${escapa(`Calendario escolar. ${cal.nombre}`)}`, 'X-WR-TIMEZONE:Europe/Madrid',
        ...evento(`inicio-${etapa}`, cal.inicio[etapa], cal.inicio[etapa], `Empiezan las clases (${texto})`, cal.fuente),
        ...cal.dias.flatMap(([a, b, n]) => evento(compacta(a), a, b, /lectivo/i.test(n) ? n : `Sin clase: ${n}`, /\(local\)/.test(n) ? 'Fiesta local de la ciudad de Zaragoza. Confírmala en tu centro.' : '')),
        ...evento('fin', cal.fin, cal.fin, 'Último día de clase', ''), 'END:VCALENDAR'];
    return { archivo: `${CARPETA}${clave}-${archivo}.ics`, texto: lineas.map(dobla).join('\r\n') + '\r\n' };
}

export const todos = () => Object.entries(calendarios()).flatMap(([clave, cal]) => Object.keys(ETAPAS).map(e => hacerIcs(clave, cal, e)));

if (process.argv[1] === fileURLToPath(import.meta.url)) for (const { archivo, texto } of todos()) { writeFileSync(new URL(archivo, raiz), texto); console.log(archivo); }
