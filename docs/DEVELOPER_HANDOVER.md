# HUVVAN CONNECT — Developer Handover & Operations

- **Stack:** Vite 6, React 18, TypeScript 5.7, Tailwind v4, Convex 1.19.
- **Commands:** `npm run dev` · `npm run typecheck` · `npm test` · `npx vite build` · `npx convex dev`.
- **Backup & Rollback:** `npx convex export --path backup.zip` (no legacy Node JSON backend exists).
- **Incident Response:** Revoke compromised sessions (`revokeAllMySessions` / `revokeUserSessions`), rotate `CONVEX_TICKET_HMAC_SECRET` / API keys, review `auditLogs`, and disable `GOOGLE_SHEETS_SYNC_ENABLED` if needed.
- **Known Limitations:** `localStorage` session token (vs HttpOnly cookie BFF), PBKDF2-SHA256 (`pbkdf2-sha256:v1`) ready for `scrypt:v2` Node migration, external Email/SMS/Sheets credentials not yet configured, live Convex/browser/physical QR tests pending.

