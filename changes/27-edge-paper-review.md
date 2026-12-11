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
- **What it did:** fetched a copy of the paper, read it, **drafted the whole review**, including the weaknesses it argues (two identical references, the Boeing 787 figure against its cited title, no evaluation of its own) and the links to our pipeline; checked the quotes and sums. On 11 Dec, after review (#106), it **rewrote the review** in plainer, first-person wording with the same facts and numbers, and reworded the Boeing sentence to say plainly that the cited article was not read.
- **Prompts / session summary:** asked to start #27; asked why we were doing it; then to continue.
- **What the person checked or changed:** Perfect said they checked everything in this change before approval (told to Claude in the session on 11 Dec 2026). No specific changes were reported.

## Decisions made
- none

## Not done
- The 11 Dec rewrite was done by Claude, not by Perfect. Perfect still needs to read the paper, edit the review so it is truly their own words, and say in the AI-use line what they changed.
- The sources the paper cites were not read; the Boeing point relies on the cited article's title only.
- Submission to the course (needs a person).
