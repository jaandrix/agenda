-- Lectura por cambios (26-12-2026). Ejecutar entero en Supabase, SQL Editor. Se puede repetir sin problema.
--
-- Cada guardado de la web bajaba el documento entero para fusionarlo con lo local. Esta función recibe las huellas de lo
-- último que leyó el cliente y devuelve todas las actuales, pero solo el contenido de las claves que han cambiado. La
-- huella es la misma que da leer_bitacora() y la que comprueba guardar_bitacora(). Sin fila todavía, devuelve null.

create or replace function public.leer_bitacora_cambios(p_huellas jsonb)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
    select jsonb_build_object(
        'data', coalesce(jsonb_object_agg(h.key, h.value) filter (where h.huella is distinct from (p_huellas ->> h.key)), '{}'::jsonb),
        'huellas', coalesce(jsonb_object_agg(h.key, h.huella) filter (where h.key is not null), '{}'::jsonb)
    )
    from bitacora b
    left join lateral (select e.key, e.value, md5(e.value::text) as huella from jsonb_each(b.data) e) h on true
    where b.user_id = auth.uid()
    group by b.user_id;
$$;

revoke execute on function public.leer_bitacora_cambios(jsonb) from public, anon;
grant execute on function public.leer_bitacora_cambios(jsonb) to authenticated;
