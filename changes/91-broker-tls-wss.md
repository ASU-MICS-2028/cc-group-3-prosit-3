---
issue: 91
title: Broker on AWS — repo config, TLS 8883, and ALB wss:// on 9001
date: 2026-12-05
pr: "#99"
in_charge: Eugene
reviewed_by: pending
---

## What changed
- Replaced the inline `mosquitto.conf` heredoc in [`infra/aws/modules/ingest/main.tf`](../infra/aws/modules/ingest/main.tf) with `base64encode(file("${path.root}/../../ingest/mosquitto/mosquitto.conf"))`, applying only the AWS-specific overlays on boot (`persistence true` + `persistence_location /mosquitto/data/`, plus `http_dir /mosquitto/health` so the ALB gets `HTTP 200` on `GET /`).
- Added Secrets Manager containers `smartcity-dev-mqtt-dashboard-password` and `smartcity-dev-mqtt-tls-cert` in [`infra/aws/main.tf`](../infra/aws/main.tf) and granted `modules/ingest` IAM `secretsmanager:GetSecretValue` access.
- Bootstrapped the read-only `dashboard` login (`topic read accra/#`, matching `ingest/devices.py`) when `smartcity-dev-mqtt-dashboard-password` is populated.
- Gated port `8883` security-group ingress and Mosquitto's `listener 8883` TLS block (`certfile`, `keyfile`, `tls_version tlsv1.2`) behind `var.mqtt_tls_enabled` (default `false`), so `8883` is never open without a real certificate in Secrets Manager.
- Added ALB target group `mqtt_ws` (port `9001`, `GET /` `200` health check), restricted broker SG port `9001` ingress strictly to the ALB SG, attached the broker instance to `mqtt_ws`, and added an HTTPS-only (`:443`) ALB listener rule routing `/mqtt` and `/mqtt/*` to `mqtt_ws` (`wss://<api_hostname>/mqtt`; never exposed over plain HTTP `:80`).
- Added local Docker verification script [`evidence/lab12/91-broker-tls-local-check.sh`](../evidence/lab12/91-broker-tls-local-check.sh) and output [`evidence/lab12/91-broker-tls-local-check.txt`](../evidence/lab12/91-broker-tls-local-check.txt).
- Updated [`infra/aws/example.tfvars`](../infra/aws/example.tfvars), [`infra/aws/README.md`](../infra/aws/README.md), and added [`plans/91-broker-tls-wss.md`](../plans/91-broker-tls-wss.md).

## Why
- `#79` review follow-up (`#91`): previously `modules/ingest/main.tf` duplicated `mosquitto.conf` inline (drifting from the repo file), opened port `8883` in the security group without configuring TLS on Mosquitto, and lacked both a port `9001` SG rule and a `wss://` path for the web dashboard ([decision 80](../decisions/80-dashboard-mqtt-websockets.md)).
- Local Docker testing also caught that `eclipse-mosquitto:2.0.20` drops plain HTTP `GET /` requests on port `9001` with an empty reply (`HTTP 000`) unless `http_dir` is set, which would have kept the ALB WebSocket target permanently unhealthy. Adding a minimal read-only `/mosquitto/health/index.html` fixed `GET /` to `HTTP 200` while preserving WebSocket upgrades on `/mqtt`.

## How to check
```bash
# 1. Validate Terraform formatting, syntax, and both default & TLS+HTTPS plans (no apply)
cd infra/aws
terraform fmt -check -recursive
AWS_PROFILE=ashesi-dev terraform validate
AWS_PROFILE=ashesi-dev terraform plan -input=false
AWS_PROFILE=ashesi-dev terraform plan \
  -var="api_hostname=api-sc.agroconnect.space" \
  -var="mqtt_tls_enabled=true" \
  -input=false

# 2. Run local Docker verification of repo config + TLS 8883 + WS 9001 /mqtt + dashboard ACL
cd ../..
./evidence/lab12/91-broker-tls-local-check.sh
```

## AI use
- **Tool:** Antigravity (Google DeepMind coding agent)
- **What it did:** Updated the AWS Terraform modules (`ingest`, `alb`, root `main.tf`/`variables.tf`/`outputs.tf`), wrote and ran the local Docker TLS/WebSocket verification script (`evidence/lab12/91-broker-tls-local-check.sh`), caught and fixed the Mosquitto `9001` empty-reply health-check issue via `http_dir`, and drafted the plan, README updates, and this change file.
- **Prompts / session summary:** Eugene reviewed open issues and PRs, confirmed the unblocked Terraform follow-ups (`#92` and `#91`) while keeping the live AWS stack destroyed until `#93`, and instructed the agent to implement and verify `#91` locally without touching One Hive Africa or running `terraform apply`.
- **What the person checked or changed:** Eugene approved the scope (`#92` + `#91` PRs without live AWS apply); live AWS browser `wss://` verification with a real ACM cert and populated Secrets Manager values will be run and verified by Eugene during `#93`.

## Decisions made
- Builds on [decision 80](../decisions/80-dashboard-mqtt-websockets.md) (dashboard live updates over MQTT WebSockets) and [decision 49](../decisions/49-teardown-schedule.md) (keep AWS stack destroyed until single pre-demo apply `#93`).

## Not done
- Live browser `wss://<api_hostname>/mqtt` test against the deployed AWS ALB + ACM certificate (intentionally deferred to `#93` pre-demo apply so we do not incur extra AWS uptime charges before the demo; this PR uses `Part of #91` so `#91` remains open until `#93` captures live browser evidence).
