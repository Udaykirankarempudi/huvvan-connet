# HUVVAN CONNECT

**Connect. Innovate. Build. Grow.**  
Technology Event, Hackathon, and Workshop Management Platform built with **React 18 + TypeScript + Vite 6 + Tailwind CSS v4 + Convex + Clerk Core 3 (`@clerk/react`)**.

---

## Project Structure

```text
.
├── frontend/                  # Vite multi-page application (root)
│   ├── src/
│   │   ├── entries/           # 12 MPA entry files
│   │   ├── pages/             # PublicWebsite, AdminDashboard, HostDashboard, StudentDashboard, Login/Signup
│   │   ├── components/        # Shared UI, ClerkEmailLinkCard, UnifiedAuthGateway, AccountRequestsSection, QR
│   │   ├── lib/               # Typed Convex API client, session helpers, auth state machine & route resolver
│   │   └── ConvexGate.tsx     # Single ClerkProvider + ConvexProviderWithClerk root gate
│   ├── index.html             # Public Website (/)
│   ├── login.html             # Unified Clerk Email OTP Gateway (/login.html)
│   ├── signup.html            # Student Registration Info (/signup.html)
│   ├── student.html           # Student Dashboard (/student.html)
│   ├── host.html              # Host Operations Dashboard (/host.html)
│   ├── admin.html             # Admin Console (/admin.html)
│   ├── student/{login,signup}/index.html
│   ├── host/{login,signup}/index.html
│   └── admin/{login,signup}/index.html
├── backend/
│   └── convex/                # Authoritative Convex backend, schema, auth, events, payments, tickets, attendance
├── database/                  # Schema/index/backup/integrity docs & README pointer
├── scripts/                   # Private interactive credential setup helpers (no hardcoded passwords)
├── tests/                     # Vitest unit & regression test suite (10 files, 56 tests)
├── docs/                      # Architecture, security, audit & stage documentation
├── convex.json                # Points Convex CLI to backend/convex/
├── vite.config.ts             # root=frontend, envDir=., outDir=dist
├── vitest.config.ts           # test discovery (tests/**/*.test.ts)
├── tsconfig.json              # TypeScript paths (frontend/src, backend/convex, tests)
├── vercel.json                # Security headers & CSP (repo root)
├── .env.example               # Safe environment variable template (no real keys)
└── .env.local                 # Local environment variables (gitignored)
```

> Pure shared modules (`authPolicy.ts`, `eventSchedule.ts`) stay in `backend/convex/lib/` because Convex's bundler requires imported code to reside inside the configured `functions` directory (`backend/convex/`).

---

## Application Routes

| Route | Purpose |
| --- | --- |
| `/` | Public Website & live published events |
| `/login.html` | Unified **Clerk Email OTP** sign-in & new email signup gateway |
| `/signup.html` | Public Student registration overview |
| `/student/signup/` | Independent **Student** signup (activates immediately — no Admin approval required) |
| `/student/login/` | **Student** Name & Password login → `/student.html` |
| `/host/login/` | **Host** Name & Password login (+ Clerk OTP link) → `/host.html` |
| `/host/signup/` | Restricted notice (**Host accounts are Admin-created / invitation-only**) |
| `/admin/login/` | **Admin** Name & Password login → `/admin.html` |
| `/admin/signup/` | Restricted notice (**Public Admin registration is disabled**) |
| `/student.html` | Student Dashboard (events, registrations, UPI proof upload, QR tickets, PDF export, profile) |
| `/host.html` | Host Operations Dashboard (assigned events, QR scanner, atomic one-time check-in, reports) |
| `/admin.html` | Admin Console (events, schedules, payments, refunds, tickets, Hosts, Students, settings, audit logs) |

---

## Local Development Setup

