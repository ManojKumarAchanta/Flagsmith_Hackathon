data "aws_availability_zones" "available" { state = "available" }
data "aws_ec2_managed_prefix_list" "cloudfront" {
  name = "com.amazonaws.global.cloudfront.origin-facing"
}
data "aws_caller_identity" "current" {}
data "aws_partition" "current" {}
data "tls_certificate" "github" {
  url = "https://token.actions.githubusercontent.com"
}

locals {
  name            = "${var.project}-${var.environment}"
  vpc_cidr        = "10.40.0.0/16"
  public_cidrs    = ["10.40.1.0/24", "10.40.2.0/24"]
  private_cidrs   = ["10.40.11.0/24", "10.40.12.0/24"]
  api_entry       = "${path.module}/../../server/dist/lambda.js"
  ops_entry       = "${path.module}/../../server/dist/ops-lambda.js"
  migrate_entry   = "${path.module}/../../server/dist/migrate-lambda.js"
  rds_ca_bundle   = "${path.module}/../../server/rds-ca-bundle.pem"
  module_manifest = "{\"type\":\"module\"}"
}

data "archive_file" "api" {
  type        = "zip"
  output_path = "${path.module}/../../server/dist/lambda.zip"
  source {
    content  = file(local.api_entry)
    filename = "lambda.js"
  }
  source {
    content  = local.module_manifest
    filename = "package.json"
  }
  source {
    content  = file(local.rds_ca_bundle)
    filename = "rds-ca-bundle.pem"
  }
}

data "archive_file" "ops" {
  type        = "zip"
  output_path = "${path.module}/../../server/dist/ops.zip"
  source {
    content  = file(local.ops_entry)
    filename = "ops-lambda.js"
  }
  source {
    content  = local.module_manifest
    filename = "package.json"
  }
  source {
    content  = file(local.rds_ca_bundle)
    filename = "rds-ca-bundle.pem"
  }
}

data "archive_file" "migrate" {
  type        = "zip"
  output_path = "${path.module}/../../server/dist/migrate.zip"
  source {
    content  = file(local.migrate_entry)
    filename = "migrate-lambda.js"
  }
  source {
    content  = local.module_manifest
    filename = "package.json"
  }
  source {
    content  = file(local.rds_ca_bundle)
    filename = "rds-ca-bundle.pem"
  }
}

