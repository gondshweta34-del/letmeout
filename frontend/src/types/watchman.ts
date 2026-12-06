import type {
  ApplicationStatus,
  GateActionType,
  PassStatus,
  VerificationMethod,
} from './domain';
import type { PaginationMeta } from '../components/DataTable';

export interface WatchmanDashboardSummary {
  watchman: { id: string; full_name: string };
  today_exits: number;
  today_returns: number;
  currently_outside: number;
  pending_verifications: number;
}

export interface WatchmanPassVerifyResponse {
  found: boolean;
  pass: WatchmanPassSummary | null;
  allowed_action: 'CONFIRM_EXIT' | 'CONFIRM_RETURN' | null;
  message: string;
  student_photo_url: string | null;
}

export interface WatchmanPassSummary {
  pass_id: string;
  pass_code: string;
  pass_status: PassStatus;
  application: {
    id: string;
    reference_number: string;
    status: ApplicationStatus;
    snapshot_student_name: string;
    snapshot_father_name: string;
    snapshot_roll_number: string | null;
    snapshot_academic_year: string;
    branch: { code: string; name: string };
    outpass_type: 'TEMPORARY' | 'FULL_DAY';
    departure_at: string;
    expected_return_at: string;
    actual_exit_at: string | null;
    actual_return_at: string | null;
  };
  valid_from: string;
  valid_until: string;
  exited_at: string | null;
  returned_at: string | null;
}

export interface WatchmanGateRecord {
  id: string;
  pass_code: string;
  pass_status: PassStatus;
  reference_number: string;
  student_name: string;
  snapshot_roll_number: string | null;
  outpass_type: 'TEMPORARY' | 'FULL_DAY';
  exited_at: string | null;
  returned_at: string | null;
  recorded_at: string;
}

export interface WatchmanHistoryRecord {
  id: string;
  pass_code: string;
  pass_status: PassStatus;
  reference_number: string;
  student_name: string;
  snapshot_roll_number: string | null;
  outpass_type: 'TEMPORARY' | 'FULL_DAY';
  application_status: ApplicationStatus;
  action_type: GateActionType;
  verification_method: VerificationMethod;
  recorded_at: string;
}

export interface WatchmanNotificationItem {
  id: string;
  event_type: string;
  title: string;
  message: string;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
  application_id: string | null;
}

export interface WatchmanPaginatedResponse<T> {
  items: T[];
  pagination: PaginationMeta;
}