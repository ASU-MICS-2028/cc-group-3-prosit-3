---
issue: 32
title: Drift log scores every forecast horizon, replays the test period, and retrains after 3 days above the best naive baseline
date: 2026-12-06
decided_by: Elise
status: accepted
---

## Context

Lab 13 Part E asks for the seed of drift monitoring: log predictions, join them to the readings measured later, and follow the error over time against a retrain threshold. The API logs every forecast it serves since #104 (`predictions`), but real Madina data stops on 2 Dec 2026, so live forecasts can't be scored for days.

## Options

1. **Where the scoring lives:** a database view, or only a Python script.
2. **Which forecasts count:** every logged row (the API logs 48 points per request, so repeated requests would count the same forecast many times); only the latest forecast per hour and range; or **every forecast once at every horizon, with repeats of the same forecast counted once**.
3. **Retrain line:** the lab's placeholder 6.0; 10.8 µg/m³ (the seasonal naive guess, "same hour yesterday", which the API served before #104); or **9.62 µg/m³, the best naive guess (mean of the last 24 h) in the model's test**.
4. **Data:** wait for live forecasts; or **replay** the served model over past hours it never trained on, labelled as replay.
5. **How it's shown:** **a script with a report and chart** now; a dashboard panel later (#39).
6. **Replay label:** a `source` column (changes the API's table); or **a model_version suffix, "(replay)"**.

## Decision

The options in bold. Retrain when the 7-day average error is above the line **3 days in a row**: a single spike lifts the average for a day or two; real drift keeps it up.

- The line and the start of the test period are read from the served model's note (`ml/models/pm25-forecast.json`: `test_mae_best_naive`, `test_from`), which `ml/train.py` writes. A retrain moves both with the model.
- The forecast's start hour isn't stored in `predictions`. The view takes it as the first target hour minus one, because the API writes a forecast's 48 points in one statement with one `served_at`.

## How this changed after review (PR #111, Joseph, 9 Dec)

The first version kept only the latest forecast per hour and range, which in practice scored only 1 h and 25 h ahead, and used 10.8 labelled as "the naive baseline". With 10.8 and that scoring, the report said "no drift". Corrected (Elise chose the stricter 9.62):

| | First version | Corrected |
|---|---|---|
| Forecasts scored | about 1,200 (1 h and 25 h ahead) | 17,034 (every horizon) |
| Mean error 1-24 h / 25-48 h | 7.96 / 7.83 | 7.73 / 7.80 |
| Retrain line | 10.8 (seasonal naive) | 9.62 (best naive) |
| Verdict | no drift | the rule fired 14–18 Nov and 20–24 Nov (5 days above, up to 11.4); back down to 6.3 by 2 Dec |

## Consequences

- Over 21 Oct – 2 Dec 2026 the model would have been flagged for retraining in mid-November, a stretch of high error that includes an hour measuring 303.7 µg/m³ on 20 Nov (pollution or a sensor fault; we can't tell). It recovered on its own, so a retrain then would mostly have chased a bad week.
- The error barely depends on how far ahead: 8.1 for 1-6 h, 7.6 for 7-24 h, 7.7-7.9 for 25-48 h. The nearest hours are not the best: the model leans on daily patterns (hour, yesterday, last week) more than on the latest reading. That's a lead for the next model, not a bug in the scoring.
- The view must be added by hand (`db/drift.sql`), because it needs `predictions`, which the API creates at start-up.
- An origin column in `predictions` would make the view simpler and survive a change in how the API writes forecasts.
