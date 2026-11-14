#!/usr/bin/env bash
# Applies migrations + seed to a throwaway local Postgres (with a stub Supabase auth schema) to validate SQL.
set -euo pipefail
DIR="${1:?usage: check-sql.sh <scratch-dir> [extra.sql...]}"; PORT=54329
rm -rf "$DIR"; mkdir -p "$DIR"
LANG=C LC_ALL=C initdb -D "$DIR/data" -U postgres >/dev/null
LC_ALL=en_US.UTF-8 LANG=en_US.UTF-8 pg_ctl -D "$DIR/data" -o "-p $PORT -k '' -c listen_addresses=localhost" -l "$DIR/log" start >/dev/null
trap 'pg_ctl -D "$DIR/data" stop >/dev/null' EXIT
sleep 2
P=(psql -h localhost -p $PORT -U postgres -v ON_ERROR_STOP=1 -q)
"${P[@]}" -c "create database tib"
"${P[@]}" -d tib <<'SQL'
create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; create table auth.users(id uuid primary key);
create function auth.jwt() returns jsonb language sql as $$ select coalesce(nullif(current_setting('request.jwt.claims', true),''),'{}')::jsonb $$;
create function auth.uid() returns uuid language sql as $$ select nullif(auth.jwt()->>'sub','')::uuid $$;
SQL
for f in supabase/migrations/*.sql supabase/seed.sql supabase/dev-activate-pricing.sql "${@:2}"; do echo "== $f"; "${P[@]}" -d tib -f "$f"; done
echo "SQL OK"
