# Likely viva questions and concise answers

**1. Why did you choose serverless?**  
It removes server management and lets the application scale with incoming requests, subject to AWS quotas and configuration.

**2. What happens during a White Friday traffic spike?**  
API Gateway and Lambda handle concurrent requests within configured quotas. SQS buffers accepted orders so background processing can catch up independently. DynamoDB on-demand capacity handles variable request volume within service limits.

**3. Why use SQS?**  
It decouples checkout from order processing, provides durable buffering, and allows retry handling for failed messages.

**4. Why DynamoDB?**  
It is a managed NoSQL database with low operational overhead and on-demand capacity suitable for variable workloads.

**5. How do you secure the application?**  
Cognito authentication, HTTPS, S3 Block Public Access with CloudFront OAC, encryption at rest, and least-privilege IAM roles.

**6. Where are passwords stored?**  
They are managed by Cognito. The application does not store or log passwords.

**7. Is the payment real?**  
No. It is a sandbox simulation used to demonstrate the checkout flow. No card data is collected and no charge occurs.

**8. How do you prove scalability?**  
We run a controlled load test and correlate request latency/error rate with CloudWatch API Gateway and Lambda metrics, especially ConcurrentExecutions and Throttles. We report measured results, not assumptions.

**9. What is the difference between S3 and CloudFront?**  
S3 stores static files; CloudFront caches and delivers them through edge locations over HTTPS.

**10. What is CI/CD in this project?**  
GitHub Actions tests and builds the app, assumes an AWS role with OIDC, deploys infrastructure through SAM, uploads frontend files, and invalidates CloudFront.

**11. What is the service model?**  
Backend compute is FaaS; database, identity, queue, API, and monitoring are managed PaaS-style services; the application is consumed by users as a web application.

**12. What is the deployment model?**  
Public cloud, because resources run in AWS and are accessed over the internet.

**13. What happens if a queue message fails?**  
The Lambda event source mapping retries the message according to SQS/Lambda behavior. For production, configure a dead-letter queue and alarms for age/depth.

**14. How do users see only their own orders?**  
The API obtains the Cognito subject claim from the validated request context and queries the orders table using that user ID as the partition key.

**15. What would you improve for production?**  
Add a dead-letter queue, idempotency keys, inventory reservation, stronger rate limiting/WAF, structured tracing, a hosted payment provider, and more comprehensive automated tests.
