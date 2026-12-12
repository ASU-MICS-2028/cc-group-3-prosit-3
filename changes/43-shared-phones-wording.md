---
issue: 43
title: Inclusion check: shared-phones wording now matches #94
date: 2026-12-11
pr: "(this PR)"
in_charge: Perfect Elorm Avugla
reviewed_by: (whoever approves this PR)
---

## What changed

- `docs/43-inclusion-check.md`: the "Shared phones" row and recommendation 5 said a sent report's text could not be cleared. Since #94 a sent report keeps only its number, category and date. Only reports still waiting or not accepted keep their text and location.

## Why

Joseph's review of #121 pointed out the note was out of date after #94.

## How to check
Read the "Shared phones" row and recommendation 5 in `docs/43-inclusion-check.md` next to `mobile/src/reports/outbox.ts` and `mobile/src/reports/deliver.ts` (what a sent item keeps).

## AI use
- **Tool:** Claude Code
- **What it did:** reworded the two places in the note, after Joseph's review.
- **Prompts / session summary:** asked to fix the shared-phones line.
- **What the person checked or changed:** Perfect said they checked all of it (told to Claude in the session on 11 Dec 2026) but gave no details of what they tried.

## Decisions made
- none

## Not done
- A "delete from this phone" button for waiting and not-accepted reports.
