# HUVVAN CONNECT — Prioritized Development Roadmap (Stage 1 Output)

> **Approval Gate:** This roadmap is produced at the end of Stage 1 (audit only). No source code changes for Stage 2+ will begin until explicitly approved.

---

## Priority 0 — Completed in Stage 2A
1. **TypeScript Baseline Resolved:** Added `src/vite-env.d.ts`, verified `convex/_generated/` and `.env.local` presence, and reduced `npm run typecheck` from `266` errors to **0 errors**.
2. **Still Pending Inputs:** Attach `Huvvan_Connect_Master_PRD_v2.0.pdf` and dashboard UI reference image when available for final parity checks.

## Stage 2 — UI/UX Foundation Refinement (COMPLETE — Pending Browser Viewport Verification)
- Fixed conditional `useQuery` hook in `src/pages/PublicWebsite.tsx` and rendered dynamic CMS `websiteSections`.
- Added shared components (`FormControls.tsx`, `ConfirmDialog.tsx`, `Toast.tsx`, `States.tsx`, `EventCard.tsx`).
- Replaced all `window.prompt()` calls in `AdminDashboard.tsx` with accessible `<ConfirmDialog>` modals.
- Wired **Registration Forms** builder tab (exact 15-item Admin sidebar) to existing Convex mutations.
- Added **Quick Access** and **Participation Progress** panels to Student Dashboard overview.

## Stage 3 — Authentication & Security Hardening (COMPLETE — External Providers Pending)
- Removed hardcoded `CONVEX_TICKET_HMAC_SECRET` fallback; upgraded to standard HMAC-SHA256 failing closed when missing.
- Restricted `convex/seed.ts` behind `APP_ENV !== 'production' && ALLOW_DEV_SEED === 'true'` and removed hardcoded passwords.
- Implemented `confirmPasswordReset` with single-use consumption + full session revocation and Forgot/Reset/Success UI.
- Implemented RFC 6238 TOTP Staff MFA enrollment, challenge, and single-use hashed recovery codes.
- Added `tests/security.test.ts` (`14/14` total unit tests passing).
- External Email/SMS OTP keys, `scrypt:v2` Node migration action, and HttpOnly cookie boundary remain documented.

## Stage 4 — Student Application Completion (COMPLETE — Live Browser & QR Decode Pending)
- Added `convex/lib/studentValidators.ts` (registration states, dynamic form validation, payment proof MIME/size/amount/UTR checks).
- Tightened `isDevSeedAllowed()` to allow only `APP_ENV === 'development' || APP_ENV === 'test'`.
- Enforced `requireVerifiedStudent`, open/close windows, and server-side storage metadata checks on registrations & payment proofs.
- Added `markAllNotificationsRead` and `listMyAttendanceHistory` (no inferred attendance).
- Upgraded `StudentDashboard.tsx` with personalized hero, Quick Access, Participation Progress, Recent Activity, Latest Notifications, full filters/sort, 4-type dynamic form rendering, UPI screenshot preview, Attendance History sub-tab, and `tests/student.test.ts` (`19/19` passing).

## Stage 5 — Admin / Super Admin Application Completion (COMPLETE — Live Integration Pending)
- Added `convex/lib/adminValidators.ts` (event lifecycle transitions, capacity reduction guard, CMS URL sanitizer, exact integer refund math, net revenue math).
- Added `updateEvent`, `getTicketSettings`/`saveTicketSettings`, partial-failure reporting in `bulkApproveRegistrations`, duplicate verification guard, and `recentActivity` overview feed.
- Upgraded `AdminDashboard.tsx` with Pending Approvals Queue, Payment Verification Queue, Recent Activity, Edit Event dialog, Attendance Correction modal, Ticket Branding form, and Super Admin Create Admin form.
- Added `tests/admin.test.ts` (`24/24` total unit tests passing).

## Stage 6 — Host Application Hardening (COMPLETE — Physical Camera Testing Pending)
- Added `convex/lib/hostValidators.ts` (exact 8 canonical scan states, check-in window evaluation, attendance stats math, raw QR token redaction).
- Polished `QrScanner.tsx` (HTTPS secure-context warning, deterministic stream cleanup, processing overlay, `44px+` touch targets).
- Upgraded `HostDashboard.tsx` with online/offline guard (no offline admission), window status banner, sound/vibration toggles, redacted in-memory scan session log, Assigned Events `Open Scanner` action, Attendance filter, sanitized CSV/Print report, and MFA/recovery Settings.
- Added `tests/host.test.ts` (`28/28` total unit tests passing).

## Stage 7 — Full Live Convex Integration (TYPED API & INTEGRITY COMPLETE — Live E2E Pending)
- Migrated `src/lib/api.ts` from `anyApi` to generated typed `api` (`convex/_generated/api`) and fixed all 7 strict `Id<"...">` types (`0` TS errors).
- Added read-only `convex/integrity.ts` (`runReadOnlyIntegrityAudit`, Super Admin only).
- Documented schema, indexes, function inventory, storage security, and rollback boundary.

## Stage 8 — Reporting & Google Sheets Action (SNAPSHOT & PREVIEW COMPLETE — Live Credentials Pending)
- Added `convex/lib/sheetsExport.ts` (allowlisted 8 tabs, zero secrets, leading-whitespace formula protection, masked UTRs, exact revenue reconciliation).
- Added `convex/googleSheets.ts` (`getReportingSnapshotInternal` internal query + `previewSheetsSync` dry-run query).
- Flagged discrepancy between supplied URL spreadsheet ID and listed spreadsheet ID.
- Added `tests/sheets.test.ts` (`32/32` total unit tests passing).

## Stage 9 — Security, QA & Release Verification
- Add Convex integration tests and browser E2E tests (all 4 roles, capacity concurrency, duplicate UTR, refund ceilings, reissue vs attendance preservation).
- Run mobile viewport checks (zero horizontal overflow).
- Perform physical device camera QR scanning and independent QR decoding.
- Verify backup export & restore procedures.

## Stage 10 — Release Readiness
- Remove/disable `convex/seed.ts` and any demo credentials.
- Confirm production Convex env vars, real Email/SMS keys, Staff MFA, official UPI account, HTTPS/domain, and owner sign-off before public deployment.

