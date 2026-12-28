// Los avisos de los eventos con hora. Aparte de index.ts para poder probarlos sin red (pruebas/eventos-repetidos.mjs).
import { eventosDelDia, sumarDiasIso } from '../_shared/repeticion.ts';

export const ZONA = 'Europe/Madrid';
export interface AvisoEvento { clave: string; tipo: string; prioridad: number; titulo: string; texto: string; url: string }

const pared = (ahora: Date) => Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(ahora).map(x => [x.type, x.value]));

// Minutos desde ahora hasta una fecha y hora de Madrid. Las dos se tratan
// como horas "de pared" de Madrid, así no hace falta conocer su desfase.
export function minutosHasta(fecha: string, hora: string, ahora = new Date()) {
    const p = pared(ahora);
    const [h, m] = hora.split(':').map(Number);
    const [y, mo, d] = fecha.split('-').map(Number);
    return Math.round((Date.UTC(y, mo - 1, d, h, m) - Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute)) / 60000);
}

// Igual que avisosDeEvento en js/calendario.js: sin `avisos`, una hora antes.
// deno-lint-ignore no-explicit-any
export function antelaciones(e: any): number[] {
    if (e?.sinAviso) return [];
    const l = [...new Set((Array.isArray(e?.avisos) ? e.avisos : []).filter((n: unknown) => Number.isFinite(n) && Number(n) >= 0 && Number(n) <= 10080))] as number[];
    return l.length ? l.sort((a, b) => a - b) : [60];
}

// El aviso que toca ahora: el más cercano de los elegidos que ya haya llegado. Con pasadas cada 5 minutos, el de una hora
// llega entre 55 y 60 minutos antes. Hasta una hora, un evento apuntado tarde avisa igual (como siempre); los de más
// antelación solo valen media hora, para no decir «mañana» de algo apuntado hoy.
export function avisoQueToca(e: unknown, faltan: number): number | null {
    const toca = antelaciones(e).find(a => faltan <= (a === 0 ? 2 : a));
    if (toca === undefined) return null;
    if (toca === 0) return faltan > -10 ? 0 : null;
    if (faltan <= 0) return null;
    return toca <= 60 || faltan > toca - 30 ? toca : null;
}

const cuanto = (a: number, m: number) => a === 0 ? 'Empieza ahora'
    : a >= 1440 ? (a === 1440 ? 'Mañana' : a === 10080 ? 'En una semana' : `En ${Math.round(a / 1440)} días`)
    : m >= 115 ? `Empieza en ${Math.round(m / 60)} horas` : m >= 55 && m <= 60 ? 'Empieza en una hora' : `Empieza en ${m} minutos`;

// La clave lleva la fecha y la hora: si el evento se mueve, se vuelve a avisar. La de una hora es la de siempre, para no
// repetir el aviso a nadie al desplegar esto.
// deno-lint-ignore no-explicit-any
export function avisosEventos(data: any, titulo: (t: unknown) => string, ahora = new Date()): AvisoEvento[] {
    const p = pared(ahora), hoy = `${p.year}-${p.month}-${p.day}`;
    // Solo los eventos que pueden avisar, y los días a los que llega el aviso de más antelación.
    // deno-lint-ignore no-explicit-any
    const lista = (data?.entries || []).filter((e: any) => e?.type === 'event' && !e.calendarLog && !e.sinAviso && !/^(weekly_task_done_|planner_done_|recurring_done_)/.test(e.id || '') && /^\d{1,2}:\d{2}$/.test(e.time || ''));
    const res: AvisoEvento[] = [];
    for (let k = -1; k <= 8; k++) {
        for (const e of eventosDelDia(lista, sumarDiasIso(hoy, k))) {
            const m = minutosHasta(e.date, e.time, ahora), a = avisoQueToca(e, m);
            if (a === null) continue;
            res.push({
                clave: `evento:${e.id}:${e.date}T${e.time}${a === 60 ? '' : ':' + a}`, tipo: 'eventos', prioridad: 0, titulo: titulo(e.title),
                texto: `${cuanto(a, m)}, a las ${e.time}${e.place ? `, ${e.place}` : ''}.`, url: '/',
            });
        }
    }
    return res;
}
