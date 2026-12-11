# Plan: Waste fill-rate prediction and collection routes

- **Issue:** #33
- **Owner:** Elise (`Elise-Oyi`)
- **Milestone:** Lab 13
- **Status:** done

## Goal
The brief's optimisation example, kept small and honest: when will each bin be full, and in what order should a truck collect the ones due?

## What gets built
- `ml/waste.py`: fill rate per bin (straight line through the current fill), due bins (at 90 % or full within the planning window), shortest round trip from the depot, backtest on past fills, route map.
- `ml/tests/test_waste.py`; `decisions/33-waste-routes.md`; a section in `ml/README.md`.

## Depends on
- #22 (bin readings in TimescaleDB), #18 (simulated bins).

## Done when
- Predict when each bin reaches 90 % full.
- Suggest a collection order for the bins due, with the reasoning explained.

## Evidence to capture
- `evidence/lab13/33-waste-run.sh`, `33-waste-run.txt`, `33-route.png` (12 h), `33-route-24h.png` (24 h).

## Not doing
- Road distances, real bin coordinates, AMA's depot, truck capacity: not available.
- A dashboard list of due bins and `bin_due` alerts: later.
