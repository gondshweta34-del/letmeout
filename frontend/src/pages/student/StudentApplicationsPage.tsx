import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { QrCode } from 'lucide-react';
import type { ApplicationStatus, OutpassType } from '../../types/domain';
import type {
  StudentApplicationItem,
  StudentPaginatedResponse,
} from '../../types/student';
import { ApiClientError, apiGet } from '../../lib/apiClient';
import {
  DataTable,
  type DataColumn,
  type PaginationMeta,
} from '../../components/DataTable';
import { SelectInput, TextInput } from '../../components/FormControls';
import { StatusBadge } from '../../components/StatusBadge';
import { StudentPortalLayout } from '../../components/layouts/StudentPortalLayout';

const STATUS_OPTIONS: Array<{ value: ApplicationStatus; label: ApplicationStatus }> = [
  { value: 'PENDING', label: 'PENDING' },
  { value: 'APPROVED', label: 'APPROVED' },
  { value: 'REJECTED', label: 'REJECTED' },
  { value: 'EXITED', label: 'EXITED' },
  { value: 'RETURNED', label: 'RETURNED' },
];

const TYPE_OPTIONS: Array<{ value: OutpassType; label: OutpassType }> = [
  { value: 'TEMPORARY', label: 'TEMPORARY' },
  { value: 'FULL_DAY', label: 'FULL_DAY' },
];

export function StudentApplicationsPage() {
  const [items, setItems] = useState<StudentApplicationItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | undefined>();
  const [page, setPage] = useState(1);

  const [status, setStatus] = useState('');
  const [outpassType, setOutpassType] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadApplications = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (status) params.set('status', status);
      if (outpassType) params.set('outpass_type', outpassType);
      if (search.trim()) params.set('search', search.trim());

      const data = await apiGet<StudentPaginatedResponse<StudentApplicationItem>>(
        `/api/v1/student/applications?${params.toString()}`,
      );
      setItems(data.items);
      setPagination(data.pagination);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to load your applications.',
      );
    } finally {
      setLoading(false);
    }
  }, [page, status, outpassType, search]);

  useEffect(() => {
    void loadApplications();
  }, [loadApplications]);

  const columns: DataColumn<StudentApplicationItem>[] = [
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
      key: 'window',
      header: 'Requested Window',
      render: (row) => (
        <div className="font-mono text-xs text-[#475569]">
          <p>{new Date(row.departure_at).toLocaleString()}</p>
          <p className="text-[#64748B]">
            &rarr; {new Date(row.expected_return_at).toLocaleString()}
          </p>
        </div>
      ),
    },
    {
      key: 'hod',
      header: 'Assigned HOD',
      render: (row) => (
        <span className="text-xs text-[#475569]">
          {row.assigned_hod.full_name}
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
        <div className="flex flex-wrap gap-1.5">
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
              Digital Pass
            </Link>
          )}
        </div>
      ),
    },
  ];

  return (
    <StudentPortalLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
              My Applications
            </h1>
            <p className="mt-1 text-sm text-[#475569]">
              Track status timelines and open your digital QR pass once
              approved.
            </p>
          </div>
          <Link
            to="/student/apply"
            className="inline-flex min-h-[40px] items-center rounded-lg bg-[#1E3A8A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0F2942]"
          >
            Apply for Outpass
          </Link>
        </div>

        <div className="grid gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4 sm:grid-cols-3">
          <TextInput
            label="Search Reference Number"
            placeholder="OP-2026-..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <SelectInput
            label="Status"
            placeholder="All Statuses"
            options={STATUS_OPTIONS}
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          />
          <SelectInput
            label="Outpass Type"
            placeholder="All Types"
            options={TYPE_OPTIONS}
            value={outpassType}
            onChange={(e) => {
              setOutpassType(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <DataTable
          columns={columns}
          items={items}
          getRowKey={(row) => row.id}
          loading={loading}
          error={error}
          onRetry={() => void loadApplications()}
          pagination={pagination}
          onPageChange={setPage}
          emptyTitle="No matching outpass applications"
          emptyDescription="Submit an outpass application or clear your search filters."
          renderMobileCard={(row) => (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-[#0F2942]">
                  {row.reference_number}
                </span>
                <StatusBadge status={row.status} />
              </div>
              <p className="text-xs text-[#475569]">
                {row.outpass_type} &bull; HOD: {row.assigned_hod.full_name}
              </p>
              <p className="font-mono text-xs text-[#64748B]">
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
      </div>
    </StudentPortalLayout>
  );
}
