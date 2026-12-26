# HUVVAN CONNECT — Ticket Export Validation

- **QR Payload:** Contains **only** the opaque HMAC-SHA256 token (`HCT1.*`) — zero student names, emails, phones, or institution PII.
- **Rendering:** Rendered client-side via `qrcode` (`QrCodeDisplay.tsx`) with crisp dark indigo modules (`#17145C`) on pure white (`#FFFFFF`) and generous quiet zone for reliable scanning.
- **PNG Export:** Canvas export draws a white quiet-zone border around the QR code (`760×440`) alongside HUVVAN CONNECT branding and ticket metadata.
- **Print / PDF:** Dedicated `@media print` rules hide sidebar/buttons (`.no-print`) and frame `.print-only-ticket` cleanly.
- **Revoked / Ineligible Tickets:** Never render a scannable QR code when `status === 'revoked'` or token is absent.
- **Independent QR Decoding & Physical Camera Testing:** Marked **`NOT TESTED`** — mandatory before production release (Stage 9).

