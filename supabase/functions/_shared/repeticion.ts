// Eventos que se repiten: la misma cuenta que js/calendario.js (repiteToca), para lo que corre en el servidor.
// `repite`: { cada: 'dia' | 'semana' | 'mes' | 'anio', dias: [0-6, domingo es 0], hasta, salvo: [fechas], ancla }.
// `date` es el primer día. Si se cambia algo, en los dos sitios (pruebas/eventos-repetidos.mjs los compara).

const partes = (iso: string) => iso.split('-').map(Number);
const diaSemana = (iso: string) => new Date(iso + 'T12:00:00Z').getUTCDay();
const ultimoDelMes = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
export const esFechaIso = (s: unknown): s is string => /^\d{4}-\d{2}-\d{2}$/.test(String(s ?? ''));
export function sumarDiasIso(iso: string, n: number) {
    const d = new Date(iso + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
}

// deno-lint-ignore no-explicit-any
export function repiteToca(e: any, iso: string): boolean {
    const r = e?.repite, base = String(e?.date || '');
    if (!r || !esFechaIso(base) || iso < base) return false;
    if (iso === base) return true;
    if ((r.hasta && iso > r.hasta) || (Array.isArray(r.salvo) && r.salvo.includes(iso))) return false;
    if (r.cada === 'dia') return true;
    if (r.cada === 'semana') return (Array.isArray(r.dias) && r.dias.length ? r.dias : [diaSemana(base)]).includes(diaSemana(iso));
    const ancla = esFechaIso(r.ancla) ? r.ancla : base;
    const [y, m, d] = partes(iso), [, am, ad] = partes(ancla);
    if (r.cada === 'mes') return d === Math.min(ad, ultimoDelMes(y, m));
    if (r.cada === 'anio') return m === am && d === Math.min(ad, ultimoDelMes(y, m));
    return false;
}

// Los eventos de un día: los suyos y los que se repiten y caen en él (como copia con esa fecha).
// deno-lint-ignore no-explicit-any
export function eventosDelDia(entries: any[], iso: string): any[] {
    return (entries || []).filter(e => e?.type === 'event' && (e.date === iso || (e.repite && repiteToca(e, iso)))).map(e => e.date === iso ? e : { ...e, date: iso });
}

// La regla de una serie para un .ics. Los días 29 a 31 se piden como «el último de los que haya hasta ese».
// deno-lint-ignore no-explicit-any
export function reglaIcs(e: any, conHora: boolean, zona: string): string[] {
    const r = e?.repite;
    const FREQ: Record<string, string> = { dia: 'DAILY', semana: 'WEEKLY', mes: 'MONTHLY', anio: 'YEARLY' };
    if (!r || !FREQ[r.cada]) return [];
    const trozos = [`FREQ=${FREQ[r.cada]}`];
    const [, am, ad] = partes(esFechaIso(r.ancla) ? r.ancla : e.date);
    const cortos = (d: number) => `BYMONTHDAY=${Array.from({ length: d - 27 }, (_, i) => 28 + i).join(',')};BYSETPOS=-1`;
    if (r.cada === 'semana' && Array.isArray(r.dias) && r.dias.length) trozos.push('BYDAY=' + r.dias.filter((d: unknown) => Number.isInteger(d) && Number(d) >= 0 && Number(d) <= 6).map((d: number) => ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][d]).join(','));
    if (r.cada === 'mes') trozos.push(ad > 28 ? cortos(ad) : `BYMONTHDAY=${ad}`);
    if (r.cada === 'anio' && am === 2 && ad === 29) trozos.push('BYMONTH=2', cortos(29));
    if (esFechaIso(r.hasta)) trozos.push(`UNTIL=${conHora ? finDelDiaUtc(r.hasta, zona) : r.hasta.replace(/-/g, '')}`);
    const lineas = [`RRULE:${trozos.join(';')}`];
    const salvo = (Array.isArray(r.salvo) ? r.salvo : []).filter(esFechaIso);
    if (salvo.length) {
        const hora = conHora ? `T${String(e.time).replace(':', '').padStart(4, '0')}00` : '';
        lineas.push(`EXDATE;${conHora ? `TZID=${zona}` : 'VALUE=DATE'}:${salvo.map((f: string) => f.replace(/-/g, '') + hora).join(',')}`);
    }
    return lineas;
}

// UNTIL va en UTC cuando el evento tiene hora: el final de ese día en la zona del calendario.
function finDelDiaUtc(iso: string, zona: string) {
    const pared = Date.UTC(partes(iso)[0], partes(iso)[1] - 1, partes(iso)[2], 23, 59, 59);
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).formatToParts(new Date(pared)).map(x => [x.type, x.value]));
    const desfase = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - pared;
    return new Date(pared - desfase).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
}
