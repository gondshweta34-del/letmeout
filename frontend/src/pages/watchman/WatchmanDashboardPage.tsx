import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Clock, User } from 'lucide-react';
import type { WatchmanDashboardSummary } from '../../types/watchman';
import { ApiClientError, apiGet } from '../../lib/apiClient';
import { InlineAlert } from '../../components/InlineAlert';
import { StaffPortalLayout } from '../../components/layouts/StaffPortalLayout';

export function WatchmanDashboardPage() {
  const [summary, setSummary] = useState<WatchmanDashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiGet<WatchmanDashboardSummary>(
        '/api/v1/watchman/dashboard/summary',
      );
      setSummary(data);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to load gate dashboard.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  return (
    <StaffPortalLayout role="WATCHMAN">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
              Gate Dashboard
            </h1>
            <p className="mt-1 text-sm text-[#475569]">
              Mobile-first gate hub for QR scanning and exit/return
              verification.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void loadSummary()}
              disabled={loading}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-50"
            >
              <Clock className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              Refresh
            </button>
          </div>
        </div>

        {error && <InlineAlert variant="error">{error}</InlineAlert>}

        {summary && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-[#64748B]">Exits Today</p>
                  <p className="mt-2 font-mono text-2xl font-bold text-[#0F172A]">
                    {summary.today_exits}
                  </p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-[#FEE2E2] flex items-center justify-center text-[#991B1B]">
                  <AlertCircle className="h-5 w-5" aria-hidden="true" />
                </div>
              </div>
            </div>
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-[#64748B]">Returns Today</p>
                  <p className="mt-2 font-mono text-2xl font-bold text-[#0F172A]">
                    {summary.today_returns}
                  </p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-[#DCFCE7] flex items-center justify-center text-[#166534]">
                  <User className="h-5 w-5" aria-hidden="true" />
                </div>
              </div>
            </div>
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-[#64748B]">Currently Outside</p>
                  <p className="mt-2 font-mono text-2xl font-bold text-[#0F172A]">
                    {summary.currently_outside}
                  </p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-[#FEF3C7] flex items-center justify-center text-[#92400E]">
                  <User className="h-5 w-5" aria-hidden="true" />
                </div>
              </div>
            </div>
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-[#64748B]">Pending Verifications</p>
                  <p className="mt-2 font-mono text-2xl font-bold text-[#0F172A]">
                    {summary.pending_verifications}
                  </p>
                </div>
                <div className="h-10 w-10 rounded-lg bg-[#EFF6FF] flex items-center justify-center text-[#1E3A8A]">
                  <Clock className="h-5 w-5" aria-hidden="true" />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </StaffPortalLayout>
  );
}