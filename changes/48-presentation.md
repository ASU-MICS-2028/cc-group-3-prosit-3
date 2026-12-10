---
issue: 48
title: Final presentation outline and demo script
date: 2026-12-10
pr: "(this PR)"
in_charge: Joseph Etse
reviewed_by: (whoever approves this PR)
---

## What changed
- New `docs/48-presentation.md`:
  - A table mapping each piece of lecturer feedback from the Prosit 1 and Prosit 2 presentation sessions, and the Prosit 3 briefings, to the slide that answers it.
  - A timed 12-slide outline: about 10 minutes of slides plus a 4:30 demo video. Each slide has what to say, with numbers taken from committed evidence.
  - Likely questions with answers, for every member to rehearse.
  - The demo plan:
    - a 10 Dec checklist (redeploy, human test session, rehearsal, Canvas upload)
    - the recording script for the narrated backup video
- `plans/48-l14-presentation.md`: owner changed to Joseph (taken over from Perfect on 9 Dec), status "in progress", and the "What gets built", "Evidence" and "Not doing" sections filled in.

## Why
#48 is 25% of the Lab 14 deliverables, and the presentation is how the project is graded. The lecturer's earlier feedback was specific: use a "done / outstanding" format, pre-record the demo, include a security slide, cover scaling, and make sure every member can explain everything. The outline addresses each point.

## How to check
- Every number in the outline links to an evidence file or README in the repo.
- Items marked **[check]** depend on PRs that are still open (#75, #94/#95/#97, #107/#109/#110, #112) and on Eugene's redeploy.
- The slide deck itself is built from this outline. It is kept outside the repo and will be uploaded to Canvas with the report.

## AI use
- **Tool:** Claude Code
- **What it did:** drafted the outline, demo script and slide deck from the repo's docs and evidence. Subagents extracted the lecturer's feedback from Joseph's lecture transcripts.
- **Prompts / session summary:** Joseph asked for a slide outline and demo script, then for every point the lecturer praised or criticised in earlier presentations to be covered.
- **What the person checked or changed:** Joseph is presenting. He reviews the outline and deck and rehearses from them.

## Decisions made
- The recorded video is the primary demo, and live links are used only during questions. This follows the lecturer's instruction in Lecture 10.

## Not done
- Recording the demo video waits on Eugene's redeploy and on the open app PRs.
- Results of the human test session (10 Dec) go on slide 7.
