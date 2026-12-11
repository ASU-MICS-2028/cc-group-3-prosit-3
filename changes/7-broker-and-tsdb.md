---
issue: 7
title: Decide message broker and time-series DB (Lab 10 Part D)
date: 2026-11-29
pr: "#76"
in_charge: Eugene Sewor
reviewed_by: (waiting on Elise Kennedy-Angbo to co-sign the DB choice)
---

## What changed
- Added [`decisions/7-broker-and-tsdb.md`](../decisions/7-broker-and-tsdb.md) formalizing the Lab 10 Part D choice: **Eclipse Mosquitto 2.0** on EC2 `t3.micro` for the MQTT broker and **TimescaleDB 2.17 (PostgreSQL 16)** on EC2 `t3.medium` for the time-series and relational database.
- Filled in [`plans/7-l10-ingestion-decision.md`](../plans/7-l10-ingestion-decision.md) and updated its status in [`plans/README.md`](../plans/README.md).
- Indexed the decision in [`decisions/README.md`](../decisions/README.md) and this change file in [`changes/README.md`](./README.md).

## Why
Lab 10 Part D requires a documented one-page justification of the broker and time-series database against platform, sensor volume, and budget. Both `#12` (budget model) and `#29` (deploy time-series DB to AWS) listed `#7` as a pending dependency.

## How to check
```bash
python3 scripts/check_change_file.py --base origin/main --labels ""
python3 scripts/check_notes.py knowledge learnings
python3 -m unittest discover scripts/tests -v
```
- Confirm AWS `af-south-1` service availability (`iot` and `timestream` return `ParameterNotFound`; `kinesis` returns `kinesis`):
```bash
for s in iot timestream kinesis; do
  aws ssm get-parameter --region us-east-1 --name "/aws/service/global-infrastructure/regions/af-south-1/services/$s" --query Parameter.Value --output text || echo "$s not in af-south-1"
done
```
- Review [`decisions/7-broker-and-tsdb.md`](../decisions/7-broker-and-tsdb.md) for alignment with `#12`, `#22`, `#28`, and `#29`.

## AI use
- **Tool:** Antigravity
- **What it did:** Checked `af-south-1` service availability via AWS SSM global-infrastructure parameters (read-only), cross-referenced the team's contracts and `#12` budget model, and drafted `decisions/7-broker-and-tsdb.md`, `plans/7-l10-ingestion-decision.md`, this change file, and index updates.
- **Prompts / session summary:** Eugene asked to proceed with the evening plan (clear PR #74, then close `#7` and run `#10` cost audit).
- **What the person checked or changed:** Eugene set the scope, reviewed the decision summary and plan file during the session, and delegated drafting and AWS SSM service-availability checks to Antigravity; database co-sign and diff approval rest with @Elise-Oyi / teammates.

## Decisions made
- [`decisions/7-broker-and-tsdb.md`](../decisions/7-broker-and-tsdb.md)

## Not done
- Elise (`@Elise-Oyi`) co-signing the TimescaleDB choice via PR review.
- Provisioning the broker and TimescaleDB on AWS (`#28`, `#29`).
