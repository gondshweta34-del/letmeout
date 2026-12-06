import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  GraduationCap,
  QrCode,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Create Student Account',
    description:
      'Register once with your profile and receive a unique Student Login ID immediately.',
    Icon: UserPlus,
  },
  {
    step: '02',
    title: 'Submit Outpass Request',
    description:
      'Choose Temporary or Full-Day outpass. Your branch automatically resolves your HOD.',
    Icon: ClipboardCheck,
  },
  {
    step: '03',
    title: 'HOD Review & QR Pass',
    description:
      'Once approved by your branch HOD, a unique cryptographic QR pass is issued.',
    Icon: CheckCircle2,
  },
  {
    step: '04',
    title: 'Gate Exit & Return',
    description:
      'Watchman verifies your QR pass at the gate to confirm your actual exit and return.',
    Icon: QrCode,
  },
];

export function LandingPage() {
  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#F8FAFC] text-[#0F172A]">
      <header className="border-b border-[#E2E8F0] bg-[#0F2942] text-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#1E3A8A] ring-1 ring-white/20">
              <GraduationCap className="h-5 w-5 text-white" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-bold leading-tight">
                Campus Outpass System
              </p>
              <p className="text-[11px] text-blue-200">
                Institutional Gate &amp; Leave Portal
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              to="/student/login"
              className="rounded-lg px-3 py-2 text-xs font-semibold text-blue-100 hover:bg-white/10 hover:text-white sm:text-sm"
            >
              Student Login
            </Link>
            <Link
              to="/staff/login"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20 sm:text-sm"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>Staff Portal</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6 sm:py-14">
        <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:p-10">
          <div className="max-w-2xl space-y-4">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#1E3A8A]">
              Official Campus Outpass Management
            </span>
            <h1 className="text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl">
              Digital Outpass Approvals &amp; QR Gate Verification
            </h1>
            <p className="text-base leading-7 text-[#475569]">
              Apply for temporary or full-day campus outpasses, receive branch
              HOD approval with automatic HOD routing, and verify exit and
              return seamlessly at the campus gate.
            </p>
            <div className="flex flex-col gap-3 pt-2 sm:flex-row">
              <Link
                to="/student/login"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#1E3A8A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0F2942]"
              >
                <span>Student Sign In</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/student/signup"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-5 py-2.5 text-sm font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
              >
                <UserPlus className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" />
                <span>Create Student Account</span>
              </Link>
            </div>
          </div>
        </section>

        <section aria-labelledby="workflow-heading" className="space-y-4">
          <h2
            id="workflow-heading"
            className="text-lg font-semibold text-[#0F172A]"
          >
            How the Outpass Workflow Works
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW_STEPS.map(({ step, title, description, Icon }) => (
              <div
                key={step}
                className="rounded-xl border border-[#E2E8F0] bg-white p-5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-[#1E3A8A]">
                    STEP {step}
                  </span>
                  <Icon className="h-5 w-5 text-[#0F2942]" aria-hidden="true" />
                </div>
                <h3 className="mt-3 text-sm font-semibold text-[#0F172A]">
                  {title}
                </h3>
                <p className="mt-1.5 text-sm leading-5 text-[#475569]">
                  {description}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
