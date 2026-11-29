#!/bin/bash
set -euo pipefail

cd /opt/flagsmith
python3 - <<'PY'
import re

secret = next(
    line.split('=', 1)[1]
    for line in open('.env', encoding='utf-8')
    if line.startswith('ORIGIN_VERIFY_SECRET=')
).rstrip('\r\n')
if not re.fullmatch(r'[A-Za-z0-9_-]{32,}', secret):
    raise SystemExit('ORIGIN_VERIFY_SECRET must be at least 32 URL-safe characters')

with open('/etc/nginx/sites-available/flagsmith', 'w', encoding='utf-8') as config:
    config.write(f'''server {{
    listen 8000 default_server;
    server_name _;
    gzip on;
    gzip_comp_level 5;
    gzip_min_length 256;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml image/svg+xml;
    if ($http_x_origin_verify != "{secret}") {{ return 403; }}
    location / {{
        proxy_pass http://127.0.0.1:8001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
        proxy_connect_timeout 10s;
        proxy_read_timeout 60s;
    }}
}}
''')
PY

rm -f /etc/nginx/sites-enabled/default
ln -sfn /etc/nginx/sites-available/flagsmith /etc/nginx/sites-enabled/flagsmith
nginx -t
systemctl enable --now nginx
systemctl reload nginx
