#!/usr/bin/env bash
# #32: the drift log end to end. Creates the drift views, replays the served PM2.5 model over the last 6 weeks of
# real data (its test period, never trained on), then writes the daily-error report and chart.
# Run from the repo root after evidence/lab13/30-backfill-run.sh, with ml/.venv (ml/README.md) and the API running
# once (it creates the predictions table).
set -eu
E=evidence/lab13
set -a; . ingest/.env; set +a
export DATABASE_URL="postgresql://smartcity:${POSTGRES_PASSWORD}@localhost:5432/smartcity"
# compose refuses every command, even a psql one, without the bridge's password set
MQTT_PASSWORD=$(awk -F, '$1 == "bridge" {print $2}' ingest/device_credentials.csv); export MQTT_PASSWORD
docker compose -f ingest/compose.yaml --env-file ingest/.env exec -T timescaledb psql -q -U smartcity -v ON_ERROR_STOP=1 -f - < db/drift.sql
ml/.venv/bin/python ml/replay.py --weeks 6
ml/.venv/bin/python ml/drift.py --version "pm25-hgb-v2 (replay)" --png $E/32-drift.png > $E/32-drift-run.txt
cat $E/32-drift-run.txt | head -6
