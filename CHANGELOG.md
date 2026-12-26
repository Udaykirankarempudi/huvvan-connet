# Changelog

## 1.0.0-rc1 — Stage 10 Handover (2026-12-25)
- **Stage 1:** Initial greenfield audit & baseline documentation (`docs/PROJECT_AUDIT.md`, `FEATURE_STATUS_MATRIX.md`, `SECURITY_AUDIT.md`, `DEVELOPMENT_ROADMAP.md`, `TEST_RESULTS.md`).
- **Stage 2:** Brand design system (`#17145C` / `#7047F5` / `#3987FF`), `src/vite-env.d.ts`, shared UI library (`FormControls`, `ConfirmDialog`, `Toast`, `States`, `EventCard`), collapsible `AppShell`, hook-safe `PublicWebsite`, Registration Forms tab, replaced all `window.prompt()` calls.
- **Stage 3:** Standard HMAC-SHA256 ticket tokens (fail-closed `CONVEX_TICKET_HMAC_SECRET`), locked-down `convex/seed.ts`, email/phone normalization, `confirmPasswordReset` with full session revocation, RFC 6238 TOTP Staff MFA + single-use hashed recovery codes, `tests/security.test.ts`.
- **Stage 4:** `convex/lib/studentValidators.ts`, `requireVerifiedStudent`, server-side storage MIME/size validation, complete Student Dashboard (Quick Access, Participation Progress, Recent Activity, 4-type dynamic forms, UPI screenshot preview, Attendance History sub-tab, Mark All Read), `tests/student.test.ts`.
- **Stage 5:** `convex/lib/adminValidators.ts`, `updateEvent` (capacity & fee snapshot preservation), bulk approval partial-failure reporting, duplicate verification guard, Ticket Branding settings, Attendance Correction modal, Super Admin Create Admin form, `tests/admin.test.ts`.
- **Stage 6:** `convex/lib/hostValidators.ts`, HTTPS secure-context scanner warning, online/offline check-in guard, all 8 canonical scan states, redacted in-memory scan log, Host CSV/Print reports, `tests/host.test.ts`.
- **Stage 7:** Replaced `anyApi` with generated typed `api` (`convex/_generated/api`), fixed all 7 strict `Id<"...">` types, added Super Admin-only `convex/integrity.ts` read-only audit.
- **Stage 8:** Allowlisted 8-tab `convex/lib/sheetsExport.ts`, leading-whitespace formula protection, masked UTRs, `convex/googleSheets.ts` internal snapshot + dry-run preview, `tests/sheets.test.ts`.
- **Stage 9:** Standardized authorized Google Spreadsheet ID (`1fQ4oYsnaNUVaIpJfjtGPe6U9g0fzhRYM14jMDbUiK20`), static security scan (`0` unsafe patterns / `0` empty files), `tests/qr_matrix.test.ts` (`33/33` tests passing).
- **Stage 10:** CI validation workflow (`.github/workflows/ci.yml`), production handover guides, role user manuals, and honest **`NO-GO`** release decision pending owner credentials & live verification gates.

