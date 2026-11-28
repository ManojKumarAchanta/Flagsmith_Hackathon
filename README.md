# Flagsmith Hackathon

Stage is a streaming-catalogue demo with country-aware home rails, server-managed experiment cohorts, personalized recommendations, and a Flagsmith integration.

## Repository layout

- `client/`: React/Vite frontend.
- `server/`: Fastify API, PostgreSQL migrations, background operations, metrics, and Flagsmith integration.
- `infra/terraform/`: Terraform root for networking, database, compute, edge delivery, schedules, and GitHub OIDC.
- `deploy/flagsmith/`: Flagsmith container configuration and EC2 bootstrap scripts.
- `.github/workflows/`: continuous integration and manual deployment.

The API and frontend are built and deployed together. The frontend calls `/svc/v1`; Vite proxies that path to the local API, and CloudFront routes it to API Gateway in AWS.

## Requirements

- Node.js 22 and npm
- Docker with the Compose plugin
- `curl` and `jq` for the local data-seeding commands
- For AWS deployment: AWS CLI, Terraform 1.8.5, an AWS account, and a DNS-managed domain

## Run the full application locally

### 1. Configure the API

Copy the server environment template and replace its placeholder secrets:

```sh
cp server/.env.example server/.env
```

Set `JWT_SECRET`, `ADMIN_KEY`, `ORIGIN_VERIFY_SECRET`, and `ROLLOUT_SALT` to random local-only values. `ORIGIN_VERIFY_REQUIRED=false` is only for local development; production rejects this setting. The example database URL matches the included local PostgreSQL container.

### 2. Start PostgreSQL and install the server

```sh
docker compose -f server/docker-compose.yml up -d
cd server
npm ci
npm run migrate:up
npm run dev
```

The API listens on `http://localhost:3000`. Leave this terminal running. `npm run dev` loads `server/.env` automatically.

### 3. Seed catalogue data and demo users

In another terminal, use the `ADMIN_KEY` from `server/.env`. The API starts each operation asynchronously; poll its job endpoint until the status is `completed` before starting the next operation.

```sh
export ADMIN_KEY='your-local-admin-key'

run_admin_job() {
  response=$(curl -fsS -X POST "http://localhost:3000/svc/v1$1" \
    -H "X-Admin-Key: $ADMIN_KEY" -H 'Content-Type: application/json' -d "$2")
  job_id=$(printf '%s' "$response" | jq -r .jobId)
  while true; do
    job=$(curl -fsS "http://localhost:3000/svc/v1/admin/jobs/$job_id" \
      -H "X-Admin-Key: $ADMIN_KEY")
    status=$(printf '%s' "$job" | jq -r .status)
    case "$status" in
      completed) printf '%s\n' "$job"; return 0 ;;
      failed) printf '%s\n' "$job" >&2; return 1 ;;
    esac
    sleep 2
  done
}

run_admin_job /admin/seed/catalogue '{}'
run_admin_job /admin/onboard/users '{"total":6000,"active":4000,"seed":2026}'
run_admin_job /admin/rollout '{"base":"total","treatmentPct":10,"controlPct":10}'
run_admin_job /admin/recompute-scores '{}'
```

The seeded demo accounts use IDs `mock-user-000001` through `mock-user-006000`.

### 4. Start the frontend

In a third terminal:

```sh
cp client/.env.example client/.env.local
cd client
npm ci
npm run dev
```

Open the URL Vite prints (normally `http://localhost:5173`) and sign in with a seeded demo user. `VITE_API_BASE_URL=/svc/v1` is set in the example, and the Vite proxy forwards API requests to port 3000. Set `API_PROXY_TARGET` if your local API uses another address.

### Optional: run Flagsmith locally

Flagsmith is not required for the app or experiment to work. To test its integration, start the development-only stack in another terminal:

```sh
docker compose -f flagsmith-local/docker-compose.yml up -d
```

Visit `http://localhost:8000`, create a local Flagsmith project/environment, then set its client environment ID in `client/.env.local` as `VITE_FLAGSMITH_ENVIRONMENT_ID`. Set `VITE_FLAGSMITH_API_URL=http://localhost:8000/api/v1/` in the same file. For server-side synchronization, set `FLAGSMITH_ENVIRONMENT_KEY` in `server/.env` to the server-side environment key and restart the API. The local Compose stack uses development credentials and must not be used in production.

To stop local services, run `docker compose -f server/docker-compose.yml down` and, if used, `docker compose -f flagsmith-local/docker-compose.yml down`.

## Checks

Run the relevant checks from the repository root:

```sh
(cd server && npm run lint && npm run typecheck && npm test && npm run build)
(cd client && npm run lint && npm test && npm run build)
(cd infra/terraform && terraform fmt -check -recursive && terraform init -backend=false -input=false && terraform validate)
```

## Deploy to AWS

The deployment uses a CloudFront distribution for the frontend and API, a private PostgreSQL database, Lambda functions, and a Flagsmith EC2 instance. Provisioning can incur AWS charges; review the Terraform plan and budget before applying.

### 1. Prepare AWS, DNS, and certificates

