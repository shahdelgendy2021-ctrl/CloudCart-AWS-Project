# CloudCart — Serverless E-commerce Store

A coursework-ready serverless e-commerce reference implementation for AWS (SET 472). It includes a React + Vite + TypeScript storefront, Cognito authentication, API Gateway, Lambda, DynamoDB, SQS order processing, S3 + CloudFront hosting, CloudWatch alarms, and AWS SAM infrastructure as code.

> **Important:** This repository is a deployable starter implementation, not proof that AWS resources have already been deployed. You must deploy it in your own AWS account, configure the frontend environment, run the tests/load test, and capture real evidence. The payment flow is a clearly-labelled simulated sandbox; it does not charge cards or collect card numbers.

## Architecture

```mermaid
flowchart TD
  U[Customer browser] --> CF[CloudFront HTTPS]
  CF --> S3[S3 static website assets]
  U -->|HTTPS API| APIGW[API Gateway REST]
  U -->|Sign in| COG[Cognito User Pool]
  APIGW --> P[Products Lambda]
  APIGW --> O[Create Order Lambda]
  APIGW --> H[Order History Lambda]
  P --> DDB[(DynamoDB Products)]
  O --> DDB2[(DynamoDB Orders)]
  O --> Q[SQS Order Queue]
  Q --> W[Order Worker Lambda]
  W --> DDB2
  P --> CW[CloudWatch Logs / Metrics / Alarms]
  O --> CW
  W --> CW
  GH[GitHub Actions] --> SAM[AWS SAM / CloudFormation]
  SAM --> AWS[AWS resources]
```

## Features

- Product catalogue with category filtering and search.
- Cognito registration, login, and logout.
- Cart stored in the browser; checkout creates a simulated sandbox payment result.
- Authenticated order creation and order history.
- Order accepted into SQS and asynchronously marked `PROCESSING` then `CONFIRMED` by a Lambda worker.
- Admin-only product creation endpoint (Cognito group `Admins`).
- S3 + CloudFront static hosting, API Gateway + Lambda, DynamoDB, SQS, Cognito, CloudWatch.
- SAM template, GitHub Actions deployment workflow, and a simple load-test script.

## Prerequisites

- AWS account with permission to create CloudFormation, Lambda, API Gateway, S3, CloudFront, Cognito, DynamoDB, SQS, IAM, and CloudWatch resources.
- AWS CLI v2, AWS SAM CLI, Node.js 22+, npm, and Git.
- A GitHub repository for CI/CD.
- Set an AWS Budget / billing alert before deployment. Free-tier eligibility and prices vary by account, region, and date. CloudFront and other resources can incur charges.

## 1. Install

```bash
npm install
npm --prefix frontend install
npm --prefix backend install
```

## 2. Build and deploy backend infrastructure

Choose a region and configure credentials locally using `aws configure` or an AWS SSO profile. Never commit credentials.

```bash
sam build
sam deploy --guided
```

Suggested stack name: `cloudcart`. Keep `ConfirmChangeset` enabled. Review every resource and cost before confirming. Save the outputs, especially `ApiUrl`, `UserPoolId`, `UserPoolClientId`, `FrontendBucketName`, and `CloudFrontDistributionId`.

The template creates a private S3 bucket and CloudFront Origin Access Control. The bucket is not public.

## 3. Configure frontend

```bash
cp frontend/.env.example frontend/.env.local
```

Fill the values from SAM outputs:

```env
VITE_API_BASE_URL=https://YOUR_API_ID.execute-api.YOUR_REGION.amazonaws.com/prod
VITE_COGNITO_USER_POOL_ID=YOUR_USER_POOL_ID
VITE_COGNITO_CLIENT_ID=YOUR_USER_POOL_CLIENT_ID
VITE_AWS_REGION=YOUR_REGION
```

Then:

```bash
npm --prefix frontend run build
```

Upload the generated `frontend/dist` folder to the bucket output:

```bash
aws s3 sync frontend/dist s3://YOUR_FRONTEND_BUCKET --delete
aws cloudfront create-invalidation --distribution-id YOUR_DISTRIBUTION_ID --paths '/*'
```

Open the CloudFront URL from the stack output.

## 4. Create the Admin group (optional)

Create a Cognito group named `Admins` in the deployed User Pool, then add the designated admin user. The `POST /admin/products` endpoint checks the `cognito:groups` claim. Do not grant this group to ordinary customers.

## 5. Seed sample products

The Products Lambda starts with an empty table. Seed sample products by using the admin endpoint after creating an Admin user and signing in, or use the AWS Console / DynamoDB batch writer for a classroom demo. A sample JSON file is in `backend/sample-products.json`.

## 6. Test

```bash
npm --prefix frontend run lint
npm --prefix frontend run build
npm --prefix backend test
```

Run the API smoke test after deployment:

```bash
API_BASE_URL='https://.../prod' node scripts/smoke-test.mjs
```

Run a small load test only against your own deployed endpoint, at a low request rate, and stop if errors or unexpected charges appear:

```bash
API_BASE_URL='https://.../prod' DURATION_SECONDS=60 CONCURRENCY=5 node scripts/load-test.mjs
```

This test measures request latency and error rate. **It does not by itself prove that capacity scaled.** For the report, pair the results with CloudWatch Lambda `ConcurrentExecutions`, `Invocations`, `Duration`, `Throttles`, and API Gateway `Count` metrics. Serverless automatically scales within account/service quotas; document observed metrics rather than claiming an unobserved scale-out.

## 7. CI/CD

Add these GitHub repository secrets:

- `AWS_ROLE_ARN`: IAM role ARN trusted by GitHub OIDC (recommended; do not use long-lived access keys).
- `AWS_REGION`
- `CLOUDFRONT_DISTRIBUTION_ID`
- `FRONTEND_BUCKET_NAME`
- `VITE_API_BASE_URL`
- `VITE_COGNITO_USER_POOL_ID`
- `VITE_COGNITO_CLIENT_ID`

Update `.github/workflows/deploy.yml` stack name/region if needed. Configure the AWS role trust policy for your exact GitHub org/repository and grant only required deployment permissions. The workflow deploys SAM then builds/uploads the frontend and invalidates CloudFront.

## 8. Monitoring and alert

The SAM template creates a CloudWatch alarm for Lambda worker errors. After deployment, open CloudWatch → Alarms and verify the alarm exists. To demonstrate a working alert, configure an SNS email subscription if desired, confirm the subscription email, then deliberately trigger a controlled test error in a non-production test environment and show the alarm state transition. Restore the handler afterwards. Do not induce load or errors against a production store.

## Security notes

- API endpoints use HTTPS; CloudFront redirects HTTP to HTTPS.
- Cognito handles passwords; this app never stores passwords.
- DynamoDB encryption at rest is enabled with AWS-owned keys.
- S3 blocks public access; CloudFront uses Origin Access Control.
- Lambda roles are scoped to the specific tables/queue where practical.
- No payment card data is requested or stored. The payment sandbox is a deterministic demo outcome.
- Add AWS WAF, rate limiting, stronger validation, idempotency, and a real payment provider's hosted checkout before any production use.

## Cleanup

After grading, delete the CloudFormation stack and empty the frontend bucket if it contains objects. CloudFront deletion can take time. Confirm no orphaned resources remain. Keep your billing alert active until all resources are removed.

## Repository layout

- `frontend/` — React storefront.
- `backend/` — Lambda handlers and dependencies.
- `template.yaml` — AWS SAM infrastructure.
- `scripts/` — smoke and load tests.
- `docs/` — report outline, demo script, roles, and Q&A.
