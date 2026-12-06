import { useCallback, useEffect, useState } from 'react';
import type {
  AdminBranchItem,
  AdminGateLogItem,
  PaginatedResponse,
} from '../../types/admin';
import { ApiClientError, apiGet } from '../../lib/apiClient';
import {
  DataTable,
  type DataColumn,
  type PaginationMeta,
} from '../../components/DataTable';
import { SelectInput, TextInput } from '../../components/FormControls';
import { StatusBadge } from '../../components/StatusBadge';
import { StaffPortalLayout } from '../../components/layouts/StaffPortalLayout';

export function AdminGateLogsPage() {
  const [items, setItems] = useState<AdminGateLogItem[]>([]);
  const [branches, setBranches] = useState<AdminBranchItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | undefined>();
  const [page, setPage] = useState(1);

  const [branchId, setBranchId] = useState('');
  const [actionType, setActionType] = useState('');
  const [method, setMethod] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void apiGet<PaginatedResponse<AdminBranchItem>>(
      '/api/v1/admin/branches?limit=100',
    )
      .then((res) => setBranches(res.items))
      .catch(() => undefined);
  }, []);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (branchId) params.set('branch_id', branchId);
      if (actionType) params.set('action_type', actionType);
      if (method) params.set('verification_method', method);
      if (search.trim()) params.set('search', search.trim());

      const data = await apiGet<PaginatedResponse<AdminGateLogItem>>(
        `/api/v1/admin/gate-logs?${params.toString()}`,
      );
      setItems(data.items);
      setPagination(data.pagination);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to load gate records.',
      );
    } finally {
      setLoading(false);
    }
  }, [page, branchId, actionType, method, search]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const columns: DataColumn<AdminGateLogItem>[] = [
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
      render: (row) => (
        <div>
          <p className="font-medium">{row.application.snapshot_student_name}</p>
          <p className="text-xs text-[#64748B]">{row.application.branch.code}</p>
        </div>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      render: (row) => <StatusBadge status={row.action_type} />,
    },
    {
      key: 'method',
      header: 'Method',
      render: (row) => (
        <span className="font-mono text-xs text-[#475569]">
          {row.verification_method}
        </span>
      ),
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
    <StaffPortalLayout role="ADMIN">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
            Gate Records
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Immutable record of Watchman-confirmed campus exits and returns.
          </p>
        </div>

        <div className="grid gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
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
            label="Branch"
            placeholder="All Branches"
            options={branches.map((b) => ({
              value: b.id,
              label: `${b.code} — ${b.name}`,
            }))}
            value={branchId}
            onChange={(e) => {
              setBranchId(e.target.value);
              setPage(1);
            }}
          />
          <SelectInput
            label="Gate Action"
            placeholder="All Actions"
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
          <SelectInput
            label="Verification Method"
            placeholder="All Methods"
            options={[
              { value: 'QR_SCAN', label: 'QR_SCAN' },
              { value: 'MANUAL_PASS_CODE', label: 'MANUAL_PASS_CODE' },
            ]}
            value={method}
            onChange={(e) => {
              setMethod(e.target.value);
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
          emptyTitle="No gate records found"
          emptyDescription="Confirmed exit and return events will appear here."
          renderMobileCard={(row) => (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-[#0F2942]">
                  {row.application.reference_number}
                </span>
                <StatusBadge status={row.action_type} />
              </div>
              <p className="text-sm font-medium text-[#0F172A]">
                {row.application.snapshot_student_name} (
                {row.application.branch.code})
              </p>
              <p className="text-xs text-[#64748B]">
                By {row.watchman.full_name} &bull; {row.verification_method}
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
