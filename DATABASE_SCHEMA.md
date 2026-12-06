# Database Schema & Entity-Relationship Specification

**Engine:** Prisma ORM (`backend/prisma/schema.prisma`)  
**Local Dev DB:** SQLite (`backend/prisma/dev.db`, SQLite `3.53+`)  
**Production Compatibility:** PostgreSQL 16-compatible relational design (all `UUID`, `TIMESTAMPTZ`, `CHECK`, and partial unique indexes preserved across migrations).

---

## 1. Entity Inventory (11 Core Entities + `system_settings`)

1. `student_users` — Student authentication credentials (`login_code`, normalized `email`, Argon2id `password_hash`, `token_version`). **Zero `student_id` field.**
2. `student_profiles` — Personal profile details (`full_name`, `father_name`, optional `roll_number`, `branch_id`, `academic_year`, optional `mobile_number`, `profile_photo_*`). **Zero duplicated auth credentials.**
3. `staff_users` — Authenticated staff (`ADMIN`, `HOD`, `WATCHMAN`).
4. `branches` — Academic branches/departments managed by Admin.
5. `branch_hod_mapping` — Admin-managed Branch $\leftrightarrow$ HOD assignments with **strict 1:1 active uniqueness** (`uq_branch_hod_active_branch` & `uq_branch_hod_active_user`) plus historical audit trail.
6. `outpass_applications` — Outpass requests with `student_user_id`, **immutable `snapshot_*` fields**, snapshot `hod_mapping_id` / `assigned_hod_id`, `outpass_type` (`TEMPORARY` | `FULL_DAY`), and 5-state `status`.
7. `application_attachments` — Optional handwritten documents (`.pdf`, `.jpg`, `.jpeg`, `.png`, `<= 5 MB`).
8. `qr_passes` — Issued **only** on `APPROVED`; holds `pass_code`, `token_salt`, `SHA-256` `token_hash`, `pass_status`, validity window, exit/return/revoke timestamps.
9. `gate_logs` — Immutable Watchman exit/return ledger protected by `UNIQUE (pass_id, action_type)`.
10. `notifications` — `IN_APP` alerts for staff (`recipient_staff_id`) or students (`recipient_student_id`).
11. `audit_logs` — Append-only security & compliance log across all actor types (`ADMIN`, `HOD`, `WATCHMAN`, `STUDENT`, `SYSTEM`).
12. `system_settings` — Key/singleton institutional configuration (college name, `Asia/Kolkata` timezone, `09:00–17:00` college hours, pass grace window, academic year).

---

## 2. Entity-Relationship Diagram

```mermaid
erDiagram
    student_users ||--|| student_profiles : "1:1 personal profile (no creds in profile)"
    branches ||--o{ student_profiles : "student branch"
    student_users ||--o{ outpass_applications : "submits own applications"

    branches ||--o{ branch_hod_mapping : "active & historical HOD mappings"
    staff_users ||--o{ branch_hod_mapping : "assigned as HOD (1:1 active)"
    staff_users ||--o{ branch_hod_mapping : "assigned_by Admin"

    branches ||--o{ outpass_applications : "branch at submission"
    branch_hod_mapping ||--o{ outpass_applications : "snapshot mapping"
    staff_users ||--o{ outpass_applications : "assigned_hod snapshot"
    staff_users ||--o{ outpass_applications : "reviewed_by HOD"

    outpass_applications ||--o{ application_attachments : "optional handwritten files"
    outpass_applications ||--o| qr_passes : "1:0..1 generated ONLY on APPROVED"
    staff_users ||--o{ qr_passes : "issued_by HOD"

    qr_passes ||--o{ gate_logs : "UNIQUE (pass_id, action_type)"
    outpass_applications ||--o{ gate_logs : "application gate history"
    staff_users ||--o{ gate_logs : "watchman_id"

    staff_users ||--o{ notifications : "recipient_staff_id"
    student_users ||--o{ notifications : "recipient_student_id"
    outpass_applications ||--o{ notifications : "related application"
```

---

## 3. Table Definitions & Constraints

### 3.1 `student_users`
| Column | Type | Nullable | Constraints / Notes |
|---|---|---|---|
| `id` | `UUID / TEXT` | `NOT NULL` | `PRIMARY KEY` |
| `login_code` | `VARCHAR(32)` | `NOT NULL` | `UNIQUE`, system-generated Crockford Base32 (`STU-YYYY-XXXXXX`) |
| `email` | `VARCHAR(255)` | `NOT NULL` | `UNIQUE` (`uq_student_users_email`), normalized lowercase at registration; **no email OTP at signup** |
| `password_hash` | `VARCHAR(255)` | `NOT NULL` | Argon2id PHC string (confirmed in A1) |
| `is_active` | `BOOLEAN` | `NOT NULL` | Default `TRUE` |
| `token_version` | `INTEGER` | `NOT NULL` | Default `1` (incremented on password change, reset, deactivation) |
| `password_reset_token_hash` | `CHAR(64)` | `NULL` | SHA-256 hash for Admin-assisted reset token |
| `password_reset_expires_at` | `DATETIME` | `NULL` | Short expiry |
| `last_login_at` | `DATETIME` | `NULL` | — |
| `created_at`, `updated_at` | `DATETIME` | `NOT NULL` | — |

