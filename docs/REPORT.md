# CloudCart — Serverless E-commerce Store

**Course:** Cloud Computing (SET 472)  
**University:** Egyptian Chinese University  
**Instructor:** Dr. Cherry Aly  
**Team size:** 3 students  
**Cloud provider:** Amazon Web Services (AWS)

> Replace all `[TO COMPLETE]` fields with your real team details and measured deployment evidence. Do not claim that a feature, alert, scaling event, or deployment succeeded until you have tested it.

## 1. Abstract
CloudCart is a serverless e-commerce prototype designed to demonstrate how cloud services can support an online store during traffic peaks such as Ramadan and White Friday. Customers can browse products, create an account, sign in, place a sandbox order, and view order history. The order request is validated by an API-backed Lambda function that re-prices every item from DynamoDB, persisted in DynamoDB, and sent to Amazon SQS for asynchronous processing by a worker Lambda, which moves the order from QUEUED to PROCESSING to CONFIRMED. Failed messages are retried and then isolated in a dead-letter queue that raises a CloudWatch alarm with SNS email notification. Static frontend assets are delivered through Amazon CloudFront from a private Amazon S3 bucket.

## 2. Problem Statement and Target Users
Traditional small online stores may experience uneven demand, especially during campaigns. A single tightly-coupled application can become difficult to scale and monitor. CloudCart demonstrates a managed, event-driven architecture that separates the customer-facing request from background order processing. Target users are online shoppers and a restricted store administrator. The application is an educational prototype, not a production commerce platform.

## 3. Functional Requirements
- Browse and search active products by category.
- Register, verify email, sign in, and sign out using Amazon Cognito.
- Add products to a client-side cart and submit an order.
- Simulate payment approval or decline without collecting card data.
- Persist orders and process them asynchronously through SQS.
- Display authenticated order history.
- Restrict product creation to members of the Cognito `Admins` group (admin form in the storefront, enforced by the API).
- Show live order status as the background worker processes the order.

## 3a. Non-functional Requirements
- **Scalability:** serverless compute and on-demand database capacity; SQS buffers order bursts.
- **Security:** managed authentication, HTTPS, least-privilege IAM, encryption at rest, private S3 origin.
- **Reliability:** idempotent worker, retries with a dead-letter queue, DynamoDB point-in-time recovery.
- **Observability:** CloudWatch dashboard, structured logs, X-Ray tracing and alarms with email notification.
- **Cost control:** pay-per-request services, API throttling (50 req/s, burst 100), budget alert.

## 4. Architecture and AWS Services
[Insert the final architecture diagram and a screenshot of the deployed CloudFormation stack.]

| Service | Responsibility | Model |
|---|---|---|
| Amazon S3 | Private static asset origin | Object storage / PaaS service |
| Amazon CloudFront | HTTPS CDN and global edge delivery | Managed CDN |
| Amazon API Gateway | HTTPS REST endpoints | Managed API platform |
| AWS Lambda | Product, order, and queue-worker compute | FaaS / serverless |
| Amazon DynamoDB | Product and order records | Managed NoSQL database / PaaS |
| Amazon SQS | Durable asynchronous order queue + dead-letter queue | Managed messaging |
| Amazon SNS | Alarm email notifications | Managed messaging |
| AWS X-Ray | Request tracing across API Gateway and Lambda | Monitoring service |
| Amazon Cognito | User registration and authentication | Managed identity service |
| Amazon CloudWatch | Logs, metrics, dashboard, and alarms | Monitoring service |
| AWS SAM / CloudFormation | Repeatable infrastructure deployment | Infrastructure as Code |

### Request flow
1. The browser downloads the React application through CloudFront. CloudFront accesses the private S3 bucket using Origin Access Control.
2. Cognito authenticates the customer and issues tokens.
3. The browser calls API Gateway over HTTPS. Protected routes require a Cognito token.
4. Lambda validates the cart against current DynamoDB product prices (client prices are ignored), writes a `QUEUED` order, and sends an order message to SQS. If SQS is unavailable the order is marked `FAILED` and the customer is asked to retry.
5. The worker Lambda consumes the message and moves the order to `PROCESSING`, then `CONFIRMED`, using conditional writes so duplicate deliveries are harmless. A message that fails three times moves to the dead-letter queue.
6. The storefront polls order history and shows the status change.
7. CloudWatch collects logs/metrics and evaluates the alarms, which notify an SNS email subscription.

