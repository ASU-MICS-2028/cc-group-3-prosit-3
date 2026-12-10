# Plan: Broker on AWS — repo config, TLS on 8883, wss:// on 9001

- **Issue:** #91
- **Owner:** Eugene
- **Status:** done

## Goal
Drive the AWS Mosquitto broker from the repo's single `ingest/mosquitto/mosquitto.conf`, gate port `8883` behind a real TLS certificate instead of leaving an unencrypted port open, and expose the read-only `dashboard` WebSocket listener (`9001`, [decision 80](../decisions/80-dashboard-mqtt-websockets.md)) exclusively over `wss://` behind the ALB HTTPS listener.

## What gets built
- `infra/aws/modules/ingest/main.tf` and `variables.tf`: base64-embed `ingest/mosquitto/mosquitto.conf` at plan/apply time (enabling disk `persistence true` + `http_dir /mosquitto/health` for ALB health checks on AWS), bootstrap the read-only `dashboard` user from Secrets Manager (`smartcity-dev-mqtt-dashboard-password`), and configure TLS `listener 8883` from `smartcity-dev-mqtt-tls-cert` when `mqtt_tls_enabled = true`.
- `infra/aws/modules/alb/main.tf` and `outputs.tf`: add target group `mqtt_ws` (port `9001`, HTTP `GET /` 200 health check) and an HTTPS-only (`:443`) listener rule routing `/mqtt` and `/mqtt/*` to `mqtt_ws` (never served over plain HTTP `:80`).
- `infra/aws/main.tf`, `variables.tf`, `outputs.tf`, `example.tfvars`, `README.md`: add the two Secrets Manager containers, gate port `8883` SG ingress on `var.mqtt_tls_enabled`, allow port `9001` SG ingress from the ALB SG only, attach the broker to `mqtt_ws`, and export `mqtt_wss_url`.
- `evidence/lab12/91-broker-tls-local-check.sh` and `evidence/lab12/91-broker-tls-local-check.txt`: reproducible local Docker verification of the exact repo-config transformation, `GET /` 200 health probe, TLS 1.3 handshake on `8883`, authenticated TLS publish, and read-only `dashboard` WebSocket delivery + ACL enforcement on `9001/mqtt`.

## Depends on
- `#28` / `#29` AWS Terraform stack (merged in `#79`)
- `#80` Dashboard MQTT WebSockets decision ([decision 80](../decisions/80-dashboard-mqtt-websockets.md))
- `#93` Pre-demo live AWS apply (for the final live browser `wss://` evidence against ACM)

## Done when
- `infra/aws/modules/ingest/main.tf` embeds `ingest/mosquitto/mosquitto.conf` instead of duplicating config inline.
- `terraform validate` and `terraform plan` succeed both in default mode (confirming `8883` is closed when `mqtt_tls_enabled = false`) and with `api_hostname` + `mqtt_tls_enabled = true` (confirming ACM, HTTPS `:443` `/mqtt` rule, `9001` from ALB SG, and `8883` ingress).
- Local Docker verification proves TLS `8883`, ALB HTTP `200` health probe on `9001`, and `dashboard` read-only ACL on `9001/mqtt`.
- Final browser `wss://<api_hostname>/mqtt` check against the live AWS ALB completed (see `evidence/lab12/91-aws-live-wss.txt` and `evidence/lab12/91-aws-browser-wss.png`).

## Evidence to capture
- [91-broker-tls-local-check.sh](../evidence/lab12/91-broker-tls-local-check.sh) and [91-broker-tls-local-check.txt](../evidence/lab12/91-broker-tls-local-check.txt)
- [91-aws-live-wss.txt](../evidence/lab12/91-aws-live-wss.txt) and [91-aws-browser-wss.png](../evidence/lab12/91-aws-browser-wss.png) (live AWS Let's Encrypt TLS `8883` + Chromium `wss://api-sc.agroconnect.space/mqtt`)

## Not doing
- Running `terraform apply` now: the live AWS stack was destroyed on 1 Dec 2026 to save credits and stays down until the single pre-demo apply (`#93`, teardown 12 Dec per [decision 49](../decisions/49-teardown-schedule.md)).
- Changing `ingest/mosquitto/mosquitto.conf` to turn on persistence or `http_dir` for local development: local dev keeps `persistence false` while AWS `user_data` turns on persistence and `http_dir` on top of the repo config.
