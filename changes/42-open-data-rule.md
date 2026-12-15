---
issue: 42
title: Rule for what the open data portal may publish
date: 2026-12-06
pr: "(this PR)"
in_charge: Elise
reviewed_by: (whoever approves this PR)
---

## What changed

- `decisions/42-open-data-rule.md`: the public portal publishes completed hourly figures per neighbourhood (average, min, max, count, source), never device ids, exact locations, minute readings, battery, citizen reports or anything about people. Hours with fewer than half the expected readings are hidden. CC BY 4.0. Changes need a decision file and a community check.
- `plans/42-community-open-data-rule.md` filled in.

## Why

The portal (#38) is for everyone, so the line between "public" and "officials only" had to be written down before it's built.

## How to check

```bash
cat decisions/42-open-data-rule.md
```
Compare the "Published" column with what `GET /open-data/air_quality` returns today (see Consequences: two rules still need the API change in #38).

## AI use
- **Tool:** Claude Code
- **What it did:** laid out the five open questions with options and a recommendation each, checked the current `/open-data` code, and wrote the decision, plan and change file. It spotted that a fixed 30-readings minimum would hide all real OpenAQ data, so the rule counts against each source's expected rate. Its assumption that OpenAQ is hourly was wrong (Madina reports about every 17 minutes); review corrected the cutoff to 2.
- **Prompts / session summary:** Elise chose all five recommendations.
- **What the person checked or changed:** Chose all five recommended rules for what the portal may publish; accepted Joseph's correction of the thin-hour cutoff to 2 after review.

## Decisions made
- [What the open data portal may publish](../decisions/42-open-data-rule.md)

## Not done
- Enforcing "completed hours only" and "hide thin hours" in `/open-data`: #38.
- A consultation with the community: the rule requires one before any change; none has happened yet.
