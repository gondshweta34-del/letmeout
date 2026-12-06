import { Link } from 'react-router-dom';
import type { StaffRole } from '../../types/domain';
import { useStaffAuth } from '../../contexts/StaffAuthContext';
import { useStudentAuth } from '../../contexts/StudentAuthContext';
import { DataTable, type DataColumn } from '../../components/DataTable';
import { InlineAlert } from '../../components/InlineAlert';
import { StatusBadge } from '../../components/StatusBadge';
import { StaffPortalLayout } from '../../components/layouts/StaffPortalLayout';
import { StudentPortalLayout } from '../../components/layouts/StudentPortalLayout';

interface PortalShellProps {
  portal: 'STUDENT' | StaffRole;
  title: string;
  description: string;
  phaseNote?: string;
}

interface EmptyPreviewRow {
  id: string;
  reference: string;
  summary: string;
  status: 'PENDING';
}

const PREVIEW_COLUMNS: DataColumn<EmptyPreviewRow>[] = [
  {
    key: 'reference',
    header: 'Reference',
    render: (row) => <span className="font-mono text-xs">{row.reference}</span>,
  },
  {
    key: 'summary',
    header: 'Details',
    render: (row) => row.summary,
  },
  {
    key: 'status',
    header: 'Status',
    render: (row) => <StatusBadge status={row.status} />,
  },
];

export function PortalShellPage({
  portal,
  title,
  description,
  phaseNote = 'Module shell active and authenticated. Workflow APIs will be wired in upcoming phases.',
}: PortalShellProps) {
  const { student, profile, resolvedHod } = useStudentAuth();
  const { user: staffUser } = useStaffAuth();

  const content = (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
            {title}
          </h1>
          <p className="mt-1 text-sm text-[#475569]">{description}</p>
        </div>

        {portal === 'WATCHMAN' && (
          <Link
            to="/staff/watchman/scanner"
            className="inline-flex min-h-[44px] items-center rounded-lg bg-[#1E3A8A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0F2942]"
          >
            Open QR Scanner
          </Link>
        )}
      </div>

      {portal === 'STUDENT' && student && profile && (
        <div className="grid gap-4 rounded-xl border border-[#E2E8F0] bg-white p-4 sm:grid-cols-3">
          <div>
            <p className="text-xs text-[#64748B]">Student Login ID</p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-[#0F2942]">
              {student.login_code}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#64748B]">Branch &amp; Year</p>
            <p className="mt-0.5 text-sm font-medium text-[#0F172A]">
              {profile.branch.code} &bull; {profile.academic_year}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#64748B]">Assigned HOD</p>
            <p className="mt-0.5 text-sm font-medium text-[#0F172A]">
              {resolvedHod?.full_name ?? 'Pending HOD assignment'}
            </p>
          </div>
        </div>
      )}

      {portal !== 'STUDENT' && staffUser && (
        <div className="grid gap-4 rounded-xl border border-[#E2E8F0] bg-white p-4 sm:grid-cols-3">
          <div>
            <p className="text-xs text-[#64748B]">Signed In As</p>
            <p className="mt-0.5 text-sm font-semibold text-[#0F172A]">
              {staffUser.full_name}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#64748B]">Role</p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-[#1E3A8A]">
              {staffUser.role}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#64748B]">Scope</p>
            <p className="mt-0.5 text-sm font-medium text-[#0F172A]">
              {staffUser.role === 'HOD'
                ? staffUser.assigned_branch
                  ? `${staffUser.assigned_branch.code} — ${staffUser.assigned_branch.name}`
                  : 'No active branch assigned'
                : staffUser.role === 'ADMIN'
                  ? 'Institution-wide'
                  : 'Campus Gate Verification'}
            </p>
          </div>
        </div>
      )}

      <InlineAlert variant="info" title="Module Ready">
        {phaseNote}
      </InlineAlert>

      {/* Zero fake hardcoded stats: initialized to 0 / awaiting backend data */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {['Active Items', 'Pending', 'Completed Today', 'Notifications'].map(
          (metric) => (
            <div
              key={metric}
              className="rounded-xl border border-[#E2E8F0] bg-white p-4"
            >
              <p className="text-xs font-medium text-[#64748B]">{metric}</p>
              <p className="mt-2 font-mono text-2xl font-bold text-[#0F172A]">
                0
              </p>
            </div>
          ),
        )}
      </div>

      <DataTable
        columns={PREVIEW_COLUMNS}
        items={[]}
        getRowKey={(row) => row.id}
        renderMobileCard={(row) => (
          <div className="space-y-1">
            <p className="font-mono text-xs">{row.reference}</p>
            <p className="text-sm">{row.summary}</p>
          </div>
        )}
        emptyTitle={`No ${title.toLowerCase()} records loaded yet`}
        emptyDescription="Live records will appear here once backend workflow endpoints are connected."
      />
    </div>
  );

  if (portal === 'STUDENT') {
    return <StudentPortalLayout>{content}</StudentPortalLayout>;
  }

  return <StaffPortalLayout role={portal}>{content}</StaffPortalLayout>;
}
