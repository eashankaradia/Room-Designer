-- Room Designer comments on view-only links, in the shared "My House Dashboard"
-- Supabase project. Only rd_ objects are created or changed here.
--
-- Anyone with a view-only link can leave a comment on a piece, a door or
-- window, a wall or the room, without an account. They still can't change
-- anything. A link can be opened by strangers, so:
--   * every read and write by a visitor goes through the functions below, which
--     need a working link and only reach the rooms that link shows;
--   * comments are short plain text, and each link has limits on how many can be
--     left in a minute, in a day and altogether;
--   * comments can be switched off for one link, and turning the link off stops
--     them at once;
--   * the person who shared (and their household) can delete any comment; a
--     visitor can only delete their own, with a secret kept in their browser tab.

alter table public.rd_shares add column comments_on boolean not null default true;

create table public.rd_comments (
  id            uuid primary key default gen_random_uuid(),
  -- who shared the link
  owner_id      uuid not null references auth.users (id) on delete cascade,
  -- comments stay with the room when the link they came through is turned off
  share_token   uuid references public.rd_shares (token) on delete set null,
  room_owner_id uuid not null,
  room_id       text not null,
  design_id     text check (length(design_id) <= 64),
  target_kind   text not null check (target_kind in ('room', 'wall', 'feature', 'furniture')),
  target_id     text check (length(target_id) <= 64),
  author_name   text not null check (length(author_name) between 1 and 40),
  body          text not null check (length(body) between 1 and 500),
  author_key    uuid not null,
  created_at    timestamptz not null default now(),
  foreign key (room_owner_id, room_id) references public.rd_rooms (owner_id, id) on delete cascade,
  check ((target_kind = 'room') = (target_id is null))
);
create index rd_comments_owner_idx on public.rd_comments (owner_id, created_at);
create index rd_comments_share_idx on public.rd_comments (share_token, created_at);
create index rd_comments_room_idx on public.rd_comments (room_owner_id, room_id);

-- The sharer and their household read and delete; nobody writes to the table directly.
alter table public.rd_comments enable row level security;
revoke all on public.rd_comments from anon, authenticated;
grant select, delete on public.rd_comments to authenticated;
create policy rd_comments_select on public.rd_comments for select to authenticated using (owner_id in (select public.rd_visible_owners()));
create policy rd_comments_delete on public.rd_comments for delete to authenticated using (owner_id in (select public.rd_visible_owners()));

-- The comments a link shows. Null when the link was turned off.
create function public.rd_share_comments(p_token uuid, p_key uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'on', s.comments_on,
    'comments', case when not s.comments_on then '[]'::jsonb else (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', c.id, 'room_id', c.room_id, 'design_id', c.design_id, 'target_kind', c.target_kind, 'target_id', c.target_id,
        'author_name', c.author_name, 'body', c.body, 'created_at', c.created_at, 'mine', c.author_key is not distinct from p_key
      ) order by c.created_at), '[]'::jsonb)
      from public.rd_comments c
      where c.share_token = s.token and c.room_id in (select r.id from public.rd_share_rooms(s.token) r)
    ) end)
  from public.rd_shares s where s.token = p_token
$$;

-- Leave a comment through a link.
create function public.rd_add_comment(p_token uuid, p_key uuid, p_room text, p_design text, p_kind text, p_target text, p_name text, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  s public.rd_shares;
  r public.rd_rooms;
  -- control characters and the marks that turn text back to front
  junk constant text := '[\u0001-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]';
  who text := btrim(regexp_replace(regexp_replace(coalesce(p_name, ''), junk, '', 'g'), '\s+', ' ', 'g'));
  txt text := btrim(regexp_replace(regexp_replace(coalesce(p_body, ''), junk, '', 'g'), '\n{3,}', E'\n\n', 'g'), E' \n\t');
  recent int;
  today int;
  total int;
  new_id uuid;
begin
  -- one at a time per link, so the limits can't be raced; also waits for the link being switched off
  select * into s from public.rd_shares where token = p_token for update;
  if not found then raise exception 'This link isn''t shared any more.'; end if;
  if not s.comments_on then raise exception 'Comments are switched off for this link.'; end if;
  if p_key is null then raise exception 'Something went wrong. Reload the page and try again.'; end if;
  if who = '' then raise exception 'Add your name first.'; end if;
  if length(who) > 40 then raise exception 'That name is too long.'; end if;
  if txt = '' then raise exception 'Write something first.'; end if;
  if length(txt) > 500 then raise exception 'That comment is too long. Keep it under 500 characters.'; end if;

  select * into r from public.rd_share_rooms(p_token) x where x.id = p_room limit 1;
  if not found then raise exception 'That room isn''t shared any more.'; end if;
  if p_kind is null or p_kind not in ('room', 'wall', 'feature', 'furniture')
     or (p_kind = 'room') <> (p_target is null)
     or length(p_target) > 64 or length(p_design) > 64
     or (p_design is not null and position(to_json(p_design)::text in r.data::text) = 0)
     or (p_kind in ('feature', 'furniture') and position(to_json(p_target)::text in r.data::text) = 0) then
    raise exception 'That isn''t in the room any more. Reload the page and try again.';
  end if;

  select count(*) filter (where created_at > now() - interval '1 minute'),
         count(*) filter (where created_at > now() - interval '1 day'),
         count(*)
    into recent, today, total
    from public.rd_comments where share_token = p_token;
  if recent >= 6 then raise exception 'That''s a lot of comments at once. Wait a minute and try again.'; end if;
  if today >= 60 then raise exception 'This link has had all the comments it can take today. Try again tomorrow.'; end if;
  if total >= 300 then raise exception 'This link is full of comments. Ask whoever sent it to clear some.'; end if;

  insert into public.rd_comments (owner_id, share_token, room_owner_id, room_id, design_id, target_kind, target_id, author_name, body, author_key)
  values (s.owner_id, s.token, r.owner_id, r.id, p_design, p_kind, p_target, who, txt, p_key)
  returning id into new_id;
  return new_id;
end $$;

-- A visitor takes back their own comment.
create function public.rd_remove_comment(p_token uuid, p_key uuid, p_id uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.rd_comments where id = p_id and share_token = p_token and author_key = p_key;
$$;

-- The sharer switches comments on or off for one link.
create function public.rd_share_set_comments(p_token uuid, p_on boolean) returns void
language sql security definer set search_path = '' as $$
  update public.rd_shares set comments_on = p_on where token = p_token and owner_id = auth.uid();
$$;

revoke execute on function public.rd_share_comments(uuid, uuid) from public;
revoke execute on function public.rd_add_comment(uuid, uuid, text, text, text, text, text, text) from public;
revoke execute on function public.rd_remove_comment(uuid, uuid, uuid) from public;
revoke execute on function public.rd_share_set_comments(uuid, boolean) from public, anon;
grant execute on function public.rd_share_comments(uuid, uuid) to anon, authenticated;
grant execute on function public.rd_add_comment(uuid, uuid, text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.rd_remove_comment(uuid, uuid, uuid) to anon, authenticated;
grant execute on function public.rd_share_set_comments(uuid, boolean) to authenticated;
