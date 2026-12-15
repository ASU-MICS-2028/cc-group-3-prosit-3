---
issue: 33
title: Bin fill prediction and the shortest collection round trip
date: 2026-12-07
pr: "(this PR)"
in_charge: Elise
reviewed_by: (whoever approves this PR)
---

## What changed

- `ml/waste.py`: for each bin, a straight line through the current fill gives its rate and when it will reach 90 %. A bin is due at 90 % now or within the planning window (`--shift`, default 12 h). The route is the shortest round trip from the depot through the due neighbourhoods, trying every order. A backtest scores the method on past fills. Writes a report and a route map.
- A fill ends when a bin is emptied (drop of 20 points), and also at a gap over 30 minutes or a jump up over 5 points (sensor off or restarted).
- After Joseph's review: time to full is counted from now, and bins without a reading for 30 minutes are flagged silent (a bin at 30 % that went quiet 20 h ago is due, not "fine"); a bin with too few readings in its current fill borrows the previous fill's rate; a neighbourhood with no known position is left out of the route with a warning instead of crashing; the backtest uses the raw last reading, like the live path.
- `ml/tests/test_waste.py` (12 tests, including the three review cases), a section in `ml/README.md`, `decisions/33-waste-routes.md`.

## Why

#33: the brief's optimisation example, small and honest, with the reasoning shown.

## How to check

```bash
ml/.venv/bin/python -m unittest discover ml/tests -v
bash evidence/lab13/33-waste-run.sh   # pipeline and simulator running, 10+ minutes of readings
```

Result on 10 Dec 2026 (`evidence/lab13/33-waste-run.txt`), just after a simulator restart:
- Every bin borrowed its previous fill's rate: 6.1, 4.0, 3.0 and 2.5 %/h, the simulator's 6, 4, 3 and 2.5.
- Next 12 h: Nima due (59 %, full in 10.4 h): Makola → Nima → Makola (`33-route.png`).
- Next 24 h: the two Makola bins and Nima due, same round (`33-route-24h.png`).
- Backtest: 72 hourly checks on completed fills, mean error 0.7 h. A steady simulator still flatters a straight line.

## AI use
- **Tool:** Claude Code
- **What it did:** laid out the options, wrote the script, tests, maps and docs, and ran them. The first real run was wrong (Jamestown at 0.29 %/h, a backtest error of 82 h, a 72 h window that missed the only completed fill, a skipped backtest): it traced these to simulator restarts and a 30-hour gap in the data and to its own loop, and fixed them. It also added the 24 h plan when the 12 h one had no route to show.
- **Prompts / session summary:** Elise chose all four recommendations and reviewed the rule for gaps and restarts and the honest backtest.
- **What the person checked or changed:** Chose the recommended options (fill rate from the last emptying, 30-minute silence rule, shortest round trip); reviewed the results and the route map before the PR; asked for Joseph's review fixes to be applied.

## Decisions made
- [Bins due within one shift; shortest round trip in every order](../decisions/33-waste-routes.md)

## Not done
- Road distances, real bin coordinates, AMA's depot, truck capacity.
- A dashboard list of due bins and `bin_due` alerts.
- `ml/tests` isn't in CI.
