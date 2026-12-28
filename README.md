<p align="center">
  <img src="docs/media/accra-pings.gif" width="820" alt="Map of Accra: Makola, Jamestown, Nima, Asylum Down, East Legon and the real Madina station ping, and their readings arc to AWS in Cape Town, about 4,800 km away. 12 sources: 11 simulated and 1 real station.">
</p>

<h1 align="center">What did Accra know before it happened?</h1>

<p align="center">
  <b>SmartCity Accra</b>: sensors, a cloud on AWS and a forecast that warn the Accra Metropolitan Assembly (AMA) before people feel it.<br>
  Group 3 Highlanders · ICS 534 Cloud Computing, Prosit 3 · Ashesi University · December 2026
</p>

<p align="center">
  <a href="https://dashboard-sc.agroconnect.space">Live dashboard</a> ·
  <a href="https://app-sc.agroconnect.space">Citizen app</a> ·
  <a href="#reproduce-it">Reproduce it</a> ·
  <a href="#how-the-pieces-fit-together">How it fits together</a> ·
  <a href="#the-team">The team</a>
</p>

---

## The problem in one paragraph

The AMA decides when to warn a neighbourhood about a rising drain, when to send a truck for a full bin, and when to tell people the air is bad. Today it usually finds out after residents do. SmartCity Accra gives it the warning while there is still time to act: sensors in five neighbourhoods report over MQTT to a platform in AWS Cape Town, which stores every reading, raises alerts, forecasts PM2.5 48 hours ahead and shows it all on a dashboard for officials and an app for residents.

**Status:** finished and presented on 15 December 2026. The AWS stack runs until teardown on Saturday 19 December 2026; the live links stop working after that.

## Why this matters

<p align="center">
  <img src="docs/media/made-up-day.gif" width="520" alt="A 24-hour clock for a made-up day: at 06:00 bad air at Makola, at 14:00 a bin overflows at Jamestown, at 18:00 a drain floods at Asylum Down. Red arcs show the time between each event and the AMA finding out.">
</p>

