import { useCallback, useEffect, useState } from 'react';
import { Check, FileCheck, X } from 'lucide-react';
import { adminFetch } from '../lib/adminApi';
import { formatIstDateTime } from '../utils/cmsHelpers';
import { StatusBadge } from './common/CmsPrimitives';
import type { AdminCorrectionRequest } from '../types/cms';

export function NameCorrectionsSection({
  onToast,
}: {
  onToast: (msg: string) => void;
}) {
  const [requests, setRequests] = useState<AdminCorrectionRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminFetch<{ requests: AdminCorrectionRequest[] }>(
        '/api/admin/correction-requests'
      );
      setRequests(res.requests);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load name correction requests');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleReview = async (
    id: string,
    decision: 'approved' | 'rejected'
  ) => {
    setBusyId(id);
    try {
      await adminFetch(`/api/admin/correction-requests/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          adminNotes: notesById[id] || `Reviewed by Super Admin (${decision})`,
        }),
      });
      onToast(`Correction request ${decision}`);
      void load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Review failed');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-4">
        <h2 className="text-lg font-bold text-white">Certificate Name Corrections</h2>
        <p className="text-xs text-slate-400">
          Approving an existing issuance automatically reissues the certificate under the corrected legal name
        </p>
      </div>

      {loading && requests.length === 0 ? (
        <div className="h-32 animate-pulse rounded-2xl border border-white/10 bg-white/5" />
      ) : requests.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-8 text-center">
          <FileCheck className="mx-auto h-8 w-8 text-[#38BDF8]" />
          <p className="mt-2 text-sm font-bold text-white">No correction requests</p>
        </div>
      ) : (
        <div className="space-y-3">
          {requests.map((r) => (
            <div
              key={r.id}
              className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusBadge status={r.status} />
                <span className="text-[11px] text-slate-400">
                  {formatIstDateTime(r.createdAt)}
                </span>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 text-xs">
                <div className="rounded-xl bg-[#080F20] p-2.5">
                  <span className="text-[10px] uppercase text-slate-500">Current Name</span>
                  <p className="font-semibold text-slate-200">{r.currentName}</p>
                </div>
                <div className="rounded-xl bg-[#080F20] p-2.5">
                  <span className="text-[10px] uppercase text-slate-500">Requested Name</span>
                  <p className="font-bold text-[#FFD343]">{r.requestedName}</p>
                </div>
              </div>
              <p className="text-xs text-slate-300">
                <strong className="text-slate-400">Reason:</strong> {r.reason}
              </p>

              {r.status === 'pending' ? (
                <div className="space-y-2 border-t border-white/10 pt-3">
                  <input
                    type="text"
                    placeholder="Admin review note (optional)"
                    value={notesById[r.id] || ''}
                    onChange={(e) =>
                      setNotesById((p) => ({ ...p, [r.id]: e.target.value }))
                    }
                    className="min-h-[42px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => void handleReview(r.id, 'approved')}
                      className="min-h-[42px] flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-500 px-4 text-xs font-bold text-white"
                    >
                      <Check className="h-4 w-4" /> Approve &amp; Reissue
                    </button>
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => void handleReview(r.id, 'rejected')}
                      className="min-h-[42px] flex-1 inline-flex items-center justify-center gap-1 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 text-xs font-bold text-rose-200"
                    >
                      <X className="h-4 w-4" /> Reject
                    </button>
                  </div>
                </div>
              ) : (
                r.adminNotes && (
                  <p className="text-[11px] text-slate-400">
                    Admin Note: {r.adminNotes}
                  </p>
                )
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
