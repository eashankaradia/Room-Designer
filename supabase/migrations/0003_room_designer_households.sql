-- Room Designer households, in the shared "My House Dashboard" Supabase project.
-- Only rd_ objects are created or changed here; the dashboard's own household
-- tables are left alone.
--
-- A household is a group of accounts that share everything in Room Designer:
-- homes, rooms, designs, products, schemes, inspiration and photos. The person
-- who starts it is its owner and decides who is in it: they invite people by
-- email and can remove them. Each account is in at most one household.
-- Rows keep the owner_id of the person who first saved them, so each person's
-- own work can still be shown on its own.

create table public.rd_households (
  id          uuid primary key default gen_random_uuid(),
  name        text not null default 'Our home',
  owner_id    uuid not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now()
);

create table public.rd_household_members (
  household_id  uuid not null references public.rd_households (id) on delete cascade,
  user_id       uuid not null unique references auth.users (id) on delete cascade,
  email         text not null default '',
  role          text not null check (role in ('owner', 'member')),
  joined_at     timestamptz not null default now(),
  primary key (household_id, user_id)
);

create table public.rd_household_invites (
  household_id  uuid not null references public.rd_households (id) on delete cascade,
  email         text not null check (email = lower(email)),
  invited_by    uuid references auth.users (id) on delete set null,
  invited_by_email text not null default '',
  created_at    timestamptz not null default now(),
  primary key (household_id, email)
);
create index rd_household_invites_email_idx on public.rd_household_invites (email);

alter table public.rd_households enable row level security;
alter table public.rd_household_members enable row level security;
alter table public.rd_household_invites enable row level security;

-- Helpers. Security definer so policies can read membership without recursion.

create function public.rd_my_household() returns uuid
language sql stable security definer set search_path = '' as $$
  select household_id from public.rd_household_members where user_id = (select auth.uid())
$$;

-- The accounts whose Room Designer data the caller can see: themselves and
-- everyone in their household.
create function public.rd_visible_owners() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select (select auth.uid())
  union
  select m.user_id from public.rd_household_members m
  where m.household_id = (select household_id from public.rd_household_members where user_id = (select auth.uid()))
$$;

create function public.rd_my_email() returns text
language sql stable set search_path = '' as $$
  select lower(coalesce((select auth.jwt()) ->> 'email', ''))
$$;

create policy rd_households_select on public.rd_households for select to authenticated
  using (id = (select public.rd_my_household())
         or id in (select household_id from public.rd_household_invites where email = (select public.rd_my_email())));
create policy rd_household_members_select on public.rd_household_members for select to authenticated
  using (household_id = (select public.rd_my_household()));
create policy rd_household_invites_select on public.rd_household_invites for select to authenticated
  using (household_id = (select public.rd_my_household()) or email = (select public.rd_my_email()));
-- Households are changed only through the functions below.

-- Shared data: everyone in a household can see, add, change and delete it.
do $$
declare t text;
begin
  foreach t in array array['rd_homes','rd_rooms','rd_products','rd_schemes','rd_inspiration'] loop
    execute format('drop policy %I_select on public.%I', t, t);
    execute format('drop policy %I_insert on public.%I', t, t);
    execute format('drop policy %I_update on public.%I', t, t);
    execute format('drop policy %I_delete on public.%I', t, t);
    execute format('create policy %I_select on public.%I for select to authenticated using (owner_id in (select public.rd_visible_owners()))', t, t);
    execute format('create policy %I_insert on public.%I for insert to authenticated with check (owner_id in (select public.rd_visible_owners()))', t, t);
    execute format('create policy %I_update on public.%I for update to authenticated using (owner_id in (select public.rd_visible_owners())) with check (owner_id in (select public.rd_visible_owners()))', t, t);
    execute format('create policy %I_delete on public.%I for delete to authenticated using (owner_id in (select public.rd_visible_owners()))', t, t);
  end loop;
end $$;

