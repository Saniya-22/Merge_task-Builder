output "vpc_id" {
  value = module.vpc.vpc_id
}

output "private_subnet_ids" {
  value = module.vpc.private_subnets
}

output "eks_cluster_name" {
  value = module.eks.cluster_name
}

output "eks_cluster_endpoint" {
  value = module.eks.cluster_endpoint
}

output "eks_cluster_certificate_authority_data" {
  value     = module.eks.cluster_certificate_authority_data
  sensitive = true
}

output "eks_oidc_provider_arn" {
  value = module.eks.oidc_provider_arn
}

output "aurora_cluster_endpoint" {
  value = aws_rds_cluster.main.endpoint
}

output "aurora_reader_endpoint" {
  value = aws_rds_cluster.main.reader_endpoint
}

output "aurora_master_user_secret_arn" {
  value       = try(aws_rds_cluster.main.master_user_secret[0].secret_arn, null)
  sensitive   = true
  description = "Secrets Manager ARN when manage_master_user_password = true"
}

output "redis_primary_endpoint" {
  value = aws_elasticache_replication_group.main.primary_endpoint_address
}

output "sqs_queue_urls" {
  value = { for k, q in aws_sqs_queue.main : k => q.url }
}

output "sqs_queue_arns" {
  value = { for k, q in aws_sqs_queue.main : k => q.arn }
}

output "stepfunctions_workflow_arn" {
  value = aws_sfn_state_machine.mergetasks_placeholder.arn
}

output "dam_bucket_name" {
  value = aws_s3_bucket.dam.id
}

output "cloudfront_domain_name" {
  value = aws_cloudfront_distribution.dam.domain_name
}

output "cognito_user_pool_id" {
  value = aws_cognito_user_pool.main.id
}

output "cognito_user_pool_client_id" {
  value = aws_cognito_user_pool_client.web.id
}

output "cognito_hosted_ui_domain" {
  value = try(aws_cognito_user_pool_domain.main[0].domain, null)
}

output "ses_domain_verification_token" {
  value       = try(aws_ses_domain_identity.main[0].verification_token, null)
  sensitive   = false
  description = "Add TXT record at _amazonses.<domain> when ses_domain is set"
}

output "bedrock_invoke_policy_arn" {
  value = aws_iam_policy.bedrock_invoke.arn
}

output "cloudwatch_log_groups" {
  value = {
    api = aws_cloudwatch_log_group.app_api.name
    web = aws_cloudwatch_log_group.app_web.name
  }
}
