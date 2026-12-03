# Lab 10 Part B (#5): Four Golden Signals CloudWatch Dashboard + working error-rate SNS alert + monthly budget.

data "aws_region" "current" {}

resource "aws_sns_topic" "alarms" {
  name = "${var.name_prefix}-alarms"
}

resource "aws_sns_topic_subscription" "email" {
  for_each  = toset(var.alarm_email_addresses)
  topic_arn = aws_sns_topic.alarms.arn
  protocol  = "email"
  endpoint  = each.value
}

# ---------- Alert 1 (Lab 10-B requirement): HTTP 5xx error rate > 5% for 5 minutes ----------
resource "aws_cloudwatch_metric_alarm" "alb_error_rate_high" {
  alarm_name          = "${var.name_prefix}-error-rate-over-5pct"
  alarm_description   = "SmartCity API 5xx error rate exceeded ${var.error_rate_threshold_pct}% over a 5-minute window (Lab 10-B)."
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 1
  threshold           = var.error_rate_threshold_pct
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alarms.arn]
  ok_actions          = [aws_sns_topic.alarms.arn]

  metric_query {
    id          = "error_rate"
    expression  = "IF(requests > 0, (target_5xx + elb_5xx) / requests * 100, 0)"
    label       = "5xx Error Rate (%)"
    return_data = true
  }

  metric_query {
    id = "requests"
    metric {
      metric_name = "RequestCount"
      namespace   = "AWS/ApplicationELB"
      period      = 300
      stat        = "Sum"
      dimensions = {
        LoadBalancer = var.alb_arn_suffix
        TargetGroup  = var.target_group_arn_suffix
      }
    }
  }

  metric_query {
    id = "target_5xx"
    metric {
      metric_name = "HTTPCode_Target_5XX_Count"
      namespace   = "AWS/ApplicationELB"
      period      = 300
      stat        = "Sum"
      dimensions = {
        LoadBalancer = var.alb_arn_suffix
        TargetGroup  = var.target_group_arn_suffix
      }
    }
  }

  metric_query {
    id = "elb_5xx"
    metric {
      metric_name = "HTTPCode_ELB_5XX_Count"
      namespace   = "AWS/ApplicationELB"
      period      = 300
      stat        = "Sum"
      dimensions = {
        LoadBalancer = var.alb_arn_suffix
      }
    }
  }
}

# ---------- Alert 2: ALB p95 latency > 2s ----------
resource "aws_cloudwatch_metric_alarm" "alb_latency_p95" {
  alarm_name          = "${var.name_prefix}-alb-latency-p95-high"
  alarm_description   = "ALB p95 latency exceeded 2s for 10 minutes."
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 2
  metric_name         = "TargetResponseTime"
  namespace           = "AWS/ApplicationELB"
  period              = 300
  extended_statistic  = "p95"
  threshold           = 2
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alarms.arn]
  ok_actions          = [aws_sns_topic.alarms.arn]

  dimensions = {
    LoadBalancer = var.alb_arn_suffix
    TargetGroup  = var.target_group_arn_suffix
  }
}

# ---------- Alert 3: Any unhealthy ALB target ----------
resource "aws_cloudwatch_metric_alarm" "alb_unhealthy_hosts" {
  alarm_name          = "${var.name_prefix}-alb-unhealthy-hosts"
  alarm_description   = "At least one SmartCity API target failed GET /alerts health checks."
  comparison_operator = "GreaterThanOrEqualToThreshold"
  evaluation_periods  = 2
  metric_name         = "UnHealthyHostCount"
  namespace           = "AWS/ApplicationELB"
  period              = 300
  statistic           = "Maximum"
  threshold           = 1
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alarms.arn]
  ok_actions          = [aws_sns_topic.alarms.arn]

  dimensions = {
    LoadBalancer = var.alb_arn_suffix
    TargetGroup  = var.target_group_arn_suffix
  }
}

