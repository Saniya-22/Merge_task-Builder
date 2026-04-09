locals {
  sqs_queues = {
    ai_draft = {
      name                       = "${local.name_prefix}-ai-draft"
      visibility_timeout_seconds = 300
      message_retention_seconds  = 1209600
    }
    notifications = {
      name                       = "${local.name_prefix}-notifications"
      visibility_timeout_seconds = 60
      message_retention_seconds  = 345600
    }
    approvals = {
      name                       = "${local.name_prefix}-approvals"
      visibility_timeout_seconds = 120
      message_retention_seconds  = 1209600
    }
  }
}

resource "aws_sqs_queue" "dlq" {
  for_each = local.sqs_queues

  name                      = "${each.value.name}-dlq"
  message_retention_seconds = each.value.message_retention_seconds

  tags = merge(local.tags, { Name = "${each.value.name}-dlq" })
}

resource "aws_sqs_queue" "main" {
  for_each = local.sqs_queues

  name                       = each.value.name
  visibility_timeout_seconds = each.value.visibility_timeout_seconds
  message_retention_seconds  = each.value.message_retention_seconds

  redrive_policy = jsonencode({
    deadLetterTargetArn = aws_sqs_queue.dlq[each.key].arn
    maxReceiveCount     = 5
  })

  tags = merge(local.tags, { Name = each.value.name })
}
