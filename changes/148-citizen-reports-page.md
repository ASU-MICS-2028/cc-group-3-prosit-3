---
issue: 148
title: Citizen reports get their own dashboard page
date: 2026-12-15
pr: "(this PR)"
in_charge: Eugene Sewor
reviewed_by: (whoever approves this PR)
---

## What changed
- New `web/src/pages/CitizenReportsPage.tsx`: the citizen reports list (admin-token unlock, 20-second refresh, district filter, pins on the 3D map), moved without changes from the Reports & SDG 11 page.
- `web/src/shell/nav.ts`, `Sidebar.tsx`, `App.tsx`: new "Citizen reports" menu item under Operations, just above "Resident flags", with a map-pin icon.
- `web/src/pages/ReportsSdgPage.tsx`: now only the AMA monthly report, SDG 11 and the open-data portal, which takes the full width. Its "Export report" JSON no longer includes citizen reports.

## Why
Reports sent from the citizen app were in a section of "Reports & SDG 11", where "Reports" meant the monthly report for AMA. Eugene looked for them under "Resident flags" and assumed they were missing. Citizen reports are day-to-day work for officials, so they now sit with the other operations pages.

## How to check
- `cd web && npx tsc -b --noEmit && npx vitest run && npm run build`: clean, 69 tests pass.
- Open the dashboard and pick "Citizen reports" in the sidebar. Unlock it with the admin token and the reports are listed. "Reports & SDG 11" no longer has a reports card.

## AI use
- **Tool:** Claude Code
- **What it did:** moved the section into its own page, added the menu item, ran the web checks and looked at both pages in a local preview.
- **Prompts / session summary:** Eugene asked why citizen reports were on the SDG page and asked for them to have their own page.
- **What the person checked or changed:** (Eugene fills in)