On 3 June 2015, heavy rain flooded Accra. At Kwame Nkrumah Circle, people sheltering from the storm at the GOIL filling station died when a fire spread across the flood water; [Citi Newsroom](https://citinewsroom.com/2025/06/june-3-disaster-ghana-marks-10-years-since-deadly-flood-and-fire/) puts the toll at 154. **A missed flood warning costs lives; a false one costs trust, so people ignore the next.** That trade-off decided our warning line (see [results](#what-we-tested-on-purpose)).

The day in the animation is made up, built from our real neighbourhoods and sensors.

## At a glance

| | |
| --- | --- |
| **Sources** | 12: 11 simulated sensors (5 air, 4 bins, 2 drains) in Makola, Jamestown, Nima, Asylum Down and East Legon, plus the real [OpenAQ](https://openaq.org) station in Madina |
| **Transport** | MQTT over TLS (port 8883), one login and topic ACL per device, QoS 1 |
| **Cloud** | AWS af-south-1 (Cape Town), all from Terraform: Mosquitto, a bridge, TimescaleDB, an API on 1 to 4 servers behind a load balancer |
| **Alerts** | Flood warning at 60 cm; rising-fast alert at 15 cm in 15 minutes |
| **Forecast** | PM2.5, 1 to 48 h ahead, gradient boosting on 13 months of real Madina readings (19,388) |
| **Headline result** | Forecast error **7.2 µg/m³** against **9.6** for the best simple method: **25% better** ([`30-train-run.txt`](evidence/lab13/30-train-run.txt)) |
| **Most striking check** | In four simulated storms, the first alert came **7 to 23 minutes** before the 60 cm warning ([`25-query-output.txt`](evidence/lab12/25-query-output.txt)) |
| **Apps** | [AMA dashboard](https://dashboard-sc.agroconnect.space) and [citizen app](https://app-sc.agroconnect.space), both on CloudFront; open data under CC BY 4.0 |

## How the pieces fit together

```mermaid
flowchart LR
  SIM["Simulator<br/>11 devices"]:::src --> MQ
  OAQ["OpenAQ feeder<br/>real Madina PM2.5"]:::src --> MQ
  MQ["Mosquitto broker<br/>TLS 8883, ACL per device"] --> BR["Bridge<br/>checks, spools, writes"]
  BR --> DB[("TimescaleDB<br/>raw 90 days, hourly rollups")]
  DB --> AL["Alert checker<br/>60 cm, 15 cm in 15 min"] --> DB
  DB --> API["Python API<br/>1–4 servers"]
  ML["PM2.5 model<br/>pm25-hgb-v2"]:::key --> API
  API --> DASH["AMA dashboard"]:::out
  API --> APP["Citizen app"]:::out
  API --> OPEN["Open data<br/>CC BY 4.0"]:::out
  MQ -- "wss, read-only" --> DASH
  classDef default fill:#1B2140,stroke:#2E3660,color:#EEF1F7
  classDef src fill:#12162B,stroke:#9AA3B5,color:#EEF1F7
  classDef key fill:#12162B,stroke:#C5F25A,color:#C5F25A
  classDef out fill:#12162B,stroke:#C5F25A,color:#EEF1F7
```

<p align="center">
  <img src="docs/media/one-reading.gif" width="820" alt="One reading from aq-makola-001 lights up four stages in turn: sense (12 sources), communicate (MQTT over TLS), compute (cloud on AWS), control (to people: officials, crews, residents).">
  <img src="docs/media/on-aws.gif" width="820" alt="One reading travels through the AWS VPC in Cape Town: sensors, the NAT instance on port 8883, the Mosquitto broker, the bridge, TimescaleDB in the data subnet, the Python API, the load balancer, and out to people over wss.">
</p>

Every reading follows the shared formats in [`contracts/`](contracts/README.md), so each part was built against fake data first and nobody waited for anybody. The full AWS diagram, with subnets, ports and security controls, is in [`docs/architecture.md`](docs/architecture.md) (drawn from [`architecture-smartcity.drawio`](docs/architecture-smartcity.drawio)). Results are saved as text in [`evidence/`](evidence/README.md), next to the script that produced each one, so any number here can be re-run.

## How the team split the work

```mermaid
flowchart LR
  subgraph J["Joseph · PM, sensors, ingest, API, forecast"]
    J1["#18 broker + simulator<br/>#19 OpenAQ · #20 bridge<br/>#21 device logins · #22 storage"]
    J2["#25 flood alerts · #45 what-if<br/>#30 forecast · #31 prediction API<br/>#38 open data · #96 alert flags"]
    J3["#73 containers · #80 live feed<br/>#47 architecture · #48 presentation"]
  end
  subgraph E["Eugene · cloud, DevOps"]
    E1["#4 auto scaling · #5 golden signals<br/>#6 load test · #10 #11 cost"]
    E2["#28 #29 #35 deploy to AWS<br/>#91 TLS · #92 hardening · #93 alarms<br/>#49 teardown plan"]
  end
  subgraph L["Elise · data, dashboard"]
    L1["#23 dashboard · #32 drift log<br/>#33 bin routes · #12 budget<br/>#42 open-data rule · #46 integration"]
  end
  subgraph P["Perfect · design, citizen app"]
    P1["#17 design system · #24 app<br/>#34 reports · #41 question an alert<br/>#43 inclusion"]
  end
  J3 -- "container image" --> E2
  J2 -- "API + contracts" --> L1
  J2 -- "flags endpoint" --> P1
  L1 -- "dashboard build" --> E2
  P1 -- "app build" --> E2
  classDef default fill:#1B2140,stroke:#2E3660,color:#EEF1F7
  style J stroke:#C5F25A,fill:#12162B,color:#C5F25A
  style E stroke:#FF6B5E,fill:#12162B,color:#FF6B5E
  style L stroke:#9AA3B5,fill:#12162B,color:#EEF1F7
  style P stroke:#7FB7FF,fill:#12162B,color:#7FB7FF
```

Owners were chosen by lane in the first week ([`plans/README.md`](plans/README.md) lists every issue with its owner and state). Each pull request adds one change file saying who was in charge and what AI did ([`changes/README.md`](changes/README.md)), and needs one approval from someone other than its author. Handovers are written in the change files and plans: for example, the SDG 11 view (#39) was Elise's issue, built by Joseph.

## The team

<table>
  <tr>
    <td align="center" width="25%" valign="top">
      <a href="https://github.com/josetseph"><img src="https://github.com/josetseph.png?size=120" width="96" alt="Joseph Etse"><br><b>Joseph Etse</b></a><br>
      <sub>PM · sensors, ingest, API, forecast</sub><br><br>
      <sub>Ran the plan and the process. Built the simulator, the OpenAQ feeder, the broker and bridge, the API, the flood alerts, the PM2.5 forecast and open data, and wrote the architecture document.</sub><br>
      <sub><a href="https://github.com/ASU-MICS-2028/cc-group-3-prosit-3/pulls?q=is%3Apr+author%3Ajosetseph">Pull requests</a></sub>
    </td>
    <td align="center" width="25%" valign="top">
      <a href="https://github.com/eugene-sew"><img src="https://github.com/eugene-sew.png?size=120" width="96" alt="Eugene Sewor"><br><b>Eugene Sewor</b></a><br>
      <sub>Cloud · DevOps</sub><br><br>
      <sub>Built the whole AWS stack in Terraform and was the only one who applied it. Auto scaling, golden-signal monitoring and alarms, the load test, cost work, hosting for both apps, the teardown plan.</sub><br>
      <sub><a href="https://github.com/ASU-MICS-2028/cc-group-3-prosit-3/pulls?q=is%3Apr+author%3Aeugene-sew">Pull requests</a></sub>
    </td>
    <td align="center" width="25%" valign="top">
      <a href="https://github.com/Elise-Oyi"><img src="https://github.com/Elise-Oyi.png?size=120" width="96" alt="Elise Kennedy-Angbo"><br><b>Elise Kennedy-Angbo</b></a><br>
      <sub>Data · AMA dashboard</sub><br><br>
      <sub>Built the AMA dashboard, the forecast drift log and the bin collection routes, worked on the budget model, wrote the open-data rule, and owns the capstone integration design (drafted by Joseph).</sub><br>
      <sub><a href="https://github.com/ASU-MICS-2028/cc-group-3-prosit-3/pulls?q=is%3Apr+author%3AElise-Oyi">Pull requests</a></sub>
    </td>
    <td align="center" width="25%" valign="top">
      <a href="https://github.com/PeaElorm"><img src="https://github.com/PeaElorm.png?size=120" width="96" alt="Perfect Elorm Avugla"><br><b>Perfect Elorm Avugla</b></a><br>
      <sub>Design · citizen app</sub><br><br>
      <sub>Made the design system and built the citizen app: live readings, reports that wait offline, "why am I seeing this?" on each alert, and the inclusion check.</sub><br>
      <sub><a href="https://github.com/ASU-MICS-2028/cc-group-3-prosit-3/pulls?q=is%3Apr+author%3APeaElorm">Pull requests</a></sub>
    </td>
  </tr>
</table>

## Trust in the data

Eleven of our twelve sources are simulated, so we checked the simulator against the one real station. **Its air ran at more than twice the real Madina average: 53–67 µg/m³ against 24.5.** We only found that by comparing them, so the forecast is trained on real Madina readings, not on simulated ones ([`docs/architecture.md`](docs/architecture.md), lesson 9).

The real sensor has gaps: 66% of hours have data. The open-data feed hides any hour with too few readings, so a gap never looks like clean air.

## Results

<p align="center">
  <img src="docs/media/forecast.gif" width="520" alt="Average error 1 to 48 hours ahead on unseen months, in µg/m³: same hour yesterday 10.8, average of the last 24 hours 9.6, our model 7.2. The 33% gain over yesterday is struck out; against the best simple method the gain is 25%.">
</p>

Tested once, on the latest 20% of time (September to December 2026), which the model never saw. Mean absolute error in µg/m³ ([`ml/README.md`](ml/README.md), [`30-train-run.txt`](evidence/lab13/30-train-run.txt)):

| Horizon | Same hour yesterday | Latest hour | Last 24 h mean | Our model |
| --- | --- | --- | --- | --- |
| 1–24 h | 10.41 | 12.14 | 9.48 | **7.20** |
| 25–48 h | 11.11 | 12.66 | 9.76 | **7.27** |

**What this does not prove.** Our first result looked like a 33% gain, but that was against the weakest baseline; against the best simple method it is 25%, and that is the number we report. The model learnt one station, so we don't know how it does in Makola or Jamestown. The live API serves it as `pm25-hgb-v2`, and the drift log scores each forecast against what was measured later.

## What we tested on purpose

<p align="center">
  <img src="docs/media/storm.gif" width="520" alt="Asylum Down drain in a simulated storm: the rising-fast alert at 05:21 at 51 cm, the 60 cm flood warning at 05:28, 7 minutes earlier. All four storms: 7 min 20 s, 22 min 40 s, 15 min 40 s and 22 min 30 s of notice.">
  <img src="docs/media/outage.gif" width="300" alt="The database is stopped while 11 sensors keep sending; the bridge spools 33 readings to disk and empties the spool when it restarts. 289 readings sent, 289 stored, 0 missing.">
</p>

- **Storms (simulated, 24 hours):** the rising-fast alert came **7 to 23 minutes** before the 60 cm warning in all four storms. A what-if replay tried 50 and 40 cm lines: earlier warnings, but 25 to 45 extra ones for storms that never reached 60 cm. We kept 60 cm ([`what-if-test-report.md`](docs/what-if-test-report.md)).
- **Database stopped mid-run:** 289 readings sent, **289 stored**, none missing; the bridge spooled to disk ([`20-outage-timeline.txt`](evidence/lab12/20-outage-timeline.txt)).
- **Device revoked mid-run:** cut off at once; the other 10 kept reporting ([`21-drill-timeline.txt`](evidence/lab12/21-drill-timeline.txt)).
- **Human test:** Joseph used the dashboard and the app cold, as an official would: 6 problems, 5 fixed ([`48-human-test.md`](evidence/lab14/48-human-test.md)).

<p align="center">
  <img src="docs/media/load-test.gif" width="400" alt="k6 load test from Accra to Cape Town: ramp to 100 virtual users, 23,712 requests, 0 errors, p95 903 ms; the API scaled from 2 to 4 servers at 6:23; highest CPU sample 98% for the database against 28% for the API.">
</p>

- **Load test on the live stack:** 100 virtual users, **23,712 requests, 0 errors**, p95 903 ms. The API scaled from 2 to 4 servers, but the database hit 98% CPU while the API sat at 28%: every request opens a new database connection, so **the first fix is a connection pool** ([`6-loadtest-report.md`](evidence/lab10/6-loadtest-report.md)).

## Who is left out

From the inclusion check ([`docs/43-inclusion-check.md`](docs/43-inclusion-check.md)):

- **Only two places can ever get a flood warning:** Nima and Asylum Down have drain gauges; Jamestown, Makola and East Legon don't, and Old Fadama, an informal settlement with recurring floods, has no sensor at all. The sensor list was made for a simulation, not chosen with residents.
- **The app needs a smartphone, data and English.** Before the check, the app showed a blank screen offline even after a visit, and one button was 32 px wide at 200% text. **Both are fixed**: it now opens offline after one visit, and every target is at least 44 px.
- **Not done:** no test on a real low-end phone or with residents, no SMS warnings, no translations. A wrong machine-translated flood warning is worse than none.

## The artefact

<p align="center">
  <img src="docs/media/demo.gif" width="300" alt="The citizen app: a flooding report waits to send while offline, then shows Sent once back online; then the alerts tab shows 'Water rising fast, Asylum Down: drain level rose 15 cm in 15 minutes, now 39 cm' with 'Why am I seeing this?'.">
</p>

- **[AMA dashboard](https://dashboard-sc.agroconnect.space):** the worst sensor is always at the top, with live readings over secure WebSockets, flood and air alerts, bin levels, the 48-hour forecast, resident flags and an SDG 11 view of what our data can and can't show. A sensor that stops sending is shown as silent, not hidden.
- **[Citizen app](https://app-sc.agroconnect.space):** the same readings in plain words; reports and flags wait offline and send themselves; each alert explains why it fired.
- **[Open data](https://api-sc.agroconnect.space/open-data):** completed hours per neighbourhood under CC BY 4.0.

## Reproduce it

Needs Python 3.12+, Docker and Node. Each folder's README has the details.

```bash
git clone https://github.com/ASU-MICS-2028/cc-group-3-prosit-3 && cd cc-group-3-prosit-3
python3 -m venv .venv && .venv/bin/pip install -r contracts/requirements.txt -r sensors/requirements.txt
.venv/bin/python -m unittest discover contracts/tests && .venv/bin/python -m unittest discover sensors/tests   # a few seconds
```

The local stack (broker, database, bridge, API, alerts), then a simulated day at 600× speed. One-time setup of device logins and `ingest/.env` is in [`ingest/README.md`](ingest/README.md).

```bash
python3 ingest/devices.py init                                     # device logins + ACL (once)
export MQTT_PASSWORD="$(awk -F, '$1=="bridge" {print $2}' ingest/device_credentials.csv)"
docker compose -f ingest/compose.yaml --env-file ingest/.env --profile app up -d --build --wait   # API on 127.0.0.1:8000
.venv/bin/python sensors/simulator.py --host localhost --creds ingest/device_credentials.csv --speed 600 --seed 25
curl -s 'http://127.0.0.1:8000/readings/latest?domain=flood'      # success: fresh readings for both drains
```

With `--seed 25`, a rising-fast alert and a flood warning open at Asylum Down about a minute in (`curl http://127.0.0.1:8000/alerts`).

The forecast ([`ml/README.md`](ml/README.md)) backfills real Madina history into the database, then trains, evaluates and registers the model in MLflow:

```bash
uv venv --python 3.12 ml/.venv && uv pip install --python ml/.venv/bin/python -r ml/requirements.txt
PY=.venv/bin/python bash evidence/lab13/30-backfill-run.sh
bash evidence/lab13/30-train-run.sh        # success: the table in Results, model registered as pm25-hgb-v2
```

The tests behind each result: `bash evidence/lab12/20-outage-run.sh` (database outage), `bash evidence/lab12/21-revocation-drill.sh` (revoked device), `bash evidence/lab12/25-alerts-run.sh` (storms).

## Run the apps

```bash
cd web && npm ci && VITE_API_URL=http://localhost:8000 npm run dev        # AMA dashboard
cd mobile && npm ci && npm run dev:live                                   # citizen app against the local stack
```

Deploying is Terraform in [`infra/aws/`](infra/aws/README.md): `terraform apply` with your own `terraform.tfvars` (copy `example.tfvars`; hostnames and the alarm email go there), then build the two apps and sync them to their buckets as that README shows. Secrets live in AWS Secrets Manager, never in the repo; set the admin token with `aws secretsmanager put-secret-value --secret-id <name>-admin-token`.

## Where things are

| Path | What's in it |
| --- | --- |
| [`contracts/`](contracts/README.md) | Shared formats every part builds against: reading, MQTT topics, API, storage |
| [`sensors/`](sensors/README.md) · [`ingest/`](ingest/README.md) · [`api/`](api/README.md) | Simulator and OpenAQ feeder · broker, bridge, device logins · API and alerts |
| [`db/`](db/README.md) · [`ml/`](ml/README.md) | Time-series schema and rollups · forecast, drift log, bin routes |
| [`web/`](web/README.md) · [`mobile/`](mobile/README.md) · [`design/`](design/README.md) | AMA dashboard · citizen app · design system |
| [`infra/aws/`](infra/aws/README.md) · [`loadtest/`](loadtest/README.md) | Terraform for the live stack · k6 load test |
| [`docs/`](docs/README.md) | [Architecture](docs/architecture.md), [privacy](docs/privacy.md), [inclusion](docs/43-inclusion-check.md), [what-if test](docs/what-if-test-report.md), [teardown plan](docs/49-decommissioning-plan.md) |
| [`evidence/`](evidence/README.md) | Every result as text or a screenshot, with the script that made it |
| [`plans/`](plans/README.md) · [`changes/`](changes/README.md) · [`decisions/`](decisions/README.md) | One plan per issue · one change file per PR · one file per decision |
| [`knowledge/`](knowledge/README.md) · [`learnings/`](learnings/README.md) | What we were taught · what we found out by doing |

How we work, in full: [`CONTRIBUTING.md`](CONTRIBUTING.md). Coding assistants also follow [`AGENTS.md`](AGENTS.md).

## Limits and next steps

- **The first limit was database connections, twice** (in Prosit 2 and here). Next: a connection pool, then a standby database in a second zone.
- **Real sensors.** They plug straight into the same MQTT contract; drain-gauge sites should be chosen with residents and flood records.
- **Weather inputs for the forecast**, and training on more than one station.
- **CI has no security scanner** (Checkov, secret scan) yet. Officials can read citizen reports on the dashboard since 15 Dec (`GET /reports` with the admin token, #138).

Traffic, water pipes, energy and reinforcement learning were left out on purpose: we had no real data to check a simulator against ([`decisions/54-not-built.md`](decisions/54-not-built.md)).

## AI-use declaration

We used AI coding assistants, such as Claude Code, to draft code, documents, tests and this README. Every pull request's change file says which parts AI produced and what the person in charge checked ([`changes/`](changes/README.md)). Our rules for assistants ([`AGENTS.md`](AGENTS.md)) forbid pasting secrets, passwords or personal data, and inventing measurements: every number in this repo comes from a run saved in [`evidence/`](evidence/README.md). Each of us reviewed our own parts and answers for them.

The repo is public. Never commit secrets, real personal data or course handouts.
