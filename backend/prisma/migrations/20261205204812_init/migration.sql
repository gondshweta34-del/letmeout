-- CreateTable
CREATE TABLE "student_users" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "login_code" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "token_version" INTEGER NOT NULL DEFAULT 1,
    "password_reset_token_hash" TEXT,
    "password_reset_expires_at" DATETIME,
    "last_login_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "student_profiles" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "student_user_id" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "father_name" TEXT NOT NULL,
    "roll_number" TEXT,
    "branch_id" TEXT NOT NULL,
    "academic_year" TEXT NOT NULL,
    "mobile_number" TEXT,
    "profile_photo_key" TEXT,
    "profile_photo_mime" TEXT,
    "profile_photo_size" INTEGER,
    "profile_photo_checksum" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "student_profiles_student_user_id_fkey" FOREIGN KEY ("student_user_id") REFERENCES "student_users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "student_profiles_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "staff_users" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "full_name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "phone_number" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "token_version" INTEGER NOT NULL DEFAULT 1,
    "last_login_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "branches" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "branch_hod_mapping" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "branch_id" TEXT NOT NULL,
    "hod_user_id" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "assigned_by_id" TEXT NOT NULL,
    "assigned_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "unassigned_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "branch_hod_mapping_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "branch_hod_mapping_hod_user_id_fkey" FOREIGN KEY ("hod_user_id") REFERENCES "staff_users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "branch_hod_mapping_assigned_by_id_fkey" FOREIGN KEY ("assigned_by_id") REFERENCES "staff_users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "outpass_applications" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "reference_number" TEXT NOT NULL,
    "student_user_id" TEXT NOT NULL,
    "snapshot_student_name" TEXT NOT NULL,
    "snapshot_father_name" TEXT NOT NULL,
    "snapshot_roll_number" TEXT,
    "snapshot_academic_year" TEXT NOT NULL,
    "snapshot_mobile_number" TEXT,
    "snapshot_profile_photo_key" TEXT,
    "branch_id" TEXT NOT NULL,
    "hod_mapping_id" TEXT NOT NULL,
    "assigned_hod_id" TEXT NOT NULL,
    "reviewed_by_id" TEXT,
    "outpass_type" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "destination" TEXT,
    "departure_at" DATETIME NOT NULL,
    "expected_return_at" DATETIME NOT NULL,
    "actual_exit_at" DATETIME,
    "actual_return_at" DATETIME,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "rejection_reason" TEXT,
    "reviewed_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "outpass_applications_student_user_id_fkey" FOREIGN KEY ("student_user_id") REFERENCES "student_users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "outpass_applications_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "outpass_applications_hod_mapping_id_fkey" FOREIGN KEY ("hod_mapping_id") REFERENCES "branch_hod_mapping" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "outpass_applications_assigned_hod_id_fkey" FOREIGN KEY ("assigned_hod_id") REFERENCES "staff_users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "outpass_applications_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "staff_users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "application_attachments" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "application_id" TEXT NOT NULL,
    "original_filename" TEXT NOT NULL,
    "storage_key" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "sha256_checksum" TEXT NOT NULL,
    "uploaded_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "application_attachments_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "outpass_applications" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "qr_passes" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "application_id" TEXT NOT NULL,
    "pass_code" TEXT NOT NULL,
    "token_salt" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "pass_status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "issued_by_id" TEXT NOT NULL,
    "issued_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "valid_from" DATETIME NOT NULL,
    "valid_until" DATETIME NOT NULL,
    "exited_at" DATETIME,
    "returned_at" DATETIME,
    "revoked_at" DATETIME,
    CONSTRAINT "qr_passes_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "outpass_applications" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "qr_passes_issued_by_id_fkey" FOREIGN KEY ("issued_by_id") REFERENCES "staff_users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "gate_logs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "pass_id" TEXT NOT NULL,
    "application_id" TEXT NOT NULL,
    "watchman_id" TEXT NOT NULL,
    "action_type" TEXT NOT NULL,
    "verification_method" TEXT NOT NULL DEFAULT 'QR_SCAN',
    "gate_name" TEXT,
    "remarks" TEXT,
    "recorded_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "gate_logs_pass_id_fkey" FOREIGN KEY ("pass_id") REFERENCES "qr_passes" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "gate_logs_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "outpass_applications" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "gate_logs_watchman_id_fkey" FOREIGN KEY ("watchman_id") REFERENCES "staff_users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "recipient_staff_id" TEXT,
    "recipient_student_id" TEXT,
    "application_id" TEXT,
    "channel" TEXT NOT NULL DEFAULT 'IN_APP',
    "event_type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "delivery_status" TEXT NOT NULL DEFAULT 'PENDING',
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "read_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "notifications_recipient_staff_id_fkey" FOREIGN KEY ("recipient_staff_id") REFERENCES "staff_users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "notifications_recipient_student_id_fkey" FOREIGN KEY ("recipient_student_id") REFERENCES "student_users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "notifications_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "outpass_applications" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "actor_type" TEXT NOT NULL,
    "actor_id" TEXT,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT,
    "metadata" TEXT NOT NULL DEFAULT '{}',
    "ip_address" TEXT,
    "user_agent" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "system_settings" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "value" TEXT NOT NULL,
    "description" TEXT,
    "updated_by_id" TEXT,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "system_settings_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "staff_users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "student_users_login_code_key" ON "student_users"("login_code");

