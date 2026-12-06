import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import type { ReactNode } from 'react';

export type AlertVariant = 'info' | 'success' | 'warning' | 'error';

const VARIANT_STYLES: Record<
  AlertVariant,
  { container: string; Icon: typeof Info }
> = {
  info: {
    container: 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1E3A8A]',
    Icon: Info,
  },
  success: {
    container: 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]',
    Icon: CheckCircle2,
  },
  warning: {
    container: 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]',
    Icon: AlertTriangle,
  },
  error: {
    container: 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]',
    Icon: AlertCircle,
  },
};

export interface InlineAlertProps {
  variant: AlertVariant;
  title?: string;
  children: ReactNode;
  className?: string;
}

export function InlineAlert({
  variant,
  title,
  children,
  className = '',
}: InlineAlertProps) {
  const { container, Icon } = VARIANT_STYLES[variant];
  const isUrgent = variant === 'error' || variant === 'warning';

  return (
    <div
      role={isUrgent ? 'alert' : 'status'}
      aria-live={isUrgent ? 'assertive' : 'polite'}
      className={`flex items-start gap-3 rounded-lg border p-3.5 text-sm ${container} ${className}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1 space-y-1">
        {title && <p className="font-semibold leading-5">{title}</p>}
        <div className="leading-5">{children}</div>
      </div>
    </div>
  );
}
