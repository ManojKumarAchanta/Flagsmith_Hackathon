variable "aws_region" {
  type    = string
  default = "us-east-1"
}

variable "project" {
  type    = string
  default = "stage-streaming"
}

variable "environment" {
  type    = string
  default = "dev"
}

variable "app_origin_domain" {
  type = string
}

variable "flagsmith_domain" {
  type = string
}

variable "cloudfront_certificate_arn" {
  type        = string
  description = "ACM certificate ARN in us-east-1 covering both CloudFront aliases"
}

variable "github_repository" {
  type        = string
  description = "owner/repository for GitHub OIDC"
}

variable "terraform_state_bucket" {
  type        = string
  description = "Pre-created S3 bucket used by the Terraform S3 backend"
}

variable "github_branch" {
  type    = string
  default = "main"
}

variable "db_username" {
  type    = string
  default = "stage_admin"
}

variable "db_password" {
  type      = string
  sensitive = true
}

variable "jwt_secret" {
  type      = string
  sensitive = true
  validation {
    condition     = length(var.jwt_secret) >= 32
    error_message = "JWT_SECRET must be at least 32 characters."
  }
}

variable "admin_key" {
  type      = string
  sensitive = true
  validation {
    condition     = length(var.admin_key) >= 16
    error_message = "ADMIN_KEY must be at least 16 characters."
  }
}

variable "origin_verify_secret" {
  type      = string
  sensitive = true
  validation {
    condition     = can(regex("^[A-Za-z0-9_-]{32,}$", var.origin_verify_secret))
    error_message = "Use at least 32 URL-safe characters for the origin verification secret."
  }
}

variable "flagsmith_environment_key" {
  type      = string
  sensitive = true
  default   = ""
}

variable "flagsmith_django_secret" {
  type      = string
  sensitive = true
  validation {
    condition     = can(regex("^[A-Za-z0-9_-]{32,}$", var.flagsmith_django_secret))
    error_message = "Use at least 32 URL-safe characters for the Flagsmith Django secret."
  }
}

variable "flagsmith_warehouse_secret" {
  type      = string
  sensitive = true
  validation {
    condition     = can(regex("^[A-Za-z0-9_-]{32,}$", var.flagsmith_warehouse_secret))
    error_message = "Use at least 32 URL-safe characters for the warehouse secret."
  }
}

variable "flagsmith_prevent_signup" {
  type    = bool
  default = false
}

variable "flagsmith_allow_registration_without_invite" {
  type    = bool
  default = true
}

variable "flagsmith_image_tag" {
  type    = string
  default = "v2.295.2"
}

variable "monthly_budget_usd" {
  type    = number
  default = 25
}

variable "billing_email" {
  type = string
}

variable "lambda_reserved_concurrency" {
  type    = number
  default = 10
}

variable "db_backup_days" {
  type    = number
  default = 3
}
