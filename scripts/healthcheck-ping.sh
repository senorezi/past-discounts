#!/bin/sh
# Reports a systemd job's result to healthchecks.io, which emails you when a job
# fails or doesn't report in time. Called by ExecStopPost with the name of the
# variable holding the check's URL (set in /etc/discount-tracker/tracker.env).
# Does nothing if the variable is empty. Never fails the job itself.
url=$(printenv "$1" || true)
[ -n "$url" ] || exit 0
[ "${SERVICE_RESULT:-}" = success ] || url="$url/fail"
curl -fsS --max-time 10 --retry 3 -o /dev/null "$url" || true
