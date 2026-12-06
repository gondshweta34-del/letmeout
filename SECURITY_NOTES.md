# Security & Integrity Notes

**Scope:** Threat Model, Authentication Hardening, Data Isolation, Cryptographic QR Integrity, File Upload Safety, and Auditability.

---

## 1. Authentication, Passwords & Session Security

- **Argon2id Password Hashing:** Applied uniformly to both `student_users.password_hash` and `staff_users.password_hash` (`argon2`: `memoryCost: 65536`, `timeCost: 3`, `parallelism: 1`). Minimum password length is `10` characters. Passwords are never stored in `student_profiles`, never returned in API responses, and never logged.
- **System-Generated Student Login ID (`login_code`):** Generated server-side via CSPRNG (`node:crypto`) using Crockford Base32 (`STU-YYYY-XXXXXX`, excluding `0/O/1/I/L`), preventing sequential ID enumeration.
- **Email & Duplicate Prevention (No Prohibited Auth Flows):** Registration collects a unique lowercase-normalized `email` (`uq_student_users_email`) with **zero email OTP/verification at registration**, **zero phone OTP**, **zero social/Google login**, and **zero manual `student_id` field**.
- **HTTP-Only Signed Session Cookies:** `HttpOnly`, `Secure` (in production HTTPS), `SameSite=Lax` cookies carrying actor domain (`STUDENT` | `STAFF`), `actor_id`, and `token_version`. Every request validates `is_active = TRUE` and `token_version` against the database so Admin deactivation or password reset revokes sessions immediately. Zero tokens in `localStorage`.
- **Non-Revealing Auth Errors:** Login failures return generic `401` messages without confirming whether a `login_code` or `email` exists or is deactivated.

---

## 2. Authorization, Ownership & Branch Isolation

- **Student Ownership (`WHERE student_user_id = req.student.id`):** Every `/api/v1/student/*` read/write/file/pass endpoint enforces strict ownership.
- **HOD Branch-Level Isolation:** Every `/api/v1/hod/*` endpoint resolves the HOD's active `branch_hod_mapping` (`1:1` unique per branch and per HOD) from `req.staff.id`, ignoring any client-supplied branch/HOD overrides. Unauthorized cross-branch access returns `403` and writes `CROSS_BRANCH_ACCESS_DENIED` to `audit_logs`.
- **Watchman Zero-Approval Boundary:** Watchman RBAC strictly allows only `verify`, `student-photo`, `exit`, `return`, and `gate-logs`. Approve/reject routes reject Watchman with `403`.

---

## 3. Immutable Snapshots & File Upload Hardening

- **Profile Photo & Attachment Validation:**
  - Allowed profile photos: `image/jpeg`, `image/png`, `image/webp` (`<= 5 MB`).
  - Allowed handwritten attachments: `application/pdf`, `image/jpeg`, `image/png` (`<= 5 MB`).
  - Enforces **both** `Content-Type` allowlist and binary **magic-byte inspection** (`file-type`), computes `sha256_checksum`, sanitizes filenames, and stores files under randomized UUID `storage_key` paths **outside public webroot**.
  - Served exclusively through authenticated endpoints with `X-Content-Type-Options: nosniff` (and `Content-Disposition: attachment` for PDFs).
- **Snapshot Immutability:** Updating `student_profiles` or uploading a new `profile_photo` generates a brand-new UUID `profile_photo_key` and never overwrites prior files referenced by `outpass_applications.snapshot_profile_photo_key`. Historical HOD/Admin/Watchman records never mutate retroactively.

---

## 4. Cryptographic QR Passes & Atomic Gate Concurrency

- **Post-Approval Issuance Only:** `qr_passes` is created exclusively inside the atomic HOD approval transaction (`PENDING -> APPROVED`). No pass exists for `PENDING` or `REJECTED`.
- **Opaque QR Payload:** QR code encodes only `OP1.<HMAC-SHA256(PASS_MASTER_KEY, qr_passes.id + ':' + qr_passes.token_salt)>` (base64url). Server stores `SHA-256(qr_token)` in `token_hash`. QR never embeds editable student fields and cannot be forged client-side.
- **Double-Scan & Race Condition Prevention:**
  - HOD swipe/button decisions lock rows (`SELECT ... FOR UPDATE` / `WHERE status = 'PENDING'`), returning `409` on duplicate clicks/swipes.
  - Watchman exit (`APPROVED -> EXITED`) and return (`EXITED -> RETURNED`) execute in atomic DB transactions protected by conditional status updates AND `UNIQUE (pass_id, action_type)` on `gate_logs`.

---

## 5. Rate Limiting, Secrets & Audit Logging

- **Tiered Rate Limits (`@fastify/rate-limit`):** Signup (`5 / 15 min / IP`), Student/Staff Login (`5 failed / 15 min / IP+identifier`), Application Submit (`10 / 15 min / user`), Watchman Verify/Gate (`60 / min / watchman`).
- **Zero Frontend Secrets:** `SESSION_SECRET`, `PASS_MASTER_KEY`, and DB credentials live strictly in backend `.env`—never in `frontend/` or `VITE_*` variables.
- **Append-Only `audit_logs`:** Records registrations, login successes/failures, profile/photo updates, staff/branch/HOD changes, submissions, approvals/rejections, gate exits/returns, and denied cross-branch/ownership attempts without logging raw passwords or tokens.
