begin;

drop policy "public read rooms" on rooms;
drop policy "public insert rooms" on rooms;
drop policy "public update rooms" on rooms;
drop policy "public read swipes" on swipes;
drop policy "public insert swipes" on swipes;
drop policy "public read matches" on matches;
drop policy "public insert matches" on matches;

create policy "members read rooms" on rooms for select
    using (auth.uid()::text in (host_id, guest_id));
create policy "host creates room" on rooms for insert
    with check (host_id = auth.uid()::text and guest_id is null);
create policy "members read matches" on matches for select
    using (auth.uid()::text in (user1_id, user2_id));

create or replace function swipe_and_match(room_id uuid, media_id int, media_type text, direction text)
    returns boolean language sql security definer set search_path = public as $$
    select swipe_and_match(id, auth.uid()::text, $2, $3, $4) from rooms
    where id = $1 and auth.uid()::text in (host_id, guest_id);
$$;

commit;
