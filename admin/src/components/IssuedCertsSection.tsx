import { useCallback, useEffect, useState } from 'react';
import { Award, Ban, Download, Mail, RefreshCw, Search } from 'lucide-react';
import {
  adminFetch,
  adminFetchBlob,
  downloadBlobSafely,
} from '../lib/adminApi';
import { formatIstDateTime } from '../utils/cmsHelpers';
import { ConfirmModal, PaginationBar, StatusBadge } from './common/CmsPrimitives';
import type { AdminCertificate } from '../types/cms';

export function IssuedCertsSection({
  onToast,
}: {
  onToast: (msg: string) => void;
}) {
  const [certs, setCerts] = useState<AdminCertificate[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [badgeFilter, setBadgeFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<AdminCertificate | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      qs.set('page', String(page));
      qs.set('pageSize', String(pageSize));
      if (q.trim()) qs.set('q', q.trim());
      if (statusFilter) qs.set('status', statusFilter);
      if (badgeFilter) qs.set('badgeTier', badgeFilter);
      const res = await adminFetch<{ certificates: AdminCertificate[]; total: number }>(
        `/api/admin/certificates?${qs.toString()}`
      );
      setCerts(res.certificates);
      setTotal(res.total);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load certificates');
    } finally {
      setLoading(false);
    }
  }, [page, q, statusFilter, badgeFilter, onToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleDownload = async (code: string, format: 'png' | 'pdf' | 'transcript') => {
    setBusyCode(code);
    try {
      const blob = await adminFetchBlob(`/api/v3/certificates/${code}/${format}`);
      const ext = format === 'png' ? 'png' : 'pdf';
      downloadBlobSafely(blob, `${code}-${format}.${ext}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Download failed');
    } finally {
      setBusyCode(null);
    }
  };

  const handleResendEmail = async (code: string) => {
    setBusyCode(code);
    try {
      await adminFetch(`/api/admin/certificates/${code}/resend-email`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      onToast(`Certificate email triggered for ${code}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Resend failed');
    } finally {
      setBusyCode(null);
    }
  };

  const handleReissue = async (code: string) => {
    setBusyCode(code);
    try {
      const updated = await adminFetch<{ certificateCode: string }>(
        `/api/admin/certificates/${code}/reissue`,
        {
          method: 'POST',
          body: JSON.stringify({ reason: 'Super Admin reissue from CMS' }),
        }
      );
      onToast(`Reissued cleanly as ${updated.certificateCode}`);
      void load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Reissue failed');
    } finally {
      setBusyCode(null);
    }
  };

  const handleRevoke = async () => {
    if (!revokeTarget) return;
    setBusyCode(revokeTarget.certificateCode);
    try {
      await adminFetch(`/api/admin/certificates/${revokeTarget.certificateCode}/revoke`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Revoked by Super Admin' }),
      });
      setRevokeTarget(null);
      onToast(`Certificate ${revokeTarget.certificateCode} revoked`);
      void load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Revoke failed');
    } finally {
      setBusyCode(null);
    }
  };

  const handleExportCsv = async () => {
    try {
      const blob = await adminFetchBlob('/api/admin/export/certificates.csv');
      downloadBlobSafely(blob, 'python-mama-certificates.csv');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Export failed');
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-4 space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-white">Issued Certificates Vault</h2>
            <p className="text-xs text-slate-400">
              {total} certificates • Search, PNG/PDF/Transcript downloads, resend email, reissue &amp; revoke
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleExportCsv()}
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/10 px-4 text-xs font-semibold text-white"
          >
            <Download className="h-4 w-4 text-[#FFD343]" /> Export CSV
          </button>
        </div>

        <div className="grid gap-2 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search code or student name..."
              className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] pl-10 pr-3 text-xs text-white"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="min-h-[44px] rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="revoked">Revoked</option>
            <option value="superseded">Superseded</option>
          </select>
          <select
            value={badgeFilter}
            onChange={(e) => {
              setBadgeFilter(e.target.value);
              setPage(1);
            }}
            className="min-h-[44px] rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
          >
            <option value="">All Badge Tiers</option>
            <option value="platinum">Platinum</option>
            <option value="gold">Gold</option>
            <option value="silver">Silver</option>
            <option value="bronze">Bronze</option>
          </select>
        </div>
      </div>

      <div className="space-y-3">
        {loading && certs.length === 0 ? (
          <div className="h-40 animate-pulse rounded-2xl border border-white/10 bg-white/5" />
        ) : certs.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-8 text-center">
            <Award className="mx-auto h-8 w-8 text-[#FFD343]" />
            <p className="mt-2 text-sm font-bold text-white">No certificates found</p>
          </div>
        ) : (
          certs.map((c) => {
            const busy = busyCode === c.certificateCode;
            return (
              <div
                key={c.id}
                className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#38BDF8]">
                      {c.certificateCode}
                    </span>
                    <StatusBadge status={c.status} />
                    <span className="rounded-full bg-[#FFD343]/15 px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#FFD343]">
                      {c.badgeTier}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {formatIstDateTime(c.issuedAt)}
                  </span>
                </div>

                <div>
                  <p className="text-sm font-bold text-white">
                    {c.certificateNameSnapshot}
                  </p>
                  <p className="text-xs text-slate-400">
                    {c.awardTitle || '100 Days of Python Completion'} • {c.totalCoursePoints}/
                    {c.maxCoursePoints} pts
                    {c.assessmentApplicable !== false
                      ? ` • Assessment ${c.grandTestPercentage}%`
                      : ''}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2 border-t border-white/10 pt-2.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDownload(c.certificateCode, 'png')}
                    className="min-h-[38px] rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                  >
                    PNG
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDownload(c.certificateCode, 'pdf')}
                    className="min-h-[38px] rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                  >
                    PDF
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDownload(c.certificateCode, 'transcript')}
                    className="min-h-[38px] rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                  >
                    Transcript
                  </button>
                  <button
                    type="button"
                    disabled={busy || c.status !== 'active'}
                    onClick={() => void handleResendEmail(c.certificateCode)}
                    className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-[#38BDF8]/35 bg-[#38BDF8]/10 px-3 text-xs text-[#38BDF8] disabled:opacity-40"
                  >
                    <Mail className="h-3.5 w-3.5" /> Resend Email
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleReissue(c.certificateCode)}
                    className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 text-xs text-[#FFD343]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Reissue
                  </button>
                  {c.status === 'active' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setRevokeTarget(c)}
                      className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 text-xs text-rose-300"
                    >
                      <Ban className="h-3.5 w-3.5" /> Revoke
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}

        <PaginationBar
          page={page}
          pageSize={pageSize}
          total={total}
          onPageChange={setPage}
        />
      </div>

      <ConfirmModal
        open={Boolean(revokeTarget)}
        title="Revoke Certificate"
        message={`Revoke active certificate "${revokeTarget?.certificateCode}" for "${revokeTarget?.certificateNameSnapshot}"? Verification links will show Revoked.`}
        danger
        onConfirm={() => void handleRevoke()}
        onCancel={() => setRevokeTarget(null)}
      />
    </div>
  );
}
