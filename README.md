# College Outpass Management System

A web-based College Outpass Management System digitizing student outpass registration, application submission, HOD approval with QR pass generation, and Watchman gate verification for actual campus exit and return records.

---

## Key Capabilities & Portals

- **Student Portal (`/student/*` & Public Entry `/`):**
  - Self-service registration asking for **unique email** (no email OTP/verification at registration), **password** (Argon2id, `>= 10` chars), and profile details (`full_name`, `father_name`, `branch_id`, `academic_year`, optional `roll_number`, optional `mobile_number`, optional `profile_photo` at signup — required before applying).
  - System automatically generates a unique uppercase **Student Login ID** (`login_code`, e.g., `STU-2026-8F4K2A`) displayed with copy/download receipt for future logins (`login_code` + `password`).
  - **Zero manual `student_id` field**, zero social/Google login, zero phone/email OTP.
  - **Auto-Resolved HOD:** Students cannot select an HOD manually; the backend resolves the assigned HOD exclusively from the Admin-maintained `branch_hod_mapping`.
  - **Immutable Snapshots & Digital Pass:** Submitting an application copies an immutable snapshot of student profile fields and photo key onto `outpass_applications`, and approved applications issue a cryptographic opaque QR Digital Pass (`OP1.<hmac>`) + fallback `pass_code`.

- **Admin Portal (`/staff/admin/*`):**
  - Manages Staff (`ADMIN`, `HOD`, `WATCHMAN`), Branches, strict 1:1 active Branch–HOD assignments, Student Directory (including Admin-assisted `login_code` lookup & password reset), cross-branch application/gate oversight, notifications, immutable `audit_logs`, and configurable `system_settings`.

- **HOD Portal (`/staff/hod/*`):**
  - Strictly branch-isolated to the HOD's active assigned branch.
  - Features both **GSAP `SwipeReviewDeck`** (swipe right = Approve, swipe left = Reject, confirmation dialog, accessible button/keyboard parity, `prefers-reduced-motion`, error restore) and **Table/List** review views displaying immutable student snapshot photos and details.
  - Approval atomically issues `qr_passes`; rejection requires a mandatory `rejection_reason` (`>= 5` chars).

- **Watchman Portal (`/staff/watchman/*`):**
  - Mobile-first gate scanner (`html5-qrcode` camera + `MANUAL_PASS_CODE` fallback).
  - Online-only atomic verification and explicit Watchman confirmation for `APPROVED -> EXITED` and `EXITED -> RETURNED` using the same `qr_passes` record.
  - **Watchman NEVER has approve or reject permissions.**

---

## Confirmed Technology Stack

| Layer | Technology |
|---|---|
| **Backend Runtime & API** | Node.js 24 (`v24.22.0`) + TypeScript + Fastify (`/api/v1/*`) |
| **ORM & Database** | Prisma ORM + SQLite (`backend/prisma/dev.db` for local dev) / PostgreSQL-compatible relational schema |
| **Frontend** | React 19 + TypeScript + Vite + Tailwind CSS + `react-router-dom` + `lucide-react` |
| **Animations & QR** | `gsap` (HOD Swipe Review), `qrcode` (Digital Pass rendering), `html5-qrcode` (Watchman camera scanner) |
| **Security** | `argon2` (Argon2id hashing), `@fastify/cookie` (HTTP-only signed sessions), `@fastify/helmet`, `@fastify/cors`, `@fastify/rate-limit`, `zod`, `file-type` |

---

## Repository Structure

```text
outpass/
├── backend/                 # Fastify TypeScript API, Prisma schema & migrations, tests
├── frontend/                # React 19 + Vite + Tailwind CSS SPA
├── package.json             # Workspace scripts
├── .env.example             # Environment variable template (never commit .env)
├── .gitignore               # Ignores node_modules, dist, .env, *.db, uploads/, storage/
└── *.md                     # 10 Required Project Documents (Section 14)
```

---

## Project Documentation Index

1. [README.md](./README.md) — Project overview, stack, structure, and setup guide
2. [PROJECT_REQUIREMENTS.md](./PROJECT_REQUIREMENTS.md) — Roles, portals, functional/non-functional rules, and state machine
3. [SYSTEM_ARCHITECTURE.md](./SYSTEM_ARCHITECTURE.md) — Shared backend/DB architecture, request flows, and concurrency design
4. [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) — Complete 11 core entities + `system_settings`, ER diagram, constraints, and indexes
5. [API_DOCUMENTATION.md](./API_DOCUMENTATION.md) — Complete `/api/v1` REST API contract, payloads, status codes, and rate limits
6. [ROLE_PERMISSIONS.md](./ROLE_PERMISSIONS.md) — RBAC matrix across Student, Watchman, HOD, and Admin
7. [SECURITY_NOTES.md](./SECURITY_NOTES.md) — Threat model, Argon2id, HTTP-only sessions, upload magic-bytes, QR & gate safety
8. [TESTING_REPORT.md](./TESTING_REPORT.md) — Verification matrix, Phase 1–2 audit log, and Phase 3+ test plan
9. [PENDING_DECISIONS.md](./PENDING_DECISIONS.md) — Confirmed decisions (A1–A5) and remaining configurable defaults
10. [IMPLEMENTATION_PROGRESS.md](./IMPLEMENTATION_PROGRESS.md) — Phased implementation tracker (Phases 1–11)

---

## Local Development Setup (Phase 3 Baseline)

> **Prerequisites verified on host:** Node.js `v24.22.0`, npm `11.19.1`, SQLite `3.53.2`, Git `2.56.0`.

1. Copy `.env.example` to `.env` and configure backend secrets (`SESSION_SECRET`, `PASS_MASTER_KEY`, `DATABASE_URL`, and a unique `SEED_ADMIN_PASSWORD` before seeding).
2. Backend setup:
   ```bash
   cd backend
   npm install
   npx prisma migrate dev
   npx prisma generate
   npx tsx prisma/seed.ts
   npm run dev
   ```
3. Frontend setup:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
4. Verify API health: `GET http://localhost:3001/api/v1/health`

## Vercel Services

The root `vercel.json` routes `/api/*` requests to the Fastify backend and all remaining paths to the Vite frontend. The frontend calls the backend through same-origin `/api/v1/...` URLs, so no service binding is required.

The current SQLite database and filesystem upload storage are local and are not durable across Vercel Function instances. Migrate to a managed persistent database and object storage before using this deployment for production data.
