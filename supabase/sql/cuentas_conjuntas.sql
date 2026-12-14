-- Cuentas conjuntas entre amigos en Finanzas (saldo compartido en vivo).
-- Ejecutar en el SQL Editor de Supabase.
--
-- Sigue el mismo patrón de seguridad que gastos_compartidos.sql: tablas vivas
-- con RLS apoyada en la tabla `amistades` y función SECURITY DEFINER para
-- comprobar membresía sin recursión.
--
-- modo_saldo por miembro (cada uno elige cómo cuenta el saldo en su patrimonio):
--   'total'      -> 100 % del saldo (por defecto: une el saldo para ambos)
--   'mitad'      -> 50 % del saldo
--   'porcentaje' -> porcentaje personalizado (campo `porcentaje`)
--   'oculto'     -> 0 % (la gestionas pero no suma en tu patrimonio personal)

create table if not exists cuentas_conjuntas (
    id uuid primary key default gen_random_uuid(),
    nombre text not null,
    saldo_inicial numeric(12, 2) not null default 0,
    creador_id uuid not null references auth.users(id) on delete cascade,
    archivada boolean not null default false,
    creado_en timestamptz not null default now()
);

create table if not exists cuentas_conjuntas_miembros (
    id uuid primary key default gen_random_uuid(),
    cuenta_id uuid not null references cuentas_conjuntas(id) on delete cascade,
    user_id uuid references auth.users(id) on delete set null,
    nombre text not null,
    modo_saldo text not null default 'total' check (modo_saldo in ('total', 'mitad', 'porcentaje', 'oculto')),
    porcentaje numeric(5, 2) not null default 100 check (porcentaje >= 0 and porcentaje <= 100),
    creado_en timestamptz not null default now(),
    unique (cuenta_id, user_id)
);

create table if not exists cuentas_conjuntas_movimientos (
    id uuid primary key default gen_random_uuid(),
    cuenta_id uuid not null references cuentas_conjuntas(id) on delete cascade,
    fecha date not null default current_date,
    tipo text not null default 'expense' check (tipo in ('expense', 'income', 'ahorro', 'ajuste')),
    importe numeric(12, 2) not null check (importe > 0),
    concepto text not null,
    categoria text,
    nota_banco text,
    creado_por uuid references auth.users(id) on delete set null,
    creado_en timestamptz not null default now()
);

create index if not exists cuentas_conjuntas_movs_idx on cuentas_conjuntas_movimientos (cuenta_id, fecha desc);
create index if not exists cuentas_conjuntas_miembros_user on cuentas_conjuntas_miembros (user_id);

create or replace function public.es_miembro_cuenta_conjunta(p_cuenta uuid)
returns boolean language sql security definer stable set search_path = public as $$
    select exists (select 1 from cuentas_conjuntas_miembros where cuenta_id = p_cuenta and user_id = auth.uid());
$$;

alter table cuentas_conjuntas enable row level security;
alter table cuentas_conjuntas_miembros enable row level security;
alter table cuentas_conjuntas_movimientos enable row level security;

drop policy if exists "miembros ven la cuenta conjunta" on cuentas_conjuntas;
create policy "miembros ven la cuenta conjunta" on cuentas_conjuntas for select
    using (creador_id = auth.uid() or es_miembro_cuenta_conjunta(id));
drop policy if exists "cualquiera crea su cuenta conjunta" on cuentas_conjuntas;
create policy "cualquiera crea su cuenta conjunta" on cuentas_conjuntas for insert
    with check (creador_id = auth.uid());
drop policy if exists "miembros editan la cuenta conjunta" on cuentas_conjuntas;
create policy "miembros editan la cuenta conjunta" on cuentas_conjuntas for update
    using (es_miembro_cuenta_conjunta(id)) with check (es_miembro_cuenta_conjunta(id));
drop policy if exists "creador borra la cuenta conjunta" on cuentas_conjuntas;
create policy "creador borra la cuenta conjunta" on cuentas_conjuntas for delete
    using (creador_id = auth.uid());

drop policy if exists "miembros ven miembros conjunta" on cuentas_conjuntas_miembros;
create policy "miembros ven miembros conjunta" on cuentas_conjuntas_miembros for select
    using (es_miembro_cuenta_conjunta(cuenta_id));
drop policy if exists "miembros añaden amigos conjunta" on cuentas_conjuntas_miembros;
create policy "miembros añaden amigos conjunta" on cuentas_conjuntas_miembros for insert
    with check (
        (es_miembro_cuenta_conjunta(cuenta_id) or exists (select 1 from cuentas_conjuntas c where c.id = cuenta_id and c.creador_id = auth.uid()))
        and (user_id = auth.uid() or exists (select 1 from amistades a where a.user_id = auth.uid() and a.friend_id = cuentas_conjuntas_miembros.user_id))
    );
drop policy if exists "miembro edita su modo de saldo" on cuentas_conjuntas_miembros;
create policy "miembro edita su modo de saldo" on cuentas_conjuntas_miembros for update
    using (es_miembro_cuenta_conjunta(cuenta_id)) with check (es_miembro_cuenta_conjunta(cuenta_id));
drop policy if exists "miembros quitan miembros conjunta" on cuentas_conjuntas_miembros;
create policy "miembros quitan miembros conjunta" on cuentas_conjuntas_miembros for delete
    using (es_miembro_cuenta_conjunta(cuenta_id));

drop policy if exists "miembros ven movimientos conjunta" on cuentas_conjuntas_movimientos;
create policy "miembros ven movimientos conjunta" on cuentas_conjuntas_movimientos for select
    using (es_miembro_cuenta_conjunta(cuenta_id));
drop policy if exists "miembros apuntan movimientos conjunta" on cuentas_conjuntas_movimientos;
create policy "miembros apuntan movimientos conjunta" on cuentas_conjuntas_movimientos for insert
    with check (es_miembro_cuenta_conjunta(cuenta_id) and creado_por = auth.uid());
drop policy if exists "miembros editan movimientos conjunta" on cuentas_conjuntas_movimientos;
create policy "miembros editan movimientos conjunta" on cuentas_conjuntas_movimientos for update
    using (es_miembro_cuenta_conjunta(cuenta_id)) with check (es_miembro_cuenta_conjunta(cuenta_id));
drop policy if exists "miembros borran movimientos conjunta" on cuentas_conjuntas_movimientos;
create policy "miembros borran movimientos conjunta" on cuentas_conjuntas_movimientos for delete
    using (es_miembro_cuenta_conjunta(cuenta_id));

create or replace function public.salir_cuenta_conjunta(p_cuenta uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_m uuid;
begin
    select id into v_m from cuentas_conjuntas_miembros where cuenta_id = p_cuenta and user_id = auth.uid();
    if v_m is null then return; end if;
    if exists (select 1 from cuentas_conjuntas_movimientos where cuenta_id = p_cuenta and creado_por = auth.uid()) then
        update cuentas_conjuntas_miembros set user_id = null where id = v_m;
    else
        delete from cuentas_conjuntas_miembros where id = v_m;
    end if;
    delete from cuentas_conjuntas c where c.id = p_cuenta and not exists (select 1 from cuentas_conjuntas_miembros m where m.cuenta_id = p_cuenta and m.user_id is not null);
end;
$$;
