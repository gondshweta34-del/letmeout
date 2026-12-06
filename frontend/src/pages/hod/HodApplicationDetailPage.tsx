import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Download, User, XCircle } from 'lucide-react';
import type { HodApplicationDetail } from '../../types/hod';
import { ApiClientError, apiGet, apiPost } from '../../lib/apiClient';
import {
  HodApproveConfirmDialog,
  HodRejectConfirmDialog,
} from '../../components/hod/HodDecisionDialogs';
import { InlineAlert } from '../../components/InlineAlert';
import { StatusBadge } from '../../components/StatusBadge';
import { StaffPortalLayout } from '../../components/layouts/StaffPortalLayout';
import { useToast } from '../../components/ToastProvider';

export function HodApplicationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { showToast } = useToast();

  const [detail, setDetail] = useState<HodApplicationDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState(false);

  const [approveOpen, setApproveOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    setPhotoError(false);
    try {
      const data = await apiGet<HodApplicationDetail>(
        `/api/v1/hod/applications/${id}`,
      );
      setDetail(data);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to load application details.',
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  async function handleApprove(remarks?: string) {
    if (!id) return;
    setBusy(true);
    try {
      await apiPost(`/api/v1/hod/applications/${id}/approve`, { remarks });
      showToast('Outpass approved and QR pass generated.', 'success');
      setApproveOpen(false);
      await loadDetail();
    } catch (err) {
      showToast(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to approve application.',
        'error',
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleReject(rejectionReason: string) {
    if (!id) return;
    setBusy(true);
    try {
      await apiPost(`/api/v1/hod/applications/${id}/reject`, {
        rejection_reason: rejectionReason,
      });
      showToast('Outpass application rejected.', 'info');
      setRejectOpen(false);
      await loadDetail();
    } catch (err) {
      showToast(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to reject application.',
        'error',
      );
    } finally {
      setBusy(false);
    }
  }

  const app = detail?.application;

  return (
    <StaffPortalLayout role="HOD">
      <div className="mx-auto max-w-3xl space-y-6">
        <Link
          to="/staff/hod/applications/pending"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#475569] hover:text-[#0F172A]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Pending Review
        </Link>

        {error && <InlineAlert variant="error">{error}</InlineAlert>}

        {loading ? (
          <div className="h-64 animate-pulse rounded-xl bg-[#F1F5F9]" />
        ) : (
          app &&
          detail && (
            <>
              <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-center gap-4">
                    {app.snapshot_profile_photo_url && !photoError ? (
                      <img
                        src={app.snapshot_profile_photo_url}
                        alt={app.snapshot_student_name}
                        onError={() => setPhotoError(true)}
                        className="h-20 w-20 shrink-0 rounded-xl border border-[#E2E8F0] object-cover"
                      />
                    ) : (
                      <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-[#F1F5F9] text-[#64748B]">
                        <User className="h-8 w-8" aria-hidden="true" />
                      </div>
                    )}
                    <div>
                      <p className="font-mono text-xs font-bold text-[#0F2942]">
                        {app.reference_number}
                      </p>
                      <h1 className="text-xl font-bold text-[#0F172A]">
                        {app.snapshot_student_name}
                      </h1>
                      <p className="text-xs text-[#475569]">
                        Father: {app.snapshot_father_name} &bull;{' '}
                        {app.branch.code} &bull; {app.snapshot_academic_year}
                      </p>
                      {(app.snapshot_roll_number ||
                        app.snapshot_mobile_number) && (
                        <p className="font-mono text-xs text-[#64748B]">
                          {app.snapshot_roll_number
                            ? `Roll: ${app.snapshot_roll_number}`
                            : ''}
                          {app.snapshot_roll_number &&
                          app.snapshot_mobile_number
                            ? ' • '
                            : ''}
                          {app.snapshot_mobile_number
                            ? `Mobile: ${app.snapshot_mobile_number}`
                            : ''}
                        </p>
                      )}
                    </div>
                  </div>
                  <StatusBadge status={app.status} />
                </div>

                {app.status === 'REJECTED' && app.rejection_reason && (
                  <InlineAlert variant="error" title="Rejection Reason">
                    {app.rejection_reason}
                  </InlineAlert>
                )}

                <dl className="grid gap-4 border-t border-[#E2E8F0] pt-4 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-[#64748B]">Outpass Type</dt>
                    <dd className="font-mono text-xs font-semibold text-[#1E3A8A]">
                      {app.outpass_type}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#64748B]">Destination</dt>
                    <dd className="text-[#0F172A]">
                      {app.destination ?? 'Not specified'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#64748B]">Departure</dt>
                    <dd className="font-mono text-xs">
                      {new Date(app.departure_at).toLocaleString()}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#64748B]">Expected Return</dt>
                    <dd className="font-mono text-xs">
                      {new Date(app.expected_return_at).toLocaleString()}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-[#64748B]">Reason</dt>
                    <dd className="mt-1 rounded-lg bg-[#F8FAFC] p-3 text-[#0F172A]">
                      {app.reason}
                    </dd>
                  </div>
                </dl>

                {/* Approve / Reject Bar rendered ONLY when PENDING */}
                {app.status === 'PENDING' && (
                  <div className="grid grid-cols-2 gap-3 border-t border-[#E2E8F0] pt-4">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setRejectOpen(true)}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-2 text-sm font-semibold text-[#991B1B] hover:bg-[#FEE2E2]"
                    >
                      <XCircle className="h-4 w-4" aria-hidden="true" />
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setApproveOpen(true)}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#166534] px-4 py-2 text-sm font-semibold text-white hover:bg-[#14532D]"
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      Approve &amp; Issue QR
                    </button>
                  </div>
                )}
              </section>

              {detail.attachments.length > 0 && (
                <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-3">
                  <h2 className="text-base font-semibold text-[#0F172A]">
                    Supporting Attachments
                  </h2>
                  {detail.attachments.map((att) => (
                    <a
                      key={att.id}
                      href={
                        att.download_url ??
                        `/api/v1/hod/applications/${app.id}/attachments/${att.id}`
                      }
                      className="flex items-center justify-between rounded-lg border border-[#E2E8F0] px-3.5 py-2.5 text-sm font-medium text-[#1E3A8A] hover:bg-[#F8FAFC]"
                    >
                      <span className="truncate">{att.original_filename}</span>
                      <Download
                        className="h-4 w-4 shrink-0"
                        aria-hidden="true"
                      />
                    </a>
                  ))}
                </section>
              )}

              {detail.qr_pass_summary && (
                <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-[#0F172A]">
                      QR Pass ({detail.qr_pass_summary.pass_code})
                    </h2>
                    <StatusBadge status={detail.qr_pass_summary.pass_status} />
                  </div>
                  <p className="font-mono text-[#475569]">
                    Valid:{' '}
                    {new Date(
                      detail.qr_pass_summary.valid_from,
                    ).toLocaleString()}{' '}
                    &rarr;{' '}
                    {new Date(
                      detail.qr_pass_summary.valid_until,
                    ).toLocaleString()}
                  </p>
                </section>
              )}

              {detail.gate_logs.length > 0 && (
                <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-3">
                  <h2 className="text-base font-semibold text-[#0F172A]">
                    Gate Activity
                  </h2>
                  {detail.gate_logs.map((g) => (
                    <div
                      key={g.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] p-3 text-xs"
                    >
                      <StatusBadge status={g.action_type} />
                      <span className="font-mono text-[#475569]">
                        {g.verification_method}
                      </span>
                      <span className="font-mono text-[#64748B]">
                        {new Date(g.recorded_at).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </section>
              )}
            </>
          )
        )}
      </div>

      {app && (
        <>
          <HodApproveConfirmDialog
            open={approveOpen}
            studentName={app.snapshot_student_name}
            referenceNumber={app.reference_number}
            busy={busy}
            onConfirm={(remarks) => void handleApprove(remarks)}
            onCancel={() => setApproveOpen(false)}
          />
          <HodRejectConfirmDialog
            open={rejectOpen}
            studentName={app.snapshot_student_name}
            referenceNumber={app.reference_number}
            busy={busy}
            onConfirm={(reason) => void handleReject(reason)}
            onCancel={() => setRejectOpen(false)}
          />
        </>
      )}
    </StaffPortalLayout>
  );
}
