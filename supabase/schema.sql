create table if not exists rooms (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  host_id text not null,
  guest_id text,
  media_type text not null default 'movie' check (media_type in ('movie', 'tv')),
  discovery_mode text not null default 'popular' check (discovery_mode in ('popular', 'hidden_gems', 'mixed')),
  min_score numeric not null default 6.0,
  status text not null default 'waiting' check (status in ('waiting', 'active', 'closed')),
  created_at timestamptz not null default now()
);

create table if not exists swipes (
  id uuid primary key default gen_random_uuid(),
  room_id uuid references rooms(id) on delete cascade,
  user_id text not null,
  media_id integer not null,
  media_type text not null check (media_type in ('movie', 'tv')),
  direction text not null check (direction in ('like', 'pass')),
  created_at timestamptz not null default now()
);

create table if not exists matches (
  id uuid primary key default gen_random_uuid(),
  room_id uuid references rooms(id) on delete cascade,
  user1_id text not null,
  user2_id text not null,
  media_id integer not null,
  media_type text not null check (media_type in ('movie', 'tv')),
  watched_status boolean not null default false,
  created_at timestamptz not null default now()
);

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

create or replace function join_room(code text, user_id text) returns setof rooms language sql as $$
    update rooms set guest_id = $2, status = 'active'
    where code = $1 and guest_id is null and host_id <> $2 returning *;
$$;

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

create table if not exists user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  preferred_genres integer[] default '{}',
  min_imdb_score numeric default 6.0,
  discovery_mode text default 'popular'
);

alter table rooms enable row level security;
alter table swipes enable row level security;
alter table matches enable row level security;
alter table user_preferences enable row level security;

create policy "public read rooms" on rooms for select using (true);
create policy "public insert rooms" on rooms for insert with check (true);
create policy "public update rooms" on rooms for update using (true);

create policy "public read swipes" on swipes for select using (true);
create policy "public insert swipes" on swipes for insert with check (true);

create policy "public read matches" on matches for select using (true);
create policy "public insert matches" on matches for insert with check (true);

create policy "users manage own preferences" on user_preferences
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

alter publication supabase_realtime add table rooms;
alter publication supabase_realtime add table swipes;
alter publication supabase_realtime add table matches;
