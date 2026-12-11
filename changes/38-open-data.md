---
issue: 38
title: Open data endpoint by the open data rule, and the public page
date: 2026-12-06
pr: "(this PR)"
in_charge: Joseph Etse
reviewed_by: (whoever approves this PR)
---

## What changed
- **`api/app.py` `/open-data/{domain}`** follows [decision 42](../decisions/42-open-data-rule.md) and [decision 108](../decisions/108-open-data-contract.md):
  - It returns completed hours only.
  - It drops a device's hour when it has fewer than half that device's median readings per hour over the requested period.
  - It combines devices per neighbourhood, weighted by reading count.
  - Each row has `sources`, taken from each device's latest reading by one index lookup per device.
- **`GET /open-data`** serves `api/open-data.html`, a plain page with no scripts. It lists the three datasets with links, explains each field and the rule, and gives the CC BY 4.0 licence and the OpenAQ credit.
- **Packaging:** `Dockerfile` and `.dockerignore` ship the page.
- **Tests and docs:** one page test in `api/tests` and the path table in `api/README.md`.

## Why
#38 asks for open data and a public page. Decision 42 (Elise) says what may be published, and decision 108 (#109) puts it in the contract.

## How to check
```bash
.venv/bin/python -m unittest discover api/tests -v
PY=.venv/bin/python bash evidence/lab14/38-open-data-run.sh   # Docker and ingest/.env
```
The run uses two test devices: a simulator reporting every minute and an OpenAQ station every 20 minutes. Each gets one thin hour.
- Hours 00 and 01 come from both devices.
- Hour 02 drops OpenAQ's single reading, so only the simulator counts.
- Hour 03 drops the simulator's 10 readings, so only OpenAQ counts.
- The hour in progress is left out.
- All 22 rows match `OpenDataHour` in the contract.
- `GET /open-data` returns the HTML page.
- An unknown domain returns 404.

## AI use
- **Tool:** Claude Code
- **What it did:** wrote the query, the page, the tests, the docs and the evidence script, and ran the evidence against TimescaleDB in Docker.
- **Prompts / session summary:** Joseph took #38 over from Elise after reviewing her #107.
- **What the person checked or changed:** Joseph skims every file produced.

## Decisions made
- None new. This builds decisions 42 and 108.

## Not done
- **CSV downloads.** The endpoint returns JSON only.
- **A device whose last reading is more than 90 days old** has no raw readings left, so it adds no `sources` entry. That only matters for devices that have been dead for 3 months.
- **The live AWS API** gets this when Eugene next redeploys from `main`.
