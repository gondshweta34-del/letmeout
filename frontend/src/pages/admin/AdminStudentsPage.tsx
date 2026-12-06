import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, KeyRound, Power } from 'lucide-react';
import type {
  AdminBranchItem,
  AdminStudentItem,
  PaginatedResponse,
} from '../../types/admin';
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

const ACADEMIC_YEAR_OPTIONS = [
  { value: '1st Year', label: '1st Year' },
  { value: '2nd Year', label: '2nd Year' },
  { value: '3rd Year', label: '3rd Year' },
  { value: '4th Year', label: '4th Year' },
];

export function AdminStudentsPage() {
  const { showToast } = useToast();

  const [items, setItems] = useState<AdminStudentItem[]>([]);
  const [branches, setBranches] = useState<AdminBranchItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | undefined>();
  const [page, setPage] = useState(1);

  const [search, setSearch] = useState('');
  const [branchId, setBranchId] = useState('');
  const [academicYear, setAcademicYear] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [toggleTarget, setToggleTarget] = useState<AdminStudentItem | null>(
    null,
  );
  const [toggling, setToggling] = useState(false);

  const [resetTarget, setResetTarget] = useState<AdminStudentItem | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    void apiGet<PaginatedResponse<AdminBranchItem>>(
      '/api/v1/admin/branches?limit=100',
    )
      .then((res) => setBranches(res.items))
      .catch(() => undefined);
  }, []);

  const loadStudents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (search.trim()) params.set('search', search.trim());
      if (branchId) params.set('branch_id', branchId);
      if (academicYear) params.set('academic_year', academicYear);
      if (activeFilter) params.set('is_active', activeFilter);

      const data = await apiGet<PaginatedResponse<AdminStudentItem>>(
        `/api/v1/admin/students?${params.toString()}`,
      );
      setItems(data.items);
      setPagination(data.pagination);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to load student directory.',
      );
    } finally {
      setLoading(false);
    }
  }, [page, search, branchId, academicYear, activeFilter]);

  useEffect(() => {
    void loadStudents();
  }, [loadStudents]);

  async function handleToggleActive() {
    if (!toggleTarget) return;
    setToggling(true);
    try {
      await apiPatch(`/api/v1/admin/students/${toggleTarget.id}`, {
        is_active: !toggleTarget.is_active,
      });
      showToast(
        `Student ${toggleTarget.login_code} ${
          toggleTarget.is_active ? 'deactivated' : 'activated'
        }.`,
        'success',
      );
      setToggleTarget(null);
      await loadStudents();
    } catch (err) {
      showToast(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to update student status.',
        'error',
      );
    } finally {
      setToggling(false);
    }
  }

  async function handleCopyLoginCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(true);
      showToast(`Copied ${code} to clipboard.`, 'success');
      window.setTimeout(() => setCopiedId(false), 3000);
    } catch {
      showToast('Unable to copy Login ID.', 'error');
    }
  }

  async function handleResetPassword(event?: FormEvent) {
    event?.preventDefault();
    if (!resetTarget) return;
    setResetError(null);
    if (newPassword.length < 10) {
      setResetError('Temporary password must be at least 10 characters.');
      return;
    }
    setResetting(true);
    try {
      await apiPost(`/api/v1/admin/students/${resetTarget.id}/reset-password`, {
        new_password: newPassword,
      });
      showToast(
        `Password reset for ${resetTarget.login_code}.`,
        'success',
      );
      setResetTarget(null);
      setNewPassword('');
    } catch (err) {
      setResetError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to reset student password.',
      );
    } finally {
      setResetting(false);
    }
  }

  const columns: DataColumn<AdminStudentItem>[] = [
    {
      key: 'login_code',
      header: 'Login ID',
      render: (row) => (
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-xs font-semibold text-[#0F2942]">
            {row.login_code}
          </span>
          <button
            type="button"
            onClick={() => void handleCopyLoginCode(row.login_code)}
            aria-label={`Copy ${row.login_code}`}
            className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ),
    },
    {
      key: 'student',
      header: 'Student',
      render: (row) => (
        <div>
          <p className="font-medium text-[#0F172A]">
            {row.profile?.full_name ?? '—'}
          </p>
          <p className="text-xs text-[#64748B]">{row.email}</p>
        </div>
      ),
    },
    {
      key: 'academic',
      header: 'Branch & Year',
      render: (row) => (
        <div className="text-xs text-[#475569]">
          <p>
            {row.profile?.branch.code ?? '—'} &bull;{' '}
            {row.profile?.academic_year ?? '—'}
          </p>
          {row.profile?.roll_number && (
            <p className="font-mono text-[#64748B]">
              Roll: {row.profile.roll_number}
            </p>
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
      header: 'Recovery & Status',
      render: (row) => (
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => {
              setResetTarget(row);
              setNewPassword('');
              setResetError(null);
              setCopiedId(false);
            }}
            className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-[#1E3A8A] hover:bg-[#EFF6FF]"
          >
            <KeyRound className="h-3 w-3" aria-hidden="true" />
            Assist Recovery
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
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
            Student Directory &amp; Recovery
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Look up student Login IDs, manage account status, and provide
            Admin-assisted password recovery.
          </p>
        </div>

        <div className="grid gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
          <TextInput
            label="Search Login ID, Name, Roll or Email"
            placeholder="STU-2026-... or name"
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
            label="Academic Year"
            placeholder="All Years"
            options={ACADEMIC_YEAR_OPTIONS}
            value={academicYear}
            onChange={(e) => {
              setAcademicYear(e.target.value);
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
          onRetry={() => void loadStudents()}
          pagination={pagination}
          onPageChange={setPage}
          emptyTitle="No student accounts found"
          emptyDescription="Registered student accounts will appear here."
          renderMobileCard={(row) => (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-xs font-semibold text-[#0F2942]">
                    {row.login_code}
                  </p>
                  <p className="font-semibold text-[#0F172A]">
                    {row.profile?.full_name ?? '—'}
                  </p>
                  <p className="text-xs text-[#64748B]">{row.email}</p>
                </div>
                <StatusBadge
                  status={row.is_active ? 'ACTIVE_ENTITY' : 'INACTIVE_ENTITY'}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setResetTarget(row);
                    setNewPassword('');
                    setResetError(null);
                    setCopiedId(false);
                  }}
                  className="rounded-md border border-[#E2E8F0] px-3 py-1.5 text-xs font-medium text-[#1E3A8A]"
                >
                  Assist Recovery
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

      {/* Admin-Assisted Student Password Reset Modal */}
      <ConfirmDialog
        open={Boolean(resetTarget)}
        title="Admin-Assisted Student Recovery"
        description="Share the Student Login ID below and assign a temporary password so the student can sign in."
        confirmLabel="Set Temporary Password"
        busy={resetting}
        onConfirm={() => void handleResetPassword()}
        onCancel={() => setResetTarget(null)}
      >
        {resetTarget && (
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1E3A8A]">
                Student Login ID
              </p>
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="font-mono text-base font-bold text-[#0F2942]">
                  {resetTarget.login_code}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyLoginCode(resetTarget.login_code)
                  }
                  className="inline-flex items-center gap-1 rounded-md bg-[#1E3A8A] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#0F2942]"
                >
                  {copiedId ? (
                    <Check className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3 w-3" aria-hidden="true" />
                  )}
                  <span>{copiedId ? 'Copied!' : 'Copy ID'}</span>
                </button>
              </div>
              <p className="sr-only" aria-live="polite">
                {copiedId
                  ? `Copied ${resetTarget.login_code} to clipboard.`
                  : ''}
              </p>
            </div>

            {resetError && <InlineAlert variant="error">{resetError}</InlineAlert>}

            <PasswordInput
              label="Temporary Password"
              required
              showStrengthMeter
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              hint="Minimum 10 characters. Revokes prior student sessions."
            />
          </form>
        )}
      </ConfirmDialog>

      {/* Activate / Deactivate Confirm */}
      <ConfirmDialog
        open={Boolean(toggleTarget)}
        title={`${
          toggleTarget?.is_active ? 'Deactivate' : 'Activate'
        } Student Account`}
        description={`Confirm status change for ${
          toggleTarget?.profile?.full_name ?? toggleTarget?.login_code ?? ''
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
