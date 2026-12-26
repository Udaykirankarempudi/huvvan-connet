# HUVVAN CONNECT — QR Scanner Architecture

- Uses existing `html5-qrcode` dependency (`src/components/QrScanner.tsx`).
- Prefers rear/environment camera on mobile devices; supports camera detection & switching.
- Checks `window.isSecureContext` and instructs users to use HTTPS or Manual Ticket Lookup on HTTP.
- Camera frames remain strictly on-device and are never uploaded.
- Debounces identical consecutive QR reads (`2.5s`) and cleans up all media tracks on stop/unmount.
- Raw `HCT1.*` tokens are redacted (`[REDACTED_QR_TOKEN]`) before entering the in-memory scan session log.
