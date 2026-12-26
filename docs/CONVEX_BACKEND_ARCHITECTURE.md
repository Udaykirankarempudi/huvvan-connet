# HUVVAN CONNECT — Convex Backend Architecture

- **Primary & Sole Backend:** Convex (`convex/`).
- **Typed Contract:** `src/lib/api.ts` re-exports `api` from `convex/_generated/api`.
- **Modules:** `auth`, `cms`, `events`, `registrations`, `payments`, `tickets`, `attendance`, `operations`, `integrity`, `seed` (internal dev-only).
- **Shared Pure Validators (`convex/lib/`):** `security.ts`, `studentValidators.ts`, `adminValidators.ts`, `hostValidators.ts`, `otpProvider.ts`.
- **No Dual Writes / No Node JSON Backend:** All authenticated workflows execute atomically inside Convex transactions.
