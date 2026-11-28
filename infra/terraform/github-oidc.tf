resource "aws_iam_openid_connect_provider" "github" {
  url             = "https://token.actions.githubusercontent.com"
  client_id_list  = ["sts.amazonaws.com"]
  thumbprint_list = [data.tls_certificate.github.certificates[0].sha1_fingerprint]
}

resource "aws_iam_role" "github_actions" {
  name = "${local.name}-github-actions"
  assume_role_policy = jsonencode({
    Version = "2012-10-17",
    Statement = [{
      Effect    = "Allow",
      Principal = { Federated = aws_iam_openid_connect_provider.github.arn },
      Action    = "sts:AssumeRoleWithWebIdentity",
      Condition = {
        StringEquals = {
          "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com",
          "token.actions.githubusercontent.com:sub" = "repo:${var.github_repository}:ref:refs/heads/${var.github_branch}"
        }
      }
    }]
  })
}

resource "aws_iam_role_policy" "github_actions" {
  name = "${local.name}-github-deployment"
  role = aws_iam_role.github_actions.id
  policy = jsonencode({
    Version = "2012-10-17",
    Statement = [
      {
        Effect = "Allow",
        Action = [
          "apigateway:*", "budgets:*", "cloudfront:*", "ec2:*", "lambda:*",
          "logs:*", "rds:*", "scheduler:*", "sts:GetCallerIdentity",
          "acm:DescribeCertificate", "acm:ListCertificates"
        ],
        Resource = "*"
      },
      {
        Effect = "Allow",
        Action = ["s3:GetBucketLocation", "s3:GetBucketVersioning", "s3:ListBucket"],
        Resource = [
          "arn:${data.aws_partition.current.partition}:s3:::${var.terraform_state_bucket}",
          aws_s3_bucket.frontend.arn
        ]
      },
      {
        Effect = "Allow",
        Action = [
          "s3:AbortMultipartUpload", "s3:DeleteObject", "s3:GetObject",
          "s3:GetObjectTagging", "s3:GetObjectVersion", "s3:ListMultipartUploadParts",
          "s3:PutObject", "s3:PutObjectTagging"
        ],
        Resource = [
          "arn:${data.aws_partition.current.partition}:s3:::${var.terraform_state_bucket}/stage/${var.github_repository}/*"
        ]
      },
      {
        Effect = "Allow",
        Action = [
          "s3:AbortMultipartUpload", "s3:DeleteObject", "s3:GetObject",
          "s3:GetObjectTagging", "s3:GetObjectVersion", "s3:ListMultipartUploadParts",
          "s3:PutObject", "s3:PutObjectTagging"
        ],
        Resource = ["${aws_s3_bucket.frontend.arn}/*"]
      },
      {
        Effect = "Allow",
        Action = ["iam:Get*"],
        Resource = [
          "arn:${data.aws_partition.current.partition}:iam::${data.aws_caller_identity.current.account_id}:role/${local.name}-lambda",
          "arn:${data.aws_partition.current.partition}:iam::${data.aws_caller_identity.current.account_id}:role/${local.name}-flagsmith-ssm",
          "arn:${data.aws_partition.current.partition}:iam::${data.aws_caller_identity.current.account_id}:role/${local.name}-scheduler",
          "arn:${data.aws_partition.current.partition}:iam::${data.aws_caller_identity.current.account_id}:role/${local.name}-github-actions",
          "arn:${data.aws_partition.current.partition}:iam::${data.aws_caller_identity.current.account_id}:instance-profile/${local.name}-flagsmith"
        ]
      },
      {
        Effect   = "Allow",
        Action   = ["iam:List*"],
        Resource = "*"
      },
      {
        Effect = "Allow",
        Action = ["iam:PassRole"],
        Resource = [
          "arn:${data.aws_partition.current.partition}:iam::${data.aws_caller_identity.current.account_id}:role/${local.name}-lambda",
          "arn:${data.aws_partition.current.partition}:iam::${data.aws_caller_identity.current.account_id}:role/${local.name}-flagsmith-ssm",
          "arn:${data.aws_partition.current.partition}:iam::${data.aws_caller_identity.current.account_id}:role/${local.name}-scheduler"
        ]
        Condition = {
          StringEquals = {
            "iam:PassedToService" = [
              "ec2.amazonaws.com",
              "lambda.amazonaws.com",
              "scheduler.amazonaws.com"
            ]
          }
        }
      },
      {
        Effect   = "Allow",
        Action   = ["iam:GetOpenIDConnectProvider", "iam:ListOpenIDConnectProviders"],
        Resource = aws_iam_openid_connect_provider.github.arn
      },
      {
        Effect = "Allow",
        Action = [
          "ssm:PutParameter", "ssm:DeleteParameter", "ssm:GetParameter",
          "ssm:AddTagsToResource", "ssm:RemoveTagsFromResource"
        ],
        Resource = [aws_ssm_parameter.flagsmith_env.arn]
      },
      {
        Effect   = "Allow",
        Action   = ["ssm:DescribeInstanceInformation"],
        Resource = "*"
      },
      {
        Effect = "Allow",
        Action = ["ssm:SendCommand"],
        Resource = [
          aws_instance.flagsmith.arn,
          "arn:${data.aws_partition.current.partition}:ssm:${var.aws_region}::document/AWS-RunShellScript"
        ]
      },
      {
        Effect   = "Allow",
        Action   = ["ssm:GetCommandInvocation", "ssm:ListCommandInvocations"],
        Resource = "*"
      }
    ]
  })
}

