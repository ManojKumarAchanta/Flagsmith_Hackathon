resource "aws_iam_role" "lambda" {
  name = "${local.name}-lambda"
  assume_role_policy = jsonencode({
    Version   = "2012-10-17",
    Statement = [{ Effect = "Allow", Principal = { Service = "lambda.amazonaws.com" }, Action = "sts:AssumeRole" }]
  })
}

resource "aws_iam_role_policy_attachment" "lambda_logs_vpc" {
  role       = aws_iam_role.lambda.name
  policy_arn = "arn:${data.aws_partition.current.partition}:iam::aws:policy/service-role/AWSLambdaVPCAccessExecutionRole"
}

resource "aws_iam_role_policy" "lambda_invoke_ops" {
  name = "${local.name}-invoke-ops"
  role = aws_iam_role.lambda.id
  policy = jsonencode({
    Version   = "2012-10-17",
    Statement = [{ Effect = "Allow", Action = ["lambda:InvokeFunction"], Resource = [aws_lambda_function.ops.arn] }]
  })
}

resource "aws_cloudwatch_log_group" "api" {
  name              = "/aws/lambda/${local.name}-api"
  retention_in_days = 7
}
resource "aws_cloudwatch_log_group" "ops" {
  name              = "/aws/lambda/${local.name}-ops"
  retention_in_days = 7
}
resource "aws_cloudwatch_log_group" "migrate" {
  name              = "/aws/lambda/${local.name}-migrate"
  retention_in_days = 7
}

resource "aws_lambda_function" "api" {
  function_name                  = "${local.name}-api"
  role                           = aws_iam_role.lambda.arn
  filename                       = data.archive_file.api.output_path
  source_code_hash               = data.archive_file.api.output_base64sha256
  handler                        = "lambda.handler"
  runtime                        = "nodejs22.x"
  architectures                  = ["arm64"]
  memory_size                    = 512
  timeout                        = 25
  reserved_concurrent_executions = var.lambda_reserved_concurrency
  vpc_config {
    subnet_ids         = aws_subnet.private[*].id
    security_group_ids = [aws_security_group.lambda.id]
  }
  environment {
    variables = {
      NODE_ENV                   = "production"
      DATABASE_URL               = "postgresql://${var.db_username}:${urlencode(var.db_password)}@${aws_db_instance.main.address}:5432/app?sslmode=require"
      JWT_SECRET                 = var.jwt_secret
      ADMIN_KEY                  = var.admin_key
      ORIGIN_VERIFY_SECRET       = var.origin_verify_secret
      ORIGIN_VERIFY_REQUIRED     = "true"
      APP_ORIGIN                 = "https://${var.app_origin_domain}"
      FLAGSMITH_API_URL          = "http://${aws_instance.flagsmith.private_ip}:8001/api/v1/"
      FLAGSMITH_ENVIRONMENT_KEY  = var.flagsmith_environment_key
      ROLLOUT_SALT               = var.origin_verify_secret
      ACTIVE_WINDOW_DAYS         = "15"
      METRICS_ENABLED_SEGMENTS   = "treatment,control"
      EXPERIMENT_TARGET_MULTIPLE = "10"
      LAMBDA_OPS_FUNCTION        = aws_lambda_function.ops.function_name
    }
  }
  depends_on = [aws_cloudwatch_log_group.api, aws_vpc_endpoint.lambda]
}

resource "aws_lambda_function" "ops" {
  function_name                  = "${local.name}-ops"
  role                           = aws_iam_role.lambda.arn
  filename                       = data.archive_file.ops.output_path
  source_code_hash               = data.archive_file.ops.output_base64sha256
  handler                        = "ops-lambda.handler"
  runtime                        = "nodejs22.x"
  architectures                  = ["arm64"]
  memory_size                    = 1024
  timeout                        = 900
  reserved_concurrent_executions = 2
  vpc_config {
    subnet_ids         = aws_subnet.private[*].id
    security_group_ids = [aws_security_group.lambda.id]
  }
  environment {
    variables = {
      NODE_ENV                  = "production"
      DATABASE_URL              = "postgresql://${var.db_username}:${urlencode(var.db_password)}@${aws_db_instance.main.address}:5432/app?sslmode=require"
      JWT_SECRET                = var.jwt_secret
      ADMIN_KEY                 = var.admin_key
      ORIGIN_VERIFY_SECRET      = var.origin_verify_secret
      APP_ORIGIN                = "https://${var.app_origin_domain}"
      FLAGSMITH_API_URL         = "http://${aws_instance.flagsmith.private_ip}:8001/api/v1/"
      FLAGSMITH_ENVIRONMENT_KEY = var.flagsmith_environment_key
      ROLLOUT_SALT              = var.origin_verify_secret
      ACTIVE_WINDOW_DAYS        = "15"
      METRICS_ENABLED_SEGMENTS  = "treatment,control"
    }
  }
  depends_on = [aws_cloudwatch_log_group.ops, aws_vpc_endpoint.lambda]
}

resource "aws_lambda_function" "migrate" {
  function_name    = "${local.name}-migrate"
  role             = aws_iam_role.lambda.arn
  filename         = data.archive_file.migrate.output_path
  source_code_hash = data.archive_file.migrate.output_base64sha256
  handler          = "migrate-lambda.handler"
  runtime          = "nodejs22.x"
  architectures    = ["arm64"]
  memory_size      = 1024
  timeout          = 900
  vpc_config {
    subnet_ids         = aws_subnet.private[*].id
    security_group_ids = [aws_security_group.lambda.id]
  }
  environment {
    variables = {
      NODE_ENV             = "production"
      DATABASE_URL         = "postgresql://${var.db_username}:${urlencode(var.db_password)}@${aws_db_instance.main.address}:5432/app?sslmode=require"
      JWT_SECRET           = var.jwt_secret
      ADMIN_KEY            = var.admin_key
      ORIGIN_VERIFY_SECRET = var.origin_verify_secret
      APP_ORIGIN           = "https://${var.app_origin_domain}"
      ROLLOUT_SALT         = var.origin_verify_secret
    }
  }
  depends_on = [aws_cloudwatch_log_group.migrate]
}

resource "aws_apigatewayv2_api" "api" {
  name          = "${local.name}-api"
  protocol_type = "HTTP"
  cors_configuration {
    allow_origins = ["https://${var.app_origin_domain}"]
    allow_methods = ["GET", "POST", "PATCH", "OPTIONS"]
    allow_headers = ["authorization", "content-type", "x-admin-key", "x-origin-verify"]
  }
}

resource "aws_apigatewayv2_integration" "api" {
  api_id                 = aws_apigatewayv2_api.api.id
  integration_type       = "AWS_PROXY"
  integration_uri        = aws_lambda_function.api.invoke_arn
  payload_format_version = "2.0"
  timeout_milliseconds   = 29000
}

resource "aws_apigatewayv2_route" "default" {
  api_id    = aws_apigatewayv2_api.api.id
  route_key = "$default"
  target    = "integrations/${aws_apigatewayv2_integration.api.id}"
}

resource "aws_apigatewayv2_stage" "default" {
  api_id      = aws_apigatewayv2_api.api.id
  name        = "$default"
  auto_deploy = true
  default_route_settings {
    throttling_burst_limit = 100
    throttling_rate_limit  = 50
  }
}

resource "aws_lambda_permission" "api_gateway" {
  statement_id  = "AllowHttpApiInvoke"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.api.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.api.execution_arn}/*/*"
}

