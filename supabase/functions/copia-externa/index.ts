// Edge Function: copia-externa
//
// Una vez por semana guarda fuera de Supabase una copia cifrada de UNA cuenta, la de COPIA_USUARIO (nunca la de otra
// persona), en el Google Drive de su dueño, a través de su propio script de Google (scripts/copia/drive.gs).
// La clave que la abre no está aquí: ver scripts/copia/LEEME.md.
//
// La llama pg_cron (supabase/sql/copia_externa.sql). Se despliega sin verificación de JWT:
//   supabase functions deploy copia-externa --no-verify-jwt
// Secretos: AVISOS_SECRET (el de pg_cron), COPIA_USUARIO, COPIA_CLAVE_PUBLICA, COPIA_URL y COPIA_TOKEN (los tres
// últimos los pone scripts/copia/preparar.mjs). Sin ellos no hace nada.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.118.0';
import { cifrarCopia, huellaCopia } from './cifrar.ts';

const env = (k: string) => Deno.env.get(k) || '';
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
function igualSeguro(a: string, b: string) {
    let dif = a.length ^ b.length;
    for (let i = 0; i < Math.max(a.length, b.length); i++) dif |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
    return dif === 0;
}

async function copiar() {
    const url = env('COPIA_URL');
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) throw new Error('COPIA_URL no es un script de Google');
    const sb = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));
    const { data: fila, error } = await sb.from('bitacora').select('data').eq('user_id', env('COPIA_USUARIO')).single();
    if (error || !fila?.data || !Object.keys(fila.data).length) throw new Error('no se han podido leer los datos');
    const fecha = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date());
    const contenido = await cifrarCopia(fila.data, env('COPIA_CLAVE_PUBLICA'), fecha);
    const r = await fetch(url, { method: 'POST', body: JSON.stringify({ token: env('COPIA_TOKEN'), fecha, contenido }), signal: AbortSignal.timeout(60000) });
    // Google contesta 200 también cuando el script falla: solo vale si devuelve la huella de lo que ha guardado.
    const res = await r.json().catch(() => null);
    if (res?.huella !== await huellaCopia(contenido)) throw new Error('Drive no ha confirmado la copia');
    return { ok: true, fecha, kb: Math.round(contenido.length / 1024) };
}

Deno.serve(async (req) => {
    if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);
    if (!env('AVISOS_SECRET') || !igualSeguro(req.headers.get('x-internal-secret') || '', env('AVISOS_SECRET'))) return json({ error: 'No autorizado' }, 401);
    if (['COPIA_USUARIO', 'COPIA_CLAVE_PUBLICA', 'COPIA_URL', 'COPIA_TOKEN'].some(k => !env(k))) return json({ sin_configurar: true });
    try { return json(await copiar()); } catch (e) {
        console.error('copia-externa:', (e as Error).message);
        // Una copia que falla en silencio es peor que no tenerla.
        await fetch(`${env('SUPABASE_URL')}/functions/v1/send-push`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-internal-secret': env('INTERNAL_PUSH_SECRET') },
            body: JSON.stringify({ user_id: env('COPIA_USUARIO'), title: 'copia semanal.', body: 'Esta semana no se ha podido guardar la copia en tu Drive.', url: '/app/', tag: 'copia-externa' }) }).catch(() => {});
        return json({ error: (e as Error).message }, 500);
    }
});
