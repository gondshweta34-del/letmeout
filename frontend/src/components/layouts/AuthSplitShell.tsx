import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, GraduationCap, ShieldCheck } from 'lucide-react';

export interface AuthSplitShellProps {
  mode: 'login' | 'signup' | 'recovery';
  title: string;
  subtitle: string;
  highlights: string[];
  children: ReactNode;
}

export function AuthSplitShell({
  mode,
  title,
  subtitle,
  highlights,
  children,
}: AuthSplitShellProps) {
  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#F8FAFC] lg:grid lg:grid-cols-12">
      {/* Left Institutional Panel (40% on >=1024px, compact banner on <1024px) */}
      <aside className="bg-[#0F2942] px-6 py-6 text-white lg:col-span-5 lg:flex lg:flex-col lg:justify-between lg:px-10 lg:py-12">
        <div className="space-y-6">
          <Link
            to="/"
            className="inline-flex items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#1E3A8A] text-white ring-1 ring-white/20">
              <GraduationCap className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-blue-200">
                Institutional Portal
              </p>
              <p className="text-base font-bold tracking-tight text-white">
                Campus Outpass System
              </p>
            </div>
          </Link>

          <div className="space-y-2 lg:pt-6">
            <h1 className="text-2xl font-bold tracking-tight text-white lg:text-3xl">
              {title}
            </h1>
            <p className="max-w-md text-sm leading-6 text-blue-100/90">
              {subtitle}
            </p>
          </div>

          <ul className="hidden space-y-3 pt-2 lg:block">
            {highlights.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-sm text-blue-100">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-blue-300"
                  aria-hidden="true"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-6 hidden border-t border-white/15 pt-6 lg:block">
          <div className="flex items-center gap-2 text-xs text-blue-200">
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Role-isolated approvals &amp; cryptographic QR gate verification.
            </span>
          </div>
        </div>
      </aside>

      {/* Right Workspace Panel (60% on >=1024px) */}
      <main className="flex flex-col justify-between px-4 py-6 sm:px-8 lg:col-span-7 lg:px-12 lg:py-10">
        <div className="mx-auto flex w-full max-w-xl items-center justify-between gap-4 pb-6">
          <Link
            to="/"
            className="text-xs font-medium text-[#475569] hover:text-[#0F172A] focus-visible:outline-2 focus-visible:outline-[#1D4ED8]"
          >
            &larr; Back to Home
          </Link>
          <Link
            to="/staff/login"
            className="text-xs font-semibold text-[#1E3A8A] hover:underline focus-visible:outline-2 focus-visible:outline-[#1D4ED8]"
          >
            Staff Portal Login &rarr;
          </Link>
        </div>

        <div className="mx-auto w-full max-w-xl flex-1">
          {mode !== 'recovery' && (
            <nav
              aria-label="Student authentication mode"
              className="mb-5 grid grid-cols-2 rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] p-1"
            >
              <Link
                to="/student/login"
                className={`flex min-h-[40px] items-center justify-center rounded-lg text-sm font-semibold transition-colors ${
                  mode === 'login'
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Student Sign In
              </Link>
              <Link
                to="/student/signup"
                className={`flex min-h-[40px] items-center justify-center rounded-lg text-sm font-semibold transition-colors ${
                  mode === 'signup'
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Create Account
              </Link>
            </nav>
          )}

          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:p-8">
            {children}
          </div>
        </div>

        <footer className="mx-auto mt-8 w-full max-w-xl text-center text-xs text-[#64748B]">
          Secure Institutional Outpass Management &bull; HTTP-only session security
        </footer>
      </main>
    </div>
  );
}
