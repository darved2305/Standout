#!/usr/bin/env bash
set -euo pipefail

root="$(cd -- "$(dirname -- "$0")/../.." && pwd)"
postgres_bin="${POSTGRES_BIN:-$(pg_config --bindir)}"
cluster="$(mktemp -d /tmp/standout-pg.XXXXXX)"
trap '"$postgres_bin/pg_ctl" -D "$cluster/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf -- "$cluster"' EXIT

"$postgres_bin/initdb" -D "$cluster/data" -A trust --no-locale -E UTF8 >/dev/null
"$postgres_bin/pg_ctl" -D "$cluster/data" -o "-c listen_addresses= -k $cluster" -w start >/dev/null
psql=("$postgres_bin/psql" -X -q -v ON_ERROR_STOP=1 -h "$cluster" -d postgres)
"${psql[@]}" <<'SQL'
create role anon;
create role authenticated;
create schema auth;
create table auth.users (id uuid primary key, email text);
create function auth.jwt() returns jsonb language sql stable
  as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
create function auth.uid() returns uuid language sql stable
  as $$ select (auth.jwt()->>'sub')::uuid $$;
grant usage on schema auth to anon, authenticated;
create function auth.role() returns text language sql stable
  as $$ select coalesce(auth.jwt()->>'role', 'anon') $$;
create role service_role bypassrls;
grant usage on schema auth to service_role;
grant usage on schema public to anon, authenticated, service_role;
create schema storage;
create table storage.buckets (id text primary key, name text not null, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets (id), name text not null, owner uuid);
create function storage.foldername(name text) returns text[] language sql immutable
  as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated, service_role;
grant select, insert, delete on storage.objects to authenticated;
SQL

for migration in "$root"/supabase/migrations/*.sql; do
  "${psql[@]}" -f "$migration"
done
"${psql[@]}" -f "$root/supabase/tests/database.sql" >/dev/null
"${psql[@]}" -f "$root/supabase/tests/contact.sql" >/dev/null
echo "Database tests passed"
