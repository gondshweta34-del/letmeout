import { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import type { HodNotificationItem, HodPaginatedResponse } from '../../types/hod';
import { ApiClientError, apiGet, apiPatch, apiPost } from '../../lib/apiClient';
import { InlineAlert } from '../../components/InlineAlert';
import { StaffPortalLayout } from '../../components/layouts/StaffPortalLayout';
import { useToast } from '../../components/ToastProvider';

interface NotificationsResponse
  extends HodPaginatedResponse<HodNotificationItem> {
  unread_count: number;
}

export function HodNotificationsPage() {
  const { showToast } = useToast();
  const [items, setItems] = useState<HodNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: '50' });
      if (unreadOnly) params.set('unread_only', 'true');
      const data = await apiGet<NotificationsResponse>(
        `/api/v1/hod/notifications?${params.toString()}`,
      );
      setItems(data.items);
      setUnreadCount(data.unread_count);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to load notifications.',
      );
    } finally {
      setLoading(false);
    }
  }, [unreadOnly]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  async function markRead(id: string) {
    try {
      await apiPatch(`/api/v1/hod/notifications/${id}/read`);
      await loadNotifications();
    } catch (err) {
      showToast(
        err instanceof ApiClientError ? err.message : 'Unable to mark read.',
        'error',
      );
    }
  }

  async function markAllRead() {
    try {
      await apiPost('/api/v1/hod/notifications/read-all');
      showToast('All notifications marked read.', 'success');
      await loadNotifications();
    } catch (err) {
      showToast(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to mark all read.',
        'error',
      );
    }
  }

  return (
    <StaffPortalLayout role="HOD" unreadNotifications={unreadCount}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
              HOD Notifications
            </h1>
            <p className="mt-1 text-sm text-[#475569]">
              New branch outpass requests and gate alerts ({unreadCount} unread).
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setUnreadOnly((prev) => !prev)}
              className={`min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                unreadOnly
                  ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white'
                  : 'border-[#E2E8F0] bg-white text-[#475569]'
              }`}
            >
              {unreadOnly ? 'Showing Unread' : 'Unread Only'}
            </button>
            <button
              type="button"
              disabled={unreadCount === 0}
              onClick={() => void markAllRead()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-40"
            >
              <CheckCheck className="h-4 w-4" aria-hidden="true" />
              Mark All Read
            </button>
          </div>
        </div>

        {error && <InlineAlert variant="error">{error}</InlineAlert>}

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-20 animate-pulse rounded-xl bg-[#F1F5F9]"
              />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-[#E2E8F0] bg-white py-12 text-center">
            <Bell className="h-8 w-8 text-[#94A3B8]" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold text-[#0F172A]">
              No notifications
            </p>
            <p className="mt-1 text-sm text-[#64748B]">
              You are caught up on branch notifications.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item) => (
              <div
                key={item.id}
                className={`flex flex-wrap items-start justify-between gap-4 rounded-xl border p-4 ${
                  item.is_read
                    ? 'border-[#E2E8F0] bg-white'
                    : 'border-[#BFDBFE] bg-[#EFF6FF]'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] font-semibold text-[#1E3A8A]">
                      {item.event_type}
                    </span>
                    <span className="font-mono text-[11px] text-[#64748B]">
                      {new Date(item.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p className="font-semibold text-[#0F172A]">{item.title}</p>
                  <p className="text-sm text-[#475569]">{item.message}</p>
                </div>
                {!item.is_read && (
                  <button
                    type="button"
                    onClick={() => void markRead(item.id)}
                    className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </StaffPortalLayout>
  );
}
