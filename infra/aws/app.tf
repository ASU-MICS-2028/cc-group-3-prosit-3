# Citizen app (mobile/, #24) as static files, the same way as the dashboard in web.tf: private S3 bucket behind
# CloudFront, ACM certificate in us-east-1, DNS at Hostinger (CNAMEs from `terraform output app_dns_records`).
# Upload: see infra/aws/README.md, "Citizen app".

resource "aws_acm_certificate" "app" {
  count             = var.app_hostname != "" ? 1 : 0
  provider          = aws.us_east_1
  domain_name       = var.app_hostname
  validation_method = "DNS"
  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_acm_certificate_validation" "app" {
  count                   = var.app_hostname != "" ? 1 : 0
  provider                = aws.us_east_1
  certificate_arn         = aws_acm_certificate.app[0].arn
  validation_record_fqdns = [for r in aws_acm_certificate.app[0].domain_validation_options : r.resource_record_name]
}

resource "aws_s3_bucket" "app" {
  bucket        = "${local.name}-app-${data.aws_caller_identity.current.account_id}"
  force_destroy = true # only built files; rebuilt from mobile/ on every deploy
}

resource "aws_s3_bucket_public_access_block" "app" {
  bucket                  = aws_s3_bucket.app.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_cloudfront_origin_access_control" "app" {
  name                              = "${local.name}-app"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

resource "aws_cloudfront_distribution" "app" {
  enabled             = true
  default_root_object = "index.html"
  price_class         = "PriceClass_All"
  comment             = "${local.name} citizen app"
  aliases             = var.app_hostname != "" ? [var.app_hostname] : []

  origin {
    domain_name              = aws_s3_bucket.app.bucket_regional_domain_name
    origin_id                = "app"
    origin_access_control_id = aws_cloudfront_origin_access_control.app.id
  }

  default_cache_behavior {
    target_origin_id       = "app"
    viewer_protocol_policy = "redirect-to-https" # service workers need HTTPS
    allowed_methods        = ["GET", "HEAD"]
    cached_methods         = ["GET", "HEAD"]
    cache_policy_id        = "658327ea-f89d-4fab-a63d-7e88639e58f6" # AWS managed CachingOptimized
  }

  restrictions {
    geo_restriction { restriction_type = "none" }
  }

  viewer_certificate {
    cloudfront_default_certificate = var.app_hostname == ""
    acm_certificate_arn            = var.app_hostname != "" ? aws_acm_certificate_validation.app[0].certificate_arn : null
    ssl_support_method             = var.app_hostname != "" ? "sni-only" : null
    minimum_protocol_version       = var.app_hostname != "" ? "TLSv1.2_2021" : null
  }
}

resource "aws_s3_bucket_policy" "app" {
  bucket = aws_s3_bucket.app.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "cloudfront.amazonaws.com" }
      Action    = "s3:GetObject"
      Resource  = "${aws_s3_bucket.app.arn}/*"
      Condition = { StringEquals = { "AWS:SourceArn" = aws_cloudfront_distribution.app.arn } }
    }]
  })
}

output "app_url" {
  description = "Citizen app (#24)"
  value       = "https://${var.app_hostname != "" ? var.app_hostname : aws_cloudfront_distribution.app.domain_name}"
}

output "app_bucket" {
  value = aws_s3_bucket.app.id
}

output "app_dns_records" {
  description = "CNAMEs to add at Hostinger when app_hostname is set: certificate validation, then the name itself"
  value = var.app_hostname == "" ? [] : concat(
    [for r in aws_acm_certificate.app[0].domain_validation_options : { name = r.resource_record_name, type = r.resource_record_type, value = r.resource_record_value }],
    [{ name = "${var.app_hostname}.", type = "CNAME", value = "${aws_cloudfront_distribution.app.domain_name}." }]
  )
}
