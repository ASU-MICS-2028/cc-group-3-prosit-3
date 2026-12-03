#!/usr/bin/env bash
# Lab 11 Part A (#10): read-only AWS cost audit for ICS 534 course projects
# (AgroConnect, HealthConnect, SmartCity) from Week 1 (2026-09-01) to 2026-11-30.
# Usage: AWS_PROFILE=ashesi-dev bash evidence/lab11/10-audit-spend.sh
set -euo pipefail

START="${START:-2026-09-01}"
END="${END:-2026-11-30}"
PROFILE_ARGS=()
if [[ -n "${AWS_PROFILE:-}" ]]; then
  PROFILE_ARGS=(--profile "$AWS_PROFILE")
fi

# Scope strictly to ICS 534 course workloads:
#   - af-south-1 (where AgroConnect and HealthConnect ran, including early untagged Sep/Oct spend)
#   - explicit course Project tags across regions (e.g. AgroConnect Amplify in eu-west-1, hc-lab6 in us-east-1)
# Gross UnblendedCost excludes Credits/Refunds so real resource burn is visible.
COURSE_FILTER='{"And":[{"Not":{"Dimensions":{"Key":"RECORD_TYPE","Values":["Credit","Refund"]}}},{"Or":[{"Dimensions":{"Key":"REGION","Values":["af-south-1"]}},{"Tags":{"Key":"Project","Values":["agroconnect","healthconnect","HealthConnect","hc-lab6","smartcity"]}}]}]}'
AF_FILTER='{"And":[{"Not":{"Dimensions":{"Key":"RECORD_TYPE","Values":["Credit","Refund"]}}},{"Dimensions":{"Key":"REGION","Values":["af-south-1"]}}]}'

python3 - "$START" "$END" "$COURSE_FILTER" "$AF_FILTER" "${PROFILE_ARGS[@]}" <<'PY'
import json, subprocess, sys
from collections import defaultdict

start, end, course_filter, af_filter = sys.argv[1:5]
profile_args = sys.argv[5:]

def aws(region, *args):
    cmd = ["aws", *profile_args, "--region", region, "--output", "json", *args]
    out = subprocess.check_output(cmd, text=True).strip()
    return json.loads(out) if out else {}

def ce(granularity, start_d, end_d, filt, group_by=None):
    args = [
        "ce", "get-cost-and-usage",
        "--time-period", f"Start={start_d},End={end_d}",
        "--granularity", granularity,
        "--metrics", "UnblendedCost",
        "--filter", filt,
    ]
    if group_by:
        args += ["--group-by", *group_by]
    return aws("us-east-1", *args)

print(f"Course AWS Cost Audit (gross UnblendedCost before credits): {start} to {end}")
print()

by_svc = ce("MONTHLY", start, end, course_filter, ["Type=DIMENSION,Key=SERVICE"])
tot_svc = defaultdict(float)
print("=== Monthly spend by service (USD) ===")
for r in by_svc["ResultsByTime"]:
    m = r["TimePeriod"]["Start"][:7]
    est = " (estimated MTD)" if r.get("Estimated") else ""
    rows = [(g["Keys"][0], float(g["Metrics"]["UnblendedCost"]["Amount"])) for g in r["Groups"]]
    rows = [(k, v) for k, v in rows if v >= 0.005]
    rows.sort(key=lambda x: -x[1])
    print(f"{m}{est}: ${sum(v for _, v in rows):.2f}")
    for k, v in rows:
        tot_svc[k] += v
        print(f"  ${v:7.2f}  {k}")

grand = sum(tot_svc.values())
print()
print("=== Total by service (Sep-Nov 2026) ===")
for k, v in sorted(tot_svc.items(), key=lambda x: -x[1]):
    print(f"  ${v:7.2f} ({100 * v / grand:5.1f}%)  {k}")
print(f"  TOTAL: ${grand:.2f}")

by_proj = ce("MONTHLY", start, end, course_filter, ["Type=TAG,Key=Project"])
tot_proj = defaultdict(float)
print()
print("=== Spend by Project tag (USD) ===")
for r in by_proj["ResultsByTime"]:
    m = r["TimePeriod"]["Start"][:7]
    for g in r["Groups"]:
        k = g["Keys"][0]
        v = float(g["Metrics"]["UnblendedCost"]["Amount"])
        if v >= 0.005:
            tot_proj[k] += v
            print(f"  {m}  ${v:7.2f}  {k}")
print("Total by tag:")
for k, v in sorted(tot_proj.items(), key=lambda x: -x[1]):
    print(f"  ${v:7.2f}  {k}")

daily = ce("DAILY", "2026-11-01", end, af_filter)
print()
print("=== Daily af-south-1 spend in Nov 2026 (USD) ===")
for r in daily["ResultsByTime"]:
    d = r["TimePeriod"]["Start"]
    v = float(r["Total"]["UnblendedCost"]["Amount"])
    print(f"  {d}: ${v:.2f}")

print()
print("=== Live resource check in af-south-1 (read-only) ===")
checks = [
    ("EC2 instances (non-terminated)", ["ec2", "describe-instances", "--filters", "Name=instance-state-name,Values=pending,running,stopping,stopped"], lambda d: sum(len(r["Instances"]) for r in d.get("Reservations", []))),
    ("RDS DB instances", ["rds", "describe-db-instances"], lambda d: len(d.get("DBInstances", []))),
    ("Load balancers (ELBv2)", ["elbv2", "describe-load-balancers"], lambda d: len(d.get("LoadBalancers", []))),
    ("NAT gateways (non-deleted)", ["ec2", "describe-nat-gateways", "--filter", "Name=state,Values=pending,available"], lambda d: len(d.get("NatGateways", []))),
    ("Elastic IPs", ["ec2", "describe-addresses"], lambda d: len(d.get("Addresses", []))),
    ("EBS volumes", ["ec2", "describe-volumes"], lambda d: len(d.get("Volumes", []))),
    ("Auto Scaling groups", ["autoscaling", "describe-auto-scaling-groups"], lambda d: len(d.get("AutoScalingGroups", []))),
    ("Manual RDS snapshots", ["rds", "describe-db-snapshots", "--snapshot-type", "manual"], lambda d: len(d.get("DBSnapshots", []))),
    ("Self-owned EBS snapshots", ["ec2", "describe-snapshots", "--owner-ids", "self"], lambda d: len(d.get("Snapshots", []))),
    ("ECR repositories", ["ecr", "describe-repositories"], lambda d: len(d.get("repositories", []))),
    ("Secrets Manager secrets", ["secretsmanager", "list-secrets"], lambda d: len(d.get("SecretList", []))),
    ("CloudWatch log groups", ["logs", "describe-log-groups"], lambda d: len(d.get("logGroups", []))),
    ("CloudWatch alarms", ["cloudwatch", "describe-alarms"], lambda d: len(d.get("MetricAlarms", []))),
    ("Non-default VPCs", ["ec2", "describe-vpcs"], lambda d: sum(1 for v in d.get("Vpcs", []) if not v.get("IsDefault"))),
]
for label, cmd, count_fn in checks:
    print(f"  {label}: {count_fn(aws('af-south-1', *cmd))}")
PY
