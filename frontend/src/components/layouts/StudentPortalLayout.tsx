import type { ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  FilePlus2,
  FileText,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Settings,
  User,
} from 'lucide-react';
import { useStudentAuth } from '../../contexts/StudentAuthContext';
import { useToast } from '../ToastProvider';

export interface StudentPortalLayoutProps {
  unreadNotifications?: number;
  children: ReactNode;
}

const STUDENT_NAV = [
  { to: '/student/dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { to: '/student/apply', label: 'Apply', Icon: FilePlus2 },
  { to: '/student/applications', label: 'Applications', Icon: FileText },
  { to: '/student/profile', label: 'Profile', Icon: User },
  { to: '/student/settings', label: 'Settings', Icon: Settings },
];

export function StudentPortalLayout({
  unreadNotifications = 0,
  children,
}: StudentPortalLayoutProps) {
  const { student, profile, logout } = useStudentAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();

  async function handleLogout() {
    await logout();
    showToast('Signed out of Student Portal.', 'info');
    navigate('/student/login');
  }

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#F8FAFC] pb-20 md:pb-8">
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-[#0F2942] text-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link
              to="/student/dashboard"
              className="flex items-center gap-2.5 font-semibold tracking-tight text-white"
            >
              <GraduationCap className="h-6 w-6 text-blue-300" aria-hidden="true" />
              <span className="text-sm sm:text-base">Campus Outpass</span>
            </Link>

            <nav
              aria-label="Student primary navigation"
              className="hidden items-center gap-1 md:flex"
            >
              {STUDENT_NAV.map(({ to, label, Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  className={({ isActive }) =>
                    `inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                      isActive
                        ? 'bg-[#1E3A8A] text-white'
                        : 'text-blue-100 hover:bg-white/10 hover:text-white'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {student?.login_code && (
              <span className="hidden rounded-md bg-white/10 px-2.5 py-1 font-mono text-xs text-blue-100 sm:inline-block">
                {student.login_code}
              </span>
            )}

            <Link
              to="/student/notifications"
              aria-label="Notifications"
              className="relative flex h-9 w-9 items-center justify-center rounded-lg text-blue-100 hover:bg-white/10 hover:text-white"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {unreadNotifications > 0 && (
                <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#F59E0B]" />
              )}
            </Link>

            <span className="hidden text-xs font-medium text-blue-100 lg:inline">
              {profile?.full_name ?? 'Student'}
            </span>

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/20 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/10"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
        {children}
      </main>

      {/* Mobile Bottom Navigation (< 768px) */}
      <nav
        aria-label="Student mobile navigation"
        className="fixed right-0 bottom-0 left-0 z-30 grid grid-cols-5 border-t border-[#E2E8F0] bg-white md:hidden"
      >
        {STUDENT_NAV.map(({ to, label, Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                isActive ? 'text-[#1E3A8A]' : 'text-[#64748B]'
              }`
            }
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
