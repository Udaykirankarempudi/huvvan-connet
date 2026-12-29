# HUVVAN CONNECT

**Connect with the Future.**

Technology Event and Innovation Management Platform developed by **HUVVAN PRIVATE LIMITED**.  
Built with **React 18, TypeScript, Vite 6, Tailwind CSS v4, Convex, and Clerk (`@clerk/react`)** using the **Royal Metallic Signature Edition** UI design system.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Technology Stack](#2-technology-stack)
3. [Project Architecture](#3-project-architecture)
4. [User Roles & Dashboards](#4-user-roles--dashboards)
5. [Authentication Architecture](#5-authentication-architecture)
6. [Event Management System](#6-event-management-system)
7. [Dynamic Event ID Generation](#7-dynamic-event-id-generation)
8. [Registration & Manual UPI Payment Workflow](#8-registration--manual-upi-payment-workflow)
9. [Digital Ticket & Attendance System](#9-digital-ticket--attendance-system)
10. [Royal Metallic Signature Edition UI](#10-royal-metallic-signature-edition-ui)
11. [Installation & Local Development](#11-installation--local-development)
12. [Application Routes](#12-application-routes)
13. [Database Architecture](#13-database-architecture)
14. [Security Features](#14-security-features)
15. [Testing & Quality Assurance](#15-testing--quality-assurance)
16. [Current Development Status](#16-current-development-status)
17. [Organization & Ownership](#17-organization--ownership)

---

## 1. Project Overview

**HUVVAN CONNECT** connects students with technical learning, innovation, collaboration, and professional development opportunities through a centralized event platform supporting:

- **Hackathons**
- **Technical Workshops**
- **Innovation Challenges**
- **Technology Summits**
- **Competitions**

Core capabilities include centralized event management, dynamic category-based Event ID generation, student registration, manual UPI payment verification, opaque HMAC-SHA256 digital QR tickets, one-time QR-based attendance check-in, real-time unread notification badges, and administrative reporting.

---

## 2. Technology Stack

Verified directly from `package.json`:

### Frontend
- **React 18** (`react`, `react-dom`)
- **TypeScript 5.7**
- **Vite 6** (multi-page application bundling)
- **Tailwind CSS v4** (`@tailwindcss/vite`)
- **Lucide React** (UI icons)
- **QRCode** (`qrcode`) & **jsPDF** (`jspdf`) for digital ticket QR rendering and lazy-loaded PDF export
- **html5-qrcode** (`html5-qrcode`) for lazy-loaded Host live camera QR scanning & image upload decoding

### Backend & Database
- **Convex** (`convex ^1.19.0`)
- TypeScript server functions (queries, mutations, internal mutations, actions, HTTP actions)
- **Convex Database** (indexed relational document tables)
- **Convex File Storage** (event banners, event-specific payment QR images, and private payment proofs)

### Authentication
- Strict role-based authentication (`admin`, `host`, `student`)
- Username / Name & Password authentication with PBKDF2-SHA256 hashing
- **Clerk (`@clerk/react ^6.22.4`)** Email OTP integration for supported Admin/Host linking and login
- Independent Student authentication (no Clerk/OTP requirement)
- Secure server-validated Convex session tokens

### Testing & Development
- **Vitest 2** (`vitest run`)
- **Playwright** (`@playwright/test` dev dependency)
- **TypeScript** (`tsc --noEmit`)
- **Vite** production build (`vite build`)
- **VS Code** / **Google Antigravity**

---

## 3. Project Architecture

```mermaid
flowchart TB
  subgraph Client["Frontend (Vite Multi-Page React App)"]
    PUB["Public Website (/)"]
    STU["Student Portal (/student.html)"]
    HST["Host Console (/host.html)"]
    ADM["Admin Console (/admin.html)"]
    AUTH["Role Auth Portals (/student|host|admin/login)"]
  end

  subgraph Gate["Provider Layer"]
    CG["ConvexGate (ClerkProvider + ConvexProviderWithClerk)"]
  end

  subgraph Backend["Convex Backend (backend/convex/)"]
    API["Queries, Mutations & Actions"]
    HTTP["HTTP Actions (http.ts — private payment proof proxy)"]
    DB["Convex Database (indexed tables + sequences)"]
    STG["Convex File Storage"]
    SCHED["Scheduled Reminders (scheduleSync.ts)"]
  end

  PUB --> CG
  STU --> CG
  HST --> CG
  ADM --> CG
  AUTH --> CG
  CG --> API
  API --> DB
  API --> STG
  API --> SCHED
  HTTP --> STG
```

### Directory Structure

```text
.
├── frontend/                      # Vite multi-page application root
│   ├── src/
│   │   ├── entries/               # 12 MPA entry modules (public, login, signup, student, host, admin)
│   │   ├── pages/                 # PublicWebsite, SignupPage, LoginPage, StudentDashboard, HostDashboard, AdminDashboard
│   │   ├── components/            # Shared UI, AppShell, Logo, FormControls, PaymentQrUpload, ClerkEmailLinkCard, QR & dialogs
│   │   ├── styles/                # publicLanding.css, royalMetallicAuth.css, royalMetallicDashboard.css
│   │   ├── lib/                   # Typed Convex API wrapper, session helpers, formatting, unread badge hook
│   │   └── ConvexGate.tsx         # Shared Clerk + Convex provider gate
│   ├── public/assets/metallic/    # Royal Metallic 3D visual artwork
│   ├── index.html                 # Public website (/)
│   ├── login.html                 # Legacy compatibility redirect to /
│   ├── signup.html                # Public Student registration overview (/signup.html)
│   ├── student.html               # Student Dashboard (/student.html)
│   ├── host.html                  # Host Dashboard (/host.html)
│   ├── admin.html                 # Admin Dashboard (/admin.html)
│   ├── student/{login,signup}/index.html
│   ├── host/{login,signup}/index.html
│   └── admin/{login,signup}/index.html
├── backend/
│   └── convex/                    # Authoritative Convex schema, functions, auth, storage & helpers
│       ├── lib/                   # security.ts, authPolicy.ts, eventSchedule.ts, studentAggregates.ts, validators, sheetsExport.ts
│       └── _generated/            # Convex generated API/dataModel/server types
├── database/                      # Database architecture & maintenance documentation
├── scripts/                       # Local interactive setup helpers
├── tests/                         # Vitest unit & regression test suite (23 files)
├── docs/                          # Project reference documentation
├── convex.json                    # Convex functions path config (backend/convex/)
├── vite.config.ts                 # Vite MPA config (root=frontend, outDir=dist)
├── vitest.config.ts               # Vitest test discovery
├── tsconfig.json                  # Shared TypeScript configuration
├── vercel.json                    # Security headers & CSP config
├── .env.example                   # Environment variable template (placeholders only)
└── .env.local                     # Local environment variables (gitignored)
```

---

## 4. User Roles & Dashboards

### Administrator (`/admin.html`)
Active Admin Dashboard sidebar modules:
- **Dashboard** (executive KPI overview, registration performance chart, Quick Actions, pending approvals & payment verification queues)
- **Events** (create, edit, publish, close, duplicate, cancel, archive, soft/permanent delete, program schedules, Event ID display & search by Event ID, name, or category)
- **Students** (scalable cursor-paginated student directory, search, account status management, analytics reconciliation)
- **Registrations** (single & bulk approval/rejection workflows)
- **Payment Verification** (review manual UPI screenshots & UTRs, approve/reject/request resubmission)
- **Refunds** (record completed manual refunds)
- **Tickets & Attendance** (issued ticket management, revocation, reissue, admin attendance corrections)
- **Hosts** (Admin-managed Host creation, event assignments, access control)
- **Notifications** (announcements & real-time unread sidebar badges)
- **Reports** (metrics & CSV exports)
- **Settings** (account linking via `ClerkEmailLinkCard`, ticket branding, payment settings)

> **Note:** The dedicated Admin sidebar modules for **Recent Activity**, **Website & Branding**, **Registration Forms**, **Google Sheets**, and **Audit Logs** have been removed from the Admin Dashboard interface. Their underlying backend functions and database records (`auditLogs`, `cms.ts`, `registrationForms`, `sheetsConfig`/`googleSheets.ts`) remain intact for security logging and data preservation.

### Student (`/student.html`)
- Public account signup & login (Name & Password, independent of Clerk)
- Student Dashboard overview (live counts for registered events, payments, tickets, check-ins, notifications)
- Event discovery (**Explore Events**)
- Free & paid event registration
- Manual UPI payment proof submission (screenshot + UTR reference) and status tracking
- **My Tickets** with independent persistent unread badges (`99+` cap, hidden when `0`, Royal Metallic gold `#D4AF37` / `#080809`) for **My Digital Tickets** and **Attendance History**
- Digital QR entry tickets & lazy-loaded PDF download
- Real-time sidebar unread notification badges & notifications center
- Profile & account settings

### Host (`/host.html`)
- Secure login (Admin-provisioned accounts only)
- Assigned events view
- Participant lookup & verification
- Lazy-loaded live camera QR scanner & QR image upload verification
- Atomic one-time attendance recording & duplicate check-in prevention
- Real-time unread notification badges

---

## 5. Authentication Architecture

- **Student-only public registration:** `/signup.html` and `/student/signup/` allow self-service Student signup with immediate activation.
- **Restricted Admin & Host accounts:** Public signup is disabled; `/admin/signup/` and `/host/signup/` redirect to `/admin/login/` and `/host/login/`. Accounts are provisioned by an authorized Administrator.
- **Role-specific portals:** Separate login pages for Student, Host, and Admin with strict role isolation.
- **Dual authentication support:** Username / Name & Password for all roles; Clerk Email OTP linking supported for Admin and Host accounts (`ClerkEmailLinkCard.tsx`). Student authentication operates independently of Clerk.
- **Legacy compatibility:** `/login.html` redirects safely to `/` (the legacy unified login page has been removed).
- **Session validation:** Every protected backend query and mutation validates the active session token and user role via `requireSession()` before reading or writing data.

---

## 6. Event Management System

Supported event lifecycle operations in `backend/convex/events.ts`:
- **Create Event** (saved as `draft`)
- **Publish Event** (`published`)
- **Edit Event** (preserves existing `eventCode` permanently)
- **Duplicate Event** (`duplicateEventDraft` — allocates a brand-new `eventCode`)
- **Close Registrations** (`registration_closed`)
- **Cancel / Archive Event** (`cancelled` / `archived`)
- **Delete / Restore Event** (soft-delete preserves linked records; unused events can be permanently deleted; counters are never decremented)

Additional supported capabilities:
- Five categories: `Hackathon`, `Workshop`, `Innovation`, `Summit`, `Competition`
- Event banner image uploads (Convex Storage)
- IST canonical event & registration dates (`Asia/Kolkata`)
- Multi-session program schedule management with automatic check-in window sync
- Capacity tracking & free/paid entry configuration
- Event-specific payment QR image upload (`PaymentQrUpload.tsx`)
- Search by **Event ID**, **Event name**, **Event category**, and venue

---

## 7. Dynamic Event ID Generation

Event IDs are generated dynamically on the backend in `backend/convex/lib/security.ts` (`nextEventCode`) using the format:

```text
HC-{CATEGORY_CODE}{YEAR}-{SEQUENCE}
```

| Event Category | Code | Illustrative Example |
| :--- | :---: | :--- |
| Hackathon | `HK` | `HC-HK2026-01` |
| Workshop | `WS` | `HC-WS2026-01` |
| Innovation | `IV` | `HC-IV2026-01` |
| Summit | `SM` | `HC-SM2026-01` |
| Competition | `CP` | `HC-CP2026-01` |

> All Event IDs, years, and sequence numbers above are **illustrative examples only**. Actual IDs are generated dynamically from the database and current calendar year in IST.

Rules enforced:
- Current calendar year computed in **Indian Standard Time (`Asia/Kolkata`)** via `getIstYear()`.
- Independent permanent counters per category in `sequences` (`event_cat_hk`, `event_cat_ws`, `event_cat_iv`, `event_cat_sm`, `event_cat_cp`).
- Starts at `01` when no prior counter exists for that category.
- **Never resets** across calendar year transitions (e.g., `HC-HK2026-26` → `HC-HK2027-27`).
- Expands naturally beyond `99` (`100`, `1000`, …).
- Allocated atomically inside Convex mutations with a defensive `by_event_code` collision check.
- Editing preserves the original Event ID; duplicating allocates a new Event ID; deleting, cancelling, or archiving never decrements counters or reuses IDs.

---

## 8. Registration & Manual UPI Payment Workflow

```mermaid
flowchart LR
  subgraph Free["Free Event Flow"]
    F1["Student Login"] --> F2["Select Event"] --> F3["Register"] --> F4["Auto-Approved"] --> F5["Digital Ticket"]
  end

  subgraph Paid["Paid Event Flow"]
    P1["Student Login"] --> P2["Select Event"] --> P3["Register"] --> P4["Pay via UPI QR"] --> P5["Upload Proof & UTR"] --> P6["Admin Verification"] --> P7["Digital Ticket"]
  end
```

- **Manual UPI payments only** (no third-party payment gateway such as Razorpay or Stripe is integrated).
- Event-specific payment configuration includes **Payment QR Code**, **Payment Recipient Name**, **UPI ID (optional)**, and **Payment Instructions**.
- Duplicate UTR / payment submissions are checked via indexed lookups.
- Admin actions support **Approve**, **Reject**, **Request Resubmission**, and manual **Refund** recording.
- Payment proof images are stored privately in Convex Storage and served via the authenticated proxy in `backend/convex/http.ts`.

---

## 9. Digital Ticket & Attendance System

- Unique lifetime Ticket IDs (`HC-T{YEAR}-{SEQUENCE}`) issued idempotently after approved free registration or verified paid registration.
- Opaque HMAC-SHA256 entry QR tokens (no PII encoded in the QR payload).
- Ticket revocation and reissue supported for authorized Admins.
- Assigned Hosts verify tickets via live camera QR scan or uploaded QR image.
- Atomic check-in mutation prevents duplicate attendance records for the same ticket.
- Host check-ins and Admin attendance corrections both emit unread `attendance` notifications for the owning Student.

---

## 10. Royal Metallic Signature Edition UI

Implemented across public pages, authentication portals, and all three dashboards (`publicLanding.css`, `royalMetallicAuth.css`, `royalMetallicDashboard.css`):

| Token / Surface | Value |
| :--- | :--- |
| Primary Dark Canvas | `#080809` / `#101010` |
| Container / Card Background | `#141414` / `#17181B` |
| Secondary / Elevated Surface | `#1C1C1C` / `#202124` |
| Metallic Gold Accent | `#D4AF37` |
| Champagne Gold Highlight | `#F3D77F` / `#F5DE91` |
| Subtle Gold Border | `rgba(212, 175, 55, 0.25)` |
| Primary Text (Platinum / Light) | `#F5F5F5` / `#E5E7EB` |
| Secondary / Muted Text | `#A1A1AA` / `#9CA3AF` |
| Placeholder Text | `#71717A` |

- Continuous `#202124` / `#F3D77F` table headers across dashboards.
- Dark Royal Metallic **Add New Event** / **Edit Event** Paid payment configuration sections (`PaymentQrUpload.tsx` preserves a clean white padding frame strictly around the QR `<img>` for reliable scanning).
- Global brand wordmark: `HUVVAN` (`#E5E7EB`) + `CONNECT` (metallic gold gradient) + tagline **`Connect with the Future.`**

---

## 11. Installation & Local Development

### Prerequisites
- **Node.js 20.9+**
- **npm**
- Access to an authorized **Convex** development deployment (and **Clerk** publishable key / issuer domain where Email OTP is used)

### Step-by-Step Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Create `.env.local` from `.env.example` (placeholders only — never commit real keys):**
   ```env
   VITE_CONVEX_URL=https://<your-deployment>.convex.cloud
   VITE_CLERK_PUBLISHABLE_KEY=pk_test_your_clerk_publishable_key
   ```

3. **Set server-side environment variables in the Convex Dashboard:**
   - `APP_ENV` (`development` or `production`)
   - `ALLOW_DEV_SEED` (`false`)
   - `CONVEX_TICKET_HMAC_SECRET` (minimum 32-byte random hex)
   - `APP_ORIGIN` (e.g. `http://localhost:5173` or your local Vite port)
   - `CLERK_JWT_ISSUER_DOMAIN` (Clerk issuer URL when using Email OTP)
   - `GOOGLE_SHEETS_SYNC_ENABLED` (`false` unless explicitly enabled)

4. **Start / sync the Convex backend:**
   ```bash
   npx convex dev
   ```

5. **Start the Vite frontend (in a second terminal):**
   ```bash
   npm run dev
   ```
   Open the local URL printed by Vite (commonly `http://localhost:5173/` or `http://localhost:5175/` if port 5173 is in use).

---

## 12. Application Routes

| Route | Purpose |
| :--- | :--- |
| `/` | Public Website & live event catalog |
| `/signup.html` | Public **Create Your Account** Student registration hub |
| `/login.html` | Compatibility redirect to `/` |
| `/student/signup/` | Student Name & Password signup |
| `/student/login/` | Student Name & Password login |
| `/student.html` | Student Dashboard |
| `/host/login/` | Host login |
| `/host/signup/` | Redirects to `/host/login/` (public Host signup disabled) |
| `/host.html` | Host Dashboard |
| `/admin/login/` | Admin login |
| `/admin/signup/` | Redirects to `/admin/login/` (public Admin signup disabled) |
| `/admin.html` | Admin Dashboard |

---

## 13. Database Architecture

Defined in `backend/convex/schema.ts`:

- **Identity & Access:** `users`, `sessions`, `authRateLimits`, `hostInvitations`, `oauthStates`, `otpChallenges`, `passwordResetTokens`, `studentStatsBuckets`
- **Events & Schedules:** `events`, `eventPrograms`, `eventScheduleHistory`, `eventReminders`, `registrationForms`, `registrationFormHistory`, `hostAssignments`
- **Registrations & Payments:** `registrations`, `paymentConfig`, `paymentConfigHistory`, `payments`, `refunds`
- **Tickets & Attendance:** `ticketSettings`, `tickets`, `attendance`
- **Operations & Reporting:** `notifications`, `announcements`, `auditLogs`, `sheetsConfig`, `syncJobs`, `sequences`
- **CMS & Media:** `websiteSettings`, `websiteSections`, `media`

---

## 14. Security Features

- Strict 3-role RBAC (`admin`, `host`, `student`) enforced server-side on every protected query and mutation
- PBKDF2-SHA256 password hashing with constant-time comparison and per-user salt
- Session token hashing, idle/absolute expiry, and revocation on logout/suspension
- Role isolation preventing cross-portal access
- Opaque HMAC-SHA256 QR tokens with zero PII
- Atomic one-time attendance check-in preventing duplicate entries
- Atomic category-wise and lifetime sequence allocation inside Convex transactions
- Private payment proof storage served through authenticated HTTP proxy (`backend/convex/http.ts`)
- Immutable backend `auditLogs` recording administrative, auth, event, payment, and attendance actions

---

## 15. Testing & Quality Assurance

Scripts from `package.json`:

```bash
npm run dev          # Start Vite dev server
npm run typecheck    # TypeScript check (tsc --noEmit)
npm test             # Run Vitest suite (vitest run)
npm run build        # Typecheck + production build to dist/
npm run preview      # Preview built dist/ output
npm run convex:dev   # Run Convex dev sync
npm run convex:codegen # Regenerate Convex types
```

### Latest Verified Results
- **`npm run typecheck`:** **0 errors**
- **`npx vitest run --no-file-parallelism --testTimeout=15000`:** **23 passed (23) test files, 127 passed (127) tests**
- **`npm run build`:** **Succeeded (`✓ built in 6.51s`)**

---

## 16. Current Development Status

- **Implemented & automated-tested:** Public Royal Metallic website, Student-only public signup, role-isolated login portals, Admin Dashboard restructuring (5 modules removed), dynamic category-based Event ID generation, manual UPI payment verification, dark Royal Metallic payment configuration UI, Admin Settings clean layout, opaque QR digital tickets, persistent independent unread badges in Student **My Tickets**, lazy-loaded Host QR scanner & PDF ticket export.
- **Backend retained without dedicated sidebar modules:** `auditLogs`, `cms.ts`, `registrationForms`, and `googleSheets.ts` / `sheetsConfig`.
- **Pending manual verification:** Live authenticated Chrome inspection across Admin, Student, and Host dashboards (blocked until Chrome remote debugging is active on this machine).
- **Deployment status:** Actively developed against Convex development deployment only. Not declared publicly deployed or production-certified.

---

## 17. Organization & Ownership

- **Organization:** HUVVAN PRIVATE LIMITED
- **Product:** HUVVAN CONNECT
- **Tagline:** Connect with the Future.