-- CreateIndex
CREATE UNIQUE INDEX "student_users_email_key" ON "student_users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "student_profiles_student_user_id_key" ON "student_profiles"("student_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_profiles_profile_photo_key_key" ON "student_profiles"("profile_photo_key");

-- CreateIndex
CREATE INDEX "idx_student_profiles_branch" ON "student_profiles"("branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "staff_users_email_key" ON "staff_users"("email");

-- CreateIndex
CREATE INDEX "idx_staff_users_role_active" ON "staff_users"("role", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "branches_code_key" ON "branches"("code");

-- CreateIndex
CREATE UNIQUE INDEX "branches_name_key" ON "branches"("name");

-- CreateIndex
CREATE INDEX "idx_branches_active" ON "branches"("is_active");

-- CreateIndex
CREATE INDEX "idx_branch_hod_history" ON "branch_hod_mapping"("branch_id", "assigned_at");

-- CreateIndex
CREATE UNIQUE INDEX "outpass_applications_reference_number_key" ON "outpass_applications"("reference_number");

-- CreateIndex
CREATE INDEX "idx_apps_student_created" ON "outpass_applications"("student_user_id", "created_at");

-- CreateIndex
CREATE INDEX "idx_apps_branch_status_created" ON "outpass_applications"("branch_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "idx_apps_status_created" ON "outpass_applications"("status", "created_at");

-- CreateIndex
CREATE INDEX "idx_apps_reviewed_by" ON "outpass_applications"("reviewed_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "application_attachments_storage_key_key" ON "application_attachments"("storage_key");

-- CreateIndex
CREATE INDEX "idx_attachments_app_id" ON "application_attachments"("application_id");

-- CreateIndex
CREATE UNIQUE INDEX "qr_passes_application_id_key" ON "qr_passes"("application_id");

-- CreateIndex
CREATE UNIQUE INDEX "qr_passes_pass_code_key" ON "qr_passes"("pass_code");

-- CreateIndex
CREATE UNIQUE INDEX "qr_passes_token_hash_key" ON "qr_passes"("token_hash");

-- CreateIndex
CREATE INDEX "idx_qr_passes_status" ON "qr_passes"("pass_status", "valid_until");

-- CreateIndex
CREATE INDEX "idx_gate_logs_recorded_at" ON "gate_logs"("recorded_at");

-- CreateIndex
CREATE INDEX "idx_gate_logs_watchman" ON "gate_logs"("watchman_id", "recorded_at");

-- CreateIndex
CREATE INDEX "idx_gate_logs_app_id" ON "gate_logs"("application_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_gate_logs_pass_action" ON "gate_logs"("pass_id", "action_type");

-- CreateIndex
CREATE INDEX "idx_notifications_staff_unread" ON "notifications"("recipient_staff_id", "is_read", "created_at");

-- CreateIndex
CREATE INDEX "idx_notifications_student_unread" ON "notifications"("recipient_student_id", "is_read", "created_at");

-- CreateIndex
CREATE INDEX "idx_notifications_app" ON "notifications"("application_id", "created_at");

-- CreateIndex
CREATE INDEX "idx_audit_logs_created" ON "audit_logs"("created_at");

-- CreateIndex
CREATE INDEX "idx_audit_logs_entity" ON "audit_logs"("entity_type", "entity_id", "created_at");

-- CreateIndex
CREATE INDEX "idx_audit_logs_actor" ON "audit_logs"("actor_type", "actor_id", "created_at");

-- Partial Unique Indexes (SQL supplement)
CREATE UNIQUE INDEX "uq_student_profiles_roll_branch_year" ON "student_profiles"("branch_id", "academic_year", lower("roll_number")) WHERE "roll_number" IS NOT NULL;
CREATE UNIQUE INDEX "uq_branch_hod_active_branch" ON "branch_hod_mapping"("branch_id") WHERE "is_active" = true;
CREATE UNIQUE INDEX "uq_branch_hod_active_user" ON "branch_hod_mapping"("hod_user_id") WHERE "is_active" = true;
