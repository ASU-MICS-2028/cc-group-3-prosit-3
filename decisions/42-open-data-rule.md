---
issue: 42
title: The open data portal publishes completed hourly neighbourhood figures only, under CC BY 4.0
date: 2026-12-06
decided_by: Elise
status: accepted
---

## Context

`/open-data/{domain}` and its portal page (#38) are for everyone: residents, journalists, researchers. The dashboard is for AMA officials and can show more. The privacy note (`docs/privacy.md`, #40) already says the sensors measure air, bins and drains, not people, and that open data stops at the neighbourhood. This decision fixes exactly what the portal may show, when, and on what terms.

## Options

1. **What:** raw readings per device; or **hourly figures per neighbourhood** (average, minimum, maximum, count).
2. **When:** live, including the hour still in progress; or **completed hours only**.
3. **Thin hours:** publish every hour, whatever it holds; or **hide hours with too few readings**.
4. **Licence:** none stated; **CC BY 4.0**; or a custom licence.
5. **Changing the rule:** the team alone; or **a decision file plus a check with the community**.

## Decision

The portal publishes, per domain (air quality, waste, flood):

| Published | Not published |
|---|---|
| Neighbourhood name | Device ids, exact sensor locations, anything finer than a neighbourhood |
| Hour (completed hours only, Accra time = UTC) | The hour still in progress |
| Average, minimum, maximum and number of readings | Minute-by-minute readings, battery levels, sequence numbers |
| Data source (simulator, device, OpenAQ) | Citizen reports, alert flags, admin settings, anything about people |

- **Thin hours are hidden:** an hour with fewer than half the readings expected is left out and marked "insufficient data". Each device is counted against its own usual rate: an hour with fewer than half of the device's usual readings per hour is hidden. That's 30 for our sensors, which report every minute, and 2 for the Madina OpenAQ sensor, which reports about 3 times an hour (`evidence/lab13/30-backfill-run.txt`). An average of a few readings can mislead more than it informs.
  - *Correction (review, 9 Dec):* an earlier draft said OpenAQ stations report an hourly average, so 1 reading was enough. The archive shows Madina reporting about every 17 minutes, so a cutoff of 1 would never hide anything. The rule is built in #109 (contract) and #110 (API and public page).
- **Licence: CC BY 4.0.** Anyone may use, share and adapt the data, crediting "AMA SmartCity Accra". OpenAQ readings also credit their original source, as OpenAQ asks.
- **Changing the rule:** adding a field or a finer level of detail needs a new decision file and a check with the community, for example the assembly members of the neighbourhoods concerned, before it ships.

## Consequences

- The current `/open-data` already groups per neighbourhood and drops device ids. It **does not yet** leave out the hour in progress or hide thin hours: that is follow-up work in #38, in `api/app.py` (Joseph's file, so he is tagged) and in the contract's `/open-data` description.
- Hidden hours mean gaps in the published series. The portal (#38) should say so instead of drawing a line across them.
- Because only neighbourhood totals are published, a neighbourhood with a single sensor of a kind still reveals that sensor's hourly figures. That is accepted: the sensors are on public bins, drains and air, not on homes.
- Applies only to the public portal. The officials' dashboard (#23) still shows per-sensor, minute-level data, behind the same API.