# ---------- Alert 4: fck-nat instance health ----------
resource "aws_cloudwatch_metric_alarm" "nat_status_check" {
  alarm_name          = "${var.name_prefix}-nat-status-check-failed"
  alarm_description   = "fck-nat instance failed status checks; private-subnet egress is impacted."
  comparison_operator = "GreaterThanOrEqualToThreshold"
  evaluation_periods  = 2
  metric_name         = "StatusCheckFailed"
  namespace           = "AWS/EC2"
  period              = 60
  statistic           = "Maximum"
  threshold           = 1
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alarms.arn]
  ok_actions          = [aws_sns_topic.alarms.arn]

  dimensions = {
    InstanceId = var.nat_instance_id
  }
}

# ---------- Monthly AWS Budget guardrail for project=smartcity ----------
resource "aws_budgets_budget" "monthly" {
  name         = "${var.name_prefix}-monthly-budget"
  budget_type  = "COST"
  limit_amount = var.monthly_budget_critical_usd
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  cost_filter {
    name   = "TagKeyValue"
    values = [var.budget_tag_filter_value]
  }

  cost_types {
    include_tax          = true
    include_subscription = true
    include_credit       = false
    use_amortized        = false
  }

  dynamic "notification" {
    for_each = length(var.alarm_email_addresses) > 0 ? [1] : []
    content {
      comparison_operator        = "GREATER_THAN"
      threshold                  = (var.monthly_budget_warn_usd / var.monthly_budget_critical_usd) * 100
      threshold_type             = "PERCENTAGE"
      notification_type          = "FORECASTED"
      subscriber_email_addresses = var.alarm_email_addresses
    }
  }

  dynamic "notification" {
    for_each = length(var.alarm_email_addresses) > 0 ? [1] : []
    content {
      comparison_operator        = "GREATER_THAN"
      threshold                  = 100
      threshold_type             = "PERCENTAGE"
      notification_type          = "ACTUAL"
      subscriber_email_addresses = var.alarm_email_addresses
    }
  }
}

