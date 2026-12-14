variable "name_prefix" { type = string }
variable "region" { type = string }
variable "ami_id" { type = string }
variable "cpu_arch" {
  type    = string
  default = "arm64"
}
variable "instance_type" {
  type    = string
  default = "t4g.small"
}
variable "app_port" {
  type    = number
  default = 8000
}
variable "app_security_group_id" { type = string }
variable "private_subnet_ids" { type = list(string) }
variable "target_group_arn" { type = string }
variable "alb_arn_suffix" { type = string }
variable "target_group_arn_suffix" { type = string }
variable "ecr_repository_url" { type = string }
variable "ecr_repository_arn" { type = string }
variable "image_tag" {
  type = string
}
variable "db_host" { type = string }
variable "db_name" { type = string }
variable "db_user" { type = string }
variable "db_password_secret_arn" { type = string }
variable "admin_token_secret_arn" { type = string }
variable "min_size" {
  type    = number
  default = 1
}
variable "desired_capacity" {
  type    = number
  default = 2
}
variable "max_size" {
  type    = number
  default = 4
}
variable "requests_per_target_target_value" {
  type    = number
  default = 500
}
variable "cpu_target_value" {
  type    = number
  default = 70
}
variable "log_retention_days" {
  type    = number
  default = 14
}
