-- Room Designer: initial relational schema (designed in Phase 1, applied in Phase 5).
-- All lengths are centimetres (numeric(8,2)); all angles are degrees.
-- Row-level security restricts every row to its owner.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Projects and rooms
-- ---------------------------------------------------------------------------

create table public.projects (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references auth.users (id) on delete cascade default auth.uid(),
  name        text not null check (char_length(name) between 1 and 200),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.rooms (
  id                  uuid primary key default gen_random_uuid(),
  project_id          uuid not null references public.projects (id) on delete cascade,
  owner_id            uuid not null references auth.users (id) on delete cascade default auth.uid(),
  name                text not null,
  length_cm           numeric(8,2) not null check (length_cm between 50 and 5000),
  width_cm            numeric(8,2) not null check (width_cm between 50 and 5000),
  ceiling_height_cm   numeric(8,2) not null check (ceiling_height_cm between 150 and 1000),
  wall_thickness_cm   numeric(8,2) not null check (wall_thickness_cm between 5 and 100),
  skirting_height_cm  numeric(8,2) not null check (skirting_height_cm between 0 and 50),
  -- default finishes; a design can override them
  floor_material      text not null,
  wall_finish         jsonb not null,                       -- { "kind": "paint", "color": "#...", ... }
  ceiling_color       text not null,
  skirting_color      text not null,
  skirting_profile    text not null default 'square' check (skirting_profile in ('square','bullnose','ogee')),
  wall_finishes       jsonb not null default '{}'::jsonb,  -- per-wall overrides of wall_finish
  lighting            jsonb not null default '{}'::jsonb,  -- preset, daylight, sun, ambient, fixtures, exposure
  views               jsonb not null default '[]'::jsonb,  -- saved camera views
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index rooms_project_idx on public.rooms (project_id);

-- Doors, windows, bay windows, radiators, cupboards, chimney breasts, alcoves, pillars, sockets.
-- Common placement columns are typed; type-specific settings live in params.
create table public.architectural_features (
  id            uuid primary key default gen_random_uuid(),
  room_id       uuid not null references public.rooms (id) on delete cascade,
  owner_id      uuid not null references auth.users (id) on delete cascade default auth.uid(),
  type          text not null check (type in ('door','window','bayWindow','radiator','cupboard','chimneyBreast','alcove','structural','socket')),
  label         text not null,
  wall          text not null check (wall in ('north','east','south','west')),
  offset_cm     numeric(8,2) not null,   -- from the wall's left corner, seen from inside
  elevation_cm  numeric(8,2) not null,   -- from finished floor to bottom edge
  width_cm      numeric(8,2) not null check (width_cm > 0),
  height_cm     numeric(8,2) not null check (height_cm > 0),
  locked        boolean not null default false,
  params        jsonb not null default '{}'::jsonb,  -- e.g. {"hinge":"left","swing":"inward"}
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index features_room_idx on public.architectural_features (room_id);

-- Room photos and floor plans (files in the "references" storage bucket).
create table public.reference_images (
  id            uuid primary key default gen_random_uuid(),
  room_id       uuid not null references public.rooms (id) on delete cascade,
  owner_id      uuid not null references auth.users (id) on delete cascade default auth.uid(),
  kind          text not null check (kind in ('photo','floor_plan')),
  storage_path  text not null,
  name          text not null,
  -- floor plan calibration
  width_cm      numeric(8,2),
  offset_x_cm   numeric(8,2),
  offset_z_cm   numeric(8,2),
  opacity       numeric(3,2),
  show_in_3d    boolean,
  created_at    timestamptz not null default now()
);
create index reference_images_room_idx on public.reference_images (room_id);

-- ---------------------------------------------------------------------------
-- Products (Phase 3) and furniture library
-- ---------------------------------------------------------------------------

create table public.products (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null references auth.users (id) on delete cascade default auth.uid(),
  name            text not null,
  retailer        text,
  source_url      text,                      -- always kept so the retailer page can be revisited
  price_amount    numeric(10,2),
  price_currency  text,
  description     text,
  category        text not null default 'other',
  colour          text,
  materials       text[],
  width_cm        numeric(8,2),
  depth_cm        numeric(8,2),
  height_cm       numeric(8,2),
  dimensions_source text check (dimensions_source in ('extracted','manual','estimated')),
  -- 3D representation: an exact manufacturer model, or an approximate generated one
  model_kind      text not null default 'procedural' check (model_kind in ('manufacturer_model','image_based','procedural')),
  model_path      text,                      -- storage path of a GLB/GLTF when available
  procedural_params jsonb not null default '{}'::jsonb,
  extraction_meta jsonb not null default '{}'::jsonb,
  notes           text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table public.product_images (
  id            uuid primary key default gen_random_uuid(),
  product_id    uuid not null references public.products (id) on delete cascade,
  owner_id      uuid not null references auth.users (id) on delete cascade default auth.uid(),
  source_url    text,
  storage_path  text,
  sort_order    integer not null default 0
);

create table public.collections (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references auth.users (id) on delete cascade default auth.uid(),
  name        text not null,
  created_at  timestamptz not null default now()
);

create table public.collection_products (
  collection_id uuid not null references public.collections (id) on delete cascade,
  product_id    uuid not null references public.products (id) on delete cascade,
  owner_id      uuid not null references auth.users (id) on delete cascade default auth.uid(),
  primary key (collection_id, product_id)
);

-- ---------------------------------------------------------------------------
-- Designs, placements and versions
-- ---------------------------------------------------------------------------

create table public.materials (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid references auth.users (id) on delete cascade default auth.uid(), -- null = built-in
  name        text not null,
  category    text not null check (category in ('wall','floor','furniture','fabric','metal','other')),
  params      jsonb not null default '{}'::jsonb
);

create table public.designs (
  id              uuid primary key default gen_random_uuid(),
  room_id         uuid not null references public.rooms (id) on delete cascade,
  owner_id        uuid not null references auth.users (id) on delete cascade default auth.uid(),
  name            text not null,
  duplicated_from uuid references public.designs (id) on delete set null,
  finishes        jsonb not null default '{}'::jsonb,   -- per-design wall/floor/lighting overrides
  camera          jsonb,                                -- last camera, to reopen exactly where you left off
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index designs_room_idx on public.designs (room_id);

create table public.furniture_placements (
  id            uuid primary key default gen_random_uuid(),
  design_id     uuid not null references public.designs (id) on delete cascade,
  product_id    uuid not null references public.products (id) on delete restrict,
  owner_id      uuid not null references auth.users (id) on delete cascade default auth.uid(),
  x_cm          numeric(8,2) not null,
  y_cm          numeric(8,2) not null default 0,
  z_cm          numeric(8,2) not null,
  rotation_deg  numeric(6,2) not null default 0,
  -- dimensions may be overridden per placement; stored independently of visual scale
  width_cm      numeric(8,2),
  depth_cm      numeric(8,2),
  height_cm     numeric(8,2),
  material_overrides jsonb not null default '{}'::jsonb,
  locked        boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index placements_design_idx on public.furniture_placements (design_id);

create table public.design_versions (
  id          uuid primary key default gen_random_uuid(),
  design_id   uuid not null references public.designs (id) on delete cascade,
  owner_id    uuid not null references auth.users (id) on delete cascade default auth.uid(),
  label       text,
  snapshot    jsonb not null,   -- full room + design state at save time
  created_at  timestamptz not null default now()
);
create index design_versions_design_idx on public.design_versions (design_id, created_at desc);

-- ---------------------------------------------------------------------------
-- updated_at and row-level security
-- ---------------------------------------------------------------------------

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['projects','rooms','architectural_features','products','designs','furniture_placements'] loop
    execute format('create trigger %I_touch before update on public.%I for each row execute function public.touch_updated_at()', t, t);
  end loop;

  foreach t in array array['projects','rooms','architectural_features','reference_images','products','product_images',
                           'collections','collection_products','designs','furniture_placements','design_versions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I_owner on public.%I for all using (owner_id = auth.uid()) with check (owner_id = auth.uid())', t, t);
  end loop;
end $$;

alter table public.materials enable row level security;
create policy materials_read on public.materials for select using (owner_id is null or owner_id = auth.uid());
create policy materials_write on public.materials for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
