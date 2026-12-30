#!/usr/bin/env bash
# One-time (and safe to re-run) server setup for Past Discounts, after the
# repository is cloned to /srv/discount-tracker. Run as root:
#   sudo /srv/discount-tracker/scripts/server-setup.sh
#
# Installs this project's folders, settings files, systemd units and Caddy site file.
# The server's shared base (Caddy's main config, firewall, swap, log limits) comes
# first: server/setup.sh in the carl-castillo-portfolio repository. Secrets (origin
# key, publish.toml, Gmail files) aren't in the repository; they're copied separately.
set -euo pipefail
repo=/srv/discount-tracker
data=/var/lib/discount-tracker
conf=/etc/discount-tracker

if [ ! -x /usr/local/sbin/caddy-install.sh ]; then
  echo "the server's shared base is missing: run server/setup.sh from carl-castillo-portfolio first" >&2
  exit 1
fi

# Postgres, shared with other projects: local socket only, no network port.
if ! command -v pg_lsclusters >/dev/null || ! (cd / && runuser -u postgres -- psql --no-psqlrc --quiet --command='SELECT 1' >/dev/null); then
  echo "Postgres isn't installed or isn't running (see docs/discount-tracker.md, Server)" >&2
  exit 1
fi
(cd / && runuser -u postgres -- psql --no-psqlrc --quiet --set=ON_ERROR_STOP=1) <"$repo/scripts/server-setup.sql"

# Folders. The data is in Postgres; this one holds the backups, which only tracker can read.
install -d -m 755 -o tracker -g tracker "$data"
install -d -m 700 -o tracker -g tracker "$data/backups"
install -d -m 755 -o root -g root "$conf"

# Settings. Kept if they exist, so edits on the server survive a re-run. The addresses hold no
# password: each account connects over the local socket as the role of the same name.
socket='host=/run/postgresql'
if [ ! -e "$conf/web.env" ]; then
  echo "PUBLIC_DATABASE_URL=postgresql:///discounts_public?$socket&user=web" >"$conf/web.env"
fi
chown root:web "$conf/web.env" && chmod 640 "$conf/web.env"
if [ ! -e "$conf/tracker.env" ]; then
  cat >"$conf/tracker.env" <<EOF
TRACKER_HOME=$data
TRACKER_PRIVATE_DATABASE_URL=postgresql:///discounts_private?$socket
TRACKER_PUBLIC_DATABASE_URL=postgresql:///discounts_public?$socket
TRACKER_PUBLISH_CONFIG=$conf/publish.toml
GMAIL_CREDENTIALS_FILE=$conf/gmail/credentials.json
GMAIL_TOKEN_FILE=$conf/gmail/token.json
SITE_TIMEZONE=America/New_York
HEALTHCHECK_INGEST_URL=
HEALTHCHECK_BACKUP_URL=
EOF
fi
# Added empty if missing.
for var in HEALTHCHECK_INGEST_URL HEALTHCHECK_BACKUP_URL; do
  grep -q "^$var=" "$conf/tracker.env" || echo "$var=" >>"$conf/tracker.env"
done
chown root:tracker "$conf/tracker.env" && chmod 640 "$conf/tracker.env"
install -d -m 700 -o tracker -g tracker "$conf/gmail"
if [ -e "$conf/publish.toml" ]; then
  chown root:tracker "$conf/publish.toml" && chmod 640 "$conf/publish.toml"
fi

# Caddy: this site's file. caddy-install.sh checks the whole config before switching.
for f in origin.pem origin-key.pem portfolio-origin.pem portfolio-origin-key.pem; do
  if [ ! -e "/etc/caddy/certs/$f" ]; then
    echo "missing /etc/caddy/certs/$f" >&2
    exit 1
  fi
done
/usr/local/sbin/caddy-install.sh "$repo/deploy/caddy/past-discounts.caddy"

# The website, the publisher, the daily email fetch and the nightly backup.
install -m 644 "$repo/deploy/systemd/discount-web.service" "$repo/deploy/systemd/discount-publish.service"   "$repo/deploy/systemd/discount-ingest.service" "$repo/deploy/systemd/discount-ingest.timer"   "$repo/deploy/systemd/discount-backup.service" "$repo/deploy/systemd/discount-backup.timer" /etc/systemd/system/
systemctl daemon-reload
systemctl enable --quiet discount-web.service discount-ingest.timer discount-backup.timer
systemctl start discount-ingest.timer discount-backup.timer

echo "server-setup: done"
