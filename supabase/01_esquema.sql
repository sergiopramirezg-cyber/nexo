-- =====================================================================
-- Nexo · Etapa 1 · Esquema de la base de datos
-- Oportunidades (dolores, necesidades u oportunidades de negocio) e Ideas
-- (apps, sistemas, negocios o proyectos para aprovecharlas).
-- Pegar completo en Supabase → SQL Editor → New query → Run.
-- Se puede volver a ejecutar sin perder datos.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Miembros (correos autorizados)
-- ---------------------------------------------------------------------
create table if not exists public.miembros (
  id            uuid primary key default gen_random_uuid(),
  email         text not null unique check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  nombre        text check (nombre is null or length(nombre) between 1 and 60),
  color         text not null check (color ~ '^#[0-9A-Fa-f]{6}$'),
  rol           text not null default 'miembro' check (rol in ('miembro', 'admin')),
  activo        boolean not null default true,
  user_id       uuid unique,          -- usuario de acceso; se enlaza solo en el primer ingreso
  ultima_visita timestamptz,
  creado_en     timestamptz not null default now()
);

-- Identidad de quien hace la consulta (siempre desde la sesión, nunca desde la página)
create or replace function public.mi_id()
returns uuid language sql stable security definer set search_path = ''
as $$ select id from public.miembros where user_id = auth.uid() and activo $$;

create or replace function public.es_miembro()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.miembros where user_id = auth.uid() and activo) $$;

create or replace function public.es_admin()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.miembros where user_id = auth.uid() and activo and rol = 'admin') $$;


-- ---------------------------------------------------------------------
-- 2. Etiquetas
-- ---------------------------------------------------------------------
create table if not exists public.etiquetas (
  id         uuid primary key default gen_random_uuid(),
  nombre     text not null check (length(nombre) between 1 and 40),
  creado_por uuid references public.miembros(id),
  creado_en  timestamptz not null default now()
);
create unique index if not exists etiquetas_nombre_unico on public.etiquetas (lower(nombre));


-- ---------------------------------------------------------------------
-- 3. Oportunidades e ideas
-- ---------------------------------------------------------------------
create table if not exists public.oportunidades (
  id             uuid primary key default gen_random_uuid(),
  titulo         text not null check (length(trim(titulo)) between 1 and 200),
  tipo           text check (tipo in ('dolor', 'desarrollo', 'comercial')),
  descripcion    text,                 -- qué se detectó y por qué importa
  a_quien_afecta text,                 -- a quién afecta o beneficia
  ejemplo        text,                 -- ejemplo real o contexto
  etiquetas      uuid[] not null default '{}',
  enlaces        jsonb not null default '[]'::jsonb check (jsonb_typeof(enlaces) = 'array'),
  autor_id       uuid references public.miembros(id),
  creado_en      timestamptz not null default now(),
  editado_por    uuid references public.miembros(id),
  editado_en     timestamptz not null default now(),
  eliminado_por  uuid references public.miembros(id),
  eliminado_en   timestamptz           -- con fecha = está en la papelera
);

create table if not exists public.ideas (
  id             uuid primary key default gen_random_uuid(),
  titulo         text not null check (length(trim(titulo)) between 1 and 200),
  descripcion    text,                 -- qué es y cómo funciona
  tipo           text check (tipo in ('app', 'sistema', 'servicio', 'negocio', 'proyecto', 'otro')),
  estado         text not null default 'propuesta'
                   check (estado in ('propuesta', 'evaluacion', 'desarrollo', 'lanzada', 'descartada')),
  ingresos       text,
  competencia    text,
  etiquetas      uuid[] not null default '{}',
  enlaces        jsonb not null default '[]'::jsonb check (jsonb_typeof(enlaces) = 'array'),
  autor_id       uuid references public.miembros(id),
  creado_en      timestamptz not null default now(),
  editado_por    uuid references public.miembros(id),
  editado_en     timestamptz not null default now(),
  eliminado_por  uuid references public.miembros(id),
  eliminado_en   timestamptz
);

