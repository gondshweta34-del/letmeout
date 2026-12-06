import { useCallback, useEffect, useState } from 'react';
import { Code2 } from 'lucide-react';
import type { AdminAuditLogItem, PaginatedResponse } from '../../types/admin';
import { ApiClientError, apiGet } from '../../lib/apiClient';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import {
  DataTable,
  type DataColumn,
  type PaginationMeta,
} from '../../components/DataTable';
import { SelectInput, TextInput } from '../../components/FormControls';
import { StaffPortalLayout } from '../../components/layouts/StaffPortalLayout';

function formatMetadata(meta: Record<string, unknown> | string): string {
  if (typeof meta === 'string') {
    try {
      return JSON.stringify(JSON.parse(meta), null, 2);
    } catch {
      return meta;
    }
  }
  return JSON.stringify(meta, null, 2);
}

export function AdminAuditLogsPage() {
  const [items, setItems] = useState<AdminAuditLogItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | undefined>();
  const [page, setPage] = useState(1);

  const [actorType, setActorType] = useState('');
  const [action, setAction] = useState('');
  const [entityType, setEntityType] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [inspectLog, setInspectLog] = useState<AdminAuditLogItem | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '25' });
      if (actorType) params.set('actor_type', actorType);
      if (action.trim()) params.set('action', action.trim());
      if (entityType.trim()) params.set('entity_type', entityType.trim());

      const data = await apiGet<PaginatedResponse<AdminAuditLogItem>>(
        `/api/v1/admin/audit-logs?${params.toString()}`,
      );
      setItems(data.items);
      setPagination(data.pagination);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to load audit logs.',
      );
    } finally {
      setLoading(false);
    }
  }, [page, actorType, action, entityType]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const columns: DataColumn<AdminAuditLogItem>[] = [
    {
      key: 'timestamp',
      header: 'Timestamp',
      render: (row) => (
        <span className="font-mono text-xs text-[#475569]">
          {new Date(row.created_at).toLocaleString()}
        </span>
      ),
    },
    {
      key: 'actor',
      header: 'Actor',
      render: (row) => (
        <span className="rounded bg-[#F1F5F9] px-2 py-0.5 font-mono text-xs font-semibold text-[#0F2942]">
          {row.actor_type}
        </span>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      render: (row) => (
        <span className="font-mono text-xs font-semibold text-[#1E3A8A]">
          {row.action}
        </span>
      ),
    },
    {
      key: 'entity',
      header: 'Target Entity',
      render: (row) => (
        <span className="font-mono text-xs text-[#475569]">
          {row.entity_type}
          {row.entity_id ? ` (${row.entity_id.slice(0, 8)}...)` : ''}
        </span>
      ),
    },
    {
      key: 'ip',
      header: 'IP',
      render: (row) => (
        <span className="font-mono text-xs text-[#64748B]">
          {row.ip_address ?? '—'}
        </span>
      ),
    },
    {
      key: 'meta',
      header: 'Metadata',
      render: (row) => (
        <button
          type="button"
          onClick={() => setInspectLog(row)}
          className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
        >
          <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
          Inspect JSON
        </button>
      ),
    },
  ];

  return (
    <StaffPortalLayout role="ADMIN">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
            Audit Logs
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Append-only security and compliance audit trail across all actors.
          </p>
        </div>

        <div className="grid gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4 sm:grid-cols-3">
          <SelectInput
            label="Actor Type"
            placeholder="All Actors"
            options={[
              { value: 'ADMIN', label: 'ADMIN' },
              { value: 'HOD', label: 'HOD' },
              { value: 'WATCHMAN', label: 'WATCHMAN' },
              { value: 'STUDENT', label: 'STUDENT' },
              { value: 'SYSTEM', label: 'SYSTEM' },
            ]}
            value={actorType}
            onChange={(e) => {
              setActorType(e.target.value);
              setPage(1);
            }}
          />
          <TextInput
            label="Action"
            placeholder="e.g. AUTH_LOGIN_SUCCESS"
            value={action}
            onChange={(e) => {
              setAction(e.target.value);
              setPage(1);
            }}
          />
          <TextInput
            label="Entity Type"
            placeholder="e.g. staff_users"
            value={entityType}
            onChange={(e) => {
              setEntityType(e.target.value);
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
          emptyTitle="No audit logs match filters"
          emptyDescription="Security and workflow audit entries will appear here."
          renderMobileCard={(row) => (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-[#1E3A8A]">
                  {row.action}
                </span>
                <span className="rounded bg-[#F1F5F9] px-2 py-0.5 font-mono text-[11px] font-semibold">
                  {row.actor_type}
                </span>
              </div>
              <p className="font-mono text-xs text-[#64748B]">
                {row.entity_type} &bull;{' '}
                {new Date(row.created_at).toLocaleString()}
              </p>
              <button
                type="button"
                onClick={() => setInspectLog(row)}
                className="rounded-md border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium"
              >
                Inspect JSON
              </button>
            </div>
          )}
        />
      </div>

      <ConfirmDialog
        open={Boolean(inspectLog)}
        title={inspectLog?.action ?? 'Audit Metadata'}
        confirmLabel="Close"
        cancelLabel="Dismiss"
        onConfirm={() => setInspectLog(null)}
        onCancel={() => setInspectLog(null)}
      >
        {inspectLog && (
          <div className="space-y-2 text-xs">
            <p className="font-mono text-[#475569]">
              Actor: {inspectLog.actor_type}{' '}
              {inspectLog.actor_id ? `(${inspectLog.actor_id})` : ''}
            </p>
            <p className="font-mono text-[#475569]">
              Entity: {inspectLog.entity_type}{' '}
              {inspectLog.entity_id ? `(${inspectLog.entity_id})` : ''}
            </p>
            <pre className="max-h-64 overflow-auto rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 font-mono text-xs text-[#0F172A]">
              {formatMetadata(inspectLog.metadata)}
            </pre>
          </div>
        )}
      </ConfirmDialog>
    </StaffPortalLayout>
  );
}
