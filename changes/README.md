# Changes

Every PR adds one change file, `changes/<issue-number>-<slug>.md` (e.g. `6-l10-loadtest.md`), from [`TEMPLATE.md`](./TEMPLATE.md), and fills its issue's line below. Together they are our change log, our record of who was in charge, and our AI-use declaration. A second PR for the same issue uses a different slug and goes on the same line.

**How to add yours:** find the line `<!-- #<your issue number> -->` (it doesn't show on GitHub) and replace it with your entry. Every issue has its own line with a blank line around it, so two PRs never edit the same or neighbouring lines and never conflict. Past #300? Add more slot lines in a small PR labelled `skip-change-file`.

Entry: `- [#<n>](<file>.md) — <what changed> — <in charge>`

- [#1](1-initial-issues-and-plans.md) — Initial issues, labels, milestones and plan stubs — Joseph

- [#2](2-contracts-draft.md) — First draft of the shared contracts — Joseph

- [#3](3-seed-knowledge.md) — Seed knowledge and learnings as one-idea notes — Joseph

- [#4](4-l10-autoscaling.md) — Auto Scaling Group (1–4) with target-tracking policies and live 2→4 scale-out evidence (Lab 10 Part A) — Eugene

- [#5](5-l10-dashboard.md) — CloudWatch Four Golden Signals dashboard and >5% 5xx error-rate alert evidence (Lab 10 Part B) — Eugene

- [#6](6-k6-loadtest.md) — k6 ramp load test (20→100→0 VUs) and live 2→4 ASG scale-out evidence (Lab 10 Part C) — Eugene

- [#7](7-broker-and-tsdb.md) — Decide message broker (Mosquitto on EC2) and time-series DB (TimescaleDB on EC2) — Eugene

<!-- #8 -->

- [#9](9-report-performance.md) — Weekly report: performance optimisations grounded in Lab 10 data (~500 words) — Eugene

- [#10](10-cost-audit.md) — AWS cost audit since Week 1, top 3 drivers, and unused-resource check (Lab 11 Part A) — Eugene

- [#11](11-cost-optimisations.md) — Two AWS cost optimisations with before/after evidence (Lab 11 Part B) — Eugene

- [#12 — Model the Makola pilot and project city-wide costs](12-budget-model.md)

- [#13](13-sustainability.md) — Sustainability estimate and region choice (Lab 11 Part D) — Joseph

<!-- #14 -->

<!-- #15 -->

<!-- #16 -->

- [#17](17-design-system.md) — Design tokens, components and screens for the web dashboard and citizen app — Perfect

- [#18](18-broker-simulator.md) — MQTT broker and three-domain sensor simulator — Joseph

- [#19](19-openaq-feeder.md) — OpenAQ feeder: 24 h of real Madina PM2.5 through the same pipeline — Joseph

- [#20](20-bridge.md) — MQTT bridge with local buffering (Lab 12 Part C) — Joseph

- [#21](21-device-creds.md) — Per-device MQTT credentials and revocation drill (Lab 12 Part E) — Joseph

- [#22](22-storage-rollups.md) — Readings schema in db/, hourly rollups as continuous aggregates, 90-day retention; API reads the rollups — Joseph

- [#23 — AMA dashboard with a live chart that explains itself](23-dashboard-shell.md)

- [#24](24-mobile-shell.md), [hosted on AWS](24-citizen-app-hosting.md) — Citizen app shell with live readings — Perfect

- [#25](25-flood-alerts.md) — Flood alerts: warning line and rising-fast rule behind GET /alerts — Joseph

<!-- #26 -->

- [#27](27-edge-paper-review.md) — Review of "Edge Computing: Vision and Challenges", tied to our pipeline — Perfect

- [#28](28-deploy-ingest.md) — Live AWS ingest tier deployment evidence (broker, bridge, alerts, per-device ACLs) — Eugene

- [#29](29-aws-terraform-stack.md) — SmartCity AWS Terraform stack (VPC, TimescaleDB, ingest, API ASG, CloudWatch golden signals) — Eugene

- [#30](30-pm25-forecast.md) — PM2.5 forecast on 13 months of real Madina data: model beats the best naive baseline by 25%, registered in MLflow — Joseph

- [#31](31-prediction-api.md) — SmartCity API, every contract endpoint, PM2.5 forecast on a naive baseline (Lab 13 Part D) — Joseph

- [#32 — Drift log for the PM2.5 forecast, with a replay of the test period](32-drift-log.md)

- [#33 — Bin fill prediction and the shortest collection round trip](33-waste-routes.md)

- [#34](34-citizen-reports.md) — Residents report problems from the app, offline first — Perfect

- [#35](35-dashboard-on-aws.md) — AMA dashboard live on AWS: private S3 behind CloudFront, HTTPS — Eugene

<!-- #36 -->

<!-- #37 -->

- [#38](38-open-data.md) — /open-data follows the open data rule (completed hours, thin hours dropped, sources) and serves a public page — Joseph

- [#39](39-sdg11-view.md) — Dashboard: SDG 11 view, what our data can and can't show — Joseph

- [#40](40-community-privacy.md) — Privacy and data-ownership note; API log no longer keeps IP addresses — Joseph

- [#41](41-alert-flags-contract.md) — Contract: residents can flag an alert as wrong, officials can read the flags — Perfect
- [#41](41-alert-flags-app.md) — App: why an alert was raised, and flag it as wrong — Perfect
- [#41](41-flags-on-dashboard.md) — Dashboard: officials can read resident flags — Joseph

- [#42 — Rule for what the open data portal may publish](42-open-data-rule.md)

- [#43](43-community-inclusion.md) — Inclusion check; the app now opens offline after one visit — Perfect; [shared-phones wording](43-shared-phones-wording.md)

<!-- #44 -->

- [#45](45-what-if-replay.md) — Lab 14 Part A: what-if replay of the flood warning line — Joseph

- [#46](46-integration-design.md) — Capstone integration: SmartCity air-quality warnings for HealthConnect patients — Joseph (for Elise)

- [#47](47-architecture-doc.md) — Final architecture document, first version (SmartCity AWS and integration design to follow); [SmartCity as deployed](47-architecture-smartcity-live.md); [final state before the presentation](47-architecture-final.md); [draw.io diagrams](47-architecture-diagrams.md), [complete redraw](47-architecture-diagram-complete.md), [GET /reports live](47-diagram-reports-live.md) — Joseph

- [#48](48-presentation.md), [follow-up](48-demo-makola.md), [flags and SDG live](48-flags-sdg-live.md), [human test fixes](48-human-test-fixes.md), [final README](48-final-readme.md), [3D Accra dashboard & GET /reports](48-web-3d-dashboard.md), [MapLibre 3D skyline & polish](48-web-3d-maplibre-polish.md), [human test: reports fixed](48-human-test-reports-fixed.md), [change-file placeholders](48-change-file-placeholders.md), [Elise's checked lines](48-elise-checked-lines.md) — Final presentation outline, demo script, and 3D AMA dashboard — Joseph & Eugene

- [#49](49-decommissioning-plan.md) — Decommissioning plan across Prosits 1–3 with owner, schedule, and billing re-check (Lab 14 Part E) — Eugene

- [#50](50-research-proposal-aiops.md) — Research proposal: can AIOps catch the failures fixed rules miss? — Joseph

<!-- #51 -->

<!-- #52 -->

<!-- #53 -->

- [#54](54-not-built.md) — Decision: what we are not building, and why — Joseph

<!-- #55 -->

- [#56](56-pr-review-rule-and-ci-hygiene.md) — Review open PRs first; CI hygiene — Joseph

<!-- #57 -->

<!-- #58 -->

<!-- #59 -->

- [#60](60-readme-team-progress.md) — README with team cards and live progress — Joseph

<!-- #61 -->

<!-- #62 -->

<!-- #63 -->

<!-- #64 -->

<!-- #65 -->

<!-- #66 -->

<!-- #67 -->

<!-- #68 -->

<!-- #69 -->

<!-- #70 -->

<!-- #71 -->

<!-- #72 -->

- [#73](73-containers.md) — One container image for the API, bridge, alert checker and simulator; broker queue limit raised — Joseph

<!-- #74 -->

<!-- #75 -->

<!-- #76 -->

<!-- #77 -->

<!-- #78 -->

<!-- #79 -->

- [#80](80-dashboard-websockets.md) — Mosquitto WebSocket listener and a read-only dashboard login — Joseph

- [#81](81-season-setting.md) — Shared season setting, GET /settings/season and admin-only PUT — Joseph

<!-- #82 -->

<!-- #83 -->

<!-- #84 -->

<!-- #85 -->

<!-- #86 -->

<!-- #87 -->

<!-- #88 -->

<!-- #89 -->

<!-- #90 -->

- [#91](91-broker-tls-wss.md) — Broker on AWS: repo Mosquitto config, gated TLS 8883, and ALB wss:// on 9001; [live AWS TLS/browser wss:// evidence & user_data fix](91-broker-live-wss.md) — Eugene

- [#92](92-terraform-hardening.md) — Terraform hardening: TimescaleDB in data subnets (with NACL), immutable ECR, and pinned image tag — Eugene

- [#93](93-redeploy-and-alarm-test.md) — Redeploy evidence, live data cleaned, SNS alarm test (fired and emailed, no readings lost) — Eugene

<!-- #94 -->

<!-- #95 -->

- [#96](96-alert-flags-api.md), [admin token on AWS](96-admin-token-on-aws.md) — Alert flags in the API, POST /alerts/{id}/flags and GET /alert-flags — Joseph

<!-- #97 -->

<!-- #98 -->

<!-- #99 -->

<!-- #100 -->

<!-- #101 -->

<!-- #102 -->

<!-- #103 -->

- [#104](104-serve-pm25-model.md) — /predictions/pm25 serves the PM2.5 model, with the naive baseline as fallback — Joseph

<!-- #105 -->

<!-- #106 -->

<!-- #107 -->

- [#108](108-open-data-contract.md) — Contract: /open-data returns completed, well-filled hours with their sources; public page at /open-data — Joseph

<!-- #109 -->

<!-- #110 -->

<!-- #111 -->

<!-- #112 -->

<!-- #113 -->

<!-- #114 -->

- [#115](115-simulator-no-future-readings.md) — Simulator never publishes readings dated in the future — Joseph

<!-- #116 -->

<!-- #117 -->

<!-- #118 -->

<!-- #119 -->

<!-- #120 -->

<!-- #121 -->

- [#122](122-teardown-19-dec.md) — Final teardown moves to Sat 19 Dec; presentation expected 14–16 Dec — Joseph

<!-- #123 -->

<!-- #124 -->

<!-- #125 -->

<!-- #126 -->

<!-- #127 -->

<!-- #128 -->

<!-- #129 -->

<!-- #130 -->

<!-- #131 -->

<!-- #132 -->

<!-- #133 -->

<!-- #134 -->

- [#135](135-reports-auto-refresh.md) — Dashboard picks up new citizen reports without a manual Refresh — Eugene

- [#136](136-citizen-reports-page.md) — Citizen reports get their own dashboard page — Eugene

<!-- #137 -->

<!-- #138 -->

<!-- #139 -->

- [#140](140-dashboard-followups.md) — Bin times follow waste.py, Madina's real position, privacy line, old-forecast note — Joseph

<!-- #141 -->

<!-- #142 -->

<!-- #143 -->

<!-- #144 -->

<!-- #145 -->

<!-- #146 -->

<!-- #147 -->

<!-- #148 -->

<!-- #149 -->

<!-- #150 -->

<!-- #151 -->

<!-- #152 -->

<!-- #153 -->

<!-- #154 -->

<!-- #155 -->

<!-- #156 -->

<!-- #157 -->

<!-- #158 -->

<!-- #159 -->

<!-- #160 -->

<!-- #161 -->

<!-- #162 -->

<!-- #163 -->

<!-- #164 -->

<!-- #165 -->

<!-- #166 -->

<!-- #167 -->

<!-- #168 -->

<!-- #169 -->

<!-- #170 -->

<!-- #171 -->

<!-- #172 -->

<!-- #173 -->

<!-- #174 -->

<!-- #175 -->

<!-- #176 -->

<!-- #177 -->

<!-- #178 -->

<!-- #179 -->

<!-- #180 -->

<!-- #181 -->

<!-- #182 -->

<!-- #183 -->

<!-- #184 -->

<!-- #185 -->

<!-- #186 -->

<!-- #187 -->

<!-- #188 -->

<!-- #189 -->

<!-- #190 -->

<!-- #191 -->

<!-- #192 -->

<!-- #193 -->

<!-- #194 -->

<!-- #195 -->

<!-- #196 -->

<!-- #197 -->

<!-- #198 -->

<!-- #199 -->

<!-- #200 -->

<!-- #201 -->

<!-- #202 -->

<!-- #203 -->

<!-- #204 -->

<!-- #205 -->

<!-- #206 -->

<!-- #207 -->

<!-- #208 -->

<!-- #209 -->

<!-- #210 -->

<!-- #211 -->

<!-- #212 -->

<!-- #213 -->

<!-- #214 -->

<!-- #215 -->

<!-- #216 -->

<!-- #217 -->

<!-- #218 -->

<!-- #219 -->

<!-- #220 -->

<!-- #221 -->

<!-- #222 -->

<!-- #223 -->

<!-- #224 -->

<!-- #225 -->

<!-- #226 -->

<!-- #227 -->

<!-- #228 -->

<!-- #229 -->

<!-- #230 -->

<!-- #231 -->

<!-- #232 -->

<!-- #233 -->

<!-- #234 -->

<!-- #235 -->

<!-- #236 -->

<!-- #237 -->

<!-- #238 -->

<!-- #239 -->

<!-- #240 -->

<!-- #241 -->

<!-- #242 -->

<!-- #243 -->

<!-- #244 -->

<!-- #245 -->

<!-- #246 -->

<!-- #247 -->

<!-- #248 -->

<!-- #249 -->

<!-- #250 -->

<!-- #251 -->

<!-- #252 -->

<!-- #253 -->

<!-- #254 -->

<!-- #255 -->

<!-- #256 -->

<!-- #257 -->

<!-- #258 -->

<!-- #259 -->

<!-- #260 -->

<!-- #261 -->

<!-- #262 -->

<!-- #263 -->

<!-- #264 -->

<!-- #265 -->

<!-- #266 -->

<!-- #267 -->

<!-- #268 -->

<!-- #269 -->

<!-- #270 -->

<!-- #271 -->

<!-- #272 -->

<!-- #273 -->

<!-- #274 -->

<!-- #275 -->

<!-- #276 -->

<!-- #277 -->

<!-- #278 -->

<!-- #279 -->

<!-- #280 -->

<!-- #281 -->

<!-- #282 -->

<!-- #283 -->

<!-- #284 -->

<!-- #285 -->

<!-- #286 -->

<!-- #287 -->

<!-- #288 -->

<!-- #289 -->

<!-- #290 -->

<!-- #291 -->

<!-- #292 -->

<!-- #293 -->

<!-- #294 -->

<!-- #295 -->

<!-- #296 -->

<!-- #297 -->

<!-- #298 -->

<!-- #299 -->

<!-- #300 -->
