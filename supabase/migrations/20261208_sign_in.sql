begin;

create or replace function join_room(code text) returns setof rooms
    language sql security definer set search_path = public as $$
    select * from join_room($1, auth.uid()::text);
$$;

create or replace function swipe_and_match(room_id uuid, media_id int, media_type text, direction text)
    returns boolean language sql security definer set search_path = public as $$
    select swipe_and_match($1, auth.uid()::text, $2, $3, $4);
$$;

revoke execute on function join_room(text, text) from public, anon, authenticated;
revoke execute on function swipe_and_match(uuid, text, int, text, text) from public, anon, authenticated;

commit;
