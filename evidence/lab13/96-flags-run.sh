#!/usr/bin/env bash
# #96: POST /alerts/{id}/flags and admin-only GET /alert-flags against the real API and TimescaleDB.
# Run from the repo root with $PY = a python that has api/requirements.txt. The token is made here and never printed.
# Adds one test alert, flags it, then deletes it (and its flags) at the end.
set -u
PY=${PY:-python3}; E=evidence/lab13; B=http://localhost:8081
set -a; . ingest/.env; set +a
MQTT_PASSWORD=x; export MQTT_PASSWORD   # compose checks the bridge's variable even when it doesn't start
dc() { docker compose -f ingest/compose.yaml --env-file ingest/.env "$@"; }
sql() { dc exec -T timescaledb psql -qtA -U smartcity -c "$1"; }
dc up -d --wait timescaledb >/dev/null 2>&1
export DATABASE_URL=postgresql://smartcity:$POSTGRES_PASSWORD@localhost:5432/smartcity
export ADMIN_TOKEN=$("$PY" -c 'import secrets; print(secrets.token_urlsafe(24))')
PORT=8081 "$PY" api/app.py 2>/dev/null & API=$!; sleep 2   # creates alert_flags on start-up
AID=$(sql "INSERT INTO alerts (kind, domain, neighbourhood, device_id, reason)
           VALUES ('flood_warning', 'flood', 'nima', 'fl-nima-001', 'Evidence run #96: test alert') RETURNING id")
post() { echo "\$ curl -X POST /alerts/$1/flags $2"; curl -s -w '  -> HTTP %{http_code}\n' -X POST -H 'Content-Type: application/json' -d "$2" "$B/alerts/$1/flags"; echo; }
get() { echo "\$ curl /alert-flags$1 ($2)"; shift 2; curl -s -w '  -> HTTP %{http_code}\n' "$@"; echo; }
{
echo "Test alert: $AID (flood_warning, nima)"; echo
echo "== Residents flag it"
post "$AID" '{"comment":"The drain is dry, no water here"}'
post "$AID" '{}'
echo "== Refused"
post "$AID" '{"comment":"x","phone":"0240000000"}'
post "$AID" "{\"comment\":\"$(printf 'x%.0s' $(seq 501))\"}" | sed -E 's/x{20,}/x…(501 chars)/'
post "00000000-0000-4000-8000-000000000000" '{}'
post "not-an-alert" '{}'
echo "== Officials read them"
get "" "no token" "$B/alert-flags"
get "" "wrong token" -H 'Authorization: Bearer wrong' "$B/alert-flags"
get "?alert_id=$AID" "admin token" -H "Authorization: Bearer $ADMIN_TOKEN" "$B/alert-flags?alert_id=$AID"
get "?alert_id=not-an-alert" "admin token" -H "Authorization: Bearer $ADMIN_TOKEN" "$B/alert-flags?alert_id=not-an-alert"
echo "== The alert itself is unchanged"
sql "SELECT status, reason FROM alerts WHERE id = '$AID'"; echo
echo "== What a stored flag holds (no name, phone or location columns)"
sql "SELECT string_agg(column_name, ', ' ORDER BY ordinal_position) FROM information_schema.columns WHERE table_name = 'alert_flags'"; echo
echo "== Clean up: deleting the test alert removes its flags too"
sql "DELETE FROM alerts WHERE id = '$AID'"
sql "SELECT count(*) || ' flags left on it' FROM alert_flags WHERE alert_id = '$AID'"
} > $E/96-flags-run.txt 2>&1
kill $API; wait $API 2>/dev/null
cat $E/96-flags-run.txt
