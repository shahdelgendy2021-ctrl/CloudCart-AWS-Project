# 10-minute CloudCart demo plan

| Time | Presenter | What to show |
|---|---|---|
| 0:00–1:00 | Member 1 | Problem, target users, storefront public CloudFront URL |
| 1:00–3:00 | Member 1 | Product search/category, sign-up/sign-in, cart, simulated checkout, status changing QUEUED → PROCESSING → CONFIRMED, admin adds a product |
| 3:00–5:00 | Member 2 | API Gateway routes, Lambda handlers, DynamoDB order record, SQS message, worker status update, DLQ, unit tests (`npm --prefix backend test`) |
| 5:00–7:00 | Member 3 | AWS architecture, S3 private access + CloudFront, Cognito, IAM, encryption |
| 7:00–8:30 | Member 3 | CloudWatch dashboard, alarms + SNS email, X-Ray trace, real load-test evidence |
| 8:30–9:30 | Member 3 | GitHub Actions run and SAM/CloudFormation stack |
| 9:30–10:00 | All | Summary and transition to Q&A |

## Demo checklist
- [ ] Public CloudFront URL loads on a clean browser.
- [ ] Sample products seeded (`npm run seed`) and appear in the store.
- [ ] `npm run smoke` passes against the deployed API.
- [ ] Cognito registration/login works (verify email beforehand).
- [ ] Authenticated checkout creates a sandbox-approved order.
- [ ] SQS worker changes the order status to PROCESSING then CONFIRMED (visible live in Order history).
- [ ] Order history displays the user's own orders only.
- [ ] Admin endpoint rejects a normal customer and accepts an Admin-group user.
- [ ] CloudWatch alarms exist; DLQ alarm history and the SNS email from the test are ready to show.
- [ ] Load-test output and matching CloudWatch metrics are ready.
- [ ] GitHub Actions deployment is successful.
- [ ] No secrets are visible in repository or terminal screenshots.

## Backup plan
Have screenshots of the deployed architecture, successful login, order record, queue/worker, dashboard, alarm, load test, and pipeline. If campus Wi-Fi fails, explain the screenshots honestly; do not present screenshots as a live test.
