import type {
  ApplicationStatus,
  OutpassType,
  PassStatus,
  StaffRole,
  VerificationMethod,
} from './domain';
import type { PaginationMeta } from '../components/DataTable';

export interface AdminDashboardSummary {
  counts_by_status: Record<ApplicationStatus, number>;
  active_branches_count: number;
  unassigned_branches_count: number;
  active_staff_counts: Record<StaffRole, number>;
  active_students_count: number;
  recent_applications: AdminApplicationItem[];
  recent_gate_logs: AdminGateLogItem[];
}

export interface AdminStaffItem {
  id: string;
  full_name: string;
  email: string;
  role: StaffRole;
  phone_number: string | null;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
  assigned_branch?: {
    id: string;
    code: string;
    name: string;
  } | null;
}

export interface AdminStudentItem {
  id: string;
  login_code: string;
  email: string;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
  profile: {
    full_name: string;
    father_name: string;
    roll_number: string | null;
    academic_year: string;
    mobile_number: string | null;
    branch: { id: string; code: string; name: string };
  } | null;
}

export interface AdminBranchItem {
  id: string;
  code: string;
  name: string;
  is_active: boolean;
  created_at: string;
  active_hod_mapping: {
    id: string;
    hod_user_id: string;
    full_name: string;
    email: string;
    assigned_at: string;
  } | null;
}

export interface AdminBranchHodMappingItem {
  id: string;
  is_active: boolean;
  assigned_at: string;
  unassigned_at: string | null;
  branch: { id: string; code: string; name: string };
  hod_user: { id: string; full_name: string; email: string };
  assigned_by: { id: string; full_name: string };
}

export interface AdminApplicationItem {
  id: string;
  reference_number: string;
  status: ApplicationStatus;
  outpass_type: OutpassType;
  snapshot_student_name: string;
  snapshot_father_name: string;
  snapshot_roll_number: string | null;
  snapshot_academic_year: string;
  snapshot_mobile_number: string | null;
  snapshot_profile_photo_url?: string | null;
  has_snapshot_photo?: boolean;
  branch: { id: string; code: string; name: string };
  assigned_hod: { id: string; full_name: string };
  reviewed_by?: { id: string; full_name: string } | null;
  reason: string;
  destination: string | null;
  departure_at: string;
  expected_return_at: string;
  actual_exit_at: string | null;
  actual_return_at: string | null;
  rejection_reason: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface AdminApplicationDetail {
  application: AdminApplicationItem;
  attachments: Array<{
    id: string;
    original_filename: string;
    mime_type: string;
    size_bytes: number;
    uploaded_at: string;
  }>;
  qr_pass: {
    id: string;
    pass_code: string;
    pass_status: PassStatus;
    issued_at: string;
    valid_from: string;
    valid_until: string;
    exited_at: string | null;
    returned_at: string | null;
  } | null;
  gate_logs: AdminGateLogItem[];
}

export interface AdminGateLogItem {
  id: string;
  action_type: 'EXITED' | 'RETURNED';
  verification_method: VerificationMethod;
  gate_name: string | null;
  remarks: string | null;
  recorded_at: string;
  watchman: { id: string; full_name: string };
  application: {
    id: string;
    reference_number: string;
    snapshot_student_name: string;
    branch: { code: string; name: string };
  };
}

export interface AdminNotificationItem {
  id: string;
  event_type: string;
  title: string;
  message: string;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface AdminAuditLogItem {
  id: string;
  actor_type: string;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Record<string, unknown> | string;
  ip_address: string | null;
  created_at: string;
}

export interface AdminSettingItem {
  key: string;
  value: string;
  description: string | null;
  updated_at?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  pagination: PaginationMeta;
}
