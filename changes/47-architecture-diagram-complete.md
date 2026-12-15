---
issue: 47
title: Architecture diagram redrawn from the code and the running servers
date: 2026-12-15
pr: "#143"
in_charge: Eugene Sewor
reviewed_by: Joseph (approved #143, 15 Dec)
---

## What changed
- `scripts/architecture_diagram.py`, `docs/architecture-smartcity.drawio` and both PNGs: the AWS page is redrawn larger and now shows how data actually moves:
  - the bridge server's four containers (simulator, OpenAQ feeder, bridge, alert checker), all from the one ECR image, as `docker ps` showed them on 15 Dec;
  - MQTT: devices publish on `:1883` to `accra/<area>/<domain>/<device>` at QoS 1 with one login each; the bridge subscribes to `accra/+/+/+` with a persistent session; the broker's three listeners (1883, 8883 TLS, 9001 WebSockets through the ALB) and its ACL and queue limit;
  - the bridge's EBS spool, `INSERT :5432`, the alert checker reading flood and writing alerts every 30 s, the API's SQL;
  - the database's tables, rollups, retention and snapshots; the ALB's routing and health check;
  - outbound traffic through NAT (OpenAQ's public S3 archive, ECR, Secrets Manager); the dashboard's direct calls to Open-Meteo and map tiles; both CloudFront sites;
  - all four CloudWatch alarms, both ACM certificates, ECR, Systems Manager, and a strip showing how code and the model reach AWS (by hand; CI only checks).
- The data-flow page gains the MQTT topic rules, the bridge's checks, the alert rules and the offline model training.
- `docs/architecture.md`: the image's alt text describes the new diagram.

## Why
Eugene asked where MQTT comes from and how data is sent: the previous diagram didn't show either.

## How to check
- Every claim is in the code: `sensors/README.md`, `ingest/README.md`, `ingest/mosquitto/mosquitto.conf`, `api/alerts.py`, `api/app.py`, `db/schema.sql`, `ml/README.md`, `.github/workflows/checks.yml`, `infra/aws/`.
- Containers: `docker ps` over SSM on the bridge, broker and database servers, 15 Dec.

## AI use
- **Tool:** Claude Code
- **What it did:** read the code above and the live servers, rewrote the generator, rendered with draw.io and fixed overlaps until no line crosses a label or another line.
- **Prompts / session summary:** Eugene doubted the diagram was complete and asked for MQTT and the data path to be shown, cleanly, even if the diagram gets big.
- **What the person checked or changed:** not filled in by Eugene before merge. Joseph's approval on #143 lists what was checked.

## Decisions made
- None.

## Not done
- `GET /reports` and the redesigned dashboard are on main but not deployed; the data-flow page marks `/reports` that way.
