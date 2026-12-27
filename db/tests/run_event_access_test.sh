#!/usr/bin/env bash
# Tests db/migrations/2026-12-27_event_access_membership.sql on top of
# 2026-11-02_access_rules.sql, in a throwaway Postgres (no Supabase, no real data).
# Set BASE_ONLY=1 to leave the new migration out and see the checks it fixes fail.
set -euo pipefail
cd "$(dirname "$0")"
name=eventli-event-access-test-$$
docker run -d --rm --name "$name" -e POSTGRES_PASSWORD=x postgres:17-alpine >/dev/null
trap 'docker rm -f "$name" >/dev/null 2>&1' EXIT
until docker exec "$name" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; do sleep 0.3; done
psql() { docker exec -i "$name" psql -U postgres -q -v ON_ERROR_STOP=1 "$@"; }
psql < event_access_schema.sql
psql -c "create function handle_new_user() returns trigger language plpgsql as 'begin return new; end'"
psql < ../migrations/2026-11-02_access_rules.sql 2>&1 | grep -v NOTICE || true
[ -n "${BASE_ONLY:-}" ] || psql < ../migrations/2026-12-27_event_access_membership.sql
out=$(psql -A -t -F ' | ' < event_access_test.sql)
echo "$out"
[ "$(echo "$out" | grep -c '| [tf]$')" -eq 18 ] || { echo "FAIL: not every check ran"; exit 1; }
if echo "$out" | grep -q '| f$'; then echo "FAIL"; exit 1; fi
echo "ALL PASS"
