-- Los enlaces del conector de IA caducan al año. Idempotente; va después de
-- conector_ia.sql y conector_permisos.sql.
--
-- Los que ya existen no se cortan: `add column ... default` les pone a todos
-- la fecha de un año a partir del momento en que se ejecuta esto. Volver a
-- ejecutarlo no la mueve.
--
-- La mira solo bitacora-mcp (vacía = no caduca). Los enlaces de Siri, el
-- correo y BiblioTec también tienen fila aquí, pero sus funciones no miran
-- esta columna y siguen sin caducar.
--
-- La fecha no se puede cambiar desde la app escribiendo en la tabla (los
-- permisos por columna de conector_permisos.sql no la incluyen): se renueva
-- con renovar_conector, que siempre da un año desde hoy, y solo a su dueño.

alter table conector_tokens add column if not exists caduca timestamptz default (now() + interval '1 year');

create or replace function renovar_conector(p_hash text)
returns timestamptz
language sql
security definer
set search_path = public
as $$
    update conector_tokens
       set caduca = now() + interval '1 year'
     where token_hash = p_hash
       and user_id = auth.uid()
       and nombre not in ('siri', 'correo', 'bibliotec')
    returning caduca;
$$;

revoke all on function renovar_conector(text) from public, anon;
grant execute on function renovar_conector(text) to authenticated;
