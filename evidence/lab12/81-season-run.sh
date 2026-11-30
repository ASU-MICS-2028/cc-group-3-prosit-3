#!/usr/bin/env bash
# #81: GET and admin-only PUT /settings/season against the real API and TimescaleDB.
# Run from the repo root with $PY = a python that has api/requirements.txt. The token is made here and never printed.
set -u
PY=${PY:-python3}; E=evidence/lab12; B=http://localhost:8081
set -a; . ingest/.env; set +a
MQTT_PASSWORD=x; export MQTT_PASSWORD   # compose checks the bridge's variable even when it doesn't start
dc() { docker compose -f ingest/compose.yaml --env-file ingest/.env "$@"; }
dc up -d --wait timescaledb >/dev/null 2>&1
export DATABASE_URL=postgresql://smartcity:$POSTGRES_PASSWORD@localhost:5432/smartcity
dc exec -T timescaledb psql -q -U smartcity -c "DROP TABLE IF EXISTS settings" >/dev/null   # start from nobody having set it
export ADMIN_TOKEN=$("$PY" -c 'import secrets; print(secrets.token_urlsafe(24))')
api() { PORT=8081 "$PY" api/app.py 2>/dev/null & API=$!; sleep 2; }
call() { echo "\$ curl -X $1 /settings/season $2"; shift 2; curl -s -w '  -> HTTP %{http_code}\n' "$@" "$B/settings/season"; echo; }
put() { curl -s -w '  -> HTTP %{http_code}\n' -X PUT -H 'Content-Type: application/json' "$@" "$B/settings/season"; }
{
api
call GET "(nobody has set it)"
echo '$ curl -X PUT {"season":"rainy"} with no token'; put -d '{"season":"rainy"}'; echo
echo '$ curl -X PUT {"season":"rainy"} with a wrong token'; put -H 'Authorization: Bearer wrong' -d '{"season":"rainy"}'; echo
echo '$ curl -X PUT {"season":"winter"} with the admin token'; put -H "Authorization: Bearer $ADMIN_TOKEN" -d '{"season":"winter"}'; echo
echo '$ curl -X PUT {"season":"rainy"} with the admin token'; put -H "Authorization: Bearer $ADMIN_TOKEN" -d '{"season":"rainy"}'; echo
call GET "(every dashboard now sees this)"
echo '$ curl -X OPTIONS (browser preflight)'; curl -s -i -X OPTIONS "$B/settings/season" | grep -i '^access-control' ; echo
kill $API; wait $API 2>/dev/null
api
call GET "(after restarting the API: kept in the database)"
kill $API; wait $API 2>/dev/null
} > $E/81-season-run.txt 2>&1
cat $E/81-season-run.txt