-- Relación oportunidad–idea (muchos a muchos) con nota de cómo la idea la aprovecha
create table if not exists public.vinculos (
  id             uuid primary key default gen_random_uuid(),
  oportunidad_id uuid not null references public.oportunidades(id) on delete cascade,
  idea_id        uuid not null references public.ideas(id) on delete cascade,
  nota           text,
  creado_por     uuid references public.miembros(id),
  creado_en      timestamptz not null default now(),
  unique (oportunidad_id, idea_id)
);


-- ---------------------------------------------------------------------
-- 4. Votos, "Yo también lo veo" e interesados
-- ---------------------------------------------------------------------
create table if not exists public.votos_oportunidades (
  oportunidad_id uuid not null references public.oportunidades(id) on delete cascade,
  miembro_id     uuid not null references public.miembros(id),
  estrellas      smallint not null check (estrellas between 1 and 5),
  actualizado_en timestamptz not null default now(),
  primary key (oportunidad_id, miembro_id)
);

create table if not exists public.votos_ideas (
  idea_id        uuid not null references public.ideas(id) on delete cascade,
  miembro_id     uuid not null references public.miembros(id),
  estrellas      smallint not null check (estrellas between 1 and 5),
  actualizado_en timestamptz not null default now(),
  primary key (idea_id, miembro_id)
);

create table if not exists public.lo_veo (
  oportunidad_id uuid not null references public.oportunidades(id) on delete cascade,
  miembro_id     uuid not null references public.miembros(id),
  creado_en      timestamptz not null default now(),
  primary key (oportunidad_id, miembro_id)
);

create table if not exists public.interesados (
  idea_id    uuid not null references public.ideas(id) on delete cascade,
  miembro_id uuid not null references public.miembros(id),
  creado_en  timestamptz not null default now(),
  primary key (idea_id, miembro_id)
);


-- ---------------------------------------------------------------------
-- 5. Versiones y actividad (se llenan solas; nadie las escribe a mano)
-- ---------------------------------------------------------------------
create table if not exists public.versiones (
  id          bigint generated always as identity primary key,
  tabla       text not null,
  registro_id uuid not null,
  operacion   text not null,       -- crear | editar | eliminar | restaurar | borrar | enlazar | desenlazar
  miembro_id  uuid references public.miembros(id),
  antes       jsonb,
  despues     jsonb,
  creado_en   timestamptz not null default now()
);
create index if not exists versiones_registro on public.versiones (registro_id, creado_en desc);

create table if not exists public.actividad (
  id          bigint generated always as identity primary key,
  miembro_id  uuid references public.miembros(id),
  accion      text not null,
  tabla       text not null,
  registro_id uuid,
  detalle     jsonb,
  creado_en   timestamptz not null default now()
);
create index if not exists actividad_fecha on public.actividad (creado_en desc);


-- =====================================================================
-- Reglas automáticas (triggers)
-- =====================================================================

-- Miembros: normaliza correo, asigna color y gestiona el acceso al activar/desactivar
create or replace function public.antes_guardar_miembro()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  paleta text[] := array['#F59E0B','#3B82F6','#EC4899','#22C55E','#A855F7',
                         '#0EA5E9','#F97316','#84CC16','#E11D48','#6366F1'];
begin
  new.email  := lower(trim(new.email));
  new.nombre := nullif(trim(new.nombre), '');

  if tg_op = 'INSERT' then
    if new.color is null then
      new.color := paleta[1 + ((select count(*) from public.miembros)::int % array_length(paleta, 1))];
    end if;
    select id into new.user_id from auth.users where lower(email) = new.email;
    return new;
  end if;

  -- Al quitar a un miembro (o cambiar su correo) se borra su usuario de acceso:
  -- pierde la sesión de inmediato y no puede volver a pedir código. Sus aportes se conservan.
  if old.user_id is not null and ((old.activo and not new.activo) or new.email <> old.email) then
    delete from auth.users where id = old.user_id;
    new.user_id := null;
  end if;

  if new.activo and new.user_id is null then
    select id into new.user_id from auth.users where lower(email) = new.email;
  end if;
  return new;
