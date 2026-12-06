# Decisions & Pending Configuration Register

**Last Updated:** Phase 3 Initialization  
**Summary:** Core architectural and product decisions **#1–#5, #7, #10, and #12** have been **CONFIRMED** by the user (A1–A5). Operational defaults (**#6, #8, #9, #11, #13, #14**) remain documented with safe configurable defaults in `system_settings` and are cleanly flagged for final sign-off if campus policy changes.

---

## 1. Confirmed User Decisions (Authoritative — A1–A5)

| # | Decision Topic | Confirmed Policy | Enforcement Summary |
|---|---|---|---|
| **#1** | **`FULL_DAY` vs `TEMPORARY` Outpass Definition** | **CONFIRMED (A4):** `TEMPORARY` = student expects to return during regular college hours (`09:00–17:00` configurable). `FULL_DAY` = student will not return during regular college hours and **allows overnight / multi-day return** (`expected_return_at > departure_at`). | Enforced in `outpass_applications.outpass_type` (`TEMPORARY \| FULL_DAY`), validation DTOs, and `system_settings` college hours. |
| **#2** | **Student Registration Email, Password Creation, `login_code` & Recovery** | **CONFIRMED (A1 & A5):**<br>• Registration asks for unique lowercase **`email`** (**NO email OTP/verification at registration**).<br>• **Password created at registration** (Argon2id, `>= 10` chars) and used at login alongside **system-generated unique `login_code`** (`STU-YYYY-XXXXXX`, Crockford Base32 excluding `0/O/1/I/L`).<br>• **Recovery:** **Admin-assisted student recovery** (Admin Student Directory `login_code` lookup + password reset).<br>• **Hard Prohibitions:** Zero manual `student_id` field, zero social/Google login, zero phone/email OTP. | Enforced in `student_users` (`email` UNIQUE NOT NULL, `login_code` UNIQUE NOT NULL, `password_hash` NOT NULL), `AuthSplitShell` Approach 1 Split-Screen, Post-Registration Receipt Card, and Admin Student Directory. |
| **#3** | **Student Profile Photo & Required Identity Fields** | **CONFIRMED (A2):**<br>• `profile_photo` (`image/jpeg`, `image/png`, `image/webp` `<= 5 MB`) is **OPTIONAL at signup**, **REQUIRED before submitting an outpass** (`422 PROFILE_PHOTO_REQUIRED` if missing).<br>• `full_name`, `father_name`, `branch_id`, `academic_year` are **required**; `roll_number` and `mobile_number` are **OPTIONAL**.<br>• **Zero manual `student_id` field.** | Enforced in `student_profiles` (`profile_photo_key` nullable) and `POST /api/v1/student/applications` precondition check. |
| **#4** | **Rejection Reason Policy** | **CONFIRMED (A4):** `rejection_reason` is **MANDATORY** (`>= 5` chars) whenever an HOD rejects an application (via GSAP swipe-left or Reject button). | Enforced in `POST /api/v1/hod/applications/:id/reject` Zod validation and Reject `ConfirmDialog`. |
| **#5** | **Notification Channels (MVP)** | **CONFIRMED (A5):** **In-App (`IN_APP`) notifications** enabled for Students, HODs, and Admins in MVP. External channels (`EMAIL`, `SMS`, `WHATSAPP`) remain adapter-ready and deferred. | Enforced in `notifications` table (`channel = 'IN_APP'`) and portal notification feeds. |
| **#7** | **Gate Verification Connectivity** | **CONFIRMED (A5):** **Online-only gate verification** (real-time server-side atomic checks; no offline token trust). | Enforced via `POST /api/v1/watchman/passes/verify`, `/exit`, `/return`. |
| **#10** | **Technology Stack** | **CONFIRMED (A3):** Node.js 24 + TypeScript + Fastify + Prisma ORM (`SQLite` local dev `backend/prisma/dev.db`, PostgreSQL-compatible schema) + React 19 + Vite + Tailwind CSS + `lucide-react` + `gsap` + `qrcode` + `html5-qrcode`. | Scaffolded across `backend/` and `frontend/`. |
| **#12** | **Branch–HOD Mapping Cardinality** | **CONFIRMED (A5):** **Strict 1:1 active HOD-to-branch mapping** (one branch has at most one active HOD; one HOD manages at most one active branch concurrently). | Enforced via partial unique indexes `uq_branch_hod_active_branch` and `uq_branch_hod_active_user`. |

---

## 2. Configurable Operational Defaults (Admin-Adjustable / Remaining Policy Hooks)

These items use safe institutional defaults stored in `system_settings` / backend policy and remain cleanly configurable without schema rewrites:

| # | Topic | Current Configurable Default | Open Operational Detail / Note |
|---|---|---|---|
| **#6** | **Pass Validity & Grace Window** | `valid_from = GREATEST(issued_at, departure_at - pass_grace_minutes)` (default `30` min); `valid_until = expected_return_at + pass_grace_minutes`. Block unused exit after `valid_until`; allow Watchman `RETURNED` confirmation for already-`EXITED` passes (flagged late). | Admin can tune `pass_grace_minutes` in `/staff/admin/settings`; confirm exact late-return alerting threshold if needed. |
| **#8** | **Exceptional Cancellation / Pass Revocation** | Strict 5 application statuses (`PENDING`, `APPROVED`, `REJECTED`, `EXITED`, `RETURNED`). `qr_passes.revoked_at` and `pass_status = 'REVOKED'` exist as structural hooks; Watchman supports `MANUAL_PASS_CODE` fallback when camera fails. | Confirm whether students may withdraw `PENDING` requests or Admins may revoke unused `APPROVED` passes in Phase 6+. |
| **#9** | **College Timezone & Academic Year** | All DB timestamps stored in UTC; display/cutoff timezone defaults to **`Asia/Kolkata`**, college hours **`09:00–17:00`**, academic year **`2026-2027`**. | Configurable by Admin in `system_settings` (`/staff/admin/settings`). |
| **#11** | **File Size Limit & Retention Policy** | Max upload size **`5 MB`** for profile photos (`image/jpeg`, `image/png`, `image/webp`) and optional attachments (`application/pdf`, `image/jpeg`, `image/png`). Old superseded photo keys preserved for snapshot integrity. | Confirm long-term archive/purge schedule (e.g., 180/365 days post-graduation) before production deployment. |
| **#13** | **Duplicate Application Throttling** | IP rate limit on signup (`5 / 15 min`), submission rate limit (`10 / 15 min`), `Idempotency-Key` support, and unique `(branch_id, academic_year, lower(roll_number))` when `roll_number` is given. | Confirm whether students should also be capped at 1 active (`PENDING`/`APPROVED`/`EXITED`) outpass at a time. |
| **#14** | **Watchman Gate Display Privacy Scope** | `POST /api/v1/watchman/passes/verify` shows `reference_number`, `snapshot_profile_photo_url`, `snapshot_student_name`, `snapshot_father_name`, `branch`, `snapshot_academic_year`, optional `snapshot_roll_number`, `outpass_type`, and validity window; **hides private `reason` and `snapshot_mobile_number`** by default. | Confirm if any gate policy requires displaying student mobile or destination to Watchmen. |
