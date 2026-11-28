---
issue: 23
title: Shared admin season override and weather signals for the dashboard's default tab
date: 2026-11-28
decided_by: Elise (proposed; Joseph to vote, as it needs API and contract changes)
status: proposed
---

## Context

The dashboard picks its default tab by month (`23-live-chart-seasonal-default.md`). Weather does not follow the calendar: rain can come early, a dry spell can sit inside the rainy season, and the harmattan can start late. Officials need a way to correct the season, and the dashboard could use forecasts rather than the month alone.

## Options

**Season override**

1. **Per-browser setting:** a dropdown (Auto / Rainy / Harmattan / Dry) saved in each official's browser. Only web code, but each official sets it separately and others don't see the change.
2. **Shared admin setting (proposed):** an admin sets the season once; it is stored in the database and every dashboard follows it. Needs a new API path, a contract change, and a decision on who counts as an admin (API auth is still open in the contract).

**Predicting the weather**

1. **Train our own weather model:** not feasible. We have no weather sensors (no rain, wind or humidity), only effects of weather (drain level, dust, bins). A model trained on weeks of our data would lose to national forecasts.
2. **Use existing forecasts plus our own models (proposed):** a public weather forecast for Accra (for example Open-Meteo or Ghana Meteorological Agency data; terms and availability to be checked) for rain in the next 24 h, the PM2.5 forecast from #30 for air, and the rising-fast drain alert from #25 for floods.

## Decision (proposed)

Shared admin setting (option 2) and existing forecasts plus our models (option 2). The default tab is chosen by the first rule that applies:

1. A flood alert is open → Flood.
2. An admin has set the season → the admin's choice.
3. Rain is forecast in the next 24 h → Flood.
4. The PM2.5 forecast (#30) is above the guideline → Air.
5. Otherwise → season by month.

## Consequences

- **Not built in #23.** #23 ships rules 1 and 5 only. The rest waits for Joseph's vote and becomes its own issues.
- Rule 2 needs: an API path such as `GET/PUT /settings/season` and a table for it (Joseph, #31), a contract PR, and API sign-in so only admins can change it.
- Rule 3 adds an external service the system depends on; if it is down, the dashboard falls back to the next rule.
- Rule 4 waits for Elise's PM2.5 model (#30, Lab 13).
- If Joseph votes against the shared setting, the fallback is the per-browser dropdown, which needs no one else.
