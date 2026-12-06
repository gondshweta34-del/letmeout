# Project Requirements Specification

**System:** Web-Based College Outpass Management System  
**Status:** Phase 3 Baseline — Synchronized with Confirmed User Decisions (A1–A5)

---

## 1. Objective
Digitize the end-to-end college student outpass lifecycle—student registration and profile management, outpass application, server-resolved HOD approval/rejection, cryptographic QR Digital Pass generation, and Watchman-confirmed campus exit and return tracking—through a single shared backend and central relational database.

---

## 2. User Roles (4 Roles)

| Role | Portal Surface | Authentication Model | Core Responsibilities |
|---|---|---|---|
| **Student** (`STUDENT`) | Public Entry + Student Portal (`/student/*`) | Self-registration (`email` + `password` + profile) -> system-generated `login_code`; login via `login_code` + `password` | Maintain personal profile & photo; apply for `TEMPORARY` / `FULL_DAY` outpasses; upload optional handwritten document; track own applications; present Digital QR Pass; view own notifications. |
| **Admin** (`ADMIN`) | Staff Portal (`/staff/admin/*`) | Staff login (`email` + `password`) | Manage Staff (`ADMIN`, `HOD`, `WATCHMAN`), Branches, strict 1:1 active Branch–HOD mappings, Student Directory (status & Admin-assisted recovery), institutional settings, and read-only cross-branch oversight of applications, gate logs, and `audit_logs`. |
| **HOD** (`HOD`) | Staff Portal (`/staff/hod/*`) | Staff login (`email` + `password`) | Strictly branch-scoped review of pending applications (GSAP Swipe Deck + Table view), inspect immutable student snapshot photo & attachments, approve (issues QR pass) or reject (mandatory reason `>= 5` chars), view branch gate activity. |
| **Watchman** (`WATCHMAN`) | Staff Portal (`/staff/watchman/*`) | Staff login (`email` + `password`) | Mobile-first QR scanning (`html5-qrcode`) or manual `pass_code` lookup, visual verification against student snapshot photo, and explicit atomic confirmation of Exit (`APPROVED -> EXITED`) and Return (`EXITED -> RETURNED`). **NEVER approves or rejects.** |

---

## 3. Portal Functional Requirements

### 3.1 Student Authentication & Portal (`/`, `/student/*`)
1. **Registration (`/student/signup`):**
   - Uses **Asymmetric Institutional Split-Screen** (`AuthSplitShell`).
   - Collects unique lowercase `email` (**NO email OTP/verification at registration**), `password` (`>= 10` chars, Argon2id hashed, show/hide toggle + strength indicator), `full_name` (required), `father_name` (required), `branch_id` (required, previews read-only resolved HOD), `academic_year` (required), `roll_number` (**optional**), `mobile_number` (**optional**), and `profile_photo` (**optional at signup**, `image/jpeg` / `image/png` / `image/webp` `<= 5 MB`).
   - **Prohibited:** **NO manual `student_id` field**, **NO social/Google login**, **NO phone/email OTP**.
   - Backend auto-generates unique `login_code` (`STU-YYYY-XXXXXX`, Crockford Base32 excluding `0/O/1/I/L`) and displays a **Post-Registration Confirmation Receipt Card** with Copy & Download ID actions.
2. **Login & Recovery (`/student/login`, `/student/forgot-password`):**
   - Login uses `login_code` + `password` with non-revealing errors (`401`).
   - Recovery uses **Admin-assisted student recovery** (Admin Student Directory lookup of `login_code` + password reset)—no OTP or social login.
3. **Authenticated Student Features (`/student/dashboard`, `/profile`, `/apply`, `/applications`, `/applications/:id`, `/pass/:applicationId`, `/notifications`, `/settings`):**
   - Strict ownership (`WHERE student_user_id = current_student.id`).
   - Submitting an outpass requires a `profile_photo` on the student's profile (`422 PROFILE_PHOTO_REQUIRED` if missing).
   - **No manual HOD selection:** Student cannot pick or override HOD; resolved server-side from `branch_hod_mapping`.
   - **Outpass Types:** `TEMPORARY` (expects return during college hours) and `FULL_DAY` (allows overnight/multi-day return; `expected_return_at > departure_at`).
   - **Optional Handwritten Attachment:** `.pdf`, `.jpg`, `.jpeg`, `.png` (`<= 5 MB`), magic-byte validated.
   - **Immutable Application Snapshots:** Profile/photo edits create a new UUID `profile_photo_key` and never alter historical `outpass_applications.snapshot_*` records.
   - **Digital Pass (`/student/pass/:applicationId`):** Available only when `status` is `APPROVED`, `EXITED`, or `RETURNED`; displays opaque QR token (`OP1.<hmac>`) and fallback `pass_code`.

