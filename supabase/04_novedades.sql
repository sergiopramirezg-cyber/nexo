-- =====================================================================
-- Nexo · Novedades: resumen diario y nuevas notificaciones
-- Pegar completo en Supabase → SQL Editor → New query → Run.
-- No borra ni modifica lo ya registrado; se puede volver a ejecutar.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Frecuencia del resumen de novedades por correo (cada miembro elige)
-- ---------------------------------------------------------------------
alter table public.miembros add column if not exists resumen text not null default 'diario';
alter table public.miembros drop constraint if exists miembros_resumen_check;
alter table public.miembros add constraint miembros_resumen_check check (resumen in ('diario', 'semanal', 'ninguno'));
grant update (nombre, color, avisos_correo, resumen) on public.miembros to authenticated;


-- ---------------------------------------------------------------------
-- 2. Nuevos tipos de notificación
--    respuesta:   comentaron donde tú también comentaste
--    estado_idea: cambió el estado de una idea en la que quieres participar
-- ---------------------------------------------------------------------
do $$
declare c text;
begin
  for c in select conname from pg_constraint
            where conrelid = 'public.notificaciones'::regclass and contype = 'c'
              and pg_get_constraintdef(oid) like '%tipo%'
  loop
    execute format('alter table public.notificaciones drop constraint %I', c);
  end loop;
end $$;
alter table public.notificaciones add constraint notificaciones_tipo_check
  check (tipo in ('paso_asignado', 'mencion', 'comentario', 'edicion', 'vinculo', 'respuesta', 'estado_idea'));

-- Las repeticiones sin leer sobre el mismo registro se agrupan en una sola
create or replace function public.notificar(
  p_miembro uuid, p_tipo text, p_actor uuid, p_oportunidad uuid, p_idea uuid, p_detalle jsonb
) returns void language plpgsql security definer set search_path = ''
as $$
begin
  if p_miembro is null or p_miembro = p_actor then return; end if;
  if not exists (select 1 from public.miembros where id = p_miembro and activo) then return; end if;

  if p_tipo in ('edicion', 'comentario', 'respuesta', 'estado_idea') then
    update public.notificaciones
       set creado_en = now(), detalle = p_detalle, actor_id = p_actor
     where miembro_id = p_miembro and tipo = p_tipo and not leida
       and oportunidad_id is not distinct from p_oportunidad
       and idea_id is not distinct from p_idea;
    if found then return; end if;
  end if;

  insert into public.notificaciones (miembro_id, tipo, actor_id, oportunidad_id, idea_id, detalle)
  values (p_miembro, p_tipo, p_actor, p_oportunidad, p_idea, p_detalle);
end $$;


-- ---------------------------------------------------------------------
-- 3. Al comentar: avisa a los mencionados, al autor del registro
--    y ahora también a quienes ya habían comentado ahí
-- ---------------------------------------------------------------------
create or replace function public.al_comentar()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_autor  uuid;
  v_titulo text;
  v_det    jsonb;
  v_m      uuid;
begin
  if new.oportunidad_id is not null then
    select o.autor_id, o.titulo into v_autor, v_titulo from public.oportunidades o where o.id = new.oportunidad_id;
  else
    select i.autor_id, i.titulo into v_autor, v_titulo from public.ideas i where i.id = new.idea_id;
  end if;
  v_det := jsonb_build_object('titulo', v_titulo, 'comentario_id', new.id, 'extracto', left(new.texto, 140));

  foreach v_m in array new.menciones loop
    perform public.notificar(v_m, 'mencion', new.autor_id, new.oportunidad_id, new.idea_id, v_det);
  end loop;
  if v_autor is not null and not (v_autor = any(new.menciones)) then
    perform public.notificar(v_autor, 'comentario', new.autor_id, new.oportunidad_id, new.idea_id, v_det);
  end if;

  -- Quienes participan en la conversación (sin repetir a mencionados ni al autor)
  for v_m in
    select distinct c.autor_id from public.comentarios c
     where c.id <> new.id
       and c.autor_id is not null
       and c.oportunidad_id is not distinct from new.oportunidad_id
       and c.idea_id is not distinct from new.idea_id
       and c.autor_id is distinct from v_autor
       and not (c.autor_id = any(new.menciones))
  loop
    perform public.notificar(v_m, 'respuesta', new.autor_id, new.oportunidad_id, new.idea_id, v_det);
  end loop;

  insert into public.actividad (miembro_id, accion, tabla, registro_id, detalle)
  values (new.autor_id, 'comentar',
          case when new.oportunidad_id is not null then 'oportunidades' else 'ideas' end,
          coalesce(new.oportunidad_id, new.idea_id),
          jsonb_build_object('titulo', v_titulo, 'extracto', left(new.texto, 140)));
  return null;
end $$;


-- ---------------------------------------------------------------------
-- 4. Al vincular una idea: avisa también a quienes marcaron "Yo también lo veo"
-- ---------------------------------------------------------------------
create or replace function public.al_vincular()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  yo       uuid := public.mi_id();
  v_titulo text;
  v_autor  uuid;
  v_idea   text;
  v_m      uuid;
