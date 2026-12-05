#!/usr/bin/env bash
# #22: db/schema.sql on a fresh TimescaleDB and on the existing one, hourly rollups, 90-day retention, and the API reading the rollups.
# Run from the repo root with $PY = a python that has api/requirements.txt. Uses two test devices in a made-up
# neighbourhood, "testville", and deletes their readings at the end.
set -u
PY=${PY:-python3}; E=evidence/lab12; B=http://localhost:8081
set -a; . ingest/.env; set +a
MQTT_PASSWORD=x; export MQTT_PASSWORD   # compose checks the bridge's variable even when it doesn't start
dc() { docker compose -f ingest/compose.yaml --env-file ingest/.env "$@"; }
sql() { dc exec -T timescaledb psql -qtA -F ' | ' -U smartcity -v ON_ERROR_STOP=1 "$@"; }
show() { echo "\$ $1"; sql -c "$1"; echo; }
dc up -d --wait timescaledb >/dev/null 2>&1
export DATABASE_URL=postgresql://smartcity:$POSTGRES_PASSWORD@localhost:5432/smartcity
W="ts >= '2026-12-01' AND ts < '2026-12-01 03:00'"
{
echo "== 1. A fresh database loads db/schema.sql on first start (the same mount as ingest/compose.yaml)"
docker run -d --rm --name ts22 -e POSTGRES_PASSWORD=throwaway -v "$PWD/db/schema.sql:/docker-entrypoint-initdb.d/10-schema.sql:ro" \
  timescale/timescaledb:2.17.2-pg16 >/dev/null
for i in $(seq 1 40); do docker exec ts22 psql -qtA -U postgres -c "SELECT 1 FROM air_quality_hourly LIMIT 0" >/dev/null 2>&1 && break; sleep 2; done
docker exec ts22 psql -qtA -U postgres -c "SELECT 'views: ' || string_agg(view_name, ', ' ORDER BY view_name) FROM timescaledb_information.continuous_aggregates"
docker logs ts22 2>&1 | grep -i 'error' | grep -vc 'background worker connected to template database' | sed 's/^/schema errors in its start-up log: /'   # that one line is the image's own, on every start
docker stop ts22 >/dev/null; echo

echo "== 2. The existing local database: the same file applied twice, no errors (safe to re-run)"
for n in 1 2; do sql -f - < db/schema.sql 2>&1 >/dev/null | grep -v 'NOTICE:.*skipping'; echo "run $n: ok (\"already exists, skipping\" notices hidden)"; done; echo

echo "== 3. The scheduled jobs"
show "SELECT proc_name, coalesce(hypertable_name, '') AS on_table, schedule_interval, config FROM timescaledb_information.jobs WHERE proc_name IN ('policy_refresh_continuous_aggregate', 'policy_retention') ORDER BY proc_name, job_id"

echo "== 4. Test readings: 3 hours, one device every minute and one every 5 minutes, then the same rows again"
sql -c "DELETE FROM air_quality WHERE neighbourhood = 'testville'"
ins="INSERT INTO air_quality (ts, device_id, neighbourhood, source, seq, pm25)
     SELECT t, 'aq-testville-001', 'testville', 'simulated', 0, 20 + extract(hour FROM t)
       FROM generate_series(timestamptz '2026-12-01', '2026-12-01 02:59', interval '1 minute') t
     UNION ALL
     SELECT t, 'aq-testville-002', 'testville', 'simulated', 0, 50
       FROM generate_series(timestamptz '2026-12-01', '2026-12-01 02:59', interval '5 minutes') t
     ON CONFLICT (device_id, ts) DO NOTHING"
echo "first insert:  $(sql -c "$ins" -c "SELECT count(*) FROM air_quality WHERE $W AND neighbourhood = 'testville'") rows"
echo "second insert: $(sql -c "$ins" -c "SELECT count(*) FROM air_quality WHERE $W AND neighbourhood = 'testville'") rows (repeats ignored)"
echo
sql -c "CALL refresh_continuous_aggregate('air_quality_hourly', '2026-12-01', '2026-12-01 03:00')"
show "SELECT device_id, hour, avg, min, max, count FROM air_quality_hourly WHERE device_id LIKE 'aq-testville-%' ORDER BY device_id, hour"

echo "== 5. The newest hour shows up without waiting for the 30-minute job"
sql -c "INSERT INTO air_quality (ts, device_id, neighbourhood, source, seq, pm25) VALUES (date_trunc('hour', now()) + interval '1 minute', 'aq-testville-001', 'testville', 'simulated', 0, 33)"
show "SELECT hour = date_trunc('hour', now()) AS is_this_hour, avg, count FROM air_quality_hourly WHERE device_id = 'aq-testville-001' AND hour >= date_trunc('hour', now())"

echo "== 6. The API reads the rollups"
PORT=8081 "$PY" api/app.py 2>/dev/null & API=$!; sleep 2
echo '$ curl "/readings?device_id=aq-testville-001&interval=1h&from=2026-12-01T00:00:00Z&to=2026-12-01T03:00:00Z"'
curl -s "$B/readings?device_id=aq-testville-001&interval=1h&from=2026-12-01T00:00:00Z&to=2026-12-01T03:00:00Z"; echo; echo
echo '$ curl "/open-data/air_quality?from=2026-12-01T00:00:00Z&to=2026-12-01T03:00:00Z"   (testville rows only)'
curl -s "$B/open-data/air_quality?from=2026-12-01T00:00:00Z&to=2026-12-01T03:00:00Z" \
  | "$PY" -c 'import json,sys; [print(json.dumps(r)) for r in json.load(sys.stdin) if r["neighbourhood"] == "testville"]'
echo "(weighted check, hour 00: 60 readings of 20 and 12 of 50 -> (60*20 + 12*50) / 72 = 25.0)"
kill $API; wait $API 2>/dev/null; echo

echo "== 7. Retention: a 100-day-old reading is deleted, its hourly rollup is kept"
sql -c "INSERT INTO air_quality (ts, device_id, neighbourhood, source, seq, pm25) VALUES (now() - interval '100 days', 'aq-testville-001', 'testville', 'simulated', 0, 77)"
sql -c "CALL refresh_continuous_aggregate('air_quality_hourly', now() - interval '101 days', now() - interval '99 days')"
echo "before: raw $(sql -c "SELECT count(*) FROM air_quality WHERE device_id = 'aq-testville-001' AND ts < now() - interval '90 days'"), hourly $(sql -c "SELECT count(*) FROM air_quality_hourly WHERE device_id = 'aq-testville-001' AND hour < now() - interval '90 days'")"
JOB=$(sql -c "SELECT job_id FROM timescaledb_information.jobs WHERE proc_name = 'policy_retention' AND hypertable_name = 'air_quality'")
sql -c "CALL run_job($JOB)"
echo "after the retention job: raw $(sql -c "SELECT count(*) FROM air_quality WHERE device_id = 'aq-testville-001' AND ts < now() - interval '90 days'"), hourly $(sql -c "SELECT count(*) FROM air_quality_hourly WHERE device_id = 'aq-testville-001' AND hour < now() - interval '90 days'") (avg $(sql -c "SELECT avg FROM air_quality_hourly WHERE device_id = 'aq-testville-001' AND hour < now() - interval '90 days'"))"
echo

echo "== Clean up: delete the test readings and refresh their hours"
sql -c "DELETE FROM air_quality WHERE neighbourhood = 'testville'"
sql -c "CALL refresh_continuous_aggregate('air_quality_hourly', now() - interval '101 days', now() - interval '99 days')"
sql -c "CALL refresh_continuous_aggregate('air_quality_hourly', '2026-12-01', '2026-12-01 03:00')"
echo "testville rows left: raw $(sql -c "SELECT count(*) FROM air_quality WHERE neighbourhood = 'testville'"), hourly $(sql -c "SELECT count(*) FROM air_quality_hourly WHERE neighbourhood = 'testville'")"
} > $E/22-storage-run.txt 2>&1
cat $E/22-storage-run.txt
