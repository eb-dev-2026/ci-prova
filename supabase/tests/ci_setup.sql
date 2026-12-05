-- Stand-ins for what Supabase provides, so schema.sql runs on plain Postgres.
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql as 'select null::uuid';
create publication supabase_realtime;
