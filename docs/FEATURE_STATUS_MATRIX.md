# HUVVAN CONNECT — Feature Status Matrix (Stage 1)

Classifications: `VERIFIED COMPLETE` · `PARTIALLY IMPLEMENTED` · `NOT IMPLEMENTED` · `BROKEN` · `NOT TESTED`

| Domain / Feature | Status | File Path(s) & Evidence | Notes / Gap |
| --- | --- | --- | --- |
| Project scaffold & Vite MPA build | VERIFIED COMPLETE | `package.json`, `vite.config.ts`, `dist/*.html` | `npx vite build` succeeded in `3.53s` producing all 6 HTML entry points. |
| Full TypeScript check (`tsc --noEmit`) | VERIFIED COMPLETE | `tsconfig.json`, `src/vite-env.d.ts`, `convex/_generated/` | `npm run typecheck` exited cleanly with **0 errors** (down from 266 in Stage 1). |
| Brand design tokens & palette | VERIFIED COMPLETE | `src/index.css`, `src/components/Logo.tsx` | Exact palette (`#17145C`, `#7047F5`, `#3987FF`, `#F7F7FF`, etc.) with geometric tech mark; zero aquatic imagery. |
| UI reference image parity | NOT TESTED | Missing artifact | Dashboard UI reference image is not in the workspace. |
| Master PRD v2.0 full cross-check | NOT TESTED | Missing artifact | `Huvvan_Connect_Master_PRD_v2.0.pdf` is not in the workspace; audited against Master Prompt only. |
| Convex schema (all 5 logical domains) | PARTIALLY IMPLEMENTED | `convex/schema.ts` | Tables & indexes exist; not yet pushed/verified on a live Convex deployment. |
| API adapter & Convex gate | VERIFIED COMPLETE | `src/lib/api.ts`, `src/lib/convexClient.ts`, `src/ConvexGate.tsx` | Migrated from `anyApi` to generated typed `api` from `convex/_generated/api`; `tsc --noEmit` passes with `0` errors. |
| Legacy Node.js/JSON rollback backend | NOT IMPLEMENTED | N/A | Greenfield Convex-only workspace; no Node.js backend present. |
| Public website & published events | PARTIALLY IMPLEMENTED | `index.html`, `src/pages/PublicWebsite.tsx`, `convex/cms.ts` | Conditional `useQuery` fixed; renders dynamic CMS `websiteSections` and reuses `EventCard`; live browser check pending. |
| Common login (all 4 roles) | PARTIALLY IMPLEMENTED | `login.html`, `src/pages/LoginPage.tsx`, `convex/auth.ts` | Backend resolves role & locks after 5 failed attempts; UI untested against live Convex; uses `localStorage` not HttpOnly cookie. |
| Student signup + Email/SMS OTP | PARTIALLY IMPLEMENTED | `signup.html`, `src/pages/SignupPage.tsx`, `convex/auth.ts` | 6-digit hashed OTP, 60s cooldown, 10m expiry, max 5 attempts in backend; no real Email/SMS provider wired. |
| Password reset flow | PARTIALLY IMPLEMENTED | `convex/auth.ts`, `src/pages/LoginPage.tsx` | `confirmPasswordReset` + Forgot/Reset/Success UI implemented with full session revocation; real email delivery pending provider keys. |
| Staff MFA | PARTIALLY IMPLEMENTED | `convex/lib/security.ts`, `convex/auth.ts`, `src/pages/LoginPage.tsx` | RFC 6238 TOTP enrollment, challenge, and single-use hashed recovery codes implemented & unit-tested; authenticator app live test pending. |
| Student dashboard & event discovery | PARTIALLY IMPLEMENTED | `student.html`, `src/pages/StudentDashboard.tsx` | Hero, 4 KPI cards, search/category filters, dynamic form answers modal built; untested against live Convex; missing Quick Access / Participation Progress blocks. |
| Registration lifecycle (`HC-REG-*`) | PARTIALLY IMPLEMENTED | `convex/registrations.ts`, `src/pages/AdminDashboard.tsx` | Capacity, deadline, duplicate checks, approval/rejection, bulk approve, free auto-ticket implemented; untested live. |
| Manual UPI payment config & proof upload | PARTIALLY IMPLEMENTED | `convex/payments.ts`, `src/pages/StudentDashboard.tsx`, `src/pages/AdminDashboard.tsx` | Convex Storage upload URL, duplicate UTR check, manual verify/reject/resubmit implemented; missing event-specific UPI QR upload UI in Admin. |
| External refund recording | PARTIALLY IMPLEMENTED | `convex/payments.ts`, `src/pages/AdminDashboard.tsx` | Duplicate ref & verified-balance ceiling enforced; revokes ticket on full refund; Admin UI uses `window.prompt()`. |
| Opaque QR tickets (`HC-TKT-*`) + PNG/Print/PDF | PARTIALLY IMPLEMENTED | `convex/tickets.ts`, `src/components/QrCodeDisplay.tsx`, `src/pages/StudentDashboard.tsx` | Nonce/version rotation, no PII in QR, PNG canvas & Print/PDF export implemented; uses SHA-256 fallback secret instead of real HMAC-SHA256. |
| Host dashboard & QR camera scanner | PARTIALLY IMPLEMENTED | `host.html`, `src/pages/HostDashboard.tsx`, `src/components/QrScanner.tsx`, `convex/attendance.ts` | Real `html5-qrcode` scanner, camera selector, manual lookup, all 8 scan result codes implemented; **not tested on physical device camera**. |
| Admin / Super Admin shared shell & RBAC | PARTIALLY IMPLEMENTED | `admin.html`, `src/pages/AdminDashboard.tsx`, `convex/operations.ts` | Separate role guards & last Super Admin protection implemented; missing UI tabs for Registration Forms builder, Attendance Corrections, Ticket Branding, Super Admin Staff Management. |
| Dynamic Registration Form Builder | PARTIALLY IMPLEMENTED | `convex/events.ts`, `src/pages/AdminDashboard.tsx` | **Registration Forms** tab now wired to `getRegistrationFormAdmin` & `saveRegistrationForm` with version history; live backend test pending. |
| Website & Branding CMS (draft/preview/publish) | PARTIALLY IMPLEMENTED | `convex/cms.ts`, `src/pages/AdminDashboard.tsx` | Settings draft/publish wired; missing Preview mode, logo/favicon upload, section reorder & hide/show UI. |
| Google Sheets integration (8 tabs) | PARTIALLY IMPLEMENTED | `convex/lib/sheetsExport.ts`, `convex/googleSheets.ts`, `convex/operations.ts` | Allowlisted 8-tab snapshot builder, secret exclusion, formula-injection protection, internal query & dry-run preview implemented & unit-tested; live Google API sync pending credentials + spreadsheet ID confirmation. |
| Notifications & targeted announcements | PARTIALLY IMPLEMENTED | `convex/operations.ts`, `src/pages/AdminDashboard.tsx`, `src/pages/StudentDashboard.tsx` | All 6 audience targets supported in backend; untested live. |
| Reports, analytics & CSV export | PARTIALLY IMPLEMENTED | `convex/operations.ts`, `src/lib/format.ts`, `src/components/Charts.tsx` | Net revenue calculation & CSV formula-injection escaping verified by unit test; full live analytics untested. |
| Audit logs | PARTIALLY IMPLEMENTED | `convex/lib/security.ts`, `convex/operations.ts` | Logs written across mutations and displayed in Admin tab; untested live. |
| Unit tests | VERIFIED COMPLETE | `tests/*.test.ts` (6 files) | `npm test` passed **`32/32` tests** across 6 files. |
| Integration / E2E / Mobile / Camera tests | NOT TESTED | N/A | No Convex integration tests, Playwright/browser walkthroughs, or physical camera tests exist yet. |
| Backup & recovery testing | NOT IMPLEMENTED | N/A | No backup/export/restore runbook or automated script yet. |

