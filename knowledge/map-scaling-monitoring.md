---
title: Scaling, reliability and monitoring (map)
tags: [process]
source: index of the notes below
---

Auto-scaling, load balancing, golden signals, alerts, load tests, failure design.

**Taught or given**

- A cluster is many servers stacked together; heavy jobs like LLM training rent whole clusters

- A load balancer presents one virtual IP and translates to real servers

- A scheduled function in another region pings /health so outages are noticed even if dashboards are down

- A target-tracking policy keeps average CPU near a set value (Lab 10 uses 70%, min 1, max 4)

- Add a dead-letter queue and make consumers idempotent

- Alibaba's next-generation load balancer takes the data path out of the balancer

- Amdahl's law - the serial portion caps speedup no matter how many cores you add

- CAP theorem - a distributed system can guarantee only two of consistency, availability, partition tolerance

- Client-generated IDs, record versions and cursor downloads make sync safe on flaky networks

- Data-intensive computing moves work to data spread across servers, not data into one machine's RAM

- Direct server return (DNAT) versus full NAT

- Distributed computing spreads work over many sites with a master node coordinating

- Dual-zone redundancy means each zone runs at about 50 percent

- Dynamic VM scheduling by chaining five existing algorithms

- Generate controlled CPU load with stress-ng to see monitoring work

- Google File System splits data into 64 MB chunks with a lightweight metadata master

- Host a static fallback on a second cloud and time the manual failover

- If CPU stays low under load, scale on requests per target instead

- k6 load test showed the database connection pool, not the API, was the limit

- k6 stages ramp virtual users up and down so you can watch scaling react

- Liveness probes ask "is it stuck?" and readiness probes ask "can it take traffic?"

- Log one JSON line per request so the dashboard has real error-rate and latency data

- MapReduce is the batch-processing paradigm for when a design that works at 1,000 users meets millions

- Measure connection quality with real stats

- Microservices avoid the single point of failure of a monolith

- Microservices let each part scale on its own

- Multi-cloud data recovery with erasure coding and encryption

- Netflix lesson - design for failure and auto-scale to demand

- One dashboard must show latency, traffic, errors and saturation

- Per-service idle timeouts instead of one global timeout

- Pick consistency or availability by what a wrong answer costs (bank vs social media)

- Pick three to five microservices per team, with sensible boundaries

- Prove Kubernetes self-healing by deleting a Pod on purpose

- Prove resilience by stopping the DB while the simulator keeps publishing

- Replication keeps data safe when a server fails, at the cost of duplicates

- Rerun k6 at a much higher ramp (e.g. 500 users) to find what breaks first

- [Scale out vs up, and lead, lag or match capacity strategies](horizontal-vs-vertical-scaling-and-capacity-planning.md)

- Test load-balancer failover by stopping an instance

- Threshold load balancing, stop at 75 percent and resume below 25 percent

- Use more than one provider and read the SLA for availability

- What a useful CloudWatch dashboard and alarm set looked like in Prosit 1

- Write one SLO for the ingestion tier and compute its monthly error budget

**Found out by doing** (in `learnings/`)

- [A load balancer cuts silent connections after 60 seconds, so ping every 25](../learnings/websocket-idle-timeout-needs-heartbeat.md)

- [Check that a service and instance type exist in af-south-1 before designing around it](../learnings/check-service-availability-in-af-south-1.md)

- [Roll servers with instance refresh at MinHealthy 100 and MaxHealthy 200 to avoid downtime](../learnings/rolling-deploy-instance-refresh-minhealthy-100.md)

- [The outbox gap: saving data then publishing can lose the event](../learnings/outbox-pattern-for-lost-events.md)

- [Unconfirmed SNS email subscriptions are silently deleted after three days](../learnings/alarm-email-subscriptions-expire-after-3-days.md)

- [When the database is unreachable answer 503 with Retry-After; keep /health green, make /ready fail](../learnings/health-stays-200-ready-fails-when-database-down.md)

## Related
- Lectures by week (map)

- SmartCity Accra brief and our scope (map)

- Labs 0–14 (map)

- Course facts (map)
