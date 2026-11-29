# ZUVIRA — Streaming Discovery & Experimentation

ZUVIRA is a country-aware streaming discovery demo built to show how feature flags and controlled experiments can shape a product experience. It combines a 6,400-title catalogue spanning eight regions, a React/Vite client, a Fastify/PostgreSQL API, and an optional self-hosted Flagsmith service.

## Product overview

The app demonstrates a measured rollout of personalized discovery instead of enabling a new recommendation experience for every viewer at once:

- **Three experiment cohorts:** `treatment`, `control`, and `outside`. All cohorts can see shared discovery rails; the treatment cohort also receives personalized **Made for You** and **Off the Radar** rails.
- **Regional discovery:** The home page includes country-specific popular titles alongside trending and top-rated movie and TV rails. Users can update their home country; the `app_theme` Flagsmith flag controls the app's color theme.
- **Viewer accounts:** Sign in with a seeded mock profile or create an account through the API. Sign-up detects the browser device and preselects a country from its locale; users can choose another country before creating the account.
- **Experiment operations:** Admins can preview or apply cohort allocations, synchronize identities and flags with Flagsmith, inspect user activity, and review engagement analytics.
- **Measurement:** The app tracks sessions and discovery interactions. The analytics page reports cohort engagement, click-through rates, funnel stages, country activity, and uplift using live server data when available.

## Screenshots

The screenshots below are arranged as a horizontal gallery. Scroll across the row to browse; select any image to open it at full size.

<table>
  <tr>
    <td><a href="./docs/screenshots/01-sign-in.png"><img src="./docs/screenshots/01-sign-in.png" width="320" alt="ZUVIRA sign-in page" /></a><br /><strong>Sign in</strong></td>
    <td><a href="./docs/screenshots/02-sign-up.png"><img src="./docs/screenshots/02-sign-up.png" width="320" alt="ZUVIRA account creation page" /></a><br /><strong>Create an account</strong></td>
    <td><a href="./docs/screenshots/03-admin-rollout.png"><img src="./docs/screenshots/03-admin-rollout.png" width="320" alt="Admin rollout controls and experiment summary" /></a><br /><strong>Rollout controls</strong></td>
    <td><a href="./docs/screenshots/04-admin-users.png"><img src="./docs/screenshots/04-admin-users.png" width="320" alt="Admin user and activity table" /></a><br /><strong>Users &amp; activity</strong></td>
    <td><a href="./docs/screenshots/05-experiment-analytics.png"><img src="./docs/screenshots/05-experiment-analytics.png" width="320" alt="Experiment analytics dashboard" /></a><br /><strong>Experiment analytics</strong></td>
    <td><a href="./docs/screenshots/06-flagsmith-features.png"><img src="./docs/screenshots/06-flagsmith-features.png" width="320" alt="Flagsmith feature flags for the ZUVIRA project" /></a><br /><strong>Flagsmith feature flags</strong></td>
    <td><a href="./docs/screenshots/07-flagsmith-identities.png"><img src="./docs/screenshots/07-flagsmith-identities.png" width="320" alt="Flagsmith identities for the ZUVIRA environment" /></a><br /><strong>Flagsmith identities</strong></td>
  </tr>
</table>

## Architecture

