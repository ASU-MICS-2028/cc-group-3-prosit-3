---
issue: 48
title: Docs say the flags list and SDG 11 view are live
date: 2026-12-14
pr: "(this PR)"
in_charge: Joseph Etse
reviewed_by: (whoever approves this PR)
---

## What changed
- `docs/architecture.md`: the dashboard row now names the resident flags panel (#127) and the SDG 11 panel (#128), and the "flags don't show on the dashboard" gap is gone.
- `changes/41-alert-flags-app.md`: the "Not done" bullet about the dashboard is struck through and points to #127.

## Why
#127 and #128 merged on 14 Dec and Eugene redeployed the dashboard: both buttons are in the live build at dashboard-sc.agroconnect.space. The docs still said otherwise, a day before the presentation.

## How to check
- Open https://dashboard-sc.agroconnect.space: "Resident flags" and "SDG 11" are in the header.

## AI use
- **Tool:** Claude Code
- **What it did:** checked the live dashboard's built code for both panels and corrected the two docs.
- **Prompts / session summary:** Joseph asked how things looked after Eugene merged #123, #126, #127 and #128.
- **What the person checked or changed:** (Joseph fills in)

## Decisions made
- None.

## Not done
- None.
