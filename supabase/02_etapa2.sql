-- =====================================================================
-- Nexo · Etapa 2 · Comentarios, próximos pasos y notificaciones
-- Pegar completo en Supabase → SQL Editor → New query → Run.
-- Se puede volver a ejecutar sin perder datos.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Tablas
-- ---------------------------------------------------------------------

-- Comentarios en oportunidades o ideas, con @menciones
create table if not exists public.comentarios (
  id             uuid primary key default gen_random_uuid(),
  oportunidad_id uuid references public.oportunidades(id) on delete cascade,
  idea_id        uuid references public.ideas(id) on delete cascade,
  texto          text not null check (length(trim(texto)) between 1 and 4000),
  menciones      uuid[] not null default '{}',
  autor_id       uuid references public.miembros(id),
  creado_en      timestamptz not null default now(),
  editado_en     timestamptz,
  constraint comentario_de_un_registro check ((oportunidad_id is null) <> (idea_id is null))
);
create index if not exists comentarios_oportunidad on public.comentarios (oportunidad_id, creado_en);
create index if not exists comentarios_idea on public.comentarios (idea_id, creado_en);

-- Próximos pasos de cada idea
create table if not exists public.pasos (
  id             uuid primary key default gen_random_uuid(),
  idea_id        uuid not null references public.ideas(id) on delete cascade,
  descripcion    text not null check (length(trim(descripcion)) between 1 and 300),
  responsable_id uuid references public.miembros(id),
  fecha_limite   date,
  hecho          boolean not null default false,
  hecho_en       timestamptz,
  hecho_por      uuid references public.miembros(id),
  creado_por     uuid references public.miembros(id),
  creado_en      timestamptz not null default now()
);
create index if not exists pasos_idea on public.pasos (idea_id);
create index if not exists pasos_responsable on public.pasos (responsable_id) where not hecho;

-- Notificaciones de la campana (cada miembro ve solo las suyas)
create table if not exists public.notificaciones (
  id             bigint generated always as identity primary key,
  miembro_id     uuid not null references public.miembros(id) on delete cascade,
  tipo           text not null check (tipo in ('paso_asignado', 'mencion', 'comentario', 'edicion', 'vinculo')),
  actor_id       uuid references public.miembros(id),
  oportunidad_id uuid references public.oportunidades(id) on delete cascade,
  idea_id        uuid references public.ideas(id) on delete cascade,
  detalle        jsonb,
  leida          boolean not null default false,
  creado_en      timestamptz not null default now()
);
create index if not exists notificaciones_miembro on public.notificaciones (miembro_id, creado_en desc);


-- ---------------------------------------------------------------------
-- 2. Crear notificaciones (uso interno de los triggers)
-- ---------------------------------------------------------------------
create or replace function public.notificar(
  p_miembro uuid, p_tipo text, p_actor uuid, p_oportunidad uuid, p_idea uuid, p_detalle jsonb
) returns void language plpgsql security definer set search_path = ''
as $$
begin
  -- Nunca te notifica de lo que hiciste tú, ni a miembros sin acceso
  if p_miembro is null or p_miembro = p_actor then return; end if;
  if not exists (select 1 from public.miembros where id = p_miembro and activo) then return; end if;

  -- Ediciones y comentarios repetidos sin leer sobre el mismo registro se agrupan en una sola
  if p_tipo in ('edicion', 'comentario') then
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
-- 3. Reglas automáticas
-- ---------------------------------------------------------------------

-- Comentarios: autor y fechas los pone la base de datos; solo menciones a miembros activos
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
    new.id             := old.id;
    new.autor_id       := old.autor_id;
    new.creado_en      := old.creado_en;
    new.oportunidad_id := old.oportunidad_id;
    new.idea_id        := old.idea_id;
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

drop trigger if exists sellar_comentario on public.comentarios;
create trigger sellar_comentario before insert or update on public.comentarios
  for each row execute function public.sellar_comentario();

-- Al comentar: avisa a los mencionados y al autor del registro, y lo anota en la actividad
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

  insert into public.actividad (miembro_id, accion, tabla, registro_id, detalle)
  values (new.autor_id, 'comentar',
          case when new.oportunidad_id is not null then 'oportunidades' else 'ideas' end,
          coalesce(new.oportunidad_id, new.idea_id),
          jsonb_build_object('titulo', v_titulo, 'extracto', left(new.texto, 140)));
  return null;
end $$;

drop trigger if exists al_comentar on public.comentarios;
create trigger al_comentar after insert on public.comentarios
  for each row execute function public.al_comentar();

-- Pasos: quién lo creó y quién lo completó, con fechas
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
    new.idea_id    := old.idea_id;
    new.creado_por := old.creado_por;
    new.creado_en  := old.creado_en;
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

drop trigger if exists sellar_paso on public.pasos;
create trigger sellar_paso before insert or update on public.pasos
  for each row execute function public.sellar_paso();