end $$;

drop trigger if exists antes_guardar_miembro on public.miembros;
create trigger antes_guardar_miembro before insert or update on public.miembros
  for each row execute function public.antes_guardar_miembro();

-- Acceso: solo los correos autorizados pueden crear usuario (y por lo tanto recibir código)
create or replace function public.validar_nuevo_usuario()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.email is null
     or not exists (select 1 from public.miembros where email = lower(new.email) and activo) then
    raise exception 'Correo no autorizado en Nexo';
  end if;
  return new;
end $$;

drop trigger if exists nexo_validar_nuevo_usuario on auth.users;
create trigger nexo_validar_nuevo_usuario before insert on auth.users
  for each row execute function public.validar_nuevo_usuario();

-- Primer ingreso: enlaza el usuario de acceso con su ficha de miembro
create or replace function public.enlazar_usuario()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.miembros set user_id = new.id where email = lower(new.email) and activo;
  return null;
end $$;

drop trigger if exists nexo_enlazar_usuario on auth.users;
create trigger nexo_enlazar_usuario after insert on auth.users
  for each row execute function public.enlazar_usuario();

-- Oportunidades e ideas: autor, fechas y papelera los pone la base de datos
create or replace function public.sellar_registro()
returns trigger language plpgsql set search_path = ''
as $$
declare
  yo        uuid   := public.mi_id();
  sin_sello text[] := array['editado_por', 'editado_en', 'eliminado_por', 'eliminado_en'];
begin
  if tg_op = 'INSERT' then
    new.autor_id      := coalesce(yo, new.autor_id);
    new.creado_en     := case when yo is not null then now() else coalesce(new.creado_en, now()) end;
    new.editado_por   := new.autor_id;
    new.editado_en    := new.creado_en;
    new.eliminado_por := null;
    new.eliminado_en  := null;
    return new;
  end if;

  new.id        := old.id;
  new.autor_id  := old.autor_id;
  new.creado_en := old.creado_en;

  if old.eliminado_en is null and new.eliminado_en is not null then
    new.eliminado_en := now();
    new.eliminado_por := coalesce(yo, new.eliminado_por);
  elsif new.eliminado_en is null then
    new.eliminado_por := null;
  else
    new.eliminado_en := old.eliminado_en;
    new.eliminado_por := old.eliminado_por;
  end if;

  -- "Última edición" solo cambia si cambió el contenido (no al enviar a la papelera o restaurar)
  if (to_jsonb(new) - sin_sello) is distinct from (to_jsonb(old) - sin_sello) then
    new.editado_por := coalesce(yo, new.editado_por);
    new.editado_en  := now();
  else
    new.editado_por := old.editado_por;
    new.editado_en  := old.editado_en;
  end if;
  return new;
end $$;

drop trigger if exists sellar_registro on public.oportunidades;
create trigger sellar_registro before insert or update on public.oportunidades
  for each row execute function public.sellar_registro();
drop trigger if exists sellar_registro on public.ideas;
create trigger sellar_registro before insert or update on public.ideas
  for each row execute function public.sellar_registro();

-- Vínculos: quién y cuándo; la oportunidad y la idea no se pueden cambiar después
create or replace function public.sellar_vinculo()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.creado_por := coalesce(public.mi_id(), new.creado_por);
    new.creado_en  := now();
  else
    new.id             := old.id;
    new.oportunidad_id := old.oportunidad_id;
    new.idea_id        := old.idea_id;
    new.creado_por     := old.creado_por;
    new.creado_en      := old.creado_en;
  end if;
  return new;
end $$;

