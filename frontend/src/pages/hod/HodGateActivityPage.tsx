import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { HodGateLogItem, HodPaginatedResponse } from '../../types/hod';
import { ApiClientError, apiGet } from '../../lib/apiClient';
import {
  DataTable,
  type DataColumn,
  type PaginationMeta,
} from '../../components/DataTable';
import { SelectInput, TextInput } from '../../components/FormControls';
import { StatusBadge } from '../../components/StatusBadge';
import { StaffPortalLayout } from '../../components/layouts/StaffPortalLayout';

export function HodGateActivityPage() {
  const [items, setItems] = useState<HodGateLogItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | undefined>();
  const [page, setPage] = useState(1);
  const [actionType, setActionType] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (actionType) params.set('action_type', actionType);
      if (search.trim()) params.set('search', search.trim());

      const data = await apiGet<HodPaginatedResponse<HodGateLogItem>>(
        `/api/v1/hod/gate-activity?${params.toString()}`,
      );
      setItems(data.items);
      setPagination(data.pagination);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to load branch gate activity.',
      );
    } finally {
      setLoading(false);
    }
  }, [page, actionType, search]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const columns: DataColumn<HodGateLogItem>[] = [
    {
      key: 'ref',
      header: 'Reference',
      render: (row) => (
        <Link
          to={`/staff/hod/applications/${row.application.id}`}
          className="font-mono text-xs font-semibold text-[#1E3A8A] hover:underline"
        >
          {row.application.reference_number}
        </Link>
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
          {row.application.snapshot_roll_number && (
            <p className="font-mono text-xs text-[#64748B]">
              {row.application.snapshot_roll_number}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      render: (row) => <StatusBadge status={row.action_type} />,
    },
    {
      key: 'watchman',
      header: 'Watchman',
      render: (row) => (
        <span className="text-xs text-[#475569]">
          {row.watchman.full_name}
        </span>
      ),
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

  return (
    <StaffPortalLayout role="HOD">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
            Branch Gate Activity
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Exit and return confirmations for students in your assigned branch.
          </p>
        </div>

        <div className="grid gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4 sm:grid-cols-2">
          <TextInput
            label="Search Reference or Student"
            placeholder="OP-2026-... or name"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <SelectInput
            label="Gate Event"
            placeholder="All Events"
            options={[
              { value: 'EXITED', label: 'EXITED' },
              { value: 'RETURNED', label: 'RETURNED' },
            ]}
            value={actionType}
            onChange={(e) => {
              setActionType(e.target.value);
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
          onRetry={() => void loadLogs()}
          pagination={pagination}
          onPageChange={setPage}
          emptyTitle="No branch gate records"
          emptyDescription="Watchman exit and return events for your branch will appear here."
          renderMobileCard={(row) => (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-[#0F2942]">
                  {row.application.reference_number}
                </span>
                <StatusBadge status={row.action_type} />
              </div>
              <p className="font-medium text-[#0F172A]">
                {row.application.snapshot_student_name}
              </p>
              <p className="font-mono text-xs text-[#64748B]">
                {new Date(row.recorded_at).toLocaleString()}
              </p>
            </div>
          )}
        />
      </div>
    </StaffPortalLayout>
  );
}
