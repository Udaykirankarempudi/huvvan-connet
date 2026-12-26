# HUVVAN CONNECT — Production Blockers

1. Configure `CONVEX_TICKET_HMAC_SECRET` (32+ random bytes) in production Convex environment.
2. Configure approved Email & SMS OTP providers (and disable any dev testing shortcuts).
3. Complete HttpOnly cookie/CSRF architecture decision and `scrypt:v2` Node migration if required by PRD v2.0.
4. Configure Google Sheets service account credentials for `1fQ4oYsnaNUVaIpJfjtGPe6U9g0fzhRYM14jMDbUiK20`, run dry-run preview, and approve initial write.
5. Run online `npm audit`, `convex-test` / live Convex concurrency tests, Playwright browser E2E walkthroughs, and physical smartphone camera QR + authenticator app MFA tests.
6. Remove/disable `convex/seed.ts` before production.
7. Execute Convex backup export + restore drill (`npx convex export`).

