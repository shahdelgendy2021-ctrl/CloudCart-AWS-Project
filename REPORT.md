# CloudCart — Serverless E-commerce Store

**Course:** Cloud Computing (SET 472)  
**University:** Egyptian Chinese University  
**Instructor:** Dr. Cherry Aly  
**Team size:** 3 students  
**Cloud provider:** Amazon Web Services (AWS)

> Replace all `[TO COMPLETE]` fields with your real team details and measured deployment evidence. Do not claim that a feature, alert, scaling event, or deployment succeeded until you have tested it.

## 1. Abstract
CloudCart is a serverless e-commerce prototype designed to demonstrate how cloud services can support an online store during traffic peaks such as Ramadan and White Friday. Customers can browse products, create an account, sign in, place a sandbox order, and view order history. The order request is validated by an API-backed Lambda function, persisted in DynamoDB, and sent to Amazon SQS for asynchronous processing by a worker Lambda. Static frontend assets are delivered through Amazon CloudFront from a private Amazon S3 bucket.

## 2. Problem Statement and Target Users
Traditional small online stores may experience uneven demand, especially during campaigns. A single tightly-coupled application can become difficult to scale and monitor. CloudCart demonstrates a managed, event-driven architecture that separates the customer-facing request from background order processing. Target users are online shoppers and a restricted store administrator. The application is an educational prototype, not a production commerce platform.

## 3. Functional Requirements
- Browse and search active products by category.
- Register, verify email, sign in, and sign out using Amazon Cognito.
- Add products to a client-side cart and submit an order.
- Simulate payment approval or decline without collecting card data.
- Persist orders and process them asynchronously through SQS.
- Display authenticated order history.
- Restrict product creation to members of the Cognito `Admins` group.

## 4. Architecture and AWS Services
[Insert the final architecture diagram and a screenshot of the deployed CloudFormation stack.]

| Service | Responsibility | Model |
|---|---|---|
| Amazon S3 | Private static asset origin | Object storage / PaaS service |
| Amazon CloudFront | HTTPS CDN and global edge delivery | Managed CDN |
| Amazon API Gateway | HTTPS REST endpoints | Managed API platform |
| AWS Lambda | Product, order, and queue-worker compute | FaaS / serverless |
| Amazon DynamoDB | Product and order records | Managed NoSQL database / PaaS |
| Amazon SQS | Durable asynchronous order queue | Managed messaging |
| Amazon Cognito | User registration and authentication | Managed identity service |
| Amazon CloudWatch | Logs, metrics, and error alarm | Monitoring service |
| AWS SAM / CloudFormation | Repeatable infrastructure deployment | Infrastructure as Code |

### Request flow
1. The browser downloads the React application through CloudFront. CloudFront accesses the private S3 bucket using Origin Access Control.
2. Cognito authenticates the customer and issues tokens.
3. The browser calls API Gateway over HTTPS. Protected routes require a Cognito token.
4. Lambda validates the cart against current DynamoDB product prices, writes the order, and sends an order message to SQS.
5. The worker Lambda consumes the message and updates the order status.
6. CloudWatch collects Lambda logs/metrics and evaluates the worker error alarm.

## 5. Service Model and Deployment Model
The solution primarily uses **FaaS** for backend execution, **PaaS/managed services** for API, identity, database, queue, and monitoring, and object storage plus CDN for the frontend. The deployment model is **public cloud**, because the application uses resources hosted in the AWS public cloud and is accessed over the internet. A serverless design is selected to reduce server administration and allow managed elastic capacity. DynamoDB uses on-demand capacity for variable demand.

## 6. Security Design
- Authentication is delegated to Amazon Cognito; the application does not store user passwords.
- Public traffic uses HTTPS through CloudFront and API Gateway endpoints.
- S3 blocks public access and CloudFront uses Origin Access Control.
- DynamoDB and SQS encryption at rest are enabled.
- Lambda execution roles are scoped to the specific table and queue operations needed by each function.
- Admin product creation checks the Cognito `Admins` group.
- Payment is simulated; no card details or real payment credentials are accepted.
- No AWS access keys or passwords are stored in source control. CI/CD uses GitHub OIDC to assume an IAM role.

