#!/usr/bin/env bash
# #33: bin fill prediction and collection route on the simulator's bins (needs the pipeline and simulator running,
# with at least 10 minutes of readings since the simulator started, and ml/.venv).
set -eu
E=evidence/lab13
set -a; . ingest/.env; set +a
export DATABASE_URL="postgresql://smartcity:${POSTGRES_PASSWORD}@localhost:5432/smartcity"
{
ml/.venv/bin/python ml/waste.py --png $E/33-route.png
echo; echo "=================== Planning tomorrow's round (--shift 24) ==================="
ml/.venv/bin/python ml/waste.py --shift 24 --png $E/33-route-24h.png
} > $E/33-waste-run.txt
cat $E/33-waste-run.txt
