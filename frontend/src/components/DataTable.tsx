import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Inbox } from 'lucide-react';
import { InlineAlert } from './InlineAlert';

export interface DataColumn<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  className?: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
}

export interface DataTableProps<T> {
  columns: DataColumn<T>[];
  items: T[];
  getRowKey: (row: T) => string;
  renderMobileCard: (row: T) => ReactNode;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  pagination?: PaginationMeta;
  onPageChange?: (nextPage: number) => void;
}

export function DataTable<T>({
  columns,
  items,
  getRowKey,
  renderMobileCard,
  loading = false,
  error = null,
  onRetry,
  emptyTitle = 'No records found',
  emptyDescription = 'There are no items matching the current filters.',
  pagination,
  onPageChange,
}: DataTableProps<T>) {
  if (error) {
    return (
      <InlineAlert variant="error" title="Unable to load records">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>{error}</span>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="rounded-md border border-[#FECACA] bg-white px-3 py-1 text-xs font-semibold text-[#991B1B] hover:bg-[#FEF2F2]"
            >
              Retry
            </button>
          )}
        </div>
      </InlineAlert>
    );
  }

  if (loading) {
    return (
      <div className="space-y-3 rounded-xl border border-[#E2E8F0] bg-white p-4">
        {[1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="h-12 animate-pulse rounded-lg bg-[#F1F5F9]"
          />
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-[#E2E8F0] bg-white px-6 py-12 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#F1F5F9] text-[#64748B]">
          <Inbox className="h-6 w-6" aria-hidden="true" />
        </div>
        <h3 className="mt-3 text-sm font-semibold text-[#0F172A]">
          {emptyTitle}
        </h3>
        <p className="mt-1 max-w-sm text-sm text-[#64748B]">
          {emptyDescription}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Desktop Table (>= 768px) */}
      <div className="hidden overflow-hidden rounded-xl border border-[#E2E8F0] bg-white md:block">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="border-b border-[#E2E8F0] bg-[#F1F5F9] text-xs font-semibold uppercase tracking-wide text-[#475569]">
              <tr>
                {columns.map((col) => (
                  <th key={col.key} className={`px-4 py-3 ${col.className ?? ''}`}>
                    {col.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {items.map((row) => (
                <tr key={getRowKey(row)} className="hover:bg-[#F8FAFC]">
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={`px-4 py-3 text-[#0F172A] ${col.className ?? ''}`}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Card List (< 768px) */}
      <div className="space-y-3 md:hidden">
        {items.map((row) => (
          <div
            key={getRowKey(row)}
            className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs"
          >
            {renderMobileCard(row)}
          </div>
        ))}
      </div>

      {/* Pagination */}
      {pagination && pagination.total_pages > 1 && onPageChange && (
        <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-sm">
          <span className="text-[#475569]">
            Page <strong>{pagination.page}</strong> of{' '}
            <strong>{pagination.total_pages}</strong> ({pagination.total} total)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() => onPageChange(pagination.page - 1)}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              Prev
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.total_pages}
              onClick={() => onPageChange(pagination.page + 1)}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
