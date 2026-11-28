#!/bin/bash
set -euo pipefail

apt-get update
DEBIAN_FRONTEND=noninteractive apt-get install -y awscli docker.io docker-compose-v2 nginx
systemctl enable --now docker

if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  printf '/swapfile none swap sw 0 0\n' >> /etc/fstab
fi

install -d -m 0750 /opt/flagsmith
cd /opt/flagsmith
aws s3 cp "s3://${compose_bucket}/deploy/flagsmith/refresh.sh" refresh.sh --region "${aws_region}"
chmod 0750 refresh.sh
./refresh.sh "${flagsmith_env_param}" "${compose_bucket}" "${aws_region}"
touch /opt/flagsmith/bootstrap-complete
