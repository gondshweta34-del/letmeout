# Role Permissions & Access Control Matrix

**Enforcement Principle:** Every permission is enforced authoritatively on the **backend API** (`/api/v1/*`) and **database query layer**, never solely in React UI routing.

**Legend:**
- **Allow** = Permitted globally within role scope
- **Own-Scoped** = Strictly restricted to `student_user_id = req.student.id` (or recipient's own notifications)
- **Branch-Scoped** = Strictly restricted to HOD's active `branch_hod_mapping.branch_id` (plus read access to historical applications where `reviewed_by_id = req.staff.id`)
- **Verify-Scoped** = Accessible only during active gate verification of a scanned `qr_passes` record
- **Deny** = Strictly forbidden (`401`/`403` in API; zero controls rendered in UI)

---

## 1. Comprehensive Permissions Matrix

| Resource / Action | Student (`STUDENT`) | Watchman (`WATCHMAN`) | HOD (`HOD`) | Admin (`ADMIN`) |
|---|---|---|---|---|
| **Authentication & Account Management** | | | | |
| Student self-registration (`email` + `password` -> generates `login_code`; no email OTP) | **Allow (Public)** | Deny | Deny | Deny |
| Student login (`login_code` + `password`), logout, change own password | **Own-Scoped** | Deny | Deny | Deny |
| View/edit own `student_profiles` + upload `profile_photo` | **Own-Scoped** | Deny | Deny | Deny |
| Staff login (`email` + `password`), logout, `/auth/me`, change own password (top-bar modal) | Deny | **Own-Scoped** | **Own-Scoped** | **Own-Scoped** |
| Create / edit / activate / deactivate Staff (`ADMIN`, `HOD`, `WATCHMAN`) | Deny | Deny | Deny | **Allow** |
| Reset Staff passwords | Deny | Deny | Deny | **Allow** |
| View Student Directory (`login_code` lookup), activate/deactivate, Admin-assisted student password reset | Deny | Deny | Deny | **Allow** |
| **Branches & Branch–HOD Mappings** | | | | |
| View active branches + read-only resolved HOD | **Allow (Read)** | Deny | Deny | **Allow** |
| Create / edit / activate / deactivate branches | Deny | Deny | Deny | **Allow** |
| Assign / reassign / deactivate strict 1:1 `branch_hod_mapping` | Deny | Deny | Deny | **Allow** |
| Manually select or override HOD on outpass application | **Deny** | Deny | Deny | Deny |
| **Outpass Applications & Attachments** | | | | |
| Submit outpass application (requires `profile_photo`; no `student_id`; snapshots profile) | **Own-Scoped** | Deny | Deny | Deny |
| Upload optional handwritten attachment (while `PENDING`) | **Own-Scoped** | Deny | Deny | Deny |
| View applications & status timeline | **Own-Scoped** | Deny | **Branch-Scoped** | **Allow (Read)** |
| View immutable student snapshot photo (`snapshot_profile_photo_key`) | **Own-Scoped** | **Verify-Scoped** | **Branch-Scoped** | **Allow (Read)** |
| View / download application attachment | **Own-Scoped** | Deny | **Branch-Scoped** | **Allow (Read)** |
| **Approve** `PENDING` application (GSAP swipe / button -> creates `qr_passes`) | Deny | **Deny (NEVER)** | **Branch-Scoped** | Deny |
| **Reject** `PENDING` application (GSAP swipe / button; mandatory reason `>= 5` chars) | Deny | **Deny (NEVER)** | **Branch-Scoped** | Deny |
| **QR Digital Pass & Gate Verification** | | | | |
| View own Digital QR Pass (`APPROVED` / `EXITED` / `RETURNED`) | **Own-Scoped** | Deny | Deny | Deny |
| Verify QR token (`QR_SCAN`) or fallback `pass_code` (`MANUAL_PASS_CODE`) | Deny | **Allow** | Deny | Deny |
| Confirm student **Exit** (`APPROVED -> EXITED`, atomic) | Deny | **Allow** | Deny | Deny |
| Confirm student **Return** (`EXITED -> RETURNED`, atomic) | Deny | **Allow** | Deny | Deny |
| View Exit / Return / Gate History (`gate_logs`) | Deny | **Allow** | **Branch-Scoped** | **Allow (Read)** |
| **Notifications, Audit Logs & Settings** | | | | |
| View & mark own `IN_APP` notifications read | **Own-Scoped** | Deny | **Own-Scoped** | **Own-Scoped** |
| View immutable `audit_logs` | Deny | Deny | Deny | **Allow (Read)** |
| View & update institutional `system_settings` | Deny | Deny | Deny | **Allow** |

---

## 2. Non-Negotiable Boundary Invariants

1. **Watchman Zero-Approval Boundary:** Watchman accounts NEVER receive `approve` or `reject` permissions in backend RBAC or Watchman UI.
2. **HOD Branch Isolation:** An HOD cannot list, read, view photos/attachments for, approve, or reject an application belonging to another branch (`403 CROSS_BRANCH_ACCESS_DENIED` + `audit_logs` entry).
3. **No Manual HOD Selection:** Students cannot choose or override their HOD; `hod_mapping_id` and `assigned_hod_id` resolve strictly server-side from `branch_hod_mapping`.
4. **Strict Session Domain Separation:** A `STUDENT` cookie is rejected (`401`/`403`) on `/api/v1/auth/*`, `/api/v1/admin/*`, `/api/v1/hod/*`, and `/api/v1/watchman/*`, and a `STAFF` cookie is rejected on `/api/v1/student/*` mutations.
