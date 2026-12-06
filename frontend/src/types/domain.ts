export type ApplicationStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'EXITED'
  | 'RETURNED';

export type PassStatus =
  | 'ACTIVE'
  | 'EXITED'
  | 'RETURNED'
  | 'EXPIRED'
  | 'REVOKED';

export type OutpassType = 'TEMPORARY' | 'FULL_DAY';

export type StaffRole = 'ADMIN' | 'HOD' | 'WATCHMAN';

export type VerificationMethod = 'QR_SCAN' | 'MANUAL_PASS_CODE';

export type GateActionType = 'EXITED' | 'RETURNED';

export interface ResolvedHodSummary {
  hod_mapping_id: string;
  hod_user_id: string;
  full_name: string;
}

export interface BranchWithResolvedHod {
  id: string;
  code: string;
  name: string;
  resolved_hod: ResolvedHodSummary | null;
  is_selectable: boolean;
}

export interface StudentUser {
  id: string;
  login_code: string;
  email: string;
  is_active: boolean;
}

export interface StudentProfile {
  id?: string;
  full_name: string;
  father_name: string;
  roll_number: string | null;
  branch: {
    id: string;
    code: string;
    name: string;
  };
  academic_year: string;
  mobile_number: string | null;
  profile_photo_url: string | null;
}

export interface StaffUser {
  id: string;
  full_name: string;
  email: string;
  role: StaffRole;
  phone_number: string | null;
  is_active: boolean;
  assigned_branch?: {
    id: string;
    code: string;
    name: string;
  } | null;
}

export interface StudentAuthPayload {
  student: StudentUser;
  profile: StudentProfile;
  resolved_hod: ResolvedHodSummary | null;
  notice?: string;
}

export interface StaffAuthPayload {
  user: StaffUser;
}

export interface ApiErrorDetail {
  field?: string;
  reason: string;
}

export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
    request_id?: string;
  };
}
