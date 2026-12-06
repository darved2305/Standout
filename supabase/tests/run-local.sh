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
SQL

"${psql[@]}" -f "$root/supabase/migrations/202612060001_candidate_profiles.sql"
"${psql[@]}" -f "$root/supabase/tests/profile.sql" >/dev/null
echo "Profile database tests passed"