### 3.2 `student_profiles`
| Column | Type | Nullable | Constraints / Notes |
|---|---|---|---|
| `id` | `UUID / TEXT` | `NOT NULL` | `PRIMARY KEY` |
| `student_user_id` | `UUID / TEXT` | `NOT NULL` | `UNIQUE`, `FK -> student_users(id) ON DELETE CASCADE` |
| `full_name` | `VARCHAR(120)` | `NOT NULL` | Required |
| `father_name` | `VARCHAR(120)` | `NOT NULL` | Required |
| `roll_number` | `VARCHAR(40)` | `NULL` | **Optional**; partial unique index `uq_student_profiles_roll_branch_year` on `(branch_id, academic_year, lower(roll_number)) WHERE roll_number IS NOT NULL` |
| `branch_id` | `UUID / TEXT` | `NOT NULL` | `FK -> branches(id) ON DELETE RESTRICT` |
| `academic_year` | `VARCHAR(30)` | `NOT NULL` | Required |
| `mobile_number` | `VARCHAR(20)` | `NULL` | **Optional** |
| `profile_photo_key` | `VARCHAR(255)` | `NULL` | `UNIQUE`; optional at signup, **required before outpass submission**. Updating photo creates a brand-new UUID key (never overwrites referenced snapshots). |
| `profile_photo_mime` | `VARCHAR(50)` | `NULL` | `image/jpeg`, `image/png`, `image/webp` |
| `profile_photo_size` | `INTEGER` | `NULL` | `1..5242880` bytes (5 MB max) |
| `profile_photo_checksum` | `CHAR(64)` | `NULL` | SHA-256 hex digest |
| `created_at`, `updated_at` | `DATETIME` | `NOT NULL` | — |

> **Strict Guardrail:** **No `student_id` column** and **no duplicated auth credentials** exist in `student_profiles`.

### 3.3 `staff_users`
| Column | Type | Nullable | Constraints / Notes |
|---|---|---|---|
| `id` | `UUID / TEXT` | `NOT NULL` | `PRIMARY KEY` |
| `full_name` | `VARCHAR(120)` | `NOT NULL` | — |
| `email` | `VARCHAR(255)` | `NOT NULL` | `UNIQUE`, lowercase |
| `password_hash` | `VARCHAR(255)` | `NOT NULL` | Argon2id PHC string |
| `role` | `VARCHAR(20)` | `NOT NULL` | `CHECK (role IN ('ADMIN', 'HOD', 'WATCHMAN'))` |
| `phone_number` | `VARCHAR(20)` | `NULL` | Optional |
| `is_active` | `BOOLEAN` | `NOT NULL` | Default `TRUE` |
| `token_version` | `INTEGER` | `NOT NULL` | Default `1` |
| `last_login_at`, `created_at`, `updated_at` | `DATETIME` | — | — |

### 3.4 `branches` & `branch_hod_mapping`
- **`branches`:** `id` (PK), `code` (`UNIQUE`), `name` (`UNIQUE`), `is_active` (default `TRUE`), `created_at`, `updated_at`.
- **`branch_hod_mapping`:** `id` (PK), `branch_id` (FK -> `branches`), `hod_user_id` (FK -> `staff_users`), `is_active` (`BOOLEAN`), `assigned_by_id` (FK -> `staff_users`), `assigned_at`, `unassigned_at` (`NULL` iff `is_active`), `created_at`.
  - **Strict 1:1 Active Indexes (Confirmed A5):**
    - `uq_branch_hod_active_branch`: `UNIQUE (branch_id) WHERE is_active = 1`
    - `uq_branch_hod_active_user`: `UNIQUE (hod_user_id) WHERE is_active = 1`

