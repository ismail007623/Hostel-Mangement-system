# Hostel Management System — Overview

## Purpose

This repository is a **single deployable application** (monostack) for running a
boys’ hostel day-to-day and for presenting **Hostel Munshi** as a hostel-management
product.

**Operational use (today):** Taqwa Boys Hostel — public information and seat
availability, resident applications, admin operations (rooms, residents, rent,
payments, settings), and a resident self-service portal.

**Product marketing:** The site root (`/`) is the **Hostel Munshi** SaaS landing
page (features, pricing for comparison, FAQs, login CTAs). It describes the
product; it is not the Taqwa resident marketing site.

**Per-hostel public sites:** `/hostels/[slug]` renders the Taqwa-style public
hostel page (live seat counts, apply, facilities, etc.) for a given hostel
record. The seed data includes Taqwa (`taqwa-boys-hostel`); other slugs show an
honest “not live” state until that hostel exists in the database.

There is **no separate FastAPI repo** in this workflow anymore. The former
backend was ported to **Next.js API routes** with the same `/api/v1/...` paths
and response envelope so admin and resident UIs stayed compatible.

## How the parts connect

```text
Browser (public, admin, or resident)
          |
          v
Next.js 14 app (one process, typically port 3000)
  - App Router pages: /, /login, /apply, /hostels/[slug],
    /admin/*, /resident/*
  - API routes: src/app/api/v1/...
  - Route handlers -> src/server/services/* -> Prisma -> PostgreSQL
  - Payment proof files: local UPLOAD_DIR or Supabase Storage (production)
  - JWT session: bcrypt passwords, HS256 access + refresh tokens (jose)
```

All `/api/v1/*` calls from the browser are **same-origin** (no proxy to another
server). Uploaded payment proofs are served via
`/uploads/payments/[filename]` (or storage-backed URLs where configured).

## Repository layout (conceptual)

| Area | Location |
|------|-----------|
| Marketing landing | `src/components/landing/`, `src/app/page.tsx` |
| Taqwa public template | `src/components/Landing.tsx`, `src/app/hostels/[slug]/` |
| Admin UI | `src/app/admin/*`, `src/components/AdminShell.tsx` |
| Resident UI | `src/app/resident/*`, `src/components/ResidentShell.tsx` |
| Shared UI / design tokens | `src/components/ui.tsx`, `src/components/shell.tsx`, `tailwind.config.ts` |
| API routes | `src/app/api/v1/{auth,public,admin,resident}/...` |
| Business logic | `src/server/services/{auth,public,admin,resident}/...` |
| Auth & DB | `src/server/auth.ts`, `src/server/db.ts`, `src/server/envelope.ts` |
| File uploads | `src/server/files.ts` |
| Schema & migrations | `prisma/schema.prisma`, `prisma/migrations/` |
| API client (browser) | `src/lib/api.ts` (localStorage session, refresh) |

## Main user-facing areas

### Public

- **`/`** — Hostel Munshi marketing (hero, product preview, features, how it
  works, illustrative pricing, FAQs). CTAs go to `/login` or in-page anchors.
- **`/hostels/[slug]`** — Hostel-specific public page: description, live vacant
  seat counts per room (`GET /api/v1/public/seats/by-room`), apply links,
  WhatsApp `wa.me` only (no WhatsApp API).
- **`/apply`** — Application form; optional `?token=` from admin invite.
  Creates a **pending** application; login exists only after admin approval
  and seat assignment.
- **`/login`** — Single login (phone + password). Role comes from the database:
  **admin** → `/admin/dashboard`, **resident** → `/resident/home`.

### Admin portal (`/admin/*`)

Dashboard, rooms & buildings (portions, seats, block/unblock), residents
(search, export CSV, extras, transfer), applications & invite links, rent
(due/paid lists, cycles, ledger), payments (review screenshots, approve/reject/
reverse, PDF receipts), profile edit requests, settings (rent rules, policies,
payment accounts, audit log). Layout: dedicated sidebar shell; role verified
via `GET /api/v1/auth/me`, not inferred from UI alone.

### Resident portal (`/resident/*`)

Home (room, current rent cycle, extras), pay (submit payment + proof),
history, profile (and profile edit requests). Same auth and envelope as admin.

## API and backend behaviour

- **Base path:** `/api/v1/`.
- **Envelope:** `{ succeed, status, message, data }` (see `src/server/envelope.ts`).
- **Validation:** Zod in route handlers; business rules in services.
- **Authorization:** Dependencies in `src/server/auth.ts` — JWT bearer, role and
  `hostel_id` from the user row; admin and resident route trees are separate.
- **Money:** Integer rupees in the database (no floats).
- **Rent cycles:** Configurable duration (default 30 days) and grace days on the
  hostel; extras affect **future** cycles after they are created.

Public routes under `api/v1/public/` expose hostel metadata, seat availability,
and application submission without leaking private resident data.

## How the main records relate

```text
Hostel
  ├── Buildings
  │     └── Portions (optional grouping)
  │           └── Rooms
  │                 └── Seats ───── Resident
  ├── Users (admin / resident login)
  ├── Residents (profile, seat, rent)
  ├── Applications ──(approve + assign seat)──> User + Resident
  ├── RentCycles
  │     └── Payments (+ proof, review status, reversals)
  ├── ExtraCharges (per resident)
  ├── ProfileEditRequests
  ├── HostelPaymentAccounts, policies, SettingAuditLog
  └── ...
```

- A **seat** is vacant, occupied, or blocked; occupancy metrics are derived from
  seat rows, not a separate spreadsheet.
- An **application** does not create a login until approved and assigned.
- **Payments** count toward collected rent only after admin approval (resident
  uploads or admin-recorded cash).

## Typical workflows

### Application and onboarding

1. Visitor checks `/hostels/taqwa-boys-hostel` (or applies via `/apply` / invite).
2. Application is stored as pending.
3. Admin reviews in **Applications**, approves or rejects; on approve, assigns
   a vacant seat (and optional extras).
4. System creates user + resident; resident can log in.

### Rent payment

1. Resident sees current cycle and amount in the portal.
2. Resident submits amount, method, and payment screenshot (size limits enforced).
3. Admin reviews in **Payments**, approves, rejects, or reverses with reason.
4. Approved amounts apply to the cycle; PDF receipt available where implemented.
5. Reminder links use `wa.me`; the system does not send WhatsApp messages itself.

### Public availability

Seat counts come from public API endpoints; responses include counts only, not
names or phone numbers.

## Technical and operational notes

- **Stack:** Next.js 14, React 18, TypeScript, Tailwind CSS, Prisma 6,
  PostgreSQL (Supabase-friendly pooled `DATABASE_URL` + `DIRECT_URL`).
- **Auth:** bcrypt password hashes; access + refresh JWTs; refresh token hash
  stored on the user row.
- **Files:** `UPLOAD_DIR` locally; `SUPABASE_*` for cloud storage on serverless
  hosts.
- **PWA:** Service worker, manifest, install prompt — offline shell only; live
  data requires network.
- **Out of scope:** OTP login, automated WhatsApp API, hotel/ERP modules, public
  self-serve signup on the marketing site (accounts are provisioned per hostel).

## Run and documentation

Setup, seed admin, and environment variables are documented in
[README.md](./README.md) (`.env.example` for `DATABASE_URL`, `JWT_SECRET_KEY`,
`SEED_ADMIN_*`, upload/Supabase settings).

**Version label:** `package.json` → `2.0.0-monostack` (UI + API in one app).