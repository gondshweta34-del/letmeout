import { useCallback, useEffect, useState } from 'react';
import { Download, Eye, X } from 'lucide-react';
import type { ApplicationStatus, OutpassType } from '../../types/domain';
import type {
  AdminApplicationDetail,
  AdminApplicationItem,
  AdminBranchItem,
  PaginatedResponse,
} from '../../types/admin';
import { ApiClientError, apiGet } from '../../lib/apiClient';
import {
  DataTable,
  type DataColumn,
  type PaginationMeta,
} from '../../components/DataTable';
import { SelectInput, TextInput } from '../../components/FormControls';
import { InlineAlert } from '../../components/InlineAlert';
import { StatusBadge } from '../../components/StatusBadge';
import { StaffPortalLayout } from '../../components/layouts/StaffPortalLayout';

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

export function AdminApplicationsPage() {
  const [items, setItems] = useState<AdminApplicationItem[]>([]);
  const [branches, setBranches] = useState<AdminBranchItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | undefined>();
  const [page, setPage] = useState(1);

  const [branchId, setBranchId] = useState('');
  const [status, setStatus] = useState('');
  const [outpassType, setOutpassType] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [detail, setDetail] = useState<AdminApplicationDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [photoError, setPhotoError] = useState(false);

  useEffect(() => {
    void apiGet<PaginatedResponse<AdminBranchItem>>(
      '/api/v1/admin/branches?limit=100',
    )
      .then((res) => setBranches(res.items))
      .catch(() => undefined);
  }, []);

  const loadApplications = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (branchId) params.set('branch_id', branchId);
      if (status) params.set('status', status);
      if (outpassType) params.set('outpass_type', outpassType);
      if (search.trim()) params.set('search', search.trim());

      const data = await apiGet<PaginatedResponse<AdminApplicationItem>>(
        `/api/v1/admin/applications?${params.toString()}`,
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
  }, [page, branchId, status, outpassType, search]);

  useEffect(() => {
    void loadApplications();
  }, [loadApplications]);

  async function openDetailDrawer(appId: string) {
    setDrawerOpen(true);
    setDetail(null);
    setDetailError(null);
    setPhotoError(false);
    setDetailLoading(true);
    try {
      const res = await apiGet<AdminApplicationDetail>(
        `/api/v1/admin/applications/${appId}`,
      );
      setDetail(res);
    } catch (err) {
      setDetailError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to load application details.',
      );
    } finally {
      setDetailLoading(false);
    }
  }

  const columns: DataColumn<AdminApplicationItem>[] = [
    {
      key: 'ref',
      header: 'Reference',
      render: (row) => (
        <span className="font-mono text-xs font-semibold text-[#0F2942]">
          {row.reference_number}
        </span>
      ),
    },
    {
      key: 'student',
      header: 'Student Snapshot',
      render: (row) => (
        <div>
          <p className="font-medium text-[#0F172A]">
            {row.snapshot_student_name}
          </p>
          <p className="text-xs text-[#64748B]">
            {row.branch.code} &bull; {row.snapshot_academic_year}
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
      key: 'type',
      header: 'Type',
      render: (row) => (
        <span className="font-mono text-xs text-[#475569]">
          {row.outpass_type}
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
      header: 'Inspect',
      render: (row) => (
        <button
          type="button"
          onClick={() => void openDetailDrawer(row.id)}
          className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-[#1E3A8A] hover:bg-[#EFF6FF]"
        >
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          Details
        </button>
      ),
    },
  ];

  return (
    <StaffPortalLayout role="ADMIN">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
            All Applications (Oversight)
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Cross-branch read-only oversight of all outpass requests, student
            snapshots, attachments, and gate status.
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
          emptyTitle="No outpass applications found"
          emptyDescription="Applications submitted by students across all branches will appear here."
          renderMobileCard={(row) => (
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-xs font-semibold text-[#0F2942]">
                    {row.reference_number}
                  </span>
                  <p className="font-semibold text-[#0F172A]">
                    {row.snapshot_student_name}
                  </p>
                  <p className="text-xs text-[#64748B]">
                    {row.branch.code} &bull; {row.outpass_type}
                  </p>
                </div>
                <StatusBadge status={row.status} />
              </div>
              <button
                type="button"
                onClick={() => void openDetailDrawer(row.id)}
                className="rounded-md border border-[#E2E8F0] px-3 py-1.5 text-xs font-medium text-[#1E3A8A]"
              >
                View Details
              </button>
            </div>
          )}
        />
      </div>

      {/* Read-Only Application Detail Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/50"
          onClick={() => setDrawerOpen(false)}
        >
          <aside
            className="h-full w-full max-w-lg overflow-y-auto bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-4">
              <h2 className="text-lg font-bold text-[#0F172A]">
                Application Details
              </h2>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close drawer"
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 space-y-5">
              {detailLoading && (
                <div className="h-32 animate-pulse rounded-xl bg-[#F1F5F9]" />
              )}
              {detailError && (
                <InlineAlert variant="error">{detailError}</InlineAlert>
              )}

              {detail && (
                <>
                  <div className="flex items-start gap-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                    {!photoError && (
                      <img
                        src={`/api/v1/admin/applications/${detail.application.id}/snapshot-photo`}
                        alt={`${detail.application.snapshot_student_name} snapshot`}
                        onError={() => setPhotoError(true)}
                        className="h-16 w-16 shrink-0 rounded-lg border border-[#E2E8F0] object-cover"
                      />
                    )}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-[#0F2942]">
                          {detail.application.reference_number}
                        </span>
                        <StatusBadge status={detail.application.status} />
                      </div>
                      <p className="font-semibold text-[#0F172A]">
                        {detail.application.snapshot_student_name}
                      </p>
                      <p className="text-xs text-[#475569]">
                        Father: {detail.application.snapshot_father_name} &bull;{' '}
                        {detail.application.branch.code} &bull;{' '}
                        {detail.application.snapshot_academic_year}
                      </p>
                      {detail.application.snapshot_roll_number && (
                        <p className="font-mono text-xs text-[#64748B]">
                          Roll: {detail.application.snapshot_roll_number}
                        </p>
                      )}
                    </div>
                  </div>

                  <dl className="grid gap-3 rounded-xl border border-[#E2E8F0] p-4 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-xs text-[#64748B]">Outpass Type</dt>
                      <dd className="font-medium">
                        {detail.application.outpass_type}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#64748B]">Assigned HOD</dt>
                      <dd className="font-medium">
                        {detail.application.assigned_hod.full_name}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#64748B]">Departure</dt>
                      <dd className="font-mono text-xs">
                        {new Date(
                          detail.application.departure_at,
                        ).toLocaleString()}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#64748B]">
                        Expected Return
                      </dt>
                      <dd className="font-mono text-xs">
                        {new Date(
                          detail.application.expected_return_at,
                        ).toLocaleString()}
                      </dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-xs text-[#64748B]">Reason</dt>
                      <dd className="mt-0.5 text-[#0F172A]">
                        {detail.application.reason}
                      </dd>
                    </div>
                    {detail.application.rejection_reason && (
                      <div className="sm:col-span-2">
                        <dt className="text-xs text-[#991B1B]">
                          Rejection Reason
                        </dt>
                        <dd className="mt-0.5 text-[#991B1B]">
                          {detail.application.rejection_reason}
                        </dd>
                      </div>
                    )}
                  </dl>

                  {detail.attachments.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-sm font-semibold text-[#0F172A]">
                        Attachments
                      </h3>
                      {detail.attachments.map((att) => (
                        <a
                          key={att.id}
                          href={`/api/v1/admin/applications/${detail.application.id}/attachments/${att.id}`}
                          className="flex items-center justify-between rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs font-medium text-[#1E3A8A] hover:bg-[#F8FAFC]"
                        >
                          <span className="truncate">
                            {att.original_filename}
                          </span>
                          <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                        </a>
                      ))}
                    </div>
                  )}

                  {detail.qr_pass && (
                    <div className="rounded-xl border border-[#E2E8F0] p-4 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#0F172A]">
                          QR Pass ({detail.qr_pass.pass_code})
                        </span>
                        <StatusBadge status={detail.qr_pass.pass_status} />
                      </div>
                      <p className="font-mono text-[#64748B]">
                        Valid:{' '}
                        {new Date(detail.qr_pass.valid_from).toLocaleString()} &rarr;{' '}
                        {new Date(detail.qr_pass.valid_until).toLocaleString()}
                      </p>
                    </div>
                  )}
                </>
              )}
            </div>
          </aside>
        </div>
      )}
    </StaffPortalLayout>
  );
}
