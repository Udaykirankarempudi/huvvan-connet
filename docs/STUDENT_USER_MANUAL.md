# HUVVAN CONNECT — User Manuals (Student, Admin, Super Admin, Host)

## Student (`/student.html`)
Sign up at `/signup.html` → verify Email & Mobile OTP → Sign in at `/login.html` → Explore Events → Submit dynamic form → Track status in My Registrations → For approved paid events, submit manual UPI proof (PNG/JPG/WEBP ≤ 5 MB) → Download/Print QR ticket (`HC-TKT-*`) → View actual check-ins in Attendance History.

## Admin (`/admin.html`)
Manage CMS draft/publish, Events lifecycle, Registration Forms (versioned), Students, Registration Approvals/Bulk Approve, Manual UPI Payment Verification, External Refunds (exact integer balance limit), Tickets & Attendance Corrections (mandatory reason), Hosts, Announcements, CSV/Print Reports, and Audit Logs.

## Super Admin (`/admin.html`)
All Admin capabilities plus creating/suspending Admin & Super Admin accounts, configuring Google Sheets integration, revoking arbitrary user sessions (`revokeUserSessions`), and running read-only integrity audit (`api.integrity.runReadOnlyIntegrityAudit`). The final active Super Admin account is protected against suspension.

## Host (`/host.html`)
Sign in (with Staff MFA when enrolled) → Select assigned event → Verify check-in window banner → Start Camera (requires HTTPS) or use Manual Ticket Lookup (`HC-TKT-*`) → Interpret the 8 canonical scan states → View Attendance & export CSV/Print check-in report. Offline check-in admission is disabled.

