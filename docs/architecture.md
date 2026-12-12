# Final architecture: AgroConnect, HealthConnect, SmartCity Accra

Lab 14 Part C (#47). This document brings together the three systems Group 3 (Highlanders) built in ICS 534 in 2026. For each system it covers the final architecture, what it actually runs on, and what it doesn't do. It ends with the integration design and what we learned.

**State as of 9 Dec 2026.**
- AgroConnect and HealthConnect are finished. Their sections describe what was deployed.
- SmartCity is live on AWS since 5 Dec. Its section marks each part as live, merged, or still in review.
- The integration design (#46) isn't written yet.

## The three systems at a glance

| | AgroConnect (Prosit 1) | HealthConnect (Prosit 2) | SmartCity Accra (Prosit 3) |
| --- | --- | --- | --- |
| Serves | Extension agents and smallholder farmers in northern Ghana | Community health volunteers, patients, clinicians, pharmacists, GHS officials: 8 roles | AMA officials and Accra residents |
| Hard part | Offline field work, subsidy-window bursts (≈50 → 500 req/s) | Health records under Act 843, video visits, audit | Continuous sensor streams, forecasts, early warning |
| Client | Offline-first PWA (React 19, IndexedDB) | Offline-first PWA, encrypted IndexedDB | AMA web dashboard (in review, #75) and citizen PWA (#24) |
| Back end | One Node/Express API on EC2 Auto Scaling (1–3) behind an ALB | One Node/Express API on EC2 Auto Scaling (2–4) behind an ALB, plus SNS → SQS → Lambda | MQTT broker → bridge → TimescaleDB; Python API on EC2 Auto Scaling (1–4) behind an ALB; forecast model |
| Data | RDS PostgreSQL 16, single-AZ | RDS PostgreSQL 16, single-AZ, audit triggers | TimescaleDB on EC2 (RDS lacks the extension), single-AZ, hourly rollups |
| Region | AWS `af-south-1` (Cape Town), PWA via Amplify in `eu-west-1` | AWS `af-south-1`, PWA via CloudFront | AWS `af-south-1` |
| Repo | [cc-group-3-prosit-1](https://github.com/ASU-MICS-2028/cc-group-3-prosit-1) | [cc-group-3-prosit-2](https://github.com/ASU-MICS-2028/cc-group-3-prosit-2) | this repo |

The same shape carries through all three: one API rather than microservices, PostgreSQL, a VPC with three tiers across two availability zones in `af-south-1`, Terraform, and GitHub Actions. Each prosit added one thing:
- HealthConnect added events and audit.
- SmartCity adds a streaming ingest path and ML.

## 1. AgroConnect (Prosit 1)

![AgroConnect architecture v3, as deployed](https://raw.githubusercontent.com/ASU-MICS-2028/cc-group-3-prosit-1/main/docs/assets/architecture-v3.png)

*Source: `docs/assets/architecture-v3.drawio` in the Prosit 1 repo.*

**Purpose.** Farmer registration, parcel mapping and photo proof of visits, for agents working where there is often no signal. It has to cope with bursts during subsidy windows on low-end Android phones.

**As deployed.**
- **Client:**
  - An offline-first PWA built with React 19, Vite and Dexie (IndexedDB).
  - Each record gets its id (a UUID) on the phone, so retrying a sync can't create duplicates.
  - Photos are compressed to under 100 KB.
  - Background Sync and Web Locks keep the sync queue safe. On iOS, syncing happens only while the app is open.
  - Hosted on Amplify in `eu-west-1`, because Amplify isn't offered in `af-south-1`.
- **API:** one Node 24 / Express 5 / TypeScript service in Docker, on EC2 `t3.micro`.
  - An Auto Scaling group (min 1, desired 1, max 3) scales on ALB request count: 500 requests per minute per server, not CPU.
  - It sits behind an ALB with HTTPS (TLS 1.2 and 1.3), across two availability zones.
- **Data:** RDS PostgreSQL 16 `db.t4g.micro`, encrypted with KMS, with 7-day backups, in a single availability zone. The database's `client_id UNIQUE` constraint makes repeated syncs harmless.
- **Network:** VPC `10.20.0.0/16` with public, private-app and private-data subnets in each zone. The data subnets have no route to the internet. Outbound traffic goes through one fck-nat `t4g.nano`, about $3 a month against $32 for a managed NAT gateway.
- **Security:**
  - Security groups only allow ALB → app → database.
  - Servers are reached through SSM, with no SSH.
  - Secrets are kept in Secrets Manager.
  - PINs and passwords are hashed with scrypt.
  - Database triggers keep an audit trail.
- **Delivery:** 11 Terraform modules with remote state in S3. GitHub Actions uses OIDC to push images to ECR and roll the servers over (instance refresh).

**Not built, or known gaps.**
- **Single points of failure:** the single NAT instance and the single-AZ database.
- **No fast rollback,** because images are tagged `:latest`.
- **Payments simulated:** votex365 runs in test mode.
- **USSD built but off:** it waits on the SMS provider assigning a code.
- **No privacy workflow:** there is no retention or deletion process, and no registration with the Data Protection Commission.

## 2. HealthConnect (Prosit 2)

![HealthConnect AWS architecture, as deployed November 2026](https://raw.githubusercontent.com/ASU-MICS-2028/cc-group-3-prosit-2/main/docs/architecture-healthconnect.png)

*Source: `docs/architecture-healthconnect.drawio` in the Prosit 2 repo. A version with the delivery pipeline is `evidence/lab9/architecture-consolidated.html`.*

**Purpose.** One installable PWA for eight roles. Volunteers register patients and record consent and vitals while offline. It also covers video visits, referrals and emergencies, prescriptions with fraud flags, and outbreak surveillance. All of its data is synthetic.

**As deployed.**
- **Client:**
  - A React 19 PWA served from a private S3 bucket through CloudFront.
  - Data on the phone is kept in IndexedDB, encrypted with a key that the user's passphrase unlocks. A PIN or fingerprint only unlocks the screen.
- **API:** one `patient-record-service` (Node/Express 5, with a module per feature), on EC2 `t3.micro`.
  - An Auto Scaling group of 2 to 4 servers scales on ALB request count.
  - Sign-in uses a scrypt-hashed password, a 1-hour JWT and a single-use refresh token. Five wrong passwords lock the account for 15 minutes.
- **Events:**
  - An SNS topic (`appointment-events`) sends each appointment event to two SQS queues, one for reminders and one for specialist notifications.
  - Each queue has a dead-letter queue and its own Python Lambda.
  - A DynamoDB table stops the same reminder being sent twice, because events can arrive more than once.
- **Video:** WebRTC through one signalling server (`call-hc`), using a public STUN server and no TURN relay.
- **Data:**
  - RDS PostgreSQL 16 in a single availability zone, with `force_ssl` and 7-day backups.
  - Consent is enforced in the database for each purpose the data is used for. Records are corrected, never deleted.
  - Triggers write an audit trail that can't be edited and an access log that includes denied reads.
- **Network:** the same three-tier VPC (`10.30.0.0/16`) with one fck-nat.
- **Delivery:** GitHub Actions uses OIDC.
  - Each run includes gitleaks, Trivy and CodeQL.
  - The image SHA is pinned in SSM, the servers are rolled over and smoke-tested.
  - `terraform apply` stays manual.
- **Compliance stance:** Ghana's Act 843 is the law we follow. HIPAA's Security Rule is used only as a checklist of safeguards; we never claimed HIPAA compliance.

**Measured.**
- **Target:** 99.7% uptime.
- **Load test (1,000 users sending 50,000 records):**
  - 68.9% of records were stored, with 0 load balancer errors.
  - The Auto Scaling group went from 2 to 4 servers.
  - The limit was the connection pool (10 per server), not CPU.
- **Restore:** a database snapshot was restored in about 10.7 minutes.

**Not built, or known gaps.**
- **Single points of failure:** the single-AZ database, the single NAT instance and the single call server.
- **Video:** there is no TURN relay, so calls fail on networks that block direct connections.
- **Media:** photo uploads were never wired to S3.
- **Integrations simulated:** NHIS, GMDC, FHIR, DHIS2 and WHO exports, and payments.
- **Untested or missing:** there is no WAF, and point-in-time restore was never tested.
- **Encryption key:** the live database still uses the AWS-managed key, not our own.

## 3. SmartCity Accra (Prosit 3)

**Purpose.** Help the AMA (Accra Metropolitan Assembly) act before problems happen. It forecasts PM2.5 up to 48 hours ahead, predicts when bins will be full and plans the collection route, and warns when drains are about to flood. It shows all of this to officials and residents, and publishes the non-sensitive figures as open data.

We went deep on three sensor domains rather than thin on all of the brief. What we left out, and why, is in [decision 54](../decisions/54-not-built.md).

### As deployed on AWS (live since 5 Dec 2026)

Drawn from the Terraform in [`infra/aws/`](../infra/aws/README.md) and the live checks in [`evidence/lab12/28-aws-ingest-deploy.txt`](../evidence/lab12/28-aws-ingest-deploy.txt) and [`91-aws-live-wss.txt`](../evidence/lab12/91-aws-live-wss.txt). Dashed boxes are built and in review, not yet live.

```mermaid
flowchart LR
  subgraph Field["Sources"]
    SIM["Simulator<br/>11 devices, 5 neighbourhoods"]
    OAQ["OpenAQ feeder<br/>real PM2.5, Madina"]
  end
  subgraph VPC["VPC 10.40.0.0/16, af-south-1, 2 AZs"]
    subgraph Public["Public subnets"]
      ALB["ALB, HTTPS (ACM)<br/>api-sc.agroconnect.space<br/>/mqtt → wss"]
      NAT["fck-nat t4g.nano<br/>outbound only"]
    end
    subgraph App["Private app subnets"]
      MQ["Mosquitto t4g.micro<br/>1883 in VPC · 8883 TLS (Let's Encrypt)<br/>9001 WebSockets, ALB only<br/>per-device login + ACL"]
      BR["Bridge + alert checker<br/>t4g.micro, spool on disk"]
      API["API Auto Scaling group<br/>t4g.small × 1–4<br/>scales on requests per target"]
    end
    subgraph Data["Private data subnet (NACL: 5432 from app only)"]
      DB[("TimescaleDB t4g.medium<br/>raw 90 days · hourly rollups kept<br/>daily EBS snapshots")]
    end
  end
  SIM -- "MQTT, QoS 1, one login per device" --> MQ
  OAQ -- MQTT --> MQ
  MQ --> BR --> DB
  API <--> DB
  ALB --> API
  ALB -- "wss, read-only login" --> MQ
  ALB --> WEB["AMA dashboard (#75)"]:::review
  ALB --> APP["Citizen app PWA (#24)"]
  ALB --> OPEN["/open-data + public page (#110)"]:::review
  CW["CloudWatch golden signals<br/>5xx > 5% → SNS email"] -.-> ALB
  classDef review stroke-dasharray: 5 5
```

**Monthly cost** as built: **about $152**, against the $137.39 pilot budget. The extra $14 is the separate bridge server and the public IPv4 addresses the budget left out. We kept both rather than make one server a single point of failure for receiving and storing readings ([`infra/aws/README.md`](../infra/aws/README.md#cost-vs-the-budget-decision-12)). The stack runs only when used ([decision 49](../decisions/49-teardown-schedule.md)): it was destroyed on 1 Dec, re-applied for the demo on 5 Dec, and is torn down on Sat 19 Dec, after the final presentation.

**Region:** [decision 13](../decisions/13-region-choice-carbon.md) keeps it in `af-south-1`. That costs more and emits about twice the CO₂ of `us-east-1` (14.5 kg a month against 7.0). In return it halves latency, which matters for flood warnings, and keeps the data in Africa.

### What each part does, and what we measured

| Part | What it does | Measured | Status |
| --- | --- | --- | --- |
| Simulator and OpenAQ feeder ([`sensors/`](../sensors/README.md)) | 5 PM2.5 monitors, 4 bin sensors, 2 drain gauges; real PM2.5 from OpenAQ station 3025587 (Madina) through the same pipeline | 13 months of real Madina history backfilled: 19,388 readings ([`30-backfill-run.txt`](../evidence/lab13/30-backfill-run.txt)) | Live |
| Broker and credentials ([`ingest/`](../ingest/README.md)) | Mosquitto with a password and topic ACL per device; TLS on 8883; dashboard over `wss://` with a read-only login ([decision 80](../decisions/80-dashboard-mqtt-websockets.md)) | Revoked device cut off at once, others unaffected; on AWS, a wrong password is refused and the dashboard login can't publish ([`91-aws-live-wss.txt`](../evidence/lab12/91-aws-live-wss.txt)) | Live |
| Bridge | Checks each reading against the contract, spools to disk, writes in batches | Database stopped mid-run: 289 published, 289 stored | Live |
| Storage ([`db/`](../db/README.md)) | One hypertable per domain, hourly rollups as continuous aggregates, raw deleted after 90 days, rollups kept | A 100-day-old reading is dropped while its hourly row stays ([`22-storage-run.txt`](../evidence/lab12/22-storage-run.txt)) | Live |
| API ([`api/`](../api/README.md)) | Every path in [`contracts/api.openapi.yaml`](../contracts/api.openapi.yaml), behind an ALB, Auto Scaling 1–4 | k6 ramp to 100 users: 23,712 requests, 0 errors, p95 903 ms; scaled 2 → 4 on request count while API CPU stayed under 28% ([`6-loadtest-report.md`](../evidence/lab10/6-loadtest-report.md)) | Live |
| Flood alerts (`api/alerts.py`) | Warning at 60 cm, clearing under 50 cm; rising-fast alert at 15 cm in 15 min | 24 h simulated: the rising-fast alert came 7–23 min before the warning. The what-if replay kept 60 cm ([report](what-if-test-report.md)). | Live |
| PM2.5 forecast ([`ml/`](../ml/README.md)) | Gradient-boosted model 1–48 h ahead, registered in MLflow, served by `/predictions/pm25` with the naive baseline as fallback | Error 7.2 µg/m³ on unseen months, against 9.6 for the best naive forecast and 10.8 for what the API served before ([`30-train-run.txt`](../evidence/lab13/30-train-run.txt)) | Merged; live at the next redeploy |
| Drift log | Every forecast served is scored against what was measured later | | In review (#111) |
| Bin fill and routes | When each bin reaches 90%, which neighbourhoods need a pickup this shift, shortest round trip from the depot | | In review (#112) |
| AMA dashboard (`web/`) | Live readings over `wss://`, polling when the socket drops, worst sensor first, charts per domain | | In review (#75) |
| Citizen app (`mobile/`) | PWA with live readings ([decision 24](../decisions/24-mobile-stack.md)); reporting and alert flags next | | Shell merged (#90); reports #94, flags #95/#97 in review |
| Open data | Completed hours per neighbourhood, thin hours hidden, CC BY 4.0, public page (decision 42, in #107) | | In review (#107, #109, #110) |
| Monitoring (`infra/aws/modules/observability`) | CloudWatch dashboard of the four golden signals; SNS email when 5xx exceed 5% for 5 min | Alarm created and moved to OK on 30 Nov ([`5-error-rate-alarm-history.txt`](../evidence/lab10/5-error-rate-alarm-history.txt)); email test still to do (#93) | Live |

**Contracts first.** Every part is built against [`contracts/`](../contracts/README.md): the reading schema, MQTT topics, the API and the storage layout. Each person could build with fake data without waiting for the others. This is also what let work change hands late: the storage, the forecast and open data moved from one owner to another in December without anyone waiting for anyone else.

**Privacy:** [`privacy.md`](privacy.md). The sensors measure air, bins and drains, not people. Citizen reports and alert flags are the only personal data, and only AMA staff can read them.

**Not built, or known gaps.**
- **Single points of failure, again:** one TimescaleDB server in one availability zone, one broker and one NAT instance. They're backed by daily snapshots, not a standby.
- **The API opens one database connection per request.** The load test pointed at the database, not the API, as the limit (DB CPU up to 98% while API CPU stayed under 28%). A connection pool is the first fix.
- **Scaling is slow for short bursts.** New servers came about 6 minutes after load started, after a 4.5-minute test had ended.
- **One forecast model for every station.** It was trained only on Madina, with no weather inputs.
- **The live site lags `main`** until Eugene redeploys. Today it serves the naive forecast.
- **Reports may need to stay in Ghana,** or be cleared with the Data Protection Commission, before going live.

## 4. Integration design (Lab 14 Part B)

*Waiting for #46 (Elise).* That one page links two of the prosits, with a data flow, the event or API that carries it, and one data-sovereignty or consent issue. It will be linked here when it lands.

## 5. Lessons learned

These are the honest ones, including where we repeated a mistake.

1. **The same single points of failure, twice.** AgroConnect and HealthConnect both shipped with a single-AZ database and a single NAT instance. Both times we documented it as a known shortcut to save money, and neither time did we fix it. Writing a shortcut down isn't the same as having a plan to remove it.
2. **The first limit wasn't CPU, twice.** HealthConnect's load test ran out of database connections (10 per server) while CPU was low. SmartCity's load test (#6) showed the same pattern: API CPU stayed under 28% while the database reached 98%, because the API opens a new connection for every request. We knew this from Prosit 2 and still shipped without a connection pool. Scaling on request count saved the test, not the design.
3. **Deploying was a bottleneck every time.** Each prosit had one person who could apply AWS changes. SmartCity reached AWS on 30 Nov for the load test, was destroyed on 1 Dec to save money, and came back on 5 Dec for the demo. The planned multi-cloud test had to become a replay (Part A). Contracts let people build in parallel, but deployment still waited on one person, and the live site lags `main` between redeploys.
4. **Diagrams drift.** HealthConnect had to redraw its diagram on 9 Nov to match what was really running. So SmartCity's AWS diagram was drawn only after the stack was live, from the Terraform and the live checks, and it marks what is still in review instead of drawing it as if it were running.
5. **Breadth cost us depth.** Prosits 1 and 2 tried to cover the whole brief, so several features ended up simulated or in sandbox mode (payments, NHIS, USSD). In Prosit 3 we chose three domains and said, item by item, what we're leaving out (decision 54). That made it possible to measure each part properly.
6. **Testing what happens when things fail paid off.** Tests that break something on purpose and count the result told us more than the happy path. These include:
   - stopping the database while data is being written (289 of 289 readings kept)
   - revoking a device during a run
   - HealthConnect's restore test (10.7 min)
   - the what-if replay

   They also gave the reports real numbers.
7. **Region choice is a trade-off, every time.** All three systems use `af-south-1` for latency and to keep data in Africa. It costs more and emits more, and the data still leaves Ghana. That is the remaining compliance question under Act 843 in all three.
8. **CI from the first day.** AgroConnect added CI/CD late, and a merge didn't update AWS. HealthConnect added OIDC deploys and security scans. SmartCity had required checks (notes, change file, links, unit, contracts) from its first week. Those checks caught process mistakes early, but they don't deploy anything yet.
9. **Real data corrected our assumptions.** The simulator's PM2.5 ran at more than twice the real Madina average (53–67 against 24.5 µg/m³). We had also assumed OpenAQ stations report once an hour, but Madina reports about three times an hour, which would have broken the open-data rule's cutoff (#107). Training the forecast on 13 months of real readings, not simulated ones, is what made its result worth reporting.
10. **Check a good result against a harder baseline.** The first model run beat the API's forecast by 33%. Adding a fairer naive forecast, the last 24-hour average, cut the honest gain to 25%. Every model result should be compared with the strongest simple method, not the one already in production.