### 3.5 `outpass_applications`
| Column | Type | Nullable | Constraints / Notes |
|---|---|---|---|
| `id` | `UUID / TEXT` | `NOT NULL` | `PRIMARY KEY` |
| `reference_number` | `VARCHAR(32)` | `NOT NULL` | `UNIQUE` (`OP-YYYY-XXXXXX`) |
| `student_user_id` | `UUID / TEXT` | `NOT NULL` | `FK -> student_users(id) ON DELETE RESTRICT` |
| `snapshot_student_name` | `VARCHAR(120)` | `NOT NULL` | Immutable snapshot at submit |
| `snapshot_father_name` | `VARCHAR(120)` | `NOT NULL` | Immutable snapshot at submit |
| `snapshot_roll_number` | `VARCHAR(40)` | `NULL` | Immutable snapshot at submit |
| `snapshot_academic_year` | `VARCHAR(30)` | `NOT NULL` | Immutable snapshot at submit |
| `snapshot_mobile_number` | `VARCHAR(20)` | `NULL` | Immutable snapshot at submit |
| `snapshot_profile_photo_key` | `VARCHAR(255)` | `NULL` | Immutable snapshot photo UUID key at submit |
| `branch_id` | `UUID / TEXT` | `NOT NULL` | `FK -> branches(id)` |
| `hod_mapping_id` | `UUID / TEXT` | `NOT NULL` | `FK -> branch_hod_mapping(id)` (snapshot) |
| `assigned_hod_id` | `UUID / TEXT` | `NOT NULL` | `FK -> staff_users(id)` (snapshot) |
| `reviewed_by_id` | `UUID / TEXT` | `NULL` | `FK -> staff_users(id)` |
| `outpass_type` | `VARCHAR(20)` | `NOT NULL` | `CHECK (outpass_type IN ('TEMPORARY', 'FULL_DAY'))` |
| `reason` | `TEXT` | `NOT NULL` | `>= 5` chars |
| `destination` | `VARCHAR(200)` | `NULL` | Optional |
| `departure_at` | `DATETIME` | `NOT NULL` | — |
| `expected_return_at` | `DATETIME` | `NOT NULL` | `> departure_at` (`FULL_DAY` allows overnight/multi-day) |
| `actual_exit_at`, `actual_return_at` | `DATETIME` | `NULL` | Set atomically on Watchman actions |
| `status` | `VARCHAR(20)` | `NOT NULL` | `PENDING`, `APPROVED`, `REJECTED`, `EXITED`, `RETURNED` |
| `rejection_reason` | `TEXT` | `NULL` | Mandatory (`>= 5` chars) when `REJECTED` |
| `reviewed_at`, `created_at`, `updated_at` | `DATETIME` | — | — |
- **Indexes:** `(student_user_id, created_at DESC)`, `(branch_id, status, created_at DESC)`, `(branch_id, status, departure_at)`, `(status, created_at DESC)`, `(reviewed_by_id)`.

### 3.6 `application_attachments`, `qr_passes`, `gate_logs`
- **`application_attachments`:** `id` (PK), `application_id` (FK -> `outpass_applications`), `original_filename`, `storage_key` (`UNIQUE`), `mime_type` (`application/pdf`, `image/jpeg`, `image/png`), `size_bytes` (`1..5242880`), `sha256_checksum`, `uploaded_at`.
- **`qr_passes`:** `id` (PK), `application_id` (`UNIQUE` FK -> `outpass_applications`), `pass_code` (`UNIQUE`), `token_salt` (`CHAR(32)`), `token_hash` (`CHAR(64) UNIQUE`), `pass_status` (`ACTIVE`, `EXITED`, `RETURNED`, `EXPIRED`, `REVOKED`), `issued_by_id` (FK -> `staff_users`), `issued_at`, `valid_from`, `valid_until`, `exited_at`, `returned_at`, `revoked_at`.
- **`gate_logs`:** `id` (PK), `pass_id` (FK -> `qr_passes`), `application_id` (FK -> `outpass_applications`), `watchman_id` (FK -> `staff_users`), `action_type` (`EXITED` | `RETURNED`), `verification_method` (`QR_SCAN` | `MANUAL_PASS_CODE`), `gate_name`, `remarks`, `recorded_at`.
  - **Concurrency Constraint:** `uq_gate_logs_pass_action`: `UNIQUE (pass_id, action_type)`.

### 3.7 `notifications`, `audit_logs`, `system_settings`
- **`notifications`:** `id` (PK), `recipient_staff_id` (NULL FK), `recipient_student_id` (NULL FK), `application_id` (NULL FK), `channel` (`IN_APP`, `SMS`, `WHATSAPP`, `EMAIL`), `event_type`, `title`, `message`, `delivery_status` (`PENDING`, `SENT`, `FAILED`, `SKIPPED`), `is_read`, `read_at`, `created_at`.
- **`audit_logs`:** `id` (PK), `actor_type` (`ADMIN`, `HOD`, `WATCHMAN`, `STUDENT`, `SYSTEM`), `actor_id` (NULL UUID), `action`, `entity_type`, `entity_id`, `metadata` (JSON), `ip_address`, `user_agent`, `created_at`.
- **`system_settings`:** Institutional configuration key/row storing `college_name`, `timezone` (default `Asia/Kolkata`), `college_hours_start` (`09:00`), `college_hours_end` (`17:00`), `pass_grace_minutes` (default `30`), `current_academic_year` (`2026-2027`).
