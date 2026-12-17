-- =====================================================================
-- Nexo · Imágenes en descripciones y comentarios
-- Pegar completo en Supabase → SQL Editor → New query → Run.
-- No borra ni modifica lo ya registrado; se puede volver a ejecutar.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Espacio privado para las imágenes (solo miembros pueden verlas)
--    Cada imagen se guarda en dos tamaños: <id>.webp y su miniatura <id>.m.webp
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('imagenes', 'imagenes', false, 3145728, array['image/webp', 'image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "nexo: ver imagenes" on storage.objects;
create policy "nexo: ver imagenes" on storage.objects for select to authenticated
  using (bucket_id = 'imagenes' and (select public.es_miembro()));

drop policy if exists "nexo: subir imagenes" on storage.objects;
create policy "nexo: subir imagenes" on storage.objects for insert to authenticated
  with check (bucket_id = 'imagenes' and (select public.es_miembro())
              and name ~ '^[0-9a-f-]{36}(\.m)?\.(webp|jpg)$');

-- Borra quien la subió, o el administrador
drop policy if exists "nexo: borrar imagenes" on storage.objects;
create policy "nexo: borrar imagenes" on storage.objects for delete to authenticated
  using (bucket_id = 'imagenes' and (owner_id = (select auth.uid())::text or (select public.es_admin())));


-- ---------------------------------------------------------------------
-- 2. Lista de imágenes en oportunidades, ideas y comentarios
-- ---------------------------------------------------------------------
create or replace function public.rutas_imagenes_validas(p text[])
returns boolean language sql immutable set search_path = ''
as $$ select coalesce(bool_and(r ~ '^[0-9a-f-]{36}\.(webp|jpg)$'), true) from unnest(p) r $$;

alter table public.oportunidades add column if not exists imagenes text[] not null default '{}';
alter table public.ideas         add column if not exists imagenes text[] not null default '{}';
alter table public.comentarios   add column if not exists imagenes text[] not null default '{}';

alter table public.oportunidades drop constraint if exists oportunidades_imagenes_check;
alter table public.oportunidades add constraint oportunidades_imagenes_check
  check (cardinality(imagenes) <= 6 and public.rutas_imagenes_validas(imagenes));
alter table public.ideas drop constraint if exists ideas_imagenes_check;
alter table public.ideas add constraint ideas_imagenes_check
  check (cardinality(imagenes) <= 6 and public.rutas_imagenes_validas(imagenes));
alter table public.comentarios drop constraint if exists comentarios_imagenes_check;
alter table public.comentarios add constraint comentarios_imagenes_check
  check (cardinality(imagenes) <= 3 and public.rutas_imagenes_validas(imagenes));

-- Un comentario puede ser solo imágenes (sin texto)
do $$
declare c text;
begin
  for c in select conname from pg_constraint
            where conrelid = 'public.comentarios'::regclass and contype = 'c'
              and pg_get_constraintdef(oid) like '%length(TRIM(BOTH FROM texto))%'
  loop
    execute format('alter table public.comentarios drop constraint %I', c);
  end loop;
end $$;
alter table public.comentarios add constraint comentarios_texto_check
  check (length(trim(texto)) <= 4000 and (length(trim(texto)) >= 1 or cardinality(imagenes) > 0));


-- Avisos de un comentario que solo trae imágenes: el extracto dice "(imagen)"
create or replace function public.al_comentar()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_autor  uuid;
  v_titulo text;
  v_det    jsonb;
  v_m      uuid;
  v_extracto text;
begin
  if new.oportunidad_id is not null then
    select o.autor_id, o.titulo into v_autor, v_titulo from public.oportunidades o where o.id = new.oportunidad_id;
  else
    select i.autor_id, i.titulo into v_autor, v_titulo from public.ideas i where i.id = new.idea_id;
  end if;
  v_extracto := case when new.texto = '' then '(imagen)' else left(new.texto, 140) end;
  v_det := jsonb_build_object('titulo', v_titulo, 'comentario_id', new.id, 'extracto', v_extracto);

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
          jsonb_build_object('titulo', v_titulo, 'extracto', v_extracto));
  return null;
end $$;
revoke execute on function public.al_comentar() from public, anon, authenticated;


-- Verificación: debe mostrar el espacio "imagenes" (privado) y 3 columnas nuevas
select 'espacio' as que, id as nombre, case when public then 'público' else 'privado' end as detalle
  from storage.buckets where id = 'imagenes'
union all
select 'columna', table_name, column_name
  from information_schema.columns
 where table_schema = 'public' and column_name = 'imagenes';
