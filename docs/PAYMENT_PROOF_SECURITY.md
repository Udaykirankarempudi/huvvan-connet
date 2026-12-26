# HUVVAN CONNECT — Payment Proof Security

- **Manual UPI Only:** No Razorpay, Stripe, or external gateways are integrated.
- **Server-Side File Validation (`convex/payments.ts`, `convex/lib/studentValidators.ts`):**
  - Verifies uploaded `proofStorageId` exists in Convex `_storage` via `ctx.db.system.get(proofStorageId)`.
  - Enforces allowed image MIME types (`image/png`, `image/jpeg`, `image/webp`) and max file size `5 MB`.
  - Rejects mismatched amounts (`reportedAmountInr !== reg.feeSnapshotInr`).
  - Normalizes UTR/reference (`A-Z0-9-`, 6–40 chars) and blocks duplicate UTRs globally.
- **Private Retrieval:** Storage URLs are generated only inside authenticated role-checked queries (`listMyPayments` for owning student, `listPaymentsAdmin` for `admin`/`super_admin`). Hosts never receive payment records or proof URLs.
- **No Auto-Confirmation:** Every submission enters `under_review` until an authorized admin verifies the actual bank/UPI record.