### 3.2 Staff Management Portal (`/staff/*`)
1. **Admin Portal (`/staff/admin/*`):**
   - Pages: Dashboard, Staff Management, HOD Management, Watchman Management, Student Directory, Branch Management, Branch–HOD Assignment, All Applications, Gate Records, Notifications, Audit Logs, Settings.
   - Enforces strict 1:1 active HOD-to-branch mapping (`uq_branch_hod_active_branch` and `uq_branch_hod_active_user`).
   - Student Directory supports viewing `login_code`, activating/deactivating accounts, and Admin-assisted student password reset.
2. **HOD Portal (`/staff/hod/*`):**
   - Pages: Dashboard, Pending Applications (GSAP `SwipeReviewDeck` + Table toggle), Approved Applications, Rejected Applications, Application Details, Gate Activity, Notifications, Profile.
   - Branch isolation enforced in every backend query and mutation.
   - GSAP Swipe Deck displays `snapshot_profile_photo`, `snapshot_student_name`, `snapshot_father_name`, branch, `snapshot_academic_year`, optional `snapshot_roll_number`, `reference_number`, `outpass_type`, `reason`, `departure_at`, `expected_return_at`, destination, and attachments.
   - GSAP Swipe requires confirmation dialog before commit, offers accessible Approve/Reject buttons & keyboard shortcuts, respects `prefers-reduced-motion`, restores card on API error, and locks against duplicate submissions.
   - Rejection requires a mandatory `rejection_reason` (`>= 5` chars).
3. **Watchman Portal (`/staff/watchman/*`):**
   - Pages (mobile-first): Gate Dashboard, QR Scanner, Verification Result, Exit Records, Return Records, Gate History.
   - Online-only verification (`POST /api/v1/watchman/passes/verify`) via QR camera scan (`QR_SCAN`) or manual `pass_code` (`MANUAL_PASS_CODE`).
   - Displays student snapshot photo (`GET /api/v1/watchman/passes/:passId/student-photo`) and identity/validity summary (hiding private `reason` and mobile per default privacy rule).
   - Separate explicit atomic actions: **Confirm Exit** (`APPROVED -> EXITED`) and **Confirm Return** (`EXITED -> RETURNED`), using the same `qr_passes` record.

---

## 4. Strict Outpass Workflow State Machine

```text
PENDING ──(HOD Approve + Atomic QR Issue)──▶ APPROVED ──(Watchman Confirm Exit)──▶ EXITED ──(Watchman Confirm Return)──▶ RETURNED
   │
   └──(HOD Reject, reason >= 5 chars)──▶ REJECTED  (Terminal; NO qr_passes row created)
```

Allowed statuses on `outpass_applications.status`: `PENDING`, `APPROVED`, `REJECTED`, `EXITED`, `RETURNED` (5 strict states; no unapproved final statuses).

---

## 5. Non-Functional & Quality Requirements

- **Institutional SaaS Design System:** Navy (`#0F2942`), Primary (`#1E3A8A`), Focus (`#1D4ED8`), Light Canvas (`#F8FAFC`), White Cards (`#FFFFFF`), `1px` Borders (`#E2E8F0`), `Inter` + `JetBrains Mono`, `lucide-react` icons, WCAG 2.1 AA contrast & keyboard navigation, zero horizontal overflow (`320px+`).
- **Zero Fake Data / Zero Frontend Secrets:** No hardcoded fake dashboard stats or mock production records; all secrets live exclusively in backend environment variables.
- **Single Source of Truth:** One shared Fastify `/api/v1` backend and one central relational database (SQLite `dev.db` locally, PostgreSQL-compatible schema).
