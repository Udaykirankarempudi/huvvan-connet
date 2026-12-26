# HUVVAN CONNECT — Backend Authorization Matrix

Every public Convex function validates authentication & authorization server-side via `requireSession` / `requireVerifiedStudent` / `assertHasPermission` in `convex/lib/security.ts`. Internal operations (`seedDevData`) use `internalMutation` and are not callable from browsers.
See `docs/RBAC_PERMISSION_MATRIX.md`, `docs/ADMIN_PERMISSION_MATRIX.md`, and `docs/HOST_PERMISSION_MATRIX.md` for full per-role details.
