#!/usr/bin/env bash
# #30: backfill ~400 days of real Madina PM2.5 from OpenAQ through the normal pipeline (MQTT -> bridge -> TimescaleDB),
# then store the hourly rollups the model trains on. Run from the repo root with $PY = the API venv's python
# (it has paho-mqtt and psycopg) and ingest/.env and ingest/device_credentials.csv present (devices.py init).
set -u
PY=${PY:-python3}; E=evidence/lab13; DAYS=${DAYS:-400}
dc() { docker compose -f ingest/compose.yaml --env-file ingest/.env "$@"; }
sql() { dc exec -T timescaledb psql -qtA -F ' | ' -U smartcity -v ON_ERROR_STOP=1 -c "$1"; }
set -a; . ingest/.env; set +a
export DATABASE_URL="postgresql://smartcity:${POSTGRES_PASSWORD}@localhost:5432/smartcity" MQTT_USERNAME=bridge
MQTT_PASSWORD=$(awk -F, '$1 == "bridge" {print $2}' ingest/device_credentials.csv); export MQTT_PASSWORD
dc up -d --wait mosquitto timescaledb >/dev/null 2>&1
dc exec -T timescaledb psql -q -U smartcity -f - < db/schema.sql >/dev/null 2>&1
# Pause raw retention while backfilling, so old readings aren't dropped before their hours are stored.
RET=$(sql "SELECT job_id FROM timescaledb_information.jobs WHERE proc_name = 'policy_retention' AND hypertable_name = 'air_quality'")
sql "SELECT alter_job($RET, scheduled => false)" >/dev/null
count() { sql "SELECT count(*) FROM air_quality WHERE device_id = 'aq-madina-001'"; }
{
echo "== Before: $(count) aq-madina-001 readings in the database"
"$PY" ingest/bridge.py > /dev/null 2>&1 & BRIDGE=$!; sleep 2
echo "== Publishing $DAYS days from the OpenAQ archive (location 3025587, Madina Zongo Junction)"
"$PY" sensors/openaq.py --days "$DAYS" 2>&1 >/dev/null | tail -1
prev=-1; while [ "$(count)" != "$prev" ]; do prev=$(count); sleep 5; done   # wait until the bridge has stored everything
kill $BRIDGE; wait $BRIDGE 2>/dev/null
echo "== After: $prev readings"
iso() { sql "SELECT to_char(date_trunc('hour', $1) AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:00:00Z') FROM air_quality WHERE device_id = 'aq-madina-001'"; }
FROM=$(iso "min(ts)"); TO=$(iso "max(ts) + interval '1 hour'")
sql "CALL refresh_continuous_aggregate('air_quality_hourly', '$FROM', '$TO')"
echo "== Hourly rollups stored for $FROM .. $TO"
sql "SELECT count(*) || ' hours with data out of ' || ((extract(epoch FROM max(hour) - min(hour)) / 3600)::int + 1)
            || ' (' || round(100.0 * count(*) / ((extract(epoch FROM max(hour) - min(hour)) / 3600) + 1)) || '% coverage)'
     FROM air_quality_hourly WHERE device_id = 'aq-madina-001'"
echo; echo "== Monthly mean PM2.5 (ug/m3) from the hourly rollups: harmattan (Dec-Feb) should stand out"
sql "SELECT to_char(date_trunc('month', hour), 'YYYY-MM'), round(avg(avg)::numeric, 1), count(*) || ' h'
     FROM air_quality_hourly WHERE device_id = 'aq-madina-001' GROUP BY 1 ORDER BY 1"
} > $E/30-backfill-run.txt 2>&1
sql "SELECT alter_job($RET, scheduled => true)" >/dev/null   # raw older than 90 days goes at the next run; the rollups stay
cat $E/30-backfill-run.txt
