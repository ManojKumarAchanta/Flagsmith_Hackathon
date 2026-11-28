output "github_actions_role_arn" {
  value = aws_iam_role.github_actions.arn
}

output "app_cloudfront_domain" {
  value = aws_cloudfront_distribution.app.domain_name
}

output "app_cloudfront_url" {
  value = "https://${aws_cloudfront_distribution.app.domain_name}"
}

output "app_cloudfront_distribution_id" {
  value = aws_cloudfront_distribution.app.id
}

output "flagsmith_cloudfront_domain" {
  value = aws_cloudfront_distribution.flagsmith.domain_name
}

output "flagsmith_cloudfront_url" {
  value = "https://${aws_cloudfront_distribution.flagsmith.domain_name}"
}

output "frontend_bucket" {
  value = aws_s3_bucket.frontend.id
}

output "api_function_name" {
  value = aws_lambda_function.api.function_name
}

output "migration_function_name" {
  value = aws_lambda_function.migrate.function_name
}

output "ops_function_name" {
  value = aws_lambda_function.ops.function_name
}

output "flagsmith_instance_id" {
  value = aws_instance.flagsmith.id
}

output "flagsmith_env_parameter" {
  value = aws_ssm_parameter.flagsmith_env.name
}
