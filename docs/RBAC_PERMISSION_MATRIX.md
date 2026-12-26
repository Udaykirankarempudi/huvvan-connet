# HUVVAN CONNECT — RBAC Permission Matrix

Backend enforcement is handled in `convex/lib/security.ts` (`requireSession`, `requireVerifiedStudent`, `assertHasPermission`) and inside each Convex query/mutation. Frontend nav hiding never replaces backend authorization.

| Capability | Student | Host | Admin | Super Admin |
| --- | :---: | :---: | :---: | :---: |
| Public signup | Yes | No | No | No |
| Own profile, registrations, payments, tickets, notifications | Yes (own only) | No | No | No |
| View assigned events & eligible participant list (no payment/PII) | No | Yes (assigned only) | Yes | Yes |
| QR check-in & manual ticket lookup | No | Yes (assigned only) | Yes | Yes |
| Manage events, CMS, forms, approvals, manual UPI verification, refunds | No | No | Yes | Yes |
| Create/manage Host accounts | No | No | Yes | Yes |
| Create/suspend Admin or Super Admin accounts | No | No | No | Yes |
| Configure Google Sheets integration | No | No | Read/Queue | Full |
| Revoke any user's sessions (`revokeUserSessions`) | No | No | No | Yes |
| Suspend final active Super Admin | Blocked | Blocked | Blocked | Blocked |

