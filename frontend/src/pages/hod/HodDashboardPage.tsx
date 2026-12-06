import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Layers, RefreshCw } from 'lucide-react';
import type {
  HodApplicationItem,
  HodDashboardSummary,
  HodGateLogItem,
} from '../../types/hod';
import { ApiClientError, apiGet } from '../../lib/apiClient';
import { DataTable, type DataColumn } from '../../components/DataTable';
import { InlineAlert } from '../../components/InlineAlert';
import { StatusBadge } from '../../components/StatusBadge';
import { StaffPortalLayout } from '../../components/layouts/StaffPortalLayout';

const PENDING_COLUMNS: DataColumn<HodApplicationItem>[] = [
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
    header: 'Student',
    render: (row) => (
      <div>
        <p className="font-medium text-[#0F172A]">
          {row.snapshot_student_name}
        </p>
        <p className="text-xs text-[#64748B]">
          {row.snapshot_academic_year}
          {row.snapshot_roll_number ? ` • ${row.snapshot_roll_number}` : ''}
        </p>
      </div>
    ),
  },
  {
    key: 'type',
    header: 'Type',
    render: (row) => (
      <span className="font-mono text-xs text-[#475569]">
        {row.outpass_type}
      </span>
    ),
  },
  {
    key: 'status',
    header: 'Status',
    render: (row) => <StatusBadge status={row.status} />,
  },
];

const GATE_COLUMNS: DataColumn<HodGateLogItem>[] = [
  {
    key: 'ref',
    header: 'Reference',
    render: (row) => (
      <span className="font-mono text-xs font-semibold text-[#0F2942]">
        {row.application.reference_number}
      </span>
    ),
  },
  {
    key: 'student',
    header: 'Student',
    render: (row) => row.application.snapshot_student_name,
  },
  {
    key: 'action',
    header: 'Event',
    render: (row) => <StatusBadge status={row.action_type} />,
  },
  {
    key: 'time',
    header: 'Recorded At',
    render: (row) => (
      <span className="font-mono text-xs text-[#475569]">
        {new Date(row.recorded_at).toLocaleString()}
      </span>
    ),
  },
];

export function HodDashboardPage() {
  const [summary, setSummary] = useState<HodDashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiGet<HodDashboardSummary>(
        '/api/v1/hod/dashboard/summary',
      );
      setSummary(data);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to load HOD dashboard summary.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const counts = summary?.counts_by_status ?? {
    PENDING: 0,
    APPROVED: 0,
    REJECTED: 0,
    EXITED: 0,
    RETURNED: 0,
  };

  return (
    <StaffPortalLayout
      role="HOD"
      unreadNotifications={summary?.unread_notifications_count ?? 0}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
              HOD Dashboard
            </h1>
            <p className="mt-1 text-sm text-[#475569]">
              {summary?.assigned_branch
                ? `Assigned Branch: ${summary.assigned_branch.code} — ${summary.assigned_branch.name}`
                : 'Branch-isolated outpass approvals and gate monitoring.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void loadSummary()}
              disabled={loading}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Refresh
            </button>
            <Link
              to="/staff/hod/applications/pending"
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0F2942]"
            >
              <Layers className="h-4 w-4" aria-hidden="true" />
              Start Swipe Review
            </Link>
          </div>
        </div>

        {error && <InlineAlert variant="error">{error}</InlineAlert>}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { label: 'Pending Review', value: counts.PENDING },
            { label: 'Approved Active', value: counts.APPROVED },
            { label: 'Currently Exited', value: counts.EXITED },
            { label: 'Returned', value: counts.RETURNED },
            { label: 'Rejected', value: counts.REJECTED },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="rounded-xl border border-[#E2E8F0] bg-white p-4"
            >
              <p className="text-xs font-medium text-[#64748B]">{kpi.label}</p>
              <p className="mt-2 font-mono text-2xl font-bold text-[#0F172A]">
                {loading ? '—' : kpi.value}
              </p>
            </div>
          ))}
        </div>

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#0F172A]">
              Pending Queue Preview
            </h2>
            <Link
              to="/staff/hod/applications/pending"
              className="text-xs font-semibold text-[#1E3A8A] hover:underline"
            >
              Open Pending Review &rarr;
            </Link>
          </div>
          <DataTable
            columns={PENDING_COLUMNS}
            items={summary?.pending_preview ?? []}
            getRowKey={(row) => row.id}
            loading={loading}
            emptyTitle="No pending branch applications"
            emptyDescription="New student requests for your branch will appear here."
            renderMobileCard={(row) => (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Link
                    to={`/staff/hod/applications/${row.id}`}
                    className="font-mono text-xs font-semibold text-[#1E3A8A]"
                  >
                    {row.reference_number}
                  </Link>
                  <StatusBadge status={row.status} />
                </div>
                <p className="text-sm font-medium text-[#0F172A]">
                  {row.snapshot_student_name}
                </p>
                <p className="text-xs text-[#64748B]">
                  {row.outpass_type} &bull; {row.snapshot_academic_year}
                </p>
              </div>
            )}
          />
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#0F172A]">
              Recent Branch Gate Activity
            </h2>
            <Link
              to="/staff/hod/gate-activity"
              className="text-xs font-semibold text-[#1E3A8A] hover:underline"
            >
              View Gate Activity &rarr;
            </Link>
          </div>
          <DataTable
            columns={GATE_COLUMNS}
            items={summary?.recent_gate_activity ?? []}
            getRowKey={(row) => row.id}
            loading={loading}
            emptyTitle="No gate activity yet"
            emptyDescription="Exit and return logs for your branch will appear here."
            renderMobileCard={(row) => (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-[#0F2942]">
                    {row.application.reference_number}
                  </span>
                  <StatusBadge status={row.action_type} />
                </div>
                <p className="text-sm font-medium">
                  {row.application.snapshot_student_name}
                </p>
                <p className="font-mono text-xs text-[#64748B]">
                  {new Date(row.recorded_at).toLocaleString()}
                </p>
              </div>
            )}
          />
        </section>
      </div>
    </StaffPortalLayout>
  );
}