```mermaid
flowchart TB
    User["Viewer / Admin Browser"]

    subgraph AWS_Edge["AWS Edge & CDN"]
        CF_App["CloudFront (App)\nSPA + /svc/* API"]
        CF_FS["CloudFront (Flagsmith)\nSelf-Hosted Dashboard & API"]
    end

    subgraph Frontend_S3["Static Hosting"]
        S3_FE["S3 Bucket\nZUVIRA React/Vite SPA"]
    end

    subgraph VPC["AWS VPC (10.40.0.0/16)"]
        APIGW["API Gateway HTTP API\n/svc/*"]

        subgraph Private_Subnets["Private Subnets (Zero NAT Gateway)"]
            L_API["Lambda: api\nFastify 5 + JWT + Origin Verify"]
            L_OPS["Lambda: ops\nSeed, Onboard, Rollout, Scoring"]
            L_MIG["Lambda: migrate\nIdempotent SQL Runner"]
            RDS["RDS PostgreSQL 16 (db.t4g.micro)\nDBs: 'app' & 'flagsmith'"]
            VPCE["VPC Endpoints\n(S3 Gateway + Lambda Interface)"]
        end

        subgraph Public_Subnet["Public Subnet"]
            EC2_FS["EC2 t3.small (Self-Hosted Flagsmith)\nNginx :8000 (X-Origin-Verify) -> Docker :8001"]
        end
    end

    EB["EventBridge Scheduler\n15m: recompute_scores\n1h: refresh_analytics\n1d: refresh_active"]
    GHA["GitHub Actions (4 CD Pipelines)\ncd-frontend | cd-backend | cd-seed-users | cd-flagsmith"]

    User -->|"HTTPS /"| CF_App
    User -->|"HTTPS /api/v1 & UI"| CF_FS
    CF_App -->|"OAC"| S3_FE
    CF_App -->|"X-Origin-Verify"| APIGW --> L_API
    CF_FS -->|"X-Origin-Verify :8000"| EC2_FS
    L_API -->|"TLS verify-full"| RDS
    L_API -->|"Async Event"| L_OPS
    L_API -->|"Private IP :8001"| EC2_FS
    L_OPS --> RDS
    L_OPS -->|"Sync Traits"| EC2_FS
    L_MIG --> RDS
    EC2_FS --> RDS
    EB --> L_OPS
    GHA --> S3_FE
    GHA --> L_API
    GHA --> L_OPS
    GHA -->|"SSM SendCommand"| EC2_FS
```

## Technical Highlights

- **Frontend (`client/`)**: React 18, TypeScript, Redux Toolkit (five feature slices plus batched telemetry), Tailwind CSS with runtime CSS-variable themes, the Flagsmith JS SDK, an automatically advancing featured-title carousel, and scroll/mouse parallax. Flagsmith can configure the theme and experiment settings remotely.
- **Backend (`server/`)**: Fastify 5, Kysely + PostgreSQL, salted `scrypt` password hashing, 12-hour JWT user auth, `X-Admin-Key`-protected admin operations, and JWT- or key-authorized analytics endpoints. AWS Lambda packages separate the API, operations jobs, and migrations; a Python migration runner is also available at `server/scripts/migrate.py`.
- **Infrastructure & Split CD (`infra/terraform/`, `.github/workflows/`)**:
  - `cd-frontend.yml`: Builds and syncs `client/dist` to S3 + invalidates CloudFront.
  - `cd-backend.yml`: Builds & deploys `api` and `migrate` Lambdas, with optional async migration trigger.
  - `cd-seed-users.yml`: Builds & deploys `ops` Lambda and runs catalogue seeding, 6,000-user realistic-name onboarding (with optional flush), cohort rollout, and score recomputation.
  - `cd-flagsmith.yml`: Uploads Flagsmith config/scripts to S3 and refreshes Docker containers on EC2 via AWS SSM.

## Repository layout

- `client/`: React/Vite frontend.
- `server/`: Fastify API, PostgreSQL migrations, modular ops services, Lambdas, metrics, and Flagsmith integration.
- `infra/terraform/`: Terraform root for networking, database, compute, edge delivery, schedules, and IAM.
- `deploy/flagsmith/`: Flagsmith container configuration and EC2 bootstrap scripts.
- `.github/workflows/`: CI checks and 4 independent service CD workflows (`cd-frontend.yml`, `cd-backend.yml`, `cd-seed-users.yml`, `cd-flagsmith.yml`, plus full-stack `deploy.yml`).

The API and frontend are built and deployed together. The frontend calls `/svc/v1`; Vite proxies that path to the local API, and CloudFront routes it to API Gateway in AWS.

## Requirements

- Node.js 22 and npm
- Docker with the Compose plugin
- `curl` and `jq` for the local data-seeding commands
- For AWS deployment: AWS CLI, Terraform 1.10.5 or later, and an AWS account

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
These are synthetic users generated locally by the backend (the `seed` makes their generated activity and device assignments repeatable); they are not imported from an external user dataset. The 6,400 catalogue records come from the checked-in [`drama_catalogue.json`](./client/public/drama_catalogue.json).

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

## Deploy to AWS with CloudFront URLs

No custom domain, DNS records, or ACM certificate are required. AWS assigns a default HTTPS CloudFront URL to each distribution:

- The **app URL** serves the frontend and routes `/svc/*` to the backend API, so both use one hostname.
- The **Flagsmith URL** belongs to a separate CloudFront distribution.

