import { useCallback, useEffect, useId, useState, type ChangeEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Download, FileUp, QrCode, Upload, User } from 'lucide-react';
import type { StudentApplicationDetail } from '../../types/student';
import { ApiClientError, apiGet, apiPost } from '../../lib/apiClient';
import { InlineAlert } from '../../components/InlineAlert';
import { StatusBadge } from '../../components/StatusBadge';
import { StudentPortalLayout } from '../../components/layouts/StudentPortalLayout';
import { useToast } from '../../components/ToastProvider';

const ALLOWED_ATTACHMENT_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
]);
const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;

export function StudentApplicationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const uploadInputId = useId();
  const { showToast } = useToast();

  const [detail, setDetail] = useState<StudentApplicationDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState(false);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    setPhotoError(false);
    try {
      const data = await apiGet<StudentApplicationDetail>(
        `/api/v1/student/applications/${id}`,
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

  function handleFileSelect(event: ChangeEvent<HTMLInputElement>) {
    setUploadError(null);
    const file = event.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_ATTACHMENT_TYPES.has(file.type)) {
      setUploadError('Only PDF, JPG, or PNG attachments are allowed.');
      return;
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      setUploadError('Attachment must be 5 MB or smaller.');
      return;
    }
    setSelectedFile(file);
  }

  async function handleAddAttachment() {
    if (!id || !selectedFile) return;
    setUploading(true);
    setUploadError(null);
    try {
      const formData = new FormData();
      formData.append('attachment', selectedFile);
      await apiPost(`/api/v1/student/applications/${id}/attachments`, formData);
      setSelectedFile(null);
      showToast('Supporting document attached.', 'success');
      await loadDetail();
    } catch (err) {
      setUploadError(
        err instanceof ApiClientError ? err.message : 'Attachment upload failed.',
      );
    } finally {
      setUploading(false);
    }
  }

  const app = detail?.application;
  const passReady =
    detail?.qr_pass_available ||
    app?.status === 'APPROVED' ||
    app?.status === 'EXITED' ||
    app?.status === 'RETURNED';

  return (
    <StudentPortalLayout>
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/student/applications"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#475569] hover:text-[#0F172A]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to My Applications
          </Link>

          {app && passReady && (
            <Link
              to={`/student/pass/${app.id}`}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0F2942]"
            >
              <QrCode className="h-4 w-4" aria-hidden="true" />
              View Digital Pass
            </Link>
          )}
        </div>

        {error && <InlineAlert variant="error">{error}</InlineAlert>}

        {loading ? (
          <div className="h-64 animate-pulse rounded-xl bg-[#F1F5F9]" />
        ) : (
          app &&
          detail && (
            <>
              {/* Snapshot Header */}
              <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-center gap-4">
                    {app.snapshot_profile_photo_url && !photoError ? (
                      <img
                        src={app.snapshot_profile_photo_url}
                        alt={app.snapshot_student_name}
                        onError={() => setPhotoError(true)}
                        className="h-16 w-16 shrink-0 rounded-xl border border-[#E2E8F0] object-cover"
                      />
                    ) : (
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-[#F1F5F9] text-[#64748B]">
                        <User className="h-7 w-7" aria-hidden="true" />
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
                  <InlineAlert variant="error" title="Rejected by Branch HOD">
                    {app.rejection_reason}
                  </InlineAlert>
                )}

                <dl className="grid gap-4 border-t border-[#E2E8F0] pt-4 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-[#64748B]">Outpass Type</dt>
                    <dd className="font-medium text-[#0F172A]">
                      {app.outpass_type}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#64748B]">Assigned HOD</dt>
                    <dd className="font-medium text-[#0F172A]">
                      {app.assigned_hod.full_name}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#64748B]">Departure</dt>
                    <dd className="font-mono text-xs text-[#0F172A]">
                      {new Date(app.departure_at).toLocaleString()}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#64748B]">Expected Return</dt>
                    <dd className="font-mono text-xs text-[#0F172A]">
                      {new Date(app.expected_return_at).toLocaleString()}
                    </dd>
                  </div>
                  {app.destination && (
                    <div className="sm:col-span-2">
                      <dt className="text-xs text-[#64748B]">Destination</dt>
                      <dd className="text-[#0F172A]">{app.destination}</dd>
                    </div>
                  )}
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-[#64748B]">Reason</dt>
                    <dd className="text-[#0F172A]">{app.reason}</dd>
                  </div>
                </dl>
              </section>

              {/* Status Timeline */}
              <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-3">
                <h2 className="text-base font-semibold text-[#0F172A]">
                  Workflow Timeline
                </h2>
                <ol className="grid gap-3 text-xs sm:grid-cols-2">
                  <li className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                    <p className="font-semibold text-[#0F172A]">Submitted</p>
                    <p className="mt-0.5 font-mono text-[#475569]">
                      {new Date(app.created_at).toLocaleString()}
                    </p>
                  </li>
                  <li className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                    <p className="font-semibold text-[#0F172A]">HOD Decision</p>
                    <p className="mt-0.5 font-mono text-[#475569]">
                      {app.reviewed_at
                        ? new Date(app.reviewed_at).toLocaleString()
                        : 'Pending review'}
                    </p>
                  </li>
                  <li className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                    <p className="font-semibold text-[#0F172A]">Gate Exit</p>
                    <p className="mt-0.5 font-mono text-[#475569]">
                      {app.actual_exit_at
                        ? new Date(app.actual_exit_at).toLocaleString()
                        : 'Not exited'}
                    </p>
                  </li>
                  <li className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                    <p className="font-semibold text-[#0F172A]">Gate Return</p>
                    <p className="mt-0.5 font-mono text-[#475569]">
                      {app.actual_return_at
                        ? new Date(app.actual_return_at).toLocaleString()
                        : 'Not returned'}
                    </p>
                  </li>
                </ol>
              </section>

              {/* Attachments */}
              <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4">
                <h2 className="text-base font-semibold text-[#0F172A]">
                  Supporting Attachments
                </h2>

                {detail.attachments.length === 0 ? (
                  <p className="text-sm text-[#64748B]">
                    No handwritten document or supporting attachment uploaded.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {detail.attachments.map((att) => (
                      <a
                        key={att.id}
                        href={
                          att.download_url ??
                          `/api/v1/student/applications/${app.id}/attachments/${att.id}`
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
                  </div>
                )}

                {app.status === 'PENDING' && (
                  <div className="space-y-2 border-t border-[#E2E8F0] pt-4">
                    <label
                      htmlFor={uploadInputId}
                      className="block text-xs font-semibold text-[#0F172A]"
                    >
                      Attach Additional Document (Allowed while PENDING)
                    </label>
                    {uploadError && (
                      <InlineAlert variant="error">{uploadError}</InlineAlert>
                    )}
                    <div className="flex flex-wrap items-center gap-3">
                      <FileUp
                        className="h-4 w-4 text-[#64748B]"
                        aria-hidden="true"
                      />
                      <input
                        id={uploadInputId}
                        type="file"
                        accept="application/pdf,image/jpeg,image/png"
                        onChange={handleFileSelect}
                        className="min-w-0 flex-1 text-xs text-[#475569]"
                      />
                      {selectedFile && (
                        <button
                          type="button"
                          disabled={uploading}
                          onClick={() => void handleAddAttachment()}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#1E3A8A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0F2942] disabled:opacity-50"
                        >
                          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                          {uploading ? 'Uploading...' : 'Upload'}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </section>

              {/* Gate Logs */}
              {detail.gate_logs.length > 0 && (
                <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-3">
                  <h2 className="text-base font-semibold text-[#0F172A]">
                    Gate Verification Logs
                  </h2>
                  <div className="space-y-2">
                    {detail.gate_logs.map((g) => (
                      <div
                        key={g.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] p-3 text-xs"
                      >
                        <StatusBadge status={g.action_type} />
                        <span className="font-mono text-[#475569]">
                          {g.verification_method}
                          {g.gate_name ? ` • ${g.gate_name}` : ''}
                        </span>
                        <span className="font-mono text-[#64748B]">
                          {new Date(g.recorded_at).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          )
        )}
      </div>
    </StudentPortalLayout>
  );
}
