// Precios de mercado en euros para las posiciones de inversión de Finanzas.
// Cripto: CoinGecko (API pública, sin clave). Acciones, ETF y fondos: Yahoo Finance (sin clave; no es una API
// oficial, así que si falla se devuelve null y la app se queda con el último precio que tenía).
// Lo usan la función `cotizaciones` (la web) y `bitacora-mcp` (el conector, para dar la cartera al día).

const UA = { 'User-Agent': 'Mozilla/5.0 (Bitacora)' };
const CACHE_MS = 60_000;
const cache = new Map<string, { en: number; v: unknown }>();

async function json(url: string) {
    const r = await fetch(url, { headers: UA });
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    return await r.json();
}

async function cacheado<T>(clave: string, f: () => Promise<T>): Promise<T> {
    const c = cache.get(clave);
    if (c && Date.now() - c.en < CACHE_MS) return c.v as T;
    const v = await f();
    cache.set(clave, { en: Date.now(), v });
    if (cache.size > 2000) cache.clear();
    return v;
}

export type Precio = { eur: number; cambio24h: number | null; moneda: string; en: string } | null;

export async function preciosCripto(ids: string[]): Promise<Record<string, Precio>> {
    const limpios = [...new Set(ids.map(i => String(i).toLowerCase().replace(/[^a-z0-9-]/g, '')).filter(Boolean))].slice(0, 60);
    if (!limpios.length) return {};
    const d: any = await cacheado('cg:' + limpios.sort().join(','), () =>
        json(`https://api.coingecko.com/api/v3/simple/price?ids=${limpios.join(',')}&vs_currencies=eur&include_24hr_change=true&include_last_updated_at=true`)).catch(() => ({}));
    return Object.fromEntries(limpios.map(id => [id, d?.[id]?.eur ? {
        eur: Number(d[id].eur), cambio24h: d[id].eur_24h_change ?? null, moneda: 'EUR',
        en: new Date((d[id].last_updated_at || Date.now() / 1000) * 1000).toISOString(),
    } : null]));
}

async function yahooMeta(simbolo: string) {
    const d: any = await cacheado('yh:' + simbolo, () => json(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(simbolo)}?range=1d&interval=1d`));
    return d?.chart?.result?.[0]?.meta || null;
}

// Cuántos euros vale una unidad de la moneda (GBp son peniques: centésimas de libra).
async function aEuros(moneda: string): Promise<number | null> {
    const m = String(moneda || 'EUR');
    if (m === 'EUR') return 1;
    if (m === 'GBp' || m === 'GBX') { const g = await aEuros('GBP'); return g === null ? null : g / 100; }
    const meta = await yahooMeta(`${m.toUpperCase()}EUR=X`).catch(() => null);
    return meta?.regularMarketPrice ? Number(meta.regularMarketPrice) : null;
}

export async function preciosValores(simbolos: string[]): Promise<Record<string, Precio>> {
    const limpios = [...new Set(simbolos.map(s => String(s).toUpperCase().replace(/[^A-Z0-9.\-=^]/g, '')).filter(Boolean))].slice(0, 40);
    const fuera = await Promise.all(limpios.map(async s => {
        try {
            const meta = await yahooMeta(s);
            const precio = Number(meta?.regularMarketPrice);
            if (!precio) return [s, null];
            const cambio = await aEuros(meta.currency);
            if (cambio === null) return [s, null];
            const previo = Number(meta.chartPreviousClose);
            return [s, {
                eur: Math.round(precio * cambio * 1e6) / 1e6,
                cambio24h: previo ? (precio - previo) / previo * 100 : null,
                moneda: meta.currency || 'EUR',
                en: new Date((meta.regularMarketTime || Date.now() / 1000) * 1000).toISOString(),
            }];
        } catch { return [s, null]; }
    }));
    return Object.fromEntries(fuera);
}

// Para elegir el activo al apuntarlo: cripto en CoinGecko y el resto en Yahoo (también por ISIN).
export async function buscarActivo(texto: string) {
    const q = String(texto || '').trim().slice(0, 60);
    if (q.length < 2) return [];
    const [cg, yh]: any[] = await Promise.all([
        cacheado('cgq:' + q.toLowerCase(), () => json(`https://api.coingecko.com/api/v3/search?query=${encodeURIComponent(q)}`)).catch(() => null),
        cacheado('yhq:' + q.toLowerCase(), () => json(`https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=8&newsCount=0`)).catch(() => null),
    ]);
    const TIPOS: Record<string, string> = { EQUITY: 'accion', ETF: 'etf', MUTUALFUND: 'fondo', INDEX: 'indice', CRYPTOCURRENCY: 'cripto' };
    return [
        ...(cg?.coins || []).slice(0, 5).map((c: any) => ({ fuente: 'coingecko', id: c.id, simbolo: String(c.symbol || '').toUpperCase(), nombre: c.name, tipo: 'cripto' })),
        ...(yh?.quotes || []).filter((x: any) => TIPOS[x.quoteType] && x.quoteType !== 'CRYPTOCURRENCY' && x.quoteType !== 'INDEX')
            .slice(0, 8).map((x: any) => ({ fuente: 'yahoo', id: x.symbol, simbolo: x.symbol, nombre: x.longname || x.shortname || x.symbol, tipo: TIPOS[x.quoteType], mercado: x.exchDisp || x.exchange })),
    ];
}

// Precios de todas las posiciones de las cuentas de inversión, por «fuente:id».
export async function preciosDePosiciones(cuentas: any[]): Promise<Record<string, Precio>> {
    const pos = (cuentas || []).flatMap((a: any) => Array.isArray(a?.posiciones) ? a.posiciones : []);
    const cg = pos.filter((p: any) => p?.fuente === 'coingecko').map((p: any) => p.idPrecio);
    const yh = pos.filter((p: any) => p?.fuente === 'yahoo').map((p: any) => p.idPrecio);
    const [a, b] = await Promise.all([preciosCripto(cg), preciosValores(yh)]);
    return { ...Object.fromEntries(Object.entries(a).map(([k, v]) => ['coingecko:' + k, v])), ...Object.fromEntries(Object.entries(b).map(([k, v]) => ['yahoo:' + k, v])) };
}
