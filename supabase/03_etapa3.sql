-- =====================================================================
-- Nexo · Etapa 3 · Avisos por correo, fusiones y ajustes
-- Pegar completo en Supabase → SQL Editor → New query → Run.
-- Se puede volver a ejecutar sin perder datos.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Preferencia de avisos por correo y marca de correo enviado
-- ---------------------------------------------------------------------
alter table public.miembros add column if not exists avisos_correo boolean not null default true;
grant update (nombre, color, avisos_correo) on public.miembros to authenticated;

alter table public.notificaciones add column if not exists correo_enviado_en timestamptz;


-- ---------------------------------------------------------------------
-- 2. Configuración privada (no visible desde la app)
-- ---------------------------------------------------------------------
create schema if not exists privado;
revoke all on schema privado from public, anon, authenticated;
create table if not exists privado.config (clave text primary key, valor text not null);

-- Secreto aleatorio que solo conocen la base de datos y la función de correos
insert into privado.config (clave, valor)
values ('secreto_avisos', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (clave) do nothing;
insert into privado.config (clave, valor)
values ('url_avisos', 'https://skfvayoyhofibgiqhdli.supabase.co/functions/v1/avisos')
on conflict (clave) do update set valor = excluded.valor;

-- La función de correos verifica el secreto con esto (solo el servidor puede llamarla)
create or replace function public.validar_secreto_avisos(p_secreto text)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from privado.config where clave = 'secreto_avisos' and valor = p_secreto) $$;
revoke execute on function public.validar_secreto_avisos(text) from public, anon, authenticated;
grant execute on function public.validar_secreto_avisos(text) to service_role;


-- ---------------------------------------------------------------------
-- 3. Llamar a la función de correos (en segundo plano)
-- ---------------------------------------------------------------------
create extension if not exists pg_net;

