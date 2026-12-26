# HUVVAN CONNECT — Super Admin Application Guide

Admin and Super Admin share `/admin.html`, while Convex enforces separate permissions server-side:
- Create/suspend `admin` & `super_admin` accounts (`super_admin` only)
- Configure Google Sheets integration (`super_admin` only)
- Revoke any user's sessions (`revokeUserSessions`, `super_admin` only)
- Final active Super Admin account is protected against suspension or demotion inside `convex/operations.ts`.
