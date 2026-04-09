variable "aws_region" {
  description = "Primary region (MergeTasks default: ca-central-1)"
  type        = string
  default     = "ca-central-1"
}

variable "project_slug" {
  description = "Short name for resource names"
  type        = string
  default     = "mergetasks"
}

variable "environment" {
  description = "e.g. dev, staging, prod"
  type        = string
  default     = "dev"
}

variable "vpc_cidr" {
  type    = string
  default = "10.42.0.0/16"
}

variable "single_nat_gateway" {
  description = "Use one NAT for lower cost in non-prod"
  type        = bool
  default     = true
}

variable "extra_tags" {
  type    = map(string)
  default = {}
}

# --- Aurora PostgreSQL Serverless v2 ---
variable "aurora_engine_version" {
  type    = string
  default = "16.4"
}

variable "aurora_database_name" {
  type    = string
  default = "mergetasks"
}

variable "aurora_master_username" {
  type    = string
  default = "mergetasks_admin"
}

variable "aurora_serverless_min_acu" {
  type    = number
  default = 0.5
}

variable "aurora_serverless_max_acu" {
  type    = number
  default = 4
}

variable "aurora_instance_count" {
  description = "Serverless v2: typically 1 writer; add readers if needed"
  type        = number
  default     = 1
}

# --- ElastiCache Redis ---
variable "redis_node_type" {
  type    = string
  default = "cache.t4g.small"
}

variable "redis_num_cache_nodes" {
  type    = number
  default = 1
}

# --- EKS ---
variable "eks_cluster_version" {
  type    = string
  default = "1.31"
}

variable "k8s_namespace" {
  description = "Namespace for MergeTasks + Medusa workloads on Fargate"
  type        = string
  default     = "mergetasks"
}

variable "enable_mergetasks_fargate_profile" {
  type    = bool
  default = true
}

# --- Cognito ---
variable "cognito_callback_urls" {
  type    = list(string)
  default = ["http://localhost:3000/callback"]
}

variable "cognito_logout_urls" {
  type    = list(string)
  default = ["http://localhost:3000"]
}

variable "cognito_hosted_ui_domain_prefix" {
  description = "Cognito hosted UI domain prefix (must be globally unique). Leave empty to skip aws_cognito_user_pool_domain."
  type        = string
  default     = ""
}

# --- SES + DAM ---
variable "ses_domain" {
  description = "Domain to verify in SES (leave empty to skip SES resources)"
  type        = string
  default     = ""
}

variable "dam_bucket_suffix" {
  description = "Globally unique S3 suffix (account-scoped names)"
  type        = string
  default     = ""
}

variable "cloudfront_price_class" {
  type    = string
  default = "PriceClass_100"
}

# --- ACM (optional custom domain for CloudFront) ---
variable "cloudfront_alias_domain" {
  description = "If set, create/use ACM cert in us-east-1 and add alias (requires Route53 or manual DNS)"
  type        = string
  default     = ""
}

variable "create_acm_certificate" {
  description = "Request public ACM cert in us-east-1 for cloudfront_alias_domain"
  type        = bool
  default     = false
}

variable "log_retention_days" {
  description = "CloudWatch retention for application log groups (EKS control plane uses its own retention in the EKS module)"
  type        = number
  default     = 30
}
