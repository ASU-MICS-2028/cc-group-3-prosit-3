variable "name_prefix" { type = string }
variable "alarm_email_addresses" {
  type    = list(string)
  default = []
}
variable "alb_arn_suffix" { type = string }
variable "target_group_arn_suffix" { type = string }
variable "asg_name" { type = string }
variable "db_instance_id" { type = string }
variable "broker_instance_id" { type = string }
variable "bridge_instance_id" { type = string }
variable "nat_instance_id" { type = string }
variable "error_rate_threshold_pct" {
  type    = number
  default = 5
}
variable "monthly_budget_warn_usd" {
  type    = number
  default = 75
}
variable "monthly_budget_critical_usd" {
  type    = number
  default = 140
}
variable "budget_tag_filter_value" { type = string }
