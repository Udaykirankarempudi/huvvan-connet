# HUVVAN CONNECT — Project Audit (Stage 1)

**Audit Date:** 2026-12-25  
**Workspace:** `/Users/kiran/Desktop/OUR CONNECT`  
**Mode:** Read-only audit (no application source files modified)

---

## A. Existing Architecture

HUVVAN CONNECT is a multi-page **Vite 6 + React 18 + TypeScript 5.7 + Tailwind CSS v4 + Convex 1.19** web application.

- **Frontend:** Multi-page MPA via Vite Rollup inputs (`index.html`, `login.html`, `signup.html`, `student.html`, `admin.html`, `host.html`). Icons via `lucide-react`; QR rendering via `qrcode`; live camera QR scanning via `html5-qrcode`.
- **Backend / Database:** Convex schema and serverless queries/mutations (`convex/`). No `convex/_generated/` directory exists yet because no Convex deployment has been linked.
- **Node.js / JSON Legacy Backend:** **None present.** This repository was initialized directly with Convex as the sole backend.
- **API Adapter:** Single shared `api` reference in `src/lib/api.ts` using `anyApi` from `convex/server`, wrapped by `src/lib/convexClient.ts` and `src/ConvexGate.tsx`.
- **Authentication:** Custom Convex session/user system in `convex/auth.ts` with client token storage in `window.localStorage` (`hc_session_token` in `src/lib/session.ts`).
- **Missing External Artifacts:**
  - `Huvvan_Connect_Master_PRD_v2.0.pdf` is **not present** in the workspace.
  - The HUVVAN CONNECT dashboard UI reference image is **not present** in the workspace.
  - Therefore, feature and UI comparisons in this audit are benchmarked strictly against the requirements stated in the **Master Development Prompt**.

## B. Current Project Structure

- **Root HTML entry points:** `index.html`, `login.html`, `signup.html`, `student.html`, `admin.html`, `host.html`
- **Config:** `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `convex.json`, `vercel.json`, `.env.example`, `README.md`
- **Frontend entries (`src/entries/`):** `public.tsx`, `login.tsx`, `signup.tsx`, `student.tsx`, `admin.tsx`, `host.tsx`
- **Frontend pages (`src/pages/`):** `PublicWebsite.tsx`, `LoginPage.tsx`, `SignupPage.tsx`, `StudentDashboard.tsx`, `AdminDashboard.tsx`, `HostDashboard.tsx`
- **Shared components (`src/components/`):** `AppShell.tsx`, `Charts.tsx`, `Dialog.tsx`, `EmptyState.tsx`, `Logo.tsx`, `QrCodeDisplay.tsx`, `QrScanner.tsx`, `StatCard.tsx`, `StatusBadge.tsx`
- **Frontend libraries (`src/lib/`):** `api.ts`, `convexClient.ts`, `format.ts`, `session.ts`, plus `src/ConvexGate.tsx` and `src/index.css`
- **Convex backend (`convex/`):** `schema.ts`, `lib/security.ts`, `auth.ts`, `cms.ts`, `events.ts`, `registrations.ts`, `payments.ts`, `tickets.ts`, `attendance.ts`, `operations.ts`, `seed.ts`
- **Tests (`tests/`):** `core.test.ts` (4 unit tests)
- **Missing:** `.env.local`, `convex/_generated/`, `src/vite-env.d.ts`, `docs/` (created in this stage), integration tests, browser E2E tests.

## C. Summary of Implemented vs Incomplete Areas

- **Implemented in source (untested against live Convex):** Public website shell, common login UI, student signup + OTP UI, student dashboard shell & workflows, admin/super-admin shell & core CRUD/review workflows, host scanner UI & 8-state validation logic, complete 24-table logical Convex schema, CSV export escaping, print/PNG ticket export.
- **Broken / Failing checks:**
  - `npm run typecheck` fails with **266 errors**: 265 in `convex/*.ts` (missing `convex/_generated/`) + 1 in `src/lib/convexClient.ts:3` (`Property 'env' does not exist on type 'ImportMeta'`).
  - `npm run build` (`tsc --noEmit && vite build`) fails due to those TS errors, even though `npx vite build` alone succeeds cleanly in `3.53s`.
  - Conditional hook call in `src/pages/PublicWebsite.tsx:118` (`isConvexConfigured ? useQuery(...) : null`) violates React Rules of Hooks convention.
- **UI/UX Gaps (relative to Master Prompt; reference image unavailable):**
  - Admin Console (`src/pages/AdminDashboard.tsx`) omits dedicated sidebar views for **Registration Forms** builder (backend mutation exists) and omits rich **Recent Activity**, **Pending Approvals**, and **Payment Verification Queue** widgets on the Overview tab.
  - Admin Console uses `window.prompt()` for rejection reasons, payment remarks, refunds, and ticket revocation instead of styled `<Dialog>` modals.
  - Student Dashboard omits dedicated **Quick Access** and **Participation Progress** overview cards and uses plain browser form states instead of inline validation feedback.
  - Public Website renders static workflow/feature blocks rather than iterating over CMS `websiteSections` returned by `api.cms.getPublishedWebsite`.
  - `Logo.tsx` uses a clean geometric `H` node mark with `#17145C` / `#7047F5` / `#3987FF` palette and zero aquatic/water imagery.

## D. Backend Integration Problems

1. **No Convex deployment connected:** `.env.local` and `convex/_generated/` are absent; live queries/mutations cannot execute.
2. **Untyped API adapter:** `src/lib/api.ts` casts `anyApi as Record<string, Record<string, any>>`, removing end-to-end type safety between Convex functions and React components.
3. **No Google Sheets execution action:** `convex/operations.ts` (`queueSheetsSync`) inserts `queued` records into `syncJobs`, but no Convex Node action connects to the Google Sheets API.
4. **No Email/SMS OTP delivery provider:** `convex/auth.ts` stores hashed OTP challenges in `otpChallenges`, but does not dispatch real emails or SMS messages.
5. **No password reset completion or MFA verification mutations:** `requestPasswordReset` creates a hashed reset token, but no `confirmPasswordReset` mutation consumes it or revokes sessions; `mfaEnabled` is checked in `requireSession` without a corresponding MFA challenge/verify mutation.

## E. Production Blockers

1. No authorized Convex Cloud deployment or `VITE_CONVEX_URL` configured.
2. Missing `convex/_generated/` and `src/vite-env.d.ts` causing `npm run typecheck` and `npm run build` to fail.
3. Missing real Email/SMS OTP providers and `confirmPasswordReset` / Staff MFA completion flows.
4. Missing `CONVEX_TICKET_HMAC_SECRET` in Convex environment (currently falls back to a hardcoded dev string in `convex/lib/security.ts`).
5. Missing Google Sheets API sync worker action and private service account configuration.
6. No browser E2E tests, Convex integration tests, or physical device camera QR decoding tests performed yet.
7. Dev-only seed file `convex/seed.ts` exists with predictable password (`ChangeMe!2026`); must be removed/disabled before production.

