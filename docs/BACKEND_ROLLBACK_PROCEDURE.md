# HUVVAN CONNECT — Backend Rollback Procedure

- **No Node.js JSON legacy rollback backend exists** in this workspace.
- Convex is the sole authoritative backend; no dual writes or automatic fallback switching exist.
- Before any destructive schema change or production migration, take a Convex snapshot export (`npx convex export --path backup.zip`) and test restoration in an isolated preview/dev deployment.