create or replace function public.llamar_avisos(p_cuerpo jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_url text; v_secreto text;
begin
  select valor into v_url from privado.config where clave = 'url_avisos';
  select valor into v_secreto from privado.config where clave = 'secreto_avisos';
  perform net.http_post(
    url := v_url,
    body := p_cuerpo,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-nexo-secreto', v_secreto),
    timeout_milliseconds := 15000
  );
end $$;
revoke execute on function public.llamar_avisos(jsonb) from public, anon, authenticated;

-- Aviso inmediato por correo cuando te asignan un paso
create or replace function public.al_notificar_correo()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.tipo = 'paso_asignado' then
    perform public.llamar_avisos(jsonb_build_object('tipo', 'inmediato', 'notificacion_id', new.id));
  end if;
  return null;
end $$;
revoke execute on function public.al_notificar_correo() from public, anon, authenticated;

drop trigger if exists al_notificar_correo on public.notificaciones;
create trigger al_notificar_correo after insert on public.notificaciones
  for each row execute function public.al_notificar_correo();

-- Correo de prueba para quien lo pide desde su perfil
create or replace function public.enviar_correo_prueba()
returns void language plpgsql security definer set search_path = ''
as $$
declare yo uuid := public.mi_id();
begin
  if yo is null then raise exception 'Sin acceso'; end if;
  perform public.llamar_avisos(jsonb_build_object('tipo', 'prueba', 'miembro_id', yo));
end $$;
revoke execute on function public.enviar_correo_prueba() from public, anon;
grant execute on function public.enviar_correo_prueba() to authenticated;


-- ---------------------------------------------------------------------
-- 4. Programación: recordatorios diarios y resumen semanal
--    (horas en UTC: 11:00 ≈ 8:00 en Chile en verano; lunes 12:00 ≈ 9:00)
-- ---------------------------------------------------------------------
create extension if not exists pg_cron;
select cron.schedule('nexo-recordatorios', '0 11 * * *', $$select public.llamar_avisos('{"tipo":"diario"}'::jsonb)$$);
select cron.schedule('nexo-resumen-semanal', '0 12 * * 1', $$select public.llamar_avisos('{"tipo":"semanal"}'::jsonb)$$);


-- ---------------------------------------------------------------------
-- 5. Modo "fusionando": al fusionar duplicados se mueven comentarios, pasos,
--    votos y vínculos sin generar avisos ni actividad falsa
-- ---------------------------------------------------------------------
create or replace function public.fusionando()
returns boolean language sql stable set search_path = ''
as $$ select coalesce(current_setting('nexo.fusionando', true), '') = 'si' $$;

create or replace function public.sellar_comentario()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.autor_id   := coalesce(public.mi_id(), new.autor_id);
    new.creado_en  := now();
    new.editado_en := null;
    new.texto      := trim(new.texto);
  else
    new.id        := old.id;
    new.autor_id  := old.autor_id;
    new.creado_en := old.creado_en;
    if not public.fusionando() then
      new.oportunidad_id := old.oportunidad_id;
      new.idea_id        := old.idea_id;
    end if;
    if new.texto is distinct from old.texto then
      new.texto      := trim(new.texto);
      new.editado_en := now();
    end if;
  end if;
  new.menciones := coalesce(
    (select array_agg(distinct m.id) from public.miembros m where m.id = any(new.menciones) and m.activo),
    '{}');
  return new;
end $$;

create or replace function public.sellar_paso()
returns trigger language plpgsql set search_path = ''
as $$
declare yo uuid := public.mi_id();
begin
  new.descripcion := trim(new.descripcion);
  if tg_op = 'INSERT' then
    new.creado_por := coalesce(yo, new.creado_por);
    new.creado_en  := now();
  else
    new.id         := old.id;
    new.creado_por := old.creado_por;
    new.creado_en  := old.creado_en;
    if not public.fusionando() then new.idea_id := old.idea_id; end if;
  end if;

  if new.hecho and (tg_op = 'INSERT' or not old.hecho) then
    new.hecho_en  := now();
    new.hecho_por := coalesce(yo, new.hecho_por);
  elsif not new.hecho then
    new.hecho_en  := null;
    new.hecho_por := null;
  else
    new.hecho_en  := old.hecho_en;
    new.hecho_por := old.hecho_por;
  end if;
  return new;
end $$;

create or replace function public.al_cambiar_paso()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  yo       uuid := public.mi_id();
  v_titulo text;
begin
  if public.fusionando() then return null; end if;
  select i.titulo into v_titulo from public.ideas i where i.id = new.idea_id;

  if new.responsable_id is not null
     and (tg_op = 'INSERT' or new.responsable_id is distinct from old.responsable_id) then
    perform public.notificar(new.responsable_id, 'paso_asignado', yo, null, new.idea_id,
      jsonb_build_object('titulo', v_titulo, 'paso', new.descripcion, 'fecha_limite', new.fecha_limite));
  end if;

  if tg_op = 'INSERT' then
    insert into public.actividad (miembro_id, accion, tabla, registro_id, detalle)
    values (yo, 'agregar_paso', 'ideas', new.idea_id, jsonb_build_object('titulo', v_titulo, 'paso', new.descripcion));
  elsif new.hecho and not old.hecho then
    insert into public.actividad (miembro_id, accion, tabla, registro_id, detalle)
    values (yo, 'completar_paso', 'ideas', new.idea_id, jsonb_build_object('titulo', v_titulo, 'paso', new.descripcion));
  end if;
  return null;
end $$;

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
  loop
    perform public.notificar(v_m, 'vinculo', yo, new.oportunidad_id, new.idea_id,
      jsonb_build_object('titulo', v_titulo, 'idea', v_idea));
  end loop;
  return null;
end $$;

create or replace function public.registrar_accion()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  fila jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  if public.fusionando() then return null; end if;
  if tg_op = 'DELETE' and (fila->>'miembro_id')::uuid is distinct from public.mi_id() then
    return null;
  end if;
  insert into public.actividad (miembro_id, accion, tabla, registro_id, detalle)
  values ((fila->>'miembro_id')::uuid,
          case when tg_op = 'DELETE' then tg_argv[1] else tg_argv[0] end,
          tg_table_name,
          (fila->>tg_argv[2])::uuid,
          fila - 'miembro_id');
  return null;
end $$;


-- ---------------------------------------------------------------------
-- 6. Administración: fusionar y borrar etiquetas
-- ---------------------------------------------------------------------
create or replace function public.fusionar_etiquetas(p_origen uuid, p_destino uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.es_admin() then raise exception 'Solo el administrador puede fusionar etiquetas'; end if;
  if p_origen = p_destino then return; end if;
  update public.oportunidades
     set etiquetas = array(select distinct e from unnest(array_replace(etiquetas, p_origen, p_destino)) e)
   where p_origen = any(etiquetas);
  update public.ideas
     set etiquetas = array(select distinct e from unnest(array_replace(etiquetas, p_origen, p_destino)) e)
   where p_origen = any(etiquetas);
  delete from public.etiquetas where id = p_origen;
end $$;

create or replace function public.borrar_etiqueta(p_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.es_admin() then raise exception 'Solo el administrador puede borrar etiquetas'; end if;
  update public.oportunidades set etiquetas = array_remove(etiquetas, p_id) where p_id = any(etiquetas);
  update public.ideas set etiquetas = array_remove(etiquetas, p_id) where p_id = any(etiquetas);
  delete from public.etiquetas where id = p_id;
end $$;


-- ---------------------------------------------------------------------
-- 7. Administración: fusionar registros duplicados
--    Todo lo del origen (votos, marcas, vínculos, comentarios, pasos, etiquetas
--    y enlaces) pasa al destino, y el origen queda en la papelera.
-- ---------------------------------------------------------------------
create or replace function public.fusionar_registros(p_tipo text, p_origen uuid, p_destino uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_titulo_origen text;
begin
  if not public.es_admin() then raise exception 'Solo el administrador puede fusionar registros'; end if;
  if p_origen = p_destino then raise exception 'Elige un registro distinto'; end if;
  perform set_config('nexo.fusionando', 'si', true);

  if p_tipo = 'oportunidad' then
    select titulo into v_titulo_origen from public.oportunidades where id = p_origen;
    insert into public.vinculos (oportunidad_id, idea_id, nota)
      select p_destino, idea_id, nota from public.vinculos where oportunidad_id = p_origen
      on conflict (oportunidad_id, idea_id) do nothing;
    insert into public.votos_oportunidades (oportunidad_id, miembro_id, estrellas)
      select p_destino, miembro_id, estrellas from public.votos_oportunidades where oportunidad_id = p_origen
      on conflict do nothing;
    insert into public.lo_veo (oportunidad_id, miembro_id)
      select p_destino, miembro_id from public.lo_veo where oportunidad_id = p_origen
      on conflict do nothing;
    update public.comentarios set oportunidad_id = p_destino where oportunidad_id = p_origen;
    update public.oportunidades d
       set etiquetas = array(select distinct e from unnest(d.etiquetas || o.etiquetas) e),
           enlaces   = d.enlaces || o.enlaces
      from public.oportunidades o
     where d.id = p_destino and o.id = p_origen;
    update public.oportunidades set eliminado_en = now() where id = p_origen;
  elsif p_tipo = 'idea' then
    select titulo into v_titulo_origen from public.ideas where id = p_origen;
    insert into public.vinculos (oportunidad_id, idea_id, nota)
      select oportunidad_id, p_destino, nota from public.vinculos where idea_id = p_origen
      on conflict (oportunidad_id, idea_id) do nothing;
    insert into public.votos_ideas (idea_id, miembro_id, estrellas)
      select p_destino, miembro_id, estrellas from public.votos_ideas where idea_id = p_origen
      on conflict do nothing;
    insert into public.interesados (idea_id, miembro_id)
      select p_destino, miembro_id from public.interesados where idea_id = p_origen
      on conflict do nothing;
    update public.comentarios set idea_id = p_destino where idea_id = p_origen;
    update public.pasos set idea_id = p_destino where idea_id = p_origen;
    update public.ideas d
       set etiquetas = array(select distinct e from unnest(d.etiquetas || o.etiquetas) e),
           enlaces   = d.enlaces || o.enlaces
      from public.ideas o
     where d.id = p_destino and o.id = p_origen;
    update public.ideas set eliminado_en = now() where id = p_origen;
  else
    raise exception 'Tipo desconocido';
  end if;

  insert into public.actividad (miembro_id, accion, tabla, registro_id, detalle)
  values (public.mi_id(), 'fusionar', case when p_tipo = 'oportunidad' then 'oportunidades' else 'ideas' end,
          p_destino, jsonb_build_object('origen', v_titulo_origen));
end $$;

revoke execute on function public.fusionar_etiquetas(uuid, uuid), public.borrar_etiqueta(uuid),
  public.fusionar_registros(text, uuid, uuid)
  from public, anon;
grant execute on function public.fusionar_etiquetas(uuid, uuid), public.borrar_etiqueta(uuid),
  public.fusionar_registros(text, uuid, uuid)
  to authenticated;
