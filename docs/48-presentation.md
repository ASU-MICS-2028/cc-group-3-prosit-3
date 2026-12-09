# Final presentation and demo (Fri 11 Dec 2026)

Issue #48. Presenter: Joseph. The talk runs **about 14 minutes**, within the 10–15 minute slot, and leaves room for questions. The audience is lecturers and classmates, who may or may not be technical. Every slide starts with what it means for the city, and then shows how we did it.

Every number below comes from a file in this repo, linked in the notes. Items marked **[check]** depend on PRs that are still open. Check each one on 10 Dec; if it hasn't merged, use the fallback line.

## Part 1: Slide outline

| # | Slide | Time | Running total |
| --- | --- | --- | --- |
| 1 | SmartCity Accra | 0:30 | 0:30 |
| 2 | The problem: the AMA finds out too late | 1:00 | 1:30 |
| 3 | What we built, in one picture | 1:00 | 2:30 |
| 4 | How it runs on AWS | 1:30 | 4:00 |
| 5 | Contracts first: how four people built in parallel | 0:45 | 4:45 |
| 6 | Does it survive failure? | 1:15 | 6:00 |
| 7 | Does it scale, and what does it cost? | 1:15 | 7:15 |
| 8 | Is the forecast any good? | 1:15 | 8:30 |
| 9 | People, privacy and open data | 1:00 | 9:30 |
| 10 | Live demo | 3:00 | 12:30 |
| 11 | What three prosits taught us | 1:00 | 13:30 |
| 12 | What's next, and teardown | 0:30 | 14:00 |

### 1. SmartCity Accra (0:30)
- **On the slide:** the title, "An IoT and machine-learning platform for the Accra Metropolitan Assembly", the four names, and ICS 534 Group 3 Highlanders.
- **Say:** "Sensors report on the city. Our platform stores the readings, forecasts what comes next, warns people, and shows it all to AMA officials and residents."

### 2. The problem: the AMA finds out too late (1:00)
- **On the slide:** three pictures:
  - a blocked drain (floods)
  - haze over a road (air)
  - an overflowing bin (waste)
- **Say:**
  - Today the AMA learns about a flooded drain, an overflowing bin or a bad-air day after residents are already affected.
  - The goal is to act *before*: a warning while the water is still rising, a pickup before the bin is full, and a forecast of tomorrow's air.
- **For non-technical listeners:** this is the only slide they need to remember, so say it plainly.

### 3. What we built, in one picture (1:00)
- **On the slide:** a simple left-to-right flow:
  - sensors
  - the cloud: store, check, forecast
  - three outputs: officials' dashboard, residents' app, and public open data
- **Say:**
  - We chose three domains and went deep, instead of covering the whole brief thinly. Decision 54 lists what we left out and why.
  - There are 11 simulated sensors: 5 for air, 4 bins and 2 drains. There is also one real air-quality station, OpenAQ Madina, whose readings go through the same pipeline.
- **Source:** [`decisions/54-not-built.md`](../decisions/54-not-built.md) and [`sensors/README.md`](../sensors/README.md).

