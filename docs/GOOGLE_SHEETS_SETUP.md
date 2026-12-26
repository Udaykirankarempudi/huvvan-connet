# HUVVAN CONNECT — Google Sheets Setup

## Owner-Confirmed Destination
- **Authorized Spreadsheet URL:** `https://docs.google.com/spreadsheets/d/1fQ4oYsnaNUVaIpJfjtGPe6U9g0fzhRYM14jMDbUiK20/edit?gid=0#gid=0`
- **Authorized Spreadsheet ID:** `1fQ4oYsnaNUVaIpJfjtGPe6U9g0fzhRYM14jMDbUiK20`
- *(Residual ID `19YvEkM90FBZ8XVtQxDsbk_asEPbBMPb95H5OgfTU9fE` from earlier prompt text is superseded and MUST NOT be used.)*

## Setup Steps
1. Enable **Google Sheets API** in your authorized Google Cloud project.
2. Create a dedicated Service Account and share **only** `1fQ4oYsnaNUVaIpJfjtGPe6U9g0fzhRYM14jMDbUiK20` with its email as **Editor**.
3. Set server-side Convex Dashboard env vars (never `VITE_*`):
   - `GOOGLE_SHEETS_SPREADSHEET_ID=1fQ4oYsnaNUVaIpJfjtGPe6U9g0fzhRYM14jMDbUiK20`
   - `GOOGLE_SERVICE_ACCOUNT_EMAIL`
   - `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`
   - `GOOGLE_SHEETS_SYNC_ENABLED=false` (enable only after dry-run & initial write approval)
   - `GOOGLE_SHEETS_SYNC_INTERVAL_MINUTES=15`
4. Live Google API connection and writes remain **`NOT TESTED`**.

