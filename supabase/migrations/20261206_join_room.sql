begin;

create or replace function join_room(code text, user_id text) returns setof rooms language sql as $$
    update rooms set guest_id = $2, status = 'active'
    where code = $1 and guest_id is null and host_id <> $2 returning *;
$$;

commit;
