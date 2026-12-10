#!/usr/bin/env bash
# #38: /open-data follows the open data rule (decisions 42 and 108), and GET /open-data serves the public page.
# Run from the repo root with $PY = a python that has api/requirements.txt. Uses two test devices in "testville"
# and deletes their readings at the end.
set -u
PY=${PY:-python3}; E=evidence/lab14; B=http://localhost:8081
set -a; . ingest/.env; set +a
MQTT_PASSWORD=x; export MQTT_PASSWORD   # compose checks the bridge's variable even when it doesn't start
dc() { docker compose -f ingest/compose.yaml --env-file ingest/.env "$@"; }
sql() { dc exec -T timescaledb psql -qtA -F ' | ' -U smartcity -v ON_ERROR_STOP=1 -c "$1"; }
dc up -d --wait timescaledb >/dev/null 2>&1
export DATABASE_URL=postgresql://smartcity:$POSTGRES_PASSWORD@localhost:5432/smartcity
ins() {  # device source every from to
  sql "INSERT INTO air_quality (ts, device_id, neighbourhood, source, seq, pm25)
       SELECT t, '$1', 'testville', '$2', 0, 40 FROM generate_series(timestamptz '$4', timestamptz '$5', interval '$3') t
       ON CONFLICT DO NOTHING"
}
mkdir -p $E
{
sql "DELETE FROM air_quality WHERE neighbourhood = 'testville'"
echo "== Test readings in testville, 1 Dec 2026, hours 00:00-03:59 UTC"
echo "aq-testville-001 (simulator): every minute, but only 10 readings in hour 03 (thin)"
ins aq-testville-001 simulator '1 minute' '2026-12-01 00:00' '2026-12-01 02:59'
ins aq-testville-001 simulator '1 minute' '2026-12-01 03:00' '2026-12-01 03:09'
echo "aq-testville-002 (openaq): every 20 minutes, but only 1 reading in hour 02 (thin)"
ins aq-testville-002 openaq '20 minutes' '2026-12-01 00:00' '2026-12-01 01:59'
ins aq-testville-002 openaq '20 minutes' '2026-12-01 02:00' '2026-12-01 02:00'
ins aq-testville-002 openaq '20 minutes' '2026-12-01 03:00' '2026-12-01 03:59'
echo "and one reading in the hour in progress"
sql "INSERT INTO air_quality (ts, device_id, neighbourhood, source, seq, pm25) VALUES (now(), 'aq-testville-001', 'testville', 'simulator', 0, 40)"
sql "CALL refresh_continuous_aggregate('air_quality_hourly', '2026-12-01', '2026-12-01 04:00')"
echo
echo "== Per device and hour (officials' view, GET /readings?interval=1h): the counts the rule judges"
sql "SELECT device_id, to_char(hour, 'HH24:MI') AS hour, count FROM air_quality_hourly WHERE neighbourhood = 'testville' AND hour < '2026-12-02' ORDER BY 1, 2"
echo
PORT=8081 "$PY" api/app.py >/dev/null 2>&1 & API=$!; sleep 2
echo '$ curl "/open-data/air_quality?from=2026-12-01T00:00:00Z"   (testville rows only)'
curl -s "$B/open-data/air_quality?from=2026-12-01T00:00:00Z" > /tmp/38-open.json
"$PY" - <<'PY'
import json
from pathlib import Path
import jsonschema, yaml
rows = [r for r in json.load(open("/tmp/38-open.json")) if r["neighbourhood"] == "testville"]
for r in rows:
    print(json.dumps(r))
print()
print("hour 00 and 01: both devices, sources simulator + openaq")
print("hour 02: openaq's single reading dropped (usual 3), so simulator only")
print("hour 03: simulator's 10 readings dropped (usual 60), so openaq only")
print("the hour in progress:", "MISSING (as it should be)" if all(r["hour"].startswith("2026-12-01") for r in rows) else "PRESENT")
api = yaml.safe_load(Path("contracts/api.openapi.yaml").read_text())
schemas = api["components"]["schemas"]
v = jsonschema.Draft202012Validator({"$ref": "#/components/schemas/OpenDataHour", "components": {"schemas": schemas}})
everything = json.load(open("/tmp/38-open.json"))
bad = [e.message for r in everything for e in v.iter_errors(r)]
print(f"all {len(everything)} rows match OpenDataHour in the contract:", "yes" if not bad else bad[:3])
PY
rm -f /tmp/38-open.json
echo
echo '$ curl -i /open-data   (the public page)'
curl -s -i "$B/open-data" | grep -i -E '^HTTP|^content-type'
curl -s "$B/open-data" | grep -o -E '<title>[^<]*</title>|href="open-data/[a-z_]+"|CC BY 4.0' | sort -u
echo
echo '$ curl /open-data/parking'
curl -s -w '  -> HTTP %{http_code}\n' "$B/open-data/parking"
kill $API; wait $API 2>/dev/null
echo
echo "== Clean up"
sql "DELETE FROM air_quality WHERE neighbourhood = 'testville'"
sql "CALL refresh_continuous_aggregate('air_quality_hourly', '2026-12-01', '2026-12-01 04:00')"
echo "testville rows left: $(sql "SELECT count(*) FROM air_quality WHERE neighbourhood = 'testville'")"
} > $E/38-open-data-run.txt 2>&1
cat $E/38-open-data-run.txt
