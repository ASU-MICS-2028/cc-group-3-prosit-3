#!/usr/bin/env bash
# #80: broker with the WebSocket listener; the dashboard login reads live readings over ws://localhost:9001
# and can't publish. Run from the repo root with $PY = a python that has paho-mqtt (ingest/requirements.txt).
set -u
PY=${PY:-python3}; E=evidence/lab12
"$PY" ingest/devices.py init >/dev/null 2>&1
# compose checks the bridge's variable even when only the broker starts
MQTT_PASSWORD=$(awk -F, '$1 == "bridge" {print $2}' ingest/device_credentials.csv); export MQTT_PASSWORD
dc() { docker compose -f ingest/compose.yaml --env-file ingest/.env "$@"; }
dc up -d --force-recreate mosquitto >/dev/null 2>&1; sleep 2
"$PY" sensors/simulator.py --speed 10 --seed 80 >/dev/null 2>&1 &   # publishes on 1883 like real devices
SIM=$!; sleep 2
{ echo '$ python evidence/lab12/80-ws-check.py'; "$PY" $E/80-ws-check.py; echo "exit $?"
  echo; echo '$ docker compose logs mosquitto | grep -E "listen socket|check-|not authori"'
  dc logs --no-log-prefix mosquitto | grep -E "listen socket|check-|not authori" | sed -E 's/^[0-9]+: //' | sort | uniq -c
} > $E/80-websockets-run.txt 2>&1
kill $SIM; wait $SIM 2>/dev/null
cat $E/80-websockets-run.txt
