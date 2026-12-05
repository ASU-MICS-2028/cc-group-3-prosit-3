# Copy to terraform.tfvars (gitignored) and fill in your values before running `terraform apply`.
# Never commit terraform.tfvars, passwords, or personal emails.

# aws_profile = "ashesi-dev"   # or export AWS_PROFILE=ashesi-dev
env    = "dev"
region = "af-south-1"

# Graviton arm64 saves ~20% vs t3 x86 (#11). Build image for linux/arm64 (or multi-arch).
cpu_arch             = "arm64"
db_instance_type     = "t4g.medium"
broker_instance_type = "t4g.micro"
bridge_instance_type = "t4g.micro"
api_instance_type    = "t4g.small"

# Pinned container image tag (e.g. short git SHA) or digest (sha256:...). Never 'latest' (#92).
image_tag = "f05adda"

# Optional custom domain for HTTPS (leave empty for HTTP on ALB DNS name)
api_hostname = ""

# Set your email in local terraform.tfvars to receive Lab 10-B alert emails via SNS
alarm_email_addresses = []