# ---------- CloudWatch Four Golden Signals Dashboard (#5) ----------
locals {
  dashboard_widgets = [
    # 1. LATENCY (avg + p95)
    {
      type = "metric", x = 0, y = 0, width = 12, height = 6
      properties = {
        region = data.aws_region.current.name
        title  = "Golden Signal 1: Latency (avg & p95, seconds)"
        view   = "timeSeries"
        period = 60
        metrics = [
          ["AWS/ApplicationELB", "TargetResponseTime", "LoadBalancer", var.alb_arn_suffix, "TargetGroup", var.target_group_arn_suffix, { label = "Avg latency (s)", stat = "Average" }],
          ["AWS/ApplicationELB", "TargetResponseTime", "LoadBalancer", var.alb_arn_suffix, "TargetGroup", var.target_group_arn_suffix, { label = "p95 latency (s)", stat = "p95", color = "#d62728" }],
        ]
      }
    },
    # 2. TRAFFIC (requests/min & req/s)
    {
      type = "metric", x = 12, y = 0, width = 12, height = 6
      properties = {
        region = data.aws_region.current.name
        title  = "Golden Signal 2: Traffic (requests/min & req/s)"
        view   = "timeSeries"
        period = 60
        metrics = [
          ["AWS/ApplicationELB", "RequestCount", "LoadBalancer", var.alb_arn_suffix, "TargetGroup", var.target_group_arn_suffix, { id = "req", label = "Requests / min", stat = "Sum" }],
          [{ expression = "req / 60", label = "Requests / sec", yAxis = "right" }],
        ]
      }
    },
    # 3. ERRORS (4xx, 5xx counts & 5xx rate %)
    {
      type = "metric", x = 0, y = 6, width = 12, height = 6
      properties = {
        region = data.aws_region.current.name
        title  = "Golden Signal 3: Errors (4xx, 5xx & 5xx rate %)"
        view   = "timeSeries"
        period = 60
        metrics = [
          ["AWS/ApplicationELB", "RequestCount", "LoadBalancer", var.alb_arn_suffix, "TargetGroup", var.target_group_arn_suffix, { id = "r", visible = false, stat = "Sum" }],
          ["AWS/ApplicationELB", "HTTPCode_Target_4XX_Count", "LoadBalancer", var.alb_arn_suffix, "TargetGroup", var.target_group_arn_suffix, { id = "e4", label = "Target 4xx", stat = "Sum", color = "#ff7f0e" }],
          ["AWS/ApplicationELB", "HTTPCode_Target_5XX_Count", "LoadBalancer", var.alb_arn_suffix, "TargetGroup", var.target_group_arn_suffix, { id = "e5", label = "Target 5xx", stat = "Sum", color = "#d62728" }],
          [{ expression = "IF(r > 0, e5 / r * 100, 0)", label = "5xx Rate (%)", yAxis = "right", color = "#9467bd" }],
        ]
      }
    },
    # 4. SATURATION — API ASG capacity & CPU
    {
      type = "metric", x = 12, y = 6, width = 12, height = 6
      properties = {
        region = data.aws_region.current.name
        title  = "Golden Signal 4: Saturation — API ASG CPU & Instance Count"
        view   = "timeSeries"
        period = 60
        metrics = [
          ["AWS/EC2", "CPUUtilization", "AutoScalingGroupName", var.asg_name, { label = "API ASG CPU (%)", stat = "Average" }],
          ["AWS/AutoScaling", "GroupInServiceInstances", "AutoScalingGroupName", var.asg_name, { label = "In-service instances", stat = "Average", yAxis = "right", color = "#2ca02c" }],
          ["AWS/AutoScaling", "GroupDesiredCapacity", "AutoScalingGroupName", var.asg_name, { label = "Desired capacity", stat = "Average", yAxis = "right", color = "#1f77b4" }],
        ]
      }
    },
    # SATURATION — TimescaleDB, Broker, Bridge, NAT CPU
    {
      type = "metric", x = 0, y = 12, width = 12, height = 6
      properties = {
        region = data.aws_region.current.name
        title  = "Saturation — TimescaleDB, Broker, Bridge & fck-nat CPU (%)"
        view   = "timeSeries"
        period = 60
        metrics = [
          ["AWS/EC2", "CPUUtilization", "InstanceId", var.db_instance_id, { label = "TimescaleDB CPU (%)", stat = "Average" }],
          ["AWS/EC2", "CPUUtilization", "InstanceId", var.broker_instance_id, { label = "Mosquitto CPU (%)", stat = "Average" }],
          ["AWS/EC2", "CPUUtilization", "InstanceId", var.bridge_instance_id, { label = "Bridge/Alerts CPU (%)", stat = "Average" }],
          ["AWS/EC2", "CPUUtilization", "InstanceId", var.nat_instance_id, { label = "fck-nat CPU (%)", stat = "Average" }],
        ]
      }
    },
    # ALB Target Health
    {
      type = "metric", x = 12, y = 12, width = 12, height = 6
      properties = {
        region = data.aws_region.current.name
        title  = "ALB Target Health (GET /alerts)"
        view   = "timeSeries"
        period = 60
        metrics = [
          ["AWS/ApplicationELB", "HealthyHostCount", "LoadBalancer", var.alb_arn_suffix, "TargetGroup", var.target_group_arn_suffix, { label = "Healthy", stat = "Average", color = "#2ca02c" }],
          ["AWS/ApplicationELB", "UnHealthyHostCount", "LoadBalancer", var.alb_arn_suffix, "TargetGroup", var.target_group_arn_suffix, { label = "Unhealthy", stat = "Maximum", color = "#d62728" }],
        ]
      }
    },
  ]
}

resource "aws_cloudwatch_dashboard" "golden_signals" {
  dashboard_name = "${var.name_prefix}-golden-signals"
  dashboard_body = jsonencode({ widgets = local.dashboard_widgets })
}
