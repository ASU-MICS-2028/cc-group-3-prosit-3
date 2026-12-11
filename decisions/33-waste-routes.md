---
issue: 33
title: Bins are due when full within one shift; the route is the shortest round trip, tried in every order
date: 2026-12-07
decided_by: Elise
status: accepted
---

## Context

The brief's optimisation example, "kept small and honest" (#33): predict when each bin will be full and suggest a collection order with the reasoning. We have four simulated bins in three neighbourhoods, known only by neighbourhood, and a few days of readings broken by our own simulator restarts and laptop sleep.

## Options

1. **Prediction:** a straight line through the current fill; or a machine-learning model.
2. **Due:** "reaches 80 %" (the plan's example); or **at 90 % now, or reaching it within one 12-hour shift**, matching the dashboard's "collect now" line (decision 23-chart-status-zones).
3. **Route:** nearest next stop; or **every order, keep the shortest** (exact for a handful of stops).
4. **Delivery:** **a script with a report and map**; or a dashboard list as well, now.

## Decision

The options in bold, and a straight line for prediction: a steady fill doesn't need more, and officials can follow "4 %/h, so full in 3 hours". Plus, after the first run on real readings:

- **A fill also ends at a gap over 30 minutes or a jump up over 5 points in one reading.** Our history had a 30-hour gap and two restarts; one line drawn across them gave Jamestown 0.29 %/h instead of about 2.5. Real sensors go off and reboot too.
- **The truck starts and ends at Makola** (central) until AMA's real depot is known.
- **Distances are straight lines between approximate neighbourhood centres**, said on every map.
- **`--shift` sets the planning window.** The evidence shows 12 h and 24 h. On 7 Dec the 12 h plan had only a bin at the depot (no trip), which is why the 24 h plan was added.

## Consequences

- Time to full is counted from now, not from the bin's last reading, and a bin silent for 30 minutes is flagged: it keeps filling while we can't see it (Joseph's review). A bin with too few readings borrows its previous fill's rate. A neighbourhood with no known position is skipped with a warning.
- Backtest on 10 Dec 2026: 72 hourly checks, mean error 0.7 h (on 7 Dec, with one completed fill: 10 checks, 5.1 h). The simulator fills steadily, which flatters a straight line; real bins fill unevenly (market days), so expect larger errors.
- Every-order search is exact up to 7 stops; beyond that, nearest-next, which can be longer.
- Real use needs bin coordinates, road distances, the real depot and truck capacity, none of which we have.
- The dashboard list of due bins, and `bin_due` alerts (already in the contract's `Alert.kind`), are left for later.
