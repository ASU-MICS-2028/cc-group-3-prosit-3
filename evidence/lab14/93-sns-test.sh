#!/bin/bash
# #93 SNS email test: stop the DB ~3 min under light traffic so the error-rate alarm fires, then restore.
export AWS_PROFILE=ashesi-dev AWS_REGION=af-south-1
ASG=smartcity-dev-api-asg DB=i-0b4895df1a7994513 ALARM=smartcity-dev-error-rate-over-5pct
U=https://api-sc.agroconnect.space/readings/latest
ts() { date -u +%H:%M:%S; }
ssm() { id=$(aws ssm send-command --instance-ids $DB --document-name AWS-RunShellScript --parameters "commands=[\"$1\"]" --query Command.CommandId --output text)
        aws ssm wait command-executed --command-id $id --instance-id $DB 2>/dev/null
        aws ssm get-command-invocation --command-id $id --instance-id $DB --query StandardOutputContent --output text; }

# If anything below dies, never leave the DB stopped or the ASG's health checks off.
trap 'ssm "docker start timescaledb" >/dev/null; aws autoscaling resume-processes --auto-scaling-group-name $ASG --scaling-processes HealthCheck ReplaceUnhealthy' EXIT
echo "$(ts) suspend ASG HealthCheck/ReplaceUnhealthy (no instance churn while the DB is down)"
aws autoscaling suspend-processes --auto-scaling-group-name $ASG --scaling-processes HealthCheck ReplaceUnhealthy
echo "$(ts) before: $(curl -s -o /dev/null -w '%{http_code}' $U)"
echo "$(ts) docker stop timescaledb: $(ssm 'docker stop timescaledb')"
end=$(( $(date +%s) + 180 )); n=0; e=0
while [ $(date +%s) -lt $end ]; do c=$(curl -s -o /dev/null -w '%{http_code}' $U); n=$((n+1)); [ "${c:0:1}" = 5 ] && e=$((e+1)); sleep 1; done
echo "$(ts) during outage: $n requests, $e answered 5xx"
echo "$(ts) docker start timescaledb: $(ssm 'docker start timescaledb')"
for i in $(seq 60); do c=$(curl -s -o /dev/null -w '%{http_code}' $U); [ "$c" = 200 ] && break; sleep 5; done
echo "$(ts) API back: $c"
sleep 60  # let the target group see /alerts healthy before health checks resume
aws elbv2 describe-target-health --target-group-arn "$(aws elbv2 describe-target-groups --names smartcity-dev-tg --query 'TargetGroups[0].TargetGroupArn' --output text)" --query 'TargetHealthDescriptions[].TargetHealth.State' --output text
aws autoscaling resume-processes --auto-scaling-group-name $ASG --scaling-processes HealthCheck ReplaceUnhealthy
echo "$(ts) resumed ASG processes"
for i in $(seq 60); do s=$(aws cloudwatch describe-alarms --alarm-names $ALARM --query 'MetricAlarms[0].StateValue' --output text); [ "$s" = ALARM ] && break; sleep 20; done
echo "$(ts) alarm state: $s"
for i in $(seq 60); do s=$(aws cloudwatch describe-alarms --alarm-names $ALARM --query 'MetricAlarms[0].StateValue' --output text); [ "$s" = OK ] && break; sleep 30; done
echo "$(ts) alarm state: $s"
echo "== alarm history (UTC)"
aws cloudwatch describe-alarm-history --alarm-name $ALARM --history-item-type StateUpdate --max-items 4 --query 'AlarmHistoryItems[].[Timestamp,HistorySummary]' --output text
echo "== latest reading after restore"
curl -s $U | python3 -c 'import json,sys; d=json.load(sys.stdin); d=d.get("items",d) if isinstance(d,dict) else d; print(max(r["ts"] for r in d))'
