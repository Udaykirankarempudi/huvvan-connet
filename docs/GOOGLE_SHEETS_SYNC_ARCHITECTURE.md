# HUVVAN CONNECT — Google Sheets Sync Architecture

- **Direction:** Strict one-way export (**Convex → Google Sheets**). Spreadsheet edits never modify Convex.
- **Boundary:** `getReportingSnapshotInternal` is an `internalQuery` not callable by browsers.
- **Value Input Mode:** Intended `RAW` value mode + `sanitizeSheetCell` formula-injection protection.
- **Current Status:** Snapshot builder + authorized dry-run preview implemented and unit-tested; live Google API Node action (`googleapis`) and cron schedule remain gated on confirmed spreadsheet ID + service account credentials.
