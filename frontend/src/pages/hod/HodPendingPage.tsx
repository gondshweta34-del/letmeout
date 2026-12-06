import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Layers, Table2 } from 'lucide-react';
import type { HodApplicationItem, HodPaginatedResponse } from '../../types/hod';
import { ApiClientError, apiGet, apiPost } from '../../lib/apiClient';
import { DataTable, type DataColumn } from '../../components/DataTable';
import {
  HodApproveConfirmDialog,
  HodRejectConfirmDialog,
} from '../../components/hod/HodDecisionDialogs';
import { InlineAlert } from '../../components/InlineAlert';
import { StatusBadge } from '../../components/StatusBadge';
import { SwipeReviewDeck } from '../../components/SwipeReviewDeck';
import { StaffPortalLayout } from '../../components/layouts/StaffPortalLayout';
import { useToast } from '../../components/ToastProvider';

export function HodPendingPage() {
  const { showToast } = useToast();
  const [viewMode, setViewMode] = useState<'SWIPE' | 'TABLE'>('SWIPE');
  const [items, setItems] = useState<HodApplicationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Table-mode decision dialogs
  const [approveTarget, setApproveTarget] = useState<HodApplicationItem | null>(
    null,
  );
  const [rejectTarget, setRejectTarget] = useState<HodApplicationItem | null>(
    null,
  );
  const [busy, setBusy] = useState(false);

  const loadPending = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiGet<HodPaginatedResponse<HodApplicationItem>>(
        '/api/v1/hod/applications?status=PENDING&limit=50',
      );
      setItems(data.items);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to load pending applications.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPending();
  }, [loadPending]);

  async function handleApprove(applicationId: string, remarks?: string) {
    setBusy(true);
    try {
      await apiPost(`/api/v1/hod/applications/${applicationId}/approve`, {
        remarks,
      });
      showToast('Outpass approved and QR pass issued.', 'success');
      setItems((prev) => prev.filter((item) => item.id !== applicationId));
      setApproveTarget(null);
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : 'Unable to approve application.';
      showToast(msg, 'error');
      throw err;
    } finally {
      setBusy(false);
    }
  }

  async function handleReject(applicationId: string, rejectionReason: string) {
    setBusy(true);
    try {
      await apiPost(`/api/v1/hod/applications/${applicationId}/reject`, {
        rejection_reason: rejectionReason,
      });
      showToast('Outpass application rejected.', 'info');
      setItems((prev) => prev.filter((item) => item.id !== applicationId));
      setRejectTarget(null);
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : 'Unable to reject application.';
      showToast(msg, 'error');
      throw err;
    } finally {
      setBusy(false);
    }
  }

  const columns: DataColumn<HodApplicationItem>[] = [
    {
      key: 'ref',
      header: 'Reference',
      render: (row) => (
        <Link
          to={`/staff/hod/applications/${row.id}`}
          className="font-mono text-xs font-semibold text-[#1E3A8A] hover:underline"
        >
          {row.reference_number}
        </Link>
      ),
    },
    {
      key: 'student',
      header: 'Student Snapshot',
      render: (row) => (
        <div>
          <p className="font-medium text-[#0F172A]">
            {row.snapshot_student_name}
          </p>
          <p className="text-xs text-[#64748B]">
            Father: {row.snapshot_father_name} &bull; {row.snapshot_academic_year}
          </p>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Type & Window',
      render: (row) => (
        <div className="text-xs">
          <p className="font-mono font-semibold text-[#1E3A8A]">
            {row.outpass_type}
          </p>
          <p className="font-mono text-[#64748B]">
            {new Date(row.departure_at).toLocaleString()}
          </p>
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Decision',
      render: (row) => (
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setApproveTarget(row)}
            className="rounded-md bg-[#166534] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#14532D]"
          >
            Approve
          </button>
          <button
            type="button"
            onClick={() => setRejectTarget(row)}
            className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-1 text-xs font-semibold text-[#991B1B] hover:bg-[#FEE2E2]"
          >
            Reject
          </button>
          <Link
            to={`/staff/hod/applications/${row.id}`}
            className="rounded-md border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
          >
            Details
          </Link>
        </div>
      ),
    },
  ];

  return (
    <StaffPortalLayout role="HOD">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
              Pending Applications
            </h1>
            <p className="mt-1 text-sm text-[#475569]">
              Review branch-scoped pending requests via GSAP Swipe Deck or
              accessible table view.
            </p>
          </div>

          <div
            role="group"
            aria-label="Review view mode"
            className="inline-flex rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] p-1"
          >
            <button
              type="button"
              onClick={() => setViewMode('SWIPE')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                viewMode === 'SWIPE'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#475569]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              Swipe Review
            </button>
            <button
              type="button"
              onClick={() => setViewMode('TABLE')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                viewMode === 'TABLE'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#475569]'
              }`}
            >
              <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
              Table / List
            </button>
          </div>
        </div>

        {error && (
          <InlineAlert variant="error" title="Failed to load pending queue">
            <div className="flex items-center justify-between gap-2">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => void loadPending()}
                className="rounded border border-[#FECACA] bg-white px-2.5 py-1 text-xs font-semibold text-[#991B1B]"
              >
                Retry
              </button>
            </div>
          </InlineAlert>
        )}

        {viewMode === 'SWIPE' ? (
          loading ? (
            <div className="mx-auto h-96 max-w-lg animate-pulse rounded-2xl bg-[#F1F5F9]" />
          ) : (
            <SwipeReviewDeck
              items={items}
              onApprove={handleApprove}
              onReject={handleReject}
            />
          )
        ) : (
          <DataTable
            columns={columns}
            items={items}
            getRowKey={(row) => row.id}
            loading={loading}
            emptyTitle="No pending applications"
            emptyDescription="All outpass requests for your branch have been reviewed."
            renderMobileCard={(row) => (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <Link
                    to={`/staff/hod/applications/${row.id}`}
                    className="font-mono text-xs font-semibold text-[#1E3A8A]"
                  >
                    {row.reference_number}
                  </Link>
                  <StatusBadge status={row.status} />
                </div>
                <p className="font-semibold text-[#0F172A]">
                  {row.snapshot_student_name}
                </p>
                <p className="text-xs text-[#64748B]">
                  {row.outpass_type} &bull; {row.snapshot_academic_year}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setApproveTarget(row)}
                    className="rounded-md bg-[#166534] px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => setRejectTarget(row)}
                    className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-1.5 text-xs font-semibold text-[#991B1B]"
                  >
                    Reject
                  </button>
                  <Link
                    to={`/staff/hod/applications/${row.id}`}
                    className="rounded-md border border-[#E2E8F0] px-3 py-1.5 text-xs font-medium"
                  >
                    Details
                  </Link>
                </div>
              </div>
            )}
          />
        )}
      </div>

      {approveTarget && (
        <HodApproveConfirmDialog
          open={Boolean(approveTarget)}
          studentName={approveTarget.snapshot_student_name}
          referenceNumber={approveTarget.reference_number}
          busy={busy}
          onConfirm={(remarks) =>
            void handleApprove(approveTarget.id, remarks).catch(() => undefined)
          }
          onCancel={() => setApproveTarget(null)}
        />
      )}

      {rejectTarget && (
        <HodRejectConfirmDialog
          open={Boolean(rejectTarget)}
          studentName={rejectTarget.snapshot_student_name}
          referenceNumber={rejectTarget.reference_number}
          busy={busy}
          onConfirm={(reason) =>
            void handleReject(rejectTarget.id, reason).catch(() => undefined)
          }
          onCancel={() => setRejectTarget(null)}
        />
      )}
    </StaffPortalLayout>
  );
}
