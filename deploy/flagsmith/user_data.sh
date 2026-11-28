#!/bin/bash
set -euo pipefail

apt-get update
DEBIAN_FRONTEND=noninteractive apt-get install -y ca-certificates curl docker.io docker-compose-v2 nginx unzip
curl --fail --silent --show-error --location \
  https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip \
  --output /tmp/awscliv2.zip
unzip -q /tmp/awscliv2.zip -d /tmp
/tmp/aws/install --update --bin-dir /usr/local/bin --install-dir /usr/local/aws-cli
rm -rf /tmp/aws /tmp/awscliv2.zip
aws --version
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
