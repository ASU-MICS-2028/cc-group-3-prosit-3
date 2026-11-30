---
issue: 81
title: One shared season setting, changed with an admin token until the API has sign-in
date: 2026-11-30
decided_by: Joseph and Elise (agreed on #75)
status: accepted
---

## Context

The dashboard (#23) picks its default tab by month. Weather doesn't follow the calendar, so officials need to correct the season, and every dashboard should follow the correction. That's the first time anyone changes data through the API, apart from residents sending reports. The contract leaves sign-in "decided later", and nobody has designed it yet.

## Options

1. **A per-browser dropdown.** Needs nothing from the API, but each official sets it separately.
2. **A shared setting behind per-person sign-in.** The right end state, but it means designing accounts and sign-in now.
3. **A shared setting behind one admin token.** The server holds `ADMIN_TOKEN`; a `PUT` must send it as `Authorization: Bearer <token>`.

## Decision

Option 3. `GET /settings/season` is open to everyone and returns `auto` until an admin sets something. `PUT /settings/season` takes `{"season": "auto" | "rainy" | "harmattan" | "dry"}` and needs the admin token.

- The token comes from `ADMIN_TOKEN`: `ingest/.env` locally, Secrets Manager on AWS. If it isn't set, every `PUT` is refused.
- The admin **types the token into the dashboard**. It must never go into the web build (unlike the dashboard's MQTT password, decision 80, which can only read).
- The API compares tokens in constant time (`hmac.compare_digest`) and checks the token before it reads the body or touches the database.

## Consequences

- "Admin" means whoever holds the token. We can't tell who changed the season, only when (`updated_at`).
- Changing the token means changing the secret and restarting the API; every admin then needs the new one.
- Per-person sign-in can replace the token later without changing the path or the body.
- On AWS the API must only be reached over HTTPS, or the token crosses the network in plain text (#35).
