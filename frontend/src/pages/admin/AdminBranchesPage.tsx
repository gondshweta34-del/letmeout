import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Pencil, Plus, Power } from 'lucide-react';
import type { AdminBranchItem, PaginatedResponse } from '../../types/admin';
import { ApiClientError, apiGet, apiPatch, apiPost } from '../../lib/apiClient';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import {
  DataTable,
  type DataColumn,
  type PaginationMeta,
} from '../../components/DataTable';
import { SelectInput, TextInput } from '../../components/FormControls';
import { InlineAlert } from '../../components/InlineAlert';
import { StatusBadge } from '../../components/StatusBadge';
import { StaffPortalLayout } from '../../components/layouts/StaffPortalLayout';
import { useToast } from '../../components/ToastProvider';

export function AdminBranchesPage() {
  const { showToast } = useToast();

  const [items, setItems] = useState<AdminBranchItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | undefined>();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<AdminBranchItem | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [toggleTarget, setToggleTarget] = useState<AdminBranchItem | null>(null);
  const [toggling, setToggling] = useState(false);

  const loadBranches = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (search.trim()) params.set('search', search.trim());
      if (activeFilter) params.set('is_active', activeFilter);

      const data = await apiGet<PaginatedResponse<AdminBranchItem>>(
        `/api/v1/admin/branches?${params.toString()}`,
      );
      setItems(data.items);
      setPagination(data.pagination);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to load branches.',
      );
    } finally {
      setLoading(false);
    }
  }, [page, search, activeFilter]);

  useEffect(() => {
    void loadBranches();
  }, [loadBranches]);

  function openCreate() {
    setEditing(null);
    setCode('');
    setName('');
    setFormError(null);
    setEditorOpen(true);
  }

  function openEdit(branch: AdminBranchItem) {
    setEditing(branch);
    setCode(branch.code);
    setName(branch.name);
    setFormError(null);
    setEditorOpen(true);
  }

  async function handleSave(event?: FormEvent) {
    event?.preventDefault();
    setFormError(null);
    const cleanCode = code.trim().toUpperCase();
    const cleanName = name.trim();
    if (cleanCode.length < 2) {
      setFormError('Branch code must be at least 2 characters.');
      return;
    }
    if (cleanName.length < 2) {
      setFormError('Branch name must be at least 2 characters.');
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await apiPatch(`/api/v1/admin/branches/${editing.id}`, {
          code: cleanCode,
          name: cleanName,
        });
        showToast('Branch updated.', 'success');
      } else {
        await apiPost('/api/v1/admin/branches', {
          code: cleanCode,
          name: cleanName,
          is_active: true,
        });
        showToast('Branch created.', 'success');
      }
      setEditorOpen(false);
      await loadBranches();
    } catch (err) {
      setFormError(
        err instanceof ApiClientError ? err.message : 'Unable to save branch.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive() {
    if (!toggleTarget) return;
    setToggling(true);
    try {
      await apiPatch(`/api/v1/admin/branches/${toggleTarget.id}`, {
        is_active: !toggleTarget.is_active,
      });
      showToast(
        `${toggleTarget.code} ${
          toggleTarget.is_active ? 'deactivated' : 'activated'
        }.`,
        'success',
      );
      setToggleTarget(null);
      await loadBranches();
    } catch (err) {
      showToast(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to update branch status.',
        'error',
      );
    } finally {
      setToggling(false);
    }
  }

  const columns: DataColumn<AdminBranchItem>[] = [
    {
      key: 'code',
      header: 'Code',
      render: (row) => (
        <span className="font-mono text-xs font-bold text-[#0F2942]">
          {row.code}
        </span>
      ),
    },
    {
      key: 'name',
      header: 'Branch Name',
      render: (row) => <span className="font-medium">{row.name}</span>,
    },
    {
      key: 'hod',
      header: 'Active HOD',
      render: (row) =>
        row.active_hod_mapping ? (
          <div>
            <p className="text-sm font-medium text-[#0F172A]">
              {row.active_hod_mapping.full_name}
            </p>
            <p className="text-xs text-[#64748B]">
              {row.active_hod_mapping.email}
            </p>
          </div>
        ) : (
          <span className="text-xs font-medium text-[#92400E]">
            Pending HOD assignment
          </span>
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
      render: (row) => (
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => openEdit(row)}
            className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
          >
            <Pencil className="h-3 w-3" aria-hidden="true" />
            Edit
          </button>
          <button
            type="button"
            onClick={() => setToggleTarget(row)}
            className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-[#475569] hover:bg-[#F8FAFC]"
          >
            <Power className="h-3 w-3" aria-hidden="true" />
            {row.is_active ? 'Deactivate' : 'Activate'}
          </button>
        </div>
      ),
    },
  ];

  return (
    <StaffPortalLayout role="ADMIN">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
              Branch Management
            </h1>
            <p className="mt-1 text-sm text-[#475569]">
              Create and manage academic branches and inspect their resolved
              HODs.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0F2942]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Branch</span>
          </button>
        </div>

        <div className="grid gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4 sm:grid-cols-2">
          <TextInput
            label="Search Code or Name"
            placeholder="e.g. CSE or Computer Science"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <SelectInput
            label="Status"
            placeholder="All Statuses"
            options={[
              { value: 'true', label: 'Active' },
              { value: 'false', label: 'Inactive' },
            ]}
            value={activeFilter}
            onChange={(e) => {
              setActiveFilter(e.target.value);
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
          onRetry={() => void loadBranches()}
          pagination={pagination}
          onPageChange={setPage}
          emptyTitle="No branches created yet"
          emptyDescription="Create academic branches before assigning HODs."
          renderMobileCard={(row) => (
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-xs font-bold text-[#0F2942]">
                    {row.code}
                  </span>
                  <p className="font-semibold text-[#0F172A]">{row.name}</p>
                </div>
                <StatusBadge
                  status={row.is_active ? 'ACTIVE_ENTITY' : 'INACTIVE_ENTITY'}
                />
              </div>
              <p className="text-xs text-[#475569]">
                HOD:{' '}
                {row.active_hod_mapping?.full_name ??
                  'Pending HOD assignment'}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(row)}
                  className="rounded-md border border-[#E2E8F0] px-3 py-1.5 text-xs font-medium"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => setToggleTarget(row)}
                  className="rounded-md border border-[#E2E8F0] px-3 py-1.5 text-xs font-medium"
                >
                  {row.is_active ? 'Deactivate' : 'Activate'}
                </button>
              </div>
            </div>
          )}
        />
      </div>

      <ConfirmDialog
        open={editorOpen}
        title={editing ? 'Edit Branch' : 'Create Branch'}
        confirmLabel={editing ? 'Save Branch' : 'Create Branch'}
        busy={saving}
        onConfirm={() => void handleSave()}
        onCancel={() => setEditorOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-3">
          {formError && <InlineAlert variant="error">{formError}</InlineAlert>}
          <TextInput
            label="Branch Code"
            required
            placeholder="CSE"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            className="font-mono uppercase"
          />
          <TextInput
            label="Branch Name"
            required
            placeholder="Computer Science & Engineering"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </form>
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        title={`${
          toggleTarget?.is_active ? 'Deactivate' : 'Activate'
        } Branch`}
        description={`Confirm status change for ${toggleTarget?.code ?? ''} — ${
          toggleTarget?.name ?? ''
        }.`}
        confirmLabel={toggleTarget?.is_active ? 'Deactivate' : 'Activate'}
        variant={toggleTarget?.is_active ? 'danger' : 'primary'}
        busy={toggling}
        onConfirm={() => void handleToggleActive()}
        onCancel={() => setToggleTarget(null)}
      />
    </StaffPortalLayout>
  );
}