-- Al asignar un responsable se le avisa; al crear o completar un paso se anota en la actividad
create or replace function public.al_cambiar_paso()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  yo       uuid := public.mi_id();
  v_titulo text;
begin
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

drop trigger if exists al_cambiar_paso on public.pasos;
create trigger al_cambiar_paso after insert or update on public.pasos
  for each row execute function public.al_cambiar_paso();

-- Si otra persona edita tu oportunidad o idea, te avisa
create or replace function public.al_editar_registro()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  yo      uuid   := public.mi_id();
  ignorar text[] := array['editado_por', 'editado_en', 'eliminado_por', 'eliminado_en'];
begin
  if yo is null or new.autor_id is null or new.autor_id = yo then return null; end if;
  if (to_jsonb(new) - ignorar) = (to_jsonb(old) - ignorar) then return null; end if;
  perform public.notificar(new.autor_id, 'edicion', yo,
    case when tg_table_name = 'oportunidades' then new.id end,
    case when tg_table_name = 'ideas' then new.id end,
    jsonb_build_object('titulo', new.titulo));
  return null;
end $$;

drop trigger if exists al_editar_registro on public.oportunidades;
create trigger al_editar_registro after update on public.oportunidades
  for each row execute function public.al_editar_registro();
drop trigger if exists al_editar_registro on public.ideas;
create trigger al_editar_registro after update on public.ideas
  for each row execute function public.al_editar_registro();

-- Al vincular una idea a una oportunidad, avisa a quien la creó y a quienes la votaron
create or replace function public.al_vincular()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  yo        uuid := public.mi_id();
  v_titulo  text;
  v_autor   uuid;
  v_idea    text;
  v_m       uuid;
begin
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

drop trigger if exists al_vincular on public.vinculos;
create trigger al_vincular after insert on public.vinculos
  for each row execute function public.al_vincular();


-- ---------------------------------------------------------------------
-- 4. Seguridad: permisos y reglas de acceso por fila
-- ---------------------------------------------------------------------
revoke all on public.comentarios, public.pasos, public.notificaciones from anon, authenticated;
grant select, insert, update, delete on public.comentarios, public.pasos to authenticated;
grant select, delete on public.notificaciones to authenticated;
grant update (leida) on public.notificaciones to authenticated;

revoke execute on function public.notificar(uuid, text, uuid, uuid, uuid, jsonb),
  public.sellar_comentario(), public.al_comentar(), public.sellar_paso(), public.al_cambiar_paso(),
  public.al_editar_registro(), public.al_vincular()
  from public, anon, authenticated;

alter table public.comentarios    enable row level security;
alter table public.pasos          enable row level security;
alter table public.notificaciones enable row level security;

-- Comentarios: todos ven y comentan; cada uno edita lo suyo; borra el autor o el administrador
drop policy if exists "ver comentarios" on public.comentarios;
create policy "ver comentarios" on public.comentarios for select to authenticated
  using ((select public.es_miembro()));
drop policy if exists "comentar" on public.comentarios;
create policy "comentar" on public.comentarios for insert to authenticated
  with check ((select public.es_miembro()));
drop policy if exists "editar comentario propio" on public.comentarios;
create policy "editar comentario propio" on public.comentarios for update to authenticated
  using (autor_id = (select public.mi_id())) with check (autor_id = (select public.mi_id()));
drop policy if exists "borrar comentario" on public.comentarios;
create policy "borrar comentario" on public.comentarios for delete to authenticated
  using (autor_id = (select public.mi_id()) or (select public.es_admin()));

-- Pasos: trabajo en equipo, todos los miembros
drop policy if exists "ver pasos" on public.pasos;
create policy "ver pasos" on public.pasos for select to authenticated
  using ((select public.es_miembro()));
drop policy if exists "crear pasos" on public.pasos;
create policy "crear pasos" on public.pasos for insert to authenticated
  with check ((select public.es_miembro()));
drop policy if exists "editar pasos" on public.pasos;
create policy "editar pasos" on public.pasos for update to authenticated
  using ((select public.es_miembro())) with check ((select public.es_miembro()));
drop policy if exists "borrar pasos" on public.pasos;
create policy "borrar pasos" on public.pasos for delete to authenticated
  using ((select public.es_miembro()));

-- Notificaciones: cada uno solo las suyas
drop policy if exists "ver mis notificaciones" on public.notificaciones;
create policy "ver mis notificaciones" on public.notificaciones for select to authenticated
  using (miembro_id = (select public.mi_id()));
drop policy if exists "marcar mis notificaciones" on public.notificaciones;
create policy "marcar mis notificaciones" on public.notificaciones for update to authenticated
  using (miembro_id = (select public.mi_id())) with check (miembro_id = (select public.mi_id()));
drop policy if exists "borrar mis notificaciones" on public.notificaciones;
create policy "borrar mis notificaciones" on public.notificaciones for delete to authenticated
  using (miembro_id = (select public.mi_id()));


-- ---------------------------------------------------------------------
-- 5. Tiempo real
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['comentarios', 'pasos', 'notificaciones'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
