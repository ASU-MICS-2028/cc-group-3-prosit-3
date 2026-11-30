---
issue: 80
title: The dashboard gets live readings over MQTT WebSockets with a read-only login
date: 2026-11-30
decided_by: Joseph and Elise (agreed on #75)
status: accepted
---

## Context

The dashboard (#23) first polls the API every 5 s. Each open dashboard then sends requests all day, even when nothing has changed, so the load grows with every viewer. Pushing a reading once to whoever is connected scales better. Browsers can't open a raw MQTT connection on 1883.

## Options

1. **Keep polling.** Needs nothing new, but the load grows with every open dashboard.
2. **Our own WebSocket server in the API.** It would subscribe to MQTT and pass readings on: new code to write and run.
3. **Mosquitto's built-in WebSocket listener.** No new code; one config line and one login.

## Decision

Option 3. The broker listens for MQTT over WebSockets on 9001, next to 1883, with the same users and ACL. A new `dashboard` login, created by `devices.py init`, may only read `accra/#`.

The dashboard's password ends up in the browser code, so anyone using the dashboard can find it. We accept that because:
- the login can only read;
- readings are open data anyway ([`docs/privacy.md`](../docs/privacy.md));
- it still keeps anonymous clients out, and `init` rotates it.

Polling stays as the fallback when the connection drops.

## Consequences

- AWS (#28, Eugene): serve the listener as `wss://` (TLS), never plain `ws://` over the internet. It can share the TLS setup planned for 8883 or go behind the load balancer on 443.
- The web build needs the broker address and the dashboard password as environment variables (Elise, #23 stage 2).
- Readings aren't retained, so a dashboard that opens loads the last hour from `GET /readings` and then adds live readings.
- If we ever want only signed-in officials to see live data, the public password is no longer enough. That would need per-user broker logins or the API's own sign-in.
