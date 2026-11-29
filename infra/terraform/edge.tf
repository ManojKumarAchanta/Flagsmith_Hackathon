locals {
  flagsmith_base_host     = var.flagsmith_base_host != "" ? var.flagsmith_base_host : "localhost:8000"
  flagsmith_allowed_hosts = var.flagsmith_base_host != "" ? "${var.flagsmith_base_host},${cidrhost(local.public_cidrs[0], 10)},127.0.0.1,localhost" : "*"
}

resource "aws_s3_bucket" "frontend" {
  bucket = "${local.name}-frontend-${data.aws_caller_identity.current.account_id}"
}
resource "aws_s3_bucket_public_access_block" "frontend" {
  bucket                  = aws_s3_bucket.frontend.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}
resource "aws_s3_bucket_versioning" "frontend" {
  bucket = aws_s3_bucket.frontend.id
  versioning_configuration { status = "Enabled" }
}
resource "aws_s3_bucket_server_side_encryption_configuration" "frontend" {
  bucket = aws_s3_bucket.frontend.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_object" "flagsmith_compose" {
  bucket       = aws_s3_bucket.frontend.id
  key          = "deploy/flagsmith/docker-compose.yml"
  source       = "${path.module}/../../deploy/flagsmith/docker-compose.yml"
  etag         = filemd5("${path.module}/../../deploy/flagsmith/docker-compose.yml")
  content_type = "text/yaml"
}

resource "aws_s3_object" "flagsmith_nginx" {
  bucket       = aws_s3_bucket.frontend.id
  key          = "deploy/flagsmith/configure-nginx.sh"
  source       = "${path.module}/../../deploy/flagsmith/configure-nginx.sh"
  etag         = filemd5("${path.module}/../../deploy/flagsmith/configure-nginx.sh")
  content_type = "text/x-shellscript"
}

resource "aws_s3_object" "flagsmith_refresh" {
  bucket       = aws_s3_bucket.frontend.id
  key          = "deploy/flagsmith/refresh.sh"
  source       = "${path.module}/../../deploy/flagsmith/refresh.sh"
  etag         = filemd5("${path.module}/../../deploy/flagsmith/refresh.sh")
  content_type = "text/x-shellscript"
}

resource "aws_ssm_parameter" "flagsmith_env" {
  name        = "/${local.name}/flagsmith/env"
  description = "Flagsmith private runtime environment"
  type        = "SecureString"
  value = join("\n", [
    "FLAGSMITH_IMAGE_TAG=${var.flagsmith_image_tag}",
    "FLAGSMITH_DOMAIN=${local.flagsmith_base_host}",
    "FLAGSMITH_ALLOWED_HOSTS=${local.flagsmith_allowed_hosts}",
    "ORIGIN_VERIFY_SECRET=${var.origin_verify_secret}",
    "PREVENT_SIGNUP=${var.flagsmith_prevent_signup}",
    "ALLOW_REGISTRATION_WITHOUT_INVITE=${var.flagsmith_allow_registration_without_invite}",
    "DATABASE_URL=postgresql://${var.db_username}:${urlencode(var.db_password)}@${aws_db_instance.main.address}:5432/flagsmith?sslmode=require",
    "DJANGO_SECRET_KEY=${var.flagsmith_django_secret}",
    "WAREHOUSE_CREDENTIALS_SECRET=${var.flagsmith_warehouse_secret}",
  ])
}

