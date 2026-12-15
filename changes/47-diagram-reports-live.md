---
issue: 47
title: Data-flow diagram shows GET /reports as live
date: 2026-12-15
pr: "#147"
in_charge: Eugene Sewor
reviewed_by: Joseph (approved #147, 15 Dec)
---

## What changed
- `scripts/architecture_diagram.py`: the API box now lists `GET /reports` with the other admin-token routes. The text that said it was "on main, not yet deployed" is gone. The AMA dashboard box now lists citizen reports.
- `docs/architecture-smartcity.drawio` and `docs/architecture-smartcity-dataflow.png` were regenerated. The AWS page did not change.

## Why
The new API image went live on 15 Dec. `GET /reports` now returns 401 without the token and 200 with it. Joseph noticed that the diagram was out of date.

## How to check
- `python3 scripts/architecture_diagram.py docs/architecture-smartcity.drawio`, then open page 2. The API box lists `GET /reports, /alert-flags,` under the admin token.
- `curl -s -o /dev/null -w "%{http_code}\n" https://api-sc.agroconnect.space/reports` returns `401`.

## AI use
- **Tool:** Claude Code
- **What it did:** edited the two labels, regenerated the diagram and the PNG, and checked the export by eye.
- **Prompts / session summary:** Joseph pointed out the stale "not yet deployed" text, and Eugene asked for it to be fixed.
- **What the person checked or changed:** not filled in by Eugene before merge. Joseph's approval on #147 lists what was checked.
