# REST API Documentation (`/api/v1`)

**Base URL:** `/api/v1`  
**Transport:** JSON & `multipart/form-data`; HTTP-only, `Secure`, `SameSite=Lax` signed session cookies (`STUDENT` vs `STAFF` isolated domains).  
**Timestamps:** ISO-8601 UTC.  
**Standard Error Envelope:**
```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable error description",
    "details": [],
    "request_id": "req_..."
  }
}
```

---

## 1. System Health

| Method & Path | Auth | Purpose | Response |
|---|---|---|---|
| `GET /api/v1/health` | Public | Verifies API uptime & Prisma SQLite/PostgreSQL connectivity | `200 OK`: `{ status: "ok", database: "connected", timestamp }` |

---

## 2. Student Authentication & Profile Endpoints (`/api/v1/student/*`)

| Method & Path | Auth / Rate Limit | Request / Validation | Response & Status Codes |
|---|---|---|---|
| `GET /api/v1/student/branches` | Public or `STUDENT` (`60/min/IP`) | Active branches with read-only `resolved_hod` (`{ id, code, name, resolved_hod, is_selectable }`) | `200 OK` |
| `POST /api/v1/student/auth/signup` | Public (`5 / 15 min / IP`) | `email` (required, unique lowercase, **no email OTP**), `password` (`>= 10` chars), `full_name` (req), `father_name` (req), `branch_id` (req), `academic_year` (req), `roll_number` (opt), `mobile_number` (opt), `profile_photo` (**optional at signup**, `image/jpeg\|png\|webp <= 5 MB`). **NO `student_id` field.** | `201 Created`: sets HTTP-only cookie; returns `{ student: { id, login_code, email, is_active }, profile, notice }`. `409` duplicate email or `(branch_id, academic_year, roll_number)`. `413`/`415` photo errors. |
| `POST /api/v1/student/auth/login` | Public (`5 failed / 15 min / IP+login_code`) | `{ login_code, password }` (`login_code` normalized uppercase) | `200 OK`: sets HTTP-only cookie; returns `{ student, profile, resolved_hod }`. `401` generic error. `403` inactive. |
| `POST /api/v1/student/auth/logout` | `STUDENT` (`30/min`) | None | `200 OK`: clears cookie, writes `audit_logs` |
| `GET /api/v1/student/auth/me` | `STUDENT` (`60/min`) | Cookie + `token_version` + `is_active` | `200 OK`: `{ student, profile, resolved_hod }` |
| `POST /api/v1/student/auth/change-password` | `STUDENT` (`5 / 15 min`) | `{ current_password, new_password }` (`>= 10` chars) | `200 OK`: increments `token_version`, re-issues cookie |
| `GET /api/v1/student/profile` | `STUDENT` (`60/min`) | None | `200 OK`: `{ profile, resolved_hod }` |
| `PATCH /api/v1/student/profile` | `STUDENT` (`20/min`) | `{ full_name?, father_name?, roll_number?, branch_id?, academic_year?, mobile_number? }` | `200 OK`: updates `student_profiles` only (past application snapshots remain immutable) |
| `POST /api/v1/student/profile/photo` | `STUDENT` (`10 / 15 min`) | `multipart/form-data` (`photo`: `image/jpeg\|png\|webp`, `<= 5 MB`, magic-byte verified); generates **new UUID `profile_photo_key`** | `200 OK`: `{ profile_photo_url, profile_photo_mime, profile_photo_size }` |
| `GET /api/v1/student/profile/photo` | `STUDENT` (`60/min`) | Own `profile_photo_key` | `200 OK` image stream (`X-Content-Type-Options: nosniff`); `404` |

> **Recovery Rule:** Student forgot-password / lost `login_code` is handled via **Admin-assisted recovery** (`/student/forgot-password` directs students to Admin Student Directory support; no email/phone OTP or social login).

---

## 3. Authenticated Student Outpass Endpoints (`/api/v1/student/*`, Role: `STUDENT`)

All endpoints enforce `WHERE outpass_applications.student_user_id = req.student.id`.