### 4. How it runs on AWS (1:30)
- **On the slide:** the Mermaid diagram from [`architecture.md` section 3](architecture.md#3-smartcity-accra-prosit-3), exported as a PNG.
- **Say:**
  - Devices connect to the Mosquitto broker over TLS, each with its own login.
  - A bridge checks every reading against the contract and writes it to TimescaleDB.
  - The Python API runs on 1–4 servers behind a load balancer, which also carries the dashboard's live feed over secure WebSockets.
  - The database stores hourly rollups. Raw readings are kept for 90 days.
  - Everything is in `af-south-1` (Cape Town), it has been live since 5 Dec, and it is all built from Terraform.
- **Technical listeners:** "The dashed boxes are built and merged but weren't live at the 5 Dec deploy." **[check]** Remove that line if Eugene has redeployed.

### 5. Contracts first: how four people built in parallel (0:45)
- **On the slide:** four files:
  - the reading schema
  - the MQTT topics
  - the OpenAPI spec
  - the storage layout
- **Say:**
  - We agreed the interfaces before writing code, so each of us built against fake data without waiting.
  - In December, storage, the forecast and open data changed owners, and nobody was blocked.
- **Source:** [`contracts/`](../contracts/README.md).

### 6. Does it survive failure? (1:15)
- **On the slide:** three results, one per line:
  - We stopped the database in the middle of a run: **289 readings sent, 289 stored**.
  - We revoked one device's login mid-run: it was cut off at once, and the other 10 kept reporting.
  - In a simulated 24-hour storm, the **rising-fast alert came 7–23 minutes before** the 60 cm flood warning.
- **Say:** "We broke things on purpose and counted what survived. The early alert is the point of the whole system: minutes of warning before the drain overflows."
- **Sources:**
  - [`evidence/lab12/20-outage-timeline.txt`](../evidence/lab12/20-outage-timeline.txt)
  - [`21-drill-timeline.txt`](../evidence/lab12/21-drill-timeline.txt)
  - [`25-api-alerts.txt`](../evidence/lab12/25-api-alerts.txt)
  - [`what-if-test-report.md`](what-if-test-report.md)

### 7. Does it scale, and what does it cost? (1:15)
- **On the slide:**
  - Load test, ramping to 100 users: **23,712 requests, 0 errors, p95 903 ms**. The API scaled from 2 to 4 servers.
  - Cost: **about $152 a month** against a **$137.39** budget.
  - Region: Cape Town costs more and emits about twice the CO₂ of `us-east-1` (14.5 kg against 7.0 a month). In return it halves latency and keeps the data in Africa.
- **Say:**
  - Be honest that the bottleneck was the database, not the API: database CPU reached 98% while API CPU stayed under 28%. A connection pool is the first fix.
  - The extra $14 a month pays for a separate bridge server, so one machine isn't a single point of failure.
- **Sources:**
  - [`evidence/lab10/6-loadtest-report.md`](../evidence/lab10/6-loadtest-report.md)
  - [`infra/aws/README.md`](../infra/aws/README.md#cost-vs-the-budget-decision-12)
  - [decision 13](../decisions/13-region-choice-carbon.md)

### 8. Is the forecast any good? (1:15)
- **On the slide:** a bar chart of the average error (µg/m³, lower is better) over 1–48 hours ahead, on months the model never saw:

  | Forecast | Error |
  | --- | --- |
  | Same hour yesterday (what the API served before) | 10.8 |
  | Average of the last 24 h (best simple method) | 9.6 |
  | **Our model** | **7.2** |

- **Say:**
  - The model learned from 13 months of real Madina readings: 19,388 of them.
  - **Two lessons came with it.** The simulator's air was twice as dirty as real Madina air. And our first result looked like a 33% gain until we tested against a fairer baseline; the honest gain is 25%.
- **Sources:** [`evidence/lab13/30-train-run.txt`](../evidence/lab13/30-train-run.txt) and [`30-backfill-run.txt`](../evidence/lab13/30-backfill-run.txt).

### 9. People, privacy and open data (1:00)
- **On the slide:**
  - The sensors measure air, bins and drains, not people. Citizen reports are the only personal data, and only AMA staff can read them.
  - Open data: completed hours per neighbourhood, CC BY 4.0, with hours that have too few readings hidden.
  - Residents can see the reason behind an alert. **[check]** This needs #41 and #95/#97.
  - Inclusion for low-end phones: a light web app instead of a native install. **[check]** This needs #43.
  - Stakeholder feedback. **[check]** This needs #44 (Eugene). If it hasn't happened, leave the line out.
- **Say:** "This is 30% of the grade and the part residents feel. We wrote down who owns the data before we built anything."
- **Sources:** [`docs/privacy.md`](privacy.md) and decision 42 (in #107).

### 10. Live demo (3:00)
Follow Part 2 below. Switch to the browser, and come back to slide 11 at the 12:30 mark whether the demo has finished or not.

### 11. What three prosits taught us (1:00)
- **On the slide:** four lessons from [`architecture.md` section 5](architecture.md#5-lessons-learned):
  1. **The same shortcuts, three times:** a single-zone database and a single NAT instance. We wrote it down every time but never fixed it.
  2. **The first limit wasn't CPU, twice:** database connections, in both Prosit 2 and Prosit 3.
  3. **Deploying waited on one person.**
  4. **Breaking things on purpose taught us more than the happy path.**
- **Say:** be candid. Repeating a mistake and saying so is more credible than pretending we didn't.

### 12. What's next, and teardown (0:30)
- **On the slide:**
  - **Next:**
    - a database connection pool
    - a standby database
    - weather inputs for the forecast
    - AIOps anomaly detection, as in our research proposal ([`50-research-proposal-aiops.md`](50-research-proposal-aiops.md))
  - **Teardown:** Sat 12 Dec, with a $0 billing check on 19 Dec ([`49-decommissioning-plan.md`](49-decommissioning-plan.md)).
- **Say:** "Thank you. Questions?"

### Likely questions
- **Why TimescaleDB on EC2 and not RDS?** RDS doesn't offer the TimescaleDB extension, and we needed hypertables and continuous aggregates for hourly rollups.
- **Why MQTT and not HTTP for sensors?** Devices stay connected, QoS 1 resends anything lost, and each device has a login that only lets it publish to its own topic.
- **What if the broker goes down?** Sensors can't deliver, and readings taken during the outage are lost. Each reading has a sequence number, so the gap shows up downstream. If the *database* goes down instead, the bridge spools readings to disk and loses none: that's the 289 of 289 on slide 6. A real device would buffer on the device; that's on the list of next steps.
- **Is the forecast live?** **[check]** If Eugene has redeployed, yes, and `model_version` in the reply shows `pm25-hgb-v2`. If not, the API falls back to the naive forecast, and the reply says so.
- **Why over budget?** For $14 a month we remove one single point of failure. The choice is written down and costed.
- **How would this go live for real?** It would need real sensors, a standby database, and Data Protection Commission clearance for citizen reports.

## Part 2: Demo script

### Before the day (10 Dec)
- [ ] Eugene has redeployed from `main`, so the forecast model and the `/open-data` page are live.
- [ ] Simulator and OpenAQ feeder are publishing to the AWS broker. `/readings/latest` shows timestamps from the last few minutes.
- [ ] The dashboard (#75) is merged. Run it locally, pointed at AWS, with `VITE_API_URL=https://api-sc.agroconnect.space` and `VITE_MQTT_URL=wss://api-sc.agroconnect.space/mqtt`.
- [ ] The citizen app opens on a phone **[check]**, depending on #94/#95/#97.
- [ ] The local stack is up for the flood scene: `docker compose -f ingest/compose.yaml up -d`, with the API running locally.
- [ ] Have the tabs open in this order, with browser zoom at 150%.
- [ ] Record the backup video (below) and copy it to a USB stick and one laptop that isn't mine.

### Live demo (3:00)

| Time | Show | Say |
| --- | --- | --- |
| 0:00 | **Dashboard**, air tab: live lines moving | "This is what an AMA official sees. These readings arrived seconds ago over a secure WebSocket from AWS in Cape Town. The worst sensor is always at the top." |
| 0:30 | Switch to the **waste** tab, then **flood** | "Bins and drains, the same way. The tab the dashboard opens on follows the season and any open flood alert." |
| 1:00 | New tab: `https://api-sc.agroconnect.space/predictions/pm25?station=aq-madina-001&horizon_h=48` | "This is the forecast for the real Madina station, 48 hours ahead. `model_version` says which model answered: our trained model, or the simple fallback if it ever fails to load." |
| 1:30 | Terminal (local): `python3 sensors/simulator.py --host localhost --speed 600 --seed 25 --ticks 8640`, then refresh `http://localhost:8000/alerts` | "Now a storm. I'm running a simulated day at 600 times speed. Watch the alerts: first *rising fast*, then the 60 cm *flood warning*. In our test the first alert came 7 to 23 minutes ahead." |
| 2:15 | `https://api-sc.agroconnect.space/open-data` **[check]**, depending on #110 | "Anyone can download hourly figures per neighbourhood, under an open licence. Hours with too few readings are hidden, so nobody is misled by a gap." |
| 2:45 | Back to slides | "That's the system running. Here's what we learned building it." |

**If anything fails live,** don't debug on stage. Say "here's the recording from yesterday" and play the matching part of the backup video.

### Backup video (under 5 minutes, narrated)
Record it on 10 Dec after the redeploy, using the same steps as the live demo and the narration above, plus:
- **0:00–0:20:** the architecture diagram, with "here's what you're about to see".
- **After the dashboard:** the citizen app on a phone screen **[check]**.
- **After open data:** the CloudWatch dashboard (the four golden signals), with "this is how we'd know it's unwell".

Export it as MP4 (H.264) so it plays on any machine. Check it on a second laptop and keep it under 5:00.
