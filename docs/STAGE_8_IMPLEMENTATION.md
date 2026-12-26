# HUVVAN CONNECT — Stage 8 Implementation Report

**Stage:** 8 — Reporting, Google Sheets Integration & Notifications  
**Completed:** 2026-12-25

## IMPORTANT: Supplied Spreadsheet ID Discrepancy Flagged
Your Stage 8 prompt provided **two different spreadsheet IDs**:
- From Spreadsheet URL: `1fQ4oYsnaNUVaIpJfjtGPe6U9g0fzhRYM14jMDbUiK20`
- From Spreadsheet ID line: `19YvEkM90FBZ8XVtQxDsbk_asEPbBMPb95H5OgfTU9fE`

No write operations have been executed against either spreadsheet. Confirm the exact authorized spreadsheet ID and configure service account credentials before enabling sync.

## Summary of Implemented Code
1. **Allowlisted Safe 8-Tab Export Builder ([convex/lib/sheetsExport.ts](file:///Users/kiran/Desktop/OUR%20CONNECT/convex/lib/sheetsExport.ts)):**
   - Tabs: `Dashboard`, `Students`, `Events`, `Registrations`, `Payments`, `Refunds`, `Tickets`, `Attendance`.
   - Formula-injection protection (including leading whitespace followed by `=`, `+`, `-`, `@`, tab, or CR).
   - Masked transaction references (`maskTransactionRef`).
   - Excludes passwords, salts, OTPs, sessions, MFA secrets, recovery codes, ticket tokens, HMAC secrets, proof URLs/storage IDs, form answers, emails, and phones by default.
   - Exact financial reconciliation (`Net = Verified Gross - Completed Refunds`).
   - Dry-run preview builder (`buildDryRunPreview`).
2. **Internal Snapshot & Authorized Preview ([convex/googleSheets.ts](file:///Users/kiran/Desktop/OUR%20CONNECT/convex/googleSheets.ts)):**
   - `getReportingSnapshotInternal` (`internalQuery` — never callable from browsers).
   - `previewSheetsSync` (`query`, `admin` / `super_admin` only — returns dry-run preview & honest `credentials_missing` status).
3. **Environment Template (`.env.example`):** Added `GOOGLE_SHEETS_SPREADSHEET_ID`, `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`, `GOOGLE_SHEETS_SYNC_ENABLED=false`, `GOOGLE_SHEETS_SYNC_INTERVAL_MINUTES=15`.
4. **Tests:** Added [tests/sheets.test.ts](file:///Users/kiran/Desktop/OUR%20CONNECT/tests/sheets.test.ts) (`4` new tests; **`32/32` total passing**).
