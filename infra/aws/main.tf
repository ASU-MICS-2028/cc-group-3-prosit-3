terraform {
  required_version = ">= 1.10"

  # Shared remote state so anyone on the team can plan, apply or destroy (not just one laptop).
  # The bucket is created once by hand (see README "State"); use_lockfile is S3-native locking (Terraform >= 1.10).
  backend "s3" {
    bucket       = "smartcity-tfstate-315224414532"
    key          = "smartcity/dev/terraform.tfstate"
    region       = "af-south-1"
    encrypt      = true
    use_lockfile = true
  }

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.70"
    }
  }
}

provider "aws" {
  region  = var.region
  profile = var.aws_profile != "" ? var.aws_profile : null

  default_tags {
    tags = {
      Project   = var.project
      Env       = var.env
      ManagedBy = "terraform"
      Team      = "highlanders"
    }
  }
}

locals {
  name = "${var.project}-${var.env}"
}

# Ubuntu 24.04 LTS (arm64 for t4g Graviton, or amd64 if switching to t3)
data "aws_ssm_parameter" "ubuntu" {
  name = "/aws/service/canonical/ubuntu/server/24.04/stable/current/${var.cpu_arch}/hvm/ebs-gp3/ami-id"
}

# ---------- Network (3-tier VPC across 2 AZs, non-overlapping 10.40.0.0/16) ----------
module "network" {
  source = "./modules/network"

  name_prefix          = local.name
  vpc_cidr             = var.vpc_cidr
  azs                  = var.azs
  public_subnet_cidrs  = var.public_subnet_cidrs
  private_subnet_cidrs = var.private_subnet_cidrs
  data_subnet_cidrs    = var.data_subnet_cidrs
  nat_eni_id           = module.nat.eni_id
}

# ---------- NAT (fck-nat t4g.nano, ~$8.29/mo vs $45.83/mo Managed NAT GW; #11) ----------
module "nat" {
  source = "./modules/nat"

  name_prefix      = local.name
  vpc_id           = module.network.vpc_id
  vpc_cidr         = module.network.vpc_cidr
  public_subnet_id = module.network.public_subnet_ids[0]
  instance_type    = var.nat_instance_type
}

# ---------- Container Registry (one image for API, bridge, alerts, simulator; #73) ----------
module "ecr" {
  source      = "./modules/ecr"
  name_prefix = local.name
}

# ---------- Secrets Manager containers (values populated out-of-band, never in git/state) ----------
resource "aws_secretsmanager_secret" "db_password" {
  name                    = "${local.name}-db-password"
  description             = "TimescaleDB smartcity user password (plain string or JSON {password})"
  recovery_window_in_days = 0
}

resource "aws_secretsmanager_secret" "mqtt_bridge_password" {
  name                    = "${local.name}-mqtt-bridge-password"
  description             = "Mosquitto bridge user password from ingest/devices.py init"
  recovery_window_in_days = 0
}

resource "aws_secretsmanager_secret" "mqtt_dashboard_password" {
  name                    = "${local.name}-mqtt-dashboard-password"
  description             = "Mosquitto read-only dashboard login password for wss:// (#80, #91)"
  recovery_window_in_days = 0
}

resource "aws_secretsmanager_secret" "admin_token" {
  name                    = "${local.name}-admin-token"
  description             = "Bearer token for PUT /settings/season and GET /alert-flags (#81, #96); value set with the CLI, never in state"
  recovery_window_in_days = 0
}

resource "aws_secretsmanager_secret" "mqtt_tls_cert" {
  name                    = "${local.name}-mqtt-tls-cert"
  description             = "Real TLS cert/key JSON {fullchain_pem, privkey_pem} for Mosquitto listener 8883 (#91)"
  recovery_window_in_days = 0
}

