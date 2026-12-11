# Plan: Deploy broker and bridge to AWS

- **Issue:** #28
- **Owner:** Eugene (`eugene-sew`)
- **Milestone:** Lab 12
- **Status:** done

## Goal
Put the MQTT broker, spooling bridge, and alert checker live on AWS (`af-south-1`) via Terraform using the team's container package (`#73`) and AWS Secrets Manager for all credentials.

## What gets built
- `infra/aws/modules/ingest/` (merged in `#79`, hardened in `#98` and `#99`):
  - Dedicated private `t4g.micro` Mosquitto 2.0 broker driven from `ingest/mosquitto/mosquitto.conf`, with EBS disk persistence (`persistence true`), real Let's Encrypt TLS on port `8883`, read-only `dashboard` user exposed via ALB `wss://api-sc.agroconnect.space/mqtt` (`9001`), and per-device hashed passwords + per-topic ACLs.
  - Dedicated private `t4g.micro` running `ingest/bridge.py` (with `/var/lib/smartcity-spool:/data` local spool volume) and `api/alerts.py` from the pinned immutable ECR image (`smartcity-dev-app:794097d`).
- Credentials and TLS keys stored in AWS Secrets Manager (`smartcity-dev-db-password`, `smartcity-dev-mqtt-bridge-password`, `smartcity-dev-mqtt-dashboard-password`, `smartcity-dev-mqtt-tls-cert`) and fetched at runtime via EC2 IAM instance profile.

## Depends on
- `#20`, `#21`, `#73` (ingest packages and unified container image)
- `#91`, `#92` (broker repo config/TLS/`wss://` and Terraform hardening)

## Done when
- Broker and bridge run live on AWS from the team's pinned ECR image via Terraform.
- All 12 sensor devices (11 simulator + real OpenAQ `aq-madina-001`) authenticate with per-device ACLs and land readings in TimescaleDB (`db/schema.sql` rollups) and the live HTTPS API (`https://api-sc.agroconnect.space/readings/latest`).
- Credentials and TLS keys are stored in AWS Secrets Manager, never in code or Terraform state.

## Evidence to capture
- [`evidence/lab12/28-aws-ingest-deploy.txt`](../evidence/lab12/28-aws-ingest-deploy.txt)

## Not doing
- Multi-AZ / clustered broker (single `t4g.micro` keeps pilot spend within budget per [decision 12](../decisions/12-makola-pilot-budget-assumptions.md)).