begin
  if public.fusionando() then return null; end if;
  select o.titulo, o.autor_id into v_titulo, v_autor from public.oportunidades o where o.id = new.oportunidad_id;
  select i.titulo into v_idea from public.ideas i where i.id = new.idea_id;
  for v_m in
    select v_autor where v_autor is not null
    union
    select v.miembro_id from public.votos_oportunidades v where v.oportunidad_id = new.oportunidad_id
    union
    select l.miembro_id from public.lo_veo l where l.oportunidad_id = new.oportunidad_id
  loop
    perform public.notificar(v_m, 'vinculo', yo, new.oportunidad_id, new.idea_id,
      jsonb_build_object('titulo', v_titulo, 'idea', v_idea));
  end loop;
  return null;
end $$;


-- ---------------------------------------------------------------------
-- 5. Cambio de estado de una idea: queda en la actividad como tal
--    y avisa a quienes marcaron "Me interesa"
-- ---------------------------------------------------------------------
create or replace function public.registrar_cambio()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  yo      uuid   := public.mi_id();
  antes   jsonb  := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  despues jsonb  := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  fila    jsonb  := coalesce(despues, antes);
  ignorar text[] := array['editado_por', 'editado_en'];
  op      text;
  op_act  text;
  detalle jsonb;
begin
  if tg_op = 'UPDATE' and (antes - ignorar) = (despues - ignorar) then
    return null;
  end if;

  op := case
    when tg_op = 'INSERT' then 'crear'
    when tg_op = 'DELETE' then 'borrar'
    when antes->>'eliminado_en' is null and despues->>'eliminado_en' is not null then 'eliminar'
    when antes->>'eliminado_en' is not null and despues->>'eliminado_en' is null then 'restaurar'
    else 'editar'
  end;
  op_act := op;

  if tg_table_name = 'vinculos' then
    op := case op when 'crear' then 'enlazar' when 'borrar' then 'desenlazar' else 'editar' end;
    op_act := op;
    detalle := jsonb_build_object('oportunidad_id', fila->'oportunidad_id', 'idea_id', fila->'idea_id');
  elsif tg_table_name = 'ideas' and op = 'editar' and antes->>'estado' is distinct from despues->>'estado' then
    op_act := 'cambiar_estado';
    detalle := jsonb_build_object('titulo', fila->'titulo', 'estado', despues->'estado', 'estado_antes', antes->'estado');
  else
    detalle := jsonb_build_object('titulo', fila->'titulo');
  end if;

  insert into public.versiones (tabla, registro_id, operacion, miembro_id, antes, despues)
  values (tg_table_name, (fila->>'id')::uuid, op, yo, antes, despues);

  insert into public.actividad (miembro_id, accion, tabla, registro_id, detalle)
  values (yo, op_act, tg_table_name, (fila->>'id')::uuid, detalle);

  return null;
end $$;

create or replace function public.al_cambiar_estado_idea()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  yo  uuid := public.mi_id();
  v_m uuid;
begin
  if public.fusionando() or new.eliminado_en is not null then return null; end if;
  if new.estado is not distinct from old.estado then return null; end if;
  for v_m in
    select i.miembro_id from public.interesados i
     where i.idea_id = new.id and i.miembro_id is distinct from new.autor_id
  loop
    perform public.notificar(v_m, 'estado_idea', yo, null, new.id,
      jsonb_build_object('titulo', new.titulo, 'estado', new.estado, 'estado_antes', old.estado));
  end loop;
  return null;
end $$;

drop trigger if exists al_cambiar_estado_idea on public.ideas;
create trigger al_cambiar_estado_idea after update of estado on public.ideas
  for each row execute function public.al_cambiar_estado_idea();


-- ---------------------------------------------------------------------
-- 6. Correo inmediato también cuando te mencionan
-- ---------------------------------------------------------------------
create or replace function public.al_notificar_correo()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.tipo in ('paso_asignado', 'mencion') then
    perform public.llamar_avisos(jsonb_build_object('tipo', 'inmediato', 'notificacion_id', new.id));
  end if;
  return null;
end $$;

revoke execute on function public.notificar(uuid, text, uuid, uuid, uuid, jsonb),
  public.al_comentar(), public.al_vincular(), public.registrar_cambio(),
  public.al_cambiar_estado_idea(), public.al_notificar_correo()
  from public, anon, authenticated;


-- ---------------------------------------------------------------------
-- 7. Resumen diario de novedades (8:05 en Chile en verano)
-- ---------------------------------------------------------------------
select cron.schedule('nexo-novedades', '5 11 * * *', $$select public.llamar_avisos('{"tipo":"novedades"}'::jsonb)$$);


-- Verificación: debe mostrar 3 tareas programadas
select jobname, schedule from cron.job where jobname like 'nexo-%' order by jobname;
