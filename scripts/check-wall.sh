#!/usr/bin/env bash
# Checks that the website's account can't reach your emails or change what's published.
# Changes nothing. Run by deploy.sh; by hand: scripts/check-wall.sh
#
# Each attempt must be refused for the expected reason: "Postgres isn't running" is
# a failure too, but it isn't a wall.
set -euo pipefail
cd /

as_web() { # database, SQL
  sudo -u web psql --no-psqlrc --quiet --tuples-only --set=ON_ERROR_STOP=1 \
    --host="${PGHOST:-/run/postgresql}" --dbname="$1" --command="$2" 2>&1
}

refused() { # what, expected message, database, SQL
  local output
  if output=$(as_web "$3" "$4"); then
    echo "check-wall: FAILED: the website's account can $1" >&2
    exit 1
  fi
  if [[ $output != *"$2"* ]]; then
    echo "check-wall: FAILED: couldn't tell whether the website's account can $1: $output" >&2
    exit 1
  fi
}

as_web discounts_public 'SELECT count(*) FROM meta' >/dev/null || {
  echo "check-wall: FAILED: the website's account can't read discounts_public" >&2
  exit 1
}
refused "open the private database" 'permission denied for database "discounts_private"' \
  discounts_private 'SELECT 1'
# Asks for a transaction that may write, which any account can do: the right must be missing too.
refused "change what's published" 'permission denied for table meta' \
  discounts_public 'BEGIN READ WRITE; DELETE FROM meta; ROLLBACK'
refused "create tables" 'permission denied for schema public' \
  discounts_public 'BEGIN READ WRITE; CREATE TABLE public.wall (n int); ROLLBACK'

echo "check-wall: the website can read what's published, change nothing, and not open the private database"
