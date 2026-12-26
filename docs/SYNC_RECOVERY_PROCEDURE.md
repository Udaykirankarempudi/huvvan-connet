# HUVVAN CONNECT — Sync Recovery Procedure

- Because Google Sheets is strictly one-way, Convex data is never affected by Sheets outages or sync failures.
- To recover a failed sync: verify Google API quota & service account permissions → run `previewSheetsSync` dry-run → trigger manual retry from Admin Console → confirm job status in `syncJobs`.
