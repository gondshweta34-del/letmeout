import { useEffect, type ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import type { StaffRole } from '../types/domain';
import { useStaffAuth } from '../contexts/StaffAuthContext';
import { useStudentAuth } from '../contexts/StudentAuthContext';
import { InlineAlert } from './InlineAlert';

function SessionLoadingCard({ label }: { label: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
      <div className="w-full max-w-sm rounded-xl border border-[#E2E8F0] bg-white p-6 text-center shadow-xs">
        <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-[#E2E8F0] border-t-[#1E3A8A]" />
        <p className="mt-3 text-sm font-medium text-[#475569]">{label}</p>
      </div>
    </div>
  );
}

export function getStaffHomeRoute(role: StaffRole): string {
  if (role === 'ADMIN') return '/staff/admin/dashboard';
  if (role === 'HOD') return '/staff/hod/dashboard';
  return '/staff/watchman/dashboard';
}

export function StudentProtectedRoute({ children }: { children: ReactNode }) {
  const { student, loading, initialized, refresh } = useStudentAuth();
  const location = useLocation();

  useEffect(() => {
    if (!initialized && !loading) {
      void refresh();
    }
  }, [initialized, loading, refresh]);

  if (!initialized || loading) {
    return <SessionLoadingCard label="Verifying student session..." />;
  }

  if (!student) {
    return (
      <Navigate
        to="/student/login"
        replace
        state={{ from: location.pathname }}
      />
    );
  }

  return <>{children}</>;
}

export function StaffProtectedRoute({
  allowedRoles,
  children,
}: {
  allowedRoles: StaffRole[];
  children: ReactNode;
}) {
  const { user, loading, initialized, refresh } = useStaffAuth();
  const location = useLocation();

  useEffect(() => {
    if (!initialized && !loading) {
      void refresh();
    }
  }, [initialized, loading, refresh]);

  if (!initialized || loading) {
    return <SessionLoadingCard label="Verifying staff session..." />;
  }

  if (!user) {
    return (
      <Navigate
        to="/staff/login"
        replace
        state={{ from: location.pathname }}
      />
    );
  }

  if (!allowedRoles.includes(user.role)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
        <div className="w-full max-w-md space-y-4 rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
          <InlineAlert variant="error" title="Access Denied (403)">
            Your role ({user.role}) does not have permission to view this
            section.
          </InlineAlert>
          <Link
            to={getStaffHomeRoute(user.role)}
            className="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg bg-[#1E3A8A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0F2942]"
          >
            Return to {user.role} Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
