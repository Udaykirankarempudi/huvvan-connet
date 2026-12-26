# HUVVAN CONNECT — Database Index Reference

Key indexes in `convex/schema.ts`:
- `users`: `by_email`, `by_username`, `by_phone`, `by_role`, `by_status`
- `sessions`: `by_token_hash`, `by_user`
- `otpChallenges`: `by_user_channel`
- `passwordResetTokens`: `by_token_hash`, `by_user`
- `events`: `by_event_code`, `by_status`, `by_category`
- `registrations`: `by_code`, `by_event`, `by_user`, `by_event_user`, `by_status`
- `payments`: `by_registration`, `by_utr`, `by_user`, `by_status`, `by_event`
- `refunds`: `by_payment`, `by_external_ref`, `by_registration`
- `tickets`: `by_ticket_code`, `by_registration`, `by_token_hash`, `by_event`, `by_user`
- `attendance`: `by_ticket`, `by_event`, `by_user`
- `hostAssignments`: `by_event`, `by_host`, `by_event_host`
- `notifications`: `by_user`
- `auditLogs`: `by_created_at`
- `sequences`: `by_name`
