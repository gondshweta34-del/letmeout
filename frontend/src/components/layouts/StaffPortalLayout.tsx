import { useState, type FormEvent, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  Building2,
  CheckCircle2,
  ClipboardList,
  FileClock,
  GitMerge,
  GraduationCap,
  History,
  KeyRound,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  QrCode,
  ScrollText,
  Settings,
  Shield,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type { StaffRole } from '../../types/domain';
import { useStaffAuth } from '../../contexts/StaffAuthContext';
import { ApiClientError, apiPost } from '../../lib/apiClient';
import { ConfirmDialog } from '../ConfirmDialog';
import { PasswordInput } from '../FormControls';
import { InlineAlert } from '../InlineAlert';
import { useToast } from '../ToastProvider';

interface NavItem {
  to: string;
  label: string;
  Icon: typeof LayoutDashboard;
}

const ROLE_NAV: Record<StaffRole, NavItem[]> = {
  ADMIN: [
    { to: '/staff/admin/dashboard', label: 'Dashboard', Icon: LayoutDashboard },
    { to: '/staff/admin/staff', label: 'Staff Management', Icon: Users },
    { to: '/staff/admin/hods', label: 'HOD Management', Icon: UserCheck },
    { to: '/staff/admin/watchmen', label: 'Watchmen', Icon: Shield },
    { to: '/staff/admin/students', label: 'Student Directory', Icon: GraduationCap },
    { to: '/staff/admin/branches', label: 'Branches', Icon: Building2 },
    { to: '/staff/admin/branch-hod-assignments', label: 'Branch-HOD Map', Icon: GitMerge },
    { to: '/staff/admin/applications', label: 'All Applications', Icon: ClipboardList },
    { to: '/staff/admin/gate-logs', label: 'Gate Records', Icon: Activity },
    { to: '/staff/admin/notifications', label: 'Notifications', Icon: Bell },
    { to: '/staff/admin/audit-logs', label: 'Audit Logs', Icon: ScrollText },
    { to: '/staff/admin/settings', label: 'Settings', Icon: Settings },
  ],
  HOD: [
    { to: '/staff/hod/dashboard', label: 'Dashboard', Icon: LayoutDashboard },
    { to: '/staff/hod/applications/pending', label: 'Pending Review', Icon: FileClock },
    { to: '/staff/hod/applications/approved', label: 'Approved', Icon: CheckCircle2 },
    { to: '/staff/hod/applications/rejected', label: 'Rejected', Icon: XCircle },
    { to: '/staff/hod/gate-activity', label: 'Gate Activity', Icon: Activity },
    { to: '/staff/hod/notifications', label: 'Notifications', Icon: Bell },
    { to: '/staff/hod/profile', label: 'Profile', Icon: UserCheck },
  ],
  WATCHMAN: [
    { to: '/staff/watchman/dashboard', label: 'Gate Home', Icon: LayoutDashboard },
    { to: '/staff/watchman/scanner', label: 'QR Scanner', Icon: QrCode },
    { to: '/staff/watchman/exits', label: 'Exit Records', Icon: LogOut },
    { to: '/staff/watchman/returns', label: 'Return Records', Icon: LogIn },
    { to: '/staff/watchman/history', label: 'Gate History', Icon: History },
  ],
};

export interface StaffPortalLayoutProps {
  role: StaffRole;
  unreadNotifications?: number;
  children: ReactNode;
}

export function StaffPortalLayout({
  role,
  unreadNotifications = 0,
  children,
}: StaffPortalLayoutProps) {
  const { user, logout, refresh } = useStaffAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSaving, setPwSaving] = useState(false);
  const navigate = useNavigate();
  const { showToast } = useToast();

  const activeRole = user?.role ?? role;
  const navItems = ROLE_NAV[activeRole];
  const notificationPath =
    activeRole === 'ADMIN'
      ? '/staff/admin/notifications'
      : '/staff/hod/notifications';

  async function handleLogout() {
    await logout();
    showToast('Signed out of Staff Portal.', 'info');
    navigate('/staff/login');
  }

  async function handlePasswordSubmit(event?: FormEvent) {
    event?.preventDefault();
    setPwError(null);
    if (!currentPassword) {
      setPwError('Enter your current password.');
      return;
    }
    if (newPassword.length < 10) {
      setPwError('New password must be at least 10 characters.');
      return;
    }
    setPwSaving(true);
    try {
      await apiPost('/api/v1/auth/change-password', {
        current_password: currentPassword,
        new_password: newPassword,
      });
      await refresh();
      setPwModalOpen(false);
      setCurrentPassword('');
      setNewPassword('');
      showToast('Password updated successfully.', 'success');
    } catch (err) {
      setPwError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to update password right now.',
      );
    } finally {
      setPwSaving(false);
    }
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0F2942] text-white">
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
        <div className="flex items-center gap-2.5">
          <GraduationCap className="h-6 w-6 text-blue-300" aria-hidden="true" />
          <div>
            <p className="text-sm font-bold leading-tight">Campus Outpass</p>
            <p className="text-[11px] font-medium uppercase tracking-wider text-blue-200">
              {activeRole} Portal
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          aria-label="Close navigation menu"
          className="rounded-md p-1 text-blue-200 hover:bg-white/10 lg:hidden"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <nav
        aria-label={`${activeRole} sidebar navigation`}
        className="flex-1 space-y-1 overflow-y-auto p-3"
      >
        {navItems.map(({ to, label, Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={() => setDrawerOpen(false)}
            className={({ isActive }) =>
              `flex min-h-[40px] items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-[#1E3A8A] text-white'
                  : 'text-blue-100 hover:bg-white/10 hover:text-white'
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#F8FAFC] lg:flex">
      {/* Desktop Fixed Sidebar (>= 1024px) */}
      <aside className="hidden w-60 shrink-0 lg:block">{sidebarContent}</aside>

      {/* Mobile/Tablet Slide-Over Drawer (< 1024px) */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-40 flex bg-[#0F172A]/50 lg:hidden"
          onClick={() => setDrawerOpen(false)}
        >
          <aside
            className="h-full w-64 max-w-[80vw]"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[#E2E8F0] bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg border border-[#E2E8F0] p-2 text-[#0F172A] hover:bg-[#F8FAFC] lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <span className="inline-flex items-center rounded-md bg-[#F1F5F9] px-2.5 py-1 text-xs font-semibold text-[#0F2942]">
              {activeRole}
            </span>
            {user?.full_name && (
              <span className="hidden text-sm font-medium text-[#475569] sm:inline">
                {user.full_name}
              </span>
            )}
            {activeRole === 'HOD' && user?.assigned_branch && (
              <span className="hidden rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 text-xs font-semibold text-[#1E3A8A] md:inline-block">
                {user.assigned_branch.code}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {activeRole !== 'WATCHMAN' && (
              <NavLink
                to={notificationPath}
                aria-label="Notifications"
                className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {unreadNotifications > 0 && (
                  <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#DC2626]" />
                )}
              </NavLink>
            )}

            <button
              type="button"
              onClick={() => setPwModalOpen(true)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
            >
              <KeyRound className="h-3.5 w-3.5 text-[#475569]" aria-hidden="true" />
              <span className="hidden sm:inline">Change Password</span>
            </button>

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0F2942] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E3A8A]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>

        <main
          className={`flex-1 p-4 sm:p-6 ${
            activeRole === 'WATCHMAN' ? 'pb-20 md:pb-6' : ''
          }`}
        >
          {children}
        </main>
      </div>

      {/* Watchman Mobile Bottom Navigation (< 768px) */}
      {activeRole === 'WATCHMAN' && (
        <nav
          aria-label="Watchman mobile gate navigation"
          className="fixed right-0 bottom-0 left-0 z-30 grid grid-cols-5 border-t border-[#E2E8F0] bg-white md:hidden"
        >
          {ROLE_NAV.WATCHMAN.map(({ to, label, Icon }) => (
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
              <span className="truncate px-1">
                {label.replace(' Records', '')}
              </span>
            </NavLink>
          ))}
        </nav>
      )}

      {/* Shared Change Password Modal for all Staff Roles (ADMIN, HOD, WATCHMAN) */}
      <ConfirmDialog
        open={pwModalOpen}
        title="Change Staff Password"
        description="Updating your password rotates active sessions for account security."
        confirmLabel="Update Password"
        busy={pwSaving}
        onConfirm={() => void handlePasswordSubmit()}
        onCancel={() => {
          setPwModalOpen(false);
          setPwError(null);
        }}
      >
        <form onSubmit={handlePasswordSubmit} className="space-y-4">
          {pwError && <InlineAlert variant="error">{pwError}</InlineAlert>}
          <PasswordInput
            label="Current Password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            autoComplete="current-password"
          />
          <PasswordInput
            label="New Password"
            required
            showStrengthMeter
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            autoComplete="new-password"
            hint="Minimum 10 characters."
          />
        </form>
      </ConfirmDialog>
    </div>
  );
}
