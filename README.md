# CloudCart — Serverless E-commerce Store

A coursework-ready serverless e-commerce application for AWS (SET 472). It includes a React + Vite + TypeScript storefront, Cognito authentication, API Gateway, Lambda, DynamoDB, SQS order processing with a dead-letter queue, S3 + CloudFront hosting, CloudWatch dashboard and alarms with SNS notifications, AWS SAM infrastructure as code, and a GitHub Actions CI/CD pipeline using OIDC.

> **Important:** This repository is a deployable implementation, not proof that AWS resources have already been deployed. You must deploy it in your own AWS account, run the tests/load test, and capture real evidence for the report. The payment flow is a clearly-labelled simulated sandbox; it does not charge cards or collect card numbers.

## Architecture

```mermaid
flowchart TD
  U[Customer browser] --> CF[CloudFront HTTPS]
  CF -->|Origin Access Control| S3[Private S3 bucket: React app]
  U -->|Sign up / sign in| COG[Cognito User Pool + Admins group]
  U -->|HTTPS + ID token| APIGW[API Gateway REST\nCognito authorizer, throttling]
  APIGW --> P[ListProducts Lambda]
  APIGW --> O[CreateOrder Lambda]
  APIGW --> H[ListOrders Lambda]
  APIGW --> A[AdminCreateProduct Lambda]
  P --> PT[(DynamoDB Products)]
  A --> PT
  O --> PT
  O --> OT[(DynamoDB Orders)]
  H --> OT
  O --> Q[SQS Order Queue]
  Q --> W[OrderWorker Lambda]
  W -->|QUEUED → PROCESSING → CONFIRMED| OT
  Q -->|after 3 failed attempts| DLQ[SQS Dead-letter Queue]
  W & O & P --> CW[CloudWatch Logs, Metrics, Dashboard, X-Ray]
  CW --> AL[Alarms: worker errors, DLQ depth, API 5XX]
  AL --> SNS[SNS topic → email]
  GH[GitHub Actions + OIDC] --> SAM[AWS SAM / CloudFormation]
```

