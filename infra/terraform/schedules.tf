resource "aws_iam_role" "scheduler" {
  name = "${local.name}-scheduler"
  assume_role_policy = jsonencode({
    Version = "2012-10-17",
    Statement = [{
      Effect    = "Allow",
      Principal = { Service = "scheduler.amazonaws.com" },
      Action    = "sts:AssumeRole",
      Condition = {
        StringEquals = { "aws:SourceAccount" = data.aws_caller_identity.current.account_id },
        ArnLike = {
          "aws:SourceArn" = "arn:${data.aws_partition.current.partition}:scheduler:${var.aws_region}:${data.aws_caller_identity.current.account_id}:schedule-group/default"
        }
      }
    }]
  })
}
resource "aws_iam_role_policy" "scheduler" {
  role = aws_iam_role.scheduler.id
  policy = jsonencode({
    Version   = "2012-10-17",
    Statement = [{ Effect = "Allow", Action = ["lambda:InvokeFunction"], Resource = [aws_lambda_function.ops.arn] }]
  })
}

resource "aws_scheduler_schedule" "recompute" {
  name                         = "${local.name}-recompute-scores"
  schedule_expression          = "rate(15 minutes)"
  schedule_expression_timezone = "UTC"
  depends_on                   = [aws_iam_role_policy.scheduler]
  flexible_time_window {
    mode = "OFF"
  }
  target {
    arn      = aws_lambda_function.ops.arn
    role_arn = aws_iam_role.scheduler.arn
    input    = jsonencode({ jobId = "00000000-0000-4000-8000-000000000001", task = "recompute_scores", payload = {} })
  }
}
resource "aws_scheduler_schedule" "active_users" {
  name                         = "${local.name}-active-users"
  schedule_expression          = "rate(1 day)"
  schedule_expression_timezone = "UTC"
  depends_on                   = [aws_iam_role_policy.scheduler]
  flexible_time_window {
    mode = "OFF"
  }
  target {
    arn      = aws_lambda_function.ops.arn
    role_arn = aws_iam_role.scheduler.arn
    input    = jsonencode({ jobId = "00000000-0000-4000-8000-000000000002", task = "refresh_active", payload = {} })
  }
}
resource "aws_scheduler_schedule" "analytics" {
  name                         = "${local.name}-analytics-refresh"
  schedule_expression          = "rate(1 hour)"
  schedule_expression_timezone = "UTC"
  depends_on                   = [aws_iam_role_policy.scheduler]
  flexible_time_window {
    mode = "OFF"
  }
  target {
    arn      = aws_lambda_function.ops.arn
    role_arn = aws_iam_role.scheduler.arn
    input    = jsonencode({ jobId = "00000000-0000-4000-8000-000000000003", task = "refresh_analytics", payload = {} })
  }
}

resource "aws_budgets_budget" "monthly" {
  name         = "${local.name}-monthly-budget"
  budget_type  = "COST"
  limit_amount = tostring(var.monthly_budget_usd)
  limit_unit   = "USD"
  time_unit    = "MONTHLY"
  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 80
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.billing_email]
  }
}

