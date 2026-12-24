\set ON_ERROR_STOP on
create function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin if cond is not true then raise exception 'FAILED: %', msg; end if; raise notice 'ok - %', msg; end $$;
create function pg_temp.refused(q text, want text, msg text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then
    if sqlerrm !~ want then raise exception 'FAILED: % (got: %)', msg, sqlerrm; end if;
    raise notice 'ok - %', msg; return;
  end;
  raise exception 'FAILED: % (it was allowed)', msg;
end $$;
create function pg_temp.post(room text, kind text, target text, body text, tok uuid default 'aaaaaaaa-0000-4000-8000-000000000001', who text default 'Mum', design text default 'd1', k uuid default '11111111-0000-4000-8000-000000000001')
returns uuid language sql as $$ select public.rd_add_comment(tok, k, room, design, kind, target, who, body) $$;

-- Eashan (1) shares a home with two rooms, and one room alone; Stranger (2) has an account of their own; Neelam (3) is in Eashan's household
insert into auth.users select ('00000000-0000-4000-8000-00000000000' || i)::uuid from generate_series(1, 3) i;
insert into public.rd_households (id, owner_id) values ('99999999-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001');
insert into public.rd_household_members (household_id, user_id, role) values
  ('99999999-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', 'owner'),
  ('99999999-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003', 'member');
insert into public.rd_rooms (owner_id, id, home_id, data) values
  ('00000000-0000-4000-8000-000000000001', 'lounge', 'h', '{"id":"lounge","furniture":[{"id":"sofa1"}],"designs":[{"id":"d1"}]}'),
  ('00000000-0000-4000-8000-000000000001', 'hall', 'h', '{"id":"hall","furniture":[],"designs":[{"id":"d1"}]}'),
  ('00000000-0000-4000-8000-000000000001', 'secret', 'other', '{"id":"secret","furniture":[],"designs":[{"id":"d1"}]}');
insert into public.rd_shares (token, owner_id, kind, target_id) values
  ('aaaaaaaa-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', 'home', 'h'),
  ('aaaaaaaa-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', 'room', 'lounge');

set role anon;
select pg_temp.ok(pg_temp.post('lounge', 'furniture', 'sofa1', E'  Too big?\u202e  ') is not null, 'a visitor can comment on a sofa');
select pg_temp.post('hall', 'wall', 'north', 'Nice wall');
select pg_temp.post('lounge', 'room', null, 'Lovely');
select pg_temp.refused($$select pg_temp.post('secret', 'room', null, 'hi')$$, 'isn''t shared', 'not in a room the link does not show');
select pg_temp.refused($$select pg_temp.post('hall', 'room', null, 'hi', 'aaaaaaaa-0000-4000-8000-000000000002')$$, 'isn''t shared', 'a room link only reaches that room');
select pg_temp.refused($$select pg_temp.post('lounge', 'room', null, 'hi', 'aaaaaaaa-0000-4000-8000-00000000000f')$$, 'isn''t shared', 'a made-up link gets nowhere');
select pg_temp.refused($$select pg_temp.post('lounge', 'furniture', 'nope', 'hi')$$, 'isn''t in the room', 'not on a piece that is not there');
select pg_temp.refused($$select pg_temp.post('lounge', 'room', 'x', 'hi')$$, 'isn''t in the room', 'a room comment has no target');
select pg_temp.refused($$select pg_temp.post('lounge', 'room', null, E' \n ')$$, 'Write something', 'not empty');
select pg_temp.refused($$select pg_temp.post('lounge', 'room', null, 'hi', who => ' ')$$, 'name', 'not nameless');
select pg_temp.refused($$select pg_temp.post('lounge', 'room', null, repeat('x', 501))$$, 'too long', 'not over 500 characters');
select pg_temp.refused($$select * from public.rd_comments$$, 'permission denied', 'a visitor cannot read the table');
select pg_temp.refused($$insert into public.rd_comments default values$$, 'permission denied', 'or write to it');
select pg_temp.refused($$select public.rd_share_set_comments('aaaaaaaa-0000-4000-8000-000000000001', false)$$, 'permission denied', 'or switch comments off');
select pg_temp.ok((select jsonb_array_length(public.rd_share_comments('aaaaaaaa-0000-4000-8000-000000000001', null) -> 'comments')) = 3, 'the link shows its comments');
select pg_temp.ok((select jsonb_array_length(public.rd_share_comments('aaaaaaaa-0000-4000-8000-000000000002', null) -> 'comments')) = 0, 'another link does not');
select pg_temp.ok(public.rd_share_comments('aaaaaaaa-0000-4000-8000-000000000001', null)::text !~ '11111111|00000000-0000-4000-8000-000000000001', 'and never gives away anyone''s secret or account');
select pg_temp.ok(public.rd_share_comments('aaaaaaaa-0000-4000-8000-000000000001', null) #>> '{comments,0,body}' = 'Too big?', 'text is trimmed and back-to-front marks are dropped');
select public.rd_remove_comment('aaaaaaaa-0000-4000-8000-000000000001', '22222222-0000-4000-8000-000000000001', (public.rd_share_comments('aaaaaaaa-0000-4000-8000-000000000001', null) #>> '{comments,2,id}')::uuid);
select pg_temp.ok((select jsonb_array_length(public.rd_share_comments('aaaaaaaa-0000-4000-8000-000000000001', null) -> 'comments')) = 3, 'someone else cannot delete a comment');
select public.rd_remove_comment('aaaaaaaa-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000001', (public.rd_share_comments('aaaaaaaa-0000-4000-8000-000000000001', null) #>> '{comments,2,id}')::uuid);
select pg_temp.ok((select jsonb_array_length(public.rd_share_comments('aaaaaaaa-0000-4000-8000-000000000001', null) -> 'comments')) = 2, 'the visitor who wrote it can');
select pg_temp.post('lounge', 'room', null, 'n' || i) from generate_series(1, 4) i;
select pg_temp.refused($$select pg_temp.post('lounge', 'room', null, 'one more')$$, 'Wait a minute', 'six a minute per link');
reset role;
update public.rd_comments set created_at = created_at - interval '2 minutes';
insert into public.rd_comments (owner_id, share_token, room_owner_id, room_id, target_kind, author_name, body, author_key, created_at)
  select owner_id, share_token, room_owner_id, 'lounge', 'room', 'x', 'x', author_key, now() - interval '1 hour' from public.rd_comments, generate_series(1, 9);
set role anon;
select pg_temp.refused($$select pg_temp.post('lounge', 'room', null, 'one more')$$, 'tomorrow', 'sixty a day per link');
reset role;
update public.rd_comments set created_at = created_at - interval '2 days';
insert into public.rd_comments (owner_id, share_token, room_owner_id, room_id, target_kind, author_name, body, author_key, created_at)
  select owner_id, share_token, room_owner_id, 'lounge', 'room', 'x', 'x', author_key, now() - interval '3 days' from public.rd_comments, generate_series(1, 4);
set role anon;
select pg_temp.refused($$select pg_temp.post('lounge', 'room', null, 'one more')$$, 'full', 'three hundred per link');

set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000002"}';
select pg_temp.ok((select count(*) from public.rd_comments) = 0, 'another account sees none of them');
with d as (delete from public.rd_comments returning 1) select pg_temp.ok((select count(*) from d) = 0, 'and deletes none');
select public.rd_share_set_comments('aaaaaaaa-0000-4000-8000-000000000001', false);
select pg_temp.ok((public.rd_share_comments('aaaaaaaa-0000-4000-8000-000000000001', null) ->> 'on')::boolean, 'and cannot switch them off');
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000003"}';
select pg_temp.ok((select count(*) from public.rd_comments) >= 300, 'the household sees them');
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000001"}';
select pg_temp.refused($$update public.rd_comments set body = 'x'$$, 'permission denied', 'nobody rewrites a comment');
with d as (delete from public.rd_comments where body = 'x' returning 1) select pg_temp.ok((select count(*) from d) > 200, 'the sharer can delete comments');
select public.rd_share_set_comments('aaaaaaaa-0000-4000-8000-000000000001', false);
set role anon;
select pg_temp.ok(public.rd_share_comments('aaaaaaaa-0000-4000-8000-000000000001', null) = '{"on": false, "comments": []}', 'switched off, the link shows none');
select pg_temp.refused($$select pg_temp.post('lounge', 'room', null, 'hi')$$, 'switched off', 'and takes none');
set role authenticated;
delete from public.rd_shares where token = 'aaaaaaaa-0000-4000-8000-000000000001';
select pg_temp.ok((select count(*) from public.rd_comments) > 0, 'turning the link off keeps what was said');
delete from public.rd_rooms where id in ('lounge', 'hall');
select pg_temp.ok((select count(*) from public.rd_comments) = 0, 'deleting the rooms clears their comments');