1. Choose two DNS names, one for the app and one for Flagsmith (for example, `stage.example.com` and `flagsmith.example.com`).
2. Request an ACM certificate in **us-east-1** covering both names and complete DNS validation. CloudFront requires the certificate to be in this region.
3. Create an S3 bucket for Terraform state in your chosen AWS region. Keep public access blocked and versioning enabled. The bucket must exist before Terraform initialization.
4. Configure AWS CLI credentials for the account that will perform the initial Terraform apply.

### 2. Build the application and initialize Terraform

```sh
(cd server && npm ci && npm run build)
(cd client && npm ci && npm run build)
cd infra/terraform
terraform init \
  -backend-config="bucket=YOUR_TERRAFORM_STATE_BUCKET" \
  -backend-config="key=stage/OWNER/REPOSITORY/terraform.tfstate" \
  -backend-config="region=YOUR_AWS_REGION" \
  -backend-config="encrypt=true" \
  -backend-config="use_lockfile=true"
```

Create `infra/terraform/terraform.tfvars` (this file is git-ignored) with the following values:

```hcl
aws_region                 = "us-east-1"
app_origin_domain          = "stage.example.com"
flagsmith_domain           = "flagsmith.example.com"
cloudfront_certificate_arn = "arn:aws:acm:us-east-1:ACCOUNT_ID:certificate/CERTIFICATE_ID"
github_repository          = "OWNER/REPOSITORY"
terraform_state_bucket     = "YOUR_TERRAFORM_STATE_BUCKET"
billing_email              = "you@example.com"

db_password                = "GENERATE_A_LONG_RANDOM_VALUE"
jwt_secret                 = "GENERATE_AT_LEAST_32_RANDOM_CHARACTERS"
admin_key                  = "GENERATE_AT_LEAST_16_RANDOM_CHARACTERS"
origin_verify_secret       = "GENERATE_AT_LEAST_32_URL_SAFE_CHARACTERS"
flagsmith_django_secret    = "GENERATE_AT_LEAST_32_URL_SAFE_CHARACTERS"
flagsmith_warehouse_secret = "GENERATE_AT_LEAST_32_URL_SAFE_CHARACTERS"
```

Generate secret values locally (do not commit them), for example with `openssl rand -hex 32`. `flagsmith_environment_key` can be added after creating a Flagsmith environment; it defaults to empty.

### 3. Create infrastructure and the GitHub deployment role

```sh
terraform plan
terraform apply
terraform output -raw github_actions_role_arn
```

The initial apply is run from your AWS CLI identity. It creates the GitHub Actions OIDC provider and a role restricted to the configured repository and branch.

### 4. Configure GitHub Actions

In the repository's **Settings → Secrets and variables → Actions**, add these repository variables:

- `AWS_ROLE_ARN`: the `github_actions_role_arn` output
- `AWS_REGION`: the Terraform region
- `APP_ORIGIN_DOMAIN`: the app DNS name
- `FLAGSMITH_DOMAIN`: the Flagsmith DNS name
- `CLOUDFRONT_CERTIFICATE_ARN`: the us-east-1 certificate ARN
- `TF_STATE_BUCKET`: the Terraform state bucket
- `BILLING_EMAIL`: email address for the AWS budget alert
- `FLAGSMITH_ENVIRONMENT_ID`: optional client environment ID, once configured

Add these repository secrets:

- `DB_PASSWORD`, `JWT_SECRET`, `ADMIN_KEY`, `ORIGIN_VERIFY_SECRET`
- `FLAGSMITH_DJANGO_SECRET`, `FLAGSMITH_WAREHOUSE_SECRET`
- `FLAGSMITH_ENVIRONMENT_KEY`: optional server-side environment key

These values must match the corresponding values in `terraform.tfvars`. Optional Flagsmith registration variables are `FLAGSMITH_PREVENT_SIGNUP` and `FLAGSMITH_ALLOW_REGISTRATION_WITHOUT_INVITE`; optional budget configuration is `MONTHLY_BUDGET_USD`.

### 5. Deploy and configure DNS

Push the code to the configured branch, then run **Actions → Deploy → Run workflow**. Leave `bootstrap_demo_data` enabled to migrate the database, seed the full catalogue, create 6,000 demo users, assign experiment cohorts, and compute initial scores.

Create DNS records for both hostnames pointing to the Terraform outputs `app_cloudfront_domain` and `flagsmith_cloudfront_domain` (use your DNS provider's CloudFront alias/flattening record if required). Wait for DNS and certificate validation/propagation before testing the site.

For Flagsmith, open its DNS name, finish the initial setup, create a project/environment, then add its server-side environment key to GitHub secrets and its client environment ID to GitHub variables. Run the Deploy workflow again to publish those frontend values and refresh the Flagsmith deployment. The app/API can run without a Flagsmith environment key, but flag evaluation and identity synchronization will be unavailable.

Terraform resources are grouped by concern in `infra/terraform/`: `network.tf`, `database.tf`, `compute.tf`, `edge.tf`, `flagsmith.tf`, `schedules.tf`, `github-oidc.tf`, `artifacts.tf`, and `outputs.tf`. All files remain in one root module so resource references and the deployment workflow stay straightforward.
