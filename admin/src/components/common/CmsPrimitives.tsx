import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, X } from 'lucide-react';

export function StatusBadge({ status }: { status: string }) {
  const s = status.toLowerCase();
  let cls = 'bg-slate-500/20 text-slate-300 border-slate-500/30';
  if (s === 'published' || s === 'active' || s === 'sent' || s === 'delivered' || s === 'approved') {
    cls = 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30';
  } else if (s === 'draft' || s === 'pending' || s === 'queued' || s === 'coming_soon') {
    cls = 'bg-amber-500/15 text-[#FFD343] border-amber-400/30';
  } else if (s === 'scheduled') {
    cls = 'bg-sky-500/15 text-[#38BDF8] border-sky-400/30';
  } else if (s === 'closed' || s === 'revoked' || s === 'failed' || s === 'suspended' || s === 'rejected' || s === 'bounced') {
    cls = 'bg-rose-500/15 text-rose-300 border-rose-400/30';
  } else if (s === 'archived' || s === 'superseded') {
    cls = 'bg-slate-700/40 text-slate-400 border-slate-600/40';
  }
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${cls}`}
    >
      {status.replace(/_/g, ' ')}
    </span>
  );
}

export function PaginationBar({
  page,
  pageSize,
  total,
  onPageChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (nextPage: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize && page === 1) {
    return (
      <p className="text-xs text-slate-400">
        Showing {total} {total === 1 ? 'record' : 'records'}
      </p>
    );
  }
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
      <p className="text-xs text-slate-400">
        Showing <strong className="text-white">{from}–{to}</strong> of{' '}
        <strong className="text-white">{total}</strong>
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={page <= 1}
          className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-white/15 bg-[#080F20] px-3.5 text-xs font-semibold text-slate-200 disabled:opacity-40"
        >
          <ChevronLeft className="h-4 w-4" /> Prev
        </button>
        <span className="px-2 text-xs font-semibold text-slate-300">
          {page} / {totalPages}
        </span>
        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          disabled={page >= totalPages}
          className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-white/15 bg-[#080F20] px-3.5 text-xs font-semibold text-slate-200 disabled:opacity-40"
        >
          Next <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-3xl border border-white/15 bg-[#101C30] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle
              className={`h-5 w-5 shrink-0 ${
                danger ? 'text-rose-400' : 'text-[#FFD343]'
              }`}
            />
            <h3 className="text-base font-bold text-white">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close confirmation"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-3 text-xs sm:text-sm leading-relaxed text-slate-300">
          {message}
        </p>
        <div className="mt-5 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="min-h-[44px] rounded-xl border border-white/15 px-4 text-xs font-semibold text-slate-200 hover:bg-white/5"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`min-h-[44px] rounded-xl px-5 text-xs font-bold disabled:opacity-50 ${
              danger
                ? 'bg-rose-500 text-white hover:bg-rose-600'
                : 'bg-[#FFD343] text-[#080F20] hover:brightness-105'
            }`}
          >
            {busy ? 'Please wait...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function SectionSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="h-24 rounded-2xl border border-white/10 bg-white/5" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="h-28 rounded-2xl border border-white/10 bg-white/5" />
        <div className="h-28 rounded-2xl border border-white/10 bg-white/5" />
        <div className="h-28 rounded-2xl border border-white/10 bg-white/5" />
      </div>
      <div className="h-48 rounded-2xl border border-white/10 bg-white/5" />
    </div>
  );
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class AdminErrorBoundary extends Component<
  { children: ReactNode; sectionKey?: string },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || 'Unexpected UI error' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Admin section error:', error, info);
  }

  componentDidUpdate(prevProps: { sectionKey?: string }) {
    if (prevProps.sectionKey !== this.props.sectionKey && this.state.hasError) {
      this.setState({ hasError: false, message: '' });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-6 text-center">
          <AlertTriangle className="mx-auto h-8 w-8 text-rose-400" />
          <h3 className="mt-3 text-base font-bold text-white">
            This CMS panel encountered a rendering error
          </h3>
          <p className="mt-1 text-xs text-rose-200">{this.state.message}</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="mt-4 min-h-[44px] rounded-xl bg-rose-500 px-5 text-xs font-bold text-white"
          >
            Retry Section
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