-- Photos and 3D files: everyone reads the household's folders; each person
-- still writes only into their own folder.
drop policy rd_images_select on storage.objects;
create policy rd_images_select on storage.objects for select to authenticated
  using (bucket_id = 'rd-images' and (storage.foldername(name))[1] in (select o::text from public.rd_visible_owners() o));

-- Managing the household.

-- Invite someone by email. Starts a household (with the caller as owner) if
-- the caller isn't in one yet. Only the owner can invite.
create function public.rd_household_invite(p_email text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  hh uuid;
  addr text := lower(trim(p_email));
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if addr !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'That doesn''t look like an email address.'; end if;
  if addr = public.rd_my_email() then raise exception 'That''s your own email.'; end if;
  select household_id into hh from public.rd_household_members where user_id = me;
  if hh is null then
    insert into public.rd_households (owner_id) values (me) returning id into hh;
    insert into public.rd_household_members (household_id, user_id, email, role) values (hh, me, public.rd_my_email(), 'owner');
  elsif not exists (select 1 from public.rd_household_members where household_id = hh and user_id = me and role = 'owner') then
    raise exception 'Only the household owner can invite people.';
  end if;
  if exists (select 1 from public.rd_household_members where household_id = hh and email = addr) then
    raise exception 'They''re already in your household.';
  end if;
  insert into public.rd_household_invites (household_id, email, invited_by, invited_by_email) values (hh, addr, me, public.rd_my_email())
  on conflict (household_id, email) do nothing;
  return hh;
end $$;

create function public.rd_household_cancel_invite(p_email text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.rd_household_invites i
  using public.rd_households h
  where i.household_id = h.id and h.owner_id = auth.uid() and i.email = lower(trim(p_email));
end $$;

-- Accept an invite sent to the caller's email. Leaves any household the
-- caller is in now; an owner who has other members must remove them first.
create function public.rd_household_accept(p_household uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  addr text := public.rd_my_email();
  cur record;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if not exists (select 1 from public.rd_household_invites where household_id = p_household and email = addr) then
    raise exception 'That invite is no longer open.';
  end if;
  select household_id, role into cur from public.rd_household_members where user_id = me;
  if found and cur.household_id <> p_household then
    if cur.role = 'owner' then
      if exists (select 1 from public.rd_household_members where household_id = cur.household_id and user_id <> me) then
        raise exception 'You run a household with other people in it. Remove them first, then join.';
      end if;
      delete from public.rd_households where id = cur.household_id;
    else
      delete from public.rd_household_members where user_id = me;
    end if;
  end if;
  insert into public.rd_household_members (household_id, user_id, email, role)
  values (p_household, me, addr, 'member')
  on conflict (household_id, user_id) do nothing;
  delete from public.rd_household_invites where email = addr;
end $$;

create function public.rd_household_decline(p_household uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.rd_household_invites where household_id = p_household and email = public.rd_my_email();
$$;

-- The owner takes someone out of the household. Their own work stays theirs.
create function public.rd_household_remove(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_user = auth.uid() then raise exception 'Use Leave to leave your own household.'; end if;
  delete from public.rd_household_members m
  using public.rd_households h
  where m.household_id = h.id and h.owner_id = auth.uid() and m.user_id = p_user;
end $$;

-- Leave the household. When the owner leaves, the household closes and
-- everyone goes back to seeing only their own work.
create function public.rd_household_leave() returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  delete from public.rd_households where owner_id = me;
  delete from public.rd_household_members where user_id = me;
end $$;

create function public.rd_household_rename(p_name text) returns void
language sql security definer set search_path = '' as $$
  update public.rd_households set name = coalesce(nullif(left(trim(p_name), 60), ''), 'Our home') where owner_id = auth.uid();
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'rd_my_household()', 'rd_visible_owners()', 'rd_my_email()',
    'rd_household_invite(text)', 'rd_household_cancel_invite(text)', 'rd_household_accept(uuid)',
    'rd_household_decline(uuid)', 'rd_household_remove(uuid)', 'rd_household_leave()', 'rd_household_rename(text)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
