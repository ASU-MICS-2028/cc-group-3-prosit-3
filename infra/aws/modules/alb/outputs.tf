output "alb_dns_name" { value = aws_lb.app.dns_name }
output "alb_arn_suffix" { value = aws_lb.app.arn_suffix }
output "alb_security_group_id" { value = aws_security_group.alb.id }
output "target_group_arn" { value = aws_lb_target_group.app.arn }
output "target_group_arn_suffix" { value = aws_lb_target_group.app.arn_suffix }
output "mqtt_ws_target_group_arn" { value = aws_lb_target_group.mqtt_ws.arn }
output "app_security_group_id" { value = aws_security_group.app.id }
output "acm_validation_records" {
  value = length(aws_acm_certificate.api) > 0 ? aws_acm_certificate.api[0].domain_validation_options : []
}
