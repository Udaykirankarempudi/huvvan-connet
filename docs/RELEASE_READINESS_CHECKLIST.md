# HUVVAN CONNECT — Release Readiness Checklist

- [x] `npm run typecheck` — `0` errors (end-to-end typed Convex API)
- [x] `npm test` — `33/33` unit & QR matrix tests passing (7 files)
- [x] `npx vite build` — clean production bundle (6 HTML entries)
- [x] Static security hygiene scan — `0` unsafe patterns, `0` empty files, `0` leaked `VITE_` secrets
- [ ] Online `npm audit` reviewed & remediated
- [ ] Live Convex E2E & concurrency tests (`convex-test` / dev deployment)
- [ ] Browser E2E screenshots (`360px`–`1920px`)
- [ ] Physical device Android/iPhone camera QR decoding & TOTP MFA test
- [ ] Real Email/SMS OTP providers configured & verified
- [ ] Google Sheets live connection & idempotent sync verified on `1fQ4oYsnaNUVaIpJfjtGPe6U9g0fzhRYM14jMDbUiK20`
- [ ] Backup export & restore drill verified
- [ ] Owner production sign-off

