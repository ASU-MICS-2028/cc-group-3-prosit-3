---
issue: 32
title: Drift log scores the latest forecast per hour, replays the test period, and retrains after 3 days above 10.8
date: 2026-12-06
decided_by: Elise
status: accepted
---

## Context

Lab 13 Part E asks for the seed of drift monitoring: log predictions, join them to the readings measured later, and follow the error over time against a retrain threshold. The API logs every forecast it serves since #104 (`predictions`), but real Madina data stops on 2 Dec 2026, so live forecasts can't be scored for days.

## Options

1. **Where the scoring lives:** a database view, or only a Python script.
2. **Which forecasts count:** every logged one (the API logs 48 points per request, so hours people looked at often would weigh more), or **the latest forecast for each hour, separately for 1-24 h and 25-48 h ahead**.
3. **Retrain line:** the lab's placeholder 6.0; **10.8 µg/m³, the naive baseline's error in #30's test**; or 1.5 × the model's test error.
4. **Data:** wait for live forecasts; or **replay** the served model over past hours it never trained on, labelled as replay.
5. **How it's shown:** **a script with a report and chart** now; a dashboard panel later (#39).
6. **Replay label:** a `source` column (changes the API's table); or **a model_version suffix, "(replay)"**.

## Decision

The options in bold. Plus, after seeing the first chart:

- **Retrain when the 7-day average error is above 10.8 on 3 days in a row.** "Stays above" needed a number. On 20 Nov 2026 one hour measured 303.7 µg/m³ (pollution or a sensor fault; we can't tell), which lifted the 7-day average above the line for 2 days. A single spike shouldn't retrain the model; real drift keeps the average up.
- The forecast's start hour isn't stored in `predictions`. The view takes it as the first target hour minus one, because the API writes a forecast's 48 points in one statement with one `served_at`.

## Consequences

- Result for 21 Oct – 2 Dec 2026 (replay): mean daily error 8.2 (1-24 h) and 8.0 (25-48 h), close to #30's 7.2. Never more than 2 days in a row above the line: no retrain.
- Forecasts 1-24 h ahead were not more accurate than 25-48 h ahead: the model leans on daily patterns more than on the latest hour.
- The view must be added by hand (`db/drift.sql`), because it needs `predictions`, which the API creates at start-up.
- An origin column in `predictions` (suggested on #105) would make the view simpler and survive a change in how the API writes forecasts.
