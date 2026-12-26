# HUVVAN CONNECT — Production Deployment Guide

1. Provision authorized Convex production deployment (`npx convex deploy` — requires explicit owner approval).
2. Set all server-side environment variables in Convex Dashboard (see `docs/PRODUCTION_ENVIRONMENT_SETUP.md`).
3. Deploy frontend static build (`npm run build` → `dist/`) to approved hosting provider (e.g., Vercel with existing `vercel.json` headers & CSP) over **HTTPS**.
4. Set `VITE_CONVEX_URL` in hosting build settings only (never place server secrets in `VITE_*`).
5. Confirm all 6 routes load (`/`, `/login.html`, `/signup.html`, `/student.html`, `/admin.html`, `/host.html`) and verify CSP headers do not block Convex WSS or mobile camera access (`Permissions-Policy: camera=(self)`).

