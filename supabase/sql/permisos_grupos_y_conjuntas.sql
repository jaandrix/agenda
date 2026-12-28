-- Qué puede cambiar cada uno en los grupos de gastos y en las cuentas conjuntas (26-12-2026).
-- Ejecutar entero en Supabase, SQL Editor. Se puede repetir sin problema.
--
-- Las políticas dejaban cambiar cualquier columna a cualquier miembro. Ahora se concede cada columna por separado: nadie
-- cambia quién creó el grupo o la cuenta, ni a qué persona corresponde un miembro, ni quién apuntó un movimiento. Las
-- funciones salir_grupo_gastos y salir_cuenta_conjunta y el borrado de cuenta no pasan por aquí y siguen igual.

revoke update on grupos_gastos, grupos_gastos_miembros, gastos_compartidos,
    cuentas_conjuntas, cuentas_conjuntas_miembros, cuentas_conjuntas_movimientos from anon, authenticated;

grant update (nombre, descripcion, moneda, archivado) on grupos_gastos to authenticated;
grant update (nombre) on grupos_gastos_miembros to authenticated;
-- grupo_id va porque la web y la app del iPhone mandan la fila entera al editar; el disparador de abajo impide cambiarlo.
grant update (grupo_id, tipo, titulo, importe, pagado_por, modo, reparto, fecha, categoria, actualizado_en) on gastos_compartidos to authenticated;
grant update (nombre, saldo_inicial, archivada) on cuentas_conjuntas to authenticated;
grant update (nombre, modo_saldo, porcentaje) on cuentas_conjuntas_miembros to authenticated;
grant update (fecha, tipo, importe, concepto, categoria, nota_banco) on cuentas_conjuntas_movimientos to authenticated;

create or replace function public.gasto_no_cambia_de_grupo()
returns trigger language plpgsql set search_path = public as $$
begin
    if new.grupo_id is distinct from old.grupo_id then
        raise exception 'un gasto no se puede pasar a otro grupo';
    end if;
    return new;
end;
$$;
drop trigger if exists gasto_no_cambia_de_grupo on gastos_compartidos;
create trigger gasto_no_cambia_de_grupo before update on gastos_compartidos
    for each row execute function public.gasto_no_cambia_de_grupo();

-- Cómo cuenta el saldo en el patrimonio lo decide cada uno para sí.
drop policy if exists "miembro edita su modo de saldo" on cuentas_conjuntas_miembros;
create policy "miembro edita su modo de saldo" on cuentas_conjuntas_miembros for update
    using (user_id = auth.uid()) with check (user_id = auth.uid());

-- La foto de perfil, solo una imagen JPEG en texto (antes se miraba únicamente el principio).
alter table perfiles_fotos drop constraint if exists perfiles_fotos_foto_check;
alter table perfiles_fotos add constraint perfiles_fotos_foto_check
    check (foto is null or (foto ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$' and length(foto) <= 150000));
