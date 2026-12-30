#!/usr/bin/env bash
# Updates the server to GitHub's main branch: pull, install, test, build, migrate, restart.
# On the server, as deploy:  /srv/discount-tracker/scripts/deploy.sh
# From the PC:               ssh discount-tracker /srv/discount-tracker/scripts/deploy.sh
#
# The site is briefly unavailable while it restarts. If a test or the build fails,
# the script stops before the databases and the restart; the running site keeps serving,
# but run the script again after fixing, because node_modules and .next may be half-updated.
set -euo pipefail
cd /srv/discount-tracker
socket='host=/run/postgresql'
private="postgresql:///discounts_private?$socket"
public="postgresql:///discounts_public?$socket"

git fetch --quiet origin main
git merge --ff-only --quiet origin/main
echo "== code: $(git log -1 --format='%h %s')"

echo "== install"
[ -x ingest/.venv/bin/python ] || python3 -m venv ingest/.venv
# pip leaves its working copy here and reuses it, which would bring deleted files back.
rm -rf ingest/build
ingest/.venv/bin/pip install --quiet --disable-pip-version-check "./ingest[dev]"
export NEXT_TELEMETRY_DISABLED=1
(cd web && npm ci --no-audit --no-fund --loglevel=error)

# As tracker, the account that will run it. Each suite makes its own throwaway databases.
echo "== test: scraper"
(cd ingest && sudo -u tracker env PYTHONDONTWRITEBYTECODE=1 "TRACKER_TEST_DATABASE_URL=$private" \
  .venv/bin/python -m pytest -q -p no:cacheprovider)

# That account has no home and can't write in this folder, so vitest keeps no cache, and
# its token goes in a temporary one.
echo "== test: website"
vitest_data=$(sudo -u tracker mktemp -d)
trap 'sudo -u tracker rm -rf -- "$vitest_data"' EXIT
(cd web && sudo -u tracker env "XDG_DATA_HOME=$vitest_data" "TRACKER_TEST_DATABASE_URL=$private&user=tracker" \
  node node_modules/vitest/vitest.mjs run --reporter=dot --configLoader=runner --cache=false --fsModuleCache=false)

echo "== build"
(cd web && npm run build)

echo "== migrate"
sudo -u tracker env "TRACKER_PRIVATE_DATABASE_URL=$private" "TRACKER_PUBLIC_DATABASE_URL=$public" \
  ingest/.venv/bin/tracker migrate
sudo -u tracker psql --no-psqlrc --quiet --set=ON_ERROR_STOP=1 --host=/run/postgresql \
  --file=scripts/web-grants.sql discounts_public
scripts/check-wall.sh

echo "== restart"
sudo systemctl restart discount-web
# Between them these read every table, so a missing right stops here, not at a visitor.
answers() {
  local path
  for path in companies stores standouts; do
    curl -fsS -o /dev/null "http://127.0.0.1:3000/api/$path" || return 1
  done
}
for _ in $(seq 1 30); do
  if answers 2>/dev/null; then
    echo "== deployed: the site answers"
    exit 0
  fi
  sleep 1
done
echo "== the site didn't answer within 30 seconds: journalctl -u discount-web -n 50" >&2
exit 1