### 1. Install Dependencies
Requires **Node.js 20.9+** (tested with Node `v24.21.0`).
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local` at the repository root:
```env
VITE_CONVEX_URL=https://<your-deployment>.convex.cloud
VITE_CONVEX_SITE_URL=https://<your-deployment>.convex.site
VITE_CLERK_PUBLISHABLE_KEY=pk_test_your_clerk_publishable_key
```

Set server-side environment variables inside the **Convex Dashboard**:
- `APP_ENV` (`development` or `production`)
- `ALLOW_DEV_SEED` (`false`)
- `CONVEX_TICKET_HMAC_SECRET` (minimum 32-byte random hex)
- `CLERK_JWT_ISSUER_DOMAIN` (e.g. `https://<instance>.clerk.accounts.dev`)
- `GOOGLE_SHEETS_SYNC_ENABLED` (`false` until credentials are configured)

### 3. Sync Convex Backend
```bash
npx convex dev --once
```

### 4. Configure Primary Admin & Host Passwords Privately
Use the masked interactive terminal script (never prints, logs, or stores plaintext passwords):
```bash
node scripts/setup-primary-credentials.mjs
```
- Migrates/updates **`huvvan@adminmain`** (Admin) in place via `nameAuth:configurePrimaryAdmin`.
- Creates/updates **`huvvan@hostmain`** (Host) via `nameAuth:configurePrimaryHost` without touching other Host accounts.

### 5. Start the App
```bash
npm run dev
```
Open `http://localhost:5173/`.

---

## Authentication & Security Model

- **Strict 3-Role Hierarchy:** `admin`, `host`, `student` (legacy `super_admin` retired).
  - **Admin** accounts cannot be publicly registered.
  - **Host** accounts are created exclusively by an Admin (via **Admin Console → Hosts** or 72-hour single-use email-bound invitations in **Settings → Account Requests & Access Control**).
  - **Student** accounts can self-register at `/student/signup/` or via Clerk Email OTP on `/login.html` and activate immediately (`role: 'student'`, `status: 'active'`).
- **Website-Based Clerk Identity Linking:** Logged-in users can connect a real email address directly inside the app with password reauthentication + 6-digit Clerk Email OTP (**Admin → Settings**, **Host → Settings**, **Student → Profile**). Both username/password and Email OTP resolve to the exact same Convex account ID.
- **Strict Role & Dashboard Isolation:**
  - `loginWithNamePassword` validates role before issuing any session.
  - `ProtectedWorkspaceGuard` enforces `canAccessWorkspaceRole()` independently of wildcard `['*']` permissions.
  - Cross-role dashboard access returns `UNAUTHORIZED ROLE`.
- **Fail-Closed Legacy Auth Policy:** `isLegacyAuthAllowed()` in `backend/convex/lib/security.ts` denies legacy password auth when `APP_ENV` is missing, unrecognized, or `production` (unless `ALLOW_LEGACY_AUTH=true` is explicitly set server-side).
- **Passwords & QR Tickets:** PBKDF2-SHA256 password hashing with constant-time verification; opaque HMAC-SHA256 `HCT1.*` entry QR tokens with zero PII; atomic one-time attendance check-in.

---

## Commands

```bash
npm run dev          # Start Vite dev server (http://localhost:5173/)
npm run typecheck    # TypeScript validation (tsc --noEmit)
npm test             # Run Vitest suite (tests/**/*.test.ts)
npm run build        # Typecheck + production Vite build to dist/
npm run preview      # Preview production build
npx convex dev       # Sync backend/convex/ & regenerate _generated/
```

---

## Pre-Production Checklist
- Rotate all development passwords and remove temporary dev credentials before going live.
- Switch to production Clerk `pk_live_` key and production `CLERK_JWT_ISSUER_DOMAIN`.
- Complete live inbox verification of Clerk Email OTP linking across Admin, Host, and Student accounts.
- Keep `ALLOW_DEV_SEED=false` and configure authorized Google Sheets credentials before enabling sync.
- Verify physical mobile camera QR scanning over HTTPS.
