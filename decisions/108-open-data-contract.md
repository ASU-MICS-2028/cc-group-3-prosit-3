---
issue: 108
title: How /open-data follows the open data rule; a public page at /open-data
date: 2026-12-06
decided_by: Joseph (proposed; Elise to agree, as owner of decision 42)
status: proposed
---

## Context

[Decision 42](42-open-data-rule.md) sets what the public portal may publish. The contract still describes the old `/open-data/{domain}`: it has no source, shows the hour in progress and shows every hour however thin. #38 asks for a public page that explains the datasets, and nothing in the contract serves one.

## Options

1. **"Thin hour" cutoff:** a fixed number per source; or **half of each device's own usual count** (its median per hour over the requested period). A fixed number per source is wrong when a source's rate changes. The Madina OpenAQ sensor reports about 3 times an hour, not once. The median adapts by itself.
2. **Where the cutoff applies:** to the neighbourhood total; or **to each device before combining**. If it applied to the total, one healthy sensor would hide a broken one in the same neighbourhood.
3. **Source:** one value per row; or **a list** (`sources`). A neighbourhood can mix a simulator and an OpenAQ station.
4. **Public page:** inside the officials' dashboard (`web/`); or **a static page the API serves at `/open-data`**. The API's page is public, has no login and goes live with the API.

## Decision

The options in **bold**. `/open-data/{domain}` returns `OpenDataHour` rows for completed hours only, after dropping thin device-hours. Each row has `sources` and no `device_id`. `GET /open-data` returns an HTML page that lists the three datasets, what each field means, the rule and the CC BY 4.0 licence.

## Consequences

- **Rows are left out, not flagged.** Clients see a gap where an hour was too thin. The page says so, as decision 42 asks.
- **The median needs enough hours to mean something.** A request for one hour judges each device against itself. That's harmless, because a single hour is its own median.
- **Who it affects:** Elise (portal, dashboard), who should agree before this is accepted, and Pea, if the app ever shows open data.
