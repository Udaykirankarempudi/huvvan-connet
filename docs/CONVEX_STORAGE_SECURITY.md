# HUVVAN CONNECT — Convex Storage Security

- Payment screenshot uploads require authenticated session (`generateProofUploadUrl`) and verify file existence, MIME allowlist (`image/png`, `image/jpeg`, `image/webp`), and 5 MB max size via `ctx.db.system.get(proofStorageId)` inside `submitPaymentProof`.
- URLs are returned only inside role-checked queries (`listMyPayments`, `listPaymentsAdmin`).
- Hosts never receive payment records or proof URLs.
- **Note:** Convex `_storage` URLs are unguessable signed links; direct unauthorized HTTP retrieval tests and binary magic-byte inspection remain recommended before production launch.
