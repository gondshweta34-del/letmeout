export const STAFF_ROLES = ['ADMIN', 'HOD', 'WATCHMAN'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const OUTPASS_TYPES = ['TEMPORARY', 'FULL_DAY'] as const;
export type OutpassType = (typeof OUTPASS_TYPES)[number];

export const APPLICATION_STATUSES = [
  'PENDING',
  'APPROVED',
  'REJECTED',
  'EXITED',
  'RETURNED',
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const PASS_STATUSES = ['ACTIVE', 'EXITED', 'RETURNED', 'EXPIRED', 'REVOKED'] as const;
export type PassStatus = (typeof PASS_STATUSES)[number];

export const GATE_ACTION_TYPES = ['EXITED', 'RETURNED'] as const;
export type GateActionType = (typeof GATE_ACTION_TYPES)[number];

export const VERIFICATION_METHODS = ['QR_SCAN', 'MANUAL_PASS_CODE'] as const;
export type VerificationMethod = (typeof VERIFICATION_METHODS)[number];

export const ACTOR_TYPES = ['ADMIN', 'HOD', 'WATCHMAN', 'STUDENT', 'SYSTEM'] as const;
export type ActorType = (typeof ACTOR_TYPES)[number];