| Method & Path | Purpose / Rate Limit | Validation & Side Effects | Response & Status Codes |
|---|---|---|---|
| `GET /api/v1/student/dashboard/summary` | Dashboard KPIs & recent list (`60/min`) | Scoped to `req.student.id` | `200 OK`: `{ student, profile, resolved_hod, counts_by_status, recent_applications[], unread_notifications_count }` |
| `POST /api/v1/student/applications` | Submit outpass (`10 / 15 min`) | Requires `student_profiles.profile_photo_key != null` (`422 PROFILE_PHOTO_REQUIRED`) and active `branch_hod_mapping` (`422 BRANCH_HOD_UNASSIGNED`). Ignores client-supplied HOD fields. Validates `outpass_type` (`TEMPORARY \| FULL_DAY`), `departure_at`, `expected_return_at > departure_at`, `reason` (`5..1000`), optional `destination`, optional `attachment` (`pdf\|jpg\|png <= 5 MB`). Snapshots profile onto `outpass_applications`. | `201 Created`: `{ application }`; creates `IN_APP` notification for `assigned_hod_id` + `audit_logs` |
| `GET /api/v1/student/applications` | List own applications | Query: `status`, `outpass_type`, `search`, `page`, `limit` | `200 OK`: `{ items[], pagination }` |
| `GET /api/v1/student/applications/:id` | Own application detail | Ownership check | `200 OK`: `{ application, attachments[], qr_pass_available, gate_logs[] }`; `403`/`404` |
| `POST /api/v1/student/applications/:id/attachments` | Attach handwritten doc while `PENDING` | `multipart/form-data` (`pdf\|jpg\|png <= 5 MB`) | `201 Created`: `{ attachment }`; `409` if `status != PENDING` |
| `GET /api/v1/student/applications/:id/attachments/:attachmentId` | Download own attachment | Ownership check | `200 OK` binary stream (`Content-Disposition: attachment`, `X-Content-Type-Options: nosniff`) |
| `GET /api/v1/student/applications/:id/snapshot-photo` | View own snapshot photo | Ownership check | `200 OK` image stream |
| `GET /api/v1/student/applications/:id/pass` | View Digital Pass & opaque `qr_token` | Only when `status` in `APPROVED \| EXITED \| RETURNED` | `200 OK`: `{ pass: { id, reference_number, application_status, pass_status, pass_code, qr_token, snapshot_*, branch, assigned_hod_name, valid_from, valid_until, exited_at, returned_at } }`; `409 PASS_NOT_ISSUED` |
| `GET /api/v1/student/notifications` | List notifications | `unread_only`, `page`, `limit` | `200 OK`: `{ items[], unread_count, pagination }` |
| `PATCH /api/v1/student/notifications/:id/read` | Mark read | Own notification | `200 OK` |
| `POST /api/v1/student/notifications/read-all` | Mark all read | Own notifications | `200 OK`: `{ updated_count }` |

---

## 4. Staff Authentication Endpoints (`ADMIN`, `HOD`, `WATCHMAN`)

| Method & Path | Auth / Rate Limit | Request | Response & Status Codes |
|---|---|---|---|
| `POST /api/v1/auth/login` | Public (`5 failed / 15 min / IP+email`) | `{ email, password }` | `200 OK`: sets HTTP-only cookie; `{ user: { id, full_name, email, role, phone_number, is_active, assigned_branch } }`; `401`/`403` |
| `POST /api/v1/auth/logout` | Staff (`30/min`) | None | `200 OK`: clears cookie + `audit_logs` |
| `GET /api/v1/auth/me` | Staff (`60/min`) | Cookie + `token_version` | `200 OK`: `{ user }` |
| `POST /api/v1/auth/change-password` | Staff (`5 / 15 min`) | `{ current_password, new_password }` (`>= 10` chars) | `200 OK`: increments `token_version`, re-issues cookie, writes `audit_logs` |

---

## 5. Admin Endpoints (Strict `ADMIN` Role)

- `GET /api/v1/admin/dashboard/summary` — Cross-branch KPIs (`counts_by_status`, branches, unassigned branches, staff/student counts, recent applications & gate logs).
- `GET/POST /api/v1/admin/staff`, `GET/PATCH /api/v1/admin/staff/:id` (blocks self-deactivation `409 SELF_DEACTIVATION_BLOCKED` & last active Admin `409 LAST_ADMIN_PROTECTED`), `POST /api/v1/admin/staff/:id/reset-password` — Staff account CRUD & password reset.
- `GET /api/v1/admin/students`, `PATCH /api/v1/admin/students/:id` (`is_active`, `token_version++`), `POST /api/v1/admin/students/:id/reset-password` (Body: `{ new_password }` `>= 10` chars; Argon2id hashed, `token_version++`, logs `ADMIN_STUDENT_PASSWORD_RESET`; returns `200 OK: { student: { id, login_code }, message }`) — Student Directory oversight & Admin-assisted recovery.
- `GET/POST /api/v1/admin/branches`, `PATCH /api/v1/admin/branches/:id` — Branch CRUD.
- `GET/POST /api/v1/admin/branch-hod-mappings` (`409 HOD_ALREADY_ASSIGNED` if HOD holds an active mapping on another branch), `PATCH /api/v1/admin/branch-hod-mappings/:id/deactivate` — Strict 1:1 active Branch–HOD assignment (transactional deactivation of prior active branch mapping, preserves historical application snapshots).
- `GET /api/v1/admin/applications`, `GET /api/v1/admin/applications/:id`, `.../attachments/:attachmentId`, `.../snapshot-photo` — Read-only cross-branch oversight.
- `GET /api/v1/admin/gate-logs` — Cross-branch gate logs.
- `GET /api/v1/admin/notifications`, `PATCH .../read`, `POST .../read-all`.
- `GET /api/v1/admin/audit-logs` — Filterable immutable audit trail.
- `GET/PATCH /api/v1/admin/settings` — Configurable `system_settings` (college name, timezone, college hours, pass grace window, academic year).

