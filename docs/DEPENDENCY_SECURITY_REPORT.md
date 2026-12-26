# HUVVAN CONNECT — Dependency Security Report

- **Command Attempted:** `npm audit --omit=dev`
- **Sandbox Result:** Blocked (`ENOTFOUND registry.npmjs.org` — no outbound network).
- **Prior Baseline (from Stage 1 `npm install`):** `6 vulnerabilities (3 moderate, 3 critical)` across full dependency tree (including dev/build tooling).
- **Owner Action Required:** Run `npm audit` on a network-enabled machine and review advisories before production launch (do NOT blindly run `npm audit fix --force`).

