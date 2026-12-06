# System Architecture

**System:** Web-Based College Outpass Management System  
**Pattern:** Shared Modular Monolith Backend + Central Relational Database serving Student & Staff Portals

---

## 1. High-Level Architecture

Both the **Student Portal** (`/`, `/student/*`) and the **Staff Management Portal** (`/staff/*`) communicate with **one shared Fastify REST API (`/api/v1/*`)** backed by **one central Prisma relational database** and **one private local/object file store outside webroot**. There is no duplicate backend and no duplicate database.

```mermaid
flowchart TB
    subgraph Clients["Single React 19 + Vite SPA (Two Isolated Portal Surfaces)"]
        PUB["Public Entry & Student Portal<br/>(/, /student/signup, /student/login, /student/*)<br/>AuthSplitShell + StudentPortalLayout"]
        ADM["Admin Portal (/staff/admin/*)"]
        HOD["HOD Portal (/staff/hod/*)<br/>GSAP SwipeReviewDeck + Table"]
        WAT["Watchman Portal (/staff/watchman/*)<br/>Mobile-First QR Scanner"]
    end

    subgraph Backend["Shared Backend API (Node.js 24 + TypeScript + Fastify)"]
        EDGE["Edge Security<br/>Helmet Headers, CORS, Rate Limiter, Zod Validation"]
        SAUTH["Student Auth Module<br/>Email + Argon2id Password + CSPRNG login_code<br/>HTTP-Only Cookie (actor=STUDENT)"]
        FAUTH["Staff Auth Module<br/>Email + Argon2id Password<br/>HTTP-Only Cookie (actor=STAFF)"]
        RBAC["RBAC & Scope Guard<br/>Student Ownership | Admin | HOD 1:1 Branch Scope | Watchman Gate-Only"]
        WORK["Domain Engines<br/>HOD Auto-Resolver, Immutable Snapshotter, QR HMAC Issuer, Atomic Gate Processor"]
        NOTIF["In-App Notification & Append-Only Audit Services"]
    end

    subgraph Storage["Persistence Layer"]
        DB[("Central Relational DB<br/>Prisma ORM (SQLite dev.db / PostgreSQL-compatible)<br/>11 Core Entities + system_settings")]
        FS["Private File Storage (Outside Webroot)<br/>UUID storage_key: Profile Photos & Optional Attachments"]
    end

    PUB --> EDGE
    ADM --> EDGE
    HOD --> EDGE
    WAT --> EDGE

    EDGE --> SAUTH
    EDGE --> FAUTH
    EDGE --> RBAC

    SAUTH --> DB
    FAUTH --> DB
    RBAC --> WORK
    WORK --> NOTIF
    WORK --> DB
    WORK --> FS
    NOTIF --> DB
```

---

## 2. Backend Module & Layer Responsibilities

1. **Configuration & Env (`backend/src/config/env.ts`):** Validates required runtime secrets (`SESSION_SECRET`, `PASS_MASTER_KEY`, `DATABASE_URL`, upload directory, CORS origin) on startup via `zod`. Fails fast if secrets are missing.
2. **Prisma Data Layer (`backend/src/db/prisma.ts`):** Manages database connectivity, interactive `$transaction` blocks, and atomic state guards.
3. **Authentication & Session Isolation:**
   - Separate HTTP-only, `Secure`, `SameSite=Lax` signed cookie validation for `STUDENT` (`student_users`) vs `STAFF` (`staff_users`).
   - Every authenticated request checks `is_active = TRUE` and `token_version` in the database so password resets or deactivations immediately revoke active sessions.
4. **Domain Workflows & Concurrency Controls:**
   - **Registration:** Normalizes email lowercase, enforces unique `email` (no email OTP at signup), hashes password with Argon2id, generates CSPRNG Crockford Base32 `login_code` (`STU-YYYY-XXXXXX`), inserts `student_users` + `student_profiles` atomically.
   - **Outpass Submission:** Requires authenticated `STUDENT` with a non-null `profile_photo_key` (`422 PROFILE_PHOTO_REQUIRED` otherwise). Resolves active `branch_hod_mapping` from `student_profiles.branch_id`, copies immutable `snapshot_*` fields onto `outpass_applications`, and creates an `IN_APP` notification for `assigned_hod_id`.
   - **HOD Review (GSAP Swipe / Button Parity):** Frontend GSAP `SwipeReviewDeck` confirms intent and locks UI during request; backend executes atomic conditional update (`WHERE id = $id AND branch_id = $hod_branch_id AND status = 'PENDING'`) so duplicate/simultaneous approvals or rejections return `409 Conflict`. Approval atomically generates `qr_passes` (`token_salt` + `token_hash` + `pass_code`).
   - **Online-Only Watchman Gate Processing:**
     - `POST /api/v1/watchman/passes/verify` is read-only and returns pass status, allowed action (`CONFIRM_EXIT`, `CONFIRM_RETURN`, or `null`), and authorized `student-photo` URL.
     - `POST /api/v1/watchman/passes/:passId/exit` and `/return` run inside a single DB transaction (`BEGIN IMMEDIATE` / `FOR UPDATE`), check prior status (`APPROVED` -> `EXITED`; `EXITED` -> `RETURNED`), update both `outpass_applications` and `qr_passes`, and insert `gate_logs` protected by `UNIQUE (pass_id, action_type)`.

---

## 3. Frontend Architecture (`frontend/src/`)

- **Design System (`styles/tokens.css`):** Institutional Navy (`#0F2942`), Primary (`#1E3A8A`), Canvas (`#F8FAFC`), White Cards (`#FFFFFF`), `Inter` + `JetBrains Mono`, zero horizontal overflow.
- **Layouts:**
  - `AuthSplitShell`: Approach 1 Asymmetric Institutional Split-Screen for Student Login/Signup, collapsing to a compact top banner below `1024px`.
  - `StudentPortalLayout`: Top navbar, unread notification bell, mobile bottom nav (`< 768px`).
  - `StaffPortalLayout`: Role-filtered collapsible sidebar (`>= 1024px`), drawer (`< 1024px`), top-bar user menu with Change Password modal for all staff roles, and `MobileBottomNav` for Watchman.
- **API Integration:** Vite proxies `/api` to `http://localhost:3001` in development; cookies are sent with `credentials: 'include'`. Zero secrets in `VITE_*` variables.
