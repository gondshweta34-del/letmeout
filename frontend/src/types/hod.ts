import type {
  ApplicationStatus,
  OutpassType,
  PassStatus,
  VerificationMethod,
} from './domain';
import type { PaginationMeta } from '../components/DataTable';

export interface HodAttachmentItem {
  id: string;
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  uploaded_at: string;
  download_url?: string;
}

export interface HodQrPassSummary {
  id: string;
  pass_code: string;
  pass_status: PassStatus;
  issued_at: string;
  valid_from: string;
  valid_until: string;
  exited_at: string | null;
  returned_at: string | null;
}

export interface HodApplicationItem {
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
  assigned_hod?: { id: string; full_name: string };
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
  attachments: HodAttachmentItem[];
  qr_pass_summary: HodQrPassSummary | null;
}

export interface HodGateLogItem {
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
    snapshot_roll_number: string | null;
    outpass_type: OutpassType;
  };
}

export interface HodApplicationDetail {
  application: HodApplicationItem;
  attachments: HodAttachmentItem[];
  qr_pass_summary: HodQrPassSummary | null;
  gate_logs: HodGateLogItem[];
}

export interface HodDashboardSummary {
  assigned_branch: { id: string; code: string; name: string };
  counts_by_status: Record<ApplicationStatus, number>;
  pending_preview: HodApplicationItem[];
  recent_gate_activity: HodGateLogItem[];
  unread_notifications_count?: number;
}

export interface HodNotificationItem {
  id: string;
  event_type: string;
  title: string;
  message: string;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
  application_id: string | null;
}

export interface HodPaginatedResponse<T> {
  items: T[];
  pagination: PaginationMeta;
}