drop trigger if exists sellar_vinculo on public.vinculos;
create trigger sellar_vinculo before insert or update on public.vinculos
  for each row execute function public.sellar_vinculo();

-- Etiquetas: quién la creó
create or replace function public.sellar_etiqueta()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.nombre := trim(new.nombre);
  if tg_op = 'INSERT' then
    new.creado_por := coalesce(public.mi_id(), new.creado_por);
    new.creado_en  := now();
  else
    new.creado_por := old.creado_por;
    new.creado_en  := old.creado_en;
  end if;
  return new;
end $$;

drop trigger if exists sellar_etiqueta on public.etiquetas;
create trigger sellar_etiqueta before insert or update on public.etiquetas
  for each row execute function public.sellar_etiqueta();

-- Votos: fecha de actualización
create or replace function public.tocar_actualizado()
returns trigger language plpgsql set search_path = ''
as $$ begin new.actualizado_en := now(); return new; end $$;

drop trigger if exists tocar_actualizado on public.votos_oportunidades;
create trigger tocar_actualizado before insert or update on public.votos_oportunidades
  for each row execute function public.tocar_actualizado();
drop trigger if exists tocar_actualizado on public.votos_ideas;
create trigger tocar_actualizado before insert or update on public.votos_ideas
  for each row execute function public.tocar_actualizado();

-- Historial: guarda una copia de cada cambio (antes y después) y lo anota en la actividad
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

  if tg_table_name = 'vinculos' then
    op := case op when 'crear' then 'enlazar' when 'borrar' then 'desenlazar' else 'editar' end;
    detalle := jsonb_build_object('oportunidad_id', fila->'oportunidad_id', 'idea_id', fila->'idea_id');
  else
    detalle := jsonb_build_object('titulo', fila->'titulo');
  end if;

  insert into public.versiones (tabla, registro_id, operacion, miembro_id, antes, despues)
  values (tg_table_name, (fila->>'id')::uuid, op, yo, antes, despues);

  insert into public.actividad (miembro_id, accion, tabla, registro_id, detalle)
  values (yo, op, tg_table_name, (fila->>'id')::uuid, detalle);

  return null;
end $$;

drop trigger if exists registrar_cambio on public.oportunidades;
create trigger registrar_cambio after insert or update or delete on public.oportunidades
  for each row execute function public.registrar_cambio();
drop trigger if exists registrar_cambio on public.ideas;
create trigger registrar_cambio after insert or update or delete on public.ideas
  for each row execute function public.registrar_cambio();
drop trigger if exists registrar_cambio on public.vinculos;
create trigger registrar_cambio after insert or update or delete on public.vinculos
  for each row execute function public.registrar_cambio();

-- Actividad de votos, "lo veo" e interés
-- Argumentos: acción al agregar, acción al quitar, columna con el id del registro
create or replace function public.registrar_accion()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  fila jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  -- Si lo borra otra persona es porque se vació la papelera: no se anota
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

drop trigger if exists registrar_accion on public.votos_oportunidades;
create trigger registrar_accion after insert or update or delete on public.votos_oportunidades
  for each row execute function public.registrar_accion('votar', 'quitar_voto', 'oportunidad_id');
drop trigger if exists registrar_accion on public.votos_ideas;
create trigger registrar_accion after insert or update or delete on public.votos_ideas
  for each row execute function public.registrar_accion('votar', 'quitar_voto', 'idea_id');
drop trigger if exists registrar_accion on public.lo_veo;
create trigger registrar_accion after insert or delete on public.lo_veo
  for each row execute function public.registrar_accion('lo_veo', 'quitar_lo_veo', 'oportunidad_id');
drop trigger if exists registrar_accion on public.interesados;
create trigger registrar_accion after insert or delete on public.interesados
  for each row execute function public.registrar_accion('interesa', 'quitar_interes', 'idea_id');


-- =====================================================================
-- Acciones especiales (se llaman desde la app)
-- =====================================================================

