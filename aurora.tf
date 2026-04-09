resource "random_id" "aurora_suffix" {
  byte_length = 2
}

resource "aws_rds_cluster" "main" {
  cluster_identifier = "${local.name_prefix}-aurora-${random_id.aurora_suffix.hex}"

  engine         = "aurora-postgresql"
  engine_version = var.aurora_engine_version
  database_name  = var.aurora_database_name

  master_username             = var.aurora_master_username
  manage_master_user_password = true

  db_subnet_group_name   = aws_db_subnet_group.aurora.name
  vpc_security_group_ids = [aws_security_group.aurora.id]

  storage_encrypted = true

  serverlessv2_scaling_configuration {
    min_capacity = var.aurora_serverless_min_acu
    max_capacity = var.aurora_serverless_max_acu
  }

  skip_final_snapshot       = var.environment != "prod"
  final_snapshot_identifier = var.environment == "prod" ? "${local.name_prefix}-final-${random_id.aurora_suffix.hex}" : null

  enabled_cloudwatch_logs_exports = ["postgresql"]

  tags = merge(local.tags, { Name = "${local.name_prefix}-aurora" })
}

resource "aws_rds_cluster_instance" "main" {
  count              = var.aurora_instance_count
  identifier         = "${local.name_prefix}-aurora-${count.index}"
  cluster_identifier = aws_rds_cluster.main.id
  instance_class     = "db.serverless"
  engine             = aws_rds_cluster.main.engine
  engine_version     = aws_rds_cluster.main.engine_version

  tags = merge(local.tags, { Name = "${local.name_prefix}-aurora-${count.index}" })
}
