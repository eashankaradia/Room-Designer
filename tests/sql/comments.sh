#!/usr/bin/env bash
# Runs the comment migration on a throwaway Postgres and checks who can do what.
# Usage: bash tests/sql/comments.sh   (needs a local Postgres install; never touches Supabase)
set -euo pipefail
cd "$(dirname "$0")/../.."
BIN="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin | tail -1)}"
DIR="$(mktemp -d)"
RUN=()
if [ "$(id -u)" = 0 ]; then chown postgres "$DIR"; RUN=(runuser -u postgres --); fi
(cd "$DIR" && "${RUN[@]}" "$BIN/initdb" -D "$DIR/db" -U postgres -A trust -E UTF8 --locale=C.UTF-8 >/dev/null)
(cd "$DIR" && "${RUN[@]}" "$BIN/pg_ctl" -D "$DIR/db" -o "-k $DIR -c listen_addresses=" -l "$DIR/log" -w start >/dev/null)
trap '(cd "$DIR" && "${RUN[@]}" "$BIN/pg_ctl" -D "$DIR/db" -m immediate stop >/dev/null); rm -rf "$DIR"' EXIT
sql() { psql -h "$DIR" -U postgres -v ON_ERROR_STOP=1 -q -X "$@"; }
sql -f tests/sql/supabase-stub.sql
for f in supabase/migrations/000[2-5]_*.sql; do sql -f "$f"; done
sql -f tests/sql/comments.sql
