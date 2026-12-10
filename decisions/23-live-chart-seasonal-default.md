---
issue: 23
title: Live chart shows flood first, picks its default tab by season, and polls before moving to WebSockets
date: 2026-11-28
decided_by: Elise
status: accepted
---

## Context

The dashboard has room for one main chart at a time, but SmartCity covers three domains. What matters most to AMA officials changes through the year: drains in the rains, dust in the harmattan. Lab 12 Part D needs a chart that updates as readings arrive, and Joseph's API (#31) serves plain HTTP only.

## Options

1. **Which chart:** flood drain level, PM2.5 or bin fill. Drains rise within minutes in a storm, so a short demo shows real movement; PM2.5 and bins change over hours or days.
2. **Default tab:** always the same, or chosen by season.
3. **Live updates:** poll the API every few seconds, or push with WebSockets. Polling works with the API as it is. WebSockets are instant, but need new server code or Mosquitto's WebSocket listener, a read-only MQTT login for the dashboard (a contract change), and an extra AWS port.

## Decision

- Tabs for Flood, Air and Bins, each a line per device over the last hour. Flood draws the 60 cm warning line from #25.
- The default tab follows Ghana's seasons in the south: **Flood** in the major (Apr–Jul) and minor (Sep–Nov) rains, **Air** in the harmattan (Dec–Feb), **Bins** in the drier gaps (Mar, Aug). If any flood alert is open, Flood opens first whatever the month.
- **Stage 1:** poll every 5 s. **Stage 2:** WebSockets through Mosquitto, in a later issue. Sensors report every 10–60 s and drains rise over minutes, so 5 s polling is fast enough for officials. Staging keeps the Lab 12 chart independent of changes by others.

## Consequences

- Month ranges are approximate and the same for every year; a wet harmattan still shows Air by default unless a flood alert is open.
- Stage 2 needs a contract PR (dashboard MQTT login, subscribe-only), a broker config change (Joseph) and an AWS port (Eugene).
- Polling adds about one request per device per 5 s per open dashboard. That is small for a handful of officials, but stage 2 should replace it before many people use it.
