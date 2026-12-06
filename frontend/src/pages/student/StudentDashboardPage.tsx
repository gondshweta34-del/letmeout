import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FilePlus2, QrCode, RefreshCw, User } from 'lucide-react';
import type {
  StudentApplicationItem,
  StudentDashboardSummary,
} from '../../types/student';
import { useStudentAuth } from '../../contexts/StudentAuthContext';
import { ApiClientError, apiGet } from '../../lib/apiClient';
import { DataTable, type DataColumn } from '../../components/DataTable';
import { ReadOnlyResolvedField } from '../../components/FormControls';
import { InlineAlert } from '../../components/InlineAlert';
import { StatusBadge } from '../../components/StatusBadge';
import { StudentPortalLayout } from '../../components/layouts/StudentPortalLayout';

const APP_COLUMNS: DataColumn<StudentApplicationItem>[] = [
  {
    key: 'ref',
    header: 'Reference',
    render: (row) => (
      <Link
        to={`/student/applications/${row.id}`}
        className="font-mono text-xs font-semibold text-[#1E3A8A] hover:underline"
      >
        {row.reference_number}
      </Link>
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
    key: 'departure',
    header: 'Departure',
    render: (row) => (
      <span className="font-mono text-xs text-[#475569]">
        {new Date(row.departure_at).toLocaleString()}
      </span>
    ),
  },
  {
    key: 'status',
    header: 'Status',
    render: (row) => <StatusBadge status={row.status} />,
  },
  {
    key: 'actions',
    header: 'Actions',
    render: (row) => (
      <div className="flex items-center gap-2">
        <Link
          to={`/student/applications/${row.id}`}
          className="rounded-md border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
        >
          Details
        </Link>
        {(row.status === 'APPROVED' ||
          row.status === 'EXITED' ||
          row.status === 'RETURNED') && (
          <Link
            to={`/student/pass/${row.id}`}
            className="inline-flex items-center gap-1 rounded-md bg-[#1E3A8A] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#0F2942]"
          >
            <QrCode className="h-3 w-3" aria-hidden="true" />
            Pass
          </Link>
        )}
      </div>
    ),
  },
];

export function StudentDashboardPage() {
  const { student } = useStudentAuth();
  const [summary, setSummary] = useState<StudentDashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState(false);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    setPhotoError(false);
    try {
      const data = await apiGet<StudentDashboardSummary>(
        '/api/v1/student/dashboard/summary',
      );
      setSummary(data);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to load student dashboard.',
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
    <StudentPortalLayout
      unreadNotifications={summary?.unread_notifications_count ?? 0}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
              Student Dashboard
            </h1>
            <p className="mt-1 text-sm text-[#475569]">
              Apply for outpasses, check approvals, and open your digital QR
              pass.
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
              to="/student/apply"
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0F2942]"
            >
              <FilePlus2 className="h-4 w-4" aria-hidden="true" />
              Apply for Outpass
            </Link>
          </div>
        </div>

        {error && <InlineAlert variant="error">{error}</InlineAlert>}

        {summary && !summary.profile.profile_photo_url && (
          <InlineAlert
            variant="warning"
            title="Profile photo required before applying"
          >
            You must upload a profile photo before submitting an outpass
            application.{' '}
            <Link to="/student/profile" className="font-semibold underline">
              Upload Photo in My Profile &rarr;
            </Link>
          </InlineAlert>
        )}

        {/* Identity & Auto-Resolved HOD Banner */}
        {summary && (
          <div className="grid gap-4 rounded-xl border border-[#E2E8F0] bg-white p-5 sm:grid-cols-12 sm:items-center">
            <div className="flex items-center gap-4 sm:col-span-7">
              {summary.profile.profile_photo_url && !photoError ? (
                <img
                  src={summary.profile.profile_photo_url}
                  alt={summary.profile.full_name}
                  onError={() => setPhotoError(true)}
                  className="h-16 w-16 shrink-0 rounded-xl border border-[#E2E8F0] object-cover"
                />
              ) : (
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-[#F1F5F9] text-[#64748B]">
                  <User className="h-7 w-7" aria-hidden="true" />
                </div>
              )}
              <div className="min-w-0 space-y-0.5">
                <p className="font-mono text-xs font-semibold text-[#1E3A8A]">
                  {student?.login_code ?? '—'}
                </p>
                <p className="truncate text-lg font-bold text-[#0F172A]">
                  {summary.profile.full_name}
                </p>
                <p className="text-xs text-[#475569]">
                  {summary.profile.branch.code} — {summary.profile.branch.name}{' '}
                  &bull; {summary.profile.academic_year}
                </p>
              </div>
            </div>

            <div className="sm:col-span-5">
              <ReadOnlyResolvedField
                label="Assigned Branch HOD"
                value={summary.resolved_hod?.full_name ?? null}
                emptyText="Pending HOD assignment"
              />
            </div>
          </div>
        )}

        {/* Real KPIs */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { label: 'Pending', value: counts.PENDING },
            { label: 'Approved', value: counts.APPROVED },
            { label: 'Exited', value: counts.EXITED },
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
              Recent Outpass Applications
            </h2>
            <Link
              to="/student/applications"
              className="text-xs font-semibold text-[#1E3A8A] hover:underline"
            >
              View All &rarr;
            </Link>
          </div>
          <DataTable
            columns={APP_COLUMNS}
            items={summary?.recent_applications ?? []}
            getRowKey={(row) => row.id}
            loading={loading}
            emptyTitle="No outpass applications yet"
            emptyDescription="Submit your first outpass request using the Apply button above."
            renderMobileCard={(row) => (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <Link
                    to={`/student/applications/${row.id}`}
                    className="font-mono text-xs font-semibold text-[#1E3A8A] hover:underline"
                  >
                    {row.reference_number}
                  </Link>
                  <StatusBadge status={row.status} />
                </div>
                <p className="text-xs text-[#475569]">
                  {row.outpass_type} &bull;{' '}
                  {new Date(row.departure_at).toLocaleString()}
                </p>
                <div className="flex gap-2">
                  <Link
                    to={`/student/applications/${row.id}`}
                    className="rounded-md border border-[#E2E8F0] px-3 py-1.5 text-xs font-medium"
                  >
                    Details
                  </Link>
                  {(row.status === 'APPROVED' ||
                    row.status === 'EXITED' ||
                    row.status === 'RETURNED') && (
                    <Link
                      to={`/student/pass/${row.id}`}
                      className="rounded-md bg-[#1E3A8A] px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Digital Pass
                    </Link>
                  )}
                </div>
              </div>
            )}
          />
        </section>
      </div>
    </StudentPortalLayout>
  );
}
