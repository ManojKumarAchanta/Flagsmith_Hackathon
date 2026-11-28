#!/bin/bash
set -euo pipefail

parameter_name="$1"
compose_bucket="$2"
aws_region="$3"

cd /opt/flagsmith
aws ssm get-parameter \
  --name "$parameter_name" \
  --with-decryption \
  --query Parameter.Value \
  --output text \
  --region "$aws_region" > .env.tmp
chmod 0600 .env.tmp
mv .env.tmp .env

aws s3 cp "s3://${compose_bucket}/deploy/flagsmith/docker-compose.yml" docker-compose.yml --region "$aws_region"
aws s3 cp "s3://${compose_bucket}/deploy/flagsmith/configure-nginx.sh" configure-nginx.sh --region "$aws_region"
chmod 0750 configure-nginx.sh
./configure-nginx.sh
docker compose up -d
