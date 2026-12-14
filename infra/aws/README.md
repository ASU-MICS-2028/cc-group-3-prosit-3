# AWS infrastructure (graded build)

- **Owner:** Eugene (`eugene-sew`)
- **Region:** `af-south-1` (Cape Town; [decision 13](../../decisions/13-region-choice-carbon.md))
- **Purpose:** Terraform for the SmartCity Accra graded AWS stack: 3-tier VPC (`10.40.0.0/16`), `fck-nat`, ECR, Secrets Manager containers, private TimescaleDB with daily EBS snapshots (`#29`), Mosquitto broker + spooling bridge + alert checker (`#28`), API Auto Scaling Group behind an ALB (`#4`, `#35`), and CloudWatch Four Golden Signals dashboard + 5xx error-rate SNS alert (`#5`).
- **Rule:** Only Eugene applies live AWS changes. Never commit `terraform.tfvars`, state files, passwords, or emails.

## Architecture summary

| Module | What it provisions | Issue |
| --- | --- | --- |
| `modules/network` + `modules/nat` | 3-tier VPC (`10.40.0.0/16`, 2 AZs) + single `t4g.nano` `fck-nat` (~$8.43/mo vs $45.83/mo managed NAT Gateway, estimated in #11) | `#11`, `#29` |
| `modules/ecr` | `smartcity-dev-app` immutable ECR repository (retains last 5 images; pinned tags/digests only, `#92`) | `#28`, `#35`, `#92` |
| `modules/timescaledb` | `t4g.medium` in dedicated data subnet (`10.40.21.0/24`, NACL + SG restricted to TCP 5432 from app tier, `#92`), `timescale/timescaledb:2.17.2-pg16`, 20 GB encrypted gp3 volume, daily AWS DLM snapshots (7-day retention), boot schema from `db/schema.sql` | `#29`, `#92` |
| `modules/ingest` | Private `t4g.micro` Mosquitto 2.0 driven from `ingest/mosquitto/mosquitto.conf` (`persistence true`, `max_queued_messages 100000`, optional TLS `8883`, read-only `dashboard` user on `9001` behind ALB `wss://`) + private `t4g.micro` running `bridge.py` (with `/data` spool) and `alerts.py` | `#28`, `#91` |
| `modules/alb` + `modules/api_asg` | Public ALB (health check `GET /alerts`, optional ACM TLS, `/mqtt` HTTPS-only WebSocket forwarding to Mosquitto `9001`) + API ASG (`t4g.small`, min 1 / desired 2 / max 4, target tracking on `ALBRequestCountPerTarget` = 500 and CPU = 70%) | `#4`, `#35`, `#91` |
| `modules/observability` | CloudWatch dashboard (`smartcity-dev-golden-signals`: latency avg+p95, traffic, 4xx/5xx error rate, ASG/DB/broker/NAT saturation), SNS alarm for >5% 5xx over 5 min, AWS Budgets guardrail | `#5` |

## State

Terraform state is in S3, not on anyone's laptop, so anyone with access to the account can `plan`, `apply` or `destroy` (including the teardown in #49):

- Bucket `smartcity-tfstate-315224414532` (`af-south-1`), key `smartcity/dev/terraform.tfstate`.
- Versioned (every state write can be rolled back), encrypted (SSE-S3), all public access blocked, HTTPS-only bucket policy.
- Locking with S3's native lock file (`use_lockfile = true`, Terraform >= 1.10), so two people can't apply at once. No DynamoDB table needed.
- The bucket itself was created once by hand on 2 Dec 2026 (a bucket can't hold the state that creates it). Never delete it while a stack exists.

## Cost vs the budget (decision 12)

Priced from the Terraform defaults with `af-south-1` on-demand rates (AWS Price List API, 2 Dec 2026; 730 h a month):

| Item | What the stack runs | USD/month |
|---|---|---:|
| TimescaleDB | `t4g.medium` + 16 GB root + 20 GB data gp3 ($0.1047/GB) | 35.45 |
| API | 2 × `t4g.small` (desired 2; min 1, max 4) + 2 × 16 GB root | 35.03 |
| Load balancer | ALB (budget model figure) | 23.09 |
| Egress | 125 GB to users (budget model figure) | 19.25 |
| MQTT broker | `t4g.micro` + 12 GB root | 9.14 |
| Bridge + alert checker | `t4g.micro` + 16 GB root (**not in the budget model**) | 9.56 |
| NAT | `fck-nat` `t4g.nano` + 8 GB root | 4.78 |
| Public IPv4 | NAT Elastic IP + 2 ALB addresses, $0.005/h each (**not in the budget model**) | 10.95 |
| CloudWatch | dashboard ($3) + 4 alarms ($0.40) | 3.40 |
| Secrets Manager | 4 secrets (DB, bridge, dashboard, broker TLS cert) | 1.60 |
| **Total** | | **≈ 152.25** |

That is about **$14 over** the $137.39 pilot budget. The extra comes from the separate bridge/alert server and the public IPv4 addresses the budget left out (EBS snapshots, ECR storage and logs add well under $1 more).

**What we chose:** keep the stack as built and update the budget, rather than cut it before the demo. The bridge needs its own server: putting it on the broker would make one machine a single point of failure for both receiving and storing readings, which is what the half-budget analysis in decision 12 refused to do. If the AMA wants to stay at $137, the cheapest cut is `api_desired_capacity = 1` (−$17.52, about $134 a month): the group still scales to 4 under load, at the cost of one server between bursts and a slower first reaction (see #4 and #6). The budget model and the architecture document now carry the deployed figure.

The stack only costs this while it runs: it was destroyed on 1 Dec 2026 and is re-applied for the demo (#49).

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
   terraform apply \
     -target=module.ecr \
     -target=aws_secretsmanager_secret.db_password \
     -target=aws_secretsmanager_secret.mqtt_bridge_password \
     -target=aws_secretsmanager_secret.mqtt_dashboard_password \
     -target=aws_secretsmanager_secret.mqtt_tls_cert

   # Populate secrets (replace with strong generated passwords; never commit)
   aws secretsmanager put-secret-value --region af-south-1 --secret-id smartcity-dev-db-password --secret-string '<strong-db-password>'
   aws secretsmanager put-secret-value --region af-south-1 --secret-id smartcity-dev-mqtt-bridge-password --secret-string '<strong-mqtt-bridge-password>'
   aws secretsmanager put-secret-value --region af-south-1 --secret-id smartcity-dev-mqtt-dashboard-password --secret-string '<strong-mqtt-dashboard-password>'

   # Optional (#91): populate broker TLS cert/key JSON before setting mqtt_tls_enabled = true
   # aws secretsmanager put-secret-value --region af-south-1 --secret-id smartcity-dev-mqtt-tls-cert \
   #   --secret-string "$(jq -n --rawfile fc fullchain.pem --rawfile pk privkey.pem '{fullchain_pem:$fc,privkey_pem:$pk}')"

   # Build and push a pinned arm64 image from repo root (never 'latest'; #92)
   TAG=$(git rev-parse --short HEAD)
   REPO=$(terraform output -raw ecr_repository_url)
   aws ecr get-login-password --region af-south-1 | docker login --username AWS --password-stdin "$REPO"
   docker buildx build --platform linux/arm64 -t "${REPO}:${TAG}" --push ../..
   ```
4. **Apply the full stack with the pinned tag (or digest):**
   ```bash
   terraform apply -var="image_tag=${TAG}"
   ```
5. **Confirm & verify:**
   - Click the SNS confirmation link in your email so `#5` alerts deliver.
   - Check the API: `curl "http://$(terraform output -raw alb_dns_name)/alerts"` (expect `[]` with HTTP 200).
   - Add per-device MQTT credentials/ACLs on the broker via SSM (`aws ssm start-session --target $(terraform output -raw broker_instance_id)`) using `ingest/devices.py`.
6. **Tear down when done (`#49`):**
   ```bash
   terraform destroy
   ```

## Dashboard (#35)

The AMA dashboard (`web/`, #23) is static files in a private S3 bucket behind CloudFront (`web.tf`, decision 35). It is at `https://dashboard-sc.agroconnect.space` when `dashboard_hostname` is set in `terraform.tfvars`. The certificate is in us-east-1 (CloudFront only takes those) and DNS is at Hostinger, so apply in two steps:

1. `terraform apply -target=aws_acm_certificate.web`, then add the CNAMEs from `terraform output dashboard_dns_records` at Hostinger.
2. `terraform apply`. The validation waits until the certificate is issued.

With `dashboard_hostname` empty, the dashboard is on its `*.cloudfront.net` URL and no DNS is needed. Then build and upload from the repo root:

```bash
export AWS_PROFILE=ashesi-dev AWS_REGION=af-south-1
cd web
export VITE_API_URL=https://api-sc.agroconnect.space VITE_MQTT_URL=wss://api-sc.agroconnect.space/mqtt VITE_MQTT_USERNAME=dashboard
export VITE_MQTT_PASSWORD="$(aws secretsmanager get-secret-value --secret-id smartcity-dev-mqtt-dashboard-password --query SecretString --output text)"
npm ci && npm test && npm run build
aws s3 sync dist "s3://$(terraform -chdir=../infra/aws output -raw web_bucket)" --delete
aws cloudfront create-invalidation --distribution-id <id from the console or state> --paths '/*'
```

The dashboard password ends up in the browser code. That is by design (web/README.md): the `dashboard` broker login can only read. The URL is `terraform output dashboard_url`.

## Citizen app (#24)

The residents' PWA (`mobile/`) is hosted the same way as the dashboard, in `app.tf`: its own private S3 bucket and CloudFront distribution, at `https://app-sc.agroconnect.space` when `app_hostname` is set. Same two-step apply: `terraform apply -target=aws_acm_certificate.app`, add the CNAMEs from `terraform output app_dns_records` at Hostinger, then apply the rest. Build and upload from the repo root:

```bash
export AWS_PROFILE=ashesi-dev
cd mobile
npm ci && npm test && VITE_API_URL=https://api-sc.agroconnect.space npm run build
B="s3://$(terraform -chdir=../infra/aws output -raw app_bucket)"
aws s3 sync dist "$B" --delete --exclude index.html --exclude sw.js --exclude manifest.webmanifest
for f in index.html sw.js manifest.webmanifest; do aws s3 cp "dist/$f" "$B/$f" --cache-control no-cache; done
aws cloudfront create-invalidation --distribution-id <id from the console or state> --paths '/*'
```

`index.html`, `sw.js` and the manifest go up with `no-cache`, so phones pick up a new version on their next visit; the hashed files in `assets/` cache normally. The app needs no secret: it reads the public API, and the API accepts any origin.

## Known pilot shortcuts (documented honestly)
- Single-AZ TimescaleDB, single Mosquitto instance, and single `fck-nat` instance (each is a single point of failure to keep pilot spend inside student/AMA budget).
- MQTT port `8883` stays closed in the security group by default (`mqtt_tls_enabled = false`) until a real certificate JSON is stored in `smartcity-dev-mqtt-tls-cert` and `mqtt_tls_enabled = true` is set (`#91`).
- Dashboard WebSockets (`9001`) are exposed only as `wss://<api_hostname>/mqtt` on the ALB HTTPS `:443` listener once `api_hostname` is set and ACM DNS validation completes (`#91`, `#35`); plain HTTP `:80` never proxies `/mqtt`.
