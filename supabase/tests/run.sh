#!/usr/bin/env bash
# Applies all migrations twice (proves they are idempotent) to a Supabase-like Postgres,
# then runs the security/integrity assertions. Usage: supabase/tests/run.sh <psql connection args>
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
psql_() { psql "$@" -v ON_ERROR_STOP=1 -q -X; }
psql_ "$@" -f "$here/00-supabase-roles.sql"
# Apply every migration in order, twice: the second pass proves they are idempotent.
for pass in 1 2; do
  for m in "$here"/../migrations/*.sql; do
    psql_ "$@" -f "$m"
  done
done
psql_ "$@" -f "$here/10-security.sql"
