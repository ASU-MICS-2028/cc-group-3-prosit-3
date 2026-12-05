---
issue: 23
title: Weather for the dashboard comes from Open-Meteo, fetched by the browser
date: 2026-12-05
decided_by: Elise
status: accepted
---

## Context

Rule 3 of the default tab (decision 23-season-override-and-weather-signals, agreed with Joseph on PR #75) needs a rain forecast for Accra, and Elise asked for a small corner that shows the sky as it is: rain falling, sun shining. We have no weather sensors.

## Options

1. **Open-Meteo:** free for non-commercial use with no API key; hourly rain chance and amount, current WMO weather code, day/night. Data CC BY 4.0, link required. Limit 10,000 calls a day per IP.
2. **OpenWeatherMap:** needs an API key, which a browser can't keep secret.
3. **Ghana Meteorological Agency:** authoritative, but no public API we could find.

Who calls it: (A) the browser directly, cached 15 min; or (B) the team API, cached once for everyone (needs an API change).

## Decision

Open-Meteo, called by the browser (A), at most every 15 minutes, for Makola (5.549 N, 0.207 W).

- **Rain expected** = an hour in the next 24 h with a 60 % chance **and** 5 mm or more in total. Then Flood opens first, unless a flood alert or an admin's season says otherwise. The first version used "or"; on 5 Dec a near-certain drizzle (100 %, 2.8 mm) would have opened Flood, so Elise changed it to "and".
- The corner says **when** rain is likely ("Rain from 12:00"), not just a percentage, after "Rain 100%" was read as "raining now".
- The header shows a small animated sky (sun, moon and stars, clouds, rain, lightning) with the temperature and, when rain is likely, the hour it starts. The pill links to Open-Meteo, as the licence requires.
- If Open-Meteo can't be reached, the corner is hidden and rule 3 is skipped.

## Consequences

- Each official's browser contacts Open-Meteo (their IP address is visible to it). Moving the call into the API (option B) would hide that and cache once for everyone; worth doing before a real rollout.
- Free use covers education and public research. A paid city deployment would need Open-Meteo's commercial plan.
- `?sky=rain|storm|clear|cloudy|fog|drizzle` and `?night` preview each animation for demos.
