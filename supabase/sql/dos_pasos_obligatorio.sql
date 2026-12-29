-- OPCIONAL. Que el segundo paso lo exija también la base de datos, y no solo
-- la pantalla de entrar. Sin esto, la verificación en dos pasos funciona, pero
-- la comprueba solo la app web.
--
-- Solo afecta a las cuentas que la tengan activada. OJO: la app nativa de
-- iPhone todavía no pide el código, así que esas cuentas dejan de poder usarla
-- (la web avisa antes de activarla, porque ve exige_dos_pasos).
--
-- El conector, Siri, el correo y los avisos entran con la clave de servicio y
-- no cambian. Las Edge Functions a las que llama la app con la sesión de la
-- persona no pasan por aquí.
--
-- Para quitarlo, las cuatro líneas del final.

create or replace function public.segundo_paso_ok()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
        or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified');
$$;
revoke all on function public.segundo_paso_ok() from public;
grant execute on function public.segundo_paso_ok() to anon, authenticated, service_role;

-- PostgREST la llama antes de cada petición: cubre a la vez las tablas y las
-- funciones security definer (leer_bitacora, guardar_bitacora...), que se
-- saltan las políticas.
create or replace function public.revisar_segundo_paso()
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
    if not public.segundo_paso_ok() then
        raise sqlstate 'PT403' using message = 'Falta el código de la verificación en dos pasos';
    end if;
end;
$$;
revoke all on function public.revisar_segundo_paso() from public;
grant execute on function public.revisar_segundo_paso() to anon, authenticated, service_role;

-- Antes de seguir, comprobar que no hay ya otra función puesta aquí:
--   select rolconfig from pg_roles where rolname = 'authenticator';
alter role authenticator set pgrst.db_pre_request = 'public.revisar_segundo_paso';

-- Los archivos (Documentos) no pasan por PostgREST: van con una política.
drop policy if exists "segundo paso en los archivos" on storage.objects;
create policy "segundo paso en los archivos" on storage.objects as restrictive
    for all to authenticated
    using (public.segundo_paso_ok()) with check (public.segundo_paso_ok());

-- La web lo mira para avisar de lo del iPhone antes de activar.
create or replace function public.exige_dos_pasos()
returns boolean language sql immutable set search_path = '' as $$ select true $$;
revoke all on function public.exige_dos_pasos() from public, anon;
grant execute on function public.exige_dos_pasos() to authenticated;

notify pgrst, 'reload config';
notify pgrst, 'reload schema';

-- Para quitarlo:
--   alter role authenticator reset pgrst.db_pre_request;
--   drop policy if exists "segundo paso en los archivos" on storage.objects;
--   drop function if exists public.exige_dos_pasos();
--   notify pgrst, 'reload config'; notify pgrst, 'reload schema';