## 5. Service Model and Deployment Model
The solution primarily uses **FaaS** for backend execution, **PaaS/managed services** for API, identity, database, queue, and monitoring, and object storage plus CDN for the frontend. The deployment model is **public cloud**, because the application uses resources hosted in the AWS public cloud and is accessed over the internet. A serverless design is selected to reduce server administration and allow managed elastic capacity. DynamoDB uses on-demand capacity for variable demand.

## 6. Security Design
- Authentication is delegated to Amazon Cognito; the application does not store user passwords.
- Public traffic uses HTTPS through CloudFront and API Gateway endpoints.
- S3 blocks public access and CloudFront uses Origin Access Control.
- DynamoDB, SQS and SNS encryption at rest are enabled; DynamoDB point-in-time recovery is enabled.
- Users can only read their own orders: the Orders partition key is the Cognito `sub` claim taken from the validated token, never from the request body.
- Order totals are computed server-side from DynamoDB prices, so a tampered client cannot change prices.
- API Gateway stage throttling (50 requests/second, burst 100) limits abuse and cost.
- CORS preflight requests are not sent to the authorizer, and API Gateway error responses include CORS headers so authentication errors are reported correctly to the browser.
- Lambda execution roles are scoped to the specific table and queue operations needed by each function.
- Admin product creation checks the Cognito `Admins` group.
- Payment is simulated; no card details or real payment credentials are accepted.
- No AWS access keys or passwords are stored in source control. CI/CD uses GitHub OIDC to assume an IAM role.

[Insert screenshots showing Cognito user, API authorizer, S3 Block Public Access, IAM role policies, and encrypted table settings.]

## 7. Scalability and Load Test
Lambda and API Gateway are managed serverless services. Lambda can add concurrent execution capacity subject to regional/account quotas; DynamoDB on-demand adjusts throughput to workload within service limits. SQS buffers order processing so a burst of checkout requests does not require the worker to complete synchronously.

**Test procedure:** deploy the stack, seed products (`npm run seed`), run `scripts/load-test.mjs` against `GET /products` using a low concurrency, and record requests, errors, average latency, p50, and p95. In CloudWatch, inspect API Gateway request count and Lambda Invocations, Duration, ConcurrentExecutions, and Throttles for the same time window.

| Metric | Measured result |
|---|---|
| Test duration | [TO COMPLETE] |
| Concurrency | [TO COMPLETE] |
| Requests | [TO COMPLETE] |
| Error rate | [TO COMPLETE] |
| Average latency | [TO COMPLETE] ms |
| p95 latency | [TO COMPLETE] ms |
| p99 / max latency | [TO COMPLETE] ms |
| Requests per second | [TO COMPLETE] |
| Lambda throttles observed | [TO COMPLETE] |
| Maximum observed Lambda concurrency | [TO COMPLETE] |

[Insert load-test output and CloudWatch metric screenshots. Do not invent measurements.]

## 8. Monitoring and Alerting
CloudWatch collects function logs, standard Lambda/API Gateway/SQS metrics and X-Ray traces. The template creates a `cloudcart-<stage>` dashboard (invocations, errors, duration, concurrency, API requests and errors, queue depth, DLQ depth, throttles) and three alarms, all of which notify an SNS topic with an optional email subscription (`AlarmEmail` parameter):

| Alarm | Condition |
|---|---|
| Worker errors | Order worker invocation fails (≥ 1 error in 1 minute) |
| Dead-letter queue | ≥ 1 message in the order DLQ |
| API 5XX | ≥ 5 server errors per minute for 2 consecutive minutes |

The alert was demonstrated by sending a malformed message to the order queue in a test environment; after three failed processing attempts it moved to the DLQ, the alarm entered `ALARM` and an email was received. [Confirm you performed this and insert evidence.]

[Insert dashboard screenshot and alarm state/history screenshot.]

