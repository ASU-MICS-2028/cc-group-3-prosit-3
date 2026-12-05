---
issue: 91
title: Live AWS broker TLS 8883 + browser wss:// evidence and user_data heredoc fix
date: 2026-12-05
pr: "(this PR)"
in_charge: Eugene
reviewed_by: pending
---

## What changed
- Fixed a subtle Terraform `<<-EOT` indentation bug in [`infra/aws/modules/ingest/main.tf`](../infra/aws/modules/ingest/main.tf) caught during live `#93` boot: nested column-0 `ACL`/`TLSCONF` heredocs prevented Terraform from stripping the 4-space indent on `#!/bin/bash` in `broker_user_data`, causing cloud-init `scripts_user` to fail to exec `part-001`. Replaced both nested heredocs with `printf` so `#!/bin/bash` is always at column 0.
- Committed live AWS evidence from the `af-south-1` pre-demo apply:
  - [`evidence/lab12/91-aws-live-wss.txt`](../evidence/lab12/91-aws-live-wss.txt): ALB `smartcity-dev-ws-tg` (`9001`) healthy via `HTTP 200`, Mosquitto running repo-derived `mosquitto.conf`, real Let's Encrypt certificate (`CN=mqtt-sc.agroconnect.space`, `issuer=Let's Encrypt`, `TLSv1.3`, `Verify return code: 0 (ok)`) on `8883`, and live `wss://api-sc.agroconnect.space/mqtt` verification (wrong password rejected, right `dashboard` password streaming 11 live devices, fake publish dropped by ACL).
  - [`evidence/lab12/91-aws-browser-wss.png`](../evidence/lab12/91-aws-browser-wss.png): real Chromium browser screenshot connected to `wss://api-sc.agroconnect.space/mqtt` over AWS ACM TLS showing 11 live readings from 11 devices and wrong-password rejection.
- Marked [`plans/91-broker-tls-wss.md`](../plans/91-broker-tls-wss.md) and [`plans/README.md`](../plans/README.md) as `done`.

## Why
- PR #99 (`Part of #91`) delivered the Terraform and local Docker checks while the stack was torn down. This follow-up PR captures the live AWS Let's Encrypt TLS `8883` and Chromium browser `wss://` evidence during the pre-demo apply so `#91` can close cleanly, and fixes the `broker_user_data` leading-space bug discovered on live boot.

## How to check
```bash
cd infra/aws
terraform fmt -check -recursive
AWS_PROFILE=ashesi-dev terraform validate
```
- Confirm `broker_user_data` in `infra/aws/modules/ingest/main.tf` has no column-0 nested heredocs so `#!/bin/bash` starts at column 0.
- Inspect `evidence/lab12/91-aws-live-wss.txt` and `evidence/lab12/91-aws-browser-wss.png` (no passwords, keys, or personal emails included).

## AI use
- **Tool:** Antigravity (Google DeepMind coding agent)
- **What it did:** Issued a real Let's Encrypt certificate for `mqtt-sc.agroconnect.space` via DNS-01 into AWS Secrets Manager (deleting local temp cert files), verified live `8883` TLS and `wss://api-sc.agroconnect.space/mqtt`, captured the Chromium screenshot, diagnosed and fixed the `broker_user_data` heredoc indentation bug, and wrote this change file.
- **Prompts / session summary:** Eugene asked the agent to complete the pre-demo deployment and remaining open tasks with full autonomy.
- **What the person checked or changed:** Eugene authorized the pre-demo deploy and review/evidence PRs; peer review required before merging into `main`.

## Decisions made
- None new (completes `#91` under [decision 80](../decisions/80-dashboard-mqtt-websockets.md)).

## Not done
- Nothing for `#91`. (SNS email alert screenshot and full apply resource-count log remain tracked under `#93`.)
