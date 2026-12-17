# Taqwa Boys Hostel System Overview

## Purpose

Taqwa Boys Hostel is a web system for sharing hostel information and managing
the day-to-day work of the hostel. Prospective residents can check public
availability and apply. Residents can view their room and rent, submit payment
proof, see payment history, and request profile changes. The hostel admin can
manage buildings, rooms, residents, applications, rent, payments, settings, and
profile edit requests.

The system has two applications:

- `taqwa-hostel-frontend/` is the website and portal that people use.
- `taqwa-hostel-backend/` is the API and data layer that applies business rules
  and stores the system's records.

## How the parts connect

```text
Resident or admin browser
          |
          v
Next.js frontend (port 3000)
  - public pages
  - admin portal
  - resident portal
  - API client and session handling
          |
          | /api/* and /uploads/* rewrites
          v
FastAPI backend (port 8000)
  - authentication and role checks
  - public, admin, and resident API routes
  - services and validation
          |
          v
SQLAlchemy async database layer
          |
          v
SQLite for local development/tests, or PostgreSQL
```

In local development, the browser talks to Next.js. The rewrite rules in
`taqwa-hostel-frontend/next.config.js` forward `/api/*` requests and uploaded
payment files to FastAPI. This keeps browser requests on the frontend's origin.
FastAPI registers its versioned routes under `/api`, so an API route such as
`/v1/auth/login` is available as `/api/v1/auth/login`.

The API router is assembled in
`taqwa-hostel-backend/app/api/v1/router.py`. Route handlers use dependencies
for authentication and database access, then call service and model code to
perform the relevant work. The database connection and async sessions are
configured in `taqwa-hostel-backend/app/core/database.py`; connection settings
come from backend configuration.

## Main frontend areas

- **Public website:** hostel information, live seat availability, and
  application entry points.
- **Applications:** a prospective resident submits an application. It remains
  pending until the admin reviews it.
- **Login:** one login form for everyone. The backend determines the user's
  role; the frontend sends admins to the admin portal and residents to the
  resident portal.
- **Admin portal:** management screens for rooms, residents, applications,
  rent, payments, profile edits, and hostel settings.
- **Resident portal:** the signed-in resident's room, rent cycle, payments,
  history, and profile.

The shared API client is
`taqwa-hostel-frontend/src/lib/api.ts`. It sends requests, attaches the saved
session token for protected calls, handles token refresh, and unwraps the
backend's standard response envelope. The frontend stores its session in
browser local storage.

## Main backend areas

- `app/api/v1/public/` provides public hostel, seat-availability, and
  application endpoints.
- `app/api/v1/admin/` provides admin-only management endpoints.
- `app/api/v1/resident/` provides endpoints scoped to the signed-in resident.
- `app/services/` contains the operations and business rules used by route
  handlers.
- `app/schemas/` defines and validates API input and output shapes.
- `app/models/` defines the persisted database entities.
- `app/core/security.py` and authentication dependencies handle password/token
  security and protected access.
- `uploads/` stores uploaded payment screenshots; the backend serves them under
  `/uploads`.
- `alembic/versions/` contains database schema migrations.

API responses use an envelope with `succeed`, `status`, `message`, and `data`.
Authentication and permissions are enforced by the backend, not by hiding
frontend screens alone. The user's role is read from the database, and admin
routes require admin access.

## How the main records relate

```text
Hostel
  └── Building
        └── Room
              └── Seat ───── Resident

User ─────────────────────── Resident
  └── role and login details

Resident
  ├── Extra charges
  ├── Rent cycles
  │     └── Payments
  └── Profile edit requests

Application ──(admin approves and assigns a seat)──> User + Resident
```

- A **hostel** contains buildings and stores hostel-level settings, including
  rent grace days.
- A **building** contains rooms. A room has a type (two-, three-, or
  four-seater), and its seats represent the available/occupied beds.
- A **user** stores sign-in identity and role. A **resident** links that user
  to hostel information, a seat, rent, and resident-specific details.
- An **application** is a request to join; submitting it does not create an
  active resident account. Admin approval and seat assignment complete
  onboarding.
- **Extra charges** belong to a resident. Monthly rent is the base rent plus
  active extras. A change to extras affects a future rent cycle, not a cycle
  that has already been created.
- A **rent cycle** records an amount and due date for a resident. A **payment**
  records money submitted against a cycle, along with its review status and,
  when uploaded, payment proof.
- A **profile edit request** lets changes requiring admin review be handled
  separately from the resident's current profile.

## Typical workflows

### Application and onboarding

1. A visitor checks public hostel information and seat counts.
2. They submit the application form. The backend stores it with pending status.
3. An admin reviews the application, approves or rejects it, and on approval
   assigns a vacant seat.
4. Approval creates the resident's account and resident record. The resident
   can then log in.

### Rent payment

1. The backend provides the resident's current rent cycle and amount.
2. The resident submits a payment with its method, amount, and payment proof
   for admin review.
3. The backend stores the payment for review.
4. The admin reviews and approves or rejects it. Approved payment is applied
   to the rent cycle; when a cycle is fully paid, the next cycle can be created.
5. Admin rent screens show due/paid information; reminder links open WhatsApp
   through a `wa.me` URL. The system does not send WhatsApp messages itself.

### Public availability

The public website obtains seat counts from the public API. Those responses
provide availability information rather than resident names or private
resident details.

## Technical and operational notes

- Frontend: Next.js, React, TypeScript, and Tailwind CSS.
- Backend: FastAPI, async SQLAlchemy, and Pydantic.
- Database: SQLite is used for local development/tests; PostgreSQL is supported
  through the configured database URL.
- API base path: `/api/v1/`.
- Uploaded payment screenshots are stored by the backend and served under
  `/uploads/`.
- Rent cycles are based on a 30-day period in the current workflow; grace days
  are configurable by the admin.
- The frontend is a Progressive Web App, but its offline page does not make the
  backend or live data available while disconnected.
- The project is a focused hostel-management system. It does not include an
  OTP flow, automatic WhatsApp messaging, or hotel/ERP features.

For setup and command details, see the backend
[README](./taqwa-hostel-backend/README.md) and frontend
[README](./taqwa-hostel-frontend/README.md).
