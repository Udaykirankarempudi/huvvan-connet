# HUVVAN CONNECT — Session Security

## Current Implementation
- Opaque 32-byte random session tokens (`randomHex(32)`) stored **hashed (SHA-256)** in Convex table `sessions`.
- **Absolute Expiration:** `7 days` (`SESSION_ABSOLUTE_MS`).
- **Idle Expiration:** `12 hours` (`SESSION_IDLE_MS`).
- **Revocation:** Immediate revocation on `logout`, `confirmPasswordReset`, `revokeAllMySessions`, `revokeUserSessions`, and `toggleUserSuspension`.
- **MFA Gate:** Sessions created when `user.mfaEnabled === true` start with `mfaVerified: false` and are rejected by `requireSession` until `verifyMfaChallenge` or `verifyRecoveryCode` succeeds.

## Browser Storage Note (Important Architectural Limitation)
- Currently the client stores the opaque session token in `window.localStorage` (`hc_session_token` in `src/lib/session.ts`).
- **Frontend JavaScript cannot create HttpOnly cookies.** Migrating to `HttpOnly; Secure; SameSite=Lax` cookies requires adding a Convex HTTP Action boundary or BFF proxy handling session cookies and CSRF tokens, which should be approved before introducing additional hosting/routing infrastructure.

