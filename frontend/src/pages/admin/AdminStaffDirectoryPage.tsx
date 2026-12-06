import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { KeyRound, Plus, Power, Pencil } from 'lucide-react';
import type { StaffRole } from '../../types/domain';
import type { AdminStaffItem, PaginatedResponse } from '../../types/admin';
import { ApiClientError, apiGet, apiPatch, apiPost } from '../../lib/apiClient';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import {
  DataTable,
  type DataColumn,
  type PaginationMeta,
} from '../../components/DataTable';
import {
  PasswordInput,
  SelectInput,
  TextInput,
} from '../../components/FormControls';
import { InlineAlert } from '../../components/InlineAlert';
import { StatusBadge } from '../../components/StatusBadge';
import { StaffPortalLayout } from '../../components/layouts/StaffPortalLayout';
import { useToast } from '../../components/ToastProvider';

export interface AdminStaffDirectoryPageProps {
  lockedRole?: StaffRole;
}

const ROLE_OPTIONS = [
  { value: 'ADMIN', label: 'ADMIN' },
  { value: 'HOD', label: 'HOD' },
  { value: 'WATCHMAN', label: 'WATCHMAN' },
];

export function AdminStaffDirectoryPage({
  lockedRole,
}: AdminStaffDirectoryPageProps) {
  const { showToast } = useToast();

  const [items, setItems] = useState<AdminStaffItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | undefined>();
  const [page, setPage] = useState(1);
  const [roleFilter, setRoleFilter] = useState<string>(lockedRole ?? '');
  const [activeFilter, setActiveFilter] = useState<string>('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create / Edit Modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<AdminStaffItem | null>(null);
  const [formFullName, setFormFullName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formRole, setFormRole] = useState<StaffRole>(lockedRole ?? 'HOD');
  const [formPhone, setFormPhone] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Reset Password Modal
  const [resetTarget, setResetTarget] = useState<AdminStaffItem | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);

  // Activate / Deactivate Confirm
  const [toggleTarget, setToggleTarget] = useState<AdminStaffItem | null>(null);
  const [toggling, setToggling] = useState(false);

  useEffect(() => {
    setRoleFilter(lockedRole ?? '');
    setPage(1);
  }, [lockedRole]);

  const loadStaff = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      const effectiveRole = lockedRole ?? roleFilter;
      if (effectiveRole) params.set('role', effectiveRole);
      if (activeFilter) params.set('is_active', activeFilter);
      if (search.trim()) params.set('search', search.trim());

      const data = await apiGet<PaginatedResponse<AdminStaffItem>>(
        `/api/v1/admin/staff?${params.toString()}`,
      );
      setItems(data.items);
      setPagination(data.pagination);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to load staff accounts.',
      );
    } finally {
      setLoading(false);
    }
  }, [page, lockedRole, roleFilter, activeFilter, search]);

  useEffect(() => {
    void loadStaff();
  }, [loadStaff]);

  function openCreateModal() {
    setEditingStaff(null);
    setFormFullName('');
    setFormEmail('');
    setFormRole(lockedRole ?? 'HOD');
    setFormPhone('');
    setFormPassword('');
    setFormError(null);
    setEditorOpen(true);
  }

  function openEditModal(staff: AdminStaffItem) {
    setEditingStaff(staff);
    setFormFullName(staff.full_name);
    setFormEmail(staff.email);
    setFormRole(staff.role);
    setFormPhone(staff.phone_number ?? '');
    setFormPassword('');
    setFormError(null);
    setEditorOpen(true);
  }

  async function handleSaveStaff(event?: FormEvent) {
    event?.preventDefault();
    setFormError(null);
    if (formFullName.trim().length < 2) {
      setFormError('Full name must be at least 2 characters.');
      return;
    }
    if (!formEmail.trim().includes('@')) {
      setFormError('Enter a valid email address.');
      return;
    }
    if (!editingStaff && formPassword.length < 10) {
      setFormError('Initial password must be at least 10 characters.');
      return;
    }

    setSaving(true);
    try {
      if (editingStaff) {
        await apiPatch(`/api/v1/admin/staff/${editingStaff.id}`, {
          full_name: formFullName.trim(),
          email: formEmail.trim().toLowerCase(),
          role: formRole,
          phone_number: formPhone.trim() || null,
        });
        showToast('Staff account updated.', 'success');
      } else {
        await apiPost('/api/v1/admin/staff', {
          full_name: formFullName.trim(),
          email: formEmail.trim().toLowerCase(),
          role: formRole,
          phone_number: formPhone.trim() || null,
          password: formPassword,
        });
        showToast('Staff account created.', 'success');
      }
      setEditorOpen(false);
      await loadStaff();
    } catch (err) {
      setFormError(
        err instanceof ApiClientError ? err.message : 'Unable to save staff user.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleResetPassword(event?: FormEvent) {
    event?.preventDefault();
    if (!resetTarget) return;
    setResetError(null);
    if (resetPassword.length < 10) {
      setResetError('New password must be at least 10 characters.');
      return;
    }
    setResetting(true);
    try {
      await apiPost(`/api/v1/admin/staff/${resetTarget.id}/reset-password`, {
        new_password: resetPassword,
      });
      showToast(`Password reset for ${resetTarget.full_name}.`, 'success');
      setResetTarget(null);
      setResetPassword('');
    } catch (err) {
      setResetError(
        err instanceof ApiClientError ? err.message : 'Password reset failed.',
      );
    } finally {
      setResetting(false);
    }
  }

  async function handleToggleActive() {
    if (!toggleTarget) return;
    setToggling(true);
    try {
      await apiPatch(`/api/v1/admin/staff/${toggleTarget.id}`, {
        is_active: !toggleTarget.is_active,
      });
      showToast(
        `${toggleTarget.full_name} ${
          toggleTarget.is_active ? 'deactivated' : 'activated'
        }.`,
        'success',
      );
      setToggleTarget(null);
      await loadStaff();
    } catch (err) {
      showToast(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to update account status.',
        'error',
      );
    } finally {
      setToggling(false);
    }
  }

  const pageTitle =
    lockedRole === 'HOD'
      ? 'HOD Management'
      : lockedRole === 'WATCHMAN'
        ? 'Watchman Management'
        : 'Staff Management';

  const columns: DataColumn<AdminStaffItem>[] = [
    {
      key: 'name',
      header: 'Staff Member',
      render: (row) => (
        <div>
          <p className="font-medium text-[#0F172A]">{row.full_name}</p>
          <p className="text-xs text-[#64748B]">{row.email}</p>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      render: (row) => (
        <span className="rounded-md bg-[#F1F5F9] px-2 py-0.5 font-mono text-xs font-semibold text-[#0F2942]">
          {row.role}
        </span>
      ),
    },
    {
      key: 'branch',
      header: 'Assigned Branch / Phone',
      render: (row) => (
        <div className="text-xs text-[#475569]">
          {row.role === 'HOD'
            ? row.assigned_branch
              ? `${row.assigned_branch.code} — ${row.assigned_branch.name}`
              : 'Unassigned'
            : row.phone_number ?? '—'}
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
      render: (row) => (
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => openEditModal(row)}
            className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
          >
            <Pencil className="h-3 w-3" aria-hidden="true" />
            Edit
          </button>
          <button
            type="button"
            onClick={() => {
              setResetTarget(row);
              setResetPassword('');
              setResetError(null);
            }}
            className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-[#1E3A8A] hover:bg-[#EFF6FF]"
          >
            <KeyRound className="h-3 w-3" aria-hidden="true" />
            Reset PW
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
              {pageTitle}
            </h1>
            <p className="mt-1 text-sm text-[#475569]">
              Create, update, activate/deactivate, and reset credentials for{' '}
              {lockedRole ? `${lockedRole} accounts` : 'all staff accounts'}.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0F2942]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add {lockedRole ?? 'Staff'}</span>
          </button>
        </div>

        {/* Filters */}
        <div className="grid gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4 sm:grid-cols-3">
          <TextInput
            label="Search Name or Email"
            placeholder="Search..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          {!lockedRole && (
            <SelectInput
              label="Role"
              placeholder="All Roles"
              options={ROLE_OPTIONS}
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
                setPage(1);
              }}
            />
          )}
          <SelectInput
            label="Account Status"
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
          onRetry={() => void loadStaff()}
          pagination={pagination}
          onPageChange={setPage}
          emptyTitle="No staff accounts found"
          emptyDescription="Adjust your search filters or create a new staff account."
          renderMobileCard={(row) => (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-[#0F172A]">
                    {row.full_name}
                  </p>
                  <p className="text-xs text-[#64748B]">{row.email}</p>
                </div>
                <StatusBadge
                  status={row.is_active ? 'ACTIVE_ENTITY' : 'INACTIVE_ENTITY'}
                />
              </div>
              <div className="flex flex-wrap gap-2 text-xs text-[#475569]">
                <span className="rounded bg-[#F1F5F9] px-2 py-0.5 font-mono font-semibold text-[#0F2942]">
                  {row.role}
                </span>
                {row.assigned_branch && (
                  <span>Branch: {row.assigned_branch.code}</span>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => openEditModal(row)}
                  className="rounded-md border border-[#E2E8F0] px-3 py-1.5 text-xs font-medium"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setResetTarget(row);
                    setResetPassword('');
                    setResetError(null);
                  }}
                  className="rounded-md border border-[#E2E8F0] px-3 py-1.5 text-xs font-medium text-[#1E3A8A]"
                >
                  Reset PW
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

      {/* Create / Edit Modal */}
      <ConfirmDialog
        open={editorOpen}
        title={editingStaff ? 'Edit Staff Account' : 'Create Staff Account'}
        confirmLabel={editingStaff ? 'Save Changes' : 'Create Account'}
        busy={saving}
        onConfirm={() => void handleSaveStaff()}
        onCancel={() => setEditorOpen(false)}
      >
        <form onSubmit={handleSaveStaff} className="space-y-3">
          {formError && <InlineAlert variant="error">{formError}</InlineAlert>}
          <TextInput
            label="Full Name"
            required
            value={formFullName}
            onChange={(e) => setFormFullName(e.target.value)}
          />
          <TextInput
            label="Email"
            type="email"
            required
            value={formEmail}
            onChange={(e) => setFormEmail(e.target.value)}
          />
          <SelectInput
            label="Role"
            required
            disabled={Boolean(lockedRole && !editingStaff)}
            options={ROLE_OPTIONS}
            value={formRole}
            onChange={(e) => setFormRole(e.target.value as StaffRole)}
          />
          <TextInput
            label="Phone Number"
            optionalTag
            value={formPhone}
            onChange={(e) => setFormPhone(e.target.value)}
          />
          {!editingStaff && (
            <PasswordInput
              label="Initial Password"
              required
              showStrengthMeter
              value={formPassword}
              onChange={(e) => setFormPassword(e.target.value)}
              hint="Minimum 10 characters."
            />
          )}
        </form>
      </ConfirmDialog>

      {/* Reset Password Modal */}
      <ConfirmDialog
        open={Boolean(resetTarget)}
        title={`Reset Password — ${resetTarget?.full_name ?? ''}`}
        description="Sets a new temporary password and revokes active staff sessions."
        confirmLabel="Reset Password"
        busy={resetting}
        onConfirm={() => void handleResetPassword()}
        onCancel={() => setResetTarget(null)}
      >
        <form onSubmit={handleResetPassword} className="space-y-3">
          {resetError && <InlineAlert variant="error">{resetError}</InlineAlert>}
          <PasswordInput
            label="New Password"
            required
            showStrengthMeter
            value={resetPassword}
            onChange={(e) => setResetPassword(e.target.value)}
            hint="Minimum 10 characters."
          />
        </form>
      </ConfirmDialog>

      {/* Activate / Deactivate Confirm */}
      <ConfirmDialog
        open={Boolean(toggleTarget)}
        title={`${
          toggleTarget?.is_active ? 'Deactivate' : 'Activate'
        } Staff Account`}
        description={
          toggleTarget?.is_active
            ? `Deactivating ${toggleTarget.full_name} immediately revokes their active sessions and blocks sign-in.`
            : `Re-activate ${toggleTarget?.full_name ?? ''} to restore portal sign-in.`
        }
        confirmLabel={toggleTarget?.is_active ? 'Deactivate' : 'Activate'}
        variant={toggleTarget?.is_active ? 'danger' : 'primary'}
        busy={toggling}
        onConfirm={() => void handleToggleActive()}
        onCancel={() => setToggleTarget(null)}
      />
    </StaffPortalLayout>
  );
}
