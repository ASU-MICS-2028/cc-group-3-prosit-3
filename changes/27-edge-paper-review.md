---
issue: 27
title: Review of "Edge Computing: Vision and Challenges", tied to our pipeline
date: 2026-12-04
pr: "(this PR)"
in_charge: Perfect Elorm Avugla
reviewed_by: (whoever approves this PR)
---

## What changed

- `docs/27-edge-computing-paper-review.md`: a review of Shi et al. (2016) of about 1,000 words: its argument, strengths, weaknesses, one improvement, and what it means for our pipeline.
- `evidence/lab13/27-fact-check.txt`: the quotes searched in the paper's text and the sums recomputed.
- `docs/README.md`, the plan and indexes.

## Why

#27 is the Week 13 weekly report in the course description.

## How to check
Read the review next to the paper (https://doi.org/10.1109/JIOT.2016.2579198) and `evidence/lab13/27-fact-check.txt`. Our own numbers come from `evidence/lab12/20-*`, `learnings/mosquitto-drops-queued-messages-past-1000.md`, `decisions/7-broker-and-tsdb.md` and `docs/architecture.md`.

## AI use
- **Tool:** Claude Code
- **What it did:** fetched a copy of the paper, read it, **drafted the whole review**, including the weaknesses it argues (two identical references, the Boeing 787 figure against its cited title, no evaluation of its own) and the links to our pipeline; checked the quotes and sums. On 11 Dec, after review (#106), it drafted the review. Perfect then **rewrote it in their own words** (told to Claude on 11 Dec); Claude only changed "Decision 20/34/41" to "#20/#34/#41" (they are issue numbers) and added the title and header line.
- **Prompts / session summary:** asked to start #27; asked why we were doing it; then to continue.
- **What the person checked or changed:** Perfect said they checked everything in this change and rewrote the review in their own words (told to Claude in the session on 11 Dec 2026). No other specifics were reported.

## Decisions made
- none

## Not done
- The review is longer than the ~1,000 words the task asks for (about 2,000 with headings).
- The sources the paper cites were not read; the Boeing point relies on the cited article's title only.
- Submission to the course (needs a person).
