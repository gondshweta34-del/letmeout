import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { HodApplicationItem, HodPaginatedResponse } from '../../types/hod';
import { ApiClientError, apiGet } from '../../lib/apiClient';
import {
  DataTable,
  type DataColumn,
  type PaginationMeta,
} from '../../components/DataTable';
import { SelectInput, TextInput } from '../../components/FormControls';
import { StatusBadge } from '../../components/StatusBadge';
import { StaffPortalLayout } from '../../components/layouts/StaffPortalLayout';

export interface HodStatusListPageProps {
  mode: 'APPROVED' | 'REJECTED';
}

export function HodStatusListPage({ mode }: HodStatusListPageProps) {
  const [items, setItems] = useState<HodApplicationItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | undefined>();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>(mode);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setStatusFilter(mode);
    setPage(1);
  }, [mode]);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '20',
        status: statusFilter,
      });
      if (search.trim()) params.set('search', search.trim());

      const data = await apiGet<HodPaginatedResponse<HodApplicationItem>>(
        `/api/v1/hod/applications?${params.toString()}`,
      );
      setItems(data.items);
      setPagination(data.pagination);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to load applications.',
      );
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, search]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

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
      key: 'info',
      header: mode === 'APPROVED' ? 'Pass Status' : 'Rejection Reason',
      render: (row) =>
        mode === 'APPROVED' ? (
          row.qr_pass_summary ? (
            <StatusBadge status={row.qr_pass_summary.pass_status} />
          ) : (
            <span className="text-xs text-[#64748B]">—</span>
          )
        ) : (
          <span className="line-clamp-2 max-w-xs text-xs text-[#991B1B]">
            {row.rejection_reason ?? '—'}
          </span>
        ),
    },
    {
      key: 'status',
      header: 'Application Status',
      render: (row) => <StatusBadge status={row.status} />,
    },
  ];

  return (
    <StaffPortalLayout role="HOD">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
            {mode === 'APPROVED'
              ? 'Approved Applications'
              : 'Rejected Applications'}
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            {mode === 'APPROVED'
              ? 'Branch-scoped outpasses approved with issued QR passes.'
              : 'Branch-scoped outpasses rejected with recorded reasons.'}
          </p>
        </div>

        <div className="grid gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4 sm:grid-cols-2">
          <TextInput
            label="Search Reference or Student"
            placeholder="OP-2026-... or student name"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          {mode === 'APPROVED' && (
            <SelectInput
              label="Lifecycle Stage"
              options={[
                { value: 'APPROVED', label: 'APPROVED (Awaiting Exit)' },
                { value: 'EXITED', label: 'EXITED (Outside Campus)' },
                { value: 'RETURNED', label: 'RETURNED (Completed)' },
              ]}
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            />
          )}
        </div>

        <DataTable
          columns={columns}
          items={items}
          getRowKey={(row) => row.id}
          loading={loading}
          error={error}
          onRetry={() => void loadList()}
          pagination={pagination}
          onPageChange={setPage}
          emptyTitle={`No ${mode.toLowerCase()} applications`}
          emptyDescription="Matching branch records will appear here."
          renderMobileCard={(row) => (
            <div className="space-y-2">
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
              {mode === 'REJECTED' && row.rejection_reason && (
                <p className="text-xs text-[#991B1B]">{row.rejection_reason}</p>
              )}
              {mode === 'APPROVED' && row.qr_pass_summary && (
                <StatusBadge status={row.qr_pass_summary.pass_status} />
              )}
            </div>
          )}
        />
      </div>
    </StaffPortalLayout>
  );
}