After deployment, the workflow summary prints both URLs. Terraform also exposes `app_cloudfront_url` and `flagsmith_cloudfront_url`. AWS resources can incur charges; review the plan and the monthly budget before applying.

### 1. Prepare AWS and the Terraform state bucket

1. Create or choose an AWS account and configure AWS CLI credentials for the initial setup (for example, run `aws configure`).
2. Choose an AWS region; `us-east-1` is the default.
3. Create an S3 bucket for Terraform state in that region. Keep public access blocked, enable encryption and versioning, and note the bucket name. The bucket must exist before Terraform can initialize its remote backend.
4. Confirm the GitHub repository name in `owner/repository` form and choose the email address for AWS budget alerts.

### 2. Generate and store the deployment secrets

Generate random values locally with `openssl rand -hex 32`. Use a separate value for each secret; do not reuse passwords or commit them to Git.

| GitHub Actions secret | How to get it | Used for |
|---|---|---|
| `DB_PASSWORD` | Generate a random value locally. | Password for the application and Flagsmith PostgreSQL databases. |
| `JWT_SECRET` | Generate a random value locally (at least 32 characters). | Signing user login tokens. |
| `ADMIN_KEY` | Generate a separate random value locally (at least 16 characters). | Protecting administrative API operations. |
| `ORIGIN_VERIFY_SECRET` | Generate a separate random value locally (at least 32 URL-safe characters; hex output works). | CloudFront-to-origin verification for the API and Flagsmith origin. |
| `FLAGSMITH_DJANGO_SECRET` | Generate a separate random value locally (at least 32 URL-safe characters). | Flagsmith's Django application secret. |
| `FLAGSMITH_WAREHOUSE_SECRET` | Generate a separate random value locally (at least 32 URL-safe characters). | Flagsmith analytics warehouse credential secret. |
| `FLAGSMITH_ENVIRONMENT_KEY` | Create/get the **server-side environment key** in the Flagsmith environment after the first deployment; optional until Flagsmith is configured. | Server-side Flagsmith identity/flag synchronization. |

For the one-time Terraform bootstrap, put the first six generated values in `infra/terraform/terraform.tfvars` along with the non-secret settings below. This file is git-ignored; keep it on your machine and never commit it. The Terraform state also contains sensitive infrastructure values, so the state bucket must remain private.

```hcl
aws_region             = "us-east-1"
github_repository      = "OWNER/REPOSITORY"
terraform_state_bucket = "YOUR_TERRAFORM_STATE_BUCKET"
billing_email          = "you@example.com"

db_password                = "YOUR_DB_PASSWORD"
jwt_secret                 = "YOUR_JWT_SECRET"
admin_key                  = "YOUR_ADMIN_KEY"
origin_verify_secret       = "YOUR_ORIGIN_VERIFY_SECRET"
flagsmith_django_secret    = "YOUR_FLAGSMITH_DJANGO_SECRET"
flagsmith_warehouse_secret = "YOUR_FLAGSMITH_WAREHOUSE_SECRET"
```

### 3. Bootstrap AWS infrastructure

Build the Lambda bundles, then initialize and apply Terraform from the repository root:

Terraform packages `server/rds-ca-bundle.pem` with each database-using Lambda so Node.js can verify RDS TLS certificates. This is the AWS global RDS CA bundle; refresh it from [AWS's RDS trust store](https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem) when updating the bundle.

```sh
(cd server && npm ci && npm run build)
cd infra/terraform
terraform init \
  -backend-config="bucket=YOUR_TERRAFORM_STATE_BUCKET" \
  -backend-config="key=stage/OWNER/REPOSITORY/terraform.tfstate" \
  -backend-config="region=us-east-1" \
  -backend-config="encrypt=true" \
  -backend-config="use_lockfile=true"
terraform plan
terraform apply
```

This initial apply uses your local AWS CLI credentials and creates the infrastructure. It also creates the CloudFront distributions. The deployment workflow then sets the Flagsmith hostname to its AWS-assigned CloudFront URL automatically. The AWS identity used here must have permission to create and manage all resources in the Terraform configuration.

### 4. Add GitHub Actions variables and secrets

In GitHub, open **Repository → Settings → Secrets and variables → Actions**. Add the values as **repository variables** or **repository secrets** as indicated:

| Name | Store as | Value/source |
|---|---|---|
| `AWS_REGION` | Variable | The region used for Terraform and the state bucket; `us-east-1` if using the default. |
| `TF_STATE_BUCKET` | Variable | Name of the pre-created private Terraform state bucket. |
| `BILLING_EMAIL` | Variable | Your email address for the budget alert. |
| `AWS_ACCESS_KEY_ID` | Secret | Access key ID for a dedicated AWS deployment IAM user. |
| `AWS_SECRET_ACCESS_KEY` | Secret | Secret access key generated with that IAM user’s access key. |
| `DB_PASSWORD` | Secret | Same value as `db_password` in the local Terraform tfvars file. |
| `JWT_SECRET` | Secret | Same value as `jwt_secret` in the local Terraform tfvars file. |
| `ADMIN_KEY` | Secret | Same value as `admin_key` in the local Terraform tfvars file. |
| `ORIGIN_VERIFY_SECRET` | Secret | Same value as `origin_verify_secret` in the local Terraform tfvars file. |
| `FLAGSMITH_DJANGO_SECRET` | Secret | Same value as `flagsmith_django_secret` in the local Terraform tfvars file. |
| `FLAGSMITH_WAREHOUSE_SECRET` | Secret | Same value as `flagsmith_warehouse_secret` in the local Terraform tfvars file. |

Create a dedicated deployment IAM user in the AWS IAM console, then create an access key for it under **Security credentials → Access keys**. Have an AWS administrator grant it your organization-approved permissions for every Terraform resource and deployment step. Add the access key ID and secret access key to the GitHub repository secrets above; AWS shows the secret key only once. If using temporary AWS credentials, also add `AWS_SESSION_TOKEN` as a repository secret. Do not use root credentials or your personal production user. Access keys are long-lived credentials: rotate them if exposed and disable/delete them when no longer needed. **Switching from OIDC to access keys does not bypass missing IAM permissions or AWS Organizations SCP denies.**

`github_repository` and `github_branch` are supplied by the Terraform/workflow configuration. **Do not add** `APP_ORIGIN_DOMAIN`, `FLAGSMITH_DOMAIN`, or `CLOUDFRONT_CERTIFICATE_ARN`; the deployment uses AWS-assigned CloudFront URLs.

Optional settings are repository variables: `MONTHLY_BUDGET_USD` (defaults to `25`), `FLAGSMITH_PREVENT_SIGNUP`, `FLAGSMITH_ALLOW_REGISTRATION_WITHOUT_INVITE`, and `FLAGSMITH_ENVIRONMENT_ID`. The environment ID is a client-side value, not a secret; get it from the Flagsmith environment after first deployment. Add `FLAGSMITH_ENVIRONMENT_KEY` as a repository **secret** after retrieving the server-side key from that environment.

### 5. Run the deployment workflow

Push the configured branch, then open **Actions → Deploy → Run workflow**. Leave `bootstrap_demo_data` enabled to migrate the database, seed the catalogue and 6,000 synthetic demo users, assign experiment cohorts, and compute initial scores. The score recomputation can take several minutes on the small demo database instance; the ops Lambda uses a longer, bounded database timeout for this job.

The workflow builds the backend and frontend, applies Terraform, configures the Flagsmith CloudFront hostname, publishes the frontend, and displays the app/API and Flagsmith URLs in the run summary. No DNS or certificate setup is needed. Open the app URL from the summary to use the application.

### 6. Configure Flagsmith (optional)

Open the Flagsmith URL from the workflow summary and complete its initial setup. Create a project and environment, then add:

1. Its **client environment ID** as the `FLAGSMITH_ENVIRONMENT_ID` repository variable.
2. Its **server-side environment key** as the `FLAGSMITH_ENVIRONMENT_KEY` repository secret.

Run the Deploy workflow again to publish the frontend client ID and refresh the Flagsmith service. The app and API work without these optional settings, but Flagsmith flag evaluation and server-side identity synchronization remain disabled.

Terraform resources are grouped by concern in `infra/terraform/`: `network.tf`, `database.tf`, `compute.tf`, `edge.tf`, `flagsmith.tf`, `schedules.tf`, `github-oidc.tf`, `artifacts.tf`, and `outputs.tf`. All files remain in one root module so resource references and the deployment workflow stay straightforward.