resource "aws_cloudfront_origin_access_control" "frontend" {
  name                              = "${local.name}-frontend"
  description                       = "Private S3 origin access"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

resource "aws_s3_bucket_policy" "frontend" {
  bucket = aws_s3_bucket.frontend.id
  policy = jsonencode({
    Version = "2012-10-17",
    Statement = [{
      Effect    = "Allow",
      Principal = { Service = "cloudfront.amazonaws.com" },
      Action    = "s3:GetObject",
      Resource  = "${aws_s3_bucket.frontend.arn}/*",
      Condition = { StringEquals = { "AWS:SourceArn" = aws_cloudfront_distribution.app.arn } }
    }]
  })
}

resource "aws_cloudfront_cache_policy" "disabled" {
  name        = "${local.name}-no-cache"
  min_ttl     = 0
  default_ttl = 0
  max_ttl     = 0
  parameters_in_cache_key_and_forwarded_to_origin {
    cookies_config {
      cookie_behavior = "none"
    }
    headers_config {
      header_behavior = "none"
    }
    query_strings_config {
      query_string_behavior = "none"
    }
  }
}
resource "aws_cloudfront_origin_request_policy" "api" {
  name = "${local.name}-api-origin"
  headers_config {
    header_behavior = "whitelist"
    headers {
      items = [
        "Access-Control-Request-Headers",
        "Access-Control-Request-Method",
        "Authorization",
        "Content-Type",
        "Origin",
        "X-Admin-Key"
      ]
    }
  }
  cookies_config {
    cookie_behavior = "none"
  }
  query_strings_config {
    query_string_behavior = "all"
  }
}

resource "aws_cloudfront_function" "spa_rewrite" {
  name    = "${local.name}-spa-rewrite"
  runtime = "cloudfront-js-1.0"
  comment = "Route extensionless frontend paths to the SPA entry point"
  publish = true
  code    = <<-JAVASCRIPT
    function handler(event) {
      var request = event.request;
      if (request.uri.indexOf('/svc/') !== 0 && request.uri.indexOf('.') === -1) {
        request.uri = '/index.html';
      }
      return request;
    }
  JAVASCRIPT
}

resource "aws_cloudfront_distribution" "app" {
  enabled             = true
  default_root_object = "index.html"
  origin {
    domain_name              = aws_s3_bucket.frontend.bucket_regional_domain_name
    origin_id                = "frontend-s3"
    origin_access_control_id = aws_cloudfront_origin_access_control.frontend.id
  }
  origin {
    domain_name = replace(aws_apigatewayv2_api.api.api_endpoint, "https://", "")
    origin_id   = "backend-api"
    custom_origin_config {
      http_port              = 80
      https_port             = 443
      origin_protocol_policy = "https-only"
      origin_ssl_protocols   = ["TLSv1.2"]
    }
    custom_header {
      name  = "X-Origin-Verify"
      value = var.origin_verify_secret
    }
  }
  default_cache_behavior {
    target_origin_id       = "frontend-s3"
    viewer_protocol_policy = "redirect-to-https"
    allowed_methods        = ["GET", "HEAD", "OPTIONS"]
    cached_methods         = ["GET", "HEAD"]
    compress               = true
    cache_policy_id        = aws_cloudfront_cache_policy.disabled.id
    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.spa_rewrite.arn
    }
  }
  ordered_cache_behavior {
    path_pattern             = "svc/*"
    target_origin_id         = "backend-api"
    viewer_protocol_policy   = "https-only"
    allowed_methods          = ["DELETE", "GET", "HEAD", "OPTIONS", "PATCH", "POST", "PUT"]
    cached_methods           = ["GET", "HEAD"]
    compress                 = true
    cache_policy_id          = aws_cloudfront_cache_policy.disabled.id
    origin_request_policy_id = aws_cloudfront_origin_request_policy.api.id
  }
  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }
  viewer_certificate {
    cloudfront_default_certificate = true
  }
}

resource "aws_cloudfront_distribution" "flagsmith" {
  enabled = true
  origin {
    domain_name = aws_eip.flagsmith.public_dns
    origin_id   = "flagsmith-ec2"
    custom_origin_config {
      http_port              = 8000
      https_port             = 443
      origin_protocol_policy = "http-only"
      origin_ssl_protocols   = ["TLSv1.2"]
    }
    custom_header {
      name  = "X-Origin-Verify"
      value = var.origin_verify_secret
    }
  }
  default_cache_behavior {
    target_origin_id         = "flagsmith-ec2"
    viewer_protocol_policy   = "redirect-to-https"
    allowed_methods          = ["DELETE", "GET", "HEAD", "OPTIONS", "PATCH", "POST", "PUT"]
    cached_methods           = ["GET", "HEAD"]
    compress                 = true
    cache_policy_id          = aws_cloudfront_cache_policy.disabled.id
    origin_request_policy_id = "216adef6-5c7f-47e4-b989-5492eafa07d3"
  }
  ordered_cache_behavior {
    path_pattern             = "/static/*"
    target_origin_id         = "flagsmith-ec2"
    viewer_protocol_policy   = "redirect-to-https"
    allowed_methods          = ["GET", "HEAD", "OPTIONS"]
    cached_methods           = ["GET", "HEAD"]
    compress                 = true
    cache_policy_id          = "658327ea-f89d-4fab-a63d-7e88639e58f6"
    origin_request_policy_id = "216adef6-5c7f-47e4-b989-5492eafa07d3"
  }
  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }
  viewer_certificate {
    cloudfront_default_certificate = true
  }
}

