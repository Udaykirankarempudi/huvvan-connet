# HUVVAN CONNECT — Secret Management Audit

- Zero private keys, API keys, passwords, or ticket secrets found in `src/` or `convex/`.
- Only `VITE_CONVEX_URL` uses the browser-exposed `VITE_` prefix.
- `.gitignore` excludes `.env`, `.env.local`, `.env.*.local`, and `.convex`.
- Server-only secrets required in Convex Dashboard: `CONVEX_TICKET_HMAC_SECRET` (≥32 random bytes recommended), `EMAIL_PROVIDER_API_KEY`, `SMS_PROVIDER_API_KEY`, `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`.

