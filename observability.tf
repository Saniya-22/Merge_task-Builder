resource "aws_cloudwatch_log_group" "app_api" {
  name              = "/merge-tasks/${var.environment}/api"
  retention_in_days = var.log_retention_days

  tags = merge(local.tags, { Name = "${local.name_prefix}-api-logs" })
}

resource "aws_cloudwatch_log_group" "app_web" {
  name              = "/merge-tasks/${var.environment}/web"
  retention_in_days = var.log_retention_days

  tags = merge(local.tags, { Name = "${local.name_prefix}-web-logs" })
}

resource "aws_xray_sampling_rule" "mergetasks_default" {
  rule_name      = "${local.name_prefix}-default"
  priority       = 1000
  version        = 1
  reservoir_size = 1
  fixed_rate     = 0.05
  url_path       = "*"
  host           = "*"
  http_method    = "*"
  service_type   = "*"
  service_name   = "*"
  resource_arn   = "*"
}
