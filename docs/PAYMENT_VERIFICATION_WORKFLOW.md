# HUVVAN CONNECT — Payment Verification Workflow

1. Student submits UTR, date, exact fee amount, and optional screenshot (PNG/JPEG/WEBP ≤ 5 MB).
2. Submission enters `under_review` — **never auto-confirmed**.
3. Admin compares against actual bank/UPI statement and chooses **Verify**, **Resubmit**, or **Reject**.
4. Duplicate verification of an already-verified payment is rejected server-side.
5. Verification triggers idempotent ticket issuance (`issueTicketIdempotent`) and student notification.
