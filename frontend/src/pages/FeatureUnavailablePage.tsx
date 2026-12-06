import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';

interface FeatureUnavailablePageProps {
  title: string;
  backTo: string;
  backLabel: string;
}

export function FeatureUnavailablePage({
  title,
  backTo,
  backLabel,
}: FeatureUnavailablePageProps) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4 text-[#0F172A]">
      <section className="w-full max-w-lg space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-8 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
          Feature unavailable
        </p>
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="text-sm leading-6 text-[#475569]">
          This screen is not implemented yet. Other available portal pages are
          still accessible.
        </p>
        <Link
          to={backTo}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0F2942]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {backLabel}
        </Link>
      </section>
    </main>
  );
}
