begin;

create unique index if not exists matches_once on matches (room_id, media_id, media_type);
create or replace function swipe_and_match(room_id uuid, user_id text, media_id int, media_type text, 
    direction text) returns  boolean language sql as $$
    select 1 from rooms where id = $1 for update;
    insert into swipes (room_id, user_id, media_id, media_type, direction)
    values ($1, $2, $3, $4, $5);
    with m as (insert into matches (room_id, user1_id, user2_id, media_id, media_type)
        select $1, $2, user_id, $3, $4 from swipes
        where $5 = 'like' and room_id = $1 and user_id <> $2 and media_id = $3 and media_type = $4 and
        direction = 'like' on conflict do nothing returning 1)
    select exists (select 1 from m);
$$;

commit;