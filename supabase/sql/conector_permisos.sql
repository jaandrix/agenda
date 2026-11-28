-- Permisos y límites por conexión del conector de IA (3.5).
-- Idempotente: se puede ejecutar varias veces sin perder datos.
--
-- permisos: lo que puede hacer cada enlace en bitacora-mcp.
--   leer   consultar agenda, apartados, búsquedas...
--   anadir crear cosas nuevas
--   editar cambiar o borrar lo que ya existe (dinero y borrados siguen
--          esperando en la bandeja, como antes)
--   dinero ver o apuntar Finanzas (se suma a los otros)
-- Las filas que ya existían reciben los cuatro: nadie pierde lo que tenía.
-- Los enlaces siri, correo y bibliotec no usan esta columna (sus funciones
-- solo miran el nombre) y los usuarios no pueden cambiarlos.
--
-- Límites: conector_contar (solo el service role) cuenta las llamadas a
-- herramientas por minuto y los cambios del día (hora de Madrid).

alter table conector_tokens add column if not exists permisos text[] not null default array['leer', 'anadir', 'editar', 'dinero'];
alter table conector_tokens add column if not exists limite_minuto integer not null default 60;
alter table conector_tokens add column if not exists limite_altas_dia integer not null default 200;
alter table conector_tokens add column if not exists minuto_inicio timestamptz;
alter table conector_tokens add column if not exists minuto_n integer not null default 0;
alter table conector_tokens add column if not exists dia date;
alter table conector_tokens add column if not exists altas_dia integer not null default 0;

do $$
begin
    if not exists (select 1 from pg_constraint where conname = 'conector_tokens_permisos_validos') then
        alter table conector_tokens add constraint conector_tokens_permisos_validos
            check (permisos <@ array['leer', 'anadir', 'editar', 'dinero']::text[]);
    end if;
    if not exists (select 1 from pg_constraint where conname = 'conector_tokens_nombre_largo') then
        alter table conector_tokens add constraint conector_tokens_nombre_largo
            check (char_length(nombre) between 1 and 60) not valid;
    end if;
end $$;

-- Cambiar nombre y permisos de los enlaces propios (no los especiales, ni
-- ponerle a uno un nombre especial). El resto de columnas (hash, dueño,
-- límites y contadores) no se pueden tocar desde la app.
drop policy if exists "usuarios cambian sus enlaces" on conector_tokens;
create policy "usuarios cambian sus enlaces"
    on conector_tokens for update
    using (auth.uid() = user_id and nombre not in ('siri', 'correo', 'bibliotec'))
    with check (auth.uid() = user_id and nombre not in ('siri', 'correo', 'bibliotec'));

revoke update on conector_tokens from anon, authenticated;
grant update (nombre, permisos) on conector_tokens to authenticated;
revoke insert on conector_tokens from anon, authenticated;
grant insert (token_hash, user_id, nombre, permisos) on conector_tokens to authenticated;

create or replace function conector_contar(p_hash text, p_escribe boolean)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
    t conector_tokens%rowtype;
    ahora timestamptz := now();
    hoy date := (now() at time zone 'Europe/Madrid')::date;
begin
    select * into t from conector_tokens where token_hash = p_hash for update;
    if not found then return 'no'; end if;
    if t.minuto_inicio is null or ahora - t.minuto_inicio >= interval '1 minute' then
        t.minuto_inicio := ahora;
        t.minuto_n := 0;
    end if;
    if t.minuto_n >= t.limite_minuto then return 'minuto'; end if;
    if t.dia is distinct from hoy then
        t.dia := hoy;
        t.altas_dia := 0;
    end if;
    if p_escribe and t.altas_dia >= t.limite_altas_dia then return 'dia'; end if;
    update conector_tokens
       set minuto_inicio = t.minuto_inicio,
           minuto_n = t.minuto_n + 1,
           dia = t.dia,
           altas_dia = t.altas_dia + (case when p_escribe then 1 else 0 end),
           ultimo_uso = ahora
     where token_hash = p_hash;
    return 'ok';
end $$;

revoke all on function conector_contar(text, boolean) from public, anon, authenticated;
grant execute on function conector_contar(text, boolean) to service_role;
