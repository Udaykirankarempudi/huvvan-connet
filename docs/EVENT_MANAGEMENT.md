# HUVVAN CONNECT — Event Management

- Canonical statuses: `draft`, `published`, `registration_closed`, `completed`, `cancelled`, `archived`.
- Transitions validated server-side via `isEventTransitionAllowed`.
- `updateEvent` rejects reducing capacity below `registeredCount` and preserves historical registration `feeSnapshotInr` values.
- Events are archived instead of permanently deleted to protect historical registrations, payments, and attendance.
