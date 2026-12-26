# HUVVAN CONNECT — Ticket Verification Workflow

Every QR scan and manual lookup executes `api.attendance.scanAndCheckIn` on Convex, which atomically checks:
1. Authenticated active user + Staff MFA completion + Host event assignment.
2. Check-in window (`checkInOpenAt` / `checkInCloseAt`).
3. Ticket lookup by SHA-256 hash of `HCT1.*` token (QR scan) or `ticketCode` (manual lookup).
4. Event match (`WRONG_EVENT`), ticket status (`REVOKED_TICKET`), registration status (`REGISTRATION_CANCELLED`), payment verification (`PAYMENT_NOT_VERIFIED`).
5. Existing attendance (`ALREADY_CHECKED_IN` returning original `checkedInAt`).
6. Atomic single-record insert (`VALID_TICKET`).

Canonical 8 states: `VALID_TICKET`, `ALREADY_CHECKED_IN`, `INVALID_TICKET`, `REVOKED_TICKET`, `WRONG_EVENT`, `PAYMENT_NOT_VERIFIED`, `REGISTRATION_CANCELLED`, `CHECK_IN_CLOSED`.
