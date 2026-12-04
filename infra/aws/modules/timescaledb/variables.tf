variable "name_prefix" { type = string }
variable "region" { type = string }
variable "vpc_id" { type = string }
variable "subnet_id" { type = string }
variable "availability_zone" { type = string }
variable "ami_id" { type = string }
variable "cpu_arch" {
  type    = string
  default = "arm64"
}
variable "instance_type" {
  type    = string
  default = "t4g.medium"
}
variable "data_volume_size_gb" {
  type    = number
  default = 20
}
variable "db_name" { type = string }
variable "db_user" { type = string }
variable "db_password_secret_arn" { type = string }
variable "allowed_sg_ids" { type = list(string) }
variable "log_retention_days" {
  type    = number
  default = 14
}