-- Administrador: agregar (o reactivar) un correo autorizado
create or replace function public.agregar_miembro(p_email text, p_nombre text default null)
returns public.miembros language plpgsql security definer set search_path = ''
as $$
declare m public.miembros;
begin
  if not public.es_admin() then
    raise exception 'Solo el administrador puede agregar miembros';
  end if;
  insert into public.miembros (email, nombre)
  values (lower(trim(p_email)), nullif(trim(p_nombre), ''))
  on conflict (email) do update
    set activo = true,
        nombre = coalesce(excluded.nombre, public.miembros.nombre)
  returning * into m;
  return m;
end $$;

-- Administrador: quitar un miembro (pierde el acceso; sus aportes se conservan)
create or replace function public.quitar_miembro(p_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.es_admin() then
    raise exception 'Solo el administrador puede quitar miembros';
  end if;
  if p_id = public.mi_id() then
    raise exception 'No puedes quitarte a ti mismo';
  end if;
  update public.miembros set activo = false where id = p_id;
end $$;

-- Marca la visita actual y devuelve la anterior (para "Novedades desde tu última visita")
create or replace function public.marcar_visita()
returns timestamptz language plpgsql security definer set search_path = ''
as $$
declare anterior timestamptz;
begin
  select ultima_visita into anterior from public.miembros where user_id = auth.uid() and activo;
  update public.miembros set ultima_visita = now() where user_id = auth.uid() and activo;
  return anterior;
end $$;

-- Administrador: vaciar la papelera definitivamente
create or replace function public.vaciar_papelera()
returns integer language plpgsql security definer set search_path = ''
as $$
declare n1 integer; n2 integer;
begin
  if not public.es_admin() then
    raise exception 'Solo el administrador puede vaciar la papelera';
  end if;
  delete from public.oportunidades where eliminado_en is not null;  get diagnostics n1 = row_count;
  delete from public.ideas         where eliminado_en is not null;  get diagnostics n2 = row_count;
  return n1 + n2;
end $$;


-- =====================================================================
-- Seguridad: permisos y reglas de acceso por fila
-- =====================================================================

-- Nadie sin sesión (anon) puede tocar nada
revoke all on public.miembros, public.etiquetas, public.oportunidades, public.ideas,
              public.vinculos, public.votos_oportunidades, public.votos_ideas,
              public.lo_veo, public.interesados, public.versiones, public.actividad
  from anon, authenticated;

grant select on public.miembros to authenticated;
grant update (nombre, color) on public.miembros to authenticated;   -- perfil propio
grant select, insert, update, delete on public.etiquetas, public.oportunidades, public.ideas,
  public.vinculos, public.votos_oportunidades, public.votos_ideas, public.lo_veo, public.interesados
  to authenticated;
grant select on public.versiones, public.actividad to authenticated;

-- Funciones: las de ayuda y acciones solo para usuarios con sesión; las internas para nadie
revoke execute on function public.mi_id(), public.es_miembro(), public.es_admin(),
  public.agregar_miembro(text, text), public.quitar_miembro(uuid), public.marcar_visita(),
  public.vaciar_papelera()
  from public, anon;
grant execute on function public.mi_id(), public.es_miembro(), public.es_admin(),
  public.agregar_miembro(text, text), public.quitar_miembro(uuid), public.marcar_visita(),
  public.vaciar_papelera()
  to authenticated;
revoke execute on function public.antes_guardar_miembro(), public.validar_nuevo_usuario(),
  public.enlazar_usuario(), public.sellar_registro(), public.sellar_vinculo(),
  public.sellar_etiqueta(), public.tocar_actualizado(), public.registrar_cambio(),
  public.registrar_accion()
  from public, anon, authenticated;
-- El servicio de acceso de Supabase ejecuta los filtros de nuevos usuarios
grant execute on function public.validar_nuevo_usuario(), public.enlazar_usuario(),
  public.antes_guardar_miembro()
  to supabase_auth_admin;

alter table public.miembros            enable row level security;
alter table public.etiquetas           enable row level security;
alter table public.oportunidades       enable row level security;
alter table public.ideas               enable row level security;
alter table public.vinculos            enable row level security;
alter table public.votos_oportunidades enable row level security;
alter table public.votos_ideas         enable row level security;
alter table public.lo_veo              enable row level security;
alter table public.interesados         enable row level security;
alter table public.versiones           enable row level security;
alter table public.actividad           enable row level security;

-- Miembros
drop policy if exists "ver miembros" on public.miembros;
create policy "ver miembros" on public.miembros for select to authenticated
  using ((select public.es_miembro()));
drop policy if exists "editar perfil" on public.miembros;
create policy "editar perfil" on public.miembros for update to authenticated
  using      ((user_id = (select auth.uid()) and activo) or (select public.es_admin()))
  with check ((user_id = (select auth.uid()) and activo) or (select public.es_admin()));

-- Etiquetas: todos ven y crean; solo el administrador edita o borra
drop policy if exists "ver etiquetas" on public.etiquetas;
create policy "ver etiquetas" on public.etiquetas for select to authenticated
  using ((select public.es_miembro()));
drop policy if exists "crear etiquetas" on public.etiquetas;
create policy "crear etiquetas" on public.etiquetas for insert to authenticated
  with check ((select public.es_miembro()));
drop policy if exists "editar etiquetas" on public.etiquetas;
create policy "editar etiquetas" on public.etiquetas for update to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));
drop policy if exists "borrar etiquetas" on public.etiquetas;
create policy "borrar etiquetas" on public.etiquetas for delete to authenticated
  using ((select public.es_admin()));

