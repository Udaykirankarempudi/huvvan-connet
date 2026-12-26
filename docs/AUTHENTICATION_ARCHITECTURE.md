# HUVVAN CONNECT — Authentication Architecture

- **Authoritative Backend:** Convex (`convex/auth.ts`, `convex/lib/security.ts`, `convex/schema.ts`).
- **Common Login:** Single portal (`/login.html`) accepts email or username + password. Backend resolves role from `users.role` and never trusts frontend role values.
- **Role Destinations:**
  - `student` → `/student.html`
  - `admin` → `/admin.html`
  - `super_admin` → `/admin.html`
  - `host` → `/host.html`
- **Public Signup:** Strictly forces `role: 'student'` and `status: 'pending_verification'`, requiring both email and mobile OTP verification before granting `active` status.
- **Account Lockout:** 5 consecutive failed logins trigger a 15-minute lockout (`lockedUntil`).
- **Audit Logging:** All login, signup, OTP, password reset, MFA, and revocation events are recorded in `auditLogs` without logging passwords, OTPs, secrets, recovery codes, or raw session tokens.

