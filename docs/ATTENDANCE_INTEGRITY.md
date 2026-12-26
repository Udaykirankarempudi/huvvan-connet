# HUVVAN CONNECT — Attendance Integrity

- Attendance is committed atomically inside a Convex mutation (`convex/attendance.ts`).
- Convex serializable transactions prevent duplicate check-ins even from concurrent Host devices scanning the same ticket.
- Ticket reissue rotates `tokenNonce` / `tokenVersion` without deleting or resetting existing `attendance` records.
- Hosts cannot edit, delete, or reverse attendance records; corrections require `admin` / `super_admin` via `adminCorrectAttendance` with a mandatory reason logged to `auditLogs`.
- Offline check-in admission is strictly disabled; the Host Dashboard pauses scanning while offline.
