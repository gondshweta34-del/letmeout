import {
  Ban,
  CheckCheck,
  CheckCircle2,
  Clock,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { ApplicationStatus, PassStatus } from '../types/domain';

export type BadgeStatus = ApplicationStatus | PassStatus | 'ACTIVE_ENTITY' | 'INACTIVE_ENTITY';

interface BadgeConfig {
  label: string;
  classes: string;
  Icon: typeof Clock;
}

const BADGE_CONFIG: Record<BadgeStatus, BadgeConfig> = {
  PENDING: {
    label: 'Pending',
    classes: 'bg-[#FEF3C7] text-[#92400E] border-[#F59E0B]',
    Icon: Clock,
  },
  APPROVED: {
    label: 'Approved',
    classes: 'bg-[#DBEAFE] text-[#1E40AF] border-[#3B82F6]',
    Icon: CheckCircle2,
  },
  REJECTED: {
    label: 'Rejected',
    classes: 'bg-[#FEE2E2] text-[#991B1B] border-[#EF4444]',
    Icon: XCircle,
  },
  EXITED: {
    label: 'Exited',
    classes: 'bg-[#E0E7FF] text-[#3730A3] border-[#6366F1]',
    Icon: LogOut,
  },
  RETURNED: {
    label: 'Returned',
    classes: 'bg-[#DCFCE7] text-[#166534] border-[#22C55E]',
    Icon: CheckCheck,
  },
  ACTIVE: {
    label: 'Pass Active',
    classes: 'bg-[#DBEAFE] text-[#1E40AF] border-[#3B82F6]',
    Icon: ShieldCheck,
  },
  EXPIRED: {
    label: 'Expired',
    classes: 'bg-[#F1F5F9] text-[#475569] border-[#94A3B8]',
    Icon: ShieldAlert,
  },
  REVOKED: {
    label: 'Revoked',
    classes: 'bg-[#FEE2E2] text-[#991B1B] border-[#EF4444]',
    Icon: Ban,
  },
  ACTIVE_ENTITY: {
    label: 'Active',
    classes: 'bg-[#DCFCE7] text-[#166534] border-[#22C55E]',
    Icon: CheckCircle2,
  },
  INACTIVE_ENTITY: {
    label: 'Inactive',
    classes: 'bg-[#F1F5F9] text-[#475569] border-[#94A3B8]',
    Icon: Ban,
  },
};

export interface StatusBadgeProps {
  status: BadgeStatus;
  labelOverride?: string;
  className?: string;
}

export function StatusBadge({ status, labelOverride, className = '' }: StatusBadgeProps) {
  const cfg = BADGE_CONFIG[status];
  const Icon = cfg.Icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold leading-5 whitespace-nowrap ${cfg.classes} ${className}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{labelOverride ?? cfg.label}</span>
    </span>
  );
}
