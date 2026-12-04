output "vpc_id" {
  value = module.network.vpc_id
}

output "alb_dns_name" {
  description = "Public DNS name of the SmartCity API load balancer"
  value       = module.alb.alb_dns_name
}

output "ecr_repository_url" {
  description = "Push the smartcity image here before refreshing instances"
  value       = module.ecr.repository_url
}

output "timescaledb_private_ip" {
  value = module.timescaledb.private_ip
}

output "timescaledb_instance_id" {
  value = module.timescaledb.instance_id
}

output "broker_private_ip" {
  value = module.ingest.broker_private_ip
}

output "broker_instance_id" {
  value = module.ingest.broker_instance_id
}

output "bridge_instance_id" {
  value = module.ingest.bridge_instance_id
}

output "api_asg_name" {
  value = module.api_asg.asg_name
}

output "db_password_secret_arn" {
  value = aws_secretsmanager_secret.db_password.arn
}

output "mqtt_bridge_password_secret_arn" {
  value = aws_secretsmanager_secret.mqtt_bridge_password.arn
}

output "cloudwatch_dashboard_name" {
  value = module.observability.dashboard_name
}

output "alarms_sns_topic_arn" {
  value = module.observability.sns_topic_arn
}

output "acm_validation_records" {
  description = "CNAME records to add in DNS if api_hostname is set"
  value       = module.alb.acm_validation_records
}
