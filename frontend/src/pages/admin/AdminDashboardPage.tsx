import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import type {
  AdminApplicationItem,
  AdminDashboardSummary,
  AdminGateLogItem,
} from '../../types/admin';
import { ApiClientError, apiGet } from '../../lib/apiClient';
import { DataTable, type DataColumn } from '../../components/DataTable';
import { InlineAlert } from '../../components/InlineAlert';
import { StatusBadge } from '../../components/StatusBadge';
import { StaffPortalLayout } from '../../components/layouts/StaffPortalLayout';

const EMPTY_SUMMARY: AdminDashboardSummary = {
  counts_by_status: {
    PENDING: 0,
    APPROVED: 0,
    REJECTED: 0,
    EXITED: 0,
    RETURNED: 0,
  },
  active_branches_count: 0,
  unassigned_branches_count: 0,
  active_staff_counts: { ADMIN: 0, HOD: 0, WATCHMAN: 0 },
  active_students_count: 0,
  recent_applications: [],
  recent_gate_logs: [],
};

const APP_COLUMNS: DataColumn<AdminApplicationItem>[] = [
  {
    key: 'reference',
    header: 'Reference',
    render: (row) => (
      <span className="font-mono text-xs font-semibold text-[#0F2942]">
        {row.reference_number}
      </span>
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
          {row.branch.code} &bull; HOD: {row.assigned_hod.full_name}
        </p>
      </div>
    ),
  },
  {
    key: 'type',
    header: 'Type',
    render: (row) => (
      <span className="text-xs font-medium text-[#475569]">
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

const GATE_COLUMNS: DataColumn<AdminGateLogItem>[] = [
  {
    key: 'reference',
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
    render: (row) => (
      <div>
        <p className="font-medium text-[#0F172A]">
          {row.application.snapshot_student_name}
        </p>
        <p className="text-xs text-[#64748B]">{row.application.branch.code}</p>
      </div>
    ),
  },
  {
    key: 'action',
    header: 'Gate Event',
    render: (row) => <StatusBadge status={row.action_type} />,
  },
  {
    key: 'recorded',
    header: 'Recorded At',
    render: (row) => (
      <span className="font-mono text-xs text-[#475569]">
        {new Date(row.recorded_at).toLocaleString()}
      </span>
    ),
  },
];

export function AdminDashboardPage() {
  const [summary, setSummary] = useState<AdminDashboardSummary>(EMPTY_SUMMARY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiGet<AdminDashboardSummary>(
        '/api/v1/admin/dashboard/summary',
      );
      setSummary(data);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to load Admin dashboard summary.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const kpiCards = [
    { label: 'Pending Outpasses', value: summary.counts_by_status.PENDING },
    { label: 'Approved Active', value: summary.counts_by_status.APPROVED },
    { label: 'Currently Exited', value: summary.counts_by_status.EXITED },
    { label: 'Returned', value: summary.counts_by_status.RETURNED },
    { label: 'Active Branches', value: summary.active_branches_count },
    {
      label: 'Active Staff (A / H / W)',
      value: `${summary.active_staff_counts.ADMIN} / ${summary.active_staff_counts.HOD} / ${summary.active_staff_counts.WATCHMAN}`,
    },
    { label: 'Active Students', value: summary.active_students_count },
    { label: 'Rejected Outpasses', value: summary.counts_by_status.REJECTED },
  ];

  return (
    <StaffPortalLayout role="ADMIN">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
              Admin Dashboard
            </h1>
            <p className="mt-1 text-sm text-[#475569]">
              Institution-wide overview across branches, staff accounts,
              outpasses, and gate activity.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadSummary()}
            disabled={loading}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>
        </div>

        {error && <InlineAlert variant="error">{error}</InlineAlert>}

        {summary.unassigned_branches_count > 0 && (
          <InlineAlert
            variant="warning"
            title={`${summary.unassigned_branches_count} active branch(es) without an assigned HOD`}
          >
            Students cannot register or submit outpasses for unassigned
            branches.{' '}
            <Link
              to="/staff/admin/branch-hod-assignments"
              className="font-semibold underline"
            >
              Assign Branch HODs &rarr;
            </Link>
          </InlineAlert>
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {kpiCards.map((card) => (
            <div
              key={card.label}
              className="rounded-xl border border-[#E2E8F0] bg-white p-4"
            >
              <p className="text-xs font-medium text-[#64748B]">{card.label}</p>
              <p className="mt-2 font-mono text-2xl font-bold text-[#0F172A]">
                {loading ? '—' : card.value}
              </p>
            </div>
          ))}
        </div>

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#0F172A]">
              Recent Outpass Applications
            </h2>
            <Link
              to="/staff/admin/applications"
              className="text-xs font-semibold text-[#1E3A8A] hover:underline"
            >
              View All &rarr;
            </Link>
          </div>
          <DataTable
            columns={APP_COLUMNS}
            items={summary.recent_applications}
            getRowKey={(row) => row.id}
            loading={loading}
            emptyTitle="No applications yet"
            emptyDescription="Submitted student outpass applications will appear here."
            renderMobileCard={(row) => (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-[#0F2942]">
                    {row.reference_number}
                  </span>
                  <StatusBadge status={row.status} />
                </div>
                <p className="text-sm font-medium text-[#0F172A]">
                  {row.snapshot_student_name}
                </p>
                <p className="text-xs text-[#64748B]">
                  {row.branch.code} &bull; {row.outpass_type}
                </p>
              </div>
            )}
          />
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#0F172A]">
              Recent Gate Activity
            </h2>
            <Link
              to="/staff/admin/gate-logs"
              className="text-xs font-semibold text-[#1E3A8A] hover:underline"
            >
              View Gate Records &rarr;
            </Link>
          </div>
          <DataTable
            columns={GATE_COLUMNS}
            items={summary.recent_gate_logs}
            getRowKey={(row) => row.id}
            loading={loading}
            emptyTitle="No gate records yet"
            emptyDescription="Watchman-confirmed exits and returns will appear here."
            renderMobileCard={(row) => (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-[#0F2942]">
                    {row.application.reference_number}
                  </span>
                  <StatusBadge status={row.action_type} />
                </div>
                <p className="text-sm font-medium text-[#0F172A]">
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
