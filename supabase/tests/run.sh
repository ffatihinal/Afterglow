#!/usr/bin/env bash
# Applies the migration twice (proves it is idempotent) to a Supabase-like Postgres,
# then runs the security/integrity assertions. Usage: supabase/tests/run.sh <psql connection args>
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
psql_() { psql "$@" -v ON_ERROR_STOP=1 -q -X; }
psql_ "$@" -f "$here/00-supabase-roles.sql"
psql_ "$@" -f "$here/../migrations/0001_init.sql"
psql_ "$@" -f "$here/../migrations/0001_init.sql"   # re-run must not fail
psql_ "$@" -f "$here/10-security.sql"
