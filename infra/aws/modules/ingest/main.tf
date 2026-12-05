# Ingest tier (#28):
#   1. Dedicated Mosquitto 2.0 EC2 with EBS persistence + max_queued_messages 100000 (#73 learning).
#   2. Bridge + Alert Checker EC2 running from the ECR smartcity image, with EBS /data spool volume.

resource "aws_cloudwatch_log_group" "ingest" {
  name              = "/${var.name_prefix}/ingest"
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

resource "aws_iam_role" "ingest" {
  name               = "${var.name_prefix}-ingest-role"
  assume_role_policy = data.aws_iam_policy_document.ec2_assume.json
}

resource "aws_iam_role_policy_attachment" "ingest_ssm" {
  role       = aws_iam_role.ingest.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

data "aws_iam_policy_document" "ingest_access" {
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
    resources = [var.db_password_secret_arn, var.mqtt_bridge_password_secret_arn]
  }
  statement {
    actions   = ["logs:CreateLogStream", "logs:PutLogEvents", "logs:DescribeLogStreams"]
    resources = [aws_cloudwatch_log_group.ingest.arn, "${aws_cloudwatch_log_group.ingest.arn}:*"]
  }
}

resource "aws_iam_role_policy" "ingest_access" {
  name   = "${var.name_prefix}-ingest-access"
  role   = aws_iam_role.ingest.id
  policy = data.aws_iam_policy_document.ingest_access.json
}

resource "aws_iam_instance_profile" "ingest" {
  name = "${var.name_prefix}-ingest-profile"
  role = aws_iam_role.ingest.name
}

locals {
  awscli_arch = var.cpu_arch == "arm64" ? "aarch64" : "x86_64"
  image_ref   = startswith(var.image_tag, "sha256:") ? "${var.ecr_repository_url}@${var.image_tag}" : "${var.ecr_repository_url}:${var.image_tag}"

  broker_user_data = <<-EOT
    #!/bin/bash
    set -euxo pipefail
    export DEBIAN_FRONTEND=noninteractive

    # Wait for fck-nat egress on fresh VPC boot before running apt-get
    for i in $(seq 1 30); do
      curl -fsS --max-time 3 https://download.docker.com >/dev/null 2>&1 && break || sleep 3
    done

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

    mkdir -p /opt/mosquitto/config /var/lib/mosquitto
    cat > /opt/mosquitto/config/mosquitto.conf <<'CONF'
listener 1883 0.0.0.0
listener 9001 0.0.0.0
protocol websockets
allow_anonymous false
password_file /mosquitto/config/passwd
acl_file /mosquitto/config/acl
persistence true
persistence_location /mosquitto/data/
max_queued_messages 100000
log_dest stdout
log_type error
log_type warning
CONF

    # Bootstrap bridge user from Secrets Manager; add per-device creds/ACL via SSM (ingest/devices.py)
    set +x
    RAW_MQTT=$(aws secretsmanager get-secret-value --region "${var.region}" --secret-id "${var.mqtt_bridge_password_secret_arn}" --query SecretString --output text)
    BRIDGE_PASS=$(printf '%s' "$RAW_MQTT" | jq -r 'if type=="object" and has("password") then .password else . end' 2>/dev/null || printf '%s' "$RAW_MQTT")

    touch /opt/mosquitto/config/passwd
    docker run --rm -v /opt/mosquitto/config:/mosquitto/config eclipse-mosquitto:2.0.20 \
      mosquitto_passwd -b /mosquitto/config/passwd bridge "$BRIDGE_PASS"
    set -x

    cat > /opt/mosquitto/config/acl <<'ACL'
user bridge
topic read accra/#
ACL

    chown -R 1883:1883 /opt/mosquitto/config /var/lib/mosquitto
    chmod 600 /opt/mosquitto/config/passwd /opt/mosquitto/config/acl

    docker rm -f mosquitto 2>/dev/null || true
    docker run -d --restart=always --name mosquitto \
      -p 1883:1883 \
      -p 9001:9001 \
      --log-driver=awslogs \
      --log-opt awslogs-group="${aws_cloudwatch_log_group.ingest.name}" \
      --log-opt awslogs-region="${var.region}" \
      --log-opt awslogs-stream="mosquitto" \
      -v /opt/mosquitto/config:/mosquitto/config \
      -v /var/lib/mosquitto:/mosquitto/data \
      eclipse-mosquitto:2.0.20
  EOT

  bridge_user_data = <<-EOT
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

    mkdir -p /var/lib/smartcity-spool
    chown 10001:10001 /var/lib/smartcity-spool

    REPO="${var.ecr_repository_url}"
    IMAGE="${local.image_ref}"
    aws ecr get-login-password --region "${var.region}" | docker login --username AWS --password-stdin "$REPO"
    for i in 1 2 3 4 5 6; do
      docker pull "$IMAGE" && break || sleep 15
    done

    set +x
    RAW_DB=$(aws secretsmanager get-secret-value --region "${var.region}" --secret-id "${var.db_password_secret_arn}" --query SecretString --output text)
    DB_PASS=$(printf '%s' "$RAW_DB" | jq -r 'if type=="object" and has("password") then .password else . end' 2>/dev/null || printf '%s' "$RAW_DB")
    RAW_MQTT=$(aws secretsmanager get-secret-value --region "${var.region}" --secret-id "${var.mqtt_bridge_password_secret_arn}" --query SecretString --output text)
    MQTT_PASS=$(printf '%s' "$RAW_MQTT" | jq -r 'if type=="object" and has("password") then .password else . end' 2>/dev/null || printf '%s' "$RAW_MQTT")
    DB_URL="postgresql://${var.db_user}:$DB_PASS@${var.db_host}:5432/${var.db_name}"

    docker rm -f bridge alerts 2>/dev/null || true

    # Bridge with persistent /data spool volume (#20, #73)
    docker run -d --restart=always --name bridge \
      --log-driver=awslogs \
      --log-opt awslogs-group="${aws_cloudwatch_log_group.ingest.name}" \
      --log-opt awslogs-region="${var.region}" \
      --log-opt awslogs-stream="bridge" \
      -v /var/lib/smartcity-spool:/data \
      -e DATABASE_URL="$DB_URL" \
      -e MQTT_HOST="${aws_instance.broker.private_ip}" \
      -e MQTT_PORT="1883" \
      -e MQTT_USERNAME="bridge" \
      -e MQTT_PASSWORD="$MQTT_PASS" \
      "$IMAGE" python ingest/bridge.py

    # Alert checker (single instance only; ingest/README.md)
    docker run -d --restart=always --name alerts \
      --log-driver=awslogs \
      --log-opt awslogs-group="${aws_cloudwatch_log_group.ingest.name}" \
      --log-opt awslogs-region="${var.region}" \
      --log-opt awslogs-stream="alerts" \
      -e DATABASE_URL="$DB_URL" \
      "$IMAGE" python api/alerts.py
    set -x
  EOT
}

resource "aws_instance" "broker" {
  ami                    = var.ami_id
  instance_type          = var.broker_instance_type
  subnet_id              = var.subnet_id
  vpc_security_group_ids = [var.security_group_id]
  iam_instance_profile   = aws_iam_instance_profile.ingest.name
  user_data              = local.broker_user_data

  root_block_device {
    volume_type = "gp3"
    volume_size = 12
    encrypted   = true
  }

  metadata_options {
    http_tokens                 = "required"
    http_put_response_hop_limit = 2
  }

  tags = { Name = "${var.name_prefix}-mosquitto" }
}

resource "aws_instance" "bridge" {
  ami                    = var.ami_id
  instance_type          = var.bridge_instance_type
  subnet_id              = var.subnet_id
  vpc_security_group_ids = [var.security_group_id]
  iam_instance_profile   = aws_iam_instance_profile.ingest.name
  user_data              = local.bridge_user_data

  root_block_device {
    volume_type = "gp3"
    volume_size = 16
    encrypted   = true
  }

  metadata_options {
    http_tokens                 = "required"
    http_put_response_hop_limit = 2
  }

  tags = { Name = "${var.name_prefix}-bridge-alerts" }
}
