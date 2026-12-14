variable "aws_profile" {
  description = "Optional local AWS CLI profile name (leave empty to use AWS_PROFILE env var or OIDC)"
  type        = string
  default     = ""
}

variable "project" {
  type    = string
  default = "smartcity"
}

variable "env" {
  type    = string
  default = "dev"
}

variable "region" {
  description = "Graded AWS region (decision 13 keeps data in Africa and halves latency)"
  type        = string
  default     = "af-south-1"
}

variable "azs" {
  type    = list(string)
  default = ["af-south-1a", "af-south-1b"]
}

# 10.40/16 does not overlap AgroConnect (10.20/16) or HealthConnect (10.30/16), enabling VPC peering (#46).
variable "vpc_cidr" {
  type    = string
  default = "10.40.0.0/16"
}

variable "public_subnet_cidrs" {
  type    = list(string)
  default = ["10.40.1.0/24", "10.40.2.0/24"]
}

variable "private_subnet_cidrs" {
  type    = list(string)
  default = ["10.40.11.0/24", "10.40.12.0/24"]
}

variable "data_subnet_cidrs" {
  type    = list(string)
  default = ["10.40.21.0/24", "10.40.22.0/24"]
}

variable "cpu_arch" {
  description = "EC2 architecture: arm64 (Graviton t4g, ~20% cheaper; #11) or amd64 (t3)"
  type        = string
  default     = "arm64"
}

variable "nat_instance_type" {
  type    = string
  default = "t4g.nano"
}

variable "db_instance_type" {
  type    = string
  default = "t4g.medium"
}

variable "db_volume_size_gb" {
  type    = number
  default = 20
}

variable "db_name" {
  type    = string
  default = "smartcity"
}

variable "db_user" {
  type    = string
  default = "smartcity"
}

variable "broker_instance_type" {
  type    = string
  default = "t4g.micro"
}

variable "bridge_instance_type" {
  type    = string
  default = "t4g.micro"
}

variable "mqtt_tls_enabled" {
  description = "Enable Mosquitto TLS listener on port 8883 and open its SG rule (requires smartcity-dev-mqtt-tls-cert populated in Secrets Manager; #91)"
  type        = bool
  default     = false
}

variable "mqtt_tls_ingress_cidrs" {
  description = "CIDRs allowed to reach MQTT TLS port 8883 when mqtt_tls_enabled = true (#91)"
  type        = list(string)
  default     = ["10.40.0.0/16"]
}

variable "api_instance_type" {
  type    = string
  default = "t4g.small"
}

variable "api_port" {
  type    = number
  default = 8000
}

variable "api_health_check_path" {
  description = "ALB health check path (GET /alerts returns 200 when DB is up, 503 when DB is down; #73)"
  type        = string
  default     = "/alerts"
}

variable "api_hostname" {
  description = "Optional FQDN for ACM TLS certificate on the ALB. Empty = HTTP on ALB DNS name."
  type        = string
  default     = ""
}

variable "image_tag" {
  description = "Pinned SmartCity container image tag (e.g. git SHA or v1.0.0) or digest (sha256:...). Never 'latest' (#92)."
  type        = string
  default     = "f05adda"

  validation {
    condition     = length(trimspace(var.image_tag)) > 0 && lower(trimspace(var.image_tag)) != "latest"
    error_message = "image_tag must be pinned to a specific version tag, git SHA, or sha256:... digest — never 'latest' (#92)."
  }
}

variable "api_min_size" {
  type    = number
  default = 1
}

variable "api_desired_capacity" {
  type    = number
  default = 2
}

variable "api_max_size" {
  type    = number
  default = 4
}

variable "api_requests_per_target" {
  description = "Target-tracking ALBRequestCountPerTarget threshold (requests per target per minute; #4)"
  type        = number
  default     = 500
}

variable "api_cpu_target_pct" {
  description = "Target-tracking average CPU threshold (%) for the API Auto Scaling Group (#4)"
  type        = number
  default     = 70
}

variable "error_rate_threshold_pct" {
  description = "CloudWatch alarm fires when 5xx error rate exceeds this % over 5 minutes (#5)"
  type        = number
  default     = 5
}

variable "alarm_email_addresses" {
  description = "Emails subscribed to the CloudWatch SNS alarm topic and AWS Budget (set in gitignored terraform.tfvars)"
  type        = list(string)
  default     = []
}

variable "monthly_budget_warn_usd" {
  type    = number
  default = 75
}

variable "monthly_budget_critical_usd" {
  type    = number
  default = 140
}

variable "log_retention_days" {
  type    = number
  default = 14
}

variable "dashboard_hostname" {
  description = "Optional name for the AMA dashboard on CloudFront, e.g. dashboard-sc.agroconnect.space (#35). Empty = the default *.cloudfront.net URL."
  type        = string
  default     = ""
}

variable "app_hostname" {
  description = "Optional name for the citizen app on CloudFront, e.g. app-sc.agroconnect.space (#24). Empty = the default *.cloudfront.net URL."
  type        = string
  default     = ""
}
