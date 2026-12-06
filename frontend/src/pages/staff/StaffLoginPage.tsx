import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Shield } from 'lucide-react';
import { useStaffAuth } from '../../contexts/StaffAuthContext';
import { ApiClientError } from '../../lib/apiClient';
import { PasswordInput, TextInput } from '../../components/FormControls';
import { InlineAlert } from '../../components/InlineAlert';
import { getStaffHomeRoute } from '../../components/ProtectedRoutes';
import { useToast } from '../../components/ToastProvider';

export function StaffLoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const inFlightRef = useRef(false);
  const navigate = useNavigate();
  const { login } = useStaffAuth();
  const { showToast } = useToast();

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (inFlightRef.current) return;

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setError('Enter your staff email and password.');
      return;
    }

    inFlightRef.current = true;
    setSubmitting(true);
    setError(null);

    try {
      const user = await login(cleanEmail, password);
      showToast(`Signed in as ${user.role}.`, 'success');
      navigate(getStaffHomeRoute(user.role));
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to sign in right now.',
      );
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen w-full flex-col justify-between overflow-x-hidden bg-[#F8FAFC] px-4 py-8">
      <div className="mx-auto flex w-full max-w-md items-center justify-between text-xs">
        <Link to="/" className="font-medium text-[#475569] hover:text-[#0F172A]">
          &larr; Home
        </Link>
        <Link
          to="/student/login"
          className="font-semibold text-[#1E3A8A] hover:underline"
        >
          Student Portal &rarr;
        </Link>
      </div>

      <main className="mx-auto my-8 w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0F2942] text-white">
            <Shield className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#0F172A]">
              Staff Portal Login
            </h1>
            <p className="text-xs text-[#475569]">
              Authorized access for Admin, HOD, and Gate Watchman
            </p>
          </div>
        </div>

        {error && (
          <InlineAlert variant="error" className="mb-4">
            {error}
          </InlineAlert>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <TextInput
            label="Staff Email"
            type="email"
            required
            placeholder="staff@college.edu"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
          />

          <PasswordInput
            label="Password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
          />

          <button
            type="submit"
            disabled={submitting}
            className="min-h-[44px] w-full rounded-lg bg-[#0F2942] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E3A8A] disabled:opacity-60"
          >
            {submitting ? 'Signing In...' : 'Sign In to Staff Portal'}
          </button>
        </form>
      </main>

      <footer className="text-center text-xs text-[#64748B]">
        Private Staff Management Portal &bull; Backend-enforced RBAC
      </footer>
    </div>
  );
}
