# HUVVAN CONNECT — Refund Management

- Records externally completed refunds only (no automatic gateway transfers).
- Uses exact integer INR arithmetic in `validateRefundRequest` to prevent floating-point drift.
- Rejects negative/zero amounts, duplicate `externalReference` values, and cumulative refunds exceeding the verified payment amount.
- A **full refund** updates `registration.paymentStatus` to `'refunded'` and revokes ticket eligibility while preserving attendance history.