---

## 6. HOD Endpoints (Strict `HOD` Role + Active Branch Isolation)

Every route resolves `active_branch_id` from `branch_hod_mapping WHERE hod_user_id = req.staff.id AND is_active = TRUE`. Cross-branch access returns `403 Forbidden` and logs `CROSS_BRANCH_ACCESS_DENIED`.

| Method & Path | Purpose | Validation & Transaction Rules | Response |
|---|---|---|---|
| `GET /api/v1/hod/dashboard/summary` | Branch KPIs & pending preview | Scoped to active branch | `200 OK` |
| `GET /api/v1/hod/applications` | Branch applications (incl. GSAP Swipe feed) | Filterable by `status`, `outpass_type`, `search`, dates | `200 OK`: `{ items[], pagination }` |
| `GET /api/v1/hod/applications/:id` | Branch application detail | Branch-scoped | `200 OK`; `403` cross-branch |
| `GET /api/v1/hod/applications/:id/snapshot-photo` | Authorized snapshot photo for Swipe card & detail | Branch-scoped | `200 OK` image stream |
| `GET /api/v1/hod/applications/:id/attachments/:attachmentId` | Download handwritten attachment | Branch-scoped | `200 OK` binary stream |
| `POST /api/v1/hod/applications/:id/approve` | Approve `PENDING` & issue `qr_passes` | Body `{ remarks? }` (saved in `audit_logs.metadata`). Atomic lock (`WHERE status = 'PENDING'`). | `200 OK`: `{ application, qr_pass }`; `403`/`409` |
| `POST /api/v1/hod/applications/:id/reject` | Reject `PENDING` application | Body `{ rejection_reason }` (**MANDATORY `>= 5` chars**). Never creates `qr_passes`. | `200 OK`: `{ application }`; `400`/`403`/`409` |
| `GET /api/v1/hod/gate-activity` | Branch-scoped `gate_logs` | Branch-scoped | `200 OK` |
| `GET /api/v1/hod/notifications`, `PATCH .../read`, `POST .../read-all` | HOD notifications | Own notifications | `200 OK` |

---

## 7. Watchman Endpoints (Strict `WATCHMAN` Role — Zero Approve/Reject)

| Method & Path | Purpose | Validation & Concurrency | Response |
|---|---|---|---|
| `GET /api/v1/watchman/dashboard/summary` | Gate KPIs & recent logs | `WATCHMAN` only | `200 OK` |
| `POST /api/v1/watchman/passes/verify` | Read-only QR / `pass_code` verify (`60/min`) | `{ qr_token?, pass_code?, verification_method }` (`QR_SCAN \| MANUAL_PASS_CODE`). Hides private `reason` & mobile by default. | `200 OK`: `{ verification: { valid, verification_code, allowed_action, message }, pass }` |
| `GET /api/v1/watchman/passes/:passId/student-photo` | Authorized gate visual check photo | Serves `snapshot_profile_photo_key` | `200 OK` image stream |
| `POST /api/v1/watchman/passes/:passId/exit` | Atomic Exit (`APPROVED -> EXITED`) | Locks pass & app, validates `ACTIVE`/`APPROVED` & validity window, inserts `gate_logs` (`UNIQUE(pass_id, 'EXITED')`). | `200 OK`; `409` `ALREADY_EXITED`; `422` `PASS_EXPIRED` |
| `POST /api/v1/watchman/passes/:passId/return` | Atomic Return (`EXITED -> RETURNED`) | Locks pass & app, validates `EXITED`, inserts `gate_logs` (`UNIQUE(pass_id, 'RETURNED')`). | `200 OK`; `409` `NOT_YET_EXITED` / `ALREADY_RETURNED` |
| `GET /api/v1/watchman/gate-logs` | Exit, Return & Gate History records | Query: `action_type`, `only_outside`, dates, `search` | `200 OK`: `{ items[], pagination }` |
