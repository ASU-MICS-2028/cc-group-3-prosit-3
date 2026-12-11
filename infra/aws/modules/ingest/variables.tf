variable "name_prefix" { type = string }
variable "region" { type = string }
variable "subnet_id" { type = string }
variable "availability_zone" { type = string }
variable "ami_id" { type = string }
variable "cpu_arch" {
  type    = string
  default = "arm64"
}
variable "broker_instance_type" {
  type    = string
  default = "t4g.micro"
}
variable "bridge_instance_type" {
  type    = string
  default = "t4g.micro"
}
variable "security_group_id" { type = string }
variable "ecr_repository_url" { type = string }
variable "ecr_repository_arn" { type = string }
variable "image_tag" {
  type = string
}
variable "db_host" { type = string }
variable "db_name" { type = string }
variable "db_user" { type = string }
variable "db_password_secret_arn" { type = string }
variable "mqtt_bridge_password_secret_arn" { type = string }
variable "mqtt_dashboard_password_secret_arn" { type = string }
variable "mqtt_tls_cert_secret_arn" { type = string }
variable "mqtt_tls_enabled" {
  type    = bool
  default = false
}
variable "log_retention_days" {
  type    = number
  default = 14
}
