# HUVVAN CONNECT — Physical QR Test Checklist

All physical-device scenarios below are currently **`NOT TESTED`** (no physical smartphones or printed tickets in this terminal sandbox) and are **mandatory pre-production release gates**:

- [ ] QR displayed on secondary smartphone (normal & low brightness)
- [ ] QR displayed on laptop monitor
- [ ] Downloaded PNG ticket (`HC-TKT-*.png`)
- [ ] Printed paper ticket & PDF ticket
- [ ] Bright ambient lighting & moderate camera movement
- [ ] Repeated scan returns `ALREADY_CHECKED_IN` with original timestamp
- [ ] Two Host devices scanning the same ticket concurrently (only one succeeds)
- [ ] Camera permission denied fallback to Manual Ticket Lookup
- [ ] Network disconnect disables check-in cleanly
- [ ] Revoked, reissued (old token), and wrong-event tickets rejected
