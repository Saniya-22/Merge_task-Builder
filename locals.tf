locals {
  name_prefix = "${var.project_slug}-${var.environment}"
  cluster_name = "${local.name_prefix}-eks"

  tags = merge(
    {
      Project     = var.project_slug
      Environment = var.environment
      ManagedBy   = "terraform"
      Repository  = "MergeTasks-Builder"
    },
    var.extra_tags,
  )

  azs = slice(data.aws_availability_zones.available.names, 0, min(3, length(data.aws_availability_zones.available.names)))
}
