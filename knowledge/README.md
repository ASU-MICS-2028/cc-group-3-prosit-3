# Knowledge

**What we know:** topic maps and facts carried over from Prosits 1 and 2. Notes drawn from the lectures, lab handouts, the brief and the syllabus were removed because the repo is public. One idea per note, from `TEMPLATE.md`. What we found out by doing goes in [`../learnings/`](../learnings/README.md) instead.

Every note is listed below under a topic. Big topics have a `map-*.md` note that walks through them.

## Topic maps

- [Scaling, reliability and monitoring](map-scaling-monitoring.md) — Auto-scaling, load balancing, golden signals, alerts, load tests, failure design.

- [Cost and sustainability](map-cost-sustainability.md) — Billing audits, optimisation, budgets, teardown, carbon and region choice.

- [IoT, edge and offline](map-iot-edge.md) — MQTT, sensors, buffering, time-series storage, edge computing, offline-first sync.

- [ML and MLOps](map-ml-mlops.md) — Baselines, forecasting, anomaly detection, MLflow, serving, drift, explainability.

- [Security, privacy and data governance](map-security.md) — CIA, IAM, encryption, network isolation, audit logs, consent, data residency, Act 843.

- [Carried over from Prosits 1 and 2](map-prosit-1-2-carryover.md) — AgroConnect and HealthConnect architecture, and the patterns and gotchas we reuse.

- [Cloud foundations](map-cloud-foundations.md) — Definitions, service and deployment models, virtualization, containers, storage, networking, IaC, CI/CD, events.

## SmartCity Accra brief and our scope

## Labs 0–14

## Course facts

- [A cluster is tightly coupled and uniform; a grid is heterogeneous and geographically dispersed](cluster-vs-grid-computing.md)

## Scaling, reliability and monitoring

- [Scale out vs up, and lead, lag or match capacity strategies](horizontal-vs-vertical-scaling-and-capacity-planning.md)

## Cost and sustainability

- [Cloud benefits (responsiveness, lower upfront cost, availability) and risks (trust boundaries, lock-in, cost overruns)](cloud-benefits-and-risks.md)

## IoT, edge and offline

## ML and MLOps

## Security, privacy and data governance

## Carried over from Prosits 1 and 2

- [AgroConnect (Prosit 1) system overview: offline-first PWA, one API, Postgres, three-tier VPC](agroconnect-system-overview.md)

- [AgroConnect AWS infrastructure inventory: network, compute, data, security, observability, cost](agroconnect-aws-infrastructure-inventory.md)

- [AgroConnect mapped Ghana's Act 843 principles to concrete controls and listed its gaps](agroconnect-act-843-privacy-controls.md)

- [HealthConnect AWS infrastructure inventory (deployed state, November 2026)](healthconnect-aws-infrastructure-inventory.md)

- [HealthConnect disease surveillance: aggregated counts, a rule-based signal and human-confirmed alerts](healthconnect-surveillance-design.md)

- [HealthConnect event flow: appointment.created fans out to two independent Lambdas](healthconnect-event-flow-sns-sqs-lambda.md)

- [HealthConnect keeps one API with route modules instead of sixteen services (D-035)](healthconnect-one-api-with-route-modules.md)

- [HealthConnect PWA and sync architecture in one page](healthconnect-pwa-and-sync-architecture.md)

- [HealthConnect telemedicine: WebRTC with a signaling server and an audio-only fallback](healthconnect-telemedicine-call-architecture.md)

- [HealthConnect treats Ghana's Act 843 as the law and HIPAA only as a safeguards checklist](healthconnect-act-843-and-hipaa-stance.md)

- [HealthConnect's FHIR R4 schema: tables, FHIR resources, consent purposes and audit](healthconnect-fhir-shaped-schema-and-consent.md)

- [HealthConnect's known weak points, useful input for a consolidated architecture review](healthconnect-known-weak-points.md)

- [One backend service implements every contract (AgroConnect ADR-013)](agroconnect-one-backend-service-for-all-contracts.md)

- [What HealthConnect reused from AgroConnect, as a map for reusing both in SmartCity](prosit-1-to-2-reuse-map.md)

## Cloud foundations

- [Virtualization turns physical resources into virtual ones; a hypervisor manages the VMs](virtualization-and-hypervisor.md)

