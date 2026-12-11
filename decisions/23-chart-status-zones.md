---
issue: 23
title: The dashboard judges each reading as normal, watch or danger, and says so in words
date: 2026-12-04
decided_by: Elise
status: accepted
---

## Context

The first live chart showed raw lines. Officials had to know on their own that 25 cm of water is fine and 57 µg/m³ of PM2.5 is not, and what a dashed line meant. Review of Phase B: "the charts are not very intuitive, I'm not sure how to interpret them."

## Options

1. Raw lines with one warning line (the first version).
2. **Answer "is it OK?" first:** a plain-words sentence, a card per sensor with a level word, an icon and a trend, green/amber/red zones behind the chart, and a "how to read this" line.

## Decision

Option 2, with these lines:

| Tab | Normal | Watch | Danger | Source |
|---|---|---|---|---|
| Flood | under 50 cm | 50–60 cm | 60 cm or more ("Flood warning") | `api/alerts.py` (#25): a warning opens at 60 cm and closes below 50 cm, so the chart and the alerts agree |
| Air (PM2.5) | up to 35.4 µg/m³ ("Acceptable") | 35.5–55.4 ("Sensitive groups at risk") | 55.5 or more ("Unhealthy") | US EPA PM2.5 categories |
| Bins | under 70 % ("OK") | 70–90 % ("Collect soon") | 90 % or more ("Collect now") | Team assumption |

- Trend compares the newest reading with the one about 15 minutes earlier. It counts as rising or falling past 3 cm (flood), 5 µg/m³ (air) or 3 % (bins).
- A level is always a word and an icon as well as a colour (design system rule).

## Consequences

- If `WARN_CM` or `CLEAR_CM` change in `api/alerts.py`, change `web/src/domains.ts` too, or the chart and the alerts will disagree.
- The EPA categories are defined on 24-hour averages; ours are one-minute readings, so the Air tab labels them "indicative only".
- The bin lines are an assumption until waste routes (#33) decide when a truck is sent; #33 should reuse or replace them.
