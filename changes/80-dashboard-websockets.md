---
issue: 80
title: Mosquitto WebSocket listener and a read-only dashboard login
date: 2026-11-30
pr: "(this PR)"
in_charge: Joseph Etse
reviewed_by: (whoever approves this PR)
---

## What changed

- `ingest/mosquitto/mosquitto.conf`: MQTT over WebSockets on 9001, next to 1883, with the same users and ACL. `ingest/compose.yaml` publishes it on `localhost:9001`.
- `ingest/devices.py`: `init` also creates a `dashboard` login that may only read `accra/#`. `revoke` refuses the bridge and the dashboard. There's a new test in `ingest/tests/test_devices.py`.
- `contracts/mqtt-topics.md`: a "Dashboard over WebSockets" section covering:
  - the address (`ws://` locally, `wss://` on AWS)
  - the login, with its password treated as public
  - loading the last hour from `GET /readings`, and polling as the fallback
- `decisions/80-dashboard-mqtt-websockets.md` and the ingest README.
- Evidence: `evidence/lab12/80-websockets-run.sh`, `80-ws-check.py` and `80-websockets-run.txt`.

## Why

Agreed on #75: with polling, the load grows with every open dashboard, while a push goes out once to everyone connected. Mosquitto already has a WebSocket listener, so there's no new server code.

## How to check
```bash
PY=.venv/bin/python bash evidence/lab12/80-websockets-run.sh   # needs Docker and ingest/.env
```
- With the right password, the dashboard login receives live readings from all 11 devices over `ws://localhost:9001` (33 in 20 s).
- A wrong password gets "Not authorized".
- A fake reading the dashboard publishes never reaches the bridge (0 delivered).

## AI use
- **Tool:** Claude Code
- **What it did:**
  - Wrote the config, the `devices.py` change, the test, the contract section, the decision file and the evidence scripts.
  - Ran the evidence.
- **Prompts / session summary:** Joseph and Elise agreed on WebSockets on #75; "Build them before #50".
- **What the person checked or changed:** Joseph skims every file produced.

## Decisions made
- `decisions/80-dashboard-mqtt-websockets.md`

## Not done
- The dashboard side (#23 stage 2, Elise).
- `wss://` and the AWS port (#28, Eugene).
