import type {
  ApplicationStatus,
  OutpassType,
  ResolvedHodSummary,
  StudentProfile,
  VerificationMethod,
} from './domain';
import type { PaginationMeta } from '../components/DataTable';

export interface StudentApplicationItem {
  id: string;
  reference_number: string;
  status: ApplicationStatus;
  outpass_type: OutpassType;
  snapshot_student_name: string;
  snapshot_father_name: string;
  snapshot_roll_number: string | null;
  snapshot_academic_year: string;
  snapshot_mobile_number: string | null;
  snapshot_profile_photo_url: string | null;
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
  qr_pass_available?: boolean;
}

export interface StudentAttachmentItem {
  id: string;
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  uploaded_at: string;
  download_url?: string;
}

export interface StudentGateLogItem {
  id: string;
  action_type: 'EXITED' | 'RETURNED';
  verification_method: VerificationMethod;
  gate_name: string | null;
  remarks: string | null;
  recorded_at: string;
}

export interface StudentApplicationDetail {
  application: StudentApplicationItem;
  attachments: StudentAttachmentItem[];
  qr_pass_available: boolean;
  gate_logs: StudentGateLogItem[];
}

export interface StudentDashboardSummary {
  profile: StudentProfile;
  resolved_hod: ResolvedHodSummary | null;
  counts_by_status: Record<ApplicationStatus, number>;
  recent_applications: StudentApplicationItem[];
  unread_notifications_count: number;
}

export interface StudentNotificationItem {
  id: string;
  event_type: string;
  title: string;
  message: string;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
  application_id: string | null;
}

export interface StudentPaginatedResponse<T> {
  items: T[];
  pagination: PaginationMeta;
}
