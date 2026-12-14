# Final presentation and demo (Tue 15 Dec 2026, 08:00–11:00 GMT, Google Meet)

Issue #48. Presenter: Joseph, with every member ready to answer questions. The format is the lecturer's: **about 10 minutes of slides, then about 5 minutes of demo**, inside a 15–20 minute slot. The audience is the lecturer and classmates, who are technical and non-technical, and classmates grade each other's groups.

Every number below comes from a file in this repo, linked in the notes. Items marked **[check]** depend on work that isn't merged or done yet. Check each one by Mon 14 Dec, and if it isn't ready, use the fallback line.

## What the lecturer asked for, and where it's covered

This section comes from the transcripts of the Prosit 1 and Prosit 2 presentation sessions and the Prosit 3 briefings (Lectures 6, 7, 10, 11, 12 and 14 in Joseph's notes).

| He said | Lecture | Where we cover it |
| --- | --- | --- |
| Present "what you have been able to build and what is outstanding". "Don't come and just talk." We didn't use this format in our HealthConnect progress talk. | 10 | Slide 3: a table of what the brief asked for, what we built, and what's left |
| "Do a screen record with voiceover", so you don't need to run the demo live. Our app wasn't working when we tried to show it in the progress talk. | 10 | The demo is the recorded video. A live run is optional, during questions. |
| "I love this," about introducing each member's role | 10 | Slide 1: names, roles, and what each person built |
| Sense, communicate, compute, control. MQTT goes to a server, then the database, then ML. | 10, 12 | Slide 4 is drawn in exactly those four steps |
| Focus on the architecture and how the parts talk to each other. Don't spend too long on one diagram: "we got the picture". | 12, 10 | Slide 5 gets 75 seconds and a script |
| "Where is your security architecture?" (to another group) | 7, 13 | Slide 6: a dedicated security slide |
| Testing only scripted scenarios won't catch other failures. "Human testing is a great benchmark." (to us) | 11 | Slide 7, plus a human test session before the day (checklist) |
| Scaling: our HealthConnect load test stored only 68.9% of records. Today's projects are "linear", and real city data needs Spark or MapReduce, with a partitioner that handles Accra's skew. | 11, 14 | Slide 8: what we measured, and how it would scale to city volume |
| "68 or 86?" because we misspoke a number | 11 | Every number is written on its slide; read it, don't recall it |
| Praised talking about the Data Protection Act. Liked logs and audit trails. | 14, 13 | Slide 9 (Act 843); slide 6 (CloudWatch, alarms) |
| Synthetic data is fine if the values are "reasonable" | 14, 12 | Slide 4: the simulator was checked against the real Madina station |
| "Every member should be willing to explain everything from A to Z." AI tools are fine, but "you are the one responsible". | 10, 6, 12 | Rehearsal: each member answers every question in "Likely questions" |
| "It works" isn't enough; say what the contribution is. "Core features before advanced features." | 12, 6 | Slide 3 shows core features first; slide 10 names our contribution |
| Give him access so he can run it himself. Upload the slides and report to Canvas. | 7, 10 | Last slide: the repo, live URL and quick start; Canvas upload in the checklist |

## Part 1: Slides (about 10 minutes)

| # | Slide | Time | Running total |
| --- | --- | --- | --- |
| 1 | SmartCity Accra, and who built what | 0:45 | 0:45 |
| 2 | The problem: the AMA finds out too late | 0:45 | 1:30 |
| 3 | What the brief asked for, what we built, what's left | 1:15 | 2:45 |
| 4 | Sense, communicate, compute, control | 0:45 | 3:30 |
| 5 | How it runs on AWS | 1:15 | 4:45 |
| 6 | Security architecture | 1:00 | 5:45 |
| 7 | We broke it on purpose | 0:45 | 6:30 |
| 8 | Scale, cost, and the path to city scale | 1:15 | 7:45 |
| 9 | Is the forecast any good? | 1:00 | 8:45 |
| 10 | People, privacy and open data | 0:45 | 9:30 |
| 11 | What three prosits taught us, and what's next | 0:45 | 10:15 |
| — | Demo video (Part 2) | 4:30 | 14:45 |
| 12 | Try it yourself (stays up during questions) | — | — |

### 1. SmartCity Accra, and who built what (0:45)
- **On the slide:** the title, the line "An IoT and machine-learning platform for the Accra Metropolitan Assembly", and four photos. Under each photo, the person's role and one thing they built:
  - **Joseph** (PM): sensors, the broker, the API, storage, the forecast and open data
  - **Eugene:** AWS and Terraform, monitoring, load testing
  - **Elise:** the AMA dashboard, the drift log, bin routes, integration design
  - **Perfect:** the citizen app, UX and inclusion
  - **[check]** Each person confirms their own line by Mon 14 Dec.
- **Say:** "Sensors report on the city. Our platform stores the readings, forecasts what comes next, warns people, and shows it to AMA officials and residents."

### 2. The problem: the AMA finds out too late (0:45)
- **On the slide:** three pictures: a blocked drain, haze over a road, and an overflowing bin.
- **Say:** "Today the AMA learns about a flooded drain, a full bin or a bad-air day after residents are already affected. Our goal is to act *before*: a warning while the water is still rising, a pickup before the bin overflows, and a forecast of tomorrow's air."

### 3. What the brief asked for, what we built, what's left (1:15)
- **On the slide:** one table. Core features come first. Update the statuses before the day.

  | The brief asked for | Status |
  | --- | --- |
  | Sensors sending readings over MQTT | **Done:** 11 simulated devices plus 1 real station (OpenAQ Madina) |
  | Cloud storage for time-series data | **Done:** TimescaleDB with hourly rollups and 90-day retention |
  | An API for apps | **Done:** every path in the contract, live on AWS |
  | Early warning | **Done:** flood warnings and rising-fast alerts |
  | ML prediction | **Done:** 48 h PM2.5 forecast. **[check]** live after the redeploy |
  | Officials' dashboard | **[check]** #75 |
  | Residents' app | Shell done; **[check]** reports and alert flags (#94, #95/#97) |
  | Bin fill and collection routes | **[check]** #112 |
  | Open data | **[check]** #107/#109/#110 |
  | Monitoring and alarms | **Done:** CloudWatch golden signals and a 5xx alarm |
  | Traffic, water pipes, energy, reinforcement learning | **Not doing:** no real data to check a simulator against ([decision 54](../decisions/54-not-built.md)) |

- **Say:**
  - "We chose three domains and finished the core before the extras."
  - On energy, which he liked: "Metering data belongs to the utility, so a simulated energy domain would have nothing real to check against. Decision 54 records that."

### 4. Sense, communicate, compute, control (0:45)
- **On the slide:** four boxes, left to right:
  - **Sense:** 11 simulated sensors and the real Madina station
  - **Communicate:** MQTT over TLS, one login per device
  - **Compute:** the database, alert rules, the forecast and bin routes
  - **Control:** alerts and routes going to *people*
- **Say:**
  - "Control goes to people, not actuators. A flood warning reaches an official, and a route reaches a collection crew. We don't switch hardware remotely."
  - "Our simulated data is checked against reality. The simulator's air was twice as dirty as the real Madina station, and we found that by comparing them."
- **Sources:** [`sensors/README.md`](../sensors/README.md); lesson 9 in [`architecture.md`](architecture.md#5-lessons-learned).

### 5. How it runs on AWS (1:15)
- **On the slide:** the Mermaid diagram from [`architecture.md` section 3](architecture.md#3-smartcity-accra-prosit-3), exported as a PNG.
- **Say:** follow the path of one reading, then stop. Don't walk every box.
  - "A sensor publishes to Mosquitto over TLS. The bridge checks the reading against the contract and writes it to TimescaleDB."
  - "The API runs on 1 to 4 servers behind a load balancer, which also carries the dashboard's live feed over secure WebSockets."
  - "It's all in Cape Town, all built from Terraform, and live since 5 December."

### 6. Security architecture (1:00)
- **On the slide:** one line per layer:
  - **Network:** a public subnet holds only the load balancer and the NAT instance. The broker and the API are in private subnets, and the database in a separate data subnet. Security groups allow only the traffic each part needs.
  - **In transit:** HTTPS at the load balancer with TLS 1.3 preferred and 1.2 allowed, MQTT over TLS on 8883, and WebSockets over `wss://`.
  - **At rest:** every data volume encrypted, with daily snapshots of the database volume kept 7 days.
  - **Identity:**
    - one MQTT login and topic ACL per device, so a device can publish only to its own topic
    - a read-only login for the dashboard
    - a token for the one admin setting
  - **Secrets:** stored in AWS Secrets Manager, never in the repo.
  - **Logs and alarms:** CloudWatch golden signals, and an SNS email when 5xx errors exceed 5%.
- **Say:** "We tested it. A revoked device was cut off at once, a wrong password is refused on AWS, and the dashboard login can't publish."
- **Gap to admit if asked:** CI checks contracts, tests and links, but has no security scanner yet. Checkov and a secret scan would be the next steps.
- **Sources:**
  - [`infra/aws/`](../infra/aws/README.md)
  - [`91-aws-live-wss.txt`](../evidence/lab12/91-aws-live-wss.txt)
  - [`21-drill-timeline.txt`](../evidence/lab12/21-drill-timeline.txt)

### 7. We broke it on purpose (0:45)
- **On the slide:** three results:
  - We stopped the database mid-run: **289 readings sent, 289 stored**.
  - We revoked one device mid-run: it was cut off, and the other 10 kept reporting.
  - In a simulated storm, the **rising-fast alert came 7–23 minutes before** the 60 cm warning.
  - Fourth line, from the human test session: "I used the dashboard and the app cold, as an official would: 6 problems found, 4 fixed. The biggest one left: officials can't see citizen reports on the dashboard yet."
- **Say:** "Scripted tests only catch what you expect. So we also broke things on purpose, and had a person use the system cold."
- **Sources:**
  - [`20-outage-timeline.txt`](../evidence/lab12/20-outage-timeline.txt)
  - [`21-drill-timeline.txt`](../evidence/lab12/21-drill-timeline.txt)
  - [`25-api-alerts.txt`](../evidence/lab12/25-api-alerts.txt)
  - [`what-if-test-report.md`](what-if-test-report.md)

### 8. Scale, cost, and the path to city scale (1:15)
- **On the slide, left: what we measured.**
  - Load test ramping to 100 users: **23,712 requests, 0 errors, p95 903 ms**.
  - The API scales on **requests per server (target 500)** and **CPU (target 70%)**. It went from 2 to 4 servers.
  - The limit was the database, not the API: **database CPU 98%, API CPU under 28%**. A connection pool is the fix.
  - Cost: **about $152 a month** against a **$137.39** budget. The extra pays for a separate bridge server, to avoid one single point of failure.
- **On the slide, right: at city scale (a design, not built).**
  - Thousands of sensors produce a constant high-volume stream. MQTT feeds Kafka or Kinesis.
  - **Spark Structured Streaming** keys by sensor, neighbourhood and hour: rollups and alerts in real time, and retraining as a batch job.
  - A **custom partitioner** handles skew, because central Accra produces far more readings than a small town.
  - TimescaleDB's hourly rollups already do this aggregation on one machine. Spark is the next step when one machine isn't enough.
- **Say:** "We measured where it breaks, and we know what comes next."
- **Sources:**
  - [`6-loadtest-report.md`](../evidence/lab10/6-loadtest-report.md)
  - [`api_asg/main.tf`](../infra/aws/modules/api_asg/main.tf)
  - [`infra/aws/README.md`](../infra/aws/README.md#cost-vs-the-budget-decision-12)

### 9. Is the forecast any good? (1:00)
- **On the slide:** a bar chart of the average error (µg/m³, lower is better) over 1–48 hours ahead, on months the model never saw:
  - same hour yesterday (what the API served before): **10.8**
  - the average of the last 24 h (the best simple method): **9.6**
  - our model: **7.2**
- **Say:**
  - "Trained on 13 months of real Madina readings, 19,388 of them."
  - "Our first result looked like a 33% gain. Against the fairer baseline it's 25%, and 25% is the number we report."
- **Sources:** [`30-train-run.txt`](../evidence/lab13/30-train-run.txt) and [`30-backfill-run.txt`](../evidence/lab13/30-backfill-run.txt).

### 10. People, privacy and open data (0:45)
- **On the slide:**
  - **What we collect:** the sensors measure air, bins and drains, not people. Citizen reports are the only personal data, and only AMA staff can read them.
  - **Ghana's Data Protection Act, 2012 (Act 843):** a report's location can identify its sender, so the AMA must register with the Data Protection Commission before going live.
  - **Open data:** completed hours per neighbourhood, CC BY 4.0, with hours that have too few readings hidden. **[check]** #110.
  - **[check]** Residents can see why an alert fired (#41), the app works on low-end phones (#43), Drop any line that isn't done. The stakeholder session (#44) didn't happen, so the slides don't claim one.
- **Say:** "Our contribution is an end-to-end pipeline where the simulated data was checked against a real station, and the ML gain was checked against a fair baseline. Real sensors can plug straight in."
- **Source:** [`docs/privacy.md`](privacy.md).

### 11. What three prosits taught us, and what's next (0:45)
- **On the slide:**
  - **Lessons:**
    - The same single-zone shortcuts, three times.
    - The first limit was database connections, twice.
    - Deploying waited on one person.
    - Breaking things taught us more than the happy path.
  - **Next:**
    - a connection pool
    - a standby database
    - weather inputs for the forecast
    - AIOps anomaly detection ([research proposal](50-research-proposal-aiops.md))
  - **Teardown:** Sat 19 Dec, with a $0 billing check on 26 Dec ([plan](49-decommissioning-plan.md)).
- **Say:** "Now the system itself." Then play the video.

### 12. Try it yourself (stays up during questions)
- **Repo:** `github.com/ASU-MICS-2028/cc-group-3-prosit-3`. The quick start is in the README.
- **Live API:**
  - `https://api-sc.agroconnect.space/readings/latest?domain=air_quality`
  - `https://api-sc.agroconnect.space/predictions/pm25?station=aq-makola-001&horizon_h=48`
  - `https://api-sc.agroconnect.space/open-data` **[check]**
- **Up until:** Sat 19 Dec (teardown).

### Likely questions (every member rehearses all of them)
- **What metric triggers scaling, and why?**
  - Requests per server (500), with CPU (70%) as a backstop.
  - Request count reacts before CPU on our I/O-bound API: CPU stayed under 28% while the load was real.
- **What do you use the logs and metrics for?**
  - A CloudWatch dashboard of latency, traffic, errors and saturation, and an alarm that emails on 5xx errors above 5%.
  - The drift log (#111) scores every forecast against what was measured later.
- **Where is your security architecture?** Slide 6.
- **Why TimescaleDB on EC2, not RDS?** RDS doesn't offer the TimescaleDB extension, and we need hypertables and continuous aggregates for the hourly rollups.
- **Why MQTT, not HTTP?**
  - Devices stay connected and QoS 1 resends lost messages.
  - Each device's login only lets it publish to its own topic.
- **What if the broker goes down?**
  - Readings taken during the outage are lost. Each reading has a sequence number, so the gap shows downstream.
  - If the database goes down, the bridge spools to disk and loses nothing (289 of 289).
  - Real devices would buffer on the device.
- **How does it work on a poor network?**
  - The dashboard falls back from WebSockets to polling.
  - The citizen app shows the last saved readings, with their time, when it's offline.
- **What about users in other countries?** The platform serves Accra. Cape Town halves latency compared with `us-east-1`. A CDN would carry the static apps.
- **Did you use AI tools?**
  - Yes. It's declared in every change file, and each of us reviewed and can explain our own parts.
  - Pick any file and we'll walk through it.
- **Why over budget?** $14 a month removes one single point of failure. The choice is written down and costed.
- **How would this go live for real?**
  - real sensors on the same MQTT contract
  - a standby database
  - Data Protection Commission registration
  - a connection pool

## Part 2: Demo (recorded video, about 4:30)

**The video is the demo.** Show it on a slide and play it. Run things live only if he asks during questions, using the links on slide 12.

### Before the day (by Mon 14 Dec)
- [ ] Eugene has redeployed from `main`, so the forecast model and the `/open-data` page are live.
- [ ] The simulator and the OpenAQ feeder are publishing to AWS. `/readings/latest` shows timestamps from the last few minutes.
- [x] **Human test session (done 14 Dec, Joseph: 6 problems, 4 fixed, [`48-human-test.md`](../evidence/lab14/48-human-test.md)):** a teammate who didn't build the dashboard uses it, then the citizen app, as an official would. Log every problem, fix what's quick, and put the count on slide 7.
- [ ] **Every member rehearses:** each person answers every "Likely question" out loud at least once, and can explain any box on slide 5.
- [ ] **One full timed run** of the slides plus the video, under 15:00.
- [ ] Upload the slides and report to Canvas. Put the video on a USB stick and play it on a second laptop.

### Recording script (record by Mon 14 Dec)

| Time | Screen | Voiceover |
| --- | --- | --- |
| 0:00 | The architecture diagram | "Here's the system running on AWS in Cape Town. We'll follow the data from sensors to the people who act on it." |
| 0:20 | **Dashboard** at https://dashboard-sc.agroconnect.space, air tab, live lines moving | "This is what an AMA official sees. These readings arrived seconds ago over a secure WebSocket. The worst sensor is always at the top." |
| 0:50 | The **waste** tab, then **flood** | "Bins and drains the same way. The dashboard opens on the tab that matters: an open flood alert first, then the season." |
| 1:20 | Terminal: `python3 sensors/simulator.py --host localhost --speed 600 --seed 25 --ticks 8640`, then `/alerts` refreshed | "Now a storm. This is a simulated day at 600 times speed. First a *rising fast* alert, then the 60 cm *flood warning*. In our tests the first alert came 7 to 23 minutes earlier." |
| 2:10 | `/predictions/pm25?station=aq-makola-001&horizon_h=48` on the live URL | "The forecast for Makola, 48 hours from now. `model_version` says which model answered, and if the model ever fails to load, the API falls back to a simple forecast." |
| 2:40 | Citizen app at https://app-sc.agroconnect.space on a phone screen **[check]** #94/#95 | "Residents see the same readings, can report a problem, and keep the last readings when they lose signal." |
| 3:20 | `/open-data` **[check]** #110 | "Anyone can download hourly figures per neighbourhood under an open licence. Thin hours are hidden so a gap doesn't mislead." |
| 3:50 | CloudWatch dashboard | "And this is how we'd know it's unwell: latency, traffic, errors and saturation, with an email alarm on errors." |
| 4:20 | Back to slides | "That's SmartCity Accra." |

- **Why Makola, not Madina:** Madina's OpenAQ archive stops on 6 Dec, so its forecast covers 6–8 Dec. Makola's starts now. If asked, say so.
- **Recording tips:** use browser zoom at 150% and large terminal text, and narrate as you record (no silent gaps).
- **Export:** MP4 (H.264).
- **If a [check] item isn't ready:** cut that scene. Don't show it broken.
