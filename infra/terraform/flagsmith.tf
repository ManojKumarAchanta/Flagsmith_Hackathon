resource "aws_iam_role" "ec2" {
  name = "${local.name}-flagsmith-ssm"
  assume_role_policy = jsonencode({
    Version   = "2012-10-17",
    Statement = [{ Effect = "Allow", Principal = { Service = "ec2.amazonaws.com" }, Action = "sts:AssumeRole" }]
  })
}

resource "aws_iam_role_policy_attachment" "ssm" {
  role       = aws_iam_role.ec2.name
  policy_arn = "arn:${data.aws_partition.current.partition}:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

resource "aws_iam_instance_profile" "ec2" {
  name = "${local.name}-flagsmith"
  role = aws_iam_role.ec2.name
}

resource "aws_iam_role_policy" "flagsmith_bootstrap" {
  name = "${local.name}-flagsmith-bootstrap"
  role = aws_iam_role.ec2.id
  policy = jsonencode({
    Version = "2012-10-17",
    Statement = [
      {
        Effect   = "Allow",
        Action   = ["ssm:GetParameter"],
        Resource = [aws_ssm_parameter.flagsmith_env.arn]
      },
      {
        Effect = "Allow",
        Action = ["s3:GetObject"],
        Resource = [
          aws_s3_object.flagsmith_compose.arn,
          aws_s3_object.flagsmith_nginx.arn,
          aws_s3_object.flagsmith_refresh.arn
        ]
      }
    ]
  })
}

resource "aws_instance" "flagsmith" {
  ami                    = data.aws_ami.ubuntu.id
  instance_type          = "t3.small"
  subnet_id              = aws_subnet.public[0].id
  private_ip             = cidrhost(local.public_cidrs[0], 10)
  vpc_security_group_ids = [aws_security_group.flagsmith.id]
  iam_instance_profile   = aws_iam_instance_profile.ec2.name
  user_data = templatefile("${path.module}/../../deploy/flagsmith/user_data.sh", {
    aws_region          = var.aws_region
    compose_bucket      = aws_s3_bucket.frontend.id
    flagsmith_env_param = "/${local.name}/flagsmith/env"
  })
  user_data_replace_on_change = true
  root_block_device {
    volume_type           = "gp3"
    volume_size           = 20
    encrypted             = true
    delete_on_termination = true
  }
  credit_specification { cpu_credits = "standard" }
  metadata_options {
    http_endpoint = "enabled"
    http_tokens   = "required"
  }
  depends_on = [
    aws_iam_role_policy_attachment.ssm,
    aws_iam_role_policy.flagsmith_bootstrap,
    aws_s3_object.flagsmith_compose,
    aws_s3_object.flagsmith_nginx,
    aws_s3_object.flagsmith_refresh
  ]
}

resource "aws_eip" "flagsmith" {
  domain   = "vpc"
  instance = aws_instance.flagsmith.id
}

data "aws_ami" "ubuntu" {
  most_recent = true
  owners      = ["099720109477"]
  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd-gp3/ubuntu-noble-24.04-amd64-server-*"]
  }
  filter {
    name   = "virtualization-type"
    values = ["hvm"]
  }
  filter {
    name   = "architecture"
    values = ["x86_64"]
  }
}

