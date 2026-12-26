# HUVVAN CONNECT — Google Sheets Security

- Explicit allowlist in `convex/lib/sheetsExport.ts` — raw database documents are never serialized.
- Excluded fields verified by automated test (`tests/sheets.test.ts`): `passwordHash`, `passwordSalt`, `mfaSecret`, `mfaRecoveryCodeHashes`, `email`, `phone`, `answersJson`, `proofStorageId`, `tokenHash`, `qrPayloadPreview`, and unmasked UTRs.
- Leading-whitespace formula-injection mitigation verified by unit test.
- Credentials live strictly server-side in Convex env vars (never `VITE_*`).
