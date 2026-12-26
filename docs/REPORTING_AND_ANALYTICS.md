# HUVVAN CONNECT — Reporting & Analytics

- Consistent metric definitions across Admin Dashboard, Reports, and Google Sheets `Dashboard` tab:
  - `Gross Verified Revenue` = sum of `verified` payments (`verifiedAmountInr ?? reportedAmountInr`)
  - `Completed Refunds` = sum of `refunds.amountInr`
  - `Net Verified Revenue` = `max(0, Gross Verified Revenue - Completed Refunds)`
  - Pending/rejected payments are never counted as revenue.
- CSV downloads escape quotes, commas, and formula-injection prefixes (`src/lib/format.ts`).
