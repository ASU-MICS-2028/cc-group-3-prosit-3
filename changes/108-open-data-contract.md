---
issue: 108
title: "Contract: /open-data follows the open data rule, plus a public page"
date: 2026-12-06
pr: "(this PR)"
in_charge: Joseph Etse
reviewed_by: (whoever approves this PR)
---

## What changed
- **`contracts/api.openapi.yaml`:**
  - **New `GET /open-data`:** a public HTML page about the datasets.
  - **`/open-data/{domain}` now returns `OpenDataHour`.** That's the neighbourhood, hour, average, minimum, maximum, count and `sources`, with no `device_id`.
  - **The endpoint's description adds the rule:** completed hours only, and thin device-hours dropped before combining. The old "omitted in /open-data" note on `HourlyAggregate` goes.
- **`decisions/108-open-data-contract.md`:** how the contract follows [decision 42](../decisions/42-open-data-rule.md), the thin-hour cutoff in particular.

## Why
Decision 42 (#107) sets the rule, and #38 builds it. Under CONTRIBUTING, the contract change comes first, in its own PR.

## How to check
```bash
python3 -m unittest discover contracts/tests -v
```
Read the `/open-data` paths and `OpenDataHour` in `contracts/api.openapi.yaml` beside decision 42.

## AI use
- **Tool:** Claude Code
- **What it did:** drafted the contract change, the decision and this file.
- **Prompts / session summary:** Joseph agreed to take #38 after reviewing Elise's #107.
- **What the person checked or changed:** Joseph skims every file produced.

## Decisions made
- `decisions/108-open-data-contract.md` (proposed)

## Not done
- The code. That's #38, which is stacked on this PR.
