import { useEffect, useState } from 'react';
import { ConfirmDialog } from '../ConfirmDialog';
import { Textarea } from '../FormControls';
import { InlineAlert } from '../InlineAlert';

const QUICK_REJECTION_CHIPS = [
  'Insufficient reason provided',
  'Classes / lab attendance required',
  'Return window exceeds allowed hours',
  'Supporting document unclear or missing',
];

export interface HodApproveConfirmDialogProps {
  open: boolean;
  studentName: string;
  referenceNumber: string;
  busy: boolean;
  onConfirm: (remarks?: string) => void;
  onCancel: () => void;
}

export function HodApproveConfirmDialog({
  open,
  studentName,
  referenceNumber,
  busy,
  onConfirm,
  onCancel,
}: HodApproveConfirmDialogProps) {
  const [remarks, setRemarks] = useState('');

  useEffect(() => {
    if (open) setRemarks('');
  }, [open]);

  return (
    <ConfirmDialog
      open={open}
      title={`Approve Outpass ${referenceNumber}`}
      description={`Approving generates a cryptographic QR pass for ${studentName}. This action cannot be undone.`}
      confirmLabel="Confirm Approve"
      busy={busy}
      onConfirm={() => onConfirm(remarks.trim() || undefined)}
      onCancel={onCancel}
    >
      <Textarea
        label="Approval Remarks"
        optionalTag
        maxLength={500}
        placeholder="Optional note (recorded in audit log)..."
        value={remarks}
        onChange={(e) => setRemarks(e.target.value)}
      />
    </ConfirmDialog>
  );
}

export interface HodRejectConfirmDialogProps {
  open: boolean;
  studentName: string;
  referenceNumber: string;
  busy: boolean;
  onConfirm: (rejectionReason: string) => void;
  onCancel: () => void;
}

export function HodRejectConfirmDialog({
  open,
  studentName,
  referenceNumber,
  busy,
  onConfirm,
  onCancel,
}: HodRejectConfirmDialogProps) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setReason('');
      setError(null);
    }
  }, [open]);

  function handleConfirm() {
    const trimmed = reason.trim();
    if (trimmed.length < 5) {
      setError('Rejection reason is mandatory (minimum 5 characters).');
      return;
    }
    setError(null);
    onConfirm(trimmed);
  }

  return (
    <ConfirmDialog
      open={open}
      title={`Reject Outpass ${referenceNumber}`}
      description={`Provide a clear rejection reason for ${studentName}. No QR pass will be issued.`}
      confirmLabel="Confirm Reject"
      variant="danger"
      busy={busy}
      onConfirm={handleConfirm}
      onCancel={onCancel}
    >
      <div className="space-y-3">
        {error && <InlineAlert variant="error">{error}</InlineAlert>}

        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-[#64748B]">
            Quick Reason Chips
          </span>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_REJECTION_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => {
                  setReason(chip);
                  setError(null);
                }}
                className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-xs text-[#0F172A] hover:border-[#1E3A8A] hover:bg-[#EFF6FF]"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>

        <Textarea
          label="Rejection Reason"
          required
          maxLength={500}
          placeholder="Explain why this outpass request is rejected (min 5 chars)..."
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            if (error) setError(null);
          }}
        />
      </div>
    </ConfirmDialog>
  );
}