-- Oportunidades e ideas: todos ven, crean, editan y envían a la papelera;
-- borrar definitivamente solo el administrador y solo desde la papelera
drop policy if exists "ver oportunidades" on public.oportunidades;
create policy "ver oportunidades" on public.oportunidades for select to authenticated
  using ((select public.es_miembro()));
drop policy if exists "crear oportunidades" on public.oportunidades;
create policy "crear oportunidades" on public.oportunidades for insert to authenticated
  with check ((select public.es_miembro()));
drop policy if exists "editar oportunidades" on public.oportunidades;
create policy "editar oportunidades" on public.oportunidades for update to authenticated
  using ((select public.es_miembro())) with check ((select public.es_miembro()));
drop policy if exists "borrar oportunidades" on public.oportunidades;
create policy "borrar oportunidades" on public.oportunidades for delete to authenticated
  using ((select public.es_admin()) and eliminado_en is not null);

drop policy if exists "ver ideas" on public.ideas;
create policy "ver ideas" on public.ideas for select to authenticated
  using ((select public.es_miembro()));
drop policy if exists "crear ideas" on public.ideas;
create policy "crear ideas" on public.ideas for insert to authenticated
  with check ((select public.es_miembro()));
drop policy if exists "editar ideas" on public.ideas;
create policy "editar ideas" on public.ideas for update to authenticated
  using ((select public.es_miembro())) with check ((select public.es_miembro()));
drop policy if exists "borrar ideas" on public.ideas;
create policy "borrar ideas" on public.ideas for delete to authenticated
  using ((select public.es_admin()) and eliminado_en is not null);

-- Vínculos: todos los miembros
drop policy if exists "ver vinculos" on public.vinculos;
create policy "ver vinculos" on public.vinculos for select to authenticated
  using ((select public.es_miembro()));
drop policy if exists "crear vinculos" on public.vinculos;
create policy "crear vinculos" on public.vinculos for insert to authenticated
  with check ((select public.es_miembro()));
drop policy if exists "editar vinculos" on public.vinculos;
create policy "editar vinculos" on public.vinculos for update to authenticated
  using ((select public.es_miembro())) with check ((select public.es_miembro()));
