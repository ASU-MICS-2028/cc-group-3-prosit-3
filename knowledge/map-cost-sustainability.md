---
title: Cost and sustainability (map)
tags: [process]
source: index of the notes below
---

Billing audits, optimisation, budgets, teardown, carbon and region choice.

**Taught or given**

- An S3 lifecycle rule can move objects to STANDARD_IA after 90 days

- Audit running compute on all three clouds before milestones

- Capex versus opex - why elastic cloud capacity beats owned servers

- [Cloud benefits (responsiveness, lower upfront cost, availability) and risks (trust boundaries, lock-in, cost overruns)](cloud-benefits-and-risks.md)

- Compare managed vs self-hosted broker cost and find the volume where the answer flips

- Data centre siting, latency and energy trade-offs

- Decide what to cut first if the real budget is half your estimate

- Estimate carbon with the provider tool, or justify a lower-carbon region manually

- Four acceptable optimizations: right-size, cheaper storage tier, delete unused, scheduled shutdown

- Ground the monthly-active-user assumption in published Ghana population data

- Itemize the monthly cost: broker, time-series DB, compute, egress, with stated assumptions

- Pick one primary cloud for billable resources; keep the others empty

- Pull real cost by service with aws ce get-cost-and-usage and cross-check by tag

- Serverless - pay per function invocation, not per server

- Stop idle cloud resources to protect credits

- Tag and name every cloud resource with the team name

- Two extension ideas: a month-to-date spend warning script and a per-Prosit showback report

- Write the teardown plan now: resources, one named owner, 48-hour deadline after grades

**Found out by doing** (in `learnings/`)

- [Cost tracking and teardown: what keeps billing and what to delete by hand](../learnings/cost-tracking-and-teardown-checklist.md)

- [fck-nat instance versus managed NAT Gateway: about $3 versus $32 a month](../learnings/fck-nat-vs-nat-gateway.md)

## Related
- Lectures by week (map)

- SmartCity Accra brief and our scope (map)

- Labs 0–14 (map)

- Course facts (map)