# ---------- Security Groups shared across tiers ----------
resource "aws_security_group" "ingest" {
  name        = "${local.name}-ingest-sg"
  description = "Broker, bridge and alert checker inside VPC"
  vpc_id      = module.network.vpc_id

  # MQTT inside the VPC (bridge + in-VPC simulator)
  ingress {
    from_port   = 1883
    to_port     = 1883
    protocol    = "tcp"
    cidr_blocks = [var.vpc_cidr]
  }

  # MQTT over TLS on 8883 — only opened when a real certificate is configured (mqtt_tls_enabled = true; #91)
  dynamic "ingress" {
    for_each = var.mqtt_tls_enabled ? [1] : []
    content {
      from_port   = 8883
      to_port     = 8883
      protocol    = "tcp"
      cidr_blocks = var.mqtt_tls_ingress_cidrs
    }
  }

  # MQTT over WebSockets on 9001 — reachable ONLY from the ALB (which terminates wss:// TLS on :443; #91)
  ingress {
    from_port       = 9001
    to_port         = 9001
    protocol        = "tcp"
    security_groups = [module.alb.alb_security_group_id]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = { Name = "${local.name}-ingest-sg" }
}

# ---------- ALB + API Security Group (#35) ----------
module "alb" {
  source = "./modules/alb"

  name_prefix       = local.name
  vpc_id            = module.network.vpc_id
  public_subnet_ids = module.network.public_subnet_ids
  app_port          = var.api_port
  health_check_path = var.api_health_check_path
  api_hostname      = var.api_hostname
}

# ---------- TimescaleDB in data subnet with daily EBS snapshots (#29, #7, #92) ----------
module "timescaledb" {
  source = "./modules/timescaledb"

  name_prefix            = local.name
  region                 = var.region
  vpc_id                 = module.network.vpc_id
  subnet_id              = module.network.data_subnet_ids[0]
  availability_zone      = var.azs[0]
  ami_id                 = data.aws_ssm_parameter.ubuntu.value
  cpu_arch               = var.cpu_arch
  instance_type          = var.db_instance_type
  data_volume_size_gb    = var.db_volume_size_gb
  db_name                = var.db_name
  db_user                = var.db_user
  db_password_secret_arn = aws_secretsmanager_secret.db_password.arn
  allowed_sg_ids         = [module.alb.app_security_group_id, aws_security_group.ingest.id]
  log_retention_days     = var.log_retention_days
}

# ---------- MQTT Broker + Bridge + Alert Checker (#28, #91) ----------
module "ingest" {
  source = "./modules/ingest"

  name_prefix                        = local.name
  region                             = var.region
  subnet_id                          = module.network.private_subnet_ids[0]
  availability_zone                  = var.azs[0]
  ami_id                             = data.aws_ssm_parameter.ubuntu.value
  cpu_arch                           = var.cpu_arch
  broker_instance_type               = var.broker_instance_type
  bridge_instance_type               = var.bridge_instance_type
  security_group_id                  = aws_security_group.ingest.id
  ecr_repository_url                 = module.ecr.repository_url
  ecr_repository_arn                 = module.ecr.repository_arn
  image_tag                          = var.image_tag
  db_host                            = module.timescaledb.private_ip
  db_name                            = var.db_name
  db_user                            = var.db_user
  db_password_secret_arn             = aws_secretsmanager_secret.db_password.arn
  mqtt_bridge_password_secret_arn    = aws_secretsmanager_secret.mqtt_bridge_password.arn
  mqtt_dashboard_password_secret_arn = aws_secretsmanager_secret.mqtt_dashboard_password.arn
  mqtt_tls_cert_secret_arn           = aws_secretsmanager_secret.mqtt_tls_cert.arn
  mqtt_tls_enabled                   = var.mqtt_tls_enabled
  log_retention_days                 = var.log_retention_days
}

# Attach Mosquitto WebSocket listener (9001) to ALB target group for wss://<api_hostname>/mqtt (#91)
resource "aws_lb_target_group_attachment" "broker_ws" {
  target_group_arn = module.alb.mqtt_ws_target_group_arn
  target_id        = module.ingest.broker_instance_id
  port             = 9001
}

# ---------- API Auto Scaling Group with target-tracking policy (#4, #35) ----------
module "api_asg" {
  source = "./modules/api_asg"

  name_prefix                      = local.name
  region                           = var.region
  ami_id                           = data.aws_ssm_parameter.ubuntu.value
  cpu_arch                         = var.cpu_arch
  instance_type                    = var.api_instance_type
  app_port                         = var.api_port
  app_security_group_id            = module.alb.app_security_group_id
  private_subnet_ids               = module.network.private_subnet_ids
  target_group_arn                 = module.alb.target_group_arn
  alb_arn_suffix                   = module.alb.alb_arn_suffix
  target_group_arn_suffix          = module.alb.target_group_arn_suffix
  ecr_repository_url               = module.ecr.repository_url
  ecr_repository_arn               = module.ecr.repository_arn
  image_tag                        = var.image_tag
  db_host                          = module.timescaledb.private_ip
  db_name                          = var.db_name
  db_user                          = var.db_user
  db_password_secret_arn           = aws_secretsmanager_secret.db_password.arn
  admin_token_secret_arn           = aws_secretsmanager_secret.admin_token.arn
  min_size                         = var.api_min_size
  desired_capacity                 = var.api_desired_capacity
  max_size                         = var.api_max_size
  requests_per_target_target_value = var.api_requests_per_target
  cpu_target_value                 = var.api_cpu_target_pct
  log_retention_days               = var.log_retention_days
}

# ---------- CloudWatch Four Golden Signals Dashboard + Error-Rate Alert + Budget (#5) ----------
module "observability" {
  source = "./modules/observability"

  name_prefix                 = local.name
  alarm_email_addresses       = var.alarm_email_addresses
  alb_arn_suffix              = module.alb.alb_arn_suffix
  target_group_arn_suffix     = module.alb.target_group_arn_suffix
  asg_name                    = module.api_asg.asg_name
  db_instance_id              = module.timescaledb.instance_id
  broker_instance_id          = module.ingest.broker_instance_id
  bridge_instance_id          = module.ingest.bridge_instance_id
  nat_instance_id             = module.nat.instance_id
  error_rate_threshold_pct    = var.error_rate_threshold_pct
  monthly_budget_warn_usd     = var.monthly_budget_warn_usd
  monthly_budget_critical_usd = var.monthly_budget_critical_usd
  budget_tag_filter_value     = format("user:Project$%s", var.project) # Budgets tag filter: user:<key>$<value>
}
