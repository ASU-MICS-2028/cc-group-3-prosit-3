# AMA dashboard (web/, #23) as static files: private S3 bucket behind CloudFront, HTTPS on the default
# *.cloudfront.net certificate (#35). Upload: see infra/aws/README.md, "Dashboard".
# Optional custom name (dashboard_hostname): CloudFront only takes ACM certificates from us-east-1. DNS lives at
# Hostinger, so add the CNAMEs from `terraform output dashboard_dns_records` there; the validation waits for them.

data "aws_caller_identity" "current" {}

provider "aws" {
  alias   = "us_east_1"
  region  = "us-east-1"
  profile = var.aws_profile != "" ? var.aws_profile : null
  default_tags {
    tags = { Project = var.project, Env = var.env, ManagedBy = "terraform", Team = "highlanders" }
  }
}

resource "aws_acm_certificate" "web" {
  count             = var.dashboard_hostname != "" ? 1 : 0
  provider          = aws.us_east_1
  domain_name       = var.dashboard_hostname
  validation_method = "DNS"
  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_acm_certificate_validation" "web" {
  count                   = var.dashboard_hostname != "" ? 1 : 0
  provider                = aws.us_east_1
  certificate_arn         = aws_acm_certificate.web[0].arn
  validation_record_fqdns = [for r in aws_acm_certificate.web[0].domain_validation_options : r.resource_record_name]
}

resource "aws_s3_bucket" "web" {
  bucket        = "${local.name}-web-${data.aws_caller_identity.current.account_id}"
  force_destroy = true # only built files; rebuilt from web/ on every deploy
}

resource "aws_s3_bucket_public_access_block" "web" {
  bucket                  = aws_s3_bucket.web.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_cloudfront_origin_access_control" "web" {
  name                              = "${local.name}-web"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

resource "aws_cloudfront_distribution" "web" {
  enabled             = true
  default_root_object = "index.html"
  price_class         = "PriceClass_All" # includes the Johannesburg/Cape Town edges near Accra users' routes
  comment             = "${local.name} AMA dashboard"
  aliases             = var.dashboard_hostname != "" ? [var.dashboard_hostname] : []

  origin {
    domain_name              = aws_s3_bucket.web.bucket_regional_domain_name
    origin_id                = "web"
    origin_access_control_id = aws_cloudfront_origin_access_control.web.id
  }

  default_cache_behavior {
    target_origin_id       = "web"
    viewer_protocol_policy = "redirect-to-https"
    allowed_methods        = ["GET", "HEAD"]
    cached_methods         = ["GET", "HEAD"]
    cache_policy_id        = "658327ea-f89d-4fab-a63d-7e88639e58f6" # AWS managed CachingOptimized
  }

  restrictions {
    geo_restriction { restriction_type = "none" }
  }

  viewer_certificate {
    cloudfront_default_certificate = var.dashboard_hostname == ""
    acm_certificate_arn            = var.dashboard_hostname != "" ? aws_acm_certificate_validation.web[0].certificate_arn : null
    ssl_support_method             = var.dashboard_hostname != "" ? "sni-only" : null
    minimum_protocol_version       = var.dashboard_hostname != "" ? "TLSv1.2_2021" : null
  }
}

resource "aws_s3_bucket_policy" "web" {
  bucket = aws_s3_bucket.web.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "cloudfront.amazonaws.com" }
      Action    = "s3:GetObject"
      Resource  = "${aws_s3_bucket.web.arn}/*"
      Condition = { StringEquals = { "AWS:SourceArn" = aws_cloudfront_distribution.web.arn } }
    }]
  })
}

output "dashboard_url" {
  description = "AMA dashboard (#35)"
  value       = "https://${var.dashboard_hostname != "" ? var.dashboard_hostname : aws_cloudfront_distribution.web.domain_name}"
}

output "web_bucket" {
  value = aws_s3_bucket.web.id
}

output "dashboard_dns_records" {
  description = "CNAMEs to add at Hostinger when dashboard_hostname is set: certificate validation, then the name itself"
  value = var.dashboard_hostname == "" ? [] : concat(
    [for r in aws_acm_certificate.web[0].domain_validation_options : { name = r.resource_record_name, type = r.resource_record_type, value = r.resource_record_value }],
    [{ name = "${var.dashboard_hostname}.", type = "CNAME", value = "${aws_cloudfront_distribution.web.domain_name}." }]
  )
}
