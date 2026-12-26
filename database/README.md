# Database Reference — HUVVAN CONNECT

The authoritative database schema, indexes, and server-side seed utility live inside the Convex-managed functions directory so Convex deployment tooling remains intact:

- **Authoritative Schema:** `../backend/convex/schema.ts`
- **Dev Seed Utility (disabled in production):** `../backend/convex/seed.ts`
- **Read-Only Integrity Audit:** `../backend/convex/integrity.ts`

## Included Documentation
- `DATABASE_SCHEMA_REFERENCE.md` — Table and field reference.
- `DATABASE_INDEX_REFERENCE.md` — Index definitions and lookup patterns.
- `BACKUP_AND_RECOVERY.md` — Backup and restoration procedure.
- `DATA_INTEGRITY_REPORT.md` — Historical integrity audit notes.

> **Note:** Do not duplicate `schema.ts` here. All live database operations run exclusively against the connected Convex deployment.

