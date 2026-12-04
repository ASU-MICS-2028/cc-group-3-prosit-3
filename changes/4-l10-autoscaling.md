---
issue: 4
title: Auto Scaling Group with target-tracking policies and live 2->4 scale-out evidence (Lab 10 Part A)
date: 2026-11-30
pr: "#85"
in_charge: Eugene Sewor
reviewed_by: (whoever approves this PR)
---

## What changed
- Captured live AWS Auto Scaling Group configuration, target-tracking policies (`ALBRequestCountPerTarget = 500` and `ASGAverageCPUUtilization = 70%`), and the 2 → 4 scale-out (which came after the load test ended) plus the scale-in, from `describe-scaling-activities` in [`evidence/lab10/4-asg-scaling-activities.txt`](../evidence/lab10/4-asg-scaling-activities.txt); config and alarms in [`evidence/lab10/4-asg-policy.txt`](../evidence/lab10/4-asg-policy.txt).
- Rendered live CloudWatch capacity & CPU saturation chart at [`evidence/lab10/4-cw-asg-scaleout.png`](../evidence/lab10/4-cw-asg-scaleout.png) and summarized findings in [`evidence/lab10/4-autoscaling-evidence.md`](../evidence/lab10/4-autoscaling-evidence.md).
- Updated [`plans/4-l10-autoscaling.md`](../plans/4-l10-autoscaling.md), [`plans/README.md`](../plans/README.md), and [`changes/README.md`](./README.md).

## Why
Lab 10 Part A requires a live metric-based Auto Scaling Group (min/max/target set) with captured policy and scale-out evidence in `evidence/lab10/`.

## How to check
```bash
# Inspect live ASG and policies (read-only):
AWS_PROFILE=ashesi-dev aws autoscaling describe-policies --region af-south-1 --auto-scaling-group-name smartcity-dev-api-asg

# Repo CI checks:
python3 scripts/check_change_file.py --base origin/main --labels ""
python3 scripts/check_notes.py knowledge learnings
python3 -m unittest discover scripts/tests -v
```

## AI use
- **Tool:** Antigravity
- **What it did:** Queried the live ASG policies, alarms, and scaling activities after the `#6` k6 ramp, rendered the CloudWatch PNG chart via `aws cloudwatch get-metric-widget-image`, scrubbed account IDs, and drafted `evidence/lab10/4-autoscaling-evidence.md`, `plans/4-l10-autoscaling.md`, and this change file.
- **Prompts / session summary:** Eugene directed running the load test, capturing Lab 10 evidence, and opening the corresponding PRs.
- **What the person checked or changed:** Eugene directed deploying and load-testing the Auto Scaling Group (1-4, target-tracking), reviewed the live 2->4 scale-out summary and plan file, and delegated evidence capture to Antigravity; diff approval rests with teammates.

## Decisions made
- none

## Not done
- Merging PR #79 (which carries the `infra/aws/modules/api_asg/` Terraform source).
