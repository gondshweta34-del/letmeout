import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Copy, KeyRound, LogOut } from 'lucide-react';
import { useStudentAuth } from '../../contexts/StudentAuthContext';
import { ApiClientError, apiPost } from '../../lib/apiClient';
import { PasswordInput } from '../../components/FormControls';
import { InlineAlert } from '../../components/InlineAlert';
import { StatusBadge } from '../../components/StatusBadge';
import { StudentPortalLayout } from '../../components/layouts/StudentPortalLayout';
import { useToast } from '../../components/ToastProvider';

export function StudentSettingsPage() {
  const { student, profile, logout, refresh } = useStudentAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [copied, setCopied] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleCopyLoginCode() {
    if (!student?.login_code) return;
    try {
      await navigator.clipboard.writeText(student.login_code);
      setCopied(true);
      showToast('Student Login ID copied to clipboard.', 'success');
      window.setTimeout(() => setCopied(false), 3000);
    } catch {
      showToast('Unable to copy Login ID.', 'error');
    }
  }

  async function handleChangePassword(event: FormEvent) {
    event.preventDefault();
    setPwError(null);
    setPwSuccess(null);

    if (!currentPassword) {
      setPwError('Enter your current password.');
      return;
    }
    if (newPassword.length < 10) {
      setPwError('New password must be at least 10 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwError('New password and confirmation do not match.');
      return;
    }

    setSaving(true);
    try {
      await apiPost('/api/v1/student/auth/change-password', {
        current_password: currentPassword,
        new_password: newPassword,
      });
      await refresh();
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPwSuccess('Password updated and active sessions rotated.');
      showToast('Password updated successfully.', 'success');
    } catch (err) {
      setPwError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to update password right now.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleLogout() {
    await logout();
    showToast('Signed out of Student Portal.', 'info');
    navigate('/student/login');
  }

  return (
    <StudentPortalLayout>
      <div className="mx-auto max-w-2xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
            Account Settings
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Review your system-generated Student Login ID, update your password,
            or end your active session.
          </p>
        </div>

        {/* Read-only Student Login ID & Account Summary */}
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#0F172A]">
              Student Credentials
            </h2>
            <StatusBadge
              status={student?.is_active ? 'ACTIVE_ENTITY' : 'INACTIVE_ENTITY'}
            />
          </div>

          <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#1E3A8A]">
              Student Login ID (Read-Only)
            </p>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
              <span className="font-mono text-xl font-bold text-[#0F2942]">
                {student?.login_code ?? '—'}
              </span>
              <button
                type="button"
                onClick={() => void handleCopyLoginCode()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#1E3A8A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0F2942]"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{copied ? 'Copied!' : 'Copy ID'}</span>
              </button>
            </div>
            <p className="sr-only" aria-live="polite">
              {copied && student?.login_code
                ? `Copied ${student.login_code} to clipboard.`
                : ''}
            </p>
          </div>

          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-[#64748B]">Full Name</dt>
              <dd className="font-medium text-[#0F172A]">
                {profile?.full_name ?? '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#64748B]">Registered Email</dt>
              <dd className="font-medium text-[#0F172A]">
                {student?.email ?? '—'}
              </dd>
            </div>
          </dl>
        </section>

        {/* Change Password */}
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-[#1E3A8A]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[#0F172A]">
              Change Password
            </h2>
          </div>

          {pwError && <InlineAlert variant="error">{pwError}</InlineAlert>}
          {pwSuccess && (
            <InlineAlert variant="success">{pwSuccess}</InlineAlert>
          )}

          <form onSubmit={handleChangePassword} noValidate className="space-y-4">
            <PasswordInput
              label="Current Password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <PasswordInput
                label="New Password"
                required
                showStrengthMeter
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
                hint="Minimum 10 characters."
              />
              <PasswordInput
                label="Confirm New Password"
                required
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                autoComplete="new-password"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#1E3A8A] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0F2942] disabled:opacity-60"
            >
              {saving ? 'Updating Password...' : 'Update Password'}
            </button>
          </form>
        </section>

        {/* Session Logout */}
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E2E8F0] bg-white p-6">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">Session</h2>
            <p className="text-sm text-[#475569]">
              Sign out from this browser and clear your active session cookie.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-2 text-sm font-semibold text-[#991B1B] hover:bg-[#FEE2E2]"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </section>
      </div>
    </StudentPortalLayout>
  );
}
