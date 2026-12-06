import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { WatchmanGateRecord, WatchmanPaginatedResponse } from '../../types/watchman';
import { ApiClientError, apiGet } from '../../lib/apiClient';
import { DataTable, type DataColumn, type PaginationMeta } from '../../components/DataTable';
import { TextInput } from '../../components/FormControls';
import { StatusBadge } from '../../components/StatusBadge';
import { StaffPortalLayout } from '../../components/layouts/StaffPortalLayout';

export function WatchmanExitsPage() {
  const [items, setItems] = useState<WatchmanGateRecord[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | undefined>();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (search.trim()) params.set('search', search.trim());
      const data = await apiGet<WatchmanPaginatedResponse<WatchmanGateRecord>>(
        `/api/v1/watchman/exits?${params.toString()}`,
      );
      setItems(data.items);
      setPagination(data.pagination);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load exit records.');
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const columns: DataColumn<WatchmanGateRecord>[] = [
    {
      key: 'ref',
      header: 'Reference',
      render: (row) => (
        <Link to={`/staff/watchman/verify?pass_code=${row.pass_code}`} className="font-mono text-xs font-semibold text-[#1E3A8A] hover:underline">
          {row.reference_number}
        </Link>
      ),
    },
    {
      key: 'student',
      header: 'Student',
      render: (row) => (
        <div>
          <p className="font-medium text-[#0F172A]">{row.student_name}</p>
          {row.snapshot_roll_number && (
            <p className="text-xs text-[#64748B]">Roll: {row.snapshot_roll_number}</p>
          )}
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      render: (row) => <span className="font-mono text-xs text-[#475569]">{row.outpass_type}</span>,
    },
    {
      key: 'status',
      header: 'Pass Status',
      render: (row) => <StatusBadge status={row.pass_status} />,
    },
    {
      key: 'time',
      header: 'Exited At',
      render: (row) => (
        <span className="font-mono text-xs text-[#475569]">
          {row.exited_at ? new Date(row.exited_at).toLocaleString() : '—'}
        </span>
      ),
    },
    {
      key: 'recorded',
      header: 'Recorded',
      render: (row) => (
        <span className="font-mono text-xs text-[#64748B]">
          {new Date(row.recorded_at).toLocaleString()}
        </span>
      ),
    },
  ];

  return (
    <StaffPortalLayout role="WATCHMAN">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">Exit Records</h1>
            <p className="mt-1 text-sm text-[#475569]">
              Confirmed student campus exits and students currently outside.
            </p>
          </div>
        </div>

        {error && <div className="p-4 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-sm text-[#991B1B]">{error}</div>}

        <TextInput
          label="Search Reference or Student"
          placeholder="PASS-... or student name"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />

        <DataTable
          columns={columns}
          items={items}
          getRowKey={(row) => row.id}
          loading={loading}
          error={error}
          onRetry={() => void loadList()}
          pagination={pagination}
          onPageChange={setPage}
          emptyTitle="No exit records"
          emptyDescription="Confirmed exits will appear here."
          renderMobileCard={(row) => (
            <div className="space-y-1">
              <p className="font-mono text-xs">{row.pass_code}</p>
              <p className="text-sm">{row.student_name}</p>
            </div>
          )}
        />
      </div>
    </StaffPortalLayout>
  );
}