# AWS infrastructure (graded build)

- **Owner:** Eugene (`eugene-sew`)
- **Region:** `af-south-1` (Cape Town; [decision 13](../../decisions/13-region-choice-carbon.md))
- **Purpose:** Terraform for the SmartCity Accra graded AWS stack: 3-tier VPC (`10.40.0.0/16`), `fck-nat`, ECR, Secrets Manager containers, private TimescaleDB with daily EBS snapshots (`#29`), Mosquitto broker + spooling bridge + alert checker (`#28`), API Auto Scaling Group behind an ALB (`#4`, `#35`), and CloudWatch Four Golden Signals dashboard + 5xx error-rate SNS alert (`#5`).
- **Rule:** Only Eugene applies live AWS changes. Never commit `terraform.tfvars`, state files, passwords, or emails.

## Architecture summary

| Module | What it provisions | Issue |
| --- | --- | --- |
| `modules/network` + `modules/nat` | 3-tier VPC (`10.40.0.0/16`, 2 AZs) + single `t4g.nano` `fck-nat` (~$8.29/mo vs $45.83/mo Managed NAT GW) | `#11`, `#29` |
| `modules/ecr` | `smartcity-dev-app` ECR repository (retains last 5 images) | `#28`, `#35` |
| `modules/timescaledb` | Private `t4g.medium` running `timescale/timescaledb:2.17.2-pg16`, 20 GB encrypted gp3 volume, daily AWS DLM snapshots (7-day retention), boot schema from `ingest/dev-schema.sql` | `#29` |
| `modules/ingest` | Private `t4g.micro` Mosquitto 2.0 (`persistence true`, `max_queued_messages 100000`) + private `t4g.micro` running `bridge.py` (with `/data` spool) and `alerts.py` | `#28` |
| `modules/alb` + `modules/api_asg` | Public ALB (health check `GET /alerts`, optional ACM TLS) + API ASG (`t4g.small`, min 1 / desired 2 / max 4, target tracking on `ALBRequestCountPerTarget` = 500 and CPU = 70%) | `#4`, `#35` |
| `modules/observability` | CloudWatch dashboard (`smartcity-dev-golden-signals`: latency avg+p95, traffic, 4xx/5xx error rate, ASG/DB/broker/NAT saturation), SNS alarm for >5% 5xx over 5 min, AWS Budgets guardrail | `#5` |

## Deploy runbook (Eugene only)

1. **Prepare local variables (never commit `terraform.tfvars`):**
   ```bash
   cd infra/aws
   cp example.tfvars terraform.tfvars
   # Edit terraform.tfvars to add your alarm_email_addresses (and optional api_hostname)
   ```
2. **Validate & plan:**
   ```bash
   export AWS_PROFILE=ashesi-dev
   terraform init
   terraform validate
   terraform plan -out tfplan
   ```
3. **Create ECR & Secrets Manager first, push the image, and set secret values out-of-band:**
   ```bash
   terraform apply -target=module.ecr -target=aws_secretsmanager_secret.db_password -target=aws_secretsmanager_secret.mqtt_bridge_password

   # Populate secrets (replace with strong generated passwords; never commit)
   aws secretsmanager put-secret-value --region af-south-1 --secret-id smartcity-dev-db-password --secret-string '<strong-db-password>'
   aws secretsmanager put-secret-value --region af-south-1 --secret-id smartcity-dev-mqtt-bridge-password --secret-string '<strong-mqtt-bridge-password>'

   # Build and push the arm64 image from repo root
   REPO=$(terraform output -raw ecr_repository_url)
   aws ecr get-login-password --region af-south-1 | docker login --username AWS --password-stdin "$REPO"
   docker buildx build --platform linux/arm64 -t "$REPO:latest" --push ../..
   ```
4. **Apply the full stack:**
   ```bash
   terraform apply
   ```
5. **Confirm & verify:**
   - Click the SNS confirmation link in your email so `#5` alerts deliver.
   - Check the API: `curl "http://$(terraform output -raw alb_dns_name)/alerts"` (expect `[]` with HTTP 200).
   - Add per-device MQTT credentials/ACLs on the broker via SSM (`aws ssm start-session --target $(terraform output -raw broker_instance_id)`) using `ingest/devices.py`.
6. **Tear down when done (`#49`):**
   ```bash
   terraform destroy
   ```

## Known pilot shortcuts (documented honestly)
- Single-AZ TimescaleDB, single Mosquitto instance, and single `fck-nat` instance (each is a single point of failure to keep pilot spend inside student/AMA budget).
- MQTT runs on plain port `1883` inside the VPC; enable TLS on `8883` before exposing the broker to external field sensors.
- API runs behind HTTP on port `80` until `api_hostname` is set and DNS CNAME validated for ACM HTTPS.
