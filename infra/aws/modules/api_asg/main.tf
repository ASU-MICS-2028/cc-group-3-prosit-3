# SmartCity API Auto Scaling Group (#4, #35).
# Pulls the unified smartcity image from ECR, reads the DB password from Secrets Manager,
# and scales 1-4 instances using target-tracking on ALBRequestCountPerTarget and average CPU.

resource "aws_cloudwatch_log_group" "api" {
  name              = "/${var.name_prefix}/api"
  retention_in_days = var.log_retention_days
}

data "aws_iam_policy_document" "ec2_assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["ec2.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "api" {
  name               = "${var.name_prefix}-api-role"
  assume_role_policy = data.aws_iam_policy_document.ec2_assume.json
}

resource "aws_iam_role_policy_attachment" "api_ssm" {
  role       = aws_iam_role.api.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

data "aws_iam_policy_document" "api_access" {
  statement {
    actions   = ["ecr:GetAuthorizationToken"]
    resources = ["*"]
  }
  statement {
    actions   = ["ecr:BatchGetImage", "ecr:GetDownloadUrlForLayer", "ecr:BatchCheckLayerAvailability"]
    resources = [var.ecr_repository_arn]
  }
  statement {
    actions   = ["secretsmanager:GetSecretValue"]
    resources = [var.db_password_secret_arn, var.admin_token_secret_arn]
  }
  statement {
    actions   = ["logs:CreateLogStream", "logs:PutLogEvents", "logs:DescribeLogStreams"]
    resources = [aws_cloudwatch_log_group.api.arn, "${aws_cloudwatch_log_group.api.arn}:*"]
  }
}

resource "aws_iam_role_policy" "api_access" {
  name   = "${var.name_prefix}-api-access"
  role   = aws_iam_role.api.id
  policy = data.aws_iam_policy_document.api_access.json
}

resource "aws_iam_instance_profile" "api" {
  name = "${var.name_prefix}-api-profile"
  role = aws_iam_role.api.name
}

locals {
  awscli_arch = var.cpu_arch == "arm64" ? "aarch64" : "x86_64"
  image_ref   = startswith(var.image_tag, "sha256:") ? "${var.ecr_repository_url}@${var.image_tag}" : "${var.ecr_repository_url}:${var.image_tag}"

  user_data = <<-EOT
    #!/bin/bash
    set -euxo pipefail
    export DEBIAN_FRONTEND=noninteractive

    apt-get update -y
    apt-get install -y ca-certificates curl gnupg unzip jq

    install -m 0755 -d /etc/apt/keyrings
    curl -fsSL https://download.docker.com/linux/ubuntu/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
    chmod a+r /etc/apt/keyrings/docker.gpg
    CODENAME=$(. /etc/os-release; echo $VERSION_CODENAME)
    echo "deb [arch=${var.cpu_arch} signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu $CODENAME stable" > /etc/apt/sources.list.d/docker.list
    apt-get update -y
    apt-get install -y docker-ce docker-ce-cli containerd.io
    systemctl enable --now docker

    curl -fsSL "https://awscli.amazonaws.com/awscli-exe-linux-${local.awscli_arch}.zip" -o /tmp/awscliv2.zip
    unzip -q /tmp/awscliv2.zip -d /tmp
    /tmp/aws/install

    REGION="${var.region}"
    REPO="${var.ecr_repository_url}"
    IMAGE="${local.image_ref}"

    aws ecr get-login-password --region "$REGION" | docker login --username AWS --password-stdin "$REPO"
    for i in 1 2 3 4 5 6; do
      docker pull "$IMAGE" && break || sleep 15
    done

    TOKEN=$(curl -sX PUT "http://169.254.169.254/latest/api/token" -H "X-aws-ec2-metadata-token-ttl-seconds: 60")
    INSTANCE_ID=$(curl -s -H "X-aws-ec2-metadata-token: $TOKEN" http://169.254.169.254/latest/meta-data/instance-id)

    set +x
    RAW_DB=$(aws secretsmanager get-secret-value --region "$REGION" --secret-id "${var.db_password_secret_arn}" --query SecretString --output text)
    DB_PASS=$(printf '%s' "$RAW_DB" | jq -r 'if type=="object" and has("password") then .password else . end' 2>/dev/null || printf '%s' "$RAW_DB")
    ADMIN_TOKEN=$(aws secretsmanager get-secret-value --region "$REGION" --secret-id "${var.admin_token_secret_arn}" --query SecretString --output text || true)
    DB_URL="postgresql://${var.db_user}:$DB_PASS@${var.db_host}:5432/${var.db_name}"

    docker rm -f api 2>/dev/null || true
    docker run -d --restart=always --name api \
      -p ${var.app_port}:${var.app_port} \
      --log-driver=awslogs \
      --log-opt awslogs-group="${aws_cloudwatch_log_group.api.name}" \
      --log-opt awslogs-region="$REGION" \
      --log-opt awslogs-stream="$INSTANCE_ID" \
      -e PORT="${var.app_port}" \
      -e DATABASE_URL="$DB_URL" \
      -e ADMIN_TOKEN="$ADMIN_TOKEN" \
      "$IMAGE"
    set -x
  EOT
}

resource "aws_launch_template" "api" {
  name_prefix   = "${var.name_prefix}-api-lt-"
  image_id      = var.ami_id
  instance_type = var.instance_type

  iam_instance_profile {
    name = aws_iam_instance_profile.api.name
  }

  vpc_security_group_ids = [var.app_security_group_id]

  block_device_mappings {
    device_name = "/dev/sda1"
    ebs {
      volume_type = "gp3"
      volume_size = 16
      encrypted   = true
    }
  }

  metadata_options {
    http_tokens                 = "required"
    http_put_response_hop_limit = 2
  }

  user_data = base64encode(local.user_data)

  tag_specifications {
    resource_type = "instance"
    tags          = { Name = "${var.name_prefix}-api" }
  }

  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_autoscaling_group" "api" {
  name                      = "${var.name_prefix}-api-asg"
  min_size                  = var.min_size
  max_size                  = var.max_size
  desired_capacity          = var.desired_capacity
  vpc_zone_identifier       = var.private_subnet_ids
  target_group_arns         = [var.target_group_arn]
  health_check_type         = "ELB"
  health_check_grace_period = 300
  enabled_metrics           = ["GroupDesiredCapacity", "GroupInServiceInstances", "GroupMinSize", "GroupMaxSize"]

  launch_template {
    id      = aws_launch_template.api.id
    version = "$Latest"
  }

  instance_refresh {
    strategy = "Rolling"
    preferences {
      min_healthy_percentage = 100
      max_healthy_percentage = 200
      instance_warmup        = 180
    }
  }

  tag {
    key                 = "Name"
    value               = "${var.name_prefix}-api"
    propagate_at_launch = true
  }
}

# Lab 10 Part A (#4): target-tracking on ALB request count per target (IO-bound API)
resource "aws_autoscaling_policy" "request_count" {
  name                   = "${var.name_prefix}-requests-per-target"
  autoscaling_group_name = aws_autoscaling_group.api.name
  policy_type            = "TargetTrackingScaling"

  target_tracking_configuration {
    predefined_metric_specification {
      predefined_metric_type = "ALBRequestCountPerTarget"
      resource_label         = "${var.alb_arn_suffix}/${var.target_group_arn_suffix}"
    }
    target_value = var.requests_per_target_target_value
  }
}

# Secondary CPU target-tracking policy (70% average CPU) so CPU-heavy forecasts also trigger scale-out
resource "aws_autoscaling_policy" "cpu" {
  name                   = "${var.name_prefix}-cpu-target"
  autoscaling_group_name = aws_autoscaling_group.api.name
  policy_type            = "TargetTrackingScaling"

  target_tracking_configuration {
    predefined_metric_specification {
      predefined_metric_type = "ASGAverageCPUUtilization"
    }
    target_value = var.cpu_target_value
  }
}
