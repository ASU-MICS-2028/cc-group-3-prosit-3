#!/usr/bin/env bash
# #34 live run: the citizen app's report sending against the real API (needs the #73 stack running, see ingest/README.md).
# Usage: bash evidence/lab13/34-live-run.sh > evidence/lab13/34-live-run.txt
set -uo pipefail
cd "$(dirname "$0")/../.."
export LIVE_API_URL=http://localhost:8000 LIVE_STATE="$(mktemp)"
run() { (cd mobile && LIVE_PHASE=$1 npx vitest run src/reports/live.test.ts 2>&1) | sed 's/\x1b\[[0-9;]*m//g' | grep -E '^(sent|while API down|after API back|refused):|Tests '; }
db() {
  docker exec ingest-timescaledb-1 psql -U smartcity -d smartcity -At -c \
    "SELECT id, category, description, lat, lon, photo_url IS NULL AS no_photo FROM citizen_reports WHERE description LIKE 'Live test:%' ORDER BY id"
}

echo "# #34 report sending against the real API, $(date -u +%FT%TZ)"
echo; echo "## 1. API up: send a report";                run up
echo; echo "## 2. API stopped: make a report";            docker stop ingest-api-1 >/dev/null; run queue
echo; echo "## 3. API started again: send the waiting one"; docker start ingest-api-1 >/dev/null; sleep 4; run resend
echo; echo "## 4. A report the API refuses";               run refused
echo; echo "## Rows stored in citizen_reports (id | category | description | lat | lon | no photo)"; db
rm -f "$LIVE_STATE"
