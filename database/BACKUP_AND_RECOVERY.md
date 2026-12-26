# HUVVAN CONNECT — Backup & Recovery Procedure

- **Legacy Node JSON Rollback:** Does **not** exist (Convex is the sole backend).
- **Database Backup:** Run `npx convex export --path huvvan-backup-YYYYMMDD.zip` against the authorized deployment.
- **Restore Drill:** Restore into an isolated preview/dev deployment (`npx convex import --replace`) and run `api.integrity.runReadOnlyIntegrityAudit`.
- **Current Drill Status:** **`NOT TESTED`** in this terminal sandbox.

