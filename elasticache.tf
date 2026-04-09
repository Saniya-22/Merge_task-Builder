resource "aws_elasticache_replication_group" "main" {
  replication_group_id = "${var.project_slug}-${var.environment}-redis"
  description          = "MergeTasks — supplier cache, BullMQ alternative sessions (app still uses Redis URL)"

  engine               = "redis"
  engine_version       = "7.1"
  node_type            = var.redis_node_type
  num_cache_clusters   = var.redis_num_cache_nodes
  parameter_group_name = "default.redis7"
  port                 = 6379

  subnet_group_name  = aws_elasticache_subnet_group.redis.name
  security_group_ids = [aws_security_group.redis.id]

  automatic_failover_enabled = var.redis_num_cache_nodes > 1
  multi_az_enabled           = var.redis_num_cache_nodes > 1

  at_rest_encryption_enabled = true
  # Enable transit_encryption + auth_token in production (requires TLS in clients).
  transit_encryption_enabled = false

  tags = merge(local.tags, { Name = "${local.name_prefix}-redis" })
}
