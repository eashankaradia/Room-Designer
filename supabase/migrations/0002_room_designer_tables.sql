-- Room Designer cloud save, in the shared "My House Dashboard" Supabase project.
-- Every table is prefixed rd_ and kept apart from the dashboard's own tables
-- (which already use names like rooms, projects, collections, inspiration),
-- so the two apps can be merged later without clashes.
-- Ids are the app's own string ids. Each row holds one object as JSON, exactly
-- as the app stores it, plus a few columns for listing and joining later.
-- Row-level security: every row belongs to the signed-in user who saved it.

create table public.rd_homes (
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id          text not null,
  name        text not null default '',
  data        jsonb not null,
  updated_at  timestamptz not null default now(),
  primary key (owner_id, id)
);

create table public.rd_rooms (
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id          text not null,
  home_id     text,
  name        text not null default '',
  data        jsonb not null,
  updated_at  timestamptz not null default now(),
  primary key (owner_id, id)
);
create index rd_rooms_home_idx on public.rd_rooms (owner_id, home_id);

create table public.rd_products (
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id          text not null,
  name        text not null default '',
  data        jsonb not null,
  updated_at  timestamptz not null default now(),
  primary key (owner_id, id)
);

create table public.rd_schemes (
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id          text not null,
  data        jsonb not null,
  updated_at  timestamptz not null default now(),
  primary key (owner_id, id)
);

create table public.rd_inspiration (
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id          text not null,
  home_id     text,
  data        jsonb not null,
  updated_at  timestamptz not null default now(),
  primary key (owner_id, id)
);

-- Pictures (product photos, reference photos, inspiration, mockups) live in the
-- private rd-images bucket under <user id>/<image id>.
insert into storage.buckets (id, name, public) values ('rd-images', 'rd-images', false)
on conflict (id) do nothing;

do $$
declare t text;
begin
  foreach t in array array['rd_homes','rd_rooms','rd_products','rd_schemes','rd_inspiration'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I_select on public.%I for select to authenticated using ((select auth.uid()) = owner_id)', t, t);
    execute format('create policy %I_insert on public.%I for insert to authenticated with check ((select auth.uid()) = owner_id)', t, t);
    execute format('create policy %I_update on public.%I for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id)', t, t);
    execute format('create policy %I_delete on public.%I for delete to authenticated using ((select auth.uid()) = owner_id)', t, t);
  end loop;
end $$;

create policy rd_images_select on storage.objects for select to authenticated
  using (bucket_id = 'rd-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy rd_images_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'rd-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy rd_images_update on storage.objects for update to authenticated
  using (bucket_id = 'rd-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy rd_images_delete on storage.objects for delete to authenticated
  using (bucket_id = 'rd-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
