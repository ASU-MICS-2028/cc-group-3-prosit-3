#!/usr/bin/env bash
# Starts and stops the local backend the app talks to (broker, database, bridge, API, alerts, simulator).
# Usage: scripts/backend.sh up | sim | down | status      (or npm run backend:up / backend:sim / backend:down / backend:status)
# One-time setup first: see ingest/README.md ("cp ingest/.env.example ingest/.env", "python3 ingest/devices.py init").
set -euo pipefail
cd "$(dirname "$0")/../.."   # repo root
export PATH="$PATH:/usr/local/bin:/opt/homebrew/bin:/Applications/OrbStack.app/Contents/MacOS/xbin"   # where docker usually lives on a Mac
COMPOSE=(docker compose -f ingest/compose.yaml --env-file ingest/.env --profile app)

need_setup() {
  [[ -f ingest/.env && -f ingest/device_credentials.csv ]] || {
    echo "Missing ingest/.env or ingest/device_credentials.csv. Do the one-time setup in ingest/README.md first." >&2; exit 1; }
  docker info >/dev/null 2>&1 || { echo "Docker isn't running. Open OrbStack (or Docker Desktop) first." >&2; exit 1; }
}
bridge_password() { awk -F, '$1=="bridge" {print $2}' ingest/device_credentials.csv; }

case "${1:-}" in
  up)
    need_setup
    MQTT_PASSWORD="$(bridge_password)" "${COMPOSE[@]}" up -d --wait
    echo "Backend up: http://localhost:8000  (next: npm run backend:sim, then npm run dev:live)" ;;
  sim)
    need_setup
    if docker ps --format '{{.Names}}' | grep -qx smartcity-sim; then echo "Simulator already running."; exit 0; fi
    docker run -d --rm --name smartcity-sim --network ingest_default \
      -v "$PWD/ingest/device_credentials.csv:/run/creds.csv:ro" \
      smartcity:local python sensors/simulator.py --host mosquitto --creds /run/creds.csv --speed 60 >/dev/null
    echo "Simulator started (60x speed). Readings appear in a few seconds." ;;
  down)
    need_setup
    docker stop smartcity-sim >/dev/null 2>&1 || true
    MQTT_PASSWORD=unused "${COMPOSE[@]}" down
    echo "Backend stopped." ;;
  status)
    docker ps --format '{{.Names}}\t{{.Status}}' | grep -E 'ingest|smartcity-sim' || echo "Nothing running."
    n=$(curl -s -m 3 localhost:8000/readings/latest | python3 -c 'import sys,json;print(len(json.load(sys.stdin)))' 2>/dev/null || echo "no answer")
    echo "API devices with readings: $n" ;;
  *) echo "Usage: $0 up | sim | down | status" >&2; exit 2 ;;
esac
