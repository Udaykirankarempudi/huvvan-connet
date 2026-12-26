# HUVVAN CONNECT — Security Audit (Stage 1)

**Audit Date:** 2026-12-25 (Updated after Stage 3)  
**Scope:** Static code review + unit security tests of `convex/`, `src/`, `vercel.json`, `vite.config.ts`, `.env.example`, and `tests/`.

> **Stage 3 Resolution Status:**
> - **RESOLVED:** Hardcoded `CONVEX_TICKET_HMAC_SECRET` fallback removed — now uses standard HMAC-SHA256 and fails closed.
> - **RESOLVED:** Hardcoded `ChangeMe!2026` password removed from `convex/seed.ts`; gated by `APP_ENV !== 'production' && ALLOW_DEV_SEED === 'true'`.
> - **RESOLVED:** `confirmPasswordReset` implemented with single-use consumption and full session revocation.
> - **RESOLVED:** Standards-based RFC 6238 TOTP Staff MFA + single-use hashed recovery codes implemented in `convex/auth.ts` and `LoginPage.tsx`.
> - **STILL OPEN:** Real Email/SMS OTP provider credentials not configured; `scrypt:v2` Node migration action not yet wired; HttpOnly cookie boundary requires HTTP action/BFF architecture approval; live Convex/browser/device MFA tests pending.

---

## Severity Summary

| Severity | Count | Key Items |
| --- | --- | --- |
| **Critical (Production Blocker)** | 3 | Fallback ticket signing secret, missing Staff MFA flow, dev seed credentials |
| **High** | 4 | `localStorage` session token vs HttpOnly cookie, SHA-256 instead of HMAC-SHA256, PBKDF2 vs PRD `scrypt`, unimplemented password reset completion & revocation |
| **Medium** | 4 | `style-src 'unsafe-inline'` in CSP, `window.prompt()` UX/validation bypass risks, payment proof file type/size not validated server-side, `anyApi` untyped backend boundary |
| **Low / Informational** | 2 | `npm install` reported 6 audit advisories (dev/build chain), no automated rate-limit table for OTP brute force across resends |

---

## Detailed Findings

### 1. [CRITICAL] Hardcoded Fallback Secret for Ticket Token Derivation
- **Location:** `convex/lib/security.ts:76-78`
- **Issue:** `CONVEX_TICKET_HMAC_SECRET` falls back to `'dev-only-change-in-convex-env'` when unset.
- **Risk:** If deployed without setting the env var, anyone reading the repo could forge `HCT1.*` entry tokens given a ticket code, nonce, and version.
- **Remediation:** Fail closed (`throw new Error(...)`) when missing in production, and replace `sha256Hex` concatenation with native Web Crypto `crypto.subtle.sign('HMAC', ...)`.

### 2. [CRITICAL] Staff MFA Not Implemented
- **Location:** `convex/lib/security.ts:132-134`, `convex/auth.ts`
- **Issue:** `requireSession` checks `user.mfaEnabled && !session.mfaVerified`, and `otpChallenges` supports `'mfa'`, but there are no MFA enrollment, challenge, or verification mutations or UI steps.
- **Remediation:** Implement Staff MFA challenge/verify flow and enforce it for `admin` and `super_admin` before production launch.

### 3. [CRITICAL] Development Seed Credentials Present
- **Location:** `convex/seed.ts:47-50`
- **Issue:** Contains internal mutation seeding `superadmin@huvvanconnect.dev`, `admin@huvvanconnect.dev`, `host@huvvanconnect.dev`, and `student@huvvanconnect.dev` with `ChangeMe!2026`.
- **Risk:** Accidental invocation in staging/production creates predictable privileged accounts.
- **Remediation:** Gate behind an explicit non-prod env flag or remove prior to production deployment.

### 4. [HIGH] Session Tokens Stored in `localStorage`
- **Location:** `src/lib/session.ts:3-20`
- **Issue:** Opaque session tokens are stored in `window.localStorage` (`hc_session_token`).
- **Risk:** Susceptible to exfiltration if an XSS vulnerability is ever introduced (whereas HttpOnly, Secure, SameSite cookies are inaccessible to JS).
- **Remediation:** For production, evaluate Convex HTTP actions setting `HttpOnly; Secure; SameSite=Lax` cookies or enforce strict CSP + zero `dangerouslySetInnerHTML`.

### 5. [HIGH] Password Hashing Algorithm Mismatch (`PBKDF2` vs `scrypt`)
- **Location:** `convex/lib/security.ts:24-46`
- **Issue:** Master Prompt specifies salted `scrypt` per PRD; current Convex V8 implementation uses Web Crypto PBKDF2-SHA256 (100,000 iterations).
- **Remediation:** Confirm against `Huvvan_Connect_Master_PRD_v2.0.pdf` once uploaded; if `scrypt` is mandatory, implement inside a Convex `'use node'` action using Node's `crypto.scrypt`.

### 6. [HIGH] Incomplete Password Reset Flow
- **Location:** `convex/auth.ts:255-274`
- **Issue:** `requestPasswordReset` writes a single-use hashed token, but no `confirmPasswordReset` mutation verifies it, updates the password, marks `usedAt`, or revokes existing sessions.
- **Remediation:** Implement `confirmPasswordReset` with atomic single-use consumption and full session revocation.

### 7. [HIGH] No Real Email/SMS OTP Delivery Provider
- **Location:** `convex/auth.ts:91-114`, `convex/auth.ts:173-194`
- **Issue:** OTP codes are generated and stored hashed, but never transmitted via email or SMS.
- **Remediation:** Wire Convex Node actions to authorized Email (e.g., Resend/Postmark) and SMS providers using server-side env secrets.

### 8. [MEDIUM] CSP Includes `'unsafe-inline'` for Styles
- **Location:** `vercel.json:11`
- **Issue:** `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com` weakens style injection protection.
- **Note:** `script-src 'self'` is strict and `frame-ancestors 'none'` is properly configured.

### 9. [MEDIUM] Payment Proof Storage Validation
- **Location:** `convex/payments.ts:62-77`, `src/pages/StudentDashboard.tsx:522`
- **Issue:** Client sets `accept="image/*"`, but server does not verify uploaded file MIME type or maximum byte size before linking `proofStorageId`. Also, `ctx.storage.getUrl(...)` URLs should be strictly gated behind role/ownership queries (currently gated in `listPaymentsAdmin` and `listMyPayments`, not exposed publicly).

### 10. [MEDIUM] Good Controls Already Verified
- Public signup strictly forces `role: 'student'` (`convex/auth.ts:74`).
- Login resolves role from database, never trusts frontend role, and enforces 5-attempt lockout (`convex/auth.ts:206-214`).
- Host participant query omits payment records and private email/phone (`convex/attendance.ts:79-91`).
- Final active Super Admin cannot be suspended (`convex/operations.ts:212-218`).
- CSV export mitigates formula injection (`src/lib/format.ts:34-41`, verified by `tests/core.test.ts`).
- Manual UPI proof always enters `under_review`, never auto-confirms (`convex/payments.ts:103-116`).
- Refunds enforce unique `externalReference` and verified-balance ceiling (`convex/payments.ts:242-259`).
- Ticket reissue rotates nonce/version without resetting attendance (`convex/tickets.ts:95-115`).
- No `dangerouslySetInnerHTML`, `eval`, or hardcoded secrets exposed in `src/`.