[Insert screenshots showing Cognito user, API authorizer, S3 Block Public Access, IAM role policies, and encrypted table settings.]

## 7. Scalability and Load Test
Lambda and API Gateway are managed serverless services. Lambda can add concurrent execution capacity subject to regional/account quotas; DynamoDB on-demand adjusts throughput to workload within service limits. SQS buffers order processing so a burst of checkout requests does not require the worker to complete synchronously.

**Test procedure:** deploy the stack, seed products, run `scripts/load-test.mjs` against `GET /products` using a low concurrency, and record requests, errors, average latency, p50, and p95. In CloudWatch, inspect API Gateway request count and Lambda Invocations, Duration, ConcurrentExecutions, and Throttles for the same time window.

| Metric | Measured result |
|---|---|
| Test duration | [TO COMPLETE] |
| Concurrency | [TO COMPLETE] |
| Requests | [TO COMPLETE] |
| Error rate | [TO COMPLETE] |
| Average latency | [TO COMPLETE] ms |
| p95 latency | [TO COMPLETE] ms |
| Maximum observed Lambda concurrency | [TO COMPLETE] |

[Insert load-test output and CloudWatch metric screenshots. Do not invent measurements.]

## 8. Monitoring and Alerting
CloudWatch collects function logs and standard Lambda metrics. The infrastructure creates an alarm when the order worker's `Errors` metric reaches at least one error in a one-minute period. Verify the alarm in the AWS Console. For an email notification demonstration, add an SNS topic and confirmed email subscription, then associate the alarm with it (document the additional resource if added).

[Insert dashboard screenshot and alarm state/history screenshot.]

## 9. Automation and Deployment
The SAM template defines AWS resources as code. The GitHub Actions workflow runs frontend build and backend tests, assumes a deployment role using GitHub OIDC, deploys the SAM stack, uploads the static frontend to S3, and invalidates CloudFront. This avoids storing long-lived AWS credentials in GitHub secrets.

[Insert successful GitHub Actions workflow screenshot and CloudFormation stack screenshot.]

## 10. Cost Estimate
The final estimate must be generated using the AWS Pricing Calculator for the chosen region and realistic workload. The following usage assumptions should be entered: [region], [monthly page views], [API requests], [Lambda invocations and duration], [DynamoDB read/write requests and storage], [SQS requests], [S3 storage/requests], and [CloudFront data transfer].

| Service | Usage assumption | Monthly estimate |
|---|---|---|
| CloudFront | [TO COMPLETE] | [TO COMPLETE] |
| S3 | [TO COMPLETE] | [TO COMPLETE] |
| API Gateway | [TO COMPLETE] | [TO COMPLETE] |
| Lambda | [TO COMPLETE] | [TO COMPLETE] |
| DynamoDB | [TO COMPLETE] | [TO COMPLETE] |
| SQS | [TO COMPLETE] | [TO COMPLETE] |
| Cognito / CloudWatch | [TO COMPLETE] | [TO COMPLETE] |
| **Total** | | **[TO COMPLETE]** |

Free tier/student credits may reduce the bill but are account- and date-dependent. Set a budget alert before deploying. Delete resources after grading.

## 11. Challenges and Lessons Learned
[Document actual challenges encountered, such as CORS configuration, token handling, IAM permissions, asynchronous status updates, or deployment workflow setup. Explain how each was resolved.]

## 12. Team Contributions
| Member | Responsibility | Evidence / deliverable |
|---|---|---|
| Member 1 — [Name] | Frontend, UI, authentication integration | [TO COMPLETE] |
| Member 2 — [Name] | Lambda APIs, DynamoDB, SQS order processing | [TO COMPLETE] |
| Member 3 — [Name] | AWS infrastructure, IAM, monitoring, CI/CD, load testing | [TO COMPLETE] |

## 13. Conclusion
CloudCart demonstrates a serverless e-commerce workflow built from managed AWS services. Its architecture separates static delivery, authenticated APIs, persistent data, and asynchronous order processing. Final conclusions about reliability, scaling, and cost must be based on the team's deployment and measured test evidence.
