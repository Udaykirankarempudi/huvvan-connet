# HUVVAN CONNECT — Owner Action Checklist (Before Production Launch)

1. [ ] Set **`CONVEX_TICKET_HMAC_SECRET`** (≥32 random bytes) inside production Convex Dashboard.
2. [ ] Set **`APP_ENV=production`** and **`ALLOW_DEV_SEED=false`** (or remove `convex/seed.ts`).
3. [ ] Run `npm audit` on a network-enabled machine and resolve High/Critical advisories safely.
4. [ ] Provision approved **Email** (`EMAIL_PROVIDER_API_KEY`) & **SMS** (`SMS_PROVIDER_API_KEY` + Indian DLT registration) providers.
5. [ ] Decide on **HttpOnly cookie/CSRF** boundary & **`scrypt:v2`** Node migration action.
6. [ ] Share Google Sheet **`1fQ4oYsnaNUVaIpJfjtGPe6U9g0fzhRYM14jMDbUiK20`** with a dedicated Service Account (Editor), set server-side env vars, run `previewSheetsSync` dry run, and approve initial write before setting `GOOGLE_SHEETS_SYNC_ENABLED=true`.
7. [ ] Configure official company UPI account & QR inside Admin Console (no test/dev UPI in production).
8. [ ] Initialize the first **Super Admin** account securely (no default password) and enroll **Staff MFA (TOTP)**.
9. [ ] Execute live Convex E2E/concurrency tests, browser E2E walkthroughs, physical smartphone camera QR decoding (`docs/PHYSICAL_QR_TEST_CHECKLIST.md`), and authenticator app MFA tests.
10. [ ] Run `npx convex export --path backup.zip` and verify restore into an isolated preview deployment.
11. [ ] Provide explicit owner sign-off for public hosting deployment.

