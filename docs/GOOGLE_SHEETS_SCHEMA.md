# HUVVAN CONNECT — Google Sheets 8-Tab Schema

Canonical tab order & headers are defined in [convex/lib/sheetsExport.ts](file:///Users/kiran/Desktop/OUR%20CONNECT/convex/lib/sheetsExport.ts):
1. `Dashboard` — Live KPIs & financial totals
2. `Students` — Profile & counts (emails & phones excluded by default)
3. `Events` — Schedule, capacity, financial totals, check-ins
4. `Registrations` — Codes, fees, statuses (arbitrary form answers excluded)
5. `Payments` — Amounts, masked UTR reference, statuses (no screenshot URLs)
6. `Refunds` — Refund amounts, dates, statuses
7. `Tickets` — Ticket codes, statuses, attendance status (no QR tokens)
8. `Attendance` — Actual canonical check-ins only
