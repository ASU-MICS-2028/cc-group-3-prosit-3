# Research proposal: Can AI-enabled operations catch the failures fixed rules miss on a small city IoT platform?

Issue #50. ICS 534 research proposal on a cloud trend (1,500 words, due Week 15). Group 3 Highlanders. Trend chosen by team vote: **AI-enabled cloud operations (AIOps)**.

## 1. Background

AIOps applies machine learning to the data a system already produces about itself (metrics, logs, traces, incidents) to detect, diagnose and act on problems. That includes scaling ahead of demand, flagging unusual behaviour and pointing to likely causes (Dang, Lin and Huang, 2019). The large cloud providers report strong results:
- Google's Autopilot sets resource limits automatically. It cut wasted memory slack from 46% to 23% and reduced jobs badly hit by out-of-memory errors tenfold (Rzadca et al., 2020).
- FIRM uses machine learning to manage microservice resources and reduced service-level violations by up to 16 times (Qiu et al., 2020).
- Microsoft's incident studies show that the incidents which hurt most are the ones its existing checks didn't foresee (Chen et al., 2020).

These results come from fleets of thousands of machines, with years of history and dedicated operations teams. AWS now sells the same ideas as switches anyone can turn on:
- **Predictive scaling** forecasts capacity for the next 48 hours from up to 14 days of history, and needs at least 24 hours of data before it starts (AWS, 2025a).
- **CloudWatch anomaly detection** learns a band of expected values from up to two weeks of a metric (AWS, 2025b).

Whether these help a small public-sector deployment, with a handful of servers, weeks of history and no operations staff, is much less studied. That is the situation of the platforms our course has built.

## 2. Problem: failures that don't look like failures

Over three projects our group ran systems with the standard fixed-rule operations from Lab 10: auto-scaling on a target metric, alarms on thresholds such as "5xx errors above 5%", and the four golden signals (latency, traffic, errors, saturation). Twice, these rules stayed green while the system lost data:

1. **HealthConnect (Prosit 2).** In a load test of 1,000 users sending 50,000 records, only **68.9% of records were stored**, yet the load balancer reported **0 errors**. The Auto Scaling group did its job and grew from 2 to 4 servers, but the real limit was the database connection pool (10 per server), not CPU. The scaling rule added servers that couldn't help, and the error alarm never fired.
2. **SmartCity Accra (Prosit 3).** When we ran the pipeline in containers, the MQTT broker **silently dropped 649 of 2,214 sensor readings** (29%). It keeps only 1,000 queued messages for a client that falls behind, and the bridge had briefly fallen behind. No request failed, CPU was low, and the only sign was one line in the broker log. We found it only because our evidence script compared readings published with rows stored.

Both failures were found by people reading test results, not by monitoring. Fixed rules check what their authors expected to go wrong. A pool limit and a queue limit are exactly the kind of cause nobody wrote a rule for.

Fixed thresholds also force a trade-off that a person must choose by hand. Our what-if replay of 30 simulated days of drain levels (Lab 14) showed this for the flood warning line:
- Lowering the line from 60 cm to 50 cm warned about 7 minutes earlier, but added 25 warnings.
- 40 cm warned about 16 minutes earlier, but added 45 warnings.

Operations alarms have the same shape. A tighter threshold catches more, but raises more false alarms.

## 3. Research questions

The proposed study asks whether AIOps techniques, at the scale and budget of a city pilot (about 500 sensors and an API on 1 to 4 small servers in AWS `af-south-1`, budgeted at $137.39 a month), beat well-tuned fixed rules.

- **RQ1, detection.** Do learned baselines detect operational faults sooner, and with fewer false alarms, than our fixed alarms? Two kinds of fault matter: the silent ones above, and ordinary outages.
- **RQ2, scaling.** Does forecast-based scaling keep the API within its latency target using fewer server-hours than target tracking? The load to test against is a city's daily pattern plus sudden storm-driven spikes.
- **RQ3, practicality.** What does it take for a small team? This covers how much history the models need before they help, what they cost, and how often they are wrong during the first weeks of a new deployment.

**Hypotheses.**
- H1: learned baselines on *data-flow* metrics, such as the ratio of readings published to readings stored, catch silent data loss that golden-signal alarms miss entirely.
- H2: forecast-based scaling helps with the daily pattern but not with storms, which have no history to learn from, so target tracking remains necessary as a backstop.
- H3: with under two weeks of history, learned methods raise more false alarms than tuned fixed rules.

## 4. Related work

Lorido-Botran, Miguel-Alonso and Lozano (2014) classify auto-scaling into five families: threshold rules, control theory, reinforcement learning, queuing theory and time-series forecasting. They note that threshold rules dominate in practice because they are simple, despite reacting late. Notaro, Cardoso and Gerndt (2021) survey AIOps for failure management, grouping methods by when they act (before, during or after a failure) and by task (prediction, detection, root-cause analysis, remediation). Dang, Lin and Huang (2019) list the obstacles to real deployments: labelled incidents are rare, systems change constantly and models must be trusted by operators.

Most published evaluations come from hyperscale environments (Rzadca et al., 2020; Chen et al., 2020) or microservice benchmarks on dedicated clusters (Qiu et al., 2020). We found little work on small IoT platforms in African cloud regions, where history is short, budgets are tight and the most dangerous failures are silent data loss rather than slow web requests. This study targets that gap.

## 5. Method

**Testbed.** The SmartCity Accra platform from our repository:
- simulated sensors over MQTT, a bridge and TimescaleDB;
- the REST API and the flood alert checker, in one container image;
- its AWS deployment in Terraform, with a CloudWatch golden-signals dashboard, which is under review now.

