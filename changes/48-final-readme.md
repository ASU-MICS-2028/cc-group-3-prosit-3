---
issue: 48
title: The README as the project's front page
date: 2026-12-15
pr: "(this PR)"
in_charge: Joseph Etse
reviewed_by: (whoever approves this PR)
---

## What changed
- `README.md`: rewritten as the finished project's front page, in the order of Joseph's README template: what we built and why, the numbers with their source files, how the parts fit (Mermaid), how the team split the work (Mermaid with issue numbers), the team, trust in the data, results and what they don't prove, the tests we ran on purpose, who is left out, the live apps, how to reproduce and run it, where things are, limits, and AI use.
- `docs/media/`: nine GIFs from the final presentation's animations (made from the evidence files), about 5.6 MB together, so the README isn't a wall of text.
- The lab progress badges and the "what's left" table are gone: the project is finished.

## Why
The lecturer asked for access so he can run it himself. The old README was a working page for the team during the labs.

## How to check
- Open the README on GitHub: both Mermaid diagrams render and every GIF plays.
- Every number has its source file linked next to it; every relative link resolves (`ls` each path).
- `.venv/bin/python -m unittest discover contracts/tests && .venv/bin/python -m unittest discover sensors/tests` runs in a few seconds, as the README says.

## AI use
- **Tool:** Claude Code
- **What it did:** wrote the README from the evidence files, plans, change files and docs; made the GIFs from the presentation's Remotion clips and the demo video; checked numbers and links.
- **Prompts / session summary:** Joseph asked to restructure the README with his README template after the final deck was rebuilt.
- **What the person checked or changed:** (Joseph fills in)

## Decisions made
- None.

## Not done
- Each teammate should check their own line in "The team" and say if anything is wrong.
- The live links stop working after teardown on 19 Dec; the README says so.
