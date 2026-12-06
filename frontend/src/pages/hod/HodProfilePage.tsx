import { useState, type FormEvent } from 'react';
import { KeyRound, UserCheck } from 'lucide-react';
import { useStaffAuth } from '../../contexts/StaffAuthContext';
import { ApiClientError, apiPost } from '../../lib/apiClient';
import { PasswordInput } from '../../components/FormControls';
import { InlineAlert } from '../../components/InlineAlert';
import { StatusBadge } from '../../components/StatusBadge';
import { StaffPortalLayout } from '../../components/layouts/StaffPortalLayout';
import { useToast } from '../../components/ToastProvider';

export function HodProfilePage() {
  const { user, refresh } = useStaffAuth();
  const { showToast } = useToast();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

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
      await apiPost('/api/v1/auth/change-password', {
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

  return (
    <StaffPortalLayout role="HOD">
      <div className="mx-auto max-w-2xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
            HOD Profile
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            View your assigned academic branch and manage your account password.
          </p>
        </div>

        <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <UserCheck className="h-5 w-5 text-[#1E3A8A]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-[#0F172A]">
                Staff Details
              </h2>
            </div>
            <StatusBadge
              status={user?.is_active ? 'ACTIVE_ENTITY' : 'INACTIVE_ENTITY'}
            />
          </div>

          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-[#64748B]">Full Name</dt>
              <dd className="font-medium text-[#0F172A]">
                {user?.full_name ?? '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#64748B]">Email</dt>
              <dd className="font-medium text-[#0F172A]">
                {user?.email ?? '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#64748B]">Role</dt>
              <dd className="font-mono font-semibold text-[#1E3A8A]">
                {user?.role ?? 'HOD'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#64748B]">Assigned Branch</dt>
              <dd className="font-medium text-[#0F172A]">
                {user?.assigned_branch
                  ? `${user.assigned_branch.code} — ${user.assigned_branch.name}`
                  : 'No active branch assigned'}
              </dd>
            </div>
          </dl>
        </section>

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

          <form onSubmit={handleChangePassword} className="space-y-4">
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
              {saving ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        </section>
      </div>
    </StaffPortalLayout>
  );
}
