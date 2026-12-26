# HUVVAN CONNECT — Student Workflow

1. **Signup & Verification:** Student signs up (`/signup.html`) → verifies Email & Mobile OTPs → `status: 'active'`.
2. **Event Discovery & Registration:** Verified Student browses published events → opens Event Details → completes versioned dynamic form (`text`, `dropdown`, `checkbox`, `radio`) → Convex validates window/capacity/duplicate/answers → creates `HC-REG-*` (`pending`).
3. **Admin Approval:**
   - **Free event:** Admin approves → ticket (`HC-TKT-*`) issued idempotently automatically.
   - **Paid event:** Admin approves → Student opens **Submit UPI Proof** → uploads screenshot (PNG/JPG/WEBP ≤ 5 MB) + UTR + exact approved fee → enters `under_review` (never auto-confirmed).
4. **Manual Verification & Ticket:** Admin manually verifies bank/UPI statement → payment becomes `verified` → `HC-TKT-*` issued with opaque HMAC-SHA256 entry token (`HCT1.*`).
5. **Attendance:** Host scans entry QR at venue → atomic one-time `attendance` row created → appears in Student **Attendance History**.

