# HUVVAN CONNECT

**Connect. Innovate. Build. Grow.**  
Technology Event, Hackathon and Workshop Management Platform built with **Vite + React + TypeScript + Tailwind CSS v4 + Convex**.

## Repository Structure
```text
.
├── frontend/                  # Vite multi-page web application (root)
│   ├── src/                   # React entries, pages, components, lib, styles
│   ├── index.html             # Public Website (/)
│   ├── login.html             # Login portal chooser (/login.html)
│   ├── signup.html            # Signup portal chooser (/signup.html)
│   ├── student.html           # Student Dashboard (/student.html)
│   ├── host.html              # Host Operations (/host.html)
│   ├── admin.html             # Admin Console (/admin.html)
│   ├── student/{login,signup}/index.html
│   ├── host/{login,signup}/index.html
│   └── admin/{login,signup}/index.html
├── backend/
│   └── convex/                # Authoritative Convex backend, schema, auth & generated API
├── database/                  # Database schema/index docs, backup & integrity references
├── tests/                     # Vitest unit & regression test suite
├── docs/                      # Technical, security, audit & stage documentation
├── convex.json                # Points Convex CLI to backend/convex/
├── vite.config.ts             # Vite root=frontend, envDir=., outDir=dist
├── vitest.config.ts           # Vitest discovery config (tests/**/*.test.ts)
├── tsconfig.json              # TypeScript include paths (frontend/src, backend/convex, tests)
├── vercel.json                # Security headers & CSP (required at repo root)
├── package.json               # Root scripts & dependencies
└── .env.local                 # Local environment variables (gitignored)
```

> **Runtime Note on Shared Modules:** Pure utilities shared between frontend and backend (`authPolicy.ts`, `eventSchedule.ts`) intentionally remain in `backend/convex/lib/` because Convex's bundler requires imported modules to live inside the configured `functions` directory (`backend/convex/`).

## Public Application Routes (Preserved)
| Route | Experience |
| --- | --- |
| `/` | Public Website |
| `/login.html` | Login Portal Chooser (auto-switches to Clerk `UnifiedAuthGateway` once configured) |
| `/signup.html` | Signup Portal Chooser |
| `/student.html` | Student Dashboard |
| `/host.html` | Host Operations Dashboard |
| `/admin.html` | Admin Console |
| `/student/login/`, `/student/signup/` | Student Name & Password portals |
| `/host/login/`, `/host/signup/` | Host Name & Password portals |
| `/admin/login/`, `/admin/signup/` | Admin Name & Password portals |

## Development, Testing & Build Commands
Run all commands from the repository root:

```bash
npm install          # Install dependencies
npx convex dev       # Sync backend/convex/ & regenerate backend/convex/_generated/
npm run dev          # Start Vite dev server (serves frontend/ on root URLs)
npm run typecheck    # TypeScript validation (tsc --noEmit)
npm test             # Run Vitest suite (tests/**/*.test.ts)
npm run build        # Typecheck + production Vite build to dist/
```

## Environment Configuration
Place local environment variables in `.env.local` at the repository root (Vite reads `envDir: __dirname`):
- `CONVEX_DEPLOYMENT`
- `VITE_CONVEX_URL`
- `VITE_CONVEX_SITE_URL`
- `VITE_CLERK_PUBLISHABLE_KEY` *(currently missing — required to activate live Clerk Email OTP)*

## Current Configuration Blocker
- **`VITE_CLERK_PUBLISHABLE_KEY` is not yet set in `.env.local`.** Until it is configured and verified against `discrete-panda-3538.clerk.accounts.dev` (with the `convex` JWT template and Email OTP enabled), live Clerk Email OTP authentication remains inactive and existing `huvvan@admin` Name & Password access remains preserved.

## Architecture & Security Principles
- **Convex** is the sole authoritative backend and database.
- **Strict 3-role RBAC:** `student`, `host`, `admin` (legacy `super_admin` retired).
- **Fail-closed legacy auth policy:** `isLegacyAuthAllowed()` in `backend/convex/lib/security.ts` denies legacy password auth when `APP_ENV` is missing, unrecognized, or `production` (unless `ALLOW_LEGACY_AUTH=true` is explicitly set server-side).
- **Immutable Clerk linking:** `backend/convex/authOrchestrator.ts` matches verified Clerk identities strictly by `clerkIdentity.subject` (`by_clerk_user_id`), never auto-linking privileged accounts by email alone.
- **Manual UPI & Opaque QR Tickets:** Distinct `HCT1.*` HMAC-SHA256 entry tokens with atomic one-time host check-in.
# huvvan-connet