The sensor simulator is seeded, so every run can be repeated exactly. It already models daily patterns, harmattan dust and storm surges in drain levels. k6 provides API load.

**Fault injection.** Each run injects labelled faults at random times, drawn from failures we actually saw or planned for:
1. a backlog bigger than the broker queue limit (silent loss);
2. database connection exhaustion (the HealthConnect limit);
3. a database outage, which the bridge's spool should absorb;
4. a group of sensors going quiet;
5. a slow API dependency.

Because the faults are injected, we know exactly when each started. That solves the shortage of labelled incidents noted by Dang, Lin and Huang (2019).

**Detection (RQ1).** Three detectors watch the same metrics:
- *Fixed rules* as tuned in Lab 10: 5xx rate above 5%, latency and CPU thresholds.
- *CloudWatch anomaly detection* bands on the same metrics.
- *A small model of our own*, a seasonal baseline with residual scoring, also run on data-flow metrics that the platform can expose: readings published versus stored, spool size and broker queue depth.

The measures are:
- detection delay (fault start to first alarm);
- recall (faults caught out of faults injected);
- precision, and false alarms per day on fault-free days.

**Scaling (RQ2).** Three policies serve the same 14-day replayed workload:
- target tracking only;
- AWS predictive scaling plus target tracking;
- our own forecast, which reuses the seasonal approach of the API's PM2.5 baseline.

The measures are p95 latency, minutes over the latency target, server-hours and cost.

**Practicality (RQ3).** We repeat RQ1 and RQ2 with 1, 3, 7 and 14 days of history, to see how quickly each learned method becomes useful. We also record setup effort and AWS cost.

Each configuration runs three times with different seeds. We report medians and ranges, and test differences with a paired Wilcoxon signed-rank test. Fixed rules get a fair chance: we tune them on separate days before comparing, so that learned methods are not compared against a careless baseline.

## 6. Expected contribution

- A measured answer, for a small, realistic platform, to whether AIOps beats fixed rules on detection and scaling, and from how much history.
- A list of data-flow metrics that catch silent data loss, a failure type that golden-signal monitoring misses. Any IoT pipeline can adopt these, with or without machine learning.
- A reusable fault-injection testbed that later student groups can extend.

A negative result is still useful. If tuned rules plus one published-versus-stored check match the learned methods, small teams can skip the machine learning and still get most of the benefit.

## 7. Plan, risks and ethics

| Weeks | Work |
|---|---|
| 1–2 | Add data-flow metrics to CloudWatch; build fault injection; tune fixed rules |
| 3–4 | Collect 14 days of baseline history on AWS |
| 5–6 | Detection experiments (RQ1) |
| 7–8 | Scaling experiments (RQ2) and the history study (RQ3) |
| 9–10 | Analysis and write-up |

**Risks.**
- *AWS cost:* we cap it with AWS Budgets, run the 14-day collection at pilot size only, and destroy the stack between experiments (our decommissioning plan).
- *Unrealistic simulated load:* we mitigate it by mixing in real Accra PM2.5 data from OpenAQ, which the platform already ingests.

**Ethics.** The study uses only machine telemetry and simulated or public sensor data. It collects no personal data: citizen reports are excluded, and the API does not log IP addresses.

## References

- AWS (2025a). *How predictive scaling works*. Amazon EC2 Auto Scaling User Guide. https://docs.aws.amazon.com/autoscaling/ec2/userguide/predictive-scaling-policy-overview.html
- AWS (2025b). *Using CloudWatch anomaly detection*. Amazon CloudWatch User Guide. https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/CloudWatch_Anomaly_Detection.html
- Chen, Z., et al. (2020). Towards intelligent incident management: why we need it and how we make it. *Proc. ESEC/FSE 2020*, 1487–1497. https://doi.org/10.1145/3368089.3417055
- Dang, Y., Lin, Q. and Huang, P. (2019). AIOps: real-world challenges and research innovations. *Proc. ICSE 2019 Companion*, 4–5. https://doi.org/10.1109/ICSE-Companion.2019.00023
- Lorido-Botran, T., Miguel-Alonso, J. and Lozano, J. A. (2014). A review of auto-scaling techniques for elastic applications in cloud environments. *Journal of Grid Computing*, 12, 559–592. https://doi.org/10.1007/s10723-014-9314-7
- Notaro, P., Cardoso, J. and Gerndt, M. (2021). A survey of AIOps methods for failure management. *ACM Transactions on Intelligent Systems and Technology*, 12(6), 81. https://doi.org/10.1145/3483424
- Qiu, H., Banerjee, S. S., Jha, S., Kalbarczyk, Z. T. and Iyer, R. K. (2020). FIRM: an intelligent fine-grained resource management framework for SLO-oriented microservices. *Proc. OSDI 2020*, 805–825.
- Rzadca, K., et al. (2020). Autopilot: workload autoscaling at Google. *Proc. EuroSys 2020*, 16:1–16:16. https://doi.org/10.1145/3342195.3387524

Our own evidence cited above is in this repository: HealthConnect results in [`docs/architecture.md`](architecture.md); the broker queue loss in [`learnings/mosquitto-drops-queued-messages-past-1000.md`](../learnings/mosquitto-drops-queued-messages-past-1000.md); the warning-line replay in [`docs/what-if-test-report.md`](what-if-test-report.md); the budget in [`decisions/12-makola-pilot-budget-assumptions.md`](../decisions/12-makola-pilot-budget-assumptions.md).
