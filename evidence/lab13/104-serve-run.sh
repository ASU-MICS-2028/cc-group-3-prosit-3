#!/usr/bin/env bash
# #104: the container image serves the PM2.5 model from /predictions/pm25, and falls back to the naive baseline
# without it. Run from the repo root after evidence/lab13/30-backfill-run.sh (real Madina history in the DB).
set -u
E=evidence/lab13; B=http://localhost:8000
set -a; . ingest/.env; set +a
MQTT_PASSWORD=x; export MQTT_PASSWORD   # compose checks the bridge's variable even when it doesn't start
dc() { docker compose -f ingest/compose.yaml --env-file ingest/.env "$@"; }
sql() { dc exec -T timescaledb psql -qtA -F ' | ' -U smartcity -c "$1"; }
ask() { curl -s "${B}/predictions/pm25?station=aq-madina-001&horizon_h=$1"; }
show() {  # model_version, then the first 6 hours of the forecast
  python3 -c 'import json,sys; r=json.load(sys.stdin); print("model_version:", r["model_version"]); [print(" ", p["ts"], p["pm25"]) for p in r["points"][:6]]; print("  ...", len(r["points"]), "points")'
}
dc up -d --wait timescaledb >/dev/null 2>&1
START=$(sql "SELECT now()")
{
echo "== Build the image (Dockerfile now copies ml/pm25.py and ml/models/)"
docker build -q -t smartcity:local . >/dev/null && docker image ls smartcity:local --format 'smartcity:local  {{.Size}}'
docker run --rm smartcity:local python -c "import sklearn; print('scikit-learn', sklearn.__version__, 'in the image')"
echo
echo "== The API container from that image"
dc --profile app up -d --no-deps --force-recreate api >/dev/null 2>&1; sleep 4
dc logs api 2>&1 | grep -o 'API on.*'
echo
echo "== Latest real hours for aq-madina-001 (the forecast starts after the newest one)"
sql "SELECT hour, round(avg::numeric, 1) FROM air_quality_hourly WHERE device_id = 'aq-madina-001' ORDER BY hour DESC LIMIT 3"
echo
echo '$ curl "/predictions/pm25?station=aq-madina-001&horizon_h=48"'
ask 48 | show
echo
echo "== Fallback: the same image with an empty ml/models (host port 8001) serves the naive baseline"
NET=$(docker inspect -f '{{range $k, $v := .NetworkSettings.Networks}}{{$k}}{{end}}' "$(dc ps -q timescaledb)")
docker run -d --rm --name api-nomodel --network "$NET" --tmpfs /app/ml/models -p 127.0.0.1:8001:8000 \
  -e DATABASE_URL="postgresql://smartcity:${POSTGRES_PASSWORD}@timescaledb:5432/smartcity" smartcity:local >/dev/null
sleep 4; docker logs api-nomodel 2>&1 | grep -o 'API on.*'
B=http://localhost:8001 ask 48 | show
docker stop api-nomodel >/dev/null
dc --profile app stop api >/dev/null 2>&1
echo
echo "== Every point served in this run is logged with the version that made it (for the drift log, #32)"
sql "SELECT model_version, count(*) FROM predictions WHERE station = 'aq-madina-001' AND served_at >= '$START' GROUP BY 1 ORDER BY 1 DESC"
} > $E/104-serve-run.txt 2>&1
cat $E/104-serve-run.txt
