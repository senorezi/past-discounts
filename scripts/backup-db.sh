#!/usr/bin/env bash
# Nightly backup of the private database and publish.toml, newest 7 of each kept.
# Runs as tracker from discount-backup.service (timer: 3:30 AM Eastern).
# By hand: sudo systemctl start discount-backup
# To restore, see docs/discount-tracker.md, "Restore a backup".
set -euo pipefail

url=${TRACKER_PRIVATE_DATABASE_URL:?is not set in /etc/discount-tracker/tracker.env}
config=${TRACKER_PUBLISH_CONFIG:-/etc/discount-tracker/publish.toml}
dir=${BACKUP_DIR:-/var/lib/discount-tracker/backups}
keep=7
stamp=$(date -u +%Y-%m-%dT%H%MZ)
umask 077

# Under another name first, so an unfinished file never counts as a backup.
tmp="$dir/.private-$stamp"
trap 'rm -f "$tmp"' EXIT

pg_dump --dbname="$url" --format=custom --file="$tmp"
# Read all of it back, without a database, to prove it's complete.
pg_restore --file=/dev/null "$tmp"
emails=$(psql --no-psqlrc --quiet --tuples-only --no-align --dbname="$url" --command='SELECT count(*) FROM emails')
mv "$tmp" "$dir/private-$stamp.dump"
cp "$config" "$dir/publish-$stamp.toml"

# Keep the newest $keep of each. :? stops the script if a name is ever empty.
for pattern in 'private-*.dump' 'publish-*.toml'; do
  find "$dir" -maxdepth 1 -name "$pattern" -printf '%f\n' | sort -r | tail -n +$((keep + 1)) |
    while read -r old; do rm -f "${dir:?}/${old:?}"; done
done

size=$(du -h "$dir/private-$stamp.dump" | cut -f1)
echo "backup: private-$stamp.dump ($emails emails, $size); $(find "$dir" -maxdepth 1 -name 'private-*.dump' | wc -l) kept"