### API

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/products` | Public | Active products (sorted, up to 200) |
| POST | `/orders` | Cognito | Create an order. Server re-prices every line from DynamoDB, writes `QUEUED` order, enqueues to SQS |
| GET | `/orders` | Cognito | Caller's own orders only (partition key = Cognito `sub`) |
| POST | `/admin/products` | Cognito + `Admins` group | Create a product |

Order lifecycle: `QUEUED` (API) → `PROCESSING` → `CONFIRMED` (worker). If SQS is unavailable the order is marked `FAILED` and the API returns 503. Worker transitions are conditional, so duplicate SQS deliveries are harmless; messages that fail 3 times move to the dead-letter queue and raise an alarm.

## Features

- Product catalogue with category filtering and search; demo catalogue when the API is not configured.
- Cognito registration, email verification (with resend), login and logout.
- Cart persisted in the browser; server-side price verification at checkout; simulated sandbox payment (approve/decline).
- Order history with live status updates while the SQS worker processes the order.
- Admin "Add product" form, shown only to members of the Cognito `Admins` group (also enforced by the API).
- S3 + CloudFront static hosting, API Gateway + Lambda (arm64, X-Ray tracing), DynamoDB (encrypted, point-in-time recovery), SQS (encrypted, DLQ), Cognito, CloudWatch dashboard and alarms → SNS email.
- SAM template, GitHub Actions CI/CD (tests on every PR, deploy on `main`), seed, smoke and load-test scripts, 16 backend unit tests.

## Prerequisites

- AWS account with permission to create CloudFormation, Lambda, API Gateway, S3, CloudFront, Cognito, DynamoDB, SQS, SNS, IAM and CloudWatch resources.
- AWS CLI v2, AWS SAM CLI, Node.js 22+, npm and Git.
- **Set an AWS Budget / billing alert before deployment.** Free-tier eligibility and prices vary by account, region and date.

## 1. Install and test locally

```bash
npm run install:all
```

```bash
npm test
```

`npm test` runs the backend unit tests (handlers are tested with in-memory DynamoDB/SQS fakes) and type-checks and builds the frontend. To preview the UI without AWS (demo catalogue, checkout disabled):

```bash
npm run dev
```

## 2. Deploy the backend infrastructure

Configure credentials locally with `aws configure` or AWS SSO. Never commit credentials.

```bash
sam build
```

```bash
sam deploy --guided --parameter-overrides Stage=prod AlarmEmail=you@example.com
```

Suggested stack name: `cloudcart`. `AlarmEmail` is optional (leave it empty to skip); if set, **confirm the SNS subscription email** AWS sends you. Keep `ConfirmChangeset` enabled and review every resource before confirming. Save the outputs: `ApiUrl`, `UserPoolId`, `UserPoolClientId`, `FrontendBucketName`, `CloudFrontDistributionId`, `CloudFrontUrl`, `ProductsTableName`, `DashboardUrl`.

To print the outputs again later:

```bash
aws cloudformation describe-stacks --stack-name cloudcart --query "Stacks[0].Outputs" --output table
```

## 3. Seed sample products

```bash
PRODUCTS_TABLE=<ProductsTableName> AWS_REGION=<region> npm run seed
```

This writes `backend/sample-products.json` into DynamoDB. Re-running is safe. Admins can also add products from the storefront (step 6).

## 4. Configure, build and upload the frontend

```bash
cp frontend/.env.example frontend/.env.local
```

Fill the values from the stack outputs:

```env
VITE_API_BASE_URL=https://YOUR_API_ID.execute-api.YOUR_REGION.amazonaws.com/prod
VITE_COGNITO_USER_POOL_ID=YOUR_USER_POOL_ID
VITE_COGNITO_CLIENT_ID=YOUR_USER_POOL_CLIENT_ID
VITE_AWS_REGION=YOUR_REGION
```

```bash
npm --prefix frontend run build
```

```bash
aws s3 sync frontend/dist s3://YOUR_FRONTEND_BUCKET --delete
```

```bash
aws cloudfront create-invalidation --distribution-id YOUR_DISTRIBUTION_ID --paths '/*'
```

Open the `CloudFrontUrl` output. (After CI/CD is set up, step 8 does all of this automatically.)

## 5. Smoke test

```bash
API_BASE_URL='https://YOUR_API_ID.execute-api.YOUR_REGION.amazonaws.com/prod' npm run smoke
```

It checks that `/products` is public with CORS headers, that the CORS preflight for `/orders` succeeds without a token, and that `/orders` and `/admin/products` reject anonymous callers with a CORS-enabled 401. Add `ID_TOKEN=<Cognito id token>` to also test an authenticated call.

## 6. Make a user an admin

The template creates the `Admins` Cognito group. Register a user in the storefront, confirm their email, then:

```bash
aws cognito-idp admin-add-user-to-group --user-pool-id <UserPoolId> --username <email> --group-name Admins
```

Sign out and back in: an **Admin** badge and an **Add product** link appear. Do not add ordinary customers to this group.

## 7. Load test

Run only against your own deployment, at a low rate, and stop if errors or unexpected charges appear:

```bash
API_BASE_URL='https://.../prod' DURATION_SECONDS=60 CONCURRENCY=5 npm run loadtest
```

The script is capped at 120 s and concurrency 10, and prints requests, error rate, requests/second, average, p50, p95, p99 and max latency, and the start time. **It does not by itself prove that capacity scaled.** Open the `DashboardUrl` output for the same time window and capture Lambda `Invocations`, `Duration`, `ConcurrentExecutions` and `Throttles`, and API Gateway `Count`/`4XXError`/`5XXError`. Report observed metrics rather than claiming an unobserved scale-out. Note the API stage is throttled to 50 requests/second (burst 100) to protect your bill — raise `ThrottlingRateLimit` in `template.yaml` if you deliberately test beyond that.

## 8. CI/CD with GitHub Actions

`.github/workflows/deploy.yml` runs unit tests, the frontend build and `sam validate --lint` on every pull request and push. On `main` it also deploys the SAM stack, reads the stack outputs, builds and uploads the frontend, invalidates CloudFront and runs the smoke test.

One-time setup — create the OIDC deploy role (no long-lived access keys):

```bash
aws cloudformation deploy --template-file infra/github-oidc-role.yaml --stack-name cloudcart-github-oidc --capabilities CAPABILITY_IAM --parameter-overrides GitHubOrg=<owner> GitHubRepo=<repo>
```

Use `CreateOidcProvider=false` if your account already has the GitHub OIDC provider. Then add these repository secrets (Settings → Secrets and variables → Actions):

- `AWS_ROLE_ARN` — the `RoleArn` output of the stack above.
- `AWS_REGION` — for example `us-east-1` (must match where you deployed).
- `ALARM_EMAIL` — optional, email for alarm notifications.

The role trusts only this repository's `main` branch / `production` environment. It uses `PowerUserAccess` plus IAM permissions limited to roles named `cloudcart-*`; tighten further for production.

## 9. Monitoring and alerting

The stack creates a CloudWatch dashboard (`DashboardUrl` output) and three alarms wired to the SNS topic:

| Alarm | Fires when |
|---|---|
| `WorkerErrorAlarm` | An order worker invocation fails outright (crash, timeout) in a minute |
| `DeadLetterQueueAlarm` | Any order message lands in the dead-letter queue |
| `ApiServerErrorAlarm` | API Gateway returns ≥ 5 server errors per minute for 2 minutes |

**Demonstrating an alert safely (test stack only):** send a malformed message directly to the order queue. The worker fails it three times, it moves to the DLQ, and `DeadLetterQueueAlarm` goes to `ALARM` and emails you. Each failed attempt is also visible in the worker's CloudWatch logs (`order worker record failed`). No code change needed:

```bash
aws sqs send-message --queue-url <OrderQueueUrl> --message-body '{"bad":"message"}'
```

Wait ~5–10 minutes (three visibility timeouts) and capture the alarm history and email. Afterwards purge the DLQ:

```bash
aws sqs purge-queue --queue-url <OrderDeadLetterQueueUrl>
```

## Security notes

- HTTPS everywhere: CloudFront redirects HTTP to HTTPS; API Gateway is HTTPS-only.
- Cognito handles passwords (min 10 chars, mixed case, number, symbol); the app never stores or logs them.
- Protected routes use a Cognito authorizer; the CORS preflight is deliberately unauthenticated, and API Gateway error responses carry CORS headers so the browser sees real 401/403s.
- Users can only read their own orders: the Orders partition key is the Cognito `sub` from the validated token.
- Prices are always taken from DynamoDB, never from the client.
- DynamoDB, SQS and SNS are encrypted at rest; DynamoDB has point-in-time recovery.
- S3 blocks all public access; CloudFront reads it via Origin Access Control.
- Each Lambda role is scoped to the specific tables/queue it needs (SAM policy templates).
- API stage throttling limits abuse and cost.
- No payment card data is requested or stored. The payment sandbox is a deterministic demo outcome.
- Before any production use: add AWS WAF, idempotency keys, inventory reservation, a real payment provider's hosted checkout, and restrict CORS to the CloudFront domain.

## Cleanup

After grading, empty the frontend bucket, then delete the stacks:

```bash
aws s3 rm s3://<FrontendBucketName> --recursive
```

```bash
sam delete --stack-name cloudcart
```

```bash
aws cloudformation delete-stack --stack-name cloudcart-github-oidc
```

CloudFront deletion can take a while. Confirm no orphaned resources remain and keep your billing alert active until everything is removed.

## Repository layout

- `frontend/` — React storefront (`src/App.tsx`, `src/api.ts`).
- `backend/` — Lambda handlers (`src/handlers`), shared helpers (`src/lib`), unit tests (`test/`), sample products.
- `template.yaml` — AWS SAM infrastructure for the application.
- `infra/github-oidc-role.yaml` — one-time CI/CD deploy role.
- `scripts/` — seed, smoke and load-test scripts.
- `.github/workflows/deploy.yml` — CI/CD pipeline.
- `docs/` — report, demo script, team roles and viva Q&A.
