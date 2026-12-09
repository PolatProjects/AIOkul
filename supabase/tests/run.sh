#!/usr/bin/env bash
# Geçici bir PostgreSQL açar, şemayı kurar ve RLS testlerini çalıştırır.
set -euo pipefail
cd "$(dirname "$0")/../.."
BIN=${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | tail -1)}
DIR=$(mktemp -d)
trap '"$BIN/pg_ctl" -D "$DIR" stop -m fast >/dev/null 2>&1 || true; rm -rf "$DIR"' EXIT
"$BIN/initdb" -D "$DIR" -U postgres -A trust >/dev/null
"$BIN/pg_ctl" -D "$DIR" -o "-k $DIR -p 54329 -c listen_addresses=''" -l "$DIR/log" start >/dev/null
psql -h "$DIR" -p 54329 -U postgres -q -v ON_ERROR_STOP=1 -f supabase/tests/rls_test.sql
