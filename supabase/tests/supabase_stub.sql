-- Minimal stand-in for the parts of a Supabase database the migration relies on,
-- so the schema and its Row Level Security can be tested in-process with PGlite
-- (no Docker, runs in CI in about a second).
--
-- Matches Supabase defaults: the anon / authenticated / service_role roles,
-- auth.uid() read from the request JWT, and default grants on new public tables.

create schema auth;
create table auth.users (id uuid primary key, email text);

create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create function auth.uid() returns uuid
language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

grant usage on schema public, auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
grant select on auth.users to service_role;

alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
