---
issue: 12
title: Model the Makola pilot and project city-wide costs
date: 2026-11-23
in_charge: Elise (Elise-Oyi)
reviewed_by: See PR approvals
---

## What changed

Added the calculator export, pilot budget and half-budget tradeoffs, a city-wide projection, and a daily learning log.

## Why

Show the AMA how cloud costs could change as the pilot grows and what reliability the half-budget cuts would give up.

## How to check

Compare the pilot rows with the [calculator export](../evidence/lab11/12-budget-model.csv). Recalculate each city-wide row and the doubled-egress scenario from the [budget model](../evidence/lab11/12-budget-model.md).

## AI use

- **Tool:** Codex for the completion pass, following a prior AI handoff.
- **What it did:** Codex wrote the city-wide projection, draft journal, decision, learning note and change record, and clarified the pilot cost split.
- **Prompts / session summary:** Complete the prior agent's city-wide cost comparison and journal update for issue #12.
- **What the person checked or changed:** Made the budget decisions: the Makola pilot as the scope, the sensor count, 20 GB storage and option A for the broker; questioned the t3 instance sizes; asked for the notes to Eugene in the plan and a PR tag.

## Decisions made

- [Pilot scope and city-wide scaling assumptions](../decisions/12-makola-pilot-budget-assumptions.md)

## Not done

- Workload tests, calculator pricing for the city-wide scenario, and teammate confirmation of infrastructure assumptions.
