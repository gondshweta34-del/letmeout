import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { GitMerge, Unlink } from 'lucide-react';
import type {
  AdminBranchHodMappingItem,
  AdminBranchItem,
  AdminStaffItem,
  PaginatedResponse,
} from '../../types/admin';
import { ApiClientError, apiGet, apiPatch, apiPost } from '../../lib/apiClient';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import {
  DataTable,
  type DataColumn,
  type PaginationMeta,
} from '../../components/DataTable';
import { SelectInput } from '../../components/FormControls';
import { InlineAlert } from '../../components/InlineAlert';
import { StatusBadge } from '../../components/StatusBadge';
import { StaffPortalLayout } from '../../components/layouts/StaffPortalLayout';
import { useToast } from '../../components/ToastProvider';

export function AdminBranchHodPage() {
  const { showToast } = useToast();

  const [mappings, setMappings] = useState<AdminBranchHodMappingItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | undefined>();
  const [page, setPage] = useState(1);
  const [showActiveOnly, setShowActiveOnly] = useState<'true' | 'false' | ''>('true');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [branches, setBranches] = useState<AdminBranchItem[]>([]);
  const [hods, setHods] = useState<AdminStaffItem[]>([]);

  const [assignOpen, setAssignOpen] = useState(false);
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [selectedHodId, setSelectedHodId] = useState('');
  const [assignError, setAssignError] = useState<string | null>(null);
  const [assigning, setAssigning] = useState(false);

  const [deactivateTarget, setDeactivateTarget] =
    useState<AdminBranchHodMappingItem | null>(null);
  const [deactivating, setDeactivating] = useState(false);

  const loadReferenceOptions = useCallback(async () => {
    try {
      const [branchRes, hodRes] = await Promise.all([
        apiGet<PaginatedResponse<AdminBranchItem>>(
          '/api/v1/admin/branches?is_active=true&limit=100',
        ),
        apiGet<PaginatedResponse<AdminStaffItem>>(
          '/api/v1/admin/staff?role=HOD&is_active=true&limit=100',
        ),
      ]);
      setBranches(branchRes.items);
      setHods(hodRes.items);
    } catch {
      // Handled when opening modal
    }
  }, []);

  const loadMappings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (showActiveOnly) params.set('is_active', showActiveOnly);
      const data = await apiGet<PaginatedResponse<AdminBranchHodMappingItem>>(
        `/api/v1/admin/branch-hod-mappings?${params.toString()}`,
      );
      setMappings(data.items);
      setPagination(data.pagination);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to load Branch-HOD mappings.',
      );
    } finally {
      setLoading(false);
    }
  }, [page, showActiveOnly]);

  useEffect(() => {
    void loadMappings();
    void loadReferenceOptions();
  }, [loadMappings, loadReferenceOptions]);

  async function handleAssign(event?: FormEvent) {
    event?.preventDefault();
    setAssignError(null);
    if (!selectedBranchId || !selectedHodId) {
      setAssignError('Select both a branch and an active HOD.');
      return;
    }

    setAssigning(true);
    try {
      await apiPost('/api/v1/admin/branch-hod-mappings', {
        branch_id: selectedBranchId,
        hod_user_id: selectedHodId,
      });
      showToast('Branch-HOD assignment updated.', 'success');
      setAssignOpen(false);
      setSelectedBranchId('');
      setSelectedHodId('');
      await Promise.all([loadMappings(), loadReferenceOptions()]);
    } catch (err) {
      setAssignError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to assign HOD to branch.',
      );
    } finally {
      setAssigning(false);
    }
  }

  async function handleDeactivate() {
    if (!deactivateTarget) return;
    setDeactivating(true);
    try {
      await apiPatch(
        `/api/v1/admin/branch-hod-mappings/${deactivateTarget.id}/deactivate`,
      );
      showToast(
        `Unassigned ${deactivateTarget.hod_user.full_name} from ${deactivateTarget.branch.code}.`,
        'success',
      );
      setDeactivateTarget(null);
      await Promise.all([loadMappings(), loadReferenceOptions()]);
    } catch (err) {
      showToast(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to deactivate mapping.',
        'error',
      );
    } finally {
      setDeactivating(false);
    }
  }

  const columns: DataColumn<AdminBranchHodMappingItem>[] = [
    {
      key: 'branch',
      header: 'Branch',
      render: (row) => (
        <div>
          <span className="font-mono text-xs font-bold text-[#0F2942]">
            {row.branch.code}
          </span>
          <p className="text-xs text-[#64748B]">{row.branch.name}</p>
        </div>
      ),
    },
    {
      key: 'hod',
      header: 'Assigned HOD',
      render: (row) => (
        <div>
          <p className="font-medium text-[#0F172A]">
            {row.hod_user.full_name}
          </p>
          <p className="text-xs text-[#64748B]">{row.hod_user.email}</p>
        </div>
      ),
    },
    {
      key: 'timeline',
      header: 'Assignment Window',
      render: (row) => (
        <div className="font-mono text-xs text-[#475569]">
          <p>From: {new Date(row.assigned_at).toLocaleString()}</p>
          {row.unassigned_at && (
            <p>Ended: {new Date(row.unassigned_at).toLocaleString()}</p>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <StatusBadge
          status={row.is_active ? 'ACTIVE_ENTITY' : 'INACTIVE_ENTITY'}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) =>
        row.is_active ? (
          <button
            type="button"
            onClick={() => setDeactivateTarget(row)}
            className="inline-flex items-center gap-1 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-1 text-xs font-medium text-[#991B1B] hover:bg-[#FEE2E2]"
          >
            <Unlink className="h-3 w-3" aria-hidden="true" />
            Unassign
          </button>
        ) : (
          <span className="text-xs text-[#94A3B8]">Historical</span>
        ),
    },
  ];

  return (
    <StaffPortalLayout role="ADMIN">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
              Branch-HOD Assignment
            </h1>
            <p className="mt-1 text-sm text-[#475569]">
              Enforces strict 1:1 active HOD-to-branch mapping while preserving
              historical approval records.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setAssignError(null);
              setAssignOpen(true);
            }}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0F2942]"
          >
            <GitMerge className="h-4 w-4" aria-hidden="true" />
            <span>Assign / Reassign HOD</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { value: 'true' as const, label: 'Active Mappings' },
            { value: 'false' as const, label: 'Historical Log' },
            { value: '' as const, label: 'All Mappings' },
          ].map((tab) => (
            <button
              key={tab.label}
              type="button"
              onClick={() => {
                setShowActiveOnly(tab.value);
                setPage(1);
              }}
              className={`min-h-[38px] rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                showActiveOnly === tab.value
                  ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white'
                  : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <DataTable
          columns={columns}
          items={mappings}
          getRowKey={(row) => row.id}
          loading={loading}
          error={error}
          onRetry={() => void loadMappings()}
          pagination={pagination}
          onPageChange={setPage}
          emptyTitle="No Branch-HOD mappings found"
          emptyDescription="Assign an active HOD user to each active branch."
          renderMobileCard={(row) => (
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-xs font-bold text-[#0F2942]">
                    {row.branch.code}
                  </span>
                  <p className="font-semibold text-[#0F172A]">
                    {row.hod_user.full_name}
                  </p>
                  <p className="text-xs text-[#64748B]">{row.hod_user.email}</p>
                </div>
                <StatusBadge
                  status={row.is_active ? 'ACTIVE_ENTITY' : 'INACTIVE_ENTITY'}
                />
              </div>
              {row.is_active && (
                <button
                  type="button"
                  onClick={() => setDeactivateTarget(row)}
                  className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-1.5 text-xs font-medium text-[#991B1B]"
                >
                  Unassign HOD
                </button>
              )}
            </div>
          )}
        />
      </div>

      <ConfirmDialog
        open={assignOpen}
        title="Assign / Reassign Branch HOD"
        description="Assigning a new HOD to a branch automatically archives that branch's prior active mapping. Each active HOD may hold at most one active branch."
        confirmLabel="Save Assignment"
        busy={assigning}
        onConfirm={() => void handleAssign()}
        onCancel={() => setAssignOpen(false)}
      >
        <form onSubmit={handleAssign} className="space-y-3">
          {assignError && (
            <InlineAlert variant="error">{assignError}</InlineAlert>
          )}
          <SelectInput
            label="Active Branch"
            required
            placeholder="Select branch"
            options={branches.map((b) => ({
              value: b.id,
              label: `${b.code} — ${b.name}${
                b.active_hod_mapping
                  ? ` (Current: ${b.active_hod_mapping.full_name})`
                  : ' (Unassigned)'
              }`,
            }))}
            value={selectedBranchId}
            onChange={(e) => setSelectedBranchId(e.target.value)}
          />
          <SelectInput
            label="Active HOD Account"
            required
            placeholder="Select HOD"
            options={hods.map((h) => ({
              value: h.id,
              label: `${h.full_name} (${h.email})${
                h.assigned_branch
                  ? ` — Assigned: ${h.assigned_branch.code}`
                  : ''
              }`,
            }))}
            value={selectedHodId}
            onChange={(e) => setSelectedHodId(e.target.value)}
          />
        </form>
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(deactivateTarget)}
        title="Unassign Branch HOD"
        description={`Deactivating the mapping for ${
          deactivateTarget?.branch.code ?? ''
        } leaves the branch without an active HOD until reassigned.`}
        confirmLabel="Unassign"
        variant="danger"
        busy={deactivating}
        onConfirm={() => void handleDeactivate()}
        onCancel={() => setDeactivateTarget(null)}
      />
    </StaffPortalLayout>
  );
}
