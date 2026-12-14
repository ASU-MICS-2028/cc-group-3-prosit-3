# TimescaleDB 2.17 (PostgreSQL 16) on private EC2 (#29, decision #7).
# RDS does not support the TimescaleDB extension, so we self-host on an encrypted EBS volume
# backed up daily by AWS Data Lifecycle Manager (DLM).

resource "aws_security_group" "db" {
  name        = "${var.name_prefix}-tsdb-sg"
  description = "TimescaleDB: port 5432 from API and ingest security groups only"
  vpc_id      = var.vpc_id

  ingress {
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = var.allowed_sg_ids
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = { Name = "${var.name_prefix}-tsdb-sg" }
}

resource "aws_cloudwatch_log_group" "db" {
  name              = "/${var.name_prefix}/timescaledb"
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

resource "aws_iam_role" "db" {
  name               = "${var.name_prefix}-tsdb-role"
  assume_role_policy = data.aws_iam_policy_document.ec2_assume.json
}

resource "aws_iam_role_policy_attachment" "db_ssm" {
  role       = aws_iam_role.db.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

data "aws_iam_policy_document" "db_access" {
  statement {
    actions   = ["secretsmanager:GetSecretValue"]
    resources = [var.db_password_secret_arn]
  }
  statement {
    actions   = ["logs:CreateLogStream", "logs:PutLogEvents", "logs:DescribeLogStreams"]
    resources = [aws_cloudwatch_log_group.db.arn, "${aws_cloudwatch_log_group.db.arn}:*"]
  }
}

resource "aws_iam_role_policy" "db_access" {
  name   = "${var.name_prefix}-tsdb-access"
  role   = aws_iam_role.db.id
  policy = data.aws_iam_policy_document.db_access.json
}

resource "aws_iam_instance_profile" "db" {
  name = "${var.name_prefix}-tsdb-profile"
  role = aws_iam_role.db.name
}

# Dedicated encrypted EBS data volume tagged for daily DLM snapshots
resource "aws_ebs_volume" "data" {
  availability_zone = var.availability_zone
  size              = var.data_volume_size_gb
  type              = "gp3"
  encrypted         = true

  tags = {
    Name   = "${var.name_prefix}-tsdb-data"
    Backup = "daily-smartcity"
  }
}

locals {
  awscli_arch    = var.cpu_arch == "arm64" ? "aarch64" : "x86_64"
  dev_schema_b64 = base64encode(file("${path.root}/../../db/schema.sql"))

  user_data = <<-EOT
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

    # Wait for attached EBS data volume (NVMe on Nitro instances), format if new, and mount
    DATA_DEV=""
    for i in $(seq 1 30); do
      for cand in /dev/nvme1n1 /dev/xvdf /dev/sdf; do
        if [ -b "$cand" ]; then DATA_DEV="$cand"; break; fi
      done
      [ -n "$DATA_DEV" ] && break
      sleep 2
    done
    if [ -n "$DATA_DEV" ]; then
      blkid "$DATA_DEV" || mkfs.ext4 "$DATA_DEV"
      mkdir -p /var/lib/timescaledb
      grep -q '/var/lib/timescaledb' /etc/fstab || echo "$DATA_DEV /var/lib/timescaledb ext4 defaults,nofail 0 2" >> /etc/fstab
      mount -a
    else
      mkdir -p /var/lib/timescaledb
    fi
    # Subdirectory avoids ext4's lost+found causing Postgres initdb to reject a non-empty PGDATA
    mkdir -p /var/lib/timescaledb/pgdata

    mkdir -p /opt/smartcity/initdb
    echo "${local.dev_schema_b64}" | base64 -d > /opt/smartcity/initdb/10-dev-schema.sql

    # Fetch DB password from Secrets Manager (supports plain string or JSON {"password":"..."})
    set +x
    RAW_SECRET=$(aws secretsmanager get-secret-value --region "${var.region}" --secret-id "${var.db_password_secret_arn}" --query SecretString --output text)
    DB_PASS=$(printf '%s' "$RAW_SECRET" | jq -r 'if type=="object" and has("password") then .password else . end' 2>/dev/null || printf '%s' "$RAW_SECRET")

    docker rm -f timescaledb 2>/dev/null || true
    docker run -d --restart=always --name timescaledb \
      -p 5432:5432 \
      --log-driver=awslogs \
      --log-opt awslogs-group="${aws_cloudwatch_log_group.db.name}" \
      --log-opt awslogs-region="${var.region}" \
      -e POSTGRES_DB="${var.db_name}" \
      -e POSTGRES_USER="${var.db_user}" \
      -e POSTGRES_PASSWORD="$DB_PASS" \
      -v /var/lib/timescaledb/pgdata:/var/lib/postgresql/data \
      -v /opt/smartcity/initdb:/docker-entrypoint-initdb.d:ro \
      timescale/timescaledb:2.17.2-pg16
    set -x
  EOT
}

resource "aws_instance" "db" {
  ami                    = var.ami_id
  instance_type          = var.instance_type
  subnet_id              = var.subnet_id
  vpc_security_group_ids = [aws_security_group.db.id]
  iam_instance_profile   = aws_iam_instance_profile.db.name
  user_data              = local.user_data

  root_block_device {
    volume_type = "gp3"
    volume_size = 16
    encrypted   = true
  }

  metadata_options {
    http_tokens                 = "required"
    http_put_response_hop_limit = 2
  }

  tags = { Name = "${var.name_prefix}-timescaledb" }

  # A new Ubuntu AMI in SSM must never rebuild the database server (found 14 Dec, adding the admin token).
  lifecycle {
    ignore_changes = [ami]
  }
}

resource "aws_volume_attachment" "data" {
  device_name = "/dev/sdf"
  volume_id   = aws_ebs_volume.data.id
  instance_id = aws_instance.db.id
}

# Daily automated EBS snapshots (7-day retention) via AWS DLM
data "aws_iam_policy_document" "dlm_assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["dlm.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "dlm" {
  name               = "${var.name_prefix}-dlm-role"
  assume_role_policy = data.aws_iam_policy_document.dlm_assume.json
}

resource "aws_iam_role_policy_attachment" "dlm" {
  role       = aws_iam_role.dlm.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSDataLifecycleManagerServiceRole"
}

resource "aws_dlm_lifecycle_policy" "tsdb_daily" {
  description        = "Daily EBS snapshots for SmartCity TimescaleDB data volume - 7 day retention"
  execution_role_arn = aws_iam_role.dlm.arn
  state              = "ENABLED"

  policy_details {
    resource_types = ["VOLUME"]

    schedule {
      name = "DailySnapshots"

      create_rule {
        interval      = 24
        interval_unit = "HOURS"
        times         = ["02:00"]
      }

      retain_rule {
        count = 7
      }

      copy_tags = true
    }

    target_tags = {
      Backup = "daily-smartcity"
    }
  }
}
