import { Link } from 'react-router-dom';
import { HelpCircle, ShieldCheck } from 'lucide-react';
import { InlineAlert } from '../../components/InlineAlert';
import { AuthSplitShell } from '../../components/layouts/AuthSplitShell';

export function StudentForgotPasswordPage() {
  return (
    <AuthSplitShell
      mode="recovery"
      title="Student Account Recovery"
      subtitle="Need help recovering your Student Login ID or resetting a forgotten password? Follow the official Admin-assisted recovery process."
      highlights={[
        'Account recovery is verified directly by the Campus Admin office.',
        'No email OTP or third-party login is required.',
        'Keep your registered email and identity details ready when requesting help.',
      ]}
    >
      <div className="space-y-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#1E3A8A]">
            <HelpCircle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-[#0F172A]">
              Admin-Assisted Recovery
            </h2>
            <p className="mt-1 text-sm text-[#475569]">
              To protect student accounts, Login ID lookup and password resets
              are handled through the institutional Admin Student Directory.
            </p>
          </div>
        </div>

        <InlineAlert variant="info" title="How to recover your access">
          <ol className="mt-1 list-decimal space-y-1.5 pl-4 text-sm">
            <li>
              Visit or contact your Campus Admin Office / Department Help Desk.
            </li>
            <li>
              Provide your <strong>registered email address</strong>,{' '}
              <strong>full name</strong>, and <strong>branch</strong> for
              identity confirmation.
            </li>
            <li>
              An Administrator can look up your{' '}
              <span className="font-mono font-semibold">Student Login ID</span>{' '}
              and reset your password so you can sign in immediately.
            </li>
          </ol>
        </InlineAlert>

        <div className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#475569]">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#1E3A8A]" aria-hidden="true" />
          <span>
            Once you regain access, update your password in{' '}
            <strong>Account Settings</strong>.
          </span>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <Link
            to="/student/login"
            className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-lg bg-[#1E3A8A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0F2942]"
          >
            Back to Student Sign In
          </Link>
          <Link
            to="/student/signup"
            className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
          >
            New Student Registration
          </Link>
        </div>
      </div>
    </AuthSplitShell>
  );
}
