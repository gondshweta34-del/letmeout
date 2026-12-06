import { useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogIn } from 'lucide-react';
import { useStudentAuth } from '../../contexts/StudentAuthContext';
import { ApiClientError } from '../../lib/apiClient';
import { PasswordInput, TextInput } from '../../components/FormControls';
import { InlineAlert } from '../../components/InlineAlert';
import { AuthSplitShell } from '../../components/layouts/AuthSplitShell';
import { useToast } from '../../components/ToastProvider';

export function StudentLoginPage() {
  const [loginCode, setLoginCode] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const inFlightRef = useRef(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useStudentAuth();
  const { showToast } = useToast();

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (inFlightRef.current) return;

    const normalizedCode = loginCode.trim().toUpperCase();
    if (!normalizedCode) {
      setError('Enter your system-generated Student Login ID.');
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }

    inFlightRef.current = true;
    setSubmitting(true);
    setError(null);

    try {
      await login(normalizedCode, password);
      showToast('Signed in successfully.', 'success');
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from && from.startsWith('/student') ? from : '/student/dashboard');
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to sign in right now. Please try again.',
      );
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <AuthSplitShell
      mode="login"
      title="Student Outpass Sign In"
      subtitle="Sign in with your system-generated Student Login ID and password to apply for outpasses and view your QR gate pass."
      highlights={[
        'Use the Student Login ID issued when you registered (e.g., STU-2026-8F4K2A).',
        'Automatic branch-to-HOD routing with real-time application status.',
        'Access your approved digital QR pass anytime from your phone.',
      ]}
    >
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-[#0F172A]">Sign In</h2>
          <p className="mt-1 text-sm text-[#475569]">
            Returning students sign in with their generated Student Login ID.
          </p>
        </div>

        {error && <InlineAlert variant="error">{error}</InlineAlert>}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <TextInput
            label="Student Login ID"
            required
            placeholder="STU-2026-8F4K2A"
            value={loginCode}
            onChange={(e) => setLoginCode(e.target.value.toUpperCase())}
            autoComplete="username"
            spellCheck={false}
            className="font-mono uppercase"
            hint="Format: STU-YYYY-XXXXXX"
          />

          <PasswordInput
            label="Password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
          />

          <div className="flex items-center justify-between text-xs">
            <Link
              to="/student/forgot-password"
              className="font-medium text-[#1E3A8A] hover:underline"
            >
              Forgot Login ID or password?
            </Link>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0F2942] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>{submitting ? 'Signing In...' : 'Sign In'}</span>
          </button>
        </form>
      </div>
    </AuthSplitShell>
  );
}
