resource "aws_iam_role" "sfn" {
  name = "${local.name_prefix}-sfn-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Action    = "sts:AssumeRole"
      Effect    = "Allow"
      Principal = { Service = "states.amazonaws.com" }
    }]
  })

  tags = local.tags
}

locals {
  sfn_definition = jsonencode({
    Comment = "Placeholder — wire Lambda / ECS / Bedrock for AI draft + PO aggregation"
    StartAt = "NoOp"
    States = {
      NoOp = {
        Type = "Pass"
        Result = {
          ok      = true
          message = "Replace with real steps: ingest → Bedrock → persist"
        }
        End = true
      }
    }
  })
}

resource "aws_sfn_state_machine" "mergetasks_placeholder" {
  name     = "${local.name_prefix}-workflow-placeholder"
  role_arn = aws_iam_role.sfn.arn

  definition = local.sfn_definition

  tags = local.tags
}