## 9. Automation and Deployment
The SAM template defines all application resources as code; `infra/github-oidc-role.yaml` defines the deployment role. On every pull request, GitHub Actions runs 16 backend unit tests, type-checks and builds the frontend, and lints the SAM template. On `main` it assumes the deployment role through GitHub OIDC (no long-lived credentials), runs `sam build`/`sam deploy`, reads the stack outputs, builds the frontend with them, uploads it to S3 with cache headers, invalidates CloudFront, and runs the post-deployment smoke test.

[Insert successful GitHub Actions workflow screenshot and CloudFormation stack screenshot.]

## 10. Cost Estimate
The final estimate must be generated using the AWS Pricing Calculator for the chosen region and realistic workload. The following usage assumptions should be entered: [region], [monthly page views], [API requests], [Lambda invocations and duration], [DynamoDB read/write requests and storage], [SQS requests], [S3 storage/requests], and [CloudFront data transfer].

| Service | Usage assumption | Monthly estimate |
|---|---|---|
| CloudFront | e.g. 50,000 page views × ~400 KB ≈ 20 GB transfer, 500,000 requests | [TO COMPLETE] |
| S3 | < 5 MB stored, requests mostly served from CloudFront cache | [TO COMPLETE] |
| API Gateway (REST) | e.g. 300,000 requests | [TO COMPLETE] |
| Lambda (arm64, 256 MB) | e.g. 320,000 invocations × ~100 ms average | [TO COMPLETE] |
| DynamoDB on-demand | e.g. 300,000 reads, 20,000 writes, < 1 GB storage, PITR | [TO COMPLETE] |
| SQS | e.g. 10,000 orders × ~3 requests each | [TO COMPLETE] |
| SNS | A few alarm emails | [TO COMPLETE] |
| Cognito | e.g. 1,000 monthly active users | [TO COMPLETE] |
| CloudWatch / X-Ray | 1 dashboard, 3 alarms, < 1 GB logs, sampled traces | [TO COMPLETE] |
| **Total** | | **[TO COMPLETE]** |

Free tier/student credits may reduce the bill but are account- and date-dependent. Set a budget alert before deploying. Delete resources after grading.

## 11. Challenges and Lessons Learned
The following engineering issues were identified and resolved during implementation. [Edit this list to reflect what your team actually experienced and add any deployment issues you hit.]

- **CORS preflight blocked by the authorizer.** With a default Cognito authorizer, API Gateway also protected the `OPTIONS` preflight, which browsers send without a token, so every authenticated call failed in the browser. Resolved with `AddDefaultAuthorizerToCorsPreflight: false`.
- **Opaque CORS errors instead of 401/403.** Errors generated by API Gateway itself (unauthorised, throttled) had no CORS headers. Resolved by adding CORS headers to the `DEFAULT_4XX`/`DEFAULT_5XX` gateway responses.
- **Duplicate SQS deliveries.** SQS is at-least-once. The worker uses conditional state transitions (`QUEUED → PROCESSING → CONFIRMED`), so re-processing is harmless, and partial batch responses retry only failed records.
- **Poison messages.** Messages that keep failing are moved to a dead-letter queue after three attempts and raise an alarm instead of retrying forever.
- **Price tampering.** The cart is held in the browser, so the server ignores client prices and re-prices every line from DynamoDB.
- **Displaying the user.** With email sign-in, Cognito's username is an opaque UUID; the UI uses the sign-in email instead.
- **CI/CD credentials.** Long-lived AWS keys in GitHub were avoided by using GitHub OIDC and an IAM role trusted only by this repository's main branch.

## 12. Team Contributions
| Member | Responsibility | Evidence / deliverable |
|---|---|---|
| Member 1 — [Name] | Frontend, UI, authentication integration | [TO COMPLETE] |
| Member 2 — [Name] | Lambda APIs, DynamoDB, SQS order processing | [TO COMPLETE] |
| Member 3 — [Name] | AWS infrastructure, IAM, monitoring, CI/CD, load testing | [TO COMPLETE] |

## 13. Conclusion
CloudCart demonstrates a serverless e-commerce workflow built from managed AWS services. Its architecture separates static delivery, authenticated APIs, persistent data, and asynchronous order processing. Final conclusions about reliability, scaling, and cost must be based on the team's deployment and measured test evidence.
