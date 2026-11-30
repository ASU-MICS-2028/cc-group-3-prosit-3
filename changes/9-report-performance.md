---
issue: 9
title: Weekly report on performance optimisations grounded in Lab 10 data (500 words)
date: 2026-11-30
pr: "#87"
in_charge: Eugene Sewor
reviewed_by: (whoever approves this PR)
---

## What changed
- Added [`docs/9-performance-optimisations-report.md`](../docs/9-performance-optimisations-report.md), a ~500-word performance optimisations report grounded in our live Lab 10 AWS `af-south-1` load-test and CloudWatch measurements (`#4`, `#5`, `#6`).
- Updated [`plans/9-report-performance.md`](../plans/9-report-performance.md), [`plans/README.md`](../plans/README.md), and [`changes/README.md`](./README.md).

## Why
Fulfills issue `#9` (weekly report on performance optimisations) using real, measured numbers from the SmartCity deployment rather than estimates.

## How to check
```bash
wc -w docs/9-performance-optimisations-report.md
python3 scripts/check_change_file.py --base origin/main --labels ""
python3 scripts/check_notes.py knowledge learnings
python3 -m unittest discover scripts/tests -v
```

## AI use
- **Tool:** Antigravity
- **What it did:** Drafted `docs/9-performance-optimisations-report.md`, `plans/9-report-performance.md`, and this change file directly from our live `#6` k6 summary and CloudWatch metrics.
- **Prompts / session summary:** Eugene directed running the load test, writing the reports, and opening the PRs.
- **What the person checked or changed:** Eugene directed writing the 500-word performance optimisations report from the live Lab 10 measurements and delegated drafting to Antigravity; final wording and Canvas submission remain with Eugene / reviewing teammates.

## Decisions made
- none

## Not done
- Submitting the final report text on Canvas if still required by the instructor (requires a person).