drop policy if exists "borrar vinculos" on public.vinculos;
create policy "borrar vinculos" on public.vinculos for delete to authenticated
  using ((select public.es_miembro()));

-- Votos, "lo veo" e interesados: todos ven; cada uno solo gestiona lo suyo
drop policy if exists "ver votos" on public.votos_oportunidades;
create policy "ver votos" on public.votos_oportunidades for select to authenticated
  using ((select public.es_miembro()));
drop policy if exists "votar" on public.votos_oportunidades;
create policy "votar" on public.votos_oportunidades for insert to authenticated
  with check (miembro_id = (select public.mi_id()));
drop policy if exists "cambiar voto" on public.votos_oportunidades;
create policy "cambiar voto" on public.votos_oportunidades for update to authenticated
  using (miembro_id = (select public.mi_id())) with check (miembro_id = (select public.mi_id()));
drop policy if exists "quitar voto" on public.votos_oportunidades;
create policy "quitar voto" on public.votos_oportunidades for delete to authenticated
  using (miembro_id = (select public.mi_id()));

drop policy if exists "ver votos" on public.votos_ideas;
create policy "ver votos" on public.votos_ideas for select to authenticated
  using ((select public.es_miembro()));
drop policy if exists "votar" on public.votos_ideas;
create policy "votar" on public.votos_ideas for insert to authenticated
  with check (miembro_id = (select public.mi_id()));
drop policy if exists "cambiar voto" on public.votos_ideas;
create policy "cambiar voto" on public.votos_ideas for update to authenticated
  using (miembro_id = (select public.mi_id())) with check (miembro_id = (select public.mi_id()));
drop policy if exists "quitar voto" on public.votos_ideas;
create policy "quitar voto" on public.votos_ideas for delete to authenticated
  using (miembro_id = (select public.mi_id()));

drop policy if exists "ver lo veo" on public.lo_veo;
create policy "ver lo veo" on public.lo_veo for select to authenticated
  using ((select public.es_miembro()));
drop policy if exists "marcar lo veo" on public.lo_veo;
create policy "marcar lo veo" on public.lo_veo for insert to authenticated
  with check (miembro_id = (select public.mi_id()));
drop policy if exists "quitar lo veo" on public.lo_veo;
create policy "quitar lo veo" on public.lo_veo for delete to authenticated
  using (miembro_id = (select public.mi_id()));

drop policy if exists "ver interesados" on public.interesados;
create policy "ver interesados" on public.interesados for select to authenticated
  using ((select public.es_miembro()));
drop policy if exists "marcar interes" on public.interesados;
create policy "marcar interes" on public.interesados for insert to authenticated
  with check (miembro_id = (select public.mi_id()));
drop policy if exists "quitar interes" on public.interesados;
create policy "quitar interes" on public.interesados for delete to authenticated
  using (miembro_id = (select public.mi_id()));

-- Versiones y actividad: solo lectura
drop policy if exists "ver versiones" on public.versiones;
create policy "ver versiones" on public.versiones for select to authenticated
  using ((select public.es_miembro()));
drop policy if exists "ver actividad" on public.actividad;
create policy "ver actividad" on public.actividad for select to authenticated
  using ((select public.es_miembro()));


-- =====================================================================
-- Tiempo real: estas tablas avisan sus cambios a todos al instante
-- =====================================================================
do $$
declare t text;
begin
  foreach t in array array['miembros', 'etiquetas', 'oportunidades', 'ideas', 'vinculos',
                           'votos_oportunidades', 'votos_ideas', 'lo_veo', 'interesados', 'actividad']
  loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;


-- =====================================================================
-- Datos iniciales: etiquetas base
-- =====================================================================
insert into public.etiquetas (nombre)
values ('Salud'), ('Finanzas'), ('Educación'), ('Hogar'), ('Trabajo'),
       ('Comercio'), ('Transporte'), ('Tecnología'), ('Ocio')
on conflict do nothing;
