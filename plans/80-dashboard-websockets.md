# Plan: Dashboard live updates over MQTT WebSockets

- **Issue:** #80
- **Owner:** Joseph (`josetseph`)
- **Milestone:** Lab 12
- **Status:** done

## Goal
Agreed on #75: the dashboard moves from 5 s polling to live pushes, because polling load grows with every open dashboard.

## What gets built
- `ingest/mosquitto/mosquitto.conf`: a WebSocket listener on 9001. `ingest/compose.yaml` publishes it on localhost only.
- `ingest/devices.py`: a `dashboard` login that may only read `accra/#`. `revoke` refuses it, the same as the bridge.
- `contracts/mqtt-topics.md`: address, login, start-up and fallback for the dashboard, with a decision file.

## Depends on
- nothing

## Done when
- The dashboard login receives live readings over WebSockets
- It can't publish, and a wrong password is refused
- The contract and the ingest README say what the dashboard and AWS need

## Evidence to capture
- `evidence/lab12/80-websockets-run.sh` → `80-websockets-run.txt`

## Not doing
- The dashboard side (Elise, #23 stage 2).
- TLS (`wss://`) and the AWS port (#28, Eugene).
