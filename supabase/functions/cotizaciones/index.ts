// Edge Function: cotizaciones
//
// Precios de mercado en euros para las posiciones de inversión de Finanzas y búsqueda de activos.
//   { cripto: ['bitcoin'], valores: ['VWCE.DE'] }  →  { cripto: { bitcoin: {eur, cambio24h, moneda, en} }, valores: {...} }
//   { buscar: 'bitcoin' }                          →  { resultados: [{ fuente, id, simbolo, nombre, tipo, mercado? }] }
// Solo pasan nombres de activos, nunca cantidades ni datos de la persona. Exige sesión para que no sea un proxy
// abierto, y lleva un límite por minuto. Despliegue: supabase functions deploy cotizaciones --no-verify-jwt

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.118.0';
import { buscarActivo, preciosCripto, preciosValores } from '../_shared/cotizaciones.ts';

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const ventanas = new Map<string, { inicio: number; n: number }>();
function demasiadas(clave: string, max: number) {
    const ahora = Date.now();
    const v = ventanas.get(clave);
    if (!v || ahora - v.inicio > 60000) { ventanas.set(clave, { inicio: ahora, n: 1 }); if (ventanas.size > 5000) ventanas.clear(); return false; }
    return ++v.n > max;
}

Deno.serve(async req => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);
    const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const { data } = jwt ? await sb.auth.getUser(jwt) : { data: null };
    const uid = data?.user?.id;
    if (!uid) return json({ error: 'Sin sesión' }, 401);
    if (demasiadas(uid, 30)) return json({ error: 'Demasiadas peticiones. Espera un minuto.' }, 429);
    try {
        const b = await req.json().catch(() => ({}));
        if (typeof b.buscar === 'string') return json({ resultados: await buscarActivo(b.buscar) });
        const [cripto, valores] = await Promise.all([
            preciosCripto(Array.isArray(b.cripto) ? b.cripto : []),
            preciosValores(Array.isArray(b.valores) ? b.valores : []),
        ]);
        return json({ cripto, valores });
    } catch (e) {
        console.error(e);
        return json({ error: 'No se han podido traer los precios' }, 500);
    }
});
