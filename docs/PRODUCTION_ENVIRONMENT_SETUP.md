# HUVVAN CONNECT — Production Environment Setup

## Browser-Exposed (Hosting Build Env)
- `VITE_CONVEX_URL` — Public Convex Cloud deployment URL.

## Server-Side Only (Convex Dashboard Env — NEVER `VITE_*`)
- `APP_ENV=production`
- `ALLOW_DEV_SEED=false`
- `APP_ORIGIN=https://<approved-domain>`
- `CONVEX_TICKET_HMAC_SECRET=<>=32-random-bytes-hex>`
- `EMAIL_PROVIDER_API_KEY=<approved-provider-key>`
- `SMS_PROVIDER_API_KEY=<approved-provider-key>`
- `GOOGLE_SHEETS_SPREADSHEET_ID=1fQ4oYsnaNUVaIpJfjtGPe6U9g0fzhRYM14jMDbUiK20`
- `GOOGLE_SERVICE_ACCOUNT_EMAIL=<service-account-email>`
- `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY=<multiline-private-key>`
- `GOOGLE_SHEETS_SYNC_ENABLED=false`
- `GOOGLE_SHEETS_SYNC_INTERVAL_MINUTES=15`

