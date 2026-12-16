-- Room Designer read-only links, in the shared "My House Dashboard" Supabase
-- project. Only rd_ objects are created here.
--
-- A share is a secret link (/s/<token>) to one home or one room. Anyone with
-- the link can look round it, live, but nothing lets them change it: they get
-- the rooms, the home and the products used, through one read-only function,
-- and only the photos and 3D files those rooms use. Deleting the share row
-- turns the link off at once.

create table public.rd_shares (
  token       uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind        text not null check (kind in ('home', 'room')),
  target_id   text not null,
  name        text not null default '',
  created_at  timestamptz not null default now()
);
create index rd_shares_owner_idx on public.rd_shares (owner_id);

alter table public.rd_shares enable row level security;
create policy rd_shares_select on public.rd_shares for select to authenticated using (owner_id = (select auth.uid()));
create policy rd_shares_insert on public.rd_shares for insert to authenticated with check (owner_id = (select auth.uid()));
create policy rd_shares_delete on public.rd_shares for delete to authenticated using (owner_id = (select auth.uid()));

-- Whose rows a share can show: the person who shared it and their household.
create function public.rd_owners_of(p_user uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select p_user
  union
  select m.user_id from public.rd_household_members m
  where m.household_id = (select household_id from public.rd_household_members where user_id = p_user)
$$;

-- The rooms a share shows.
create function public.rd_share_rooms(p_token uuid) returns setof public.rd_rooms
language sql stable security definer set search_path = '' as $$
  select r.* from public.rd_shares s
  join public.rd_rooms r on r.owner_id in (select public.rd_owners_of(s.owner_id))
  where s.token = p_token
    and ((s.kind = 'room' and r.id = s.target_id) or (s.kind = 'home' and r.home_id = s.target_id))
$$;

-- Everything a link shows, for anyone who has the link. Null when the link was turned off.
create function public.rd_open_share(p_token uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  s public.rd_shares;
  room_text text;
begin
  select * into s from public.rd_shares where token = p_token;
  if not found then return null; end if;
  select coalesce(string_agg(data::text, ' '), '') into room_text from public.rd_share_rooms(p_token);
  return jsonb_build_object(
    'kind', s.kind,
    'target', s.target_id,
    'name', s.name,
    'owners', (select coalesce(jsonb_agg(o), '[]'::jsonb) from public.rd_owners_of(s.owner_id) o),
    'homes', (select coalesce(jsonb_agg(h.data), '[]'::jsonb) from public.rd_homes h
              where h.owner_id in (select public.rd_owners_of(s.owner_id))
                and h.id in (select home_id from public.rd_share_rooms(p_token) union select s.target_id where s.kind = 'home')),
    'rooms', (select coalesce(jsonb_agg(r.data), '[]'::jsonb) from public.rd_share_rooms(p_token) r),
    'products', (select coalesce(jsonb_agg(p.data), '[]'::jsonb) from public.rd_products p
                 where p.owner_id in (select public.rd_owners_of(s.owner_id)) and position(p.id in room_text) > 0)
  );
end $$;

-- Is this photo or 3D file (<owner>/<img|model>/<key>) used by something someone has shared?
create function public.rd_shared_file(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select length(split_part(p_name, '/', 3)) >= 8 and exists (
    select 1 from public.rd_shares s
    cross join lateral (select coalesce(string_agg(r.data::text, ' '), '') as t from public.rd_share_rooms(s.token) r) x
    where split_part(p_name, '/', 1) in (select o::text from public.rd_owners_of(s.owner_id) o)
      and (position(split_part(p_name, '/', 3) in x.t) > 0
           or exists (select 1 from public.rd_products p
                      where p.owner_id in (select public.rd_owners_of(s.owner_id))
                        and position(p.id in x.t) > 0
                        and position(split_part(p_name, '/', 3) in p.data::text) > 0))
  )
$$;

revoke execute on function public.rd_owners_of(uuid) from public, anon, authenticated;
revoke execute on function public.rd_share_rooms(uuid) from public, anon, authenticated;
grant execute on function public.rd_open_share(uuid) to anon, authenticated;
grant execute on function public.rd_shared_file(text) to anon, authenticated;

-- People with a link can read the photos and 3D files the shared rooms use, and nothing else.
create policy rd_images_shared_select on storage.objects for select to anon, authenticated
  using (bucket_id = 'rd-images' and public.rd_shared_file(name));
